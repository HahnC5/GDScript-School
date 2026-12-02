// Recursive-descent parser: tokens -> AST for a GDScript 4 subset.
import { tokenize } from "./lexer.js";
import { parseError } from "./errors.js";
import { GDFloat } from "./values.js";

const ASSIGN_OPS = new Set(["=", "+=", "-=", "*=", "/=", "%=", "**=", "&=", "|=", "^=", "<<=", ">>="]);

function describe(t) {
  if (!t) return "end of file";
  switch (t.type) {
    case "NEWLINE": return "end of line";
    case "INDENT": return "indent";
    case "DEDENT": return "dedent";
    case "EOF": return "end of file";
    case "STRING": return "string";
    case "INT": case "FLOAT": return "number";
    case "IDENT": return `identifier "${t.value}"`;
    default: return `"${t.value}"`;
  }
}

export class Parser {
  constructor(src) {
    this.toks = tokenize(src);
    this.p = 0;
    this.lambdaCount = 0;
  }

  // ---------- token helpers ----------
  peek(o = 0) { return this.toks[this.p + o]; }
  next() { return this.toks[this.p++]; }
  isOp(v, o = 0) { const t = this.peek(o); return t.type === "OP" && t.value === v; }
  isKw(v, o = 0) { const t = this.peek(o); return t.type === "KW" && t.value === v; }
  isType(type, o = 0) { return this.peek(o).type === type; }
  acceptOp(v) { if (this.isOp(v)) { return this.next(); } return null; }
  acceptKw(v) { if (this.isKw(v)) { return this.next(); } return null; }
  expectOp(v, ctx) {
    if (this.isOp(v)) return this.next();
    throw parseError(`Expected "${v}"${ctx ? " " + ctx : ""}, found ${describe(this.peek())}.`, this.peek());
  }
  expectKw(v, ctx) {
    if (this.isKw(v)) return this.next();
    throw parseError(`Expected "${v}"${ctx ? " " + ctx : ""}, found ${describe(this.peek())}.`, this.peek());
  }
  expectIdent(ctx) {
    const t = this.peek();
    if (t.type === "IDENT") return this.next();
    throw parseError(`Expected ${ctx || "identifier"}, found ${describe(t)}.`, t);
  }
  expectNewline(ctx) {
    const t = this.peek();
    if (t.type === "NEWLINE") { this.next(); return; }
    if (t.type === "EOF" || t.type === "DEDENT") return;
    throw parseError(`Expected end of line${ctx ? " after " + ctx : ""}, found ${describe(t)}.`, t);
  }
  skipNewlines() { while (this.isType("NEWLINE")) this.next(); }

  // ---------- program / class body ----------
  parseProgram() {
    const cls = { type: "Class", name: null, extends: null, members: [], line: 1, isMain: true };
    this.skipNewlines();
    while (!this.isType("EOF")) {
      if (this.isType("INDENT")) {
        throw parseError("Unexpected indent at the top level of the script.", this.peek());
      }
      this.parseMember(cls);
      this.skipNewlines();
    }
    return cls;
  }

  parseClassBody(cls) {
    this.expectOp(":", "after class declaration");
    this.expectNewline("class declaration");
    if (!this.isType("INDENT")) throw parseError("Expected an indented block after class declaration.", this.peek());
    this.next();
    this.skipNewlines();
    while (!this.isType("DEDENT") && !this.isType("EOF")) {
      this.parseMember(cls);
      this.skipNewlines();
    }
    if (this.isType("DEDENT")) this.next();
  }

