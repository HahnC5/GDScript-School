// GDScript School: course map, lessons, editor, runner, grader, canvas, visualizer, sync.
import { runScript } from "../gd/index.js";
import { gradeLesson } from "./grader.js";
import { renderMarkdown, esc, highlight } from "./markdown.js";
import { CodeEditor } from "./editor.js";
import { CanvasRunner } from "./canvas.js";
import { Visualizer } from "./viz.js";
import { Progress } from "./progress.js";
import { askHint, getSampler, HINT_LIMIT } from "./hints.js";

const RUN_STEPS = 10_000_000;
const MAX_CONSOLE_LINES = 3000;

const COURSE = JSON.parse(document.getElementById("course-data").textContent);
const LESSONS = [];
COURSE.forEach((unit, ui) => unit.lessons.forEach((lesson, li) => LESSONS.push({ ...lesson, unit, ui, li })));
const BY_ID = new Map(LESSONS.map((l) => [l.id, l]));

const EXAMPLES = [
  { id: "hello", title: "Hello, Godot", code: `func _ready():\n\tvar name := "Godot"\n\tprint("Hello, %s!" % name)\n\tfor i in range(3):\n\t\tprint("Counting: ", i)\n` },
  { id: "class", title: "Classes and signals", code: `class Player:\n\tsignal died\n\tvar hp := 3\n\n\tfunc hurt(amount: int) -> void:\n\t\thp -= amount\n\t\tprint("Ouch! hp = ", hp)\n\t\tif hp <= 0:\n\t\t\tdied.emit()\n\n\nfunc _ready():\n\tvar p := Player.new()\n\tp.died.connect(func(): print("Game over"))\n\tfor i in 3:\n\t\tp.hurt(1)\n` },
  { id: "ball", title: "Bouncing ball (canvas)", code: `extends Node2D\n\nvar pos := Vector2(240, 160)\nvar vel := Vector2(180, 130)\nconst RADIUS := 18.0\n\n\nfunc _process(delta):\n\tpos += vel * delta\n\tif pos.x < RADIUS or pos.x > 480 - RADIUS:\n\t\tvel.x = -vel.x\n\tif pos.y < RADIUS or pos.y > 320 - RADIUS:\n\t\tvel.y = -vel.y\n\tqueue_redraw()\n\n\nfunc _draw():\n\tdraw_circle(pos, RADIUS, Color.GOLD)\n` },
  { id: "move", title: "Move with the arrow keys", code: `extends Node2D\n\nvar pos := Vector2(240, 160)\nconst SPEED := 200.0\n\n\nfunc _process(delta):\n\tvar dir := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")\n\tpos += dir * SPEED * delta\n\tpos = pos.clamp(Vector2(16, 16), Vector2(464, 304))\n\tqueue_redraw()\n\n\nfunc _draw():\n\tdraw_rect(Rect2(pos - Vector2(16, 16), Vector2(32, 32)), Color.SKY_BLUE)\n\tdraw_string(ThemeDB.fallback_font, Vector2(10, 24), "Click here, then use the arrow keys")\n` },
  { id: "sort", title: "Watch a sort (visualizer)", code: `func _ready():\n\tvar arr := []\n\tfor i in 16:\n\t\tarr.append(randi_range(1, 40))\n\tviz_watch(arr, "selection sort")\n\tfor i in arr.size():\n\t\tvar smallest := i\n\t\tfor j in range(i + 1, arr.size()):\n\t\t\tif arr[j] < arr[smallest]:\n\t\t\t\tsmallest = j\n\t\tvar tmp = arr[i]\n\t\tarr[i] = arr[smallest]\n\t\tarr[smallest] = tmp\n\tprint(arr)\n` },
  { id: "match", title: "Match patterns", code: `func describe(value) -> String:\n\tmatch value:\n\t\t0:\n\t\t\treturn "zero"\n\t\t[var x, var y]:\n\t\t\treturn "a pair: %s, %s" % [x, y]\n\t\t{"name": var n, ..}:\n\t\t\treturn "something called " + n\n\t\tvar other when other is String:\n\t\t\treturn "the text '" + other + "'"\n\t\t_:\n\t\t\treturn "something else"\n\n\nfunc _ready():\n\tfor v in [0, [3, 4], {"name": "Slime", "hp": 5}, "hi", 2.5]:\n\t\tprint(describe(v))\n` },
];
const LOCK = `<svg class="lock" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="2" fill="currentColor"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
const SCRATCH_SLOTS = ["play-1", "play-2", "play-3"];

const $ = (sel, root = document) => root.querySelector(sel);

// ------------------------------------------------------------------ state
const progress = new Progress({
  onStatus: (s) => renderSync(s),
  onRemoteChange: () => { renderSidebar(); renderTopProgress(); if (view.type === "lesson") reloadLessonCodeIfUntouched(); },
});

const view = { type: "home", lesson: null, slot: "play-1", touched: false };
let saveTimer = 0;
let lastRun = null;      // { output, error } of the latest Run, used by hints
let lastGrade = null;    // result of the latest Check

// ------------------------------------------------------------------ DOM refs
const sidebar = $(".sidebar");
const content = $("#main");
const work = buildWorkPane();
const editor = new CodeEditor($(".editor-host", work), {
  onChange: (src) => {
    view.touched = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveCode(src), 400);
  },
  onRun: () => run(),
  onCheck: () => check(),
});
const consoleEl = $(".console", work);
const testsEl = $(".tests", work);
const canvasRunner = new CanvasRunner($(".game", work), {
  onError: (e) => { printLine(e.format(), "err"); editor.setError(e.line); showTab("console"); setCanvasState(false); },
  onStop: () => setCanvasState(false),
  onFps: (fps) => { $(".fps", work).textContent = `${fps} fps`; },
});
const visualizer = new Visualizer($(".viz-panel", work));

function buildWorkPane() {
  const el = document.createElement("section");
  el.className = "work";
  el.setAttribute("aria-label", "Code editor and output");
  el.innerHTML = `
    <div class="work-bar">
      <span class="file-name">main.gd</span>
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-act="reset" title="Start over with the starter code">Reset</button>
      <button type="button" class="btn ghost" data-act="solution" title="See a reference solution">Solution</button>
      <button type="button" class="btn run" data-act="run" title="Run (Ctrl+Enter)">▶ Run</button>
      <button type="button" class="btn accent" data-act="check" title="Check your answer (Ctrl+Shift+Enter)">✓ Check</button>
    </div>
    <div class="editor-host"></div>
    <div class="out">
      <div class="tabs" role="tablist" aria-label="Output">
        <button type="button" role="tab" data-tab="console" aria-selected="true">Console</button>
        <button type="button" role="tab" data-tab="tests" aria-selected="false">Tests <span class="tab-badge" hidden></span></button>
        <button type="button" role="tab" data-tab="canvas" aria-selected="false">Canvas</button>
        <button type="button" role="tab" data-tab="viz" aria-selected="false">Visualizer</button>
        <span class="spacer"></span>
        <button type="button" class="btn tiny ghost" data-act="clear" title="Clear the console">Clear</button>
      </div>
      <div class="panel console" data-panel="console" role="log" aria-live="polite"></div>
      <div class="panel tests" data-panel="tests" hidden></div>
      <div class="panel canvas-panel" data-panel="canvas" hidden>
        <div class="canvas-wrap"><canvas class="game" aria-label="Game canvas. Click it, then use the arrow keys or WASD."></canvas></div>
        <div class="canvas-bar">
          <button type="button" class="btn small" data-act="stop" disabled>■ Stop</button>
          <span class="canvas-tip">Click the canvas, then use the arrow keys / WASD.</span>
          <span class="spacer"></span><span class="fps"></span>
        </div>
      </div>
      <div class="panel viz-panel" data-panel="viz" hidden></div>
    </div>`;
  el.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]");
    if (tab) return showTab(tab.dataset.tab);
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "run") run();
    else if (act === "check") check();
    else if (act === "reset") confirmReset();
    else if (act === "solution") showSolution();
    else if (act === "clear") { consoleEl.innerHTML = ""; }
    else if (act === "stop") { canvasRunner.stop(); }
    else if (act === "next") { const n = nextLesson(view.lesson); location.hash = n ? n.id : ""; }
  });
  el.querySelector(".tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const tabs = [...el.querySelectorAll("[role=tab]")];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    n.focus();
    showTab(n.dataset.tab);
  });
  return el;
}

function showTab(name) {
  for (const b of work.querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === name));
  for (const p of work.querySelectorAll("[data-panel]")) p.hidden = p.dataset.panel !== name;
  if (name === "viz") visualizer.draw();
}

function setCanvasState(running) {
  $('[data-act="stop"]', work).disabled = !running;
  if (!running) $(".fps", work).textContent = "";
}

// ------------------------------------------------------------------ console
function printLine(text, kind = "out") {
  const div = document.createElement("div");
  div.className = "line " + kind;
  div.textContent = text;
  consoleEl.appendChild(div);
  while (consoleEl.childElementCount > MAX_CONSOLE_LINES) consoleEl.firstChild.remove();
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

function printBatch(lines) {
  const frag = document.createDocumentFragment();
  const start = Math.max(0, lines.length - MAX_CONSOLE_LINES);
  if (start > 0) {
    const d = document.createElement("div");
    d.className = "line meta";
    d.textContent = `… ${start.toLocaleString("en-US")} earlier lines hidden`;
    frag.appendChild(d);
  }
  for (let i = start; i < lines.length; i++) {
    const d = document.createElement("div");
    d.className = "line " + lines[i].kind;
    d.textContent = lines[i].text;
    frag.appendChild(d);
  }
  consoleEl.appendChild(frag);
  while (consoleEl.childElementCount > MAX_CONSOLE_LINES) consoleEl.firstChild.remove();
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

// ------------------------------------------------------------------ run
function currentLessonFlags() { return view.type === "lesson" ? view.lesson.flags : []; }

function run() {
  canvasRunner.stop(true);
  setCanvasState(false);
  editor.setError(0);
  consoleEl.innerHTML = "";
  const src = editor.value;
  const t0 = performance.now();
  let live = false;
  const result = runScript(src, {
    maxSteps: RUN_STEPS,
    viz: true,
    onPrint: (text, kind) => { if (live) printLine(text, kind); },
  });
  live = true;
  const ms = Math.round(performance.now() - t0);
  printBatch(result.output);
  lastRun = { output: result.output.map((o) => o.text).join("\n"), error: result.error ? result.error.format() : "" };
  if (result.error) {
    printLine(result.error.format(), "err");
    editor.setError(result.error.line);
  } else {
    printLine(`Finished in ${ms} ms · ${result.rt.steps.toLocaleString("en-US")} steps`, "meta");
  }
  const flags = currentLessonFlags();
  const viz = result.rt.viz;
  visualizer.load(viz);
  let tab = "console";
  if (!result.error && result.main) {
    const wantsCanvas = result.rt.hasDraw(result.main) || result.rt.hasProcess(result.main);
    if (wantsCanvas) {
      const looping = canvasRunner.start(result.rt, result.main);
      setCanvasState(looping);
      tab = "canvas";
    } else canvasRunner.clear(flags.includes("canvas") ? "Add a _draw() or _process() function to draw here." : "");
  }
  if (!result.error && visualizer.hasData && (flags.includes("viz") || view.type === "playground")) tab = "viz";
  showTab(tab);
}

// ------------------------------------------------------------------ check
function check() {
  if (view.type !== "lesson") { run(); return; }
  const lesson = view.lesson;
  const btn = $('[data-act="check"]', work);
  btn.disabled = true;
  btn.textContent = "Checking…";
  testsEl.innerHTML = `<p class="muted">Running checks…</p>`;
  showTab("tests");
  // Let the browser paint "Checking…" before the (synchronous) grader runs.
  setTimeout(() => {
    let res;
    try {
      res = lesson.checks.length ? gradeLesson(editor.value, lesson.checks) : gradeLesson(editor.value, [{ kind: "noerror" }]);
    } catch (e) {
      res = { passed: false, results: [{ label: "Grader", pass: false, detail: String(e && e.message ? e.message : e) }] };
    }
    btn.disabled = false;
    btn.textContent = "✓ Check";
    lastGrade = res;
    if (res.parseError) editor.setError(res.parseError.line);
    renderTests(lesson, res);
    if (res.passed) {
      const first = progress.markDone(lesson.id);
      renderSidebar();
      renderTopProgress();
      renderLessonHeaderState();
      if (first) toast(`Lesson complete: ${lesson.title}`);
    }
  }, 30);
}

function renderTests(lesson, res) {
  const badge = $(".tab-badge", work);
  const passCount = res.results.filter((r) => r.pass).length;
  badge.hidden = false;
  badge.textContent = `${passCount}/${res.results.length}`;
  badge.className = "tab-badge " + (res.passed ? "ok" : "bad");
  const next = nextLesson(lesson);
  let html = "";
  if (res.passed) {
    html += `<div class="pass-banner"><strong>All checks passed.</strong> ${esc(lesson.flags.includes("challenge") ? "Challenge complete!" : "Nice work.")}
      ${next ? `<button type="button" class="btn accent" data-act="next">Next: ${esc(next.title)} →</button>` : `<span>You've finished the course!</span>`}</div>`;
  }
  if (res.parseError) html += `<div class="fail-banner">${esc(res.parseError.format())}</div>`;
  html += `<ul class="checks">`;
  for (const r of res.results) {
    const label = r.hidden && !r.pass ? `Hidden check: ${r.label}` : r.hidden ? `Hidden check passed` : r.label;
    html += `<li class="${r.pass ? "ok" : "bad"}"><span class="mark" aria-hidden="true">${r.pass ? "✓" : "✗"}</span>
      <div><div class="check-label">${esc(label)}<span class="sr-only">${r.pass ? " passed" : " failed"}</span></div>
      ${r.detail ? `<div class="check-detail">${esc(r.detail)}</div>` : ""}
      ${!r.pass && r.want !== undefined ? diffHtml(r.got || "", r.want) : ""}</div></li>`;
  }
  html += `</ul>`;
  testsEl.innerHTML = html;
}

function diffHtml(got, want) {
  const g = got.split("\n"), w = want.split("\n");
  const n = Math.max(g.length, w.length);
  let rows = "";
  for (let i = 0; i < Math.min(n, 40); i++) {
    const same = g[i] === w[i];
    rows += `<tr class="${same ? "" : "diff"}"><td>${i + 1}</td><td>${w[i] === undefined ? '<span class="muted">—</span>' : esc(w[i]) || "&nbsp;"}</td><td>${g[i] === undefined ? '<span class="muted">(missing)</span>' : esc(g[i]) || "&nbsp;"}</td></tr>`;
  }
  return `<div class="scroll"><table class="diff-table"><thead><tr><th>#</th><th>Expected</th><th>Your output</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// ------------------------------------------------------------------ code storage
