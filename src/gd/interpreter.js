// Tree-walking interpreter for the GDScript subset.
import { parse, Parser, parseExpressionSource } from "./parser.js";
import { GDError, runtimeError } from "./errors.js";
import {
  GDFloat, F, isNum, num, Vec2, Color, Rect2, GDDict, GDClass, GDObject, GDCallable, GDSignal,
  typeName, stringify, truthy, gdEquals, objectId, fmtFloat,
} from "./values.js";
import {
  makeNativeClasses, GLOBAL_FUNCS, GLOBAL_CONSTS, NativeType, NATIVE_TYPES, callTypeMethod,
  getTypeAttr, setValueAttr, formatPercent, makeRng, SINGLETONS, constructType,
} from "./builtins.js";

const BREAK = { k: "break" };
const CONTINUE = { k: "continue" };
class Ret { constructor(v) { this.v = v; } }

const MAX_DEPTH = 1024;

class Scope {
  constructor(parent) { this.vars = new Map(); this.parent = parent; }
  find(name) {
    for (let s = this; s; s = s.parent) {
      const slot = s.vars.get(name);
      if (slot) return slot;
    }
    return null;
  }
}

const BUILTIN_TYPE_NAMES = new Set([
  "int", "float", "String", "StringName", "bool", "Array", "Dictionary", "Vector2", "Vector2i",
  "Color", "Rect2", "Callable", "Signal", "Variant", "NodePath",
]);

export class Runtime {
  constructor(opts = {}) {
    this.out = opts.print || ((text) => console.log(text));
    this.maxSteps = opts.maxSteps || 5_000_000;
    this.steps = 0;
    this.depth = 0;
    this.frames = [];
    this.rng = makeRng(opts.seed ?? Date.now());
    this.input = opts.input || { pressed: new Set(), justPressed: new Set() };
    this.viz = { watched: new Map(), frames: [], pending: { reads: [], writes: [] }, note: "", truncated: false, enabled: !!opts.viz };
    this.native = makeNativeClasses(this);
    this.classes = new Map(); // global class_name -> GDClass
    this.mainClass = null;
    this.startTime = Date.now();
    this.viewport = opts.viewport || { w: 480, h: 320 };
  }

  // ---------- public API ----------
  load(src) {
    const ast = parse(src);
    this.mainClass = this.buildClasses(ast, null);
    return this.mainClass;
  }

  instantiateMain() {
    const obj = this.instantiate(this.mainClass, [], 0);
    this.enterTree(obj);
    return obj;
  }

  enterTree(obj) {
    if (!obj.fields.has("__node")) return;
    const node = obj.fields.get("__node");
    if (node.inTree) return;
    node.inTree = true;
    for (const ch of [...node.children]) this.enterTree(ch);
    this.callIfExists(obj, "_ready", []);
  }

  callIfExists(obj, name, args) {
    const m = obj.cls.findMethod(name);
    if (m) return this.invoke(m.fn, m.cls, obj, args, 0, name);
    return null;
  }

  hasMethod(obj, name) { return !!obj.cls.findMethod(name); }

  evalSource(src, self) {
    const expr = parseExpressionSource(src);
    const ctx = { self, cls: self ? self.cls : this.mainClass, scope: new Scope(null), fnName: "<check>" };
    return this.guard(() => this.evalExpr(expr, ctx));
  }

  runSnippet(body, self) {
    const lines = body.split("\n").map((l) => "\t" + l).join("\n");
    const ast = new Parser("func __snippet():\n" + lines + "\n").parseProgram();
    const fn = ast.members[0];
    return this.guard(() => this.invoke(fn, self ? self.cls : this.mainClass, self, [], 0, "<check>"));
  }

  guard(f) {
    try {
      return f();
    } catch (e) {
      throw this.wrapError(e);
    }
  }

  wrapError(e) {
    if (e instanceof GDError) return e;
    if (e && e.gdConverted) { this.depth = 0; this.frames.length = 0; return e.gdConverted; }
    if (e instanceof RangeError) {
      const err = runtimeError(`Stack overflow (stack size: ${this.depth}). Check for infinite recursion in your script.`, this.currentLine());
      this.depth = 0;
      return err;
    }
    const err = runtimeError("Internal interpreter error: " + (e && e.message), this.currentLine());
    err.internal = e;
    return err;
  }

  currentLine() {
    const f = this.frames[this.frames.length - 1];
    return f ? f.line : 0;
  }

  str(v) { return stringify(v, (o) => this.objToString(o)); }
  repr(v) { return stringify(v, (o) => this.objToString(o), true); }

  objToString(o) {
    if (o.freed) return "<Freed Object>";
    const m = o.cls.findMethod("_to_string");
    if (m) {
      const s = this.invoke(m.fn, m.cls, o, [], 0, "_to_string");
      return typeof s === "string" ? s : this.str(s);
    }
    return `<${this.className(o.cls)}#${objectId(o)}>`;
  }

  className(cls) {
    if (cls.name) return cls.name;
    const nb = cls.nativeBase();
    return nb ? nb.name : "Object";
  }

  print(text, kind = "out") { this.out(text, kind); }

  tick(line) {
    if (++this.steps > this.maxSteps) {
      throw runtimeError(
        `Execution stopped after ${this.maxSteps.toLocaleString("en-US")} steps. Your code is either stuck in an infinite loop (check that loop conditions eventually become false) or doing far too much work.`,
        line || this.currentLine(),
      );
    }
  }

  // Built-ins that scan a whole collection cost one step per element.
  charge(n) {
    this.steps += n;
    if (this.steps > this.maxSteps) this.tick(this.currentLine());
  }

  // ---------- class building ----------
  buildClasses(ast, outer) {
    const create = (node, outerCls) => {
      const cls = new GDClass(node.name, null);
      cls.ast = node;
      cls.outer = outerCls;
      if (node.isMain) cls.isMain = true;
      for (const m of node.members) {
        if (m.type === "Class") {
          if (cls.inner.has(m.name)) throw runtimeError(`Class "${m.name}" is declared twice.`, m.line);
          cls.inner.set(m.name, create(m, cls));
        }
      }
      return cls;
    };
    const main = create(ast, outer);
    if (main.name) this.classes.set(main.name, main);

    const resolve = (cls) => {
      const ext = cls.ast.extends;
      if (!ext) {
        cls.parent = cls.isMain ? this.native.Node : this.native.RefCounted;
      } else {
        const target = this.lookupClassName(ext, cls.outer || cls, cls);
        if (!target) throw runtimeError(`Could not find base class "${ext}".`, cls.ast.line);
        if (target.isA && target.isA(cls)) throw runtimeError(`Cyclic inheritance: "${cls.name}" extends itself.`, cls.ast.line);
        cls.parent = target;
      }
      for (const inner of cls.inner.values()) resolve(inner);
    };
    resolve(main);

    // Members are set up parents-first so inherited constants exist.
    const done = new Set();
    const setup = (cls) => {
      if (done.has(cls) || cls.native) return;
      if (cls.parent && !cls.parent.native) setup(cls.parent);
      done.add(cls);
      this.setupMembers(cls);
      for (const inner of cls.inner.values()) setup(inner);
    };
    setup(main);
    return main;
  }

  lookupClassName(name, scopeCls, exclude) {
    const parts = name.split(".");
    let found = null;
    for (let c = scopeCls; c && !found; c = c.outer) {
      if (c.inner.has(parts[0]) && c.inner.get(parts[0]) !== exclude) found = c.inner.get(parts[0]);
      else if (c.name === parts[0] && c !== exclude) found = c;
    }
    if (!found && this.classes.has(parts[0])) found = this.classes.get(parts[0]);
    if (!found && this.native[parts[0]]) found = this.native[parts[0]];
    for (let i = 1; found && i < parts.length; i++) found = found.inner ? found.inner.get(parts[i]) : null;
    return found || null;
  }