  parseMember(cls) {
    const t = this.peek();
    // Annotations (@export, @onready, @tool ...) are accepted and ignored.
    if (this.isOp("@")) {
      this.next();
      this.expectIdent("annotation name");
      if (this.isOp("(")) { this.next(); this.parseArgs(")"); }
      if (this.isType("NEWLINE")) this.next();
      return;
    }
    if (t.type === "KW") {
      switch (t.value) {
        case "extends": {
          this.next();
          cls.extends = this.parseExtendsTarget();
          this.expectNewline("extends");
          return;
        }
        case "class_name": {
          this.next();
          cls.name = this.expectIdent("class name").value;
          if (this.acceptKw("extends")) cls.extends = this.parseExtendsTarget();
          this.expectNewline("class_name");
          return;
        }
        case "var": cls.members.push(this.parseVarDecl(false, true)); return;
        case "const": cls.members.push(this.parseConstDecl(true)); return;
        case "func": cls.members.push(this.parseFunc(false)); return;
        case "static": {
          this.next();
          if (this.isKw("func")) { cls.members.push(this.parseFunc(true)); return; }
          if (this.isKw("var")) { cls.members.push(this.parseVarDecl(true, true)); return; }
          throw parseError(`Expected "func" or "var" after "static".`, this.peek());
        }
        case "signal": cls.members.push(this.parseSignal()); return;
        case "enum": cls.members.push(this.parseEnum()); return;
        case "class": {
          this.next();
          const name = this.expectIdent("class name");
          const inner = { type: "Class", name: name.value, extends: null, members: [], line: name.line };
          if (this.acceptKw("extends")) inner.extends = this.parseExtendsTarget();
          this.parseClassBody(inner);
          cls.members.push(inner);
          return;
        }
      }
    }
    if (t.type === "OP" && t.value === ";") { this.next(); return; }
    throw parseError(
      `Unexpected ${describe(t)} in class body. Statements must go inside a function, such as func _ready():`,
      t,
    );
  }

  parseExtendsTarget() {
    if (this.isType("STRING")) return this.next().value;
    let name = this.expectIdent("class to extend").value;
    while (this.acceptOp(".")) name += "." + this.expectIdent("class name").value;
    return name;
  }

  parseTypeHint() {
    const t = this.peek();
    if (t.type === "KW" && t.value === "void") { this.next(); return { name: "void" }; }
    if (t.type === "KW" && t.value === "null") { this.next(); return { name: "null" }; }
    let name = this.expectIdent("type").value;
    while (this.isOp(".") && this.isType("IDENT", 1)) { this.next(); name += "." + this.next().value; }
    const hint = { name };
    if (this.acceptOp("[")) {
      hint.elem = this.parseTypeHint();
      if (this.acceptOp(",")) hint.valueElem = this.parseTypeHint();
      this.expectOp("]", "to close typed collection");
    }
    return hint;
  }

  parseVarDecl(isStatic, isMember) {
    const kw = this.expectKw("var");
    const name = this.expectIdent("variable name");
    const node = { type: "Var", name: name.value, typeHint: null, value: null, inferred: false, static: isStatic, line: kw.line };
    if (this.acceptOp(":=")) {
      node.inferred = true;
      node.value = this.parseExpression();
    } else {
      if (this.isOp(":") && !(isMember && (this.isType("NEWLINE", 1) || this.isIdentWord("set", 1) || this.isIdentWord("get", 1)))) {
        this.next();
        node.typeHint = this.parseTypeHint();
      }
      if (this.acceptOp("=")) node.value = this.parseExpression();
    }
    if (isMember && this.isOp(":")) {
      this.next();
      this.parseAccessors(node);
      return node;
    }
    this.expectNewline("variable declaration");
    return node;
  }

  isIdentWord(word, o = 0) { const t = this.peek(o); return t.type === "IDENT" && t.value === word; }

  // var x: set = _set_x, get = _get_x   OR an indented set(value): / get: block
  parseAccessors(node) {
    if (this.isType("NEWLINE")) {
      this.next();
      if (!this.isType("INDENT")) throw parseError("Expected an indented setter/getter block.", this.peek());
      this.next();
      this.skipNewlines();
      while (!this.isType("DEDENT") && !this.isType("EOF")) {
        const w = this.expectIdent("set or get");
        if (w.value === "set") {
          this.expectOp("(");
          const param = this.expectIdent("setter parameter").value;
          if (this.acceptOp(":")) this.parseTypeHint();
          this.expectOp(")");
          node.setter = { param, body: this.parseBlock("setter"), line: w.line };
        } else if (w.value === "get") {
          node.getter = { body: this.parseBlock("getter"), line: w.line };
        } else {
          throw parseError(`Expected "set" or "get", found "${w.value}".`, w);
        }
        this.skipNewlines();
      }
      if (this.isType("DEDENT")) this.next();
      return;
    }
    for (;;) {
      const w = this.expectIdent("set or get");
      this.expectOp("=");
      const fn = this.expectIdent("function name").value;
      if (w.value === "set") node.setterFunc = fn;
      else if (w.value === "get") node.getterFunc = fn;
      else throw parseError(`Expected "set" or "get", found "${w.value}".`, w);
      if (!this.acceptOp(",")) break;
    }
    this.expectNewline("property accessors");
  }

