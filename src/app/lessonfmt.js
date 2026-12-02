// Parses the plain-text lesson files in /lessons into lesson objects.
//
//   # Unit title
//   @id u1
//   @blurb one line
//   (unit intro markdown...)
//
//   === lesson-id | Title | difficulty(1-5) | flags (canvas, viz, challenge)
//   --- body / starter / solution / checks / hints
//
// Code is written with 4-space indents and converted to tabs.

export function spacesToTabs(code) {
  return code.split("\n").map((l) => {
    const m = l.match(/^( {4})+/);
    return m ? "\t".repeat(m[0].length / 4) + l.slice(m[0].length) : l;
  }).join("\n");
}

function trimBlock(s) {
  return s.replace(/^\s*\n/, "").replace(/\s+$/, "");
}

function convertFences(md) {
  return md.replace(/```(\w*)\n([\s\S]*?)```/g, (m, lang, code) => "```" + lang + "\n" + spacesToTabs(code) + "```");
}

export function parseChecks(text, lessonId) {
  const lines = text.split("\n");
  const checks = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (!line.trim() || line.trim().startsWith("//")) continue;
    let hidden = false;
    if (line.startsWith("hidden ")) { hidden = true; line = line.slice(7); }
    let label = null;
    const lm = line.match(/^\[([^\]]+)\]\s*/);
    if (lm) { label = lm[1]; line = line.slice(lm[0].length); }
    const m = line.match(/^(\w+):?\s?(.*)$/);
    if (!m) throw new Error(`${lessonId}: bad check line "${line}"`);
    const kind = m[1];
    let rest = m[2];
    const c = { kind, hidden };
    if (label) c.label = label;
    switch (kind) {
      case "output": {
        if (rest.trim() === "") {
          const block = [];
          while (i + 1 < lines.length && (lines[i + 1].startsWith("    ") || lines[i + 1] === "")) {
            i++;
            block.push(lines[i].slice(4));
          }
          while (block.length && block[block.length - 1] === "") block.pop();
          c.text = block.join("\n");
        } else c.text = rest;
        break;
      }
      case "contains": c.text = rest; break;
      case "expect":
      case "run":
      case "expect_ready":
      case "run_ready": {
        if (kind.endsWith("_ready")) { c.kind = kind.replace("_ready", ""); c.ready = true; }
        const w = rest.match(/\s+within\s+(\d+)\s*$/);
        if (w) { c.within = Number(w[1]); rest = rest.slice(0, w.index); }
        const at = rest.lastIndexOf(" => ");
        if (at < 0) throw new Error(`${lessonId}: check needs " => value": ${line}`);
        const left = rest.slice(0, at).trim();
        c.value = rest.slice(at + 4).trim();
        if (c.kind === "expect") c.expr = left; else c.code = left;
        break;
      }
      case "prints":
      case "prints_ready": {
        if (kind === "prints_ready") { c.kind = "prints"; c.ready = true; }
        const at = rest.lastIndexOf(" => ");
        if (at < 0) throw new Error(`${lessonId}: prints check needs " => expected output"`);
        c.code = rest.slice(0, at).trim();
        c.text = rest.slice(at + 4).trim().replace(/\\n/g, "\n");
        break;
      }
      case "source":
      case "nosource": {
        const at = rest.lastIndexOf(" => ");
        if (at < 0) throw new Error(`${lessonId}: source check needs " => message"`);
        c.pattern = rest.slice(0, at).trim();
        c.message = rest.slice(at + 4).trim();
        break;
      }
      case "noerror": break;
      default: throw new Error(`${lessonId}: unknown check kind "${kind}"`);
    }
    checks.push(c);
  }
  return checks;
}

export function parseUnitFile(text) {
  text = text.replace(/\r\n?/g, "\n");
  const parts = text.split(/^=== /m);
  const head = parts.shift();
  const unit = { id: "", title: "", blurb: "", intro: "", lessons: [] };
  const introLines = [];
  for (const line of head.split("\n")) {
    if (line.startsWith("# ")) unit.title = line.slice(2).trim();
    else if (line.startsWith("@id ")) unit.id = line.slice(4).trim();
    else if (line.startsWith("@blurb ")) unit.blurb = line.slice(7).trim();
    else introLines.push(line);
  }
  unit.intro = convertFences(trimBlock(introLines.join("\n")));
  for (const p of parts) {
    const nl = p.indexOf("\n");
    const header = p.slice(0, nl).split("|").map((x) => x.trim());
    const [id, title, diff, flags] = header;
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Bad lesson id "${id}"`);
    const lesson = {
      id, title, difficulty: Number(diff) || 1, flags: (flags || "").split(/[ ,]+/).filter(Boolean),
      body: "", starter: "", solution: "", checks: [], hints: [],
    };
    const sections = p.slice(nl + 1).split(/^--- (body|starter|solution|checks|hints)\s*$/m);
    for (let i = 1; i < sections.length; i += 2) {
      const name = sections[i], content = sections[i + 1] || "";
      switch (name) {
        case "body": lesson.body = convertFences(trimBlock(content)); break;
        case "starter": lesson.starter = spacesToTabs(trimBlock(content)) + "\n"; break;
        case "solution": lesson.solution = spacesToTabs(trimBlock(content)) + "\n"; break;
        case "checks": lesson.checks = parseChecks(trimBlock(content), id); break;
        case "hints": lesson.hints = trimBlock(content).split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2)); break;
      }
    }
    if (!lesson.body) throw new Error(`${id}: missing body`);
    if (!lesson.checks.length && !lesson.flags.includes("free")) throw new Error(`${id}: missing checks`);
    unit.lessons.push(lesson);
  }
  return unit;
}
