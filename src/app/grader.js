// Runs a lesson's checks against the learner's code.
import { runScript, outputText, gdEquals, typeName, GDError, GDFloat } from "../gd/index.js";

const CHECK_SEED = 7;
const CHECK_STEPS = 3_000_000;

function norm(text) {
  return text.replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");
}

function fresh(src, runReady) {
  // runReady=false: build the classes and the main object but skip _ready() (for function tests).
  return runScript(src, { seed: CHECK_SEED, maxSteps: CHECK_STEPS, skipReady: !runReady });
}

function errText(e) {
  return e instanceof GDError ? e.format() : String(e && e.message ? e.message : e);
}

// Each check: { kind, ...fields, hidden, label }
export function gradeLesson(src, checks) {
  const results = [];
  // A parse error fails everything with one clear message.
  const probe = runScript(src, { seed: CHECK_SEED, maxSteps: CHECK_STEPS });
  if (probe.error && probe.error.kind === "Parse Error") {
    return { passed: false, parseError: probe.error, results: checks.map((c) => ({ ...summary(c), pass: false, detail: "The script has a parse error, so this check couldn't run." })) };
  }
  for (const c of checks) {
    let r;
    try {
      r = runCheck(src, c, probe);
    } catch (e) {
      r = { pass: false, detail: errText(e) };
    }
    results.push({ ...summary(c), ...r });
  }
  return { passed: results.every((r) => r.pass), results };
}

function summary(c) {
  return { label: c.label || autoLabel(c), hidden: !!c.hidden, kind: c.kind };
}

function autoLabel(c) {
  switch (c.kind) {
    case "output": return "Prints the expected output";
    case "contains": return `Output includes "${c.text}"`;
    case "expect": return `${c.expr} returns ${c.value}`;
    case "run": return `${c.code.replace(/\s*;\s*/g, "; ")} → ${c.value}`;
    case "prints": return `${c.code.replace(/\s*;\s*/g, "; ")} prints "${c.text.replace(/\n/g, " ⏎ ")}"`;
    case "source": return c.message;
    case "nosource": return c.message;
    case "noerror": return "Runs without errors";
  }
  return "Check";
}

function runCheck(src, c, probe) {
  switch (c.kind) {
    case "source": {
      const ok = new RegExp(c.pattern, c.flags || "m").test(stripComments(src));
      return { pass: ok, detail: ok ? "" : c.message };
    }
    case "nosource": {
      const ok = !new RegExp(c.pattern, c.flags || "m").test(stripComments(src));
      return { pass: ok, detail: ok ? "" : c.message };
    }
    case "noerror": {
      if (probe.error) return { pass: false, detail: errText(probe.error) };
      return { pass: true };
    }
    case "output":
    case "contains": {
      const r = probe;
      const got = outputText(r.output);
      if (r.error) return { pass: false, detail: errText(r.error), got };
      if (c.kind === "output") {
        const ok = norm(got) === norm(c.text);
        return { pass: ok, detail: ok ? "" : "The printed output doesn't match.", got: norm(got), want: norm(c.text) };
      }
      const ok = norm(got).includes(c.text);
      return { pass: ok, detail: ok ? "" : `Expected the output to include "${c.text}".`, got: norm(got) };
    }
    case "prints": {
      const r = fresh(src, !!c.ready);
      if (r.error) return { pass: false, detail: errText(r.error) };
      const startAt = r.output.length;
      try {
        r.rt.runSnippet(c.code.split(/\s*;\s*/).join("\n"), r.main);
      } catch (e) {
        return { pass: false, detail: errText(e) };
      }
      const got = norm(outputText(r.output.slice(startAt)));
      const ok = got === norm(c.text);
      return { pass: ok, detail: ok ? "" : "The printed output doesn't match.", got, want: norm(c.text) };
    }
    case "expect":
    case "run": {
      const r = fresh(src, !!c.ready);
      if (r.error) return { pass: false, detail: errText(r.error) };
      const rt = r.rt;
      rt.maxSteps = CHECK_STEPS;
      const before = rt.steps;
      let got;
      try {
        got = c.kind === "expect" ? rt.evalSource(c.expr, r.main) : rt.runSnippet(c.code.split(/\s*;\s*/).join("\n"), r.main);
      } catch (e) {
        return { pass: false, detail: errText(e) };
      }
      const used = rt.steps - before;
      const want = rt.evalSource(c.value, r.main);
      const sameKind = (typeName(got) === typeName(want)) || (isNumber(got) && isNumber(want));
      const ok = sameKind && gdEquals(got, want);
      if (!ok) {
        return { pass: false, detail: `Expected ${rt.repr(want)} but got ${rt.repr(got)}${got === null ? " (did you forget to return?)" : ""}.` };
      }
      if (c.within && used > c.within) {
        return { pass: false, detail: `Correct answer, but it took ${used.toLocaleString("en-US")} steps. The limit is ${c.within.toLocaleString("en-US")}, so you need a faster algorithm.` };
      }
      return { pass: true, detail: c.within ? `${used.toLocaleString("en-US")} steps` : "" };
    }
  }
  return { pass: false, detail: "Unknown check type " + c.kind };
}

function isNumber(v) { return typeof v === "number" || v instanceof GDFloat; }

function stripComments(src) {
  return src.split("\n").map((l) => {
    let inStr = null;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (inStr) { if (ch === "\\") i++; else if (ch === inStr) inStr = null; }
      else if (ch === '"' || ch === "'") inStr = ch;
      else if (ch === "#") return l.slice(0, i);
    }
    return l;
  }).join("\n");
}