  parseConstDecl() {
    const kw = this.expectKw("const");
    const name = this.expectIdent("constant name");
    let typeHint = null;
    if (this.acceptOp(":=")) {
      const value = this.parseExpression();
      this.expectNewline("constant");
      return { type: "Const", name: name.value, typeHint, value, line: kw.line };
    }
    if (this.acceptOp(":")) typeHint = this.parseTypeHint();
    this.expectOp("=", "in constant declaration (constants need a value)");
    const value = this.parseExpression();
    this.expectNewline("constant");
    return { type: "Const", name: name.value, typeHint, value, line: kw.line };
  }

  parseParams() {
    this.expectOp("(", "after function name");
    const params = [];
    while (!this.isOp(")")) {
      const name = this.expectIdent("parameter name");
      const p = { name: name.value, typeHint: null, default: null, inferred: false };
      if (this.acceptOp(":=")) { p.inferred = true; p.default = this.parseExpression(); }
      else {
        if (this.acceptOp(":")) p.typeHint = this.parseTypeHint();
        if (this.acceptOp("=")) p.default = this.parseExpression();
      }
      if (!p.default && params.some((q) => q.default)) {
        throw parseError(`Parameter "${p.name}" needs a default value because it comes after a parameter with one.`, name);
      }
      params.push(p);
      if (!this.acceptOp(",")) break;
    }
    this.expectOp(")", "to close parameter list");
    return params;
  }

  parseFunc(isStatic) {
    const kw = this.expectKw("func");
    const name = this.expectIdent("function name");
    const params = this.parseParams();
    let returnType = null;
    if (this.acceptOp("->")) returnType = this.parseTypeHint();
    const body = this.parseBlock(`function "${name.value}"`);
    return { type: "Func", name: name.value, params, returnType, body, static: isStatic, line: kw.line };
  }

  parseSignal() {
    const kw = this.expectKw("signal");
    const name = this.expectIdent("signal name");
    let params = [];
    if (this.isOp("(")) params = this.parseParams().map((p) => p.name);
    this.expectNewline("signal");
    return { type: "Signal", name: name.value, params, line: kw.line };
  }

  parseEnum() {
    const kw = this.expectKw("enum");
    let name = null;
    if (this.isType("IDENT")) name = this.next().value;
    this.expectOp("{", "to start enum");
    const entries = [];
    while (!this.isOp("}")) {
      const id = this.expectIdent("enum value name");
      let value = null;
      if (this.acceptOp("=")) value = this.parseExpression();
      entries.push({ name: id.value, value });
      if (!this.acceptOp(",")) break;
    }
    this.expectOp("}", "to close enum");
    this.expectNewline("enum");
    return { type: "Enum", name, entries, line: kw.line };
  }

  // ---------- blocks & statements ----------
  // Parses ":" followed by either an indented block or same-line simple statements.
  parseBlock(ctx) {
    const colon = this.peek();
    this.expectOp(":", `after ${ctx}`);
    if (this.isType("NEWLINE")) {
      this.next();
      if (!this.isType("INDENT")) {
        throw parseError(`Expected an indented block after ${ctx}.`, this.peek().type === "EOF" ? colon : this.peek());
      }
      this.next();
      const stmts = [];
      this.skipNewlines();
      while (!this.isType("DEDENT") && !this.isType("EOF")) {
        stmts.push(...this.parseStatement());
        this.skipNewlines();
      }
      if (this.isType("DEDENT")) this.next();
      return stmts;
    }
    const stmts = this.parseSimpleStatements(false);
    this.expectNewline();
    return stmts;
  }

