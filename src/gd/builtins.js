// Built-in functions, native classes, and methods of built-in types.
import { runtimeError } from "./errors.js";
import {
  GDFloat, F, isNum, num, Vec2, Color, Rect2, GDDict, GDClass, GDObject, GDCallable, GDSignal,
  typeName, typeId, TYPE_IDS, truthy, gdEquals, deepCopy, objectId, fmtFloat, hashKey,
} from "./values.js";

// ---------------------------------------------------------------- helpers
const fl = (v) => F(v);
function need(cond, msg, line) { if (!cond) throw runtimeError(msg, line); }
function argc(name, args, min, max, line) {
  if (args.length < min) throw runtimeError(`Too few arguments for "${name}()" call. Expected at least ${min} but received ${args.length}.`, line);
  if (max !== undefined && args.length > max) throw runtimeError(`Too many arguments for "${name}()" call. Expected at most ${max} but received ${args.length}.`, line);
}
function numArg(v, fname, i, line) {
  if (isNum(v)) return num(v);
  if (typeof v === "boolean") return v ? 1 : 0;
  throw runtimeError(`Invalid argument for "${fname}()": argument ${i + 1} should be a number but is ${typeName(v)}.`, line);
}
function intArg(v, fname, i, line) {
  if (typeof v === "number") return v;
  if (v instanceof GDFloat) return Math.trunc(v.v);
  if (typeof v === "boolean") return v ? 1 : 0;
  throw runtimeError(`Invalid argument for "${fname}()": argument ${i + 1} should be an int but is ${typeName(v)}.`, line);
}
function strArg(v, fname, i, line) {
  if (typeof v === "string") return v;
  throw runtimeError(`Invalid argument for "${fname}()": argument ${i + 1} should be a String but is ${typeName(v)}.`, line);
}
// Keep the int/float "kind" of the first argument.
const sameKind = (orig, v) => (orig instanceof GDFloat ? F(v) : v);
const anyFloat = (args) => args.some((a) => a instanceof GDFloat);

