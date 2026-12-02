// GDScript syntax highlighting and a small Markdown renderer for lesson text.

export function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const HL_KEYWORDS = new Set(("if elif else for while match when break continue pass return class class_name extends is in as " +
  "signal func static const enum var await breakpoint super and or not assert preload void").split(" "));
const HL_CONSTS = new Set(["true", "false", "null", "self", "PI", "TAU", "INF", "NAN"]);
const HL_TYPES = new Set(["int", "float", "bool", "String", "Array", "Dictionary", "Vector2", "Vector2i", "Color", "Rect2",
  "Callable", "Signal", "Node", "Node2D", "Object", "RefCounted", "Resource", "Variant", "StringName", "Input", "Time", "ThemeDB", "JSON"]);

const TOKEN_RE = /(#.*$)|("""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(@[A-Za-z_]\w*)|(\b0x[0-9a-fA-F_]+\b|\b0b[01_]+\b|\b\d[\d_]*(?:\.\d*)?(?:e[+-]?\d+)?\b|\.\d+\b)|([A-Za-z_]\w*)(\s*\()?/gm;

// Returns HTML for one line of code (no trailing newline).
export function highlightLine(line) {
  let out = "", last = 0;
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(line))) {
    if (m.index > last) out += esc(line.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1]) out += `<span class="t-com">${esc(m[1])}</span>`;
    else if (m[2]) out += `<span class="t-str">${esc(m[2])}</span>`;
    else if (m[3]) out += `<span class="t-ann">${esc(m[3])}</span>`;
    else if (m[4]) out += `<span class="t-num">${esc(m[4])}</span>`;
    else if (m[5]) {
      const w = m[5], paren = m[6] || "";
      let cls = "";
      if (HL_KEYWORDS.has(w)) cls = "t-kw";
      else if (HL_CONSTS.has(w)) cls = "t-const";
      else if (HL_TYPES.has(w) || /^[A-Z][a-z]\w*$/.test(w)) cls = "t-type";
      else if (/^[A-Z][A-Z0-9_]+$/.test(w)) cls = "t-const";
      else if (paren) cls = "t-fn";
      out += cls ? `<span class="${cls}">${esc(w)}</span>` : esc(w);
      out += esc(paren);
    }
    if (m[0].length === 0) TOKEN_RE.lastIndex++;
  }
  out += esc(line.slice(last));
  return out;
}

export function highlight(code) {
  return code.split("\n").map(highlightLine).join("\n");
}

// ---------------------------------------------------------------- markdown
function inline(text) {
  // Pull out code spans first so their contents aren't formatted.
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/&lt;(\/?)kbd&gt;/g, "<$1kbd>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => `<code>${esc(codes[Number(i)])}</code>`);
  return s;
}

function splitRow(line) {
  let l = line.trim();
  if (l.startsWith("|")) l = l.slice(1);
  if (l.endsWith("|")) l = l.slice(0, -1);
  // Split on | that are not inside backticks.
  const cells = [];
  let cur = "", inCode = false;
  for (const ch of l) {
    if (ch === "`") inCode = !inCode;
    if (ch === "|" && !inCode) { cells.push(cur.trim()); cur = ""; } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function renderMarkdown(md) {
  const lines = md.replace(/\r/g, "").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const lang = line.slice(3).trim();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      const code = buf.join("\n");
      const body = lang === "gdscript" || lang === "gd" ? highlight(code) : esc(code);
      out.push(`<div class="codeblock"><pre><code>${body}</code></pre>${lang === "gdscript" ? `<button class="copy" type="button" data-copy="${esc(code)}">Copy</button>` : ""}</div>`);
      continue;
    }
    if (/^#{2,4} /.test(line)) {
      const level = line.match(/^#+/)[0].length;
      const tag = level <= 3 ? "h3" : "h4";
      out.push(`<${tag}>${inline(line.replace(/^#+ /, ""))}</${tag}>`);
      i++;
      continue;
    }
    if (/^\|/.test(line) && i + 1 < lines.length && /^\|[\s|:-]+\|?\s*$/.test(lines[i + 1])) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(splitRow(lines[i++]));
      out.push(`<div class="scroll"><table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^> /.test(line)) {
      const buf = [];
      while (i < lines.length && /^> ?/.test(lines[i])) buf.push(lines[i++].replace(/^> ?/, ""));
      out.push(`<aside class="tip">${inline(buf.join(" "))}</aside>`);
      continue;
    }
    if (/^\s*[-*] /.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*] /.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*] /, ""));
      out.push(`<ul>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+\. /.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\. /.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\. /, ""));
      out.push(`<ol>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</ol>`);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(```|#{2,4} |\||> |\s*[-*] |\s*\d+\. )/.test(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join(" "))}</p>`);
  }
  return out.join("\n");
}