function codeKey() { return view.type === "lesson" ? view.lesson.id : view.slot; }

function saveCode(src) {
  if (view.type === "home") return;
  progress.setCode(codeKey(), src);
}

function flushSave() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (view.touched) saveCode(editor.value);
}

function reloadLessonCodeIfUntouched() {
  if (view.touched) return;
  const saved = progress.getCode(view.lesson.id);
  if (saved !== null && saved !== editor.value) editor.value = saved;
}

// ------------------------------------------------------------------ unlocking
function unitUnlocked(ui) {
  if (ui === 0 || progress.unlockAll) return true;
  const prev = COURSE[ui - 1];
  return prev.lessons.filter((l) => !l.flags.includes("challenge")).every((l) => progress.isDone(l.id));
}

function nextLesson(lesson) {
  const i = LESSONS.indexOf(lesson);
  return i >= 0 ? LESSONS[i + 1] || null : null;
}
function prevLesson(lesson) {
  const i = LESSONS.indexOf(lesson);
  return i > 0 ? LESSONS[i - 1] : null;
}

// ------------------------------------------------------------------ sidebar / top bar
function renderSidebar() {
  const cur = view.type === "lesson" ? view.lesson.id : view.type;
  let html = `<a class="side-link${cur === "home" ? " active" : ""}" href="#home">Course overview</a>
    <a class="side-link${cur === "playground" ? " active" : ""}" href="#playground">Playground</a>`;
  COURSE.forEach((unit, ui) => {
    const open = unitUnlocked(ui);
    const done = unit.lessons.filter((l) => progress.isDone(l.id)).length;
    const containsCur = unit.lessons.some((l) => l.id === cur);
    html += `<details class="unit${open ? "" : " locked"}"${containsCur || (view.type !== "lesson" && ui === firstOpenUnit()) ? " open" : ""}>
      <summary><span class="unit-num">${ui + 1}</span><span class="unit-title">${esc(unit.title)}</span>
      <span class="unit-count">${open ? `${done}/${unit.lessons.length}` : `${LOCK}<span class="sr-only">locked</span>`}</span></summary><ol>`;
    for (const l of unit.lessons) {
      const isDone = progress.isDone(l.id);
      html += `<li><a href="#${esc(l.id)}" class="${l.id === cur ? "active" : ""}${isDone ? " done" : ""}"${l.id === cur ? ' aria-current="page"' : ""}>
        <span class="tick" aria-hidden="true">${isDone ? "✓" : ""}</span><span>${esc(l.title)}</span>${isDone ? '<span class="sr-only"> (done)</span>' : ""}</a></li>`;
    }
    html += `</ol></details>`;
  });
  html += `<div class="side-foot">
    <label class="switch"><input type="checkbox" data-act="unlock" ${progress.unlockAll ? "checked" : ""}> Unlock all units</label>
    <p class="side-sync">Move progress between computers with a sync code.${progress.needsBackup() ? ' <strong class="unsaved">You have changes since your last code.</strong>' : ""}</p>
    <div class="side-actions"><button type="button" class="btn tiny${progress.needsBackup() ? " accent" : " ghost"}" data-act="export">Copy sync code</button>
    <button type="button" class="btn tiny ghost" data-act="import">Paste sync code</button></div></div>`;
  sidebar.innerHTML = html;
  const active = $("a.active", sidebar);
  if (active && view.type === "lesson") active.scrollIntoView({ block: "nearest" });
}

