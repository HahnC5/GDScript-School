// "Ask Claude for a hint": a nudge from Claude via the artifact's sample capability.

export const HINT_LIMIT = 3;

let samplePromise = null;
export function getSampler() {
  if (!samplePromise) {
    samplePromise = (async () => {
      if (!window.claude || typeof window.claude.use !== "function") return null;
      try { return await window.claude.use("sample"); } catch { return null; }
    })();
  }
  return samplePromise;
}

function plain(md) {
  return md.slice(0, 6000);
}

export function buildHintPrompt({ lesson, code, failing, output, error, attempt }) {
  const checks = failing.length
    ? failing.map((r) => `- ${r.label}${r.detail ? `: ${r.detail}` : ""}`).join("\n")
    : "(The learner has not run the checks yet, or all visible checks pass.)";
  return `You are a patient programming tutor inside an interactive GDScript 4 course (a browser-based subset of Godot's GDScript).
Give the learner ONE short hint (2 to 5 sentences) that moves them one step closer. Rules:
- Do NOT write the full solution or any complete function body. A single short line of example syntax is fine if it is about a general feature, not the answer itself.
- Point at the most important problem first: an error message, then a failing check, then logic.
- Refer to line numbers in their code when useful.
- This is hint ${attempt} of ${HINT_LIMIT}; later hints may be a bit more specific than earlier ones.
- Plain text, no headings. Use \`backticks\` for code.

LESSON: ${lesson.title}
LESSON TEXT:
${plain(lesson.body)}

LEARNER'S CODE (tabs are indentation):
\`\`\`gdscript
${code.slice(0, 8000)}
\`\`\`

${error ? `ERROR WHEN RUN:\n${error}\n` : ""}${output ? `CONSOLE OUTPUT (truncated):\n${output.slice(0, 1500)}\n` : ""}
FAILING CHECKS:
${checks}`;
}

// Streams the hint into onText(text). Resolves the final text; rejects {code, message}.
export async function askHint(args, onText, signal) {
  const sample = await getSampler();
  if (!sample) throw { code: "not_granted", message: "Hints aren't available here." };
  const res = await sample(buildHintPrompt(args), {
    onText: ({ text }) => onText(text),
    modelTier: "quick",
    signal,
    cache: false,
  });
  return res.text;
}
