// Runtime value representations.
//   null            -> null
//   bool            -> true / false
//   int             -> JS number (always an integer)
//   float           -> GDFloat
//   String          -> JS string
//   Array           -> JS array
//   Dictionary      -> GDDict
//   Vector2/Color/Rect2 -> Vec2 / Color / Rect2 (immutable)
//   Object          -> GDObject
//   Callable/Signal -> GDCallable / GDSignal

export class GDFloat {
  constructor(v) { this.v = v; }
}

export const isInt = (v) => typeof v === "number";
export const isFloat = (v) => v instanceof GDFloat;
export const isNum = (v) => typeof v === "number" || v instanceof GDFloat;
export const num = (v) => (typeof v === "number" ? v : v.v);
export const F = (v) => new GDFloat(v);

export class Vec2 {
  // i = true for Vector2i (integer components)
  constructor(x, y, i = false) { this.x = x; this.y = y; this.i = i; }
}
export class Color {
  constructor(r, g, b, a = 1) { this.r = r; this.g = g; this.b = b; this.a = a; }
  css() {
    const c = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255);
    return `rgba(${c(this.r)},${c(this.g)},${c(this.b)},${Math.max(0, Math.min(1, this.a))})`;
  }
}
export class Rect2 {
  constructor(x, y, w, h) { this.x = x; this.y = y; this.w = w; this.h = h; }
}

let nextObjectId = 1;
const objectIds = new WeakMap();
export function objectId(o) {
  let id = objectIds.get(o);
  if (!id) { id = nextObjectId++; objectIds.set(o, id); }
  return id;
}

export function hashKey(k) {
  if (k === null || k === undefined) return "n";
  switch (typeof k) {
    case "boolean": return k ? "b1" : "b0";
    case "number": return "i" + k;
    case "string": return "s" + k;
  }
  if (k instanceof GDFloat) return Number.isInteger(k.v) ? "i" + k.v : "f" + k.v;
  if (k instanceof Vec2) return `v${k.i ? "i" : ""}${k.x},${k.y}`;
  if (k instanceof Color) return `c${k.r},${k.g},${k.b},${k.a}`;
  if (Array.isArray(k)) return "a[" + k.map(hashKey).join(",") + "]";
  return "o" + objectId(k);
}

export class GDDict {
  constructor() { this.map = new Map(); }
  get size() { return this.map.size; }
  has(k) { return this.map.has(hashKey(k)); }
  get(k) { const e = this.map.get(hashKey(k)); return e ? e[1] : undefined; }
  set(k, v) {
    const h = hashKey(k);
    const e = this.map.get(h);
    if (e) e[1] = v; else this.map.set(h, [k, v]);
  }
  delete(k) { return this.map.delete(hashKey(k)); }
  keys() { return [...this.map.values()].map((e) => e[0]); }
  values() { return [...this.map.values()].map((e) => e[1]); }
  entries() { return [...this.map.values()]; }
  clear() { this.map.clear(); }
  static from(pairs) { const d = new GDDict(); for (const [k, v] of pairs) d.set(k, v); return d; }
}

export class GDClass {
  constructor(name, parent) {
    this.name = name;
    this.parent = parent || null;
    this.vars = [];             // member var AST nodes, in order
    this.varIndex = new Map();  // name -> var node
    this.methods = new Map();   // name -> Func AST node
    this.consts = new Map();    // name -> value
    this.signals = new Map();   // name -> params
    this.statics = new Map();   // static var storage
    this.staticDecls = new Map();
    this.inner = new Map();     // inner classes
    this.native = false;
    this.nativeMethods = null;  // for built-in classes: name -> fn(rt, self, args, line)
    this.nativeProps = null;    // name -> default value factory
    this.outer = null;
  }
  isA(other) {
    for (let c = this; c; c = c.parent) if (c === other) return true;
    return false;
  }
  isNamed(name) {
    for (let c = this; c; c = c.parent) if (c.name === name) return true;
    return false;
  }
  findMethod(name) {
    for (let c = this; c; c = c.parent) {
      if (c.methods.has(name)) return { cls: c, fn: c.methods.get(name) };
    }
    return null;
  }
  findNative(name) {
    for (let c = this; c; c = c.parent) {
      if (c.nativeMethods && c.nativeMethods[name]) return c.nativeMethods[name];
    }
    return null;
  }
  findVar(name) {
    for (let c = this; c; c = c.parent) if (c.varIndex.has(name)) return c.varIndex.get(name);
    return null;
  }
  findConst(name) {
    for (let c = this; c; c = c.parent) {
      if (c.consts.has(name)) return { value: c.consts.get(name) };
      if (c.inner.has(name)) return { value: c.inner.get(name) };
    }
    return null;
  }
  findStatic(name) {
    for (let c = this; c; c = c.parent) if (c.staticDecls.has(name)) return c;
    return null;
  }
  findSignal(name) {
    for (let c = this; c; c = c.parent) if (c.signals.has(name)) return true;
    return false;
  }
  nativeBase() {
    for (let c = this; c; c = c.parent) if (c.native) return c;
    return null;
  }
}

export class GDObject {
  constructor(cls) {
    this.cls = cls;
    this.fields = new Map();
    this.connections = new Map(); // signal name -> [GDCallable]
    this.freed = false;
  }
}

export class GDCallable {
  // kind: "method" (self + method name), "lambda" (closure), "builtin" (js fn)
  constructor(kind, data) { Object.assign(this, { kind }, data); }
}

export class GDSignal {
  constructor(obj, name) { this.obj = obj; this.name = name; }
}