  parseSimpleStatements(inline) {
    const stmts = [this.parseSimpleStatement()];
    while (this.isOp(";")) {
      this.next();
      if (this.isType("NEWLINE") || this.isType("EOF")) break;
      if (inline && (this.isOp(")") || this.isOp(",") || this.isOp("]") || this.isOp("}"))) break;
      stmts.push(this.parseSimpleStatement());
    }
    return stmts;
  }

  parseSimpleStatement() {
    const t = this.peek();
    if (t.type === "KW") {
      switch (t.value) {
        case "pass": this.next(); return { type: "Pass", line: t.line };
        case "break": this.next(); return { type: "Break", line: t.line };
        case "continue": this.next(); return { type: "Continue", line: t.line };
        case "breakpoint": this.next(); return { type: "Pass", line: t.line };
        case "return": {
          this.next();
          let value = null;
          if (!this.isType("NEWLINE") && !this.isType("EOF") && !this.isType("DEDENT") && !this.isOp(";") &&
              !this.isOp(")") && !this.isOp(",") && !this.isOp("]") && !this.isOp("}")) {
            value = this.parseExpression();
          }
          return { type: "Return", value, line: t.line };
        }
        case "var": {
          this.next();
          const name = this.expectIdent("variable name");
          const node = { type: "VarStmt", name: name.value, typeHint: null, value: null, inferred: false, line: t.line };
          if (this.acceptOp(":=")) { node.inferred = true; node.value = this.parseExpression(); }
          else {
            if (this.acceptOp(":")) node.typeHint = this.parseTypeHint();
            if (this.acceptOp("=")) node.value = this.parseExpression();
          }
          return node;
        }
        case "const": {
          this.next();
          const name = this.expectIdent("constant name");
          if (this.acceptOp(":")) this.parseTypeHint();
          else if (this.acceptOp(":=")) {
            return { type: "ConstStmt", name: name.value, value: this.parseExpression(), line: t.line };
          }
          this.expectOp("=", "in constant declaration");
          return { type: "ConstStmt", name: name.value, value: this.parseExpression(), line: t.line };
        }
        case "assert": {
          this.next();
          this.expectOp("(", "after assert");
          const cond = this.parseExpression();
          let message = null;
          if (this.acceptOp(",")) message = this.parseExpression();
          this.expectOp(")", "to close assert");
          return { type: "Assert", cond, message, line: t.line };
        }
      }
    }
    const expr = this.parseExpression();
    const op = this.peek();
    if (op.type === "OP" && ASSIGN_OPS.has(op.value)) {
      this.next();
      if (!["Ident", "Attr", "Index"].includes(expr.type)) {
        throw parseError("Assignment is not allowed to this expression.", op);
      }
      const value = this.parseExpression();
      return { type: "Assign", op: op.value, target: expr, value, line: op.line };
    }
    return { type: "ExprStmt", expr, line: t.line };
  }

  parseStatement() {
    const t = this.peek();
    if (t.type === "KW") {
      switch (t.value) {
        case "if": return [this.parseIf()];
        case "while": {
          this.next();
          const cond = this.parseExpression();
          const body = this.parseBlock("while condition");
          return [{ type: "While", cond, body, line: t.line }];
        }
        case "for": {
          this.next();
          const v = this.expectIdent("loop variable name");
          let typeHint = null;
          if (this.acceptOp(":")) typeHint = this.parseTypeHint();
          this.expectKw("in", "after for loop variable");
          const iter = this.parseExpression();
          const body = this.parseBlock("for loop");
          return [{ type: "For", varName: v.value, typeHint, iter, body, line: t.line }];
        }
        case "match": return [this.parseMatch()];
        case "func":
          throw parseError("Functions can't be declared inside other functions. Use a lambda: var f = func(x): return x", t);
        case "elif": case "else":
          throw parseError(`"${t.value}" without a matching "if" (check your indentation).`, t);
        case "class": case "signal": case "enum": case "static": case "extends": case "class_name":
          throw parseError(`"${t.value}" can only be used at the top level of a class, not inside a function.`, t);
      }
    }
    if (t.type === "OP" && t.value === "@") {
      throw parseError("Annotations are only allowed on class members.", t);
    }
    const stmts = this.parseSimpleStatements(false);
    this.expectNewline("statement");
    return stmts;
  }