function firstOpenUnit() {
  for (let ui = 0; ui < COURSE.length; ui++) {
    if (!unitUnlocked(ui)) return Math.max(0, ui - 1);
    if (COURSE[ui].lessons.some((l) => !progress.isDone(l.id))) return ui;
  }
  return 0;
}

sidebar.addEventListener("change", (e) => {
  if (e.target.matches('[data-act="unlock"]')) {
    progress.unlockAll = e.target.checked;
    renderSidebar();
    if (view.type === "lesson") renderLesson(view.lesson);
    if (view.type === "home") renderHome();
  }
});
sidebar.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "export") exportProgress();
  if (act === "import") importProgress();
  if (e.target.closest("a")) closeMenu();
});

function renderTopProgress() {
  const total = LESSONS.length, done = LESSONS.filter((l) => progress.isDone(l.id)).length;
  $(".meter i").style.width = `${(done / total) * 100}%`;
  $(".top-count").textContent = `${done} / ${total}`;
  $(".top-progress").setAttribute("aria-label", `${done} of ${total} lessons complete`);
}

function renderSync(s) {
  const el = $(".sync");
  const map = {
    local: ["Saved in this browser", "Progress is kept in this browser only."],
    connecting: ["Connecting…", "Loading your saved progress."],
    slow: ["Sync is slow", "Your saved progress can't be reached yet; work is kept locally."],
    synced: ["Synced", "Progress and code sync to your account, so they follow you to other computers."],
    error: ["Sync error", "A save failed; your work is still kept in this browser."],
  };
  const [label, title] = map[s] || map.local;
  el.textContent = label;
  el.title = title;
  el.dataset.state = s;
}

