// Error types shared by the lexer, parser and interpreter.

export class GDError extends Error {
  constructor(kind, message, line, col) {
    super(message);
    this.kind = kind;       // "Parse Error" | "Runtime Error"
    this.line = line || 0;
    this.col = col || 0;
    this.gdStack = [];      // [{fn, line}] filled by the interpreter
  }
  format() {
    const where = this.line ? ` (line ${this.line})` : "";
    return `${this.kind}${where}: ${this.message}`;
  }
}

export function parseError(msg, tok) {
  return new GDError("Parse Error", msg, tok ? tok.line : 0, tok ? tok.col : 0);
}

export function runtimeError(msg, line) {
  return new GDError("Runtime Error", msg, line || 0, 0);
}