export function makeRng(seed) {
  let s = (Number(seed) >>> 0) || 0x9e3779b9;
  const rng = {
    seed(n) { s = (Number(n) >>> 0) || 0x9e3779b9; },
    next() {
      // mulberry32
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
  return rng;
}

function stripBBCode(s) { return s.replace(/\[\/?[a-zA-Z_]+(=[^\]]*)?\]/g, ""); }

// ---------------------------------------------------------------- % formatting
export function formatPercent(rt, fmt, args, line) {
  const list = Array.isArray(args) ? args : [args];
  let ai = 0, out = "";
  const take = () => {
    if (ai >= list.length) throw runtimeError("String formatting error: not enough arguments for format string.", line);
    return list[ai++];
  };
  for (let i = 0; i < fmt.length; i++) {
    const c = fmt[i];
    if (c !== "%") { out += c; continue; }
    i++;
    if (fmt[i] === "%") { out += "%"; continue; }
    let left = false, plus = false, zero = false;
    for (; ; i++) {
      if (fmt[i] === "-") left = true;
      else if (fmt[i] === "+") plus = true;
      else if (fmt[i] === "0") zero = true;
      else break;
    }
    let width = 0, prec = -1;
    if (fmt[i] === "*") { width = intArg(take(), "format", 0, line); i++; }
    else while (/[0-9]/.test(fmt[i] || "")) width = width * 10 + Number(fmt[i++]);
    if (fmt[i] === ".") {
      i++; prec = 0;
      if (fmt[i] === "*") { prec = intArg(take(), "format", 0, line); i++; }
      else while (/[0-9]/.test(fmt[i] || "")) prec = prec * 10 + Number(fmt[i++]);
    }
    const conv = fmt[i];
    let s;
    switch (conv) {
      case "s": s = rt.str(take()); break;
      case "c": {
        const v = take();
        s = typeof v === "string" ? v.slice(0, 1) : String.fromCodePoint(intArg(v, "format", 0, line));
        break;
      }
      case "d": case "o": case "x": case "X": {
        const v = take();
        if (!isNum(v)) throw runtimeError("String formatting error: a number is required.", line);
        const n = Math.trunc(num(v));
        const base = conv === "d" ? 10 : conv === "o" ? 8 : 16;
        s = Math.abs(n).toString(base);
        if (conv === "X") s = s.toUpperCase();
        if (zero && !left && width) s = s.padStart(width - (n < 0 || plus ? 1 : 0), "0");
        s = (n < 0 ? "-" : plus ? "+" : "") + s;
        break;
      }
      case "f": {
        const v = take();
        if (!isNum(v)) throw runtimeError("String formatting error: a number is required.", line);
        const n = num(v);
        s = Math.abs(n).toFixed(prec < 0 ? 6 : prec);
        if (zero && !left && width) s = s.padStart(width - (n < 0 || plus ? 1 : 0), "0");
        s = (n < 0 ? "-" : plus ? "+" : "") + s;
        break;
      }
      case "v": {
        const v = take();
        if (!(v instanceof Vec2)) throw runtimeError("String formatting error: a vector is required.", line);
        const p = prec < 0 ? 6 : prec;
        s = `(${v.x.toFixed(v.i ? 0 : p)}, ${v.y.toFixed(v.i ? 0 : p)})`;
        break;
      }
      default:
        throw runtimeError(`String formatting error: unsupported format character "${conv || "end of string"}".`, line);
    }
    if (width && s.length < width) s = left ? s.padEnd(width) : s.padStart(width);
    out += s;
  }
  if (ai < list.length) throw runtimeError("String formatting error: not all arguments converted during string formatting.", line);
  return out;
}

// ---------------------------------------------------------------- colors
const NAMED_COLORS = {
  BLACK: "000000", WHITE: "ffffff", RED: "ff0000", GREEN: "00ff00", BLUE: "0000ff", YELLOW: "ffff00",
  CYAN: "00ffff", MAGENTA: "ff00ff", ORANGE: "ffa500", PURPLE: "a020f0", PINK: "ffc0cb", BROWN: "a52a2a",
  GRAY: "bebebe", DARK_GRAY: "a9a9a9", LIGHT_GRAY: "d3d3d3", DIM_GRAY: "696969", WEB_GRAY: "808080",
  GOLD: "ffd700", SKY_BLUE: "87ceeb", CORNFLOWER_BLUE: "6495ed", TOMATO: "ff6347", CRIMSON: "dc143c",
  LIME_GREEN: "32cd32", FOREST_GREEN: "228b22", DARK_GREEN: "006400", WEB_GREEN: "008000", NAVY_BLUE: "000080",
  TEAL: "008080", TURQUOISE: "40e0d0", VIOLET: "ee82ee", SALMON: "fa8072", CORAL: "ff7f50", KHAKI: "f0e68c",
  BEIGE: "f5f5dc", CHOCOLATE: "d2691e", SILVER: "c0c0c0", MAROON: "b03060", WEB_PURPLE: "800080",
  INDIGO: "4b0082", ORCHID: "da70d6", PLUM: "dda0dd", AQUAMARINE: "7fffd4", STEEL_BLUE: "4682b4",
  SLATE_GRAY: "708090", DARK_BLUE: "00008b", DARK_RED: "8b0000", LIGHT_BLUE: "add8e6", LIGHT_GREEN: "90ee90",
  SEA_GREEN: "2e8b57", SANDY_BROWN: "f4a460", WHEAT: "f5deb3", IVORY: "fffff0", SNOW: "fffafa",
};

function colorFromHex(hex, line) {
  let h = hex.replace(/^#/, "");
  if (/^[0-9a-f]{3,4}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(h)) {
    const named = NAMED_COLORS[hex.toUpperCase().replace(/[ -]/g, "_")];
    if (named) return colorFromHex(named, line);
    throw runtimeError(`Invalid color code or name: "${hex}".`, line);
  }
  const v = (i) => parseInt(h.substr(i, 2), 16) / 255;
  return new Color(v(0), v(2), v(4), h.length === 8 ? v(6) : 1);
}

function colorFromHsv(h, s, v, a = 1) {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6), f = h * 6 - i;
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return new Color(r, g, b, a);
}

function toHsv(c) {
  const max = Math.max(c.r, c.g, c.b), min = Math.min(c.r, c.g, c.b), d = max - min;
  let h = 0;
  if (d) {
    if (max === c.r) h = ((c.g - c.b) / d) % 6;
    else if (max === c.g) h = (c.b - c.r) / d + 2;
    else h = (c.r - c.g) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return { h, s: max ? d / max : 0, v: max };
}

// ---------------------------------------------------------------- native types
export class NativeType {
  constructor(name, consts = {}, statics = {}) { this.name = name; this.consts = consts; this.statics = statics; }
  getConst(rt, name, line) {
    if (name in this.consts) { const v = this.consts[name]; return typeof v === "function" ? v() : v; }
    throw runtimeError(`Invalid access to constant "${name}" on type "${this.name}".`, line);
  }
  callStatic(rt, name, args, line) {
    if (this.statics[name]) return this.statics[name](rt, args, line);
    throw runtimeError(`Invalid call. Nonexistent static function "${name}" in type "${this.name}".`, line);
  }
}

const v2 = (x, y) => () => new Vec2(x, y);
const v2i = (x, y) => () => new Vec2(x, y, true);
const colorConsts = {};
for (const k of Object.keys(NAMED_COLORS)) colorConsts[k] = () => colorFromHex(NAMED_COLORS[k]);
colorConsts.TRANSPARENT = () => new Color(1, 1, 1, 0);

export const NATIVE_TYPES = {
  Vector2: new NativeType("Vector2",
    { ZERO: v2(0, 0), ONE: v2(1, 1), UP: v2(0, -1), DOWN: v2(0, 1), LEFT: v2(-1, 0), RIGHT: v2(1, 0), INF: v2(Infinity, Infinity) },
    { from_angle: (rt, a, l) => { const t = numArg(a[0], "from_angle", 0, l); return new Vec2(Math.cos(t), Math.sin(t)); } }),
  Vector2i: new NativeType("Vector2i",
    { ZERO: v2i(0, 0), ONE: v2i(1, 1), UP: v2i(0, -1), DOWN: v2i(0, 1), LEFT: v2i(-1, 0), RIGHT: v2i(1, 0) }),
  Color: new NativeType("Color", colorConsts, {
    html: (rt, a, l) => colorFromHex(strArg(a[0], "html", 0, l), l),
    from_hsv: (rt, a, l) => colorFromHsv(...a.map((x, i) => numArg(x, "from_hsv", i, l))),
    hex: (rt, a, l) => {
      const n = intArg(a[0], "hex", 0, l) >>> 0;
      return new Color(((n >>> 24) & 255) / 255, ((n >>> 16) & 255) / 255, ((n >>> 8) & 255) / 255, (n & 255) / 255);
    },
  }),
  Rect2: new NativeType("Rect2"),
  String: new NativeType("String", {}, {
    chr: (rt, a, l) => String.fromCodePoint(intArg(a[0], "chr", 0, l)),
    num: (rt, a, l) => {
      const n = numArg(a[0], "num", 0, l);
      const d = a.length > 1 ? intArg(a[1], "num", 1, l) : -1;
      return d < 0 ? fmtFloat(n).replace(/\.0$/, "") : String(Number(n.toFixed(d)));
    },
    num_int64: (rt, a, l) => String(intArg(a[0], "num_int64", 0, l)),
  }),
  int: new NativeType("int"),
  float: new NativeType("float"),
  bool: new NativeType("bool"),
  Array: new NativeType("Array"),
  Dictionary: new NativeType("Dictionary"),
  Callable: new NativeType("Callable"),
  StringName: new NativeType("StringName"),
};

export function constructType(rt, name, args, line) {
  switch (name) {
    case "Vector2":
    case "Vector2i": {
      const isI = name === "Vector2i";
      const mk = (x, y) => (isI ? new Vec2(Math.trunc(x), Math.trunc(y), true) : new Vec2(x, y));
      if (args.length === 0) return mk(0, 0);
      if (args.length === 1 && args[0] instanceof Vec2) return mk(args[0].x, args[0].y);
      argc(name, args, 2, 2, line);
      return mk(numArg(args[0], name, 0, line), numArg(args[1], name, 1, line));
    }
    case "Color": {
      if (args.length === 0) return new Color(0, 0, 0, 1);
      if (typeof args[0] === "string") {
        const c = colorFromHex(args[0], line);
        if (args.length > 1) c.a = numArg(args[1], "Color", 1, line);
        return c;
      }
      if (args[0] instanceof Color) {
        const c = args[0];
        return new Color(c.r, c.g, c.b, args.length > 1 ? numArg(args[1], "Color", 1, line) : c.a);
      }
      argc("Color", args, 3, 4, line);
      const [r, g, b, a] = args.map((x, i) => numArg(x, "Color", i, line));
      return new Color(r, g, b, a === undefined ? 1 : a);
    }
    case "Rect2": {
      if (args.length === 0) return new Rect2(0, 0, 0, 0);
      if (args.length === 2 && args[0] instanceof Vec2 && args[1] instanceof Vec2) {
        return new Rect2(args[0].x, args[0].y, args[1].x, args[1].y);
      }
      argc("Rect2", args, 4, 4, line);
      const [x, y, w, h] = args.map((v, i) => numArg(v, "Rect2", i, line));
      return new Rect2(x, y, w, h);
    }
    case "int": return GLOBAL_FUNCS.int(rt, args, line);
    case "float": return GLOBAL_FUNCS.float(rt, args, line);
    case "bool": return GLOBAL_FUNCS.bool(rt, args, line);
    case "String": case "StringName":
      if (args.length === 0) return "";
      return rt.str(args[0]);
    case "Array": {
      if (args.length === 0) return [];
      need(Array.isArray(args[0]), `Array() expects an Array.`, line);
      return args[0].slice();
    }
    case "Dictionary": {
      if (args.length === 0) return new GDDict();
      need(args[0] instanceof GDDict, `Dictionary() expects a Dictionary.`, line);
      return deepCopy(args[0], false);
    }
    case "Callable": {
      argc("Callable", args, 2, 2, line);
      need(args[0] instanceof GDObject, `Callable() expects an object as the first argument.`, line);
      return new GDCallable("method", { self: args[0], name: strArg(args[1], "Callable", 1, line) });
    }
  }
  throw runtimeError(`Cannot construct type "${name}".`, line);
}

// ---------------------------------------------------------------- global constants
export const GLOBAL_CONSTS = {
  PI: F(Math.PI), TAU: F(Math.PI * 2), INF: F(Infinity), NAN: F(NaN),
  OK: 0, FAILED: 1, ERR_DOES_NOT_EXIST: 33, ERR_INVALID_PARAMETER: 31,
  KEY_LEFT: 4194319, KEY_UP: 4194320, KEY_RIGHT: 4194321, KEY_DOWN: 4194322,
  KEY_SPACE: 32, KEY_ENTER: 4194309, KEY_ESCAPE: 4194305, KEY_SHIFT: 4194325, KEY_TAB: 4194306,
  MOUSE_BUTTON_LEFT: 1, MOUSE_BUTTON_RIGHT: 2,
  SIDE_LEFT: 0, SIDE_TOP: 1, SIDE_RIGHT: 2, SIDE_BOTTOM: 3,
  HORIZONTAL_ALIGNMENT_LEFT: 0, HORIZONTAL_ALIGNMENT_CENTER: 1, HORIZONTAL_ALIGNMENT_RIGHT: 2,
};
for (const [k, v] of Object.entries(TYPE_IDS)) GLOBAL_CONSTS["TYPE_" + (k === "Nil" ? "NIL" : k.replace(/([a-z])([A-Z0-9])/g, "$1_$2").toUpperCase())] = v;
GLOBAL_CONSTS.TYPE_STRING = TYPE_IDS.String;
for (let c = 65; c <= 90; c++) GLOBAL_CONSTS["KEY_" + String.fromCharCode(c)] = c;
for (let d = 0; d <= 9; d++) GLOBAL_CONSTS["KEY_" + d] = 48 + d;

export const KEY_CODES = {
  ArrowLeft: 4194319, ArrowUp: 4194320, ArrowRight: 4194321, ArrowDown: 4194322,
  Space: 32, Enter: 4194309, Escape: 4194305, ShiftLeft: 4194325, ShiftRight: 4194325, Tab: 4194306,
};
for (let c = 65; c <= 90; c++) KEY_CODES["Key" + String.fromCharCode(c)] = c;
for (let d = 0; d <= 9; d++) KEY_CODES["Digit" + d] = 48 + d;

const ACTIONS = {
  ui_left: [4194319, 65], ui_right: [4194321, 68], ui_up: [4194320, 87], ui_down: [4194322, 83],
  ui_accept: [4194309, 32], ui_select: [32], ui_cancel: [4194305],
};

// ---------------------------------------------------------------- singletons
function singleton(name, methods, props = {}) {
  return {
    singletonName: name,
    call(rt, m, args, line) {
      if (methods[m]) return methods[m](rt, args, line);
      throw runtimeError(`Invalid call. Nonexistent function "${m}" in base "${name}".`, line);
    },
    get(rt, p, line) {
      if (p in props) return props[p](rt);
      if (methods[p]) return new GDCallable("builtin", { name: p, fn: (a, l) => methods[p](rt, a, l) });
      throw runtimeError(`Invalid access to property "${p}" on "${name}".`, line);
    },
  };
}

function actionKeys(name, line) {
  const keys = ACTIONS[name];
  if (!keys) throw runtimeError(`The InputMap action "${name}" doesn't exist. Available here: ${Object.keys(ACTIONS).join(", ")}.`, line);
  return keys;
}

const FONT = { fontDummy: true };

export const SINGLETONS = {
  Input: singleton("Input", {
    is_action_pressed: (rt, a, l) => actionKeys(strArg(a[0], "is_action_pressed", 0, l), l).some((k) => rt.input.pressed.has(k)),
    is_action_just_pressed: (rt, a, l) => actionKeys(strArg(a[0], "is_action_just_pressed", 0, l), l).some((k) => rt.input.justPressed.has(k)),
    is_action_just_released: (rt, a, l) => actionKeys(strArg(a[0], "is_action_just_released", 0, l), l).some((k) => rt.input.justReleased && rt.input.justReleased.has(k)),
    is_key_pressed: (rt, a, l) => rt.input.pressed.has(intArg(a[0], "is_key_pressed", 0, l)),
    get_axis: (rt, a, l) => {
      const neg = actionKeys(a[0], l).some((k) => rt.input.pressed.has(k)) ? 1 : 0;
      const pos = actionKeys(a[1], l).some((k) => rt.input.pressed.has(k)) ? 1 : 0;
      return F(pos - neg);
    },
    get_vector: (rt, a, l) => {
      const p = (n) => (actionKeys(n, l).some((k) => rt.input.pressed.has(k)) ? 1 : 0);
      let x = p(a[1]) - p(a[0]), y = p(a[3]) - p(a[2]);
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      return new Vec2(x, y);
    },
  }),
  Time: singleton("Time", {
    get_ticks_msec: (rt) => Date.now() - rt.startTime,
    get_ticks_usec: (rt) => Math.floor((typeof performance !== "undefined" ? performance.now() : Date.now()) * 1000),
    get_unix_time_from_system: () => F(Date.now() / 1000),
  }),
  ThemeDB: singleton("ThemeDB", {}, { fallback_font: () => FONT, fallback_font_size: () => 16 }),
  JSON: singleton("JSON", {
    stringify: (rt, a, l) => {
      const indent = a.length > 1 ? strArg(a[1], "stringify", 1, l) : "";
      return JSON.stringify(toJS(rt, a[0], l), null, indent || undefined);
    },
    parse_string: (rt, a) => {
      try { return fromJS(JSON.parse(a[0])); } catch { return null; }
    },
  }),
};

function toJS(rt, v, line) {
  if (v === null || typeof v === "boolean" || typeof v === "number" || typeof v === "string") return v;
  if (v instanceof GDFloat) return v.v;
  if (Array.isArray(v)) return v.map((x) => toJS(rt, x, line));
  if (v instanceof GDDict) {
    const o = {};
    for (const [k, x] of v.entries()) o[typeof k === "string" ? k : rt.str(k)] = toJS(rt, x, line);
    return o;
  }
  return rt.str(v);
}
function fromJS(v) {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v;
  if (typeof v === "number") return F(v); // Godot's JSON parser returns floats
  if (Array.isArray(v)) return v.map(fromJS);
  return GDDict.from(Object.entries(v).map(([k, x]) => [k, fromJS(x)]));
}

// ---------------------------------------------------------------- global functions
function minmax(name, args, line, pick) {
  if (args.length === 1 && Array.isArray(args[0])) {
    throw runtimeError(`${name}() takes numbers, not an Array. Use array.${name}() instead.`, line);
  }
  argc(name, args, 2, undefined, line);
  const vals = args.map((a, i) => numArg(a, name, i, line));
  const r = pick(...vals);
  return anyFloat(args) ? F(r) : r;
}

function cmpVariant(a, b) {
  if (isNum(a) && isNum(b)) return num(a) - num(b);
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  const ta = typeId(a), tb = typeId(b);
  if (ta !== tb) return ta - tb;
  if (a instanceof Vec2) return a.x - b.x || a.y - b.y;
  if (typeof a === "boolean") return (a ? 1 : 0) - (b ? 1 : 0);
  return 0;
}

export const GLOBAL_FUNCS = {
  print: (rt, a) => { rt.print(a.map((x) => rt.str(x)).join("")); return null; },
  prints: (rt, a) => { rt.print(a.map((x) => rt.str(x)).join(" ")); return null; },
  printt: (rt, a) => { rt.print(a.map((x) => rt.str(x)).join("\t")); return null; },
  printraw: (rt, a) => { rt.print(a.map((x) => rt.str(x)).join("")); return null; },
  print_rich: (rt, a) => { rt.print(stripBBCode(a.map((x) => rt.str(x)).join(""))); return null; },
  printerr: (rt, a) => { rt.print(a.map((x) => rt.str(x)).join(""), "err"); return null; },
  push_error: (rt, a, l) => { rt.print(`Error (line ${l}): ` + a.map((x) => rt.str(x)).join(""), "err"); return null; },
  push_warning: (rt, a, l) => { rt.print(`Warning (line ${l}): ` + a.map((x) => rt.str(x)).join(""), "warn"); return null; },
  print_debug: (rt, a, l) => { rt.print(a.map((x) => rt.str(x)).join("") + `\n   At: line ${l}`); return null; },
  str: (rt, a) => a.map((x) => rt.str(x)).join(""),
  var_to_str: (rt, a) => rt.repr(a[0]),
  int: (rt, a, l) => {
    argc("int", a, 1, 1, l);
    const v = a[0];
    if (typeof v === "number") return v;
    if (v instanceof GDFloat) {
      if (!Number.isFinite(v.v)) return 0;
      return Math.trunc(v.v);
    }
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "string") { const m = v.trim().match(/^[+-]?\d+/); return m ? parseInt(m[0], 10) : 0; }
    throw runtimeError(`Cannot convert a value of type "${typeName(v)}" to int.`, l);
  },
  float: (rt, a, l) => {
    argc("float", a, 1, 1, l);
    const v = a[0];
    if (isNum(v)) return F(num(v));
    if (typeof v === "boolean") return F(v ? 1 : 0);
    if (typeof v === "string") { const n = parseFloat(v); return F(Number.isNaN(n) ? 0 : n); }
    throw runtimeError(`Cannot convert a value of type "${typeName(v)}" to float.`, l);
  },
  bool: (rt, a, l) => { argc("bool", a, 1, 1, l); return truthy(a[0]); },
  len: (rt, a, l) => {
    argc("len", a, 1, 1, l);
    const v = a[0];
    if (typeof v === "string" || Array.isArray(v)) return v.length;
    if (v instanceof GDDict) return v.size;
    throw runtimeError(`len() can't measure a value of type "${typeName(v)}".`, l);
  },
  range: (rt, a, l) => {
    argc("range", a, 1, 3, l);
    const n = a.map((x, i) => intArg(x, "range", i, l));
    const [s, e, st] = n.length === 1 ? [0, n[0], 1] : n.length === 2 ? [n[0], n[1], 1] : n;
    if (st === 0) throw runtimeError("range() step argument cannot be zero.", l);
    const count = Math.max(0, Math.ceil((e - s) / st));
    if (count > 10_000_000) throw runtimeError("range() would create an array that is too large.", l);
    const out = new Array(count);
    for (let i = 0, v = s; i < count; i++, v += st) out[i] = v;
    return out;
  },
  typeof: (rt, a) => typeId(a[0]),
  type_string: (rt, a, l) => {
    const id = intArg(a[0], "type_string", 0, l);
    for (const [k, v] of Object.entries(TYPE_IDS)) if (v === id) return k;
    return "<unknown type>";
  },
  is_instance_valid: (rt, a) => a[0] instanceof GDObject && !a[0].freed,
  is_same: (rt, a) => (a[0] === a[1]) || (isNum(a[0]) && isNum(a[1]) && typeName(a[0]) === typeName(a[1]) && num(a[0]) === num(a[1])),
  abs: (rt, a, l) => {
    argc("abs", a, 1, 1, l);
    if (a[0] instanceof Vec2) return new Vec2(Math.abs(a[0].x), Math.abs(a[0].y), a[0].i);
    return sameKind(a[0], Math.abs(numArg(a[0], "abs", 0, l)));
  },
  absi: (rt, a, l) => Math.abs(intArg(a[0], "absi", 0, l)),
  absf: (rt, a, l) => F(Math.abs(numArg(a[0], "absf", 0, l))),
  sign: (rt, a, l) => sameKind(a[0], Math.sign(numArg(a[0], "sign", 0, l))),
  signi: (rt, a, l) => Math.sign(intArg(a[0], "signi", 0, l)),
  signf: (rt, a, l) => F(Math.sign(numArg(a[0], "signf", 0, l))),
  min: (rt, a, l) => minmax("min", a, l, Math.min),
  max: (rt, a, l) => minmax("max", a, l, Math.max),
  mini: (rt, a, l) => Math.min(...a.map((x, i) => intArg(x, "mini", i, l))),
  maxi: (rt, a, l) => Math.max(...a.map((x, i) => intArg(x, "maxi", i, l))),
  minf: (rt, a, l) => F(Math.min(...a.map((x, i) => numArg(x, "minf", i, l)))),
  maxf: (rt, a, l) => F(Math.max(...a.map((x, i) => numArg(x, "maxf", i, l)))),
  clamp: (rt, a, l) => {
    argc("clamp", a, 3, 3, l);
    const [v, lo, hi] = a.map((x, i) => numArg(x, "clamp", i, l));
    const r = Math.min(Math.max(v, lo), hi);
    return anyFloat(a) ? F(r) : r;
  },
  clampi: (rt, a, l) => { const [v, lo, hi] = a.map((x, i) => intArg(x, "clampi", i, l)); return Math.min(Math.max(v, lo), hi); },
  clampf: (rt, a, l) => { const [v, lo, hi] = a.map((x, i) => numArg(x, "clampf", i, l)); return F(Math.min(Math.max(v, lo), hi)); },
  floor: (rt, a, l) => (a[0] instanceof Vec2 ? new Vec2(Math.floor(a[0].x), Math.floor(a[0].y), a[0].i) : sameKind(a[0], Math.floor(numArg(a[0], "floor", 0, l)))),
  ceil: (rt, a, l) => (a[0] instanceof Vec2 ? new Vec2(Math.ceil(a[0].x), Math.ceil(a[0].y), a[0].i) : sameKind(a[0], Math.ceil(numArg(a[0], "ceil", 0, l)))),
  round: (rt, a, l) => (a[0] instanceof Vec2 ? new Vec2(roundHalfAway(a[0].x), roundHalfAway(a[0].y), a[0].i) : sameKind(a[0], roundHalfAway(numArg(a[0], "round", 0, l)))),
  floori: (rt, a, l) => Math.floor(numArg(a[0], "floori", 0, l)),
  ceili: (rt, a, l) => Math.ceil(numArg(a[0], "ceili", 0, l)),
  roundi: (rt, a, l) => roundHalfAway(numArg(a[0], "roundi", 0, l)),
  floorf: (rt, a, l) => F(Math.floor(numArg(a[0], "floorf", 0, l))),
  ceilf: (rt, a, l) => F(Math.ceil(numArg(a[0], "ceilf", 0, l))),
  roundf: (rt, a, l) => F(roundHalfAway(numArg(a[0], "roundf", 0, l))),
  sqrt: (rt, a, l) => F(Math.sqrt(numArg(a[0], "sqrt", 0, l))),
  pow: (rt, a, l) => F(numArg(a[0], "pow", 0, l) ** numArg(a[1], "pow", 1, l)),
  exp: (rt, a, l) => F(Math.exp(numArg(a[0], "exp", 0, l))),
  log: (rt, a, l) => F(Math.log(numArg(a[0], "log", 0, l))),
  sin: (rt, a, l) => F(Math.sin(numArg(a[0], "sin", 0, l))),
  cos: (rt, a, l) => F(Math.cos(numArg(a[0], "cos", 0, l))),
  tan: (rt, a, l) => F(Math.tan(numArg(a[0], "tan", 0, l))),
  asin: (rt, a, l) => F(Math.asin(numArg(a[0], "asin", 0, l))),
  acos: (rt, a, l) => F(Math.acos(numArg(a[0], "acos", 0, l))),
  atan: (rt, a, l) => F(Math.atan(numArg(a[0], "atan", 0, l))),
  atan2: (rt, a, l) => F(Math.atan2(numArg(a[0], "atan2", 0, l), numArg(a[1], "atan2", 1, l))),
  deg_to_rad: (rt, a, l) => F(numArg(a[0], "deg_to_rad", 0, l) * Math.PI / 180),
  rad_to_deg: (rt, a, l) => F(numArg(a[0], "rad_to_deg", 0, l) * 180 / Math.PI),
  is_nan: (rt, a, l) => Number.isNaN(numArg(a[0], "is_nan", 0, l)),
  is_inf: (rt, a, l) => { const v = numArg(a[0], "is_inf", 0, l); return v === Infinity || v === -Infinity; },
  is_equal_approx: (rt, a, l) => {
    const x = numArg(a[0], "is_equal_approx", 0, l), y = numArg(a[1], "is_equal_approx", 1, l);
    return x === y || Math.abs(x - y) < Math.max(1e-5 * Math.abs(x), 1e-5);
  },
  is_zero_approx: (rt, a, l) => Math.abs(numArg(a[0], "is_zero_approx", 0, l)) < 1e-5,
  lerp: (rt, a, l) => {
    argc("lerp", a, 3, 3, l);
    const w = numArg(a[2], "lerp", 2, l);
    if (a[0] instanceof Vec2) return new Vec2(a[0].x + (a[1].x - a[0].x) * w, a[0].y + (a[1].y - a[0].y) * w);
    if (a[0] instanceof Color) return lerpColor(a[0], a[1], w);
    const x = numArg(a[0], "lerp", 0, l), y = numArg(a[1], "lerp", 1, l);
    return F(x + (y - x) * w);
  },
  lerpf: (rt, a, l) => { const [x, y, w] = a.map((v, i) => numArg(v, "lerpf", i, l)); return F(x + (y - x) * w); },
  inverse_lerp: (rt, a, l) => { const [x, y, v] = a.map((q, i) => numArg(q, "inverse_lerp", i, l)); return F((v - x) / (y - x)); },
  remap: (rt, a, l) => {
    const [v, i0, i1, o0, o1] = a.map((q, i) => numArg(q, "remap", i, l));
    return F(o0 + (o1 - o0) * ((v - i0) / (i1 - i0)));
  },
  move_toward: (rt, a, l) => {
    const [f, t, d] = a.map((q, i) => numArg(q, "move_toward", i, l));
    return F(Math.abs(t - f) <= d ? t : f + Math.sign(t - f) * d);
  },
  fmod: (rt, a, l) => F(numArg(a[0], "fmod", 0, l) % numArg(a[1], "fmod", 1, l)),
  fposmod: (rt, a, l) => { const x = numArg(a[0], "fposmod", 0, l), y = numArg(a[1], "fposmod", 1, l); return F(((x % y) + y) % y); },
  posmod: (rt, a, l) => {
    const x = intArg(a[0], "posmod", 0, l), y = intArg(a[1], "posmod", 1, l);
    if (y === 0) throw runtimeError(`Modulo by zero error in posmod().`, l);
    return ((x % y) + y) % y;
  },
  wrapi: (rt, a, l) => {
    const [v, lo, hi] = a.map((q, i) => intArg(q, "wrapi", i, l));
    const r = hi - lo;
    return r === 0 ? lo : lo + ((((v - lo) % r) + r) % r);
  },
  wrapf: (rt, a, l) => {
    const [v, lo, hi] = a.map((q, i) => numArg(q, "wrapf", i, l));
    const r = hi - lo;
    return F(r === 0 ? lo : lo + ((((v - lo) % r) + r) % r));
  },
  snapped: (rt, a, l) => {
    const v = numArg(a[0], "snapped", 0, l), s = numArg(a[1], "snapped", 1, l);
    const r = s === 0 ? v : Math.floor(v / s + 0.5) * s;
    return anyFloat(a) ? F(r) : r;
  },
  randi: (rt) => Math.floor(rt.rng.next() * 4294967296),
  randf: (rt) => F(rt.rng.next()),
  randi_range: (rt, a, l) => {
    let lo = intArg(a[0], "randi_range", 0, l), hi = intArg(a[1], "randi_range", 1, l);
    if (lo > hi) [lo, hi] = [hi, lo];
    return lo + Math.floor(rt.rng.next() * (hi - lo + 1));
  },
  randf_range: (rt, a, l) => {
    const lo = numArg(a[0], "randf_range", 0, l), hi = numArg(a[1], "randf_range", 1, l);
    return F(lo + rt.rng.next() * (hi - lo));
  },
  randfn: (rt, a, l) => {
    const mean = a.length ? numArg(a[0], "randfn", 0, l) : 0, dev = a.length > 1 ? numArg(a[1], "randfn", 1, l) : 1;
    const u = 1 - rt.rng.next(), v = rt.rng.next();
    return F(mean + dev * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
  },
  randomize: (rt) => { if (!rt.fixedSeed) rt.rng.seed(Date.now() ^ (Math.random() * 1e9)); return null; },
  seed: (rt, a, l) => { rt.rng.seed(intArg(a[0], "seed", 0, l)); return null; },
  hash: (rt, a) => strHash(hashKey(a[0])),
  char: (rt, a, l) => String.fromCodePoint(intArg(a[0], "char", 0, l)),
  Color8: (rt, a, l) => {
    const [r, g, b, al] = a.map((x, i) => intArg(x, "Color8", i, l));
    return new Color(r / 255, g / 255, b / 255, al === undefined ? 1 : al / 255);
  },
  instance_from_id: () => null,
  load: (rt, a, l) => { throw runtimeError(`load() reads files from a Godot project, which this playground doesn't have.`, l); },
  get_stack: (rt) => rt.frames.slice().reverse().map((f) => GDDict.from([["function", f.fn], ["line", f.line], ["source", "res://main.gd"]])),
  print_stack: (rt) => { for (const f of rt.frames.slice().reverse()) rt.print(`Frame: ${f.fn} (line ${f.line})`); return null; },
  // Playground extensions for the algorithm visualizer.
  viz_watch: (rt, a, l) => { rt.vizWatch(a[0], a.length > 1 ? rt.str(a[1]) : ""); return null; },
  viz_note: (rt, a) => { rt.viz.note = a.map((x) => rt.str(x)).join(""); if (rt.viz.roots) rt.vizFrame(); return null; },
  viz_frame: (rt) => { if (rt.viz.roots) rt.vizFrame(); return null; },
};

function roundHalfAway(x) { return x < 0 ? -Math.round(-x) : Math.round(x); }
function strHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
}
function lerpColor(a, b, w) {
  return new Color(a.r + (b.r - a.r) * w, a.g + (b.g - a.g) * w, a.b + (b.b - a.b) * w, a.a + (b.a - a.a) * w);
}

// ---------------------------------------------------------------- native classes
export function makeNativeClasses(rt) {
  const mk = (name, parent) => {
    const c = new GDClass(name, parent);
    c.native = true;
    c.nativeMethods = {};
    return c;
  };
  const node = (o) => o.fields.get("__node");
  const signalExists = (self, n, line) => {
    if (!self.cls.findSignal(n)) throw runtimeError(`Nonexistent signal "${n}" in "${rt.className(self.cls)}".`, line);
  };

  const Obj = mk("Object", null);
  Obj.nativeMethods = {
    get_class: (self) => { const nb = self.cls.nativeBase(); return nb ? nb.name : "Object"; },
    is_class: (self, a) => self.cls.isNamed(a[0]),
    has_method: (self, a) => !!self.cls.findMethod(a[0]) || !!self.cls.findNative(a[0]),
    has_signal: (self, a) => self.cls.findSignal(a[0]),
    get: (self, a, l) => { const v = rt.getMember(self, a[0], null, l); return v === undefined ? null : v; },
    set: (self, a, l) => { rt.setMember(self, a[0], a[1], null, l); return null; },
    call: (self, a, l) => rt.callMethod(self, a[0], a.slice(1), l),
    callv: (self, a, l) => rt.callMethod(self, a[0], a[1] || [], l),
    connect: (self, a, l) => { signalExists(self, a[0], l); return rt.signalMethod(new GDSignal(self, a[0]), "connect", [a[1]], l); },
    disconnect: (self, a, l) => rt.signalMethod(new GDSignal(self, a[0]), "disconnect", [a[1]], l),
    is_connected: (self, a, l) => rt.signalMethod(new GDSignal(self, a[0]), "is_connected", [a[1]], l),
    emit_signal: (self, a, l) => { rt.emit(self, a[0], a.slice(1), l); return null; },
    free: (self) => { freeObject(self); return null; },
    to_string: (self) => rt.objToString(self),
    get_instance_id: (self) => objectId(self),
    notification: () => null,
    get_script: () => null,
  };
  const RefCounted = mk("RefCounted", Obj);
  const Resource = mk("Resource", RefCounted);

  const freeObject = (o) => {
    const n = node(o);
    if (n) {
      for (const ch of [...n.children]) freeObject(ch);
      if (n.parent) {
        const pn = node(n.parent);
        pn.children = pn.children.filter((c) => c !== o);
        n.parent = null;
      }
    }
    o.freed = true;
  };

  const Node = mk("Node", Obj);
  Node.initNative = (o) => {
    o.fields.set("__node", {
      children: [], parent: null, inTree: false, name: rt.className(o.cls), processing: true,
      position: new Vec2(0, 0), rotation: 0, scale: new Vec2(1, 1), visible: true, dirty: true, cmds: [],
    });
  };
  Node.nativeGet = (o, name) => {
    const n = node(o);
    if (name === "name") return n.name;
    return undefined;
  };
  Node.nativeSet = (o, name, v, line) => {
    if (name === "name") { node(o).name = strArg(v, "name", 0, line); return true; }
    return false;
  };
  const requireNode = (v, line, what) => {
    if (!(v instanceof GDObject) || !node(v)) throw runtimeError(`${what} expects a Node, got ${typeName(v)}.`, line);
    if (v.freed) throw runtimeError(`${what}: the node was already freed.`, line);
    return v;
  };
  const findByPath = (start, path) => {
    let cur = start;
    for (const part of path.split("/")) {
      if (part === "" || part === ".") continue;
      if (part === "..") { cur = node(cur).parent; if (!cur) return null; continue; }
      cur = node(cur).children.find((c) => node(c).name === part) || null;
      if (!cur) return null;
    }
    return cur;
  };
  Node.nativeMethods = {
    add_child: (self, a, l) => {
      const ch = requireNode(a[0], l, "add_child()");
      if (ch === self) throw runtimeError(`Can't add a node as a child of itself.`, l);
      const cn = node(ch);
      if (cn.parent) throw runtimeError(`Can't add child "${cn.name}" to "${node(self).name}": it already has a parent. Use remove_child() first.`, l);
      const sn = node(self);
      // Godot keeps sibling names unique.
      if (sn.children.some((c) => node(c).name === cn.name)) {
        let i = 2;
        while (sn.children.some((c) => node(c).name === cn.name + i)) i++;
        cn.name = cn.name + i;
      }
      sn.children.push(ch);
      cn.parent = self;
      if (sn.inTree) rt.enterTree(ch);
      return null;
    },
    remove_child: (self, a, l) => {
      const ch = requireNode(a[0], l, "remove_child()");
      const sn = node(self);
      const i = sn.children.indexOf(ch);
      if (i < 0) throw runtimeError(`Cannot remove child: it is not a child of this node.`, l);
      sn.children.splice(i, 1);
      node(ch).parent = null;
      markOutOfTree(ch);
      return null;
    },
    get_children: (self) => node(self).children.slice(),
    get_child: (self, a, l) => {
      const ch = node(self).children;
      let i = intArg(a[0], "get_child", 0, l);
      if (i < 0) i += ch.length;
      if (i < 0 || i >= ch.length) throw runtimeError(`Index ${a[0]} is out of bounds (child count is ${ch.length}).`, l);
      return ch[i];
    },
    get_child_count: (self) => node(self).children.length,
    get_parent: (self) => node(self).parent,
    get_index: (self) => { const p = node(self).parent; return p ? node(p).children.indexOf(self) : -1; },
    queue_free: (self) => { freeObject(self); return null; },
    is_inside_tree: (self) => node(self).inTree,
    get_node: (self, a, l) => {
      const r = findByPath(self, strArg(a[0], "get_node", 0, l));
      if (!r) throw runtimeError(`Node not found: "${a[0]}".`, l);
      return r;
    },
    get_node_or_null: (self, a, l) => findByPath(self, strArg(a[0], "get_node_or_null", 0, l)),
    has_node: (self, a, l) => !!findByPath(self, strArg(a[0], "has_node", 0, l)),
    find_child: (self, a, l) => {
      const pattern = strArg(a[0], "find_child", 0, l);
      const re = new RegExp("^" + pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
      const walk = (o) => {
        for (const c of node(o).children) {
          if (re.test(node(c).name)) return c;
          const r = walk(c);
          if (r) return r;
        }
        return null;
      };
      return walk(self);
    },
    get_name: (self) => node(self).name,
    set_name: (self, a, l) => { node(self).name = strArg(a[0], "set_name", 0, l); return null; },
    set_process: (self, a) => { node(self).processing = truthy(a[0]); return null; },
    is_processing: (self) => node(self).processing,
    set_physics_process: (self, a) => { node(self).processing = truthy(a[0]); return null; },
    print_tree_pretty: (self) => {
      const walk = (o, prefix, last, root) => {
        rt.print((root ? " " : prefix + (last ? "┖╴" : "┠╴")) + node(o).name);
        const ch = node(o).children;
        ch.forEach((c, i) => walk(c, root ? " " : prefix + (last ? "   " : "┃  "), i === ch.length - 1, false));
      };
      walk(self, "", true, true);
      return null;
    },
    print_tree: (self) => {
      const walk = (o, path) => {
        rt.print(path);
        for (const c of node(o).children) walk(c, path + "/" + node(c).name);
      };
      rt.print(".");
      for (const c of node(self).children) walk(c, node(c).name);
      return null;
    },
    get_tree: (self, a, l) => { throw runtimeError(`get_tree() isn't available in this playground (there's no SceneTree).`, l); },
  };
  const markOutOfTree = (o) => {
    const n = node(o);
    n.inTree = false;
    for (const c of n.children) markOutOfTree(c);
  };

  const CanvasItem = mk("CanvasItem", Node);
  const drawGuard = (self, l) => {
    if (rt.drawing !== self) throw runtimeError(`Drawing functions can only be called inside _draw(). Call queue_redraw() to ask Godot to run _draw() again.`, l);
    return node(self).cmds;
  };
  const vecArg = (v, f, i, l) => {
    if (!(v instanceof Vec2)) throw runtimeError(`Invalid argument for "${f}()": argument ${i + 1} should be a Vector2 but is ${typeName(v)}.`, l);
    return v;
  };
  const colArg = (v, f, i, l) => {
    if (!(v instanceof Color)) throw runtimeError(`Invalid argument for "${f}()": argument ${i + 1} should be a Color but is ${typeName(v)}.`, l);
    return v.css();
  };
  CanvasItem.nativeGet = (o, name) => {
    if (name === "visible") return node(o).visible;
    return undefined;
  };
  CanvasItem.nativeSet = (o, name, v) => {
    if (name === "visible") { node(o).visible = truthy(v); return true; }
    return false;
  };
  CanvasItem.nativeMethods = {
    queue_redraw: (self) => { node(self).dirty = true; return null; },
    show: (self) => { node(self).visible = true; return null; },
    hide: (self) => { node(self).visible = false; return null; },
    get_viewport_rect: () => new Rect2(0, 0, rt.viewport.w, rt.viewport.h),
    draw_rect: (self, a, l) => {
      const cmds = drawGuard(self, l);
      const r = a[0];
      if (!(r instanceof Rect2)) throw runtimeError(`draw_rect() expects a Rect2 first, e.g. draw_rect(Rect2(x, y, w, h), Color.RED).`, l);
      const filled = a.length > 2 ? truthy(a[2]) : true;
      const width = a.length > 3 ? numArg(a[3], "draw_rect", 3, l) : -1;
      cmds.push({ op: "rect", x: r.x, y: r.y, w: r.w, h: r.h, color: colArg(a[1], "draw_rect", 1, l), filled, width });
      return null;
    },
    draw_circle: (self, a, l) => {
      const cmds = drawGuard(self, l);
      const p = vecArg(a[0], "draw_circle", 0, l);
      const filled = a.length > 3 ? truthy(a[3]) : true;
      const width = a.length > 4 ? numArg(a[4], "draw_circle", 4, l) : -1;
      cmds.push({ op: "circle", x: p.x, y: p.y, r: numArg(a[1], "draw_circle", 1, l), color: colArg(a[2], "draw_circle", 2, l), filled, width });
      return null;
    },
    draw_line: (self, a, l) => {
      const cmds = drawGuard(self, l);
      const p = vecArg(a[0], "draw_line", 0, l), q = vecArg(a[1], "draw_line", 1, l);
      cmds.push({ op: "line", x1: p.x, y1: p.y, x2: q.x, y2: q.y, color: colArg(a[2], "draw_line", 2, l), width: a.length > 3 ? numArg(a[3], "draw_line", 3, l) : 1 });
      return null;
    },
    draw_arc: (self, a, l) => {
      const cmds = drawGuard(self, l);
      const p = vecArg(a[0], "draw_arc", 0, l);
      cmds.push({ op: "arc", x: p.x, y: p.y, r: numArg(a[1], "draw_arc", 1, l), a0: numArg(a[2], "draw_arc", 2, l), a1: numArg(a[3], "draw_arc", 3, l), color: colArg(a[5], "draw_arc", 5, l), width: a.length > 6 ? numArg(a[6], "draw_arc", 6, l) : 1 });
      return null;
    },
    draw_colored_polygon: (self, a, l) => {
      const cmds = drawGuard(self, l);
      need(Array.isArray(a[0]), "draw_colored_polygon() expects an Array of Vector2 points.", l);
      cmds.push({ op: "poly", points: a[0].map((p, i) => vecArg(p, "draw_colored_polygon", i, l)).map((p) => [p.x, p.y]), color: colArg(a[1], "draw_colored_polygon", 1, l) });
      return null;
    },
    draw_polygon: (self, a, l) => {
      const cmds = drawGuard(self, l);
      need(Array.isArray(a[0]) && Array.isArray(a[1]) && a[1].length, "draw_polygon() expects (points: Array, colors: Array).", l);
      cmds.push({ op: "poly", points: a[0].map((p, i) => vecArg(p, "draw_polygon", i, l)).map((p) => [p.x, p.y]), color: colArg(a[1][0], "draw_polygon", 1, l) });
      return null;
    },
    draw_string: (self, a, l) => {
      const cmds = drawGuard(self, l);
      let i = 0;
      if (a[0] && a[0].fontDummy) i = 1;
      const p = vecArg(a[i], "draw_string", i, l);
      const text = rt.str(a[i + 1]);
      const size = a.length > i + 4 ? numArg(a[i + 4], "draw_string", i + 4, l) : 16;
      const color = a.length > i + 5 ? colArg(a[i + 5], "draw_string", i + 5, l) : "rgba(255,255,255,1)";
      cmds.push({ op: "text", x: p.x, y: p.y, text, size, color });
      return null;
    },
  };

  const Node2D = mk("Node2D", CanvasItem);
  Node2D.nativeGet = (o, name) => {
    const n = node(o);
    switch (name) {
      case "position": return n.position;
      case "rotation": return F(n.rotation);
      case "rotation_degrees": return F(n.rotation * 180 / Math.PI);
      case "scale": return n.scale;
      case "global_position": {
        let p = n.position;
        for (let par = n.parent; par && node(par).position; par = node(par).parent) {
          const pn = node(par);
          const c = Math.cos(pn.rotation), s = Math.sin(pn.rotation);
          p = new Vec2(pn.position.x + (p.x * c - p.y * s) * pn.scale.x, pn.position.y + (p.x * s + p.y * c) * pn.scale.y);
        }
        return p;
      }
    }
    return undefined;
  };
  Node2D.nativeSet = (o, name, v, line) => {
    const n = node(o);
    switch (name) {
      case "position": n.position = vecArg(v, "position", 0, line); if (n.position.i) n.position = new Vec2(v.x, v.y); return true;
      case "rotation": n.rotation = numArg(v, "rotation", 0, line); return true;
      case "rotation_degrees": n.rotation = numArg(v, "rotation_degrees", 0, line) * Math.PI / 180; return true;
      case "scale": n.scale = vecArg(v, "scale", 0, line); return true;
    }
    return false;
  };
  Node2D.nativeMethods = {
    translate: (self, a, l) => { const n = node(self); const d = vecArg(a[0], "translate", 0, l); n.position = new Vec2(n.position.x + d.x, n.position.y + d.y); return null; },
    rotate: (self, a, l) => { node(self).rotation += numArg(a[0], "rotate", 0, l); return null; },
    look_at: (self, a, l) => { const n = node(self); const t = vecArg(a[0], "look_at", 0, l); n.rotation = Math.atan2(t.y - n.position.y, t.x - n.position.x); return null; },
  };

  // Sprite-ish convenience isn't provided: draw with _draw() instead.
  const classes = { Object: Obj, RefCounted, Resource, Node, CanvasItem, Node2D };
  Obj.abstractNative = false;
  CanvasItem.abstractNative = true;
  return classes;
}

// ---------------------------------------------------------------- attribute access on built-in types
export function getTypeAttr(rt, v, name, line) {
  if (v instanceof Vec2) {
    if (name === "x") return v.i ? v.x : F(v.x);
    if (name === "y") return v.i ? v.y : F(v.y);
  } else if (v instanceof Color) {
    switch (name) {
      case "r": case "g": case "b": case "a": return F(v[name]);
      case "r8": return Math.round(v.r * 255);
      case "g8": return Math.round(v.g * 255);
      case "b8": return Math.round(v.b * 255);
      case "a8": return Math.round(v.a * 255);
      case "h": return F(toHsv(v).h);
      case "s": return F(toHsv(v).s);
      case "v": return F(toHsv(v).v);
    }
  } else if (v instanceof Rect2) {
    switch (name) {
      case "position": return new Vec2(v.x, v.y);
      case "size": return new Vec2(v.w, v.h);
      case "end": return new Vec2(v.x + v.w, v.y + v.h);
    }
  } else if (v instanceof GDDict) {
    if (v.has(name)) return v.get(name);
    throw runtimeError(`Invalid access to property or key "${name}" on a base object of type "Dictionary".`, line);
  }
  throw runtimeError(`Invalid access to property or key "${name}" on a base object of type "${typeName(v)}".`, line);
}

export function setValueAttr(v, name, val, line) {
  if (v instanceof Vec2) {
    if (!isNum(val)) throw runtimeError(`Can't assign a ${typeName(val)} to Vector2.${name}.`, line);
    const n = v.i ? Math.trunc(num(val)) : num(val);
    if (name === "x") return new Vec2(n, v.y, v.i);
    if (name === "y") return new Vec2(v.x, n, v.i);
  } else if (v instanceof Color) {
    if (["r", "g", "b", "a"].includes(name)) {
      const c = new Color(v.r, v.g, v.b, v.a);
      c[name] = num(val);
      return c;
    }
  } else if (v instanceof Rect2) {
    if (name === "position" && val instanceof Vec2) return new Rect2(val.x, val.y, v.w, v.h);
    if (name === "size" && val instanceof Vec2) return new Rect2(v.x, v.y, val.x, val.y);
  }
  throw runtimeError(`Invalid assignment of property "${name}" on a base object of type "${typeName(v)}".`, line);
}

// ---------------------------------------------------------------- methods on built-in types
export function callTypeMethod(rt, v, name, args, line) {
  let table;
  if (typeof v === "string") table = STRING_METHODS;
  else if (Array.isArray(v)) table = ARRAY_METHODS;
  else if (v instanceof GDDict) table = DICT_METHODS;
  else if (v instanceof Vec2) table = VEC_METHODS;
  else if (v instanceof Color) table = COLOR_METHODS;
  else if (v instanceof Rect2) table = RECT_METHODS;
  if (table && table[name]) return table[name](rt, v, args, line);
  if (v instanceof GDDict && v.has(name) && v.get(name) instanceof GDCallable) {
    return rt.callCallable(v.get(name), args, line);
  }
  if (v === null) throw runtimeError(`Cannot call method "${name}" on a null value.`, line);
  let hint = "";
  if ((typeof v === "number" || v instanceof GDFloat) && GLOBAL_FUNCS[name]) hint = ` Use the global function ${name}(value) instead.`;
  if (typeof v === "string" && name === "size") hint = " Use .length() for Strings.";
  if (Array.isArray(v) && name === "length") hint = " Use .size() for Arrays.";
  if (Array.isArray(v) && name === "add") hint = " Use .append() to add to an Array.";
  if (Array.isArray(v) && name === "remove") hint = " Use .remove_at(index) or .erase(value).";
  if (v instanceof GDDict && name === "length") hint = " Use .size() for Dictionaries.";
  throw runtimeError(`Invalid call. Nonexistent function "${name}" in base "${typeName(v)}".${hint}`, line);
}

const ro = (arr, line) => { if (arr.readOnly) throw runtimeError("Array is in read-only state (it's a constant).", line); };
const callc = (rt, c, args, line, fname) => {
  if (!(c instanceof GDCallable)) throw runtimeError(`${fname}() expects a Callable (for example a lambda: func(x): return x * 2).`, line);
  return rt.callCallable(c, args, line);
};
const sliceIdx = (i, n) => (i < 0 ? Math.max(0, i + n) : Math.min(i, n));

const ARRAY_METHODS = {
  size: (rt, a) => a.length,
  is_empty: (rt, a) => a.length === 0,
  append: (rt, a, [v], l) => { ro(a, l); if (a.elemHint) v = rt.coerce(v, a.elemHint, null, l, "array element"); a.push(v); return null; },
  push_back: (rt, a, [v], l) => ARRAY_METHODS.append(rt, a, [v], l),
  push_front: (rt, a, [v], l) => { ro(a, l); rt.charge(a.length); a.unshift(v); return null; },
  append_array: (rt, a, [b], l) => { ro(a, l); need(Array.isArray(b), "append_array() expects an Array.", l); rt.charge(b.length); for (const x of b) a.push(x); return null; },
  insert: (rt, a, [i, v], l) => {
    ro(a, l);
    let idx = intArg(i, "insert", 0, l);
    if (idx < 0) idx += a.length;
    if (idx < 0 || idx > a.length) throw runtimeError(`insert(): index ${i} is out of bounds (size ${a.length}).`, l);
    rt.charge(a.length - idx);
    a.splice(idx, 0, v);
    return 0;
  },
  remove_at: (rt, a, [i], l) => {
    ro(a, l);
    let idx = intArg(i, "remove_at", 0, l);
    if (idx < 0) idx += a.length;
    if (idx < 0 || idx >= a.length) throw runtimeError(`remove_at(): index ${i} is out of bounds (size ${a.length}).`, l);
    rt.charge(a.length - idx);
    a.splice(idx, 1);
    return null;
  },
  erase: (rt, a, [v], l) => { ro(a, l); rt.charge(a.length); const i = a.findIndex((x) => gdEquals(x, v)); if (i >= 0) a.splice(i, 1); return null; },
  clear: (rt, a, args, l) => { ro(a, l); a.length = 0; return null; },
  pop_back: (rt, a, args, l) => { ro(a, l); return a.length ? a.pop() : (rt.print(`Error (line ${l}): Can't pop_back() from an empty Array; returned null.`, "err"), null); },
  pop_front: (rt, a, args, l) => { ro(a, l); rt.charge(a.length); return a.length ? a.shift() : (rt.print(`Error (line ${l}): Can't pop_front() from an empty Array; returned null.`, "err"), null); },
  pop_at: (rt, a, [i], l) => {
    ro(a, l);
    let idx = intArg(i, "pop_at", 0, l);
    if (idx < 0) idx += a.length;
    if (idx < 0 || idx >= a.length) { rt.print(`Error (line ${l}): pop_at() index ${i} out of bounds; returned null.`, "err"); return null; }
    return a.splice(idx, 1)[0];
  },
  front: (rt, a, args, l) => (a.length ? a[0] : (rt.print(`Error (line ${l}): Can't take front() of an empty Array; returned null.`, "err"), null)),
  back: (rt, a, args, l) => (a.length ? a[a.length - 1] : (rt.print(`Error (line ${l}): Can't take back() of an empty Array; returned null.`, "err"), null)),
  has: (rt, a, [v]) => { rt.charge(a.length); return a.some((x) => gdEquals(x, v)); },
  find: (rt, a, [v, from = 0], l) => {
    let f = intArg(from, "find", 1, l);
    if (f < 0) f += a.length;
    for (let i = Math.max(0, f); i < a.length; i++) { rt.charge(1); rt.vizRead(a, i); if (gdEquals(a[i], v)) return i; }
    return -1;
  },
  rfind: (rt, a, [v, from = -1], l) => {
    let f = intArg(from, "rfind", 1, l);
    if (f < 0) f += a.length;
    for (let i = Math.min(f, a.length - 1); i >= 0; i--) { rt.charge(1); if (gdEquals(a[i], v)) return i; }
    return -1;
  },
  count: (rt, a, [v]) => { rt.charge(a.length); return a.filter((x) => gdEquals(x, v)).length; },
  sort: (rt, a, args, l) => { ro(a, l); rt.charge(Math.ceil(a.length * Math.log2(a.length + 1))); a.sort(cmpVariant); return null; },
  sort_custom: (rt, a, [c], l) => {
    ro(a, l);
    const sorted = a.slice().sort((x, y) => {
      if (truthy(callc(rt, c, [x, y], l, "sort_custom"))) return -1;
      if (truthy(callc(rt, c, [y, x], l, "sort_custom"))) return 1;
      return 0;
    });
    for (let i = 0; i < a.length; i++) a[i] = sorted[i];
    return null;
  },
  reverse: (rt, a, args, l) => { ro(a, l); rt.charge(a.length); a.reverse(); return null; },
  duplicate: (rt, a, [deep = false]) => { rt.charge(a.length); const c = deepCopy(a, truthy(deep)); if (a.elemHint) c.elemHint = a.elemHint; return c; },
  slice: (rt, a, [b, e = 2147483647, step = 1, deep = false], l) => {
    const n = a.length;
    let s = intArg(step, "slice", 2, l);
    if (s === 0) throw runtimeError("slice() step cannot be zero.", l);
    const out = [];
    let bi = intArg(b, "slice", 0, l), ei = intArg(e, "slice", 1, l);
    if (s > 0) {
      bi = sliceIdx(bi, n); ei = sliceIdx(ei, n);
      for (let i = bi; i < ei; i += s) out.push(a[i]);
    } else {
      bi = bi < 0 ? bi + n : Math.min(bi, n - 1);
      ei = ei < 0 ? ei + n : ei;
      for (let i = bi; i > ei && i >= 0; i += s) out.push(a[i]);
    }
    rt.charge(out.length);
    return truthy(deep) ? deepCopy(out, true) : out;
  },
  map: (rt, a, [c], l) => a.map((x) => callc(rt, c, [x], l, "map")),
  filter: (rt, a, [c], l) => a.filter((x) => truthy(callc(rt, c, [x], l, "filter"))),
  reduce: (rt, a, [c, acc = null], l) => {
    let i = 0;
    if (acc === null && a.length) { acc = a[0]; i = 1; }
    for (; i < a.length; i++) acc = callc(rt, c, [acc, a[i]], l, "reduce");
    return acc;
  },
  any: (rt, a, [c], l) => a.some((x) => truthy(callc(rt, c, [x], l, "any"))),
  all: (rt, a, [c], l) => a.every((x) => truthy(callc(rt, c, [x], l, "all"))),
  min: (rt, a) => (rt.charge(a.length), a.length ? a.reduce((m, x) => (cmpVariant(x, m) < 0 ? x : m)) : null),
  max: (rt, a) => (rt.charge(a.length), a.length ? a.reduce((m, x) => (cmpVariant(x, m) > 0 ? x : m)) : null),
  pick_random: (rt, a) => (a.length ? a[Math.floor(rt.rng.next() * a.length)] : null),
  shuffle: (rt, a, args, l) => {
    ro(a, l);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rt.rng.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return null;
  },
  fill: (rt, a, [v], l) => { ro(a, l); rt.charge(a.length); a.fill(v); return null; },
  resize: (rt, a, [n], l) => {
    ro(a, l);
    const size = intArg(n, "resize", 0, l);
    if (size < 0 || size > 10_000_000) throw runtimeError(`resize(): invalid size ${size}.`, l);
    const old = a.length;
    a.length = size;
    const fillV = a.elemHint ? rt.defaultFor(a.elemHint, null) : null;
    for (let i = old; i < size; i++) a[i] = fillV;
    return 0;
  },
  bsearch: (rt, a, [v, before = true]) => {
    let lo = 0, hi = a.length;
    const b = truthy(before);
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const c = cmpVariant(a[mid], v);
      if (c < 0 || (!b && c === 0)) lo = mid + 1; else hi = mid;
    }
    return lo;
  },
  hash: (rt, a) => strHash(hashKey(a)),
  is_read_only: (rt, a) => !!a.readOnly,
  make_read_only: (rt, a) => { a.readOnly = true; return null; },
  get: (rt, a, [i], l) => rt.getIndex(a, i, l),
  set: (rt, a, [i, v], l) => { rt.setIndex(a, i, v, l); return null; },
};

const DICT_METHODS = {
  size: (rt, d) => d.size,
  is_empty: (rt, d) => d.size === 0,
  has: (rt, d, [k]) => d.has(k),
  has_all: (rt, d, [ks], l) => { need(Array.isArray(ks), "has_all() expects an Array of keys.", l); return ks.every((k) => d.has(k)); },
  get: (rt, d, [k, def = null]) => (d.has(k) ? d.get(k) : def),
  get_or_add: (rt, d, [k, def = null], l) => {
    if (!d.has(k)) { if (d.readOnly) throw runtimeError("Dictionary is read-only.", l); d.set(k, def); }
    return d.get(k);
  },
  keys: (rt, d) => { rt.charge(d.size); return d.keys(); },
  values: (rt, d) => { rt.charge(d.size); return d.values(); },
  erase: (rt, d, [k], l) => { if (d.readOnly) throw runtimeError("Dictionary is in read-only state (it's a constant).", l); return d.delete(k); },
  clear: (rt, d, a, l) => { if (d.readOnly) throw runtimeError("Dictionary is in read-only state.", l); d.clear(); return null; },
  merge: (rt, d, [o, overwrite = false], l) => {
    need(o instanceof GDDict, "merge() expects a Dictionary.", l);
    for (const [k, v] of o.entries()) if (truthy(overwrite) || !d.has(k)) d.set(k, v);
    return null;
  },
  merged: (rt, d, [o, overwrite = false], l) => {
    const c = deepCopy(d, false);
    DICT_METHODS.merge(rt, c, [o, overwrite], l);
    return c;
  },
  duplicate: (rt, d, [deep = false]) => deepCopy(d, truthy(deep)),
  find_key: (rt, d, [v]) => { for (const [k, x] of d.entries()) if (gdEquals(x, v)) return k; return null; },
  hash: (rt, d) => strHash(d.entries().map(([k, v]) => hashKey(k) + "=" + hashKey(v)).join(";")),
  is_read_only: (rt, d) => !!d.readOnly,
  make_read_only: (rt, d) => { d.readOnly = true; return null; },
};

const caseWords = (s) => s
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
  .replace(/[_\-]+/g, " ")
  .trim()
  .split(/\s+/)
  .filter(Boolean);

const STRING_METHODS = {
  length: (rt, s) => s.length,
  is_empty: (rt, s) => s.length === 0,
  to_upper: (rt, s) => s.toUpperCase(),
  to_lower: (rt, s) => s.toLowerCase(),
  capitalize: (rt, s) => caseWords(s).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" "),
  to_snake_case: (rt, s) => caseWords(s).map((w) => w.toLowerCase()).join("_"),
  to_camel_case: (rt, s) => caseWords(s).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w.toLowerCase())).join(""),
  to_pascal_case: (rt, s) => caseWords(s).map((w) => w[0].toUpperCase() + w.slice(1)).join(""),
  substr: (rt, s, [from, len = -1], l) => {
    const f = intArg(from, "substr", 0, l), n = intArg(len, "substr", 1, l);
    return n < 0 ? s.slice(f) : s.substr(f, n);
  },
  left: (rt, s, [n], l) => { const k = intArg(n, "left", 0, l); return k < 0 ? s.slice(0, Math.max(0, s.length + k)) : s.slice(0, k); },
  right: (rt, s, [n], l) => { const k = intArg(n, "right", 0, l); return k < 0 ? s.slice(-k) : k === 0 ? "" : s.slice(-k); },
  begins_with: (rt, s, [t], l) => s.startsWith(strArg(t, "begins_with", 0, l)),
  ends_with: (rt, s, [t], l) => s.endsWith(strArg(t, "ends_with", 0, l)),
  contains: (rt, s, [t], l) => s.includes(strArg(t, "contains", 0, l)),
  containsn: (rt, s, [t], l) => s.toLowerCase().includes(strArg(t, "containsn", 0, l).toLowerCase()),
  find: (rt, s, [t, from = 0], l) => s.indexOf(strArg(t, "find", 0, l), intArg(from, "find", 1, l)),
  findn: (rt, s, [t, from = 0], l) => s.toLowerCase().indexOf(strArg(t, "findn", 0, l).toLowerCase(), intArg(from, "findn", 1, l)),
  rfind: (rt, s, [t, from = -1], l) => { const f = intArg(from, "rfind", 1, l); return s.lastIndexOf(strArg(t, "rfind", 0, l), f < 0 ? s.length + f + 1 : f); },
  count: (rt, s, [t], l) => {
    const w = strArg(t, "count", 0, l);
    if (!w) return 0;
    let c = 0, i = 0;
    while ((i = s.indexOf(w, i)) >= 0) { c++; i += w.length; }
    return c;
  },
  replace: (rt, s, [a, b], l) => s.split(strArg(a, "replace", 0, l)).join(strArg(b, "replace", 1, l)),
  replacen: (rt, s, [a, b], l) => s.replace(new RegExp(strArg(a, "replacen", 0, l).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), strArg(b, "replacen", 1, l)),
  split: (rt, s, [d = "", allowEmpty = true, maxsplit = 0], l) => {
    const delim = strArg(d, "split", 0, l);
    let parts;
    const max = intArg(maxsplit, "split", 2, l);
    if (delim === "") parts = s.split("");
    else if (max > 0) {
      parts = [];
      let rest = s;
      while (parts.length < max) {
        const i = rest.indexOf(delim);
        if (i < 0) break;
        parts.push(rest.slice(0, i));
        rest = rest.slice(i + delim.length);
      }
      parts.push(rest);
    } else parts = s.split(delim);
    return truthy(allowEmpty) ? parts : parts.filter((p) => p !== "");
  },
  rsplit: (rt, s, [d = "", allowEmpty = true], l) => STRING_METHODS.split(rt, s, [d, allowEmpty], l),
  split_floats: (rt, s, [d, allowEmpty = true], l) => s.split(strArg(d, "split_floats", 0, l)).filter((p) => truthy(allowEmpty) || p !== "").map((p) => F(parseFloat(p) || 0)),
  join: (rt, s, [parts], l) => { need(Array.isArray(parts), "join() expects an Array of Strings.", l); return parts.map((p) => rt.str(p)).join(s); },
  strip_edges: (rt, s, [left = true, right = true]) => {
    let r = s;
    if (truthy(left)) r = r.replace(/^\s+/, "");
    if (truthy(right)) r = r.replace(/\s+$/, "");
    return r;
  },
  lstrip: (rt, s, [chars], l) => { const c = strArg(chars, "lstrip", 0, l); let i = 0; while (i < s.length && c.includes(s[i])) i++; return s.slice(i); },
  rstrip: (rt, s, [chars], l) => { const c = strArg(chars, "rstrip", 0, l); let i = s.length; while (i > 0 && c.includes(s[i - 1])) i--; return s.slice(0, i); },
  trim_prefix: (rt, s, [p], l) => (s.startsWith(strArg(p, "trim_prefix", 0, l)) ? s.slice(p.length) : s),
  trim_suffix: (rt, s, [p], l) => (p && s.endsWith(strArg(p, "trim_suffix", 0, l)) ? s.slice(0, s.length - p.length) : s),
  to_int: (rt, s) => { const m = s.trim().match(/^[+-]?\d+/); return m ? parseInt(m[0], 10) : 0; },
  to_float: (rt, s) => { const n = parseFloat(s); return F(Number.isNaN(n) ? 0 : n); },
  is_valid_int: (rt, s) => /^[+-]?\d+$/.test(s),
  is_valid_float: (rt, s) => /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s),
  is_valid_identifier: (rt, s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s),
  repeat: (rt, s, [n], l) => {
    const k = intArg(n, "repeat", 0, l);
    if (k < 0) throw runtimeError("repeat() count can't be negative.", l);
    if (s.length * k > 5_000_000) throw runtimeError("repeat() would create a string that is too long.", l);
    return s.repeat(k);
  },
  reverse: (rt, s) => [...s].reverse().join(""),
  pad_zeros: (rt, s, [n], l) => {
    const k = intArg(n, "pad_zeros", 0, l);
    const neg = s.startsWith("-");
    const body = neg ? s.slice(1) : s;
    const dot = body.indexOf(".");
    const intPart = dot < 0 ? body : body.slice(0, dot);
    return (neg ? "-" : "") + intPart.padStart(k, "0") + (dot < 0 ? "" : body.slice(dot));
  },
  pad_decimals: (rt, s, [n], l) => {
    const k = intArg(n, "pad_decimals", 0, l);
    const v = parseFloat(s);
    return Number.isNaN(v) ? s : v.toFixed(k);
  },
  lpad: (rt, s, [n, ch = " "], l) => s.padStart(intArg(n, "lpad", 0, l), strArg(ch, "lpad", 1, l)),
  rpad: (rt, s, [n, ch = " "], l) => s.padEnd(intArg(n, "rpad", 0, l), strArg(ch, "rpad", 1, l)),
  unicode_at: (rt, s, [i], l) => {
    const k = intArg(i, "unicode_at", 0, l);
    if (k < 0 || k >= s.length) throw runtimeError(`unicode_at(): index ${k} out of bounds (length ${s.length}).`, l);
    return s.codePointAt(k);
  },
  get_slice: (rt, s, [d, i], l) => { const p = s.split(strArg(d, "get_slice", 0, l)); const k = intArg(i, "get_slice", 1, l); return p[k] === undefined ? "" : p[k]; },
  get_slice_count: (rt, s, [d], l) => s.split(strArg(d, "get_slice_count", 0, l)).length,
  is_subsequence_of: (rt, s, [t], l) => {
    const text = strArg(t, "is_subsequence_of", 0, l);
    let i = 0;
    for (const ch of text) if (ch === s[i]) i++;
    return i === s.length;
  },
  casecmp_to: (rt, s, [t]) => (s < t ? -1 : s > t ? 1 : 0),
  nocasecmp_to: (rt, s, [t]) => { const a = s.toLowerCase(), b = String(t).toLowerCase(); return a < b ? -1 : a > b ? 1 : 0; },
  format: (rt, s, [values, placeholder = "{_}"], l) => {
    const ph = strArg(placeholder, "format", 1, l);
    const [pre, post] = ph.split("_");
    let out = s;
    if (Array.isArray(values)) {
      values.forEach((v, i) => { out = out.split(pre + i + post).join(rt.str(v)); });
    } else if (values instanceof GDDict) {
      for (const [k, v] of values.entries()) out = out.split(pre + rt.str(k) + post).join(rt.str(v));
    } else throw runtimeError("format() expects an Array or a Dictionary of values.", l);
    return out;
  },
  hash: (rt, s) => strHash(s),
  md5_text: (rt, s) => strHash(s).toString(16).padStart(8, "0"),
  c_escape: (rt, s) => JSON.stringify(s).slice(1, -1),
  indent: (rt, s, [p]) => s.split("\n").map((x) => (x ? p + x : x)).join("\n"),
  dedent: (rt, s) => {
    const lines = s.split("\n");
    const m = Math.min(...lines.filter((x) => x.trim()).map((x) => x.match(/^\s*/)[0].length));
    return lines.map((x) => x.slice(m)).join("\n");
  },
  to_ascii_buffer: (rt, s) => [...s].map((c) => c.charCodeAt(0) & 255),
  to_utf8_buffer: (rt, s) => [...new TextEncoder().encode(s)],
};

