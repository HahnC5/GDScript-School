// Runs a script's _process/_draw loop on a 480x320 canvas.
import { KEY_CODES } from "../gd/index.js";

export const VIEW_W = 480, VIEW_H = 320;

export class CanvasRunner {
  constructor(canvas, { onError, onStop, onFps } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onError = onError || (() => {});
    this.onStop = onStop || (() => {});
    this.onFps = onFps || (() => {});
    this.input = { pressed: new Set(), justPressed: new Set(), justReleased: new Set() };
    this.running = false;
    this.raf = 0;
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    canvas.tabIndex = 0;
    canvas.addEventListener("keydown", (e) => this.key(e, true));
    canvas.addEventListener("keyup", (e) => this.key(e, false));
    canvas.addEventListener("blur", () => this.input.pressed.clear());
    canvas.addEventListener("pointerdown", () => canvas.focus());
    this.clear();
  }

  key(e, down) {
    const code = KEY_CODES[e.code];
    if (code === undefined) return;
    e.preventDefault();
    if (down) {
      if (!this.input.pressed.has(code)) this.input.justPressed.add(code);
      this.input.pressed.add(code);
    } else {
      this.input.pressed.delete(code);
      this.input.justReleased.add(code);
    }
  }

  clear(message) {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#1d2329";
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    if (message) {
      c.fillStyle = "#8b97a3";
      c.font = "14px Inter, system-ui, sans-serif";
      c.textAlign = "center";
      c.fillText(message, VIEW_W / 2, VIEW_H / 2);
      c.textAlign = "left";
    }
  }

  // rt: Runtime after _ready; root: the main object. Draws once, then loops if there's a _process.
  start(rt, root) {
    this.stop(true);
    this.rt = rt;
    this.root = root;
    rt.input = this.input;
    this.input.pressed.clear();
    this.input.justPressed.clear();
    this.input.justReleased.clear();
    if (!this.drawFrame()) return false;
    if (!rt.hasProcess(root)) return false;
    this.running = true;
    this.canvas.focus({ preventScroll: true });
    let last = performance.now(), fpsT = last, frames = 0;
    const loop = (now) => {
      if (!this.running) return;
      const delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      try {
        rt.processFrame(root, delta, 400000);
      } catch (e) {
        this.fail(e);
        return;
      }
      this.input.justPressed.clear();
      this.input.justReleased.clear();
      if (!this.drawFrame()) return;
      frames++;
      if (now - fpsT > 1000) { this.onFps(Math.round((frames * 1000) / (now - fpsT))); frames = 0; fpsT = now; }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    return true;
  }

  fail(e) {
    const err = e && e.format ? e : this.rt.wrapError(e);
    this.stop();
    this.onError(err);
  }

  drawFrame() {
    let list;
    try {
      list = this.rt.collectDrawList(this.root);
    } catch (e) {
      this.fail(e);
      return false;
    }
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const bg = this.rt.clearColor || "#1d2329";
    c.fillStyle = bg;
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    for (const { m, cmds } of list) {
      c.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      for (const d of cmds) drawCmd(c, d);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    return true;
  }

  stop(silent) {
    const was = this.running;
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (was && !silent) this.onStop();
  }
}

function drawCmd(c, d) {
  switch (d.op) {
    case "rect":
      if (d.filled) { c.fillStyle = d.color; c.fillRect(d.x, d.y, d.w, d.h); }
      else { c.strokeStyle = d.color; c.lineWidth = d.width > 0 ? d.width : 1; c.strokeRect(d.x, d.y, d.w, d.h); }
      break;
    case "circle":
      c.beginPath();
      c.arc(d.x, d.y, Math.max(0, d.r), 0, Math.PI * 2);
      if (d.filled) { c.fillStyle = d.color; c.fill(); }
      else { c.strokeStyle = d.color; c.lineWidth = d.width > 0 ? d.width : 1; c.stroke(); }
      break;
    case "line":
      c.beginPath();
      c.moveTo(d.x1, d.y1);
      c.lineTo(d.x2, d.y2);
      c.strokeStyle = d.color;
      c.lineWidth = d.width > 0 ? d.width : 1;
      c.stroke();
      break;
    case "arc":
      c.beginPath();
      c.arc(d.x, d.y, Math.max(0, d.r), d.a0, d.a1, d.a1 < d.a0);
      c.strokeStyle = d.color;
      c.lineWidth = d.width > 0 ? d.width : 1;
      c.stroke();
      break;
    case "poly":
      if (d.points.length < 3) break;
      c.beginPath();
      c.moveTo(d.points[0][0], d.points[0][1]);
      for (let i = 1; i < d.points.length; i++) c.lineTo(d.points[i][0], d.points[i][1]);
      c.closePath();
      c.fillStyle = d.color;
      c.fill();
      break;
    case "text":
      c.fillStyle = d.color;
      c.font = `${d.size || 16}px Inter, system-ui, sans-serif`;
      c.fillText(d.text, d.x, d.y);
      break;
  }
}