  setupMembers(cls) {
    const ctx = { self: null, cls, scope: new Scope(null), fnName: "<class>" };
    const declared = new Set();
    const declare = (name, line) => {
      if (declared.has(name) || cls.inner.has(name) && declared.has("class:" + name)) {
        throw runtimeError(`The member "${name}" already exists in this class.`, line);
      }
      declared.add(name);
    };
    for (const m of cls.ast.members) {
      switch (m.type) {
        case "Var":
          declare(m.name, m.line);
          if (m.static) {
            cls.staticDecls.set(m.name, m);
          } else {
            if (cls.parent && cls.parent.findVar && cls.parent.findVar(m.name)) {
              throw runtimeError(`The member "${m.name}" already exists in parent class ${this.className(cls.parent)}.`, m.line);
            }
            cls.vars.push(m);
            cls.varIndex.set(m.name, m);
          }
          break;
        case "Func":
          declare(m.name, m.line);
          cls.methods.set(m.name, m);
          break;
        case "Signal":
          declare(m.name, m.line);
          cls.signals.set(m.name, m.params);
          break;
        case "Const":
        case "Enum":
        case "Class":
          break;
      }
    }
    // Constants and enums, in order, so later ones can use earlier ones.
    for (const m of cls.ast.members) {
      if (m.type === "Const") {
        declare(m.name, m.line);
        const v = this.evalExpr(m.value, ctx);
        if (Array.isArray(v) || v instanceof GDDict) v.readOnly = true;
        cls.consts.set(m.name, m.typeHint ? this.coerce(v, m.typeHint, ctx, m.line, `constant "${m.name}"`) : v);
      } else if (m.type === "Enum") {
        const d = new GDDict();
        let next = 0;
        for (const e of m.entries) {
          let v = next;
          if (e.value) {
            v = this.evalExpr(e.value, ctx);
            if (typeof v !== "number") throw runtimeError(`Enum values must be integers.`, m.line);
          }
          d.set(e.name, v);
          next = v + 1;
          if (!m.name) { declare(e.name, m.line); cls.consts.set(e.name, v); }
        }
        if (m.name) {
          declare(m.name, m.line);
          d.isEnum = true;
          d.readOnly = true;
          cls.consts.set(m.name, d);
        }
      }
    }
    for (const [name, decl] of cls.staticDecls) {
      let v = decl.value ? this.evalExpr(decl.value, ctx) : this.defaultFor(decl.typeHint, ctx);
      if (decl.typeHint) v = this.coerce(v, decl.typeHint, ctx, decl.line, `variable "${name}"`);
      cls.statics.set(name, v);
    }
  }

  defaultFor(hint, ctx) {
    if (!hint) return null;
    switch (hint.name) {
      case "int": return 0;
      case "float": return F(0);
      case "String": case "StringName": case "NodePath": return "";
      case "bool": return false;
      case "Array": return [];
      case "Dictionary": return new GDDict();
      case "Vector2": return new Vec2(0, 0);
      case "Vector2i": return new Vec2(0, 0, true);
      case "Color": return new Color(0, 0, 0, 1);
      case "Rect2": return new Rect2(0, 0, 0, 0);
    }
    const t = this.resolveTypeName(hint.name, ctx);
    if (t instanceof GDDict && t.isEnum) return 0;
    return null;
  }

  // ---------- objects ----------
  instantiate(cls, args, line) {
    if (cls.isAbstract) throw runtimeError(`Cannot instantiate abstract class "${cls.name}".`, line);
    const obj = new GDObject(cls);
    const chain = [];
    for (let c = cls; c; c = c.parent) chain.unshift(c);
    for (const c of chain) {
      if (c.native) {
        if (c.initNative) c.initNative(obj);
        continue;
      }
      const ctx = { self: obj, cls: c, scope: new Scope(null), fnName: "<init>" };
      for (const v of c.vars) {
        let value;
        if (v.value) value = this.evalExpr(v.value, ctx);
        else value = this.defaultFor(v.typeHint, ctx);
        if (v.typeHint) value = this.coerce(value, v.typeHint, ctx, v.line, `variable "${v.name}"`);
        else if (v.inferred) {
          if (value === null) throw runtimeError(`Cannot infer the type of "${v.name}" because the value is null.`, v.line);
          if (!obj.inferred) obj.inferred = new Map();
          obj.inferred.set(v.name, { name: this.hintNameOf(value) });
        }
        obj.fields.set(v.name, value);
      }
    }
    const init = cls.findMethod("_init");
    if (init) {
      this.invoke(init.fn, init.cls, obj, args, line, "_init");
    } else if (args.length > 0) {
      throw runtimeError(`Too many arguments for "new()" call. Expected at most 0 but received ${args.length}.`, line);
    }
    return obj;
  }

  hintNameOf(v) {
    const t = typeName(v);
    if (v instanceof GDObject) return v.cls.name || this.className(v.cls);
    return t;
  }

  fieldHint(obj, name) {
    const decl = obj.cls.findVar(name);
    if (decl && decl.typeHint) return { hint: decl.typeHint, decl };
    if (obj.inferred && obj.inferred.has(name)) return { hint: obj.inferred.get(name), decl };
    return { hint: null, decl };
  }

  getMember(obj, name, ctx, line) {
    if (obj.freed) throw runtimeError(`Invalid access to property "${name}" on a freed object.`, line);
    if (obj.fields.has(name) && !name.startsWith("__")) {
      const decl = obj.cls.findVar(name);
      if (decl && (decl.getter || decl.getterFunc) && !(ctx && ctx.accessor === name && ctx.self === obj)) {
        if (decl.getterFunc) return this.callMethod(obj, decl.getterFunc, [], line, ctx);
        const c = { self: obj, cls: obj.cls, scope: new Scope(null), fnName: name, accessor: name };
        return this.runBody(decl.getter.body, c, "get " + name, line);
      }
      return obj.fields.get(name);
    }
    const m = obj.cls.findMethod(name);
    if (m) return new GDCallable("method", { self: obj, name });
    if (obj.cls.findSignal(name)) return new GDSignal(obj, name);
    const k = obj.cls.findConst(name);
    if (k) return k.value;
    const sc = obj.cls.findStatic(name);
    if (sc) return sc.statics.get(name);
    for (let c = obj.cls; c; c = c.parent) {
      if (c.nativeGet) {
        const r = c.nativeGet(obj, name);
        if (r !== undefined) return r;
      }
    }
    if (obj.cls.findNative(name)) return new GDCallable("method", { self: obj, name });
    return undefined;
  }

  setMember(obj, name, value, ctx, line) {
    if (obj.freed) throw runtimeError(`Invalid assignment of property "${name}" on a freed object.`, line);
    if (obj.fields.has(name) && !name.startsWith("__")) {
      const { hint, decl } = this.fieldHint(obj, name);
      if (decl && (decl.setter || decl.setterFunc) && !(ctx && ctx.accessor === name && ctx.self === obj)) {
        if (decl.setterFunc) { this.callMethod(obj, decl.setterFunc, [value], line, ctx); return true; }
        const c = { self: obj, cls: obj.cls, scope: new Scope(null), fnName: name, accessor: name };
        c.scope.vars.set(decl.setter.param, { value, hint: hint });
        this.runBody(decl.setter.body, c, "set " + name, line);
        return true;
      }
      if (hint) value = this.coerce(value, hint, ctx, line, `property "${name}"`);
      obj.fields.set(name, value);
      return true;
    }
    const sc = obj.cls.findStatic(name);
    if (sc) {
      const decl = sc.staticDecls.get(name);
      if (decl.typeHint) value = this.coerce(value, decl.typeHint, ctx, line, `variable "${name}"`);
      sc.statics.set(name, value);
      return true;
    }
    for (let c = obj.cls; c; c = c.parent) {
      if (c.nativeSet && c.nativeSet(obj, name, value, line)) return true;
    }
    return false;
  }

  runBody(stmts, ctx, fnName, line) {
    this.pushFrame(fnName, line);
    try {
      const r = this.execBlock(stmts, ctx, ctx.scope);
      return r instanceof Ret ? r.v : null;
    } finally {
      this.popFrame();
    }
  }

  pushFrame(fn, line) {
    if (++this.depth > MAX_DEPTH) {
      const d = this.depth;
      this.depth = 0;
      this.frames.length = 0;
      throw runtimeError(`Stack overflow (stack size: ${d - 1}). Check for infinite recursion in your script.`, line);
    }
    this.frames.push({ fn, line, callLine: line });
  }

  popFrame() {
    this.depth--;
    this.frames.pop();
  }

  // ---------- calling ----------
  invoke(fn, defCls, self, args, line, name, closure) {
    this.tick(line);
    const fname = name || fn.name || "<lambda>";
    if (args.length !== fn.params.length) this.checkArgCount(fn, fname, args, line);
    const ctx = { self, cls: defCls, scope: new Scope(closure || null), fnName: fname, fn };
    this.pushFrame(fname, line);
    try {
      this.bindParams(fn, fname, args, ctx);
      if (fname === "_init") this.implicitSuperInit(fn, defCls, self);
      const r = this.execBlock(fn.body, ctx, ctx.scope);
      if (fn.returnType) return this.finishReturn(fn, fname, r, ctx, line);
      return r instanceof Ret ? r.v : null;
    } catch (e) {
      this.annotate(e);
      throw e;
    } finally {
      this.popFrame();
    }
  }

