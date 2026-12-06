// `intent upgrade`: a language 1 spec as language 2, accepted only when it reads back as the same app.
import type { App } from "../ast.ts";
import { parseSyntax } from "../parse.ts";
import { isDsl } from "./lower.ts";
import { CannotUpgrade, raise } from "./raise.ts";

/**
 * What a spec says, without where it says it: the app as it is read, minus line numbers, the version
 * line (a language 2 spec reads as the newest core form) and how a word was spelled.
 */
export function meaning(app: App): string {
  const sorted = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).filter(([k, x]) => !["line", "stepLines", "ruleLines", "language", "edition", "spelledUse", "since"].includes(k) && x !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, sorted(x)]))
        : v;
  return JSON.stringify(sorted(app), null, 1);
}

export function upgradeText(src: string): { out: string } | { error: string; line?: number } {
  if (isDsl(src)) return { error: "it is a language 2 spec already" };
  if (/^\s*(profile|theme)\s+[a-z]/.test(src.split("\n").find((l) => l.trim() && !l.trim().startsWith("#")) ?? "")) return { error: "a profile or a theme is not a spec: it keeps its own form" };
  const before = parseSyntax(src);
  const wrong = before.diagnostics.find((d) => d.level === "error");
  if (wrong) return { error: `it has errors, and only a spec that checks is rewritten (${wrong.code}: ${wrong.message})`, line: wrong.line };
  let out: string;
  try {
    out = raise(src);
  } catch (e) {
    if (e instanceof CannotUpgrade) return { error: e.message, line: e.line };
    throw e;
  }
  const after = parseSyntax(out);
  const broken = after.diagnostics.find((d) => d.level === "error");
  if (broken) return { error: `the rewrite does not read back (its line ${broken.line}: ${broken.message}): report this, the spec is left as it is` };
  const a = meaning(before.app).split("\n");
  const b = meaning(after.app).split("\n");
  const at = a.findIndex((l, i) => l !== b[i]);
  if (at >= 0 || a.length !== b.length) return { error: `the rewrite would not mean the same (${(a[at] ?? "").trim()} became ${(b[at] ?? "").trim()}): report this, the spec is left as it is` };
  return { out };
}