// ---------- type names ----------
export function typeName(v) {
  if (v === null || v === undefined) return "Nil";
  switch (typeof v) {
    case "boolean": return "bool";
    case "number": return "int";
    case "string": return "String";
  }
  if (v instanceof GDFloat) return "float";
  if (Array.isArray(v)) return "Array";
  if (v instanceof GDDict) return "Dictionary";
  if (v instanceof Vec2) return v.i ? "Vector2i" : "Vector2";
  if (v instanceof Color) return "Color";
  if (v instanceof Rect2) return "Rect2";
  if (v instanceof GDCallable) return "Callable";
  if (v instanceof GDSignal) return "Signal";
  if (v instanceof GDObject) return v.cls.name || "Object";
  if (v instanceof GDClass) return "GDScript";
  return "Object";
}

export const TYPE_IDS = {
  Nil: 0, bool: 1, int: 2, float: 3, String: 4, Vector2: 5, Vector2i: 6, Rect2: 7,
  Color: 20, Object: 24, Callable: 25, Signal: 26, Dictionary: 27, Array: 28,
};

export function typeId(v) {
  const n = typeName(v);
  if (n in TYPE_IDS) return TYPE_IDS[n];
  return TYPE_IDS.Object;
}

// ---------- formatting ----------
export function fmtFloat(v) {
  if (Number.isNaN(v)) return "nan";
  if (v === Infinity) return "inf";
  if (v === -Infinity) return "-inf";
  if (Number.isInteger(v) && Math.abs(v) < 1e16) return (Object.is(v, -0) ? "-0" : String(v)) + ".0";
  const r = parseFloat(v.toPrecision(14));
  let s = String(r);
  if (Number.isInteger(r) && !s.includes("e")) s += ".0";
  return s;
}

// toStr is passed in by the interpreter so objects can use _to_string().
export function stringify(v, objStr, nested = false, seen = new Set()) {
  if (v === null || v === undefined) return "<null>";
  switch (typeof v) {
    case "boolean": return v ? "true" : "false";
    case "number": return String(v);
    case "string": return nested ? JSON.stringify(v) : v;
  }
  if (v instanceof GDFloat) return fmtFloat(v.v);
  if (Array.isArray(v)) {
    if (seen.has(v)) return "[...]";
    seen.add(v);
    const s = "[" + v.map((x) => stringify(x, objStr, true, seen)).join(", ") + "]";
    seen.delete(v);
    return s;
  }
  if (v instanceof GDDict) {
    if (seen.has(v)) return "{...}";
    seen.add(v);
    const parts = v.entries().map(([k, x]) => stringify(k, objStr, true, seen) + ": " + stringify(x, objStr, true, seen));
    seen.delete(v);
    return parts.length ? "{ " + parts.join(", ") + " }" : "{  }";
  }
  if (v instanceof Vec2) return v.i ? `(${v.x}, ${v.y})` : `(${fmtFloat(v.x)}, ${fmtFloat(v.y)})`;
  if (v instanceof Color) return `(${fmtFloat(v.r)}, ${fmtFloat(v.g)}, ${fmtFloat(v.b)}, ${fmtFloat(v.a)})`;
  if (v instanceof Rect2) return `[P: (${fmtFloat(v.x)}, ${fmtFloat(v.y)}), S: (${fmtFloat(v.w)}, ${fmtFloat(v.h)})]`;
  if (v instanceof GDCallable) {
    if (v.kind === "method") return `${typeName(v.self)}::${v.name}`;
    if (v.kind === "lambda") return v.name ? `${v.name}(lambda)` : "<anonymous lambda>(lambda)";
    return `${v.name || "builtin"}`;
  }
  if (v instanceof GDSignal) return `${typeName(v.obj)}::[signal]${v.name}`;
  if (v instanceof GDClass) return `<GDScript#${objectId(v)}>`;
  if (v instanceof GDObject) return objStr(v);
  return String(v);
}

export function truthy(v) {
  if (v === null || v === undefined) return false;
  switch (typeof v) {
    case "boolean": return v;
    case "number": return v !== 0;
    case "string": return v.length > 0;
  }
  if (v instanceof GDFloat) return v.v !== 0;
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof GDDict) return v.size > 0;
  if (v instanceof Vec2) return v.x !== 0 || v.y !== 0;
  if (v instanceof GDObject) return !v.freed;
  return true;
}

export function gdEquals(a, b) {
  if (isNum(a) && isNum(b)) return num(a) === num(b);
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;
  if (typeof a !== "object" || typeof b !== "object") return a === b;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!gdEquals(a[i], b[i])) return false;
    return true;
  }
  if (a instanceof GDDict) {
    if (!(b instanceof GDDict) || a.size !== b.size) return false;
    for (const [k, v] of a.entries()) {
      if (!b.has(k) || !gdEquals(v, b.get(k))) return false;
    }
    return true;
  }
  if (a instanceof Vec2) return b instanceof Vec2 && a.i === b.i && a.x === b.x && a.y === b.y;
  if (a instanceof Color) return b instanceof Color && a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a;
  if (a instanceof Rect2) return b instanceof Rect2 && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
  if (a instanceof GDCallable && b instanceof GDCallable) {
    if (a.kind !== b.kind) return false;
    if (a.kind === "method") return a.self === b.self && a.name === b.name;
    return a === b;
  }
  if (a instanceof GDSignal && b instanceof GDSignal) return a.obj === b.obj && a.name === b.name;
  return a === b;
}

export function deepCopy(v, deep) {
  if (Array.isArray(v)) return v.map((x) => (deep ? deepCopy(x, true) : x));
  if (v instanceof GDDict) {
    const d = new GDDict();
    for (const [k, x] of v.entries()) d.set(k, deep ? deepCopy(x, true) : x);
    return d;
  }
  return v;
}