  annotate(e) {
    if (e instanceof RangeError && !e.gdConverted) {
      const err = runtimeError(`Stack overflow (stack size: ${this.depth}). Check for infinite recursion in your script.`, this.currentLine());
      err.gdStack = this.frames.slice(-12).reverse().map((f) => ({ fn: f.fn, line: f.line }));
      e.gdConverted = err;
    }
    if (e instanceof GDError) {
      if (!e.line) e.line = this.currentLine();
      if (!e.gdStack.length) e.gdStack = this.frames.slice(-12).reverse().map((f) => ({ fn: f.fn, line: f.line }));
    }
  }

  checkArgCount(fn, fname, args, line) {
    const required = fn.params.filter((p) => !p.default).length;
    if (args.length < required) {
      throw runtimeError(`Too few arguments for "${fname}()" call. Expected at least ${required} but received ${args.length}.`, line);
    }
    if (args.length > fn.params.length) {
      throw runtimeError(`Too many arguments for "${fname}()" call. Expected at most ${fn.params.length} but received ${args.length}.`, line);
    }
  }

  bindParams(fn, fname, args, ctx) {
    const params = fn.params;
    for (let i = 0; i < params.length; i++) {
      const p = params[i];
      let v = i < args.length ? args[i] : this.evalExpr(p.default, ctx);
      let hint = p.typeHint;
      if (hint) {
        v = this.coerce(v, hint, ctx, fn.line, null, () =>
          `Invalid type in function "${fname}". Cannot convert argument ${i + 1} from ${typeName(v)} to ${hint.name}.`);
      } else if (p.inferred) {
        hint = { name: this.hintNameOf(v) };
      }
      ctx.scope.vars.set(p.name, { value: v, hint });
    }
  }

  implicitSuperInit(fn, defCls, self) {
    // Godot calls a parameterless parent _init() automatically unless you call super(...) yourself.
    if (!defCls || !defCls.parent || fn.body.some(isSuperCallStmt)) return;
    const parentInit = defCls.parent.findMethod ? defCls.parent.findMethod("_init") : null;
    if (!parentInit) return;
    const req = parentInit.fn.params.filter((p) => !p.default).length;
    if (req > 0) {
      throw runtimeError(`The parent constructor of "${this.className(defCls)}" needs arguments. Call super(...) at the start of _init().`, fn.line);
    }
    this.invoke(parentInit.fn, parentInit.cls, self, [], fn.line, "_init");
  }

  finishReturn(fn, fname, r, ctx, line) {
    const result = r instanceof Ret ? r.v : null;
    if (fn.returnType.name === "void") {
      if (r instanceof Ret && r.v !== null) throw runtimeError(`A void function "${fname}()" cannot return a value.`, line);
      return null;
    }
    if (r instanceof Ret || result !== null) {
      return this.coerce(result, fn.returnType, ctx, this.currentLine(), null, () =>
        `Trying to return a value of type "${typeName(result)}" where expected return type is "${fn.returnType.name}".`);
    }
    if (fn.returnType.name !== "Variant" && !this.isObjectHint(fn.returnType, ctx)) {
      throw runtimeError(`Function "${fname}()" is declared to return ${fn.returnType.name} but reached the end without a return statement.`, fn.line);
    }
    return null;
  }

  isObjectHint(hint, ctx) {
    if (BUILTIN_TYPE_NAMES.has(hint.name)) return false;
    return true;
  }

  callCallable(c, args, line) {
    if (!(c instanceof GDCallable)) throw runtimeError(`Value of type "${typeName(c)}" is not callable.`, line);
    if (c.bound) args = args.concat(c.bound);
    switch (c.kind) {
      case "method":
        if (c.self instanceof GDClass) return this.callStatic(c.self, c.name, args, line);
        return this.callMethod(c.self, c.name, args, line);
      case "lambda": {
        const { node, closure, self, cls } = c;
        return this.invoke(node, cls, self, args, line, node.name || "<anonymous lambda>", closure);
      }
      case "builtin":
        return c.fn(args, line);
    }
    throw runtimeError("Invalid callable.", line);
  }

  callMethod(obj, name, args, line, ctx) {
    if (obj === null || obj === undefined) {
      throw runtimeError(`Cannot call method "${name}" on a null value.`, line);
    }
    if (obj instanceof GDObject) {
      if (obj.freed) throw runtimeError(`Attempt to call function "${name}" on a previously freed instance.`, line);
      const m = obj.cls.findMethod(name);
      if (m) return this.invoke(m.fn, m.cls, obj, args, line, name);
      const nat = obj.cls.findNative(name);
      if (nat) return nat(obj, args, line, ctx);
      const field = obj.fields.has(name) ? obj.fields.get(name) : undefined;
      if (field instanceof GDCallable) {
        throw runtimeError(`"${name}" is a variable holding a Callable, not a method. Use ${name}.call(...) instead.`, line);
      }
      throw runtimeError(`Invalid call. Nonexistent function "${name}" in base "${this.className(obj.cls)}".`, line);
    }
    if (obj instanceof GDClass) return this.callStatic(obj, name, args, line);
    return callTypeMethod(this, obj, name, args, line);
  }

  callStatic(cls, name, args, line) {
    if (name === "new") {
      if (cls.native && cls.abstractNative) throw runtimeError(`Native class "${cls.name}" cannot be constructed.`, line);
      return this.instantiate(cls, args, line);
    }
    const m = cls.findMethod(name);
    if (m) {
      if (!m.fn.static) {
        throw runtimeError(`Cannot call non-static function "${name}()" on the class "${this.className(cls)}" directly. Make an instance with ${this.className(cls)}.new() first.`, line);
      }
      return this.invoke(m.fn, m.cls, null, args, line, name);
    }
    throw runtimeError(`Static function "${name}()" not found in base "${this.className(cls)}".`, line);
  }

  // ---------- statements ----------
  execBlock(stmts, ctx, scope) {
    const saved = ctx.scope;
    ctx.scope = scope;
    for (let i = 0; i < stmts.length; i++) {
      const r = this.exec(stmts[i], ctx);
      if (r !== undefined) { ctx.scope = saved; return r; }
    }
    ctx.scope = saved;
    return undefined;
  }

  exec(s, ctx) {
    if (++this.steps > this.maxSteps) this.tick(s.line);
    const fr = this.frames[this.frames.length - 1];
    if (fr) fr.line = s.line;
    return this.execInner(s, ctx);
  }

  execInner(s, ctx) {
    switch (s.type) {
      case "ExprStmt": this.evalExpr(s.expr, ctx); return undefined;
      case "Assign": this.execAssign(s, ctx); return undefined;
      case "VarStmt": this.execVar(s, ctx); return undefined;
      case "ConstStmt": this.execConst(s, ctx); return undefined;
      case "If": {
        const br = s.branches;
        for (let i = 0; i < br.length; i++) {
          if (truthy(this.evalExpr(br[i].cond, ctx))) return this.execBlock(br[i].body, ctx, new Scope(ctx.scope));
        }
        if (s.elseBody) return this.execBlock(s.elseBody, ctx, new Scope(ctx.scope));
        return undefined;
      }
      case "While": return this.execWhile(s, ctx);
      case "For": return this.execFor(s, ctx);
      case "Match": return this.execMatch(s, ctx);
      case "Break": return BREAK;
      case "Continue": return CONTINUE;
      case "Pass": return undefined;
      case "Return": return new Ret(s.value ? this.evalExpr(s.value, ctx) : null);
      case "Assert": this.execAssert(s, ctx); return undefined;
    }
    throw runtimeError(`Unknown statement type ${s.type}.`, s.line);
  }

  execVar(s, ctx) {
    if (ctx.scope.vars.has(s.name)) {
      throw runtimeError(`There is already a variable named "${s.name}" declared in this scope.`, s.line);
    }
    let value = s.value ? this.evalExpr(s.value, ctx) : this.defaultFor(s.typeHint, ctx);
    let hint = s.typeHint;
    if (hint) value = this.coerce(value, hint, ctx, s.line, `variable "${s.name}"`);
    else if (s.inferred) {
      if (value === null) throw runtimeError(`Cannot infer the type of "${s.name}" variable because the value is "null".`, s.line);
      hint = { name: this.hintNameOf(value) };
    }
    ctx.scope.vars.set(s.name, { value, hint });
  }