  parseIf() {
    const t = this.expectKw("if");
    const branches = [{ cond: this.parseExpression(), body: this.parseBlock("if condition") }];
    let elseBody = null;
    for (;;) {
      this.skipNewlinesBeforeElse();
      if (this.isKw("elif")) {
        this.next();
        const cond = this.parseExpression();
        branches.push({ cond, body: this.parseBlock("elif condition") });
      } else if (this.isKw("else")) {
        this.next();
        elseBody = this.parseBlock("else");
        break;
      } else break;
    }
    return { type: "If", branches, elseBody, line: t.line };
  }

  skipNewlinesBeforeElse() {
    let o = 0;
    while (this.isType("NEWLINE", o)) o++;
    if (this.isKw("elif", o) || this.isKw("else", o)) this.p += o;
  }

  parseMatch() {
    const t = this.expectKw("match");
    const subject = this.parseExpression();
    this.expectOp(":", "after match value");
    this.expectNewline("match");
    if (!this.isType("INDENT")) throw parseError("Expected an indented block of patterns after match.", this.peek());
    this.next();
    const cases = [];
    this.skipNewlines();
    while (!this.isType("DEDENT") && !this.isType("EOF")) {
      const line = this.peek().line;
      const patterns = [this.parsePattern()];
      while (this.acceptOp(",")) patterns.push(this.parsePattern());
      let guard = null;
      if (this.acceptKw("when")) guard = this.parseExpression();
      const body = this.parseBlock("match pattern");
      cases.push({ patterns, guard, body, line });
      this.skipNewlines();
    }
    if (this.isType("DEDENT")) this.next();
    return { type: "Match", subject, cases, line: t.line };
  }

  parsePattern() {
    const t = this.peek();
    if (t.type === "IDENT" && t.value === "_") { this.next(); return { type: "PWild" }; }
    if (this.isKw("var")) { this.next(); return { type: "PBind", name: this.expectIdent("binding name").value }; }
    if (this.isOp("..")) { this.next(); return { type: "PRest" }; }
    if (this.isOp("[")) {
      this.next();
      const items = [];
      while (!this.isOp("]")) {
        items.push(this.parsePattern());
        if (!this.acceptOp(",")) break;
      }
      this.expectOp("]", "to close array pattern");
      return { type: "PArray", items };
    }
    if (this.isOp("{")) {
      this.next();
      const entries = [];
      while (!this.isOp("}")) {
        if (this.isOp("..")) { this.next(); entries.push({ rest: true }); if (!this.acceptOp(",")) break; continue; }
        const key = this.parseBitOr();
        let value = null;
        if (this.acceptOp(":")) value = this.parsePattern();
        entries.push({ key, value });
        if (!this.acceptOp(",")) break;
      }
      this.expectOp("}", "to close dictionary pattern");
      return { type: "PDict", entries };
    }
    return { type: "PExpr", expr: this.parseBitOr(), line: t.line };
  }

  // ---------- expressions ----------
  parseExpression() {
    return this.parseTernary();
  }

  parseTernary() {
    const e = this.parseOr();
    if (this.isKw("if")) {
      const t = this.next();
      const cond = this.parseOr();
      this.expectKw("else", "in ternary expression (x if cond else y)");
      const b = this.parseTernary();
      return { type: "Ternary", cond, a: e, b, line: t.line };
    }
    return e;
  }

  parseOr() {
    let e = this.parseAnd();
    while (this.isKw("or") || this.isOp("||")) {
      const t = this.next();
      e = { type: "Or", left: e, right: this.parseAnd(), line: t.line };
    }
    return e;
  }

  parseAnd() {
    let e = this.parseNot();
    while (this.isKw("and") || this.isOp("&&")) {
      const t = this.next();
      e = { type: "And", left: e, right: this.parseNot(), line: t.line };
    }
    return e;
  }

