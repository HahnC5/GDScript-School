// Plays back the frames recorded by viz_watch(): bar charts for arrays, tiles for grids.
import { esc } from "./markdown.js";

const COLORS = {
  bar: "#4f9da6", read: "#ffcc33", write: "#ff6b5b", text: "#e8edf1", dim: "#8b97a3", bg: "#1d2329", grid: "#2b343c",
};

export class Visualizer {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="viz-empty">Call <code>viz_watch(array)</code> in your code, then Run, to watch it change step by step.</div>
      <div class="viz-body" hidden>
        <canvas class="viz-canvas" width="720" height="300" role="img" aria-label="Algorithm visualization"></canvas>
        <div class="viz-note" aria-live="polite"></div>
        <div class="viz-controls">
          <button type="button" class="btn small" data-a="first" aria-label="First step">⏮</button>
          <button type="button" class="btn small" data-a="prev" aria-label="Previous step">◀</button>
          <button type="button" class="btn small primary" data-a="play" aria-label="Play">▶ Play</button>
          <button type="button" class="btn small" data-a="next" aria-label="Next step">▶</button>
          <button type="button" class="btn small" data-a="last" aria-label="Last step">⏭</button>
          <input type="range" class="viz-scrub" min="0" max="0" value="0" aria-label="Step">
          <label class="viz-speed">Speed
            <select aria-label="Playback speed"><option value="2">Slow</option><option value="8" selected>Normal</option><option value="30">Fast</option><option value="120">Turbo</option></select>
          </label>
          <span class="viz-count"></span>
        </div>
      </div>`;
    this.canvas = root.querySelector(".viz-canvas");
    this.ctx = this.canvas.getContext("2d");
    this.note = root.querySelector(".viz-note");
    this.scrub = root.querySelector(".viz-scrub");
    this.count = root.querySelector(".viz-count");
    this.playBtn = root.querySelector('[data-a="play"]');
    this.speed = root.querySelector("select");
    this.frames = [];
    this.i = 0;
    this.playing = false;
    root.querySelector(".viz-controls").addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (!a) return;
      if (a === "play") return this.toggle();
      this.pause();
      if (a === "first") this.show(0);
      if (a === "prev") this.show(this.i - 1);
      if (a === "next") this.show(this.i + 1);
      if (a === "last") this.show(this.frames.length - 1);
    });
    this.scrub.addEventListener("input", () => { this.pause(); this.show(Number(this.scrub.value)); });
    new ResizeObserver(() => this.draw()).observe(root);
  }

  get hasData() { return this.frames.length > 0; }

  load(viz) {
    this.pause();
    this.roots = viz && viz.roots ? viz.roots : [];
    this.frames = viz && viz.roots ? viz.frames : [];
    this.truncated = viz && viz.truncated;
    this.root.querySelector(".viz-empty").hidden = this.frames.length > 0;
    this.root.querySelector(".viz-body").hidden = this.frames.length === 0;
    this.scrub.max = Math.max(0, this.frames.length - 1);
    this.show(0);
  }

  toggle() { if (this.playing) this.pause(); else this.play(); }

  play() {
    if (!this.frames.length) return;
    if (this.i >= this.frames.length - 1) this.show(0);
    this.playing = true;
    this.playBtn.textContent = "❚❚ Pause";
    this.playBtn.setAttribute("aria-label", "Pause");
    let acc = 0, last = performance.now();
    const tick = (now) => {
      if (!this.playing) return;
      acc += ((now - last) / 1000) * Number(this.speed.value);
      last = now;
      if (acc >= 1) {
        const n = Math.floor(acc);
        acc -= n;
        this.show(Math.min(this.frames.length - 1, this.i + n));
        if (this.i >= this.frames.length - 1) { this.pause(); return; }
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.playBtn.textContent = "▶ Play";
    this.playBtn.setAttribute("aria-label", "Play");
  }

  show(i) {
    if (!this.frames.length) return;
    this.i = Math.max(0, Math.min(this.frames.length - 1, i));
    this.scrub.value = this.i;
    const f = this.frames[this.i];
    this.count.textContent = `Step ${this.i + 1} / ${this.frames.length}${this.truncated ? "+" : ""}${f.line ? ` · line ${f.line}` : ""}`;
    this.note.innerHTML = f.note ? esc(f.note) : "&nbsp;";
    this.draw();
  }

  draw() {
    const f = this.frames[this.i];
    if (!f || this.root.querySelector(".viz-body").hidden) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = this.canvas.clientWidth || 720;
    const n = f.data.length;
    const cssH = Math.max(180, Math.min(420, n * 170));
    this.canvas.style.height = cssH + "px";
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = COLORS.bg;
    c.fillRect(0, 0, cssW, cssH);
    const pane = cssH / n;
    f.data.forEach((data, id) => {
      const marks = (list) => new Set(list.filter((x) => x[0] === id).map((x) => x.slice(1).join(",")));
      const reads = marks(f.reads), writes = marks(f.writes);
      const label = this.roots[id]?.label || "";
      const box = { x: 10, y: id * pane + (label ? 22 : 8), w: cssW - 20, h: pane - (label ? 30 : 16) };
      if (label) {
        c.fillStyle = COLORS.dim;
        c.font = "12px Inter, system-ui, sans-serif";
        c.fillText(label, 10, id * pane + 15);
      }
      if (this.roots[id]?.grid) drawGrid(c, data, box, reads, writes);
      else drawBars(c, data, box, reads, writes);
    });
  }
}

function drawBars(c, data, box, reads, writes) {
  if (!data.length) {
    c.fillStyle = COLORS.dim;
    c.font = "13px Inter, system-ui, sans-serif";
    c.fillText("(empty)", box.x, box.y + 20);
    return;
  }
  const nums = data.filter((v) => typeof v === "number");
  const max = Math.max(1, ...nums.map(Math.abs));
  const gap = data.length > 60 ? 1 : 3;
  const bw = Math.max(1, (box.w - gap * (data.length - 1)) / data.length);
  const labels = bw >= 16;
  const baseY = box.y + box.h - (labels ? 16 : 0);
  const usable = baseY - box.y - 4;
  c.font = `${Math.min(12, bw * 0.6)}px "JetBrains Mono", monospace`;
  c.textAlign = "center";
  data.forEach((v, i) => {
    const x = box.x + i * (bw + gap);
    const key = String(i);
    c.fillStyle = writes.has(key) ? COLORS.write : reads.has(key) ? COLORS.read : COLORS.bar;
    if (typeof v === "number") {
      const h = Math.max(2, (Math.abs(v) / max) * usable);
      c.fillRect(x, baseY - h, bw, h);
    } else {
      c.fillRect(x, baseY - 18, bw, 18);
    }
    if (labels) {
      c.fillStyle = COLORS.text;
      c.fillText(String(v).slice(0, 6), x + bw / 2, baseY + 13);
    }
  });
  c.textAlign = "left";
}

function cellColor(v) {
  if (typeof v === "number") {
    if (v === 0) return "#2b343c";
    if (v === 1) return "#56616b";
    if (v < 0) return "#14181c";
    const hue = (180 + v * 23) % 360;
    return `hsl(${hue} 45% 45%)`;
  }
  const s = String(v);
  if (s === "#") return "#56616b";
  if (s === "." || s === "" || s === " ") return "#2b343c";
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 50% 45%)`;
}

function drawGrid(c, rows, box, reads, writes) {
  const R = rows.length, C = Math.max(1, ...rows.map((r) => r.length));
  const size = Math.max(2, Math.min(box.w / C, box.h / R));
  const ox = box.x + (box.w - size * C) / 2;
  c.font = `${Math.min(13, size * 0.5)}px "JetBrains Mono", monospace`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  rows.forEach((row, r) => row.forEach((v, col) => {
    const x = ox + col * size, y = box.y + r * size;
    c.fillStyle = cellColor(v);
    c.fillRect(x, y, size - 1, size - 1);
    const key = `${r},${col}`;
    if (writes.has(key) || reads.has(key)) {
      c.strokeStyle = writes.has(key) ? COLORS.write : COLORS.read;
      c.lineWidth = 2;
      c.strokeRect(x + 1, y + 1, size - 3, size - 3);
    }
    if (size >= 18 && v !== 0 && v !== "" && v !== ".") {
      c.fillStyle = COLORS.text;
      c.fillText(String(v).slice(0, 3), x + size / 2, y + size / 2);
    }
  }));
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
}