  execConst(s, ctx) {
    if (ctx.scope.vars.has(s.name)) {
      throw runtimeError(`There is already a variable named "${s.name}" declared in this scope.`, s.line);
    }
    const v = this.evalExpr(s.value, ctx);
    if (Array.isArray(v) || v instanceof GDDict) v.readOnly = true;
    ctx.scope.vars.set(s.name, { value: v, isConst: true });
  }

  execWhile(s, ctx) {
    while (truthy(this.evalExpr(s.cond, ctx))) {
      this.tick(s.line);
      const r = this.execBlock(s.body, ctx, new Scope(ctx.scope));
      if (r === BREAK) break;
      if (r === CONTINUE) continue;
      if (r !== undefined) return r;
    }
    return undefined;
  }

  execAssert(s, ctx) {
    if (truthy(this.evalExpr(s.cond, ctx))) return;
    const msg = s.message ? this.str(this.evalExpr(s.message, ctx)) : "";
    throw runtimeError(`Assertion failed${msg ? ": " + msg : "."}`, s.line);
  }

  execFor(s, ctx) {
    const loop = (value) => {
      const scope = new Scope(ctx.scope);
      if (s.typeHint) value = this.coerce(value, s.typeHint, ctx, s.line, `loop variable "${s.varName}"`);
      scope.vars.set(s.varName, { value, hint: s.typeHint });
      this.tick(s.line);
      return this.execBlock(s.body, ctx, scope);
    };
    const handle = (r) => {
      if (r === BREAK) return "stop";
      if (r === CONTINUE || r === undefined) return null;
      return r;
    };
    // Fast path: for i in range(...) without allocating an array.
    if (s.iter.type === "Call" && s.iter.callee.type === "Ident" && s.iter.callee.name === "range" && !ctx.scope.find("range")) {
      const args = s.iter.args.map((a) => this.toIntArg(this.evalExpr(a, ctx), "range", s.line));
      let [start, end, step] = args.length === 1 ? [0, args[0], 1] : args.length === 2 ? [args[0], args[1], 1] : args;
      if (args.length === 0 || args.length > 3) throw runtimeError(`Invalid call to "range()": expected 1 to 3 arguments.`, s.line);
      if (step === 0) throw runtimeError(`range() step argument cannot be zero.`, s.line);
      for (let i = start; step > 0 ? i < end : i > end; i += step) {
        const h = handle(loop(i));
        if (h === "stop") break;
        if (h) return h;
      }
      return undefined;
    }
    const it = this.evalExpr(s.iter, ctx);
    if (typeof it === "number" || it instanceof GDFloat) {
      const n = Math.floor(num(it));
      for (let i = 0; i < n; i++) {
        const h = handle(loop(i));
        if (h === "stop") break;
        if (h) return h;
      }
      return undefined;
    }
    if (Array.isArray(it)) {
      for (let i = 0; i < it.length; i++) {
        this.vizRead(it, i);
        const h = handle(loop(it[i]));
        if (h === "stop") break;
        if (h) return h;
      }
      return undefined;
    }
    if (it instanceof GDDict) {
      for (const k of it.keys()) {
        const h = handle(loop(k));
        if (h === "stop") break;
        if (h) return h;
      }
      return undefined;
    }
    if (typeof it === "string") {
      for (const ch of it) {
        const h = handle(loop(ch));
        if (h === "stop") break;
        if (h) return h;
      }
      return undefined;
    }
    if (it instanceof Vec2) {
      // Godot allows iterating a Vector2 as a range(x, y).
      for (let i = it.x; i < it.y; i++) {
        const h = handle(loop(i));
        if (h === "stop") break;
        if (h) return h;
      }
      return undefined;
    }
    throw runtimeError(`Unable to iterate on value of type "${typeName(it)}".`, s.line);
  }

  toIntArg(v, fname, line) {
    if (typeof v === "number") return v;
    if (v instanceof GDFloat) return Math.trunc(v.v);
    throw runtimeError(`Invalid argument for "${fname}()": expected int but got ${typeName(v)}.`, line);
  }

  execMatch(s, ctx) {
    const subject = this.evalExpr(s.subject, ctx);
    for (const c of s.cases) {
      for (const p of c.patterns) {
        const binds = new Map();
        if (this.matchPattern(p, subject, binds, ctx)) {
          const scope = new Scope(ctx.scope);
          for (const [k, v] of binds) scope.vars.set(k, { value: v });
          if (c.guard) {
            const saved = ctx.scope;
            ctx.scope = scope;
            let ok;
            try { ok = truthy(this.evalExpr(c.guard, ctx)); } finally { ctx.scope = saved; }
            if (!ok) continue;
          }
          return this.execBlock(c.body, ctx, scope);
        }
      }
    }
    return undefined;
  }

  matchPattern(p, v, binds, ctx) {
    switch (p.type) {
      case "PWild": return true;
      case "PBind": binds.set(p.name, v); return true;
      case "PExpr": {
        const pv = this.evalExpr(p.expr, ctx);
        if (typeName(pv) !== typeName(v)) return false;
        return gdEquals(pv, v);
      }
      case "PArray": {
        if (!Array.isArray(v)) return false;
        const hasRest = p.items.length && p.items[p.items.length - 1].type === "PRest";
        const n = hasRest ? p.items.length - 1 : p.items.length;
        if (hasRest ? v.length < n : v.length !== n) return false;
        for (let i = 0; i < n; i++) if (!this.matchPattern(p.items[i], v[i], binds, ctx)) return false;
        return true;
      }
      case "PDict": {
        if (!(v instanceof GDDict)) return false;
        const hasRest = p.entries.some((e) => e.rest);
        const entries = p.entries.filter((e) => !e.rest);
        if (!hasRest && entries.length !== v.size) return false;
        for (const e of entries) {
          const k = this.evalExpr(e.key, ctx);
          if (!v.has(k)) return false;
          if (e.value && !this.matchPattern(e.value, v.get(k), binds, ctx)) return false;
        }
        return true;
      }
      case "PRest": return true;
    }
    return false;
  }

  // ---------- assignment ----------
  execAssign(s, ctx) {
    const ref = this.reference(s.target, ctx);
    let value;
    if (s.op === "=") {
      value = this.evalExpr(s.value, ctx);
    } else {
      const cur = ref.get();
      const rhs = this.evalExpr(s.value, ctx);
      value = this.binop(s.op.slice(0, -1), cur, rhs, s.line);
    }
    ref.set(value);
  }

  // Returns {get, set} for an assignable expression, evaluating sub-expressions once.
  reference(t, ctx) {
    const line = t.line;
    if (t.type === "Ident") {
      const name = t.name;
      return {
        get: () => this.evalIdent(name, ctx, line),
        set: (v) => this.assignIdent(name, v, ctx, line),
      };
    }
    if (t.type === "Attr") {
      const objRef = ["Ident", "Attr", "Index"].includes(t.obj.type) ? this.reference(t.obj, ctx) : null;
      const base = objRef ? objRef.get() : this.evalExpr(t.obj, ctx);
      return {
        get: () => this.getAttr(base, t.name, ctx, line),
        set: (v) => {
          if (base instanceof Vec2 || base instanceof Color || base instanceof Rect2) {
            const nv = setValueAttr(base, t.name, v, line);
            if (!objRef) throw runtimeError(`Cannot assign to "${t.name}" of a temporary value.`, line);
            objRef.set(nv);
            return;
          }
          this.setAttr(base, t.name, v, ctx, line);
        },
      };
    }
    if (t.type === "Index") {
      const objRef = ["Ident", "Attr", "Index"].includes(t.obj.type) ? this.reference(t.obj, ctx) : null;
      const base = objRef ? objRef.get() : this.evalExpr(t.obj, ctx);
      const idx = this.evalExpr(t.index, ctx);
      return {
        get: () => this.getIndex(base, idx, line),
        set: (v) => {
          if (base instanceof Vec2 || base instanceof Color || typeof base === "string") {
            const nv = this.setIndexValue(base, idx, v, line);
            if (!objRef) throw runtimeError(`Cannot assign to an index of a temporary value.`, line);
            objRef.set(nv);
            return;
          }
          this.setIndex(base, idx, v, line);
        },
      };
    }
    throw runtimeError("Invalid assignment target.", line);
  }