  parseNot() {
    if (this.isKw("not") || this.isOp("!")) {
      const t = this.next();
      return { type: "Not", operand: this.parseNot(), line: t.line };
    }
    return this.parseIn();
  }

  parseIn() {
    let e = this.parseComparison();
    for (;;) {
      if (this.isKw("in")) {
        const t = this.next();
        e = { type: "In", left: e, right: this.parseComparison(), negate: false, line: t.line };
      } else if (this.isKw("not") && this.isKw("in", 1)) {
        const t = this.next(); this.next();
        e = { type: "In", left: e, right: this.parseComparison(), negate: true, line: t.line };
      } else return e;
    }
  }

  parseComparison() {
    let e = this.parseBitOr();
    while (["==", "!=", "<", ">", "<=", ">="].some((o) => this.isOp(o))) {
      const t = this.next();
      e = { type: "Binary", op: t.value, left: e, right: this.parseBitOr(), line: t.line };
    }
    return e;
  }

  parseBitOr() { return this.binLevel(["|"], () => this.parseBitXor()); }
  parseBitXor() { return this.binLevel(["^"], () => this.parseBitAnd()); }
  parseBitAnd() { return this.binLevel(["&"], () => this.parseShift()); }
  parseShift() { return this.binLevel(["<<", ">>"], () => this.parseAdd()); }
  parseAdd() { return this.binLevel(["+", "-"], () => this.parseMul()); }
  parseMul() { return this.binLevel(["*", "/", "%"], () => this.parseUnary()); }

  binLevel(ops, sub) {
    let e = sub();
    while (ops.some((o) => this.isOp(o))) {
      const t = this.next();
      e = { type: "Binary", op: t.value, left: e, right: sub(), line: t.line };
    }
    return e;
  }

  parseUnary() {
    if (this.isOp("-") || this.isOp("+") || this.isOp("~")) {
      const t = this.next();
      const operand = this.parseUnary();
      if (t.value === "-" && operand.type === "Literal" && typeof operand.value === "number") {
        return { type: "Literal", value: -operand.value, line: t.line };
      }
      if (t.value === "-" && operand.type === "Literal" && operand.value instanceof GDFloat) {
        return { type: "Literal", value: new GDFloat(-operand.value.v), line: t.line };
      }
      return { type: "Unary", op: t.value, operand, line: t.line };
    }
    return this.parsePower();
  }

  parsePower() {
    let e = this.parseIsAs();
    while (this.isOp("**")) {
      const t = this.next();
      let right;
      if (this.isOp("-") || this.isOp("+")) right = this.parseUnary();
      else right = this.parseIsAs();
      e = { type: "Binary", op: "**", left: e, right, line: t.line };
    }
    return e;
  }

  parseIsAs() {
    let e = this.parsePostfix();
    for (;;) {
      if (this.isKw("is")) {
        const t = this.next();
        const negate = !!this.acceptKw("not");
        e = { type: "Is", expr: e, typeHint: this.parseTypeHint(), negate, line: t.line };
      } else if (this.isKw("as")) {
        const t = this.next();
        e = { type: "As", expr: e, typeHint: this.parseTypeHint(), line: t.line };
      } else return e;
    }
  }

  parseArgs(close) {
    const args = [];
    while (!this.isOp(close)) {
      args.push(this.parseExpression());
      if (!this.acceptOp(",")) break;
    }
    this.expectOp(close, "to close argument list");
    return args;
  }

  parsePostfix() {
    let e = this.parsePrimary();
    for (;;) {
      if (this.isOp("(")) {
        const t = this.next();
        e = { type: "Call", callee: e, args: this.parseArgs(")"), line: t.line };
      } else if (this.isOp(".")) {
        const t = this.next();
        const nameTok = this.peek();
        if (nameTok.type !== "IDENT" && nameTok.type !== "KW") {
          throw parseError(`Expected property or method name after ".", found ${describe(nameTok)}.`, nameTok);
        }
        this.next();
        e = { type: "Attr", obj: e, name: nameTok.value, line: t.line };
      } else if (this.isOp("[")) {
        const t = this.next();
        const index = this.parseExpression();
        this.expectOp("]", "to close subscript");
        e = { type: "Index", obj: e, index, line: t.line };
      } else return e;
    }
  }