const VEC_METHODS = {
  length: (rt, v) => F(Math.hypot(v.x, v.y)),
  length_squared: (rt, v) => (v.i ? v.x * v.x + v.y * v.y : F(v.x * v.x + v.y * v.y)),
  normalized: (rt, v) => { const n = Math.hypot(v.x, v.y); return n ? new Vec2(v.x / n, v.y / n) : new Vec2(0, 0); },
  is_normalized: (rt, v) => Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-5,
  distance_to: (rt, v, [o], l) => { need(o instanceof Vec2, "distance_to() expects a Vector2.", l); return F(Math.hypot(o.x - v.x, o.y - v.y)); },
  distance_squared_to: (rt, v, [o], l) => { need(o instanceof Vec2, "distance_squared_to() expects a Vector2.", l); return F((o.x - v.x) ** 2 + (o.y - v.y) ** 2); },
  direction_to: (rt, v, [o], l) => {
    need(o instanceof Vec2, "direction_to() expects a Vector2.", l);
    const dx = o.x - v.x, dy = o.y - v.y, n = Math.hypot(dx, dy);
    return n ? new Vec2(dx / n, dy / n) : new Vec2(0, 0);
  },
  dot: (rt, v, [o], l) => { need(o instanceof Vec2, "dot() expects a Vector2.", l); return F(v.x * o.x + v.y * o.y); },
  cross: (rt, v, [o], l) => { need(o instanceof Vec2, "cross() expects a Vector2.", l); return F(v.x * o.y - v.y * o.x); },
  angle: (rt, v) => F(Math.atan2(v.y, v.x)),
  angle_to: (rt, v, [o]) => F(Math.atan2(v.x * o.y - v.y * o.x, v.x * o.x + v.y * o.y)),
  angle_to_point: (rt, v, [o]) => F(Math.atan2(o.y - v.y, o.x - v.x)),
  rotated: (rt, v, [a], l) => { const t = numArg(a, "rotated", 0, l); const c = Math.cos(t), s = Math.sin(t); return new Vec2(v.x * c - v.y * s, v.x * s + v.y * c); },
  abs: (rt, v) => new Vec2(Math.abs(v.x), Math.abs(v.y), v.i),
  floor: (rt, v) => new Vec2(Math.floor(v.x), Math.floor(v.y), v.i),
  ceil: (rt, v) => new Vec2(Math.ceil(v.x), Math.ceil(v.y), v.i),
  round: (rt, v) => new Vec2(roundHalfAway(v.x), roundHalfAway(v.y), v.i),
  sign: (rt, v) => new Vec2(Math.sign(v.x), Math.sign(v.y), v.i),
  clamp: (rt, v, [lo, hi]) => new Vec2(Math.min(Math.max(v.x, lo.x), hi.x), Math.min(Math.max(v.y, lo.y), hi.y), v.i),
  lerp: (rt, v, [o, w], l) => { const t = numArg(w, "lerp", 1, l); return new Vec2(v.x + (o.x - v.x) * t, v.y + (o.y - v.y) * t); },
  move_toward: (rt, v, [o, d], l) => {
    const delta = numArg(d, "move_toward", 1, l);
    const dx = o.x - v.x, dy = o.y - v.y, n = Math.hypot(dx, dy);
    if (n <= delta || n < 1e-5) return new Vec2(o.x, o.y);
    return new Vec2(v.x + (dx / n) * delta, v.y + (dy / n) * delta);
  },
  limit_length: (rt, v, [len = F(1)], l) => {
    const m = numArg(len, "limit_length", 0, l), n = Math.hypot(v.x, v.y);
    return n > m && n > 0 ? new Vec2((v.x / n) * m, (v.y / n) * m) : v;
  },
  is_equal_approx: (rt, v, [o]) => Math.abs(v.x - o.x) < 1e-5 && Math.abs(v.y - o.y) < 1e-5,
  is_zero_approx: (rt, v) => Math.abs(v.x) < 1e-5 && Math.abs(v.y) < 1e-5,
  snapped: (rt, v, [s]) => new Vec2(s.x ? Math.floor(v.x / s.x + 0.5) * s.x : v.x, s.y ? Math.floor(v.y / s.y + 0.5) * s.y : v.y, v.i),
  orthogonal: (rt, v) => new Vec2(v.y, -v.x, v.i),
  aspect: (rt, v) => F(v.x / v.y),
  reflect: (rt, v, [n]) => { const d = 2 * (v.x * n.x + v.y * n.y); return new Vec2(d * n.x - v.x, d * n.y - v.y); },
  bounce: (rt, v, [n]) => { const d = 2 * (v.x * n.x + v.y * n.y); return new Vec2(v.x - d * n.x, v.y - d * n.y); },
  slide: (rt, v, [n]) => { const d = v.x * n.x + v.y * n.y; return new Vec2(v.x - d * n.x, v.y - d * n.y); },
  project: (rt, v, [b]) => { const d = (v.x * b.x + v.y * b.y) / (b.x * b.x + b.y * b.y); return new Vec2(b.x * d, b.y * d); },
  min_axis_index: (rt, v) => (v.x < v.y ? 0 : 1),
  max_axis_index: (rt, v) => (v.x < v.y ? 1 : 0),
};

