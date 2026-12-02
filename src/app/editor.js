// A lightweight code editor: a transparent <textarea> over highlighted lines.
import { highlightLine } from "./markdown.js";

export class CodeEditor {
  constructor(root, { onChange, onRun, onCheck } = {}) {
    this.root = root;
    this.onChange = onChange || (() => {});
    this.onRun = onRun || (() => {});
    this.onCheck = onCheck || (() => {});
    this.errorLine = 0;
    root.classList.add("ed");
    root.innerHTML = `
      <div class="ed-gutter" aria-hidden="true"><div class="ed-gutter-inner"></div></div>
      <div class="ed-main">
        <div class="ed-hl" aria-hidden="true"><div class="ed-hl-inner"></div></div>
        <textarea class="ed-ta" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"
          wrap="off" aria-label="Code editor. Tab indents, Ctrl+Enter runs, Ctrl+Shift+Enter checks."></textarea>
      </div>`;
    this.ta = root.querySelector(".ed-ta");
    this.hl = root.querySelector(".ed-hl-inner");
    this.gutter = root.querySelector(".ed-gutter-inner");
    this.ta.addEventListener("input", () => { this.render(); this.onChange(this.ta.value); });
    this.ta.addEventListener("scroll", () => this.syncScroll());
    this.ta.addEventListener("keydown", (e) => this.onKey(e));
    this.render();
  }

  get value() { return this.ta.value; }
  set value(v) {
    this.ta.value = v;
    this.errorLine = 0;
    this.render();
    this.ta.scrollTop = 0;
    this.ta.scrollLeft = 0;
    this.syncScroll();
  }

  focus() { this.ta.focus(); }

  setError(line) {
    this.errorLine = line || 0;
    this.render();
    if (line) {
      const lh = parseFloat(getComputedStyle(this.ta).lineHeight) || 20;
      const top = (line - 1) * lh;
      if (top < this.ta.scrollTop || top > this.ta.scrollTop + this.ta.clientHeight - lh * 2) {
        this.ta.scrollTop = Math.max(0, top - this.ta.clientHeight / 3);
      }
    }
  }

  render() {
    const lines = this.ta.value.split("\n");
    this.hl.innerHTML = lines.map((l, i) =>
      `<div class="ed-line${i + 1 === this.errorLine ? " ed-err" : ""}">${highlightLine(l) || " "}</div>`).join("");
    this.gutter.innerHTML = lines.map((_, i) =>
      `<div class="${i + 1 === this.errorLine ? "ed-err" : ""}">${i + 1}</div>`).join("");
    this.syncScroll();
  }

  syncScroll() {
    const x = this.ta.scrollLeft, y = this.ta.scrollTop;
    this.hl.style.transform = `translate(${-x}px, ${-y}px)`;
    this.gutter.style.transform = `translateY(${-y}px)`;
  }

  insert(text) {
    // execCommand keeps the browser's undo history working.
    this.ta.focus();
    let ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch { ok = false; }
    if (!ok) {
      this.ta.setRangeText(text, this.ta.selectionStart, this.ta.selectionEnd, "end");
      this.ta.dispatchEvent(new Event("input"));
    }
  }

  selectedLines() {
    const v = this.ta.value;
    const start = v.lastIndexOf("\n", this.ta.selectionStart - 1) + 1;
    let end = v.indexOf("\n", this.ta.selectionEnd - (this.ta.selectionEnd > this.ta.selectionStart && v[this.ta.selectionEnd - 1] === "\n" ? 1 : 0));
    if (end < 0) end = v.length;
    return { start, end };
  }

  transformLines(fn) {
    const { start, end } = this.selectedLines();
    const v = this.ta.value;
    const block = v.slice(start, end);
    const next = block.split("\n").map(fn).join("\n");
    if (next === block) return;
    this.ta.setSelectionRange(start, end);
    this.insert(next);
    this.ta.setSelectionRange(start, start + next.length);
  }

  onKey(e) {
    const ta = this.ta;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) this.onCheck(); else this.onRun();
      return;
    }
    if (mod && e.key === "/") {
      e.preventDefault();
      const { start, end } = this.selectedLines();
      const lines = ta.value.slice(start, end).split("\n");
      const allCommented = lines.filter((l) => l.trim()).every((l) => /^\s*#/.test(l));
      this.transformLines((l) => {
        if (!l.trim()) return l;
        return allCommented ? l.replace(/^(\s*)# ?/, "$1") : l.replace(/^(\s*)/, "$1# ");
      });
      return;
    }
    if (e.key === "Tab" && !mod && !e.altKey) {
      // Escape lets keyboard users leave the editor; Tab is for indenting.
      e.preventDefault();
      const multi = ta.value.slice(ta.selectionStart, ta.selectionEnd).includes("\n");
      if (e.shiftKey) this.transformLines((l) => l.replace(/^(\t| {1,4})/, ""));
      else if (multi) this.transformLines((l) => (l.length ? "\t" + l : l));
      else this.insert("\t");
      return;
    }
    if (e.key === "Escape") { ta.blur(); return; }
    if (e.key === "Enter" && !mod && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const v = ta.value;
      const lineStart = v.lastIndexOf("\n", ta.selectionStart - 1) + 1;
      const before = v.slice(lineStart, ta.selectionStart);
      let indent = before.match(/^[\t ]*/)[0];
      const trimmed = before.replace(/#.*$/, "").trimEnd();
      if (trimmed.endsWith(":")) indent += "\t";
      else if (/^\s*(return|pass|break|continue)\b/.test(before) && indent.length) indent = indent.replace(/(\t| {1,4})$/, "");
      this.insert("\n" + indent);
      return;
    }
    if (e.key === "Backspace" && ta.selectionStart === ta.selectionEnd) {
      // Remove 4 spaces of indentation at once.
      const v = ta.value, p = ta.selectionStart;
      const lineStart = v.lastIndexOf("\n", p - 1) + 1;
      const before = v.slice(lineStart, p);
      if (/^ +$/.test(before) && before.length >= 4 && before.length % 4 === 0) {
        e.preventDefault();
        ta.setSelectionRange(p - 4, p);
        this.insert("");
      }
    }
  }
}