  parsePrimary() {
    const t = this.peek();
    switch (t.type) {
      case "INT": this.next(); return { type: "Literal", value: t.value, line: t.line };
      case "FLOAT": this.next(); return { type: "Literal", value: new GDFloat(t.value), line: t.line };
      case "STRING": this.next(); return { type: "Literal", value: t.value, line: t.line };
      case "IDENT": this.next(); return { type: "Ident", name: t.value, line: t.line };
      case "KW":
        switch (t.value) {
          case "true": this.next(); return { type: "Literal", value: true, line: t.line };
          case "false": this.next(); return { type: "Literal", value: false, line: t.line };
          case "null": this.next(); return { type: "Literal", value: null, line: t.line };
          case "self": this.next(); return { type: "Self", line: t.line };
          case "super": {
            this.next();
            if (this.acceptOp(".")) {
              const m = this.expectIdent("method name after super.");
              this.expectOp("(", "after super method name");
              return { type: "SuperCall", method: m.value, args: this.parseArgs(")"), line: t.line };
            }
            this.expectOp("(", "after super");
            return { type: "SuperCall", method: null, args: this.parseArgs(")"), line: t.line };
          }
          case "func": return this.parseLambda();
          case "await": {
            this.next();
            return { type: "Await", expr: this.parseUnary(), line: t.line };
          }
          case "preload":
            throw parseError("preload() loads files from a Godot project, which this playground doesn't have.", t);
          case "not":
            return this.parseNot();
        }
        break;
      case "OP":
        switch (t.value) {
          case "(": {
            this.next();
            const e = this.parseExpression();
            this.expectOp(")", "to close parenthesis");
            return e;
          }
          case "[": {
            this.next();
            return { type: "ArrayLit", items: this.parseArgs("]"), line: t.line };
          }
          case "{": {
            this.next();
            const entries = [];
            while (!this.isOp("}")) {
              let key;
              if (this.isType("IDENT") && this.isOp("=", 1)) {
                key = { type: "Literal", value: this.next().value, line: t.line };
                this.next();
              } else {
                key = this.parseExpression();
                this.expectOp(":", "after dictionary key");
              }
              entries.push({ key, value: this.parseExpression() });
              if (!this.acceptOp(",")) break;
            }
            this.expectOp("}", "to close dictionary");
            return { type: "DictLit", entries, line: t.line };
          }
          case "$":
            throw parseError("$NodePath needs a scene tree, which this playground doesn't have. Create nodes with Node.new() instead.", t);
        }
    }
    throw parseError(`Expected an expression, found ${describe(t)}.`, t);
  }

  parseLambda() {
    const t = this.expectKw("func");
    let name = null;
    if (this.isType("IDENT")) name = this.next().value;
    const params = this.parseParams();
    let returnType = null;
    if (this.acceptOp("->")) returnType = this.parseTypeHint();
    this.expectOp(":", "after lambda parameters");
    let body;
    if (this.isType("NEWLINE")) {
      this.p--; // let parseBlock consume ":" again
      body = this.parseBlock("lambda");
      // The block swallowed the line end; give the enclosing statement a virtual one.
      this.toks.splice(this.p, 0, { type: "NEWLINE", value: "\n", line: this.peek().line, col: 1 });
    } else {
      body = this.parseSimpleStatements(true);
    }
    return { type: "Lambda", name, params, returnType, body, line: t.line, id: ++this.lambdaCount };
  }
}

export function parse(src) {
  return new Parser(src).parseProgram();
}

export function parseExpressionSource(src) {
  const p = new Parser(src);
  p.skipNewlines();
  const e = p.parseExpression();
  p.skipNewlines();
  if (!p.isType("EOF")) throw parseError(`Unexpected ${describe(p.peek())} after expression.`, p.peek());
  return e;
}
