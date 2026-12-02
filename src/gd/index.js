// Public entry point for running GDScript source.
import { Runtime } from "./interpreter.js";
import { GDError } from "./errors.js";
import { parse } from "./parser.js";
import { gdEquals, typeName, GDFloat } from "./values.js";
import { KEY_CODES } from "./builtins.js";

export { Runtime, GDError, parse, gdEquals, typeName, KEY_CODES, GDFloat };

// Runs a script: builds classes, creates the main node, calls _init and _ready.
// Returns { rt, main, output: [{text, kind}], error }
export function runScript(src, opts = {}) {
  const output = [];
  const rt = new Runtime({
    ...opts,
    print: (text, kind = "out") => {
      output.push({ text, kind });
      if (opts.onPrint) opts.onPrint(text, kind);
    },
  });
  if (opts.seed !== undefined) rt.fixedSeed = true;
  let main = null, error = null;
  try {
    rt.guard(() => {
      rt.load(src);
      if (opts.skipReady) {
        main = rt.instantiate(rt.mainClass, [], 0);
        const n = main.fields.get("__node");
        if (n) n.inTree = true;
      } else {
        main = rt.instantiateMain();
      }
    });
  } catch (e) {
    error = e instanceof GDError ? e : rt.wrapError(e);
  }
  return { rt, main, output, error };
}

export function outputText(output) {
  return output.filter((o) => o.kind === "out").map((o) => o.text).join("\n");
}
