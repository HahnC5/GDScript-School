// Progress and saved code: kept in localStorage and, when available, synced to the
// artifact's per-user db (data/users/<id>/progress and data/users/<id>/code-<lesson>).

const LS_KEY = "gdschool.v1";

function emptyState() {
  return { done: {}, last: "", unlockAll: false, hints: {}, code: {} };
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return emptyState();
    return { ...emptyState(), ...JSON.parse(raw) };
  } catch {
    return emptyState();
  }
}

const SYNC_PREFIX = "GDS1.";

async function streamBytes(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
const deflate = (b) => streamBytes(b, new CompressionStream("deflate-raw"));
const inflate = (b) => streamBytes(b, new DecompressionStream("deflate-raw"));

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function plainObj(v) { return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }

export class Progress {
  constructor({ onStatus, onRemoteChange } = {}) {
    this.state = loadLocal();
    this.onStatus = onStatus || (() => {});
    this.onRemoteChange = onRemoteChange || (() => {});
    this.onBackupChange = () => {};
    this.col = null;
    this.timers = new Map();
    this.inflight = new Map();
    this.again = new Set();
    this.status = "local";
  }

  saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(this.state)); } catch { /* storage may be blocked */ }
  }

  setStatus(s, detail) { this.status = s; this.onStatus(s, detail); }

  // Connects to db in the background; the app works without it.
  async connect() {
    if (!window.claude || typeof window.claude.use !== "function") { this.setStatus("local"); return; }
    this.setStatus("connecting");
    let db = null, user = null;
    try {
      [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    } catch { db = null; }
    if (!db || !user) { this.setStatus("local"); return; }
    let id = null;
    try { id = await user.id(); } catch { id = null; }
    if (!id) { this.setStatus("local"); return; }
    try {
      this.col = db.collection("data/users/" + id);
    } catch { this.setStatus("local"); return; }
    // Writes wait until the first read has merged, so a slow store can't be overwritten with stale data.
    const col = this.col;
    this.col = null;
    const slow = setTimeout(() => this.setStatus("slow"), 10000);
    try {
      const snap = await col.limit(1000).get();
      this.col = col;
      this.mergeRemote(snap.docs);
      this.setStatus("synced");
    } catch {
      this.setStatus("local");
    } finally {
      clearTimeout(slow);
    }
  }

  mergeRemote(docs) {
    const s = this.state;
    let changedLocal = false, pushProgress = false;
    const pushCode = [];
    const remoteCode = {};
    let remoteProg = null;
    for (const d of docs) {
      const data = d.data();
      if (!data) continue;
      if (d.id === "progress") remoteProg = data;
      else if (d.id.startsWith("code-")) remoteCode[d.id.slice(5)] = data;
    }
    if (remoteProg) {
      const rd = plainObj(remoteProg.done);
      for (const [k, t] of Object.entries(rd)) if (!s.done[k]) { s.done[k] = t; changedLocal = true; }
      for (const k of Object.keys(s.done)) if (!rd[k]) pushProgress = true;
      const rh = plainObj(remoteProg.hints);
      for (const [k, n] of Object.entries(rh)) if ((s.hints[k] || 0) < n) { s.hints[k] = n; changedLocal = true; }
      if (remoteProg.unlockAll && !s.unlockAll) { s.unlockAll = true; changedLocal = true; }
      if (remoteProg.last && (remoteProg.lastT || 0) > (s.lastT || 0)) { s.last = remoteProg.last; s.lastT = remoteProg.lastT; changedLocal = true; }
    } else if (Object.keys(s.done).length || s.last) pushProgress = true;
    for (const [k, c] of Object.entries(remoteCode)) {
      const mine = s.code[k];
      if (typeof c.src !== "string") continue;
      if (!mine || (c.t || 0) > (mine.t || 0)) { s.code[k] = { src: c.src, t: c.t || 0 }; changedLocal = true; }
    }
    for (const [k, mine] of Object.entries(s.code)) {
      const r = remoteCode[k];
      if (!r || (mine.t || 0) > (r.t || 0)) pushCode.push(k);
    }
    if (changedLocal) { this.touch(); this.onRemoteChange(); }
    if (pushProgress) this.schedule("progress", 0);
    for (const k of pushCode) this.schedule("code-" + k, 0);
  }

  // ---- writes: debounced, one in flight per document ----
  schedule(docId, delay = 1500) {
    if (!this.col) return;
    clearTimeout(this.timers.get(docId));
    this.timers.set(docId, setTimeout(() => this.flush(docId), delay));
  }

  bodyFor(docId) {
    const s = this.state;
    if (docId === "progress") return { done: s.done, last: s.last, lastT: s.lastT || 0, unlockAll: !!s.unlockAll, hints: s.hints };
    const c = s.code[docId.slice(5)];
    return c ? { src: c.src, t: c.t } : null;
  }

  async flush(docId) {
    if (!this.col) return;
    if (this.inflight.get(docId)) { this.again.add(docId); return; }
    const body = this.bodyFor(docId);
    this.inflight.set(docId, true);
    try {
      const ref = this.col.doc(docId);
      if (body) await ref.set(body); else await ref.delete();
      if (this.status !== "synced") this.setStatus("synced");
    } catch (e) {
      const code = e && e.code;
      if (code === "unavailable") setTimeout(() => this.flush(docId), 2000 + Math.random() * 2000);
      else if (code === "revoked" || code === "invalid_argument" || code === "not_granted") { this.col = null; this.setStatus("local"); }
      else this.setStatus("error", e && e.message);
    } finally {
      this.inflight.set(docId, false);
      if (this.again.delete(docId)) this.flush(docId);
    }
  }

  // Records a change that a sync code hasn't carried to the other computer yet.
  touch() {
    this.state.changedAt = Date.now();
    this.saveLocal();
    this.onBackupChange();
  }

  needsBackup() { return (this.state.changedAt || 0) > (this.state.backedUpAt || 0); }

  markBackedUp() {
    this.state.backedUpAt = Date.now();
    this.saveLocal();
    this.onBackupChange();
  }

  // ---- public API ----
  isDone(id) { return !!this.state.done[id]; }
  doneCount() { return Object.keys(this.state.done).length; }

  markDone(id) {
    if (this.state.done[id]) return false;
    this.state.done[id] = Date.now();
    this.touch();
    this.schedule("progress", 300);
    return true;
  }

  setLast(id) {
    if (this.state.last === id) return;
    this.state.last = id;
    this.state.lastT = Date.now();
    this.saveLocal();
    this.schedule("progress", 4000);
  }

  get unlockAll() { return !!this.state.unlockAll; }
  set unlockAll(v) {
    this.state.unlockAll = !!v;
    this.touch();
    this.schedule("progress", 300);
  }

  hintsUsed(id) { return this.state.hints[id] || 0; }
  useHint(id) {
    this.state.hints[id] = (this.state.hints[id] || 0) + 1;
    this.saveLocal();
    this.schedule("progress", 1000);
  }

  getCode(id) { const c = this.state.code[id]; return c ? c.src : null; }

  setCode(id, src) {
    const cur = this.state.code[id];
    if (cur && cur.src === src) return;
    this.state.code[id] = { src, t: Date.now() };
    this.touch();
    this.schedule("code-" + id, 2000);
  }

  clearCode(id) {
    if (!this.state.code[id]) return;
    delete this.state.code[id];
    this.touch();
    this.schedule("code-" + id, 300);
  }

  // A sync code: progress plus saved code, deflated and base64url-encoded, prefixed "GDS1.".
  // keepCode(id, src) lets the app drop code that is still identical to the starter.
  exportJSON(keepCode = () => true) {
    const s = this.state;
    const code = {};
    for (const [k, c] of Object.entries(s.code)) if (c && keepCode(k, c.src)) code[k] = c;
    return JSON.stringify({ v: 1, done: s.done, unlockAll: !!s.unlockAll, hints: s.hints, code });
  }

  async exportCode(keepCode) {
    return SYNC_PREFIX + toBase64Url(await deflate(new TextEncoder().encode(this.exportJSON(keepCode))));
  }

  async importCode(text) {
    const raw = text.trim().replace(/\s+/g, "");
    let data;
    if (raw.startsWith(SYNC_PREFIX)) {
      let bytes;
      try {
        bytes = await inflate(fromBase64Url(raw.slice(SYNC_PREFIX.length)));
      } catch {
        throw new Error("That sync code is incomplete or damaged. Copy the whole code again.");
      }
      data = JSON.parse(new TextDecoder().decode(bytes));
    } else if (raw.startsWith("{")) {
      try { data = JSON.parse(text); } catch { throw new Error("That backup text is incomplete. Copy all of it again."); }
    } else {
      throw new Error("That doesn't look like a sync code. It should start with " + SYNC_PREFIX);
    }
    if (!data || typeof data !== "object" || typeof data.done !== "object") throw new Error("That doesn't look like a GDScript School sync code.");
    const hadUnsaved = this.needsBackup();
    const s = this.state;
    let added = 0, updated = 0;
    for (const [k, t] of Object.entries(plainObj(data.done))) if (!s.done[k]) { s.done[k] = t; added++; }
    for (const [k, c] of Object.entries(plainObj(data.code))) {
      if (c && typeof c.src === "string" && (!s.code[k] || (c.t || 0) > (s.code[k].t || 0))) {
        s.code[k] = { src: c.src, t: c.t || Date.now() };
        updated++;
        this.schedule("code-" + k, 500);
      }
    }
    for (const [k, n] of Object.entries(plainObj(data.hints))) if (typeof n === "number" && (s.hints[k] || 0) < n) s.hints[k] = n;
    if (data.unlockAll) s.unlockAll = true;
    // Both computers now match, unless this one had changes of its own that the other hasn't seen.
    s.changedAt = Date.now();
    s.backedUpAt = hadUnsaved ? s.backedUpAt || 0 : s.changedAt;
    this.saveLocal();
    this.onBackupChange();
    this.schedule("progress", 300);
    return { added, updated };
  }

  // Before the page unloads, push any pending writes.
  flushAll() {
    for (const [docId, t] of this.timers) { clearTimeout(t); this.flush(docId); }
    this.timers.clear();
  }
}
