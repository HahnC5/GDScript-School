import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseUnitFile } from "../src/app/lessonfmt.js";
import { gradeLesson } from "../src/app/grader.js";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "lessons");
const files = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();

const ids = new Set();
for (const f of files) {
  const unit = parseUnitFile(readFileSync(join(dir, f), "utf8"));
  for (const lesson of unit.lessons) {
    test(`${unit.id} / ${lesson.id}: solution passes, starter doesn't`, () => {
      assert.ok(!ids.has(lesson.id), "duplicate lesson id " + lesson.id);
      ids.add(lesson.id);
      const good = gradeLesson(lesson.solution, lesson.checks);
      const failures = good.results.filter((r) => !r.pass).map((r) => `${r.label}: ${r.detail}${r.got !== undefined ? "\n   got: " + JSON.stringify(r.got) : ""}${r.want !== undefined ? "\n  want: " + JSON.stringify(r.want) : ""}`);
      assert.deepEqual(failures, [], "solution failed");
      if (!lesson.flags.includes("free")) {
        const bad = gradeLesson(lesson.starter, lesson.checks);
        assert.equal(bad.passed, false, "starter code already passes every check");
      }
    });
  }
}
