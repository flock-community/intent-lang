// Platform intent.tools (lib/intent/tools.intent.dsl): the Intent checker and the digests `intent publish`
// computes, for services about specs. Reviewed code from the installation, bundled into builds.
// The compiler is the installation's code, not the app's: it loads and runs with the host's randomness,
// which a test otherwise refuses. These three lines stay in this order, around the compiler's modules.
import { asHost } from "../hostrandom.ts";
import { parse, parseSyntax } from "../../../compiler/parse.ts";
import { stepText } from "../../../compiler/print.ts";
import { apiOf } from "../../../compiler/registry.ts";
import { sha } from "../../../compiler/load.ts";
import "../hostrandom-end.ts";

export type Checked = { ok: boolean; problems: string[]; kind: string; name: string; api: string[]; examples: string[]; sha: string };

/** Check a spec (without imports) and compute what publishing it would record. */
export function check(source: string): Checked {
  return asHost(() => checked(source));
}

function checked(source: string): Checked {
  const { app, diagnostics } = parse(source);
  // What the spec says it is, as the compiler's own parser reads its first statement (`app(Tiny) { … }`); "" when it does not say.
  const said = parseSyntax(source).app;
  const kind = said.name ? (said.kind ?? "") : "";
  const name = said.name ?? "";
  const problems = diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}: ${d.message}`);
  const ok = !!app && problems.length === 0;
  return {
    ok,
    problems,
    kind,
    name,
    api: ok ? apiOf(app!) : [],
    examples: ok ? app!.examples.map((ex) => sha(ex.name + "\n" + ex.steps.map(stepText).join("\n"))) : [],
    sha: sha(source),
  };
}