  assignIdent(name, v, ctx, line) {
    const slot = ctx.scope.find(name);
    if (slot) {
      if (slot.isConst) throw runtimeError(`Cannot assign a new value to a constant.`, line);
      if (slot.hint) v = this.coerce(v, slot.hint, ctx, line, `variable "${name}"`);
      slot.value = v;
      return;
    }
    if (ctx.self && this.setMember(ctx.self, name, v, ctx, line)) return;
    for (let c = ctx.cls; c; c = c.outer) {
      const sc = c.findStatic ? c.findStatic(name) : null;
      if (sc) {
        const decl = sc.staticDecls.get(name);
        if (decl.typeHint) v = this.coerce(v, decl.typeHint, ctx, line, `variable "${name}"`);
        sc.statics.set(name, v);
        return;
      }
      if (c.findConst && c.findConst(name)) throw runtimeError(`Cannot assign a new value to a constant.`, line);
    }
    if (!ctx.self && ctx.cls && ctx.cls.findVar(name)) {
      throw runtimeError(`Cannot access instance variable "${name}" from a static function.`, line);
    }
    throw runtimeError(`Identifier "${name}" not declared in the current scope.`, line);
  }

  // ---------- expressions ----------
  evalExpr(e, ctx) {
    switch (e.type) {
      case "Literal": return e.value;
      case "Ident": return this.evalIdent(e.name, ctx, e.line);
      case "Self":
        if (!ctx.self) throw runtimeError(`Cannot use "self" inside a static function.`, e.line);
        return ctx.self;
      case "ArrayLit": return e.items.map((x) => this.evalExpr(x, ctx));
      case "DictLit": return this.evalDict(e, ctx);
      case "Binary": return this.binop(e.op, this.evalExpr(e.left, ctx), this.evalExpr(e.right, ctx), e.line);
      case "And": return truthy(this.evalExpr(e.left, ctx)) ? truthy(this.evalExpr(e.right, ctx)) : false;
      case "Or": return truthy(this.evalExpr(e.left, ctx)) ? true : truthy(this.evalExpr(e.right, ctx));
      case "Not": return !truthy(this.evalExpr(e.operand, ctx));
      case "Unary": return this.unop(e.op, this.evalExpr(e.operand, ctx), e.line);
      case "Ternary": return truthy(this.evalExpr(e.cond, ctx)) ? this.evalExpr(e.a, ctx) : this.evalExpr(e.b, ctx);
      case "In": return e.negate !== this.inOp(this.evalExpr(e.left, ctx), this.evalExpr(e.right, ctx), e.line);
      case "Is": return e.negate !== this.isType(this.evalExpr(e.expr, ctx), e.typeHint, ctx, e.line);
      case "As": return this.evalAs(e, ctx);
      case "Call": return this.evalCall(e, ctx);
      case "Attr": return this.getAttr(this.evalExpr(e.obj, ctx), e.name, ctx, e.line, e.obj);
      case "Index": return this.getIndex(this.evalExpr(e.obj, ctx), this.evalExpr(e.index, ctx), e.line);
      case "Lambda": return this.makeLambda(e, ctx);
      case "SuperCall": return this.evalSuper(e, ctx);
      case "Await": return this.evalAwait(e, ctx);
    }
    throw runtimeError(`Unknown expression type ${e.type}.`, e.line);
  }

  evalDict(e, ctx) {
    const d = new GDDict();
    for (const { key, value } of e.entries) d.set(this.evalExpr(key, ctx), this.evalExpr(value, ctx));
    return d;
  }

  evalAs(e, ctx) {
    const v = this.evalExpr(e.expr, ctx);
    if (v === null) return null;
    if (BUILTIN_TYPE_NAMES.has(e.typeHint.name)) return this.coerce(v, e.typeHint, ctx, e.line, "cast");
    return this.isType(v, e.typeHint, ctx, e.line) ? v : null;
  }

  makeLambda(e, ctx) {
    const closure = this.snapshotScope(ctx.scope);
    const c = new GDCallable("lambda", { node: e, closure, self: ctx.self, cls: ctx.cls, name: e.name });
    if (e.name) closure.vars.set(e.name, { value: c });
    return c;
  }

  evalAwait(e, ctx) {
    const v = this.evalExpr(e.expr, ctx);
    if (v instanceof GDSignal) {
      this.print(`Warning (line ${e.line}): "await" on a signal doesn't pause in this playground; continuing immediately.`, "warn");
      return null;
    }
    return v;
  }

  snapshotScope(scope) {
    // Lambdas capture locals by value (like Godot 4), but share arrays/dictionaries by reference.
    const snap = new Scope(null);
    const chain = [];
    for (let s = scope; s; s = s.parent) chain.unshift(s);
    for (const s of chain) for (const [k, slot] of s.vars) snap.vars.set(k, { ...slot });
    return snap;
  }

  evalIdent(name, ctx, line) {
    const slot = ctx.scope.find(name);
    if (slot) return slot.value;
    if (ctx.self) {
      const v = this.getMember(ctx.self, name, ctx, line);
      if (v !== undefined) return v;
    } else if (ctx.cls && !ctx.cls.native) {
      if (ctx.cls.findVar(name)) throw runtimeError(`Cannot access instance variable "${name}" from a static function.`, line);
      const m = ctx.cls.findMethod(name);
      if (m) return new GDCallable("method", { self: m.cls, name });
    }
    for (let c = ctx.cls; c; c = c.outer) {
      if (c.native) continue;
      const k = c.findConst(name);
      if (k) return k.value;
      const sc = c.findStatic(name);
      if (sc) return sc.statics.get(name);
      if (c.name === name) return c;
    }
    if (this.classes.has(name)) return this.classes.get(name);
    if (Object.prototype.hasOwnProperty.call(GLOBAL_CONSTS, name)) return GLOBAL_CONSTS[name];
    if (this.native[name]) return this.native[name];
    if (NATIVE_TYPES[name]) return NATIVE_TYPES[name];
    if (SINGLETONS[name]) return SINGLETONS[name];
    if (GLOBAL_FUNCS[name]) {
      return new GDCallable("builtin", { name, fn: (args, l) => GLOBAL_FUNCS[name](this, args, l) });
    }
    throw runtimeError(`Identifier "${name}" not declared in the current scope.`, line);
  }

  evalArgs(e, ctx) {
    const a = e.args, out = new Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = this.evalExpr(a[i], ctx);
    return out;
  }

  evalCall(e, ctx) {
    const callee = e.callee;
    if (callee.type === "Ident") {
      if (ctx.self) {
        const m = ctx.self.cls.findMethod(callee.name);
        if (m && !ctx.scope.find(callee.name)) return this.invoke(m.fn, m.cls, ctx.self, this.evalArgs(e, ctx), e.line, callee.name);
      }
      return this.callByName(e, ctx);
    }
    if (callee.type === "Attr") return this.callAttr(e, ctx);
    const f = this.evalExpr(callee, ctx);
    if (f instanceof GDCallable) {
      throw runtimeError(`Can't call a Callable directly with (). Use .call(...) instead.`, e.line);
    }
    throw runtimeError(`Value of type "${typeName(f)}" is not callable.`, e.line);
  }

  callByName(e, ctx) {
    const name = e.callee.name;
    const slot = ctx.scope.find(name);
    if (slot) {
      if (slot.value instanceof GDCallable) {
        throw runtimeError(`"${name}" is a variable holding a Callable (like a lambda). Call it with ${name}.call(...).`, e.line);
      }
      throw runtimeError(`"${name}" is a variable, not a function.`, e.line);
    }
    if (ctx.self) {
      const nat = ctx.self.cls.findNative(name);
      if (nat) return nat(ctx.self, this.evalArgs(e, ctx), e.line, ctx);
    } else if (ctx.cls) {
      for (let c = ctx.cls; c; c = c.outer) {
        const m = c.findMethod ? c.findMethod(name) : null;
        if (m) {
          if (!m.fn.static) throw runtimeError(`Cannot call non-static function "${name}()" from a static function.`, e.line);
          return this.invoke(m.fn, m.cls, null, this.evalArgs(e, ctx), e.line, name);
        }
      }
    }
    if (GLOBAL_FUNCS[name]) return GLOBAL_FUNCS[name](this, this.evalArgs(e, ctx), e.line, ctx);
    if (NATIVE_TYPES[name]) return constructType(this, name, this.evalArgs(e, ctx), e.line);
    const cls = this.lookupClassName(name, ctx.cls);
    if (cls && !cls.native) {
      throw runtimeError(`To create a "${name}", call ${name}.new(...) instead of ${name}(...).`, e.line);
    }
    throw runtimeError(`Function "${name}()" not found in base self.`, e.line);
  }

