// Bundles the app into one self-contained dist/index.html.
// Each ES module becomes a function scope; imports become reads from earlier modules.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseUnitFile } from "./src/app/lessonfmt.js";

const ROOT = dirname(fileURLToPath(import.meta.url));
const ENTRY = resolve(ROOT, "src/app/app.js");

const IMPORT_RE = /^import\s*\{([\s\S]*?)\}\s*from\s*["'](.+?)["'];?[ \t]*$/gm;
const EXPORT_LIST_RE = /^export\s*\{([\s\S]*?)\};?[ \t]*$/gm;
const EXPORT_DECL_RE = /^export\s+(async\s+function\*?|function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;

const modules = new Map(); // abs path -> { id, code, deps }
const order = [];
const visiting = new Set();

function load(file) {
  if (modules.has(file)) return;
  if (visiting.has(file)) throw new Error("Circular import involving " + relative(ROOT, file));
  visiting.add(file);
  let src = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const id = relative(ROOT, file).replace(/\\/g, "/");
  const deps = [];
  src = src.replace(IMPORT_RE, (m, names, spec) => {
    const dep = resolve(dirname(file), spec);
    deps.push(dep);
    const binds = names.split(",").map((s) => s.trim()).filter(Boolean)
      .map((s) => { const [a, b] = s.split(/\s+as\s+/); return b ? `${a}: ${b}` : a; });
    return `const { ${binds.join(", ")} } = __mod[${JSON.stringify(relative(ROOT, dep).replace(/\\/g, "/"))}];`;
  });
  if (/^\s*import\s/m.test(src)) throw new Error(`Unsupported import form in ${id}`);
  const exported = [];
  src = src.replace(EXPORT_LIST_RE, (m, names) => {
    for (const s of names.split(",").map((x) => x.trim()).filter(Boolean)) {
      const [a, b] = s.split(/\s+as\s+/);
      exported.push(b ? `${b}: ${a}` : a);
    }
    return "";
  });
  src = src.replace(EXPORT_DECL_RE, (m, kind, name) => { exported.push(name); return m.replace(/^export\s+/, ""); });
  if (/^\s*export\s/m.test(src)) throw new Error(`Unsupported export form in ${id}`);
  for (const d of deps) load(d);
  visiting.delete(file);
  modules.set(file, { id, src, exported });
  order.push(file);
}

load(ENTRY);

let js = `"use strict";\nconst __mod = Object.create(null);\n`;
for (const f of order) {
  const m = modules.get(f);
  js += `\n// ---- ${m.id}\n__mod[${JSON.stringify(m.id)}] = (() => {\n${m.src}\nreturn { ${m.exported.join(", ")} };\n})();\n`;
}

// Lessons
const lessonDir = join(ROOT, "lessons");
const course = readdirSync(lessonDir).filter((f) => f.endsWith(".md")).sort()
  .map((f) => parseUnitFile(readFileSync(join(lessonDir, f), "utf8")));
const courseJson = JSON.stringify(course).replace(/</g, "\\u003c");

const css = readFileSync(join(ROOT, "src/app.css"), "utf8");
const tpl = readFileSync(join(ROOT, "src/index.html"), "utf8");
const safeJs = js.replace(/<\/script/gi, "<\\/script");
const html = tpl
  .replace("/*__CSS__*/", () => css)
  .replace("__COURSE__", () => courseJson)
  .replace("__JS__", () => safeJs);

mkdirSync(join(ROOT, "dist"), { recursive: true });
writeFileSync(join(ROOT, "dist/index.html"), html);
const lessons = course.reduce((n, u) => n + u.lessons.length, 0);
console.log(`dist/index.html: ${(html.length / 1024).toFixed(0)} KB, ${order.length} modules, ${course.length} units, ${lessons} lessons`);
