// Indentation-aware tokenizer for a GDScript 4 subset.
import { parseError } from "./errors.js";

export const KEYWORDS = new Set([
  "if", "elif", "else", "for", "while", "match", "when", "break", "continue", "pass",
  "return", "class", "class_name", "extends", "is", "in", "as", "self", "signal",
  "func", "static", "const", "enum", "var", "await", "breakpoint", "super",
  "and", "or", "not", "true", "false", "null", "void", "assert", "preload",
]);

// Longest first so the greedy match works.
const OPERATORS = [
  "**=", "<<=", ">>=", "...",
  "**", "<<", ">>", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=",
  "&=", "|=", "^=", "->", ":=", "..",
  "+", "-", "*", "/", "%", "<", ">", "=", "!", "&", "|", "^", "~",
  "(", ")", "[", "]", "{", "}", ",", ":", ";", ".", "$", "@",
];

const OPEN = { "(": ")", "[": "]", "{": "}" };
const CLOSE = new Set([")", "]", "}"]);

function tok(type, value, line, col) {
  return { type, value, line, col };
}

export function tokenize(src) {
  src = src.replace(/\r\n?/g, "\n");
  const out = [];
  const indentStack = [0];
  const brackets = [];
  let i = 0, line = 1, lineStart = 0;
  let atLineStart = true;
  const n = src.length;

  const col = () => i - lineStart + 1;

  while (i < n) {
    if (atLineStart && brackets.length === 0) {
      // Measure indentation.
      let width = 0, j = i, sawTab = false, sawSpace = false;
      while (j < n && (src[j] === " " || src[j] === "\t")) {
        if (src[j] === "\t") { width += 4; sawTab = true; } else { width += 1; sawSpace = true; }
        j++;
      }
      // Blank line or comment-only line: skip entirely.
      if (j >= n || src[j] === "\n" || src[j] === "#") {
        while (j < n && src[j] !== "\n") j++;
        if (j < n) { j++; line++; lineStart = j; }
        i = j;
        continue;
      }
      if (sawTab && sawSpace) {
        throw parseError("Mixed use of tabs and spaces for indentation.", { line, col: 1 });
      }
      i = j;
      atLineStart = false;
      const top = indentStack[indentStack.length - 1];
      if (width > top) {
        indentStack.push(width);
        out.push(tok("INDENT", width, line, 1));
      } else if (width < top) {
        while (indentStack.length && width < indentStack[indentStack.length - 1]) {
          indentStack.pop();
          out.push(tok("DEDENT", width, line, 1));
        }
        if (indentStack[indentStack.length - 1] !== width) {
          throw parseError("Unindent doesn't match the previous indentation level.", { line, col: 1 });
        }
      }
      continue;
    }

    const c = src[i];

    if (c === "\n") {
      if (brackets.length === 0) {
        const last = out[out.length - 1];
        if (last && last.type !== "NEWLINE") out.push(tok("NEWLINE", "\n", line, col()));
        atLineStart = true;
      }
      i++; line++; lineStart = i;
      continue;
    }
    if (c === " " || c === "\t") { i++; continue; }
    if (c === "#") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "\\" && src[i + 1] === "\n") { i += 2; line++; lineStart = i; continue; }

    const startCol = col();

    // Numbers
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] || ""))) {
      let j = i, isFloat = false, text;
      if (c === "0" && (src[i + 1] === "x" || src[i + 1] === "X")) {
        j = i + 2; while (j < n && /[0-9a-fA-F_]/.test(src[j])) j++;
        text = src.slice(i + 2, j).replace(/_/g, "");
        out.push(tok("INT", parseInt(text, 16), line, startCol));
      } else if (c === "0" && (src[i + 1] === "b" || src[i + 1] === "B")) {
        j = i + 2; while (j < n && /[01_]/.test(src[j])) j++;
        text = src.slice(i + 2, j).replace(/_/g, "");
        out.push(tok("INT", parseInt(text, 2), line, startCol));
      } else {
        while (j < n && /[0-9_]/.test(src[j])) j++;
        if (src[j] === "." && src[j + 1] !== "." && !/[a-zA-Z_]/.test(src[j + 1] || "")) {
          isFloat = true; j++;
          while (j < n && /[0-9_]/.test(src[j])) j++;
        }
        if ((src[j] === "e" || src[j] === "E") && /[0-9+-]/.test(src[j + 1] || "")) {
          isFloat = true; j++;
          if (src[j] === "+" || src[j] === "-") j++;
          while (j < n && /[0-9]/.test(src[j])) j++;
        }
        text = src.slice(i, j).replace(/_/g, "");
        if (isFloat) out.push(tok("FLOAT", parseFloat(text), line, startCol));
        else out.push(tok("INT", parseInt(text, 10), line, startCol));
      }
      i = j;
      continue;
    }

    // Strings (with optional &"StringName" / ^"NodePath" / r"raw" prefixes)
    let prefix = "";
    if ((c === "&" || c === "^" || c === "r") && (src[i + 1] === '"' || src[i + 1] === "'")) {
      prefix = c; i++;
    }
    const q = src[i];
    if (q === '"' || q === "'") {
      const triple = src.substr(i, 3) === q + q + q;
      let j = i + (triple ? 3 : 1);
      let s = "";
      const startLine = line;
      for (;;) {
        if (j >= n) throw parseError("Unterminated string.", { line: startLine, col: startCol });
        const ch = src[j];
        if (triple ? src.substr(j, 3) === q + q + q : ch === q) { j += triple ? 3 : 1; break; }
        if (ch === "\n") {
          if (!triple) throw parseError("Unterminated string.", { line: startLine, col: startCol });
          line++; lineStart = j + 1;
        }
        if (ch === "\\" && prefix !== "r") {
          const e = src[j + 1];
          const map = { n: "\n", t: "\t", r: "\r", "\\": "\\", '"': '"', "'": "'", "0": "\0", a: "\x07", b: "\b", f: "\f", v: "\v" };
          if (e in map) { s += map[e]; j += 2; continue; }
          if (e === "u") { s += String.fromCharCode(parseInt(src.substr(j + 2, 4), 16)); j += 6; continue; }
          if (e === "\n") { j += 2; line++; lineStart = j; continue; }
          throw parseError(`Invalid escape in string: \\${e}`, { line, col: j - lineStart + 1 });
        }
        s += ch; j++;
      }
      out.push(tok("STRING", s, startLine, startCol));
      i = j;
      continue;
    }
    if (prefix) i--; // not a string after all

    // Identifiers / keywords
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);
      out.push(tok(KEYWORDS.has(word) ? "KW" : "IDENT", word, line, startCol));
      i = j;
      continue;
    }

    // Operators
    let matched = null;
    for (const op of OPERATORS) {
      if (src.startsWith(op, i)) { matched = op; break; }
    }
    if (!matched) throw parseError(`Invalid character "${c}".`, { line, col: startCol });
    if (OPEN[matched]) brackets.push(matched);
    if (CLOSE.has(matched)) {
      const open = brackets.pop();
      if (!open || OPEN[open] !== matched) {
        throw parseError(`Closing "${matched}" doesn't have an opening counterpart.`, { line, col: startCol });
      }
    }
    out.push(tok("OP", matched, line, startCol));
    i += matched.length;
  }

  if (brackets.length) {
    throw parseError(`Expected closing "${OPEN[brackets[brackets.length - 1]]}" before end of file.`, { line, col: 1 });
  }
  const last = out[out.length - 1];
  if (last && last.type !== "NEWLINE") out.push(tok("NEWLINE", "\n", line, col()));
  while (indentStack.length > 1) { indentStack.pop(); out.push(tok("DEDENT", 0, line, 1)); }
  out.push(tok("EOF", null, line, col()));
  return out;
}