  callAttr(e, ctx) {
    const callee = e.callee;
    const target = this.evalExpr(callee.obj, ctx);
    const a = this.evalArgs(e, ctx);
    if (target instanceof GDObject) {
      const m = target.cls.findMethod(callee.name);
      if (m && !target.freed) return this.invoke(m.fn, m.cls, target, a, e.line, callee.name);
    }
    if (target instanceof GDSignal) return this.signalMethod(target, callee.name, a, e.line);
    if (target instanceof GDCallable) return this.callableMethod(target, callee.name, a, e.line);
    if (target instanceof NativeType) return target.callStatic(this, callee.name, a, e.line);
    if (target && target.singletonName) return target.call(this, callee.name, a, e.line);
    const r = this.callMethod(target, callee.name, a, e.line, ctx);
    if (Array.isArray(target) && this.viz.watched.size) this.vizMutation(target, callee.name);
    return r;
  }

  evalSuper(e, ctx) {
    const name = e.method || ctx.fnName;
    if (!ctx.cls || !ctx.cls.parent) throw runtimeError(`"super" used outside of a class method.`, e.line);
    const args = e.args.map((a) => this.evalExpr(a, ctx));
    const m = ctx.cls.parent.findMethod(name);
    if (m) return this.invoke(m.fn, m.cls, ctx.self, args, e.line, name);
    const nat = ctx.cls.parent.findNative(name);
    if (nat) return nat(ctx.self, args, e.line, ctx);
    if (name === "_init" || name.startsWith("_")) return null; // virtual methods with no parent body
    throw runtimeError(`Function "${name}()" not found in the parent class.`, e.line);
  }

  signalMethod(sig, name, args, line) {
    const obj = sig.obj;
    const list = () => {
      if (!obj.connections.has(sig.name)) obj.connections.set(sig.name, []);
      return obj.connections.get(sig.name);
    };
    switch (name) {
      case "connect": {
        const c = args[0];
        if (!(c instanceof GDCallable)) throw runtimeError(`Signal.connect() expects a Callable, got ${typeName(c)}.`, line);
        const l = list();
        if (l.some((x) => gdEquals(x, c))) {
          this.print(`Error (line ${line}): Signal "${sig.name}" is already connected to that callable.`, "err");
          return 1;
        }
        l.push(c);
        return 0;
      }
      case "disconnect": {
        const l = list();
        const i = l.findIndex((x) => gdEquals(x, args[0]));
        if (i < 0) throw runtimeError(`Attempt to disconnect a nonexistent connection from signal "${sig.name}".`, line);
        l.splice(i, 1);
        return null;
      }
      case "is_connected": return list().some((x) => gdEquals(x, args[0]));
      case "emit": this.emit(obj, sig.name, args, line); return null;
      case "get_connections": return list().map((c) => GDDict.from([["signal", sig], ["callable", c], ["flags", 0]]));
      case "get_name": return sig.name;
      case "get_object": return obj;
    }
    throw runtimeError(`Invalid call. Nonexistent function "${name}" in base "Signal".`, line);
  }

  emit(obj, name, args, line) {
    if (!obj.cls.findSignal(name)) throw runtimeError(`Can't emit nonexistent signal "${name}".`, line);
    const l = obj.connections.get(name);
    if (!l) return;
    for (const c of [...l]) this.callCallable(c, args, line);
  }

  callableMethod(c, name, args, line) {
    switch (name) {
      case "call": return this.callCallable(c, args, line);
      case "callv":
        if (!Array.isArray(args[0])) throw runtimeError(`callv() expects an Array.`, line);
        return this.callCallable(c, args[0], line);
      case "bind": return new GDCallable(c.kind, { ...c, bound: (c.bound || []).concat(args) });
      case "is_valid": return c.kind !== "method" || !(c.self instanceof GDObject) || !c.self.freed;
      case "get_method": return c.name || "";
      case "get_object": return c.self || null;
      case "is_null": return false;
    }
    throw runtimeError(`Invalid call. Nonexistent function "${name}" in base "Callable".`, line);
  }

  getAttr(base, name, ctx, line) {
    if (base === null || base === undefined) {
      throw runtimeError(`Invalid access to property or key "${name}" on a base object of type "null instance".`, line);
    }
    if (base instanceof GDObject) {
      const v = this.getMember(base, name, ctx, line);
      if (v !== undefined) return v;
      throw runtimeError(`Invalid access to property or key "${name}" on a base object of type "${this.className(base.cls)}".`, line);
    }
    if (base instanceof GDClass) {
      const k = base.findConst ? base.findConst(name) : null;
      if (k) return k.value;
      const sc = base.findStatic ? base.findStatic(name) : null;
      if (sc) return sc.statics.get(name);
      const m = base.findMethod ? base.findMethod(name) : null;
      if (m && m.fn.static) return new GDCallable("method", { self: base, name });
      if (name === "new") return new GDCallable("builtin", { name: "new", fn: (a, l) => this.instantiate(base, a, l) });
      throw runtimeError(`Cannot find member "${name}" in class "${this.className(base)}".`, line);
    }
    if (base instanceof GDSignal || base instanceof GDCallable) {
      throw runtimeError(`Invalid access to property "${name}" on a ${typeName(base)}.`, line);
    }
    if (base instanceof NativeType) return base.getConst(this, name, line);
    if (base && base.singletonName) return base.get(this, name, line);
    return getTypeAttr(this, base, name, line);
  }

  setAttr(base, name, v, ctx, line) {
    if (base instanceof GDObject) {
      if (this.setMember(base, name, v, ctx, line)) return;
      throw runtimeError(`Invalid assignment of property or key "${name}" with value of type "${typeName(v)}" on a base object of type "${this.className(base.cls)}".`, line);
    }
    if (base instanceof GDClass) {
      const sc = base.findStatic ? base.findStatic(name) : null;
      if (sc) { sc.statics.set(name, v); return; }
      throw runtimeError(`Cannot assign to "${name}" on class "${this.className(base)}".`, line);
    }
    if (base instanceof GDDict) {
      if (base.readOnly) throw runtimeError(`Cannot modify a read-only (constant) Dictionary.`, line);
      base.set(name, v);
      return;
    }
    throw runtimeError(`Invalid assignment of property "${name}" on a base object of type "${typeName(base)}".`, line);
  }

  normIndex(arr, idx, line, verb) {
    if (idx instanceof GDFloat) idx = Math.trunc(idx.v);
    if (typeof idx !== "number") throw runtimeError(`Invalid ${verb} index "${this.str(idx)}" (on base: "${typeName(arr)}"): index must be an int.`, line);
    const n = arr.length;
    const i = idx < 0 ? idx + n : idx;
    if (i < 0 || i >= n) throw runtimeError(`Out of bounds ${verb} index "${idx}" (on base: "${typeName(arr)}" of size ${n}).`, line);
    return i;
  }

  getIndex(base, idx, line) {
    if (Array.isArray(base)) {
      const i = this.normIndex(base, idx, line, "get");
      this.vizRead(base, i);
      return base[i];
    }
    if (base instanceof GDDict) {
      if (!base.has(idx)) throw runtimeError(`Invalid access to key ${this.repr(idx)} on a base object of type "Dictionary" (the key doesn't exist; use .get(key, default) or .has(key)).`, line);
      return base.get(idx);
    }
    if (typeof base === "string") {
      const i = this.normIndex(base, idx, line, "get");
      return base[i];
    }
    if (base instanceof Vec2) {
      if (idx === 0) return base.i ? base.x : F(base.x);
      if (idx === 1) return base.i ? base.y : F(base.y);
      throw runtimeError(`Out of bounds get index "${this.str(idx)}" (on base: "Vector2").`, line);
    }
    if (base instanceof GDObject) {
      if (typeof idx === "string") {
        const v = this.getMember(base, idx, null, line);
        if (v !== undefined) return v;
      }
      throw runtimeError(`Invalid access to property or key ${this.repr(idx)} on a base object of type "${this.className(base.cls)}".`, line);
    }
    if (base === null) throw runtimeError(`Invalid get index "${this.str(idx)}" (on base: "null instance").`, line);
    throw runtimeError(`Cannot index a value of type "${typeName(base)}".`, line);
  }

  setIndex(base, idx, v, line) {
    if (Array.isArray(base)) {
      if (base.readOnly) throw runtimeError(`Cannot modify a read-only (constant) Array.`, line);
      const i = this.normIndex(base, idx, line, "set");
      if (base.elemHint) v = this.coerce(v, base.elemHint, null, line, "array element");
      base[i] = v;
      this.vizWrite(base, i);
      return;
    }
    if (base instanceof GDDict) {
      if (base.readOnly) throw runtimeError(`Cannot modify a read-only (constant) Dictionary.`, line);
      base.set(idx, v);
      return;
    }
    if (base instanceof GDObject && typeof idx === "string") {
      if (this.setMember(base, idx, v, null, line)) return;
    }
    if (base === null) throw runtimeError(`Invalid set index "${this.str(idx)}" (on base: "null instance").`, line);
    throw runtimeError(`Cannot assign to an index of a value of type "${typeName(base)}".`, line);
  }