const COLOR_METHODS = {
  lightened: (rt, c, [a], l) => { const t = numArg(a, "lightened", 0, l); return new Color(c.r + (1 - c.r) * t, c.g + (1 - c.g) * t, c.b + (1 - c.b) * t, c.a); },
  darkened: (rt, c, [a], l) => { const t = numArg(a, "darkened", 0, l); return new Color(c.r * (1 - t), c.g * (1 - t), c.b * (1 - t), c.a); },
  lerp: (rt, c, [o, w], l) => lerpColor(c, o, numArg(w, "lerp", 1, l)),
  inverted: (rt, c) => new Color(1 - c.r, 1 - c.g, 1 - c.b, c.a),
  to_html: (rt, c, [withAlpha = true]) => {
    const h = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0");
    return h(c.r) + h(c.g) + h(c.b) + (truthy(withAlpha) ? h(c.a) : "");
  },
  is_equal_approx: (rt, c, [o]) => ["r", "g", "b", "a"].every((k) => Math.abs(c[k] - o[k]) < 1e-5),
  luminance: (rt, c) => F(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b),
};

const RECT_METHODS = {
  has_point: (rt, r, [p], l) => { need(p instanceof Vec2, "has_point() expects a Vector2.", l); return p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h; },
  intersects: (rt, r, [o], l) => { need(o instanceof Rect2, "intersects() expects a Rect2.", l); return r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h; },
  encloses: (rt, r, [o]) => o.x >= r.x && o.y >= r.y && o.x + o.w <= r.x + r.w && o.y + o.h <= r.y + r.h,
  get_center: (rt, r) => new Vec2(r.x + r.w / 2, r.y + r.h / 2),
  get_area: (rt, r) => F(r.w * r.h),
  grow: (rt, r, [by], l) => { const g = numArg(by, "grow", 0, l); return new Rect2(r.x - g, r.y - g, r.w + 2 * g, r.h + 2 * g); },
  abs: (rt, r) => new Rect2(Math.min(r.x, r.x + r.w), Math.min(r.y, r.y + r.h), Math.abs(r.w), Math.abs(r.h)),
  merge: (rt, r, [o]) => {
    const x = Math.min(r.x, o.x), y = Math.min(r.y, o.y);
    return new Rect2(x, y, Math.max(r.x + r.w, o.x + o.w) - x, Math.max(r.y + r.h, o.y + o.h) - y);
  },
  intersection: (rt, r, [o]) => {
    const x = Math.max(r.x, o.x), y = Math.max(r.y, o.y);
    const x2 = Math.min(r.x + r.w, o.x + o.w), y2 = Math.min(r.y + r.h, o.y + o.h);
    return x2 <= x || y2 <= y ? new Rect2(0, 0, 0, 0) : new Rect2(x, y, x2 - x, y2 - y);
  },
};