const menuBtn = $(".menu-btn");
menuBtn.addEventListener("click", () => {
  const open = !document.body.classList.contains("menu-open");
  document.body.classList.toggle("menu-open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
});
$(".scrim").addEventListener("click", () => closeMenu());
function closeMenu() {
  document.body.classList.remove("menu-open");
  menuBtn.setAttribute("aria-expanded", "false");
}

// ------------------------------------------------------------------ views
function mountWork(host) {
  host.appendChild(work);
}

function leaveView() {
  flushSave();
  canvasRunner.stop(true);
  setCanvasState(false);
  hintAbort?.abort();
}

function renderHome() {
  view.type = "home";
  view.lesson = null;
  const last = BY_ID.get(progress.state.last);
  const firstTodo = LESSONS.find((l) => !progress.isDone(l.id) && unitUnlocked(l.ui));
  const resume = last && !progress.isDone(last.id) ? last : firstTodo || last || LESSONS[0];
  let html = `<div class="home">
    <section class="hero">
      <div>
        <p class="eyebrow">Learn to code, the Godot way</p>
        <h1>GDScript School</h1>
        <p class="lede">${LESSONS.length} hands-on lessons, from your first <code>print()</code> to A* pathfinding. Every lesson has a live GDScript editor: write code, run it, and check it against tests.</p>
        <div class="hero-actions">
          <a class="btn accent big" href="#${esc(resume.id)}">${progress.doneCount() ? "Continue" : "Start"}: ${esc(resume.title)} →</a>
          <a class="btn ghost big on-dark" href="#playground">Open the playground</a>
        </div>
      </div>
      <pre class="hero-code" aria-hidden="true"><code>${highlight(`func _ready():\n\tvar coins := 0\n\tfor tile in level:\n\t\tif tile == "$":\n\t\t\tcoins += 1\n\tprint("Coins: ", coins)`)}</code></pre>
    </section>
    <section class="unit-grid" aria-label="Units">`;
  COURSE.forEach((unit, ui) => {
    const open = unitUnlocked(ui);
    const done = unit.lessons.filter((l) => progress.isDone(l.id)).length;
    const pct = Math.round((done / unit.lessons.length) * 100);
    const target = unit.lessons.find((l) => !progress.isDone(l.id)) || unit.lessons[0];
    html += `<a class="unit-card${open ? "" : " locked"}" href="#${esc(target.id)}">
      <span class="unit-badge">Unit ${ui + 1}</span>
      <h2>${esc(unit.title)}</h2>
      <p>${esc(unit.blurb)}</p>
      <div class="unit-meta"><div class="meter small" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <span>${open ? `${done}/${unit.lessons.length} done` : `${LOCK} Finish the previous unit to unlock`}</span></div></a>`;
  });
  html += `</section>
    <section class="how">
      <h2>How it works</h2>
      <ul>
        <li><strong>Read, then code.</strong> Each lesson explains one idea with examples, then gives you a task.</li>
        <li><strong>Run</strong> (<kbd>Ctrl</kbd>+<kbd>Enter</kbd>) prints to the console. <strong>Check</strong> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd>) runs the tests.</li>
        <li><strong>Stuck?</strong> Open a written hint, or ask Claude for a nudge that won't give the answer away.</li>
        <li>This is a teaching interpreter for a large subset of GDScript 4. Code that runs here is real GDScript, but there's no editor, scenes, physics or <code>await</code>.</li>
      </ul>
    </section>
  </div>`;
  content.className = "content home-view";
  content.innerHTML = html;
  renderSidebar();
  document.title = "GDScript School";
}

function difficultyDots(n) {
  return `<span class="difficulty" title="Difficulty ${n} of 5" aria-label="Difficulty ${n} of 5">${"●".repeat(n)}<span class="off">${"●".repeat(5 - n)}</span></span>`;
}

function renderLesson(lesson) {
  view.type = "lesson";
  view.lesson = lesson;
  view.touched = false;
  lastRun = null;
  lastGrade = null;
  const ui = lesson.ui;
  const locked = !unitUnlocked(ui);
  const prev = prevLesson(lesson), next = nextLesson(lesson);
  content.className = "content lesson-view";
  content.innerHTML = `
    <article class="lesson" aria-labelledby="lesson-title">
      <div class="lesson-scroll">
        <p class="crumbs"><a href="#home">Course</a> / Unit ${ui + 1}: ${esc(lesson.unit.title)}</p>
        <div class="lesson-head">
          <h1 id="lesson-title">${esc(lesson.title)}</h1>
          <div class="lesson-meta">${difficultyDots(lesson.difficulty)}
            ${lesson.flags.includes("challenge") ? '<span class="pill challenge">Challenge</span>' : ""}
            ${lesson.flags.includes("canvas") ? '<span class="pill">Canvas</span>' : ""}
            ${lesson.flags.includes("viz") ? '<span class="pill">Visualizer</span>' : ""}
            <span class="pill done-pill" ${progress.isDone(lesson.id) ? "" : "hidden"}>✓ Done</span>
          </div>
        </div>
        ${locked ? `<aside class="tip locked-note">This unit unlocks when you finish the lessons in Unit ${ui}. You can still read and try it, or <button type="button" class="linkish" data-act="unlock-now">unlock all units</button>.</aside>` : ""}
        ${lesson.li === 0 && lesson.unit.intro ? `<div class="unit-intro">${renderMarkdown(lesson.unit.intro)}</div>` : ""}
        <div class="md">${renderMarkdown(lesson.body)}</div>
        <section class="hints" aria-label="Hints"></section>
        <nav class="lesson-nav" aria-label="Lesson navigation">
          ${prev ? `<a class="btn ghost" href="#${esc(prev.id)}">← ${esc(prev.title)}</a>` : "<span></span>"}
          ${next ? `<a class="btn ghost" href="#${esc(next.id)}">${esc(next.title)} →</a>` : ""}
        </nav>
      </div>
    </article>
    <div class="work-host"></div>`;
  mountWork($(".work-host", content));
  $('[data-act="reset"]', work).hidden = false;
  $('[data-act="solution"]', work).hidden = !lesson.solution;
  $('[data-act="check"]', work).hidden = false;
  $(".file-name", work).textContent = `${lesson.id}.gd`;
  const saved = progress.getCode(lesson.id);
  editor.value = saved !== null ? saved : lesson.starter;
  consoleEl.innerHTML = "";
  testsEl.innerHTML = `<p class="muted">Press <strong>Check</strong> to run the tests for this lesson.</p>`;
  $(".tab-badge", work).hidden = true;
  visualizer.load(null);
  canvasRunner.clear(lesson.flags.includes("canvas") ? "Press Run to start." : "");
  showTab(lesson.flags.includes("canvas") ? "canvas" : "console");
  renderHints(lesson);
  progress.setLast(lesson.id);
  renderSidebar();
  document.title = `${lesson.title} · GDScript School`;
  $(".lesson-scroll", content).scrollTop = 0;
}

function renderLessonHeaderState() {
  const pill = $(".done-pill", content);
  if (pill && view.lesson) pill.hidden = !progress.isDone(view.lesson.id);
}

content.addEventListener("click", async (e) => {
  const copy = e.target.closest("[data-copy]");
  if (copy) {
    const ok = await copyText(copy.dataset.copy);
    copy.textContent = ok ? "Copied" : "Press Ctrl+C";
    setTimeout(() => { copy.textContent = "Copy"; }, 1500);
    return;
  }
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "unlock-now") { progress.unlockAll = true; renderLesson(view.lesson); }
  else if (act === "hint-show") revealHint();
  else if (act === "hint-ai") aiHint();
  else if (act === "example") loadExample(e.target.closest("[data-id]").dataset.id);
  else if (act === "slot") switchSlot(e.target.closest("[data-id]").dataset.id);
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

// ------------------------------------------------------------------ hints
let shownHints = new Map();  // lesson id -> number of written hints revealed
let hintAbort = null;
let aiAvailable = null;      // null unknown, true/false

function renderHints(lesson) {
  const box = $(".hints", content);
  if (!box) return;
  const shown = shownHints.get(lesson.id) || 0;
  const used = progress.hintsUsed(lesson.id);
  let html = `<h2 class="hints-title">Stuck?</h2>`;
  lesson.hints.slice(0, shown).forEach((h, i) => {
    html += `<div class="hint"><span class="hint-num">Hint ${i + 1}</span>${renderMarkdown(h)}</div>`;
  });
  html += `<div class="hint-actions">`;
  if (shown < lesson.hints.length) html += `<button type="button" class="btn ghost" data-act="hint-show">Show hint ${shown + 1} of ${lesson.hints.length}</button>`;
  if (aiAvailable !== false) {
    const left = HINT_LIMIT - used;
    html += `<button type="button" class="btn ghost ai" data-act="hint-ai" ${left <= 0 ? "disabled" : ""}>✦ Ask Claude for a nudge <span class="muted">(${Math.max(0, left)} left)</span></button>`;
  }
  html += `</div><div class="ai-hint" aria-live="polite"></div>`;
  box.innerHTML = html;
}

function revealHint() {
  const l = view.lesson;
  shownHints.set(l.id, Math.min(l.hints.length, (shownHints.get(l.id) || 0) + 1));
  renderHints(l);
}

async function aiHint() {
  const lesson = view.lesson;
  if (progress.hintsUsed(lesson.id) >= HINT_LIMIT) return;
  const out = $(".ai-hint", content);
  const btn = $('[data-act="hint-ai"]', content);
  btn.disabled = true;
  out.className = "ai-hint loading";
  out.textContent = "Thinking…";
  hintAbort?.abort();
  hintAbort = new AbortController();
  const failing = lastGrade ? lastGrade.results.filter((r) => !r.pass).map((r) => ({ label: r.hidden ? "A hidden check" : r.label, detail: r.detail })) : [];
  const attempt = progress.hintsUsed(lesson.id) + 1;
  try {
    const text = await askHint({ lesson, code: editor.value, failing, output: lastRun?.output || "", error: lastRun?.error || "", attempt },
      (t) => { if (view.lesson === lesson) { out.className = "ai-hint"; out.innerHTML = renderMarkdown(t); } }, hintAbort.signal);
    if (view.lesson !== lesson) return;
    progress.useHint(lesson.id);
    renderHints(lesson);
    const box = $(".ai-hint", content);
    box.innerHTML = `<span class="hint-num">Claude</span>${renderMarkdown(text)}`;
  } catch (e) {
    if (view.lesson !== lesson) return;
    const code = e && e.code;
    if (code === "not_granted" || code === "capability_disabled" || code === "capability_removed") {
      aiAvailable = false;
      renderHints(lesson);
      return;
    }
    if (e && e.name === "AbortError") return;
    out.className = "ai-hint error";
    out.textContent = code === "rate_limited" ? "Claude is busy right now. Try again in a minute." : "Couldn't get a hint right now. Try again later.";
    btn.disabled = false;
  }
}

// ------------------------------------------------------------------ playground
function renderPlayground() {
  view.type = "playground";
  view.lesson = null;
  view.touched = false;
  lastGrade = null;
  content.className = "content lesson-view playground-view";
  content.innerHTML = `
    <article class="lesson" aria-labelledby="pg-title">
      <div class="lesson-scroll">
        <h1 id="pg-title">Playground</h1>
        <p>Free space to experiment. Your code saves automatically in three scratch slots.</p>
        <div class="slots" role="group" aria-label="Scratch slots">
          ${SCRATCH_SLOTS.map((s, i) => `<button type="button" class="btn ghost${view.slot === s ? " selected" : ""}" data-act="slot" data-id="${s}" aria-pressed="${view.slot === s}">Slot ${i + 1}</button>`).join("")}
        </div>
        <h2>Examples</h2>
        <p class="muted">Loading an example replaces the code in the current slot.</p>
        <ul class="examples">
          ${EXAMPLES.map((ex) => `<li><button type="button" class="linkish" data-act="example" data-id="${ex.id}">${esc(ex.title)}</button></li>`).join("")}
        </ul>
        <h2>Quick reference</h2>
        <div class="md">${renderMarkdown(QUICK_REF)}</div>
      </div>
    </article>
    <div class="work-host"></div>`;
  mountWork($(".work-host", content));
  $('[data-act="reset"]', work).hidden = true;
  $('[data-act="solution"]', work).hidden = true;
  $('[data-act="check"]', work).hidden = true;
  loadSlot();
  consoleEl.innerHTML = "";
  testsEl.innerHTML = `<p class="muted">The playground has no tests. Use Run.</p>`;
  $(".tab-badge", work).hidden = true;
  visualizer.load(null);
  canvasRunner.clear("Draw here with _draw(), or animate with _process(delta).");
  showTab("console");
  renderSidebar();
  document.title = "Playground · GDScript School";
}

function loadSlot() {
  const saved = progress.getCode(view.slot);
  editor.value = saved !== null ? saved : EXAMPLES[0].code;
  $(".file-name", work).textContent = `scratch_${view.slot.slice(-1)}.gd`;
}

function switchSlot(id) {
  flushSave();
  view.slot = id;
  view.touched = false;
  for (const b of content.querySelectorAll('[data-act="slot"]')) {
    const on = b.dataset.id === id;
    b.classList.toggle("selected", on);
    b.setAttribute("aria-pressed", String(on));
  }
  loadSlot();
}

function loadExample(id) {
  const ex = EXAMPLES.find((e) => e.id === id);
  if (!ex) return;
  editor.value = ex.code;
  view.touched = true;
  saveCode(ex.code);
  run();
}

const QUICK_REF = `| You want to… | Write |
|---|---|
| print text | \`print("hp: ", hp)\` |
| a variable | \`var speed := 4.5\` |
| a function | \`func add(a: int, b: int) -> int:\` |
| loop n times | \`for i in range(n):\` |
| an array | \`var items := ["sword", "shield"]\` |
| a dictionary | \`var stats := {"hp": 10, "mp": 3}\` |
| a class | \`class Enemy:\` then \`Enemy.new()\` |
| draw | \`func _draw(): draw_circle(pos, 10, Color.RED)\` |
| animate | \`func _process(delta):\` + \`queue_redraw()\` |
| visualize | \`viz_watch(arr)\` |`;

// ------------------------------------------------------------------ modal / toast
const modal = $(".modal");
let modalReturn = null;
function openModal(html, onReady) {
  modalReturn = document.activeElement;
  $(".modal-card", modal).innerHTML = html;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  if (onReady) onReady($(".modal-card", modal));
  const f = $(".modal-card [autofocus], .modal-card button", modal);
  if (f) f.focus();
}
function closeModal() {
  modal.hidden = true;
  document.body.classList.remove("modal-open");
  if (modalReturn && modalReturn.focus) modalReturn.focus();
}
modal.addEventListener("click", (e) => {
  if (e.target === modal || e.target.closest('[data-act="close"]')) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.hidden) closeModal();
  if (e.key === "Tab" && !modal.hidden) {
    const f = [...modal.querySelectorAll("button, textarea, a, input")].filter((x) => !x.disabled);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

function confirmReset() {
  const lesson = view.lesson;
  if (!lesson) return;
  openModal(`<h2>Start over?</h2><p>This replaces your code for “${esc(lesson.title)}” with the starter code. It can't be undone.</p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-act="close">Cancel</button>
    <button type="button" class="btn danger" data-act="do-reset">Reset code</button></div>`, (card) => {
    $('[data-act="do-reset"]', card).addEventListener("click", () => {
      editor.value = lesson.starter;
      progress.clearCode(lesson.id);
      view.touched = false;
      closeModal();
      editor.focus();
    });
  });
}

function showSolution() {
  const lesson = view.lesson;
  if (!lesson || !lesson.solution) return;
  openModal(`<h2>See the solution?</h2><p>You'll learn more from a hint first. If you've tried and want to compare, go ahead. Your own code stays in the editor.</p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-act="close">Not yet</button>
    <button type="button" class="btn accent" data-act="reveal">Show solution</button></div>`, (card) => {
    $('[data-act="reveal"]', card).addEventListener("click", () => {
      card.innerHTML = `<h2>Reference solution</h2><p class="muted">One way to solve it. Yours can differ and still pass.</p>
        <div class="codeblock dark"><pre><code>${highlight(lesson.solution.replace(/\t/g, "    "))}</code></pre></div>
        <div class="modal-actions"><button type="button" class="btn ghost" data-act="close">Close</button>
        <button type="button" class="btn" data-act="use-solution">Replace my code with this</button></div>`;
      $('[data-act="use-solution"]', card).addEventListener("click", () => {
        editor.value = lesson.solution;
        view.touched = true;
        saveCode(lesson.solution);
        closeModal();
      });
      $('[data-act="close"]', card).focus();
    });
  });
}

// Saved code that still matches the lesson's starter adds nothing, so it's left out of sync codes.
function keepInSyncCode(id, src) {
  const lesson = BY_ID.get(id);
  return !lesson || lesson.starter !== src;
}

async function exportProgress() {
  openModal(`<h2>Copy your sync code</h2>
    <p>This code holds your finished lessons and saved code. Paste it into <strong>Paste sync code</strong> on your other computer (for example, send it to yourself in an email or a note).</p>
    <textarea class="backup" readonly rows="6" aria-label="Sync code">Making your code…</textarea>
    <p class="muted code-size"></p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-act="close">Close</button>
    <button type="button" class="btn accent" data-act="copy-backup" disabled>Copy code</button></div>`, async (card) => {
    const ta = $("textarea", card);
    const btn = $('[data-act="copy-backup"]', card);
    try {
      ta.value = await progress.exportCode(keepInSyncCode);
    } catch (err) {
      ta.value = progress.exportJSON(keepInSyncCode);
      $(".code-size", card).textContent = "This browser can't compress the code, so it's longer than usual. It still works.";
    }
    if (!$(".code-size", card).textContent) $(".code-size", card).textContent = `${ta.value.length.toLocaleString("en-US")} characters`;
    btn.disabled = false;
    ta.addEventListener("copy", () => { progress.markBackedUp(); });
    btn.addEventListener("click", async () => {
      const ok = await copyText(ta.value);
      if (ok) {
        progress.markBackedUp();
        btn.textContent = "Copied";
      } else {
        ta.focus();
        ta.select();
        btn.textContent = "Press Ctrl+C to copy";
      }
    });
    btn.focus();
  });
}

function importProgress() {
  openModal(`<h2>Paste a sync code</h2><p>Paste the code you copied on your other computer. It's merged with what's here: finished lessons are added, newer code replaces older code, and nothing is removed.</p>
    <textarea class="backup" rows="6" aria-label="Paste sync code here" autofocus placeholder="GDS1.…"></textarea><p class="form-error" role="alert"></p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-act="close">Cancel</button>
    <button type="button" class="btn accent" data-act="do-import">Merge progress</button></div>`, (card) => {
    $('[data-act="do-import"]', card).addEventListener("click", async (e) => {
      e.target.disabled = true;
      try {
        const { added, updated } = await progress.importCode($("textarea", card).value);
        closeModal();
        renderSidebar();
        renderTopProgress();
        route();
        toast(added || updated ? `Merged: ${added} lesson${added === 1 ? "" : "s"} completed, ${updated} code file${updated === 1 ? "" : "s"} updated` : "Already up to date");
      } catch (err) {
        $(".form-error", card).textContent = err instanceof SyntaxError ? "That code is damaged. Copy the whole code again." : err.message;
        e.target.disabled = false;
      }
    });
  });
}

let backupRenderTimer = 0;
function renderBackupChip() {
  const chip = $(".backup-chip");
  chip.hidden = !progress.needsBackup();
}
progress.onBackupChange = () => {
  renderBackupChip();
  clearTimeout(backupRenderTimer);
  backupRenderTimer = setTimeout(() => {
    const foot = $(".side-foot", sidebar);
    if (foot && (foot.querySelector(".unsaved") !== null) !== progress.needsBackup()) renderSidebar();
  }, 300);
};
$(".backup-chip").addEventListener("click", () => exportProgress());

let toastTimer = 0;
function toast(text) {
  const t = $(".toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

// ------------------------------------------------------------------ routing
function route() {
  const id = decodeURIComponent(location.hash.replace(/^#/, ""));
  leaveView();
  closeMenu();
  if (id === "playground") renderPlayground();
  else if (BY_ID.has(id)) renderLesson(BY_ID.get(id));
  else renderHome();
  $("#main").focus({ preventScroll: true });
}

window.addEventListener("hashchange", route);
window.addEventListener("pagehide", () => { flushSave(); progress.flushAll(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { flushSave(); progress.flushAll(); } });

renderSync(progress.status);
renderTopProgress();
renderBackupChip();
route();
progress.connect();
getSampler().then((s) => {
  aiAvailable = !!s;
  if (view.type === "lesson") renderHints(view.lesson);
});