  setIndexValue(base, idx, v, line) {
    if (typeof base === "string") {
      const i = this.normIndex(base, idx, line, "set");
      if (typeof v !== "string") throw runtimeError(`Can only assign a String to a String index.`, line);
      return base.slice(0, i) + v + base.slice(i + 1);
    }
    if (base instanceof Vec2) {
      if (idx === 0) return setValueAttr(base, "x", v, line);
      if (idx === 1) return setValueAttr(base, "y", v, line);
    }
    throw runtimeError(`Out of bounds set index "${this.str(idx)}" (on base: "${typeName(base)}").`, line);
  }

  // ---------- operators ----------
  opError(op, a, b, line) {
    let hint = "";
    if (op === "+" && (typeof a === "string") !== (typeof b === "string")) {
      hint = " Use str() to turn the number into text, e.g. \"Score: \" + str(score).";
    } else if (op === "%" && (a instanceof GDFloat || b instanceof GDFloat)) {
      hint = " Use fmod() for floats.";
    }
    return runtimeError(`Invalid operands "${typeName(a)}" and "${typeName(b)}" for "${op}" operator.${hint}`, line);
  }

  binop(op, a, b, line) {
    const ia = typeof a === "number", ib = typeof b === "number";
    // Fast paths: int op int
    if (ia && ib) {
      switch (op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/":
          if (b === 0) throw runtimeError(`Division by zero error in operator "/".`, line);
          return Math.trunc(a / b);
        case "%":
          if (b === 0) throw runtimeError(`Modulo by zero error in operator "%".`, line);
          return a % b;
        case "**": return b >= 0 ? Math.trunc(a ** b) : 0;
        case "==": return a === b;
        case "!=": return a !== b;
        case "<": return a < b;
        case ">": return a > b;
        case "<=": return a <= b;
        case ">=": return a >= b;
        case "&": return Number(BigInt.asIntN(64, BigInt(a) & BigInt(b)));
        case "|": return Number(BigInt.asIntN(64, BigInt(a) | BigInt(b)));
        case "^": return Number(BigInt.asIntN(64, BigInt(a) ^ BigInt(b)));
        case "<<": return Number(BigInt.asIntN(64, BigInt(a) << BigInt(b)));
        case ">>": return Number(BigInt.asIntN(64, BigInt(a) >> BigInt(b)));
      }
    }
    if (isNum(a) && isNum(b)) {
      const x = num(a), y = num(b);
      switch (op) {
        case "+": return F(x + y);
        case "-": return F(x - y);
        case "*": return F(x * y);
        case "/": return F(x / y);
        case "**": return F(x ** y);
        case "==": return x === y;
        case "!=": return x !== y;
        case "<": return x < y;
        case ">": return x > y;
        case "<=": return x <= y;
        case ">=": return x >= y;
      }
      throw this.opError(op, a, b, line);
    }
    if (op === "==") return gdEquals(a, b);
    if (op === "!=") return !gdEquals(a, b);
    if (typeof a === "string") {
      if (op === "%") return formatPercent(this, a, b, line);
      if (typeof b === "string") {
        switch (op) {
          case "+": return a + b;
          case "<": return a < b;
          case ">": return a > b;
          case "<=": return a <= b;
          case ">=": return a >= b;
        }
      }
      throw this.opError(op, a, b, line);
    }
    if (Array.isArray(a) && Array.isArray(b) && op === "+") return a.concat(b);
    if (a instanceof Vec2 || b instanceof Vec2) return vecOp(this, op, a, b, line);
    if (a instanceof Color || b instanceof Color) return colorOp(this, op, a, b, line);
    throw this.opError(op, a, b, line);
  }

  unop(op, v, line) {
    if (op === "-") {
      if (typeof v === "number") return -v;
      if (v instanceof GDFloat) return F(-v.v);
      if (v instanceof Vec2) return new Vec2(-v.x, -v.y, v.i);
      if (v instanceof Color) return new Color(-v.r, -v.g, -v.b, -v.a);
    } else if (op === "+") {
      if (isNum(v) || v instanceof Vec2) return v;
    } else if (op === "~") {
      if (typeof v === "number") return ~v;
    }
    throw runtimeError(`Invalid operand of type "${typeName(v)}" for unary operator "${op}".`, line);
  }

  inOp(a, b, line) {
    if (Array.isArray(b)) { this.charge(b.length); return b.some((x) => gdEquals(x, a)); }
    if (b instanceof GDDict) return b.has(a);
    if (typeof b === "string") {
      if (typeof a !== "string") throw runtimeError(`Invalid operands "${typeName(a)}" and "String" for "in" operator.`, line);
      return b.includes(a);
    }
    if (b instanceof GDObject && typeof a === "string") return this.getMember(b, a, null, line) !== undefined;
    throw runtimeError(`Invalid operands "${typeName(a)}" and "${typeName(b)}" for "in" operator.`, line);
  }

  // ---------- types ----------
  resolveTypeName(name, ctx) {
    if (BUILTIN_TYPE_NAMES.has(name)) return name;
    const cls = this.lookupClassName(name, ctx && ctx.cls ? ctx.cls : this.mainClass);
    if (cls) return cls;
    // Enum type: look up constant dictionaries.
    const parts = name.split(".");
    let base = null;
    for (let c = ctx && ctx.cls; c && !base; c = c.outer) {
      const k = c.findConst ? c.findConst(parts[0]) : null;
      if (k) base = k.value;
    }
    if (!base && this.mainClass) {
      const k = this.mainClass.findConst(parts[0]);
      if (k) base = k.value;
    }
    for (let i = 1; base && i < parts.length; i++) {
      if (base instanceof GDClass) { const k = base.findConst(parts[i]); base = k ? k.value : null; } else base = null;
    }
    if (base instanceof GDDict && base.isEnum) return base;
    if (base instanceof GDClass) return base;
    return null;
  }

  isType(v, hint, ctx, line) {
    const name = hint.name;
    switch (name) {
      case "int": return typeof v === "number";
      case "float": return v instanceof GDFloat;
      case "String": case "StringName": return typeof v === "string";
      case "bool": return typeof v === "boolean";
      case "Array": return Array.isArray(v);
      case "Dictionary": return v instanceof GDDict;
      case "Vector2": return v instanceof Vec2 && !v.i;
      case "Vector2i": return v instanceof Vec2 && !!v.i;
      case "Color": return v instanceof Color;
      case "Rect2": return v instanceof Rect2;
      case "Callable": return v instanceof GDCallable;
      case "Signal": return v instanceof GDSignal;
      case "Variant": return true;
      case "Object": return v instanceof GDObject;
    }
    const t = this.resolveTypeName(name, ctx);
    if (!t) throw runtimeError(`Could not find type "${name}" in the current scope.`, line);
    if (t instanceof GDDict) return typeof v === "number";
    if (t instanceof GDClass) return v instanceof GDObject && v.cls.isA(t);
    return false;
  }

  coerce(v, hint, ctx, line, what, msgFn) {
    const name = hint.name;
    const fail = () => {
      if (msgFn) return runtimeError(msgFn(), line);
      return runtimeError(`Trying to assign value of type "${typeName(v)}" to ${what || "a value"} of type "${name}${hint.elem ? "[" + hint.elem.name + "]" : ""}".`, line);
    };
    switch (name) {
      case "Variant": return v;
      case "int":
        if (typeof v === "number") return v;
        if (v instanceof GDFloat) return Math.trunc(v.v);
        throw fail();
      case "float":
        if (v instanceof GDFloat) return v;
        if (typeof v === "number") return F(v);
        throw fail();
      case "String": case "StringName": case "NodePath":
        if (typeof v === "string") return v;
        throw fail();
      case "bool":
        if (typeof v === "boolean") return v;
        throw fail();
      case "Array":
        if (!Array.isArray(v)) throw fail();
        if (hint.elem) {
          for (let i = 0; i < v.length; i++) {
            v[i] = this.coerce(v[i], hint.elem, ctx, line, null, () =>
              `Array[${hint.elem.name}] can't hold a value of type "${typeName(v[i])}" (at index ${i}).`);
          }
          v.elemHint = hint.elem;
        }
        return v;
      case "Dictionary": if (v instanceof GDDict) return v; throw fail();
      case "Vector2": if (v instanceof Vec2) return v.i ? new Vec2(v.x, v.y) : v; throw fail();
      case "Vector2i": if (v instanceof Vec2) return v.i ? v : new Vec2(Math.trunc(v.x), Math.trunc(v.y), true); throw fail();
      case "Color": if (v instanceof Color) return v; throw fail();
      case "Rect2": if (v instanceof Rect2) return v; throw fail();
      case "Callable": if (v instanceof GDCallable || v === null) return v; throw fail();
      case "Signal": if (v instanceof GDSignal) return v; throw fail();
      case "void": return null;
    }
    if (v === null) return null;
    const t = this.resolveTypeName(name, ctx);
    if (!t) throw runtimeError(`Could not find type "${name}" in the current scope.`, line);
    if (t instanceof GDDict) {
      if (typeof v === "number") return v;
      throw fail();
    }
    if (t instanceof GDClass) {
      if (v instanceof GDObject && v.cls.isA(t)) return v;
      throw fail();
    }
    throw fail();
  }

  // ---------- scene tree: _process and _draw ----------
  treeNodes(root) {
    const out = [];
    const walk = (o) => {
      if (o.freed) return;
      out.push(o);
      const n = o.fields.get("__node");
      if (n) for (const c of n.children) walk(c);
    };
    walk(root);
    return out;
  }

  hasProcess(root) {
    return this.treeNodes(root).some((o) => o.cls.findMethod("_process") || o.cls.findMethod("_physics_process"));
  }

  hasDraw(root) {
    return this.treeNodes(root).some((o) => o.cls.findMethod("_draw"));
  }

  processFrame(root, delta, stepsPerFrame) {
    this.steps = 0;
    if (stepsPerFrame) this.maxSteps = stepsPerFrame;
    return this.guard(() => {
      for (const o of this.treeNodes(root)) {
        const n = o.fields.get("__node");
        if (o.freed || (n && !n.processing)) continue;
        if (o.cls.findMethod("_physics_process")) this.callIfExists(o, "_physics_process", [F(delta)]);
        if (!o.freed && o.cls.findMethod("_process")) this.callIfExists(o, "_process", [F(delta)]);
      }
    });
  }

  // Returns [{m: [a,b,c,d,e,f], cmds}] in draw order, re-running _draw() only for dirty nodes.
  collectDrawList(root) {
    return this.guard(() => {
      const list = [];
      const walk = (o, parentM) => {
        if (o.freed) return;
        const n = o.fields.get("__node");
        if (!n) return;
        let m = parentM;
        const isCanvas = o.cls.isNamed("CanvasItem");
        if (isCanvas && !n.visible) return;
        if (o.cls.isNamed("Node2D")) {
          const c = Math.cos(n.rotation), s = Math.sin(n.rotation);
          const local = [c * n.scale.x, s * n.scale.x, -s * n.scale.y, c * n.scale.y, n.position.x, n.position.y];
          m = mulM(parentM, local);
        }
        if (isCanvas && o.cls.findMethod("_draw")) {
          if (n.dirty) {
            n.cmds = [];
            const prev = this.drawing;
            this.drawing = o;
            try { this.callIfExists(o, "_draw", []); } finally { this.drawing = prev; }
            n.dirty = false;
          }
          list.push({ m, cmds: n.cmds });
        }
        for (const ch of n.children) walk(ch, m);
      };
      walk(root, [1, 0, 0, 1, 0, 0]);
      return list;
    });
  }

  // ---------- visualizer hooks ----------
  vizRead(arr, i) {
    if (!this.viz.watched.size) return;
    const w = this.viz.watched.get(arr);
    if (w) this.viz.pending.reads.push(w.row === undefined ? [w.id, i] : [w.id, w.row, i]);
  }

  vizWrite(arr, i) {
    if (!this.viz.watched.size) return;
    const w = this.viz.watched.get(arr);
    if (w) {
      this.viz.pending.writes.push(w.row === undefined ? [w.id, i] : [w.id, w.row, i]);
      this.vizFrame();
    }
  }

  vizMutation(arr, method) {
    const w = this.viz.watched.get(arr);
    if (!w) return;
    const mutating = ["append", "push_back", "push_front", "insert", "remove_at", "erase", "pop_back", "pop_front",
      "pop_at", "sort", "sort_custom", "reverse", "shuffle", "fill", "resize", "clear", "append_array"];
    if (mutating.includes(method)) {
      if (w.grid) this.vizRegisterRows(w.root, w.id);
      this.vizFrame();
    }
  }

  vizRegisterRows(root, id) {
    root.forEach((row, r) => {
      if (Array.isArray(row)) this.viz.watched.set(row, { id, row: r, root });
    });
  }

  vizWatch(value, label) {
    if (!Array.isArray(value)) throw runtimeError(`viz_watch() expects an Array (or an Array of Arrays for a grid).`, this.currentLine());
    const id = this.viz.roots ? this.viz.roots.length : 0;
    if (!this.viz.roots) this.viz.roots = [];
    const grid = value.length > 0 && value.every((r) => Array.isArray(r));
    this.viz.roots.push({ value, label: label || "", grid });
    this.viz.watched.set(value, { id, root: value, grid });
    if (grid) this.vizRegisterRows(value, id);
    this.vizFrame();
  }

  vizFrame() {
    const v = this.viz;
    if (v.frames.length >= 4000) { v.truncated = true; v.pending = { reads: [], writes: [] }; return; }
    const snap = v.roots.map((r) => (r.grid ? r.value.map((row) => (Array.isArray(row) ? row.map((x) => this.vizCell(x)) : [])) : r.value.map((x) => this.vizCell(x))));
    v.frames.push({ data: snap, reads: v.pending.reads, writes: v.pending.writes, note: v.note, line: this.currentLine() });
    v.pending = { reads: [], writes: [] };
  }

  vizCell(x) {
    if (typeof x === "number") return x;
    if (x instanceof GDFloat) return x.v;
    if (typeof x === "boolean") return x ? 1 : 0;
    return this.str(x);
  }
}

function mulM(a, b) {
  return [
    a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function isSuperCallStmt(s) {
  return s.type === "ExprStmt" && s.expr.type === "SuperCall" && (s.expr.method === null || s.expr.method === "_init");
}

function vecOp(rt, op, a, b, line) {
  const va = a instanceof Vec2, vb = b instanceof Vec2;
  const isI = (va ? a.i : true) && (vb ? b.i : true) && !(a instanceof GDFloat) && !(b instanceof GDFloat);
  const mk = (x, y) => (isI ? new Vec2(Math.trunc(x), Math.trunc(y), true) : new Vec2(x, y));
  if (va && vb) {
    switch (op) {
      case "+": return mk(a.x + b.x, a.y + b.y);
      case "-": return mk(a.x - b.x, a.y - b.y);
      case "*": return mk(a.x * b.x, a.y * b.y);
      case "/": return mk(a.x / b.x, a.y / b.y);
      case "<": return a.x < b.x || (a.x === b.x && a.y < b.y);
      case ">": return a.x > b.x || (a.x === b.x && a.y > b.y);
      case "<=": return !(a.x > b.x || (a.x === b.x && a.y > b.y));
      case ">=": return !(a.x < b.x || (a.x === b.x && a.y < b.y));
    }
  } else if (va && isNum(b)) {
    const s = num(b);
    switch (op) {
      case "*": return mk(a.x * s, a.y * s);
      case "/":
        if (a.i && s === 0) throw runtimeError(`Division by zero error in operator "/".`, line);
        return mk(a.x / s, a.y / s);
    }
  } else if (vb && isNum(a) && op === "*") {
    const s = num(a);
    return mk(b.x * s, b.y * s);
  }
  throw rt.opError(op, a, b, line);
}

function colorOp(rt, op, a, b, line) {
  const ca = a instanceof Color, cb = b instanceof Color;
  if (ca && cb) {
    switch (op) {
      case "+": return new Color(a.r + b.r, a.g + b.g, a.b + b.b, a.a + b.a);
      case "-": return new Color(a.r - b.r, a.g - b.g, a.b - b.b, a.a - b.a);
      case "*": return new Color(a.r * b.r, a.g * b.g, a.b * b.b, a.a * b.a);
    }
  } else if (ca && isNum(b)) {
    const s = num(b);
    if (op === "*") return new Color(a.r * s, a.g * s, a.b * s, a.a * s);
    if (op === "/") return new Color(a.r / s, a.g / s, a.b / s, a.a / s);
  }
  throw rt.opError(op, a, b, line);
}

export { Scope, fmtFloat };
