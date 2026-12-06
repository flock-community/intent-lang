// Profiles are specs: the element kinds of a kind of software, what each shows, the verbs people
// perform on it, its presentations and their meanings. The checker reads the profile instead of
// hard-coding the vocabulary (docs/design/profiles.md).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./gen.ts";
import { parseDsl, type DslCall, type DslValue } from "./dsl/syntax.ts";
import type { Diagnostic } from "./ast.ts";

export interface ProfileElement {
  kind: string;
  meaning: string;
  shows: { name: string; type: string }[];
  edits?: string; // the state type it binds (built-in assignment)
  verbs: { name: string; meaning: string }[];
  modifiers: string[];
  presentations: { name: string; meaning: string }[];
  line: number;
}

export interface Profile {
  name: string;
  purpose: string;
  elements: ProfileElement[];
  clockVerbs: { name: string; meaning: string }[];
  line: number;
}

/** A profile, written in dsl-lang: `profile(ui) { purpose("…") element(button, "a button") { … } }`. */
export function parseProfile(text: string, file = "profile"): Profile {
  const p: Profile = { name: "", purpose: "", elements: [], clockVerbs: [], line: 1 };
  const parsed = parseDsl(text);
  const fail = (at: { range: { start: { line: number } } }, what: string): never => {
    throw new Error(`${file}:${at.range.start.line}: ${what}`);
  };
  if (parsed.problems.length) fail(parsed.problems[0], parsed.problems[0].message);
  const name = (v: DslValue | undefined): string => (v?.kind === "name" ? v.name : v?.kind === "qualified" && v.path ? v.path : v?.kind === "call" && !v.arguments.length && !v.block ? v.name : "");
  const text_ = (v: DslValue | undefined): string | undefined => (v?.kind === "string" ? v.value : undefined);
  // `List(Row)` is the type `List Row`
  const type = (v: DslValue | undefined): string => (v?.kind === "call" && v.arguments.length ? `${v.name} ${v.arguments.map((a) => type(a.value)).join(" ")}` : name(v));
  const named = (s: DslCall, what: string): { name: string; meaning: string } => {
    const n = name(s.arguments[0]?.value);
    const m = text_(s.arguments[1]?.value);
    if (!n || m === undefined || s.arguments.length !== 2) fail(s, `not a profile line: a ${what} is \`${what}(name, "what it means")\``);
    return { name: n, meaning: m! };
  };
  for (const top of parsed.statements) {
    if (top.kind !== "call" || top.name !== "profile") fail(top, `not a profile line: ${top.source.split("\n")[0]}`);
    const root = top as DslCall;
    p.name = name(root.arguments[0]?.value);
    p.line = root.range.start.line;
    for (const s of root.block?.statements ?? []) {
      if (s.kind !== "call") fail(s, `not a profile line: ${s.source.split("\n")[0]}`);
      const c = s as DslCall;
      if (c.name === "purpose") p.purpose = text_(c.arguments[0]?.value) ?? fail(c, 'not a profile line: `purpose("…")`');
      else if (c.name === "element") {
        const { name: kind, meaning } = named(c, "element");
        const el: ProfileElement = { kind, meaning, shows: [], verbs: [], modifiers: [], presentations: [], line: c.range.start.line };
        p.elements.push(el);
        for (const x of c.block?.statements ?? []) {
          if (x.kind !== "call") fail(x, `not a profile line: ${x.source.split("\n")[0]}`);
          const e = x as DslCall;
          if (e.name === "shows" && e.arguments.length === 2 && name(e.arguments[0].value)) el.shows.push({ name: name(e.arguments[0].value), type: type(e.arguments[1].value) });
          else if (e.name === "edits" && e.arguments.length === 1 && name(e.arguments[0].value)) el.edits = name(e.arguments[0].value);
          else if (e.name === "verb") el.verbs.push(named(e, "verb"));
          else if (e.name === "presentation") el.presentations.push(named(e, "presentation"));
          else if (e.name === "modifier" && text_(e.arguments[0]?.value) !== undefined) el.modifiers.push(text_(e.arguments[0].value)!);
          else fail(e, `not a profile line: ${e.source.split("\n")[0]}`);
        }
      } else if (c.name === "clock") {
        for (const x of c.block?.statements ?? []) x.kind === "call" && x.name === "verb" ? p.clockVerbs.push(named(x, "verb")) : fail(x, `not a profile line: ${x.source.split("\n")[0]}`);
      } else fail(c, `not a profile line: ${c.source.split("\n")[0]}`);
    }
  }
  return p;
}

let cached: Profile | undefined;
// Bundled into a service (platform intent.tools) there is no installation to read the profile from:
// the build puts its text in here (esbuild --define). Run from the installation, it is not defined.
declare const INTENT_UI_PROFILE: string | undefined;
const bundled = typeof INTENT_UI_PROFILE === "string" ? INTENT_UI_PROFILE : undefined;

/** The UI profile, from the Intent installation (or the text bundled in). */
export function uiProfile(): Profile {
  return (cached ??= parseProfile(bundled ?? readFileSync(join(ROOT, "lib/profile/ui.profile.dsl"), "utf8"), "lib/profile/ui.profile.dsl"));
}

/** verb → element kind, for `on <verb> <element>` and example steps. */
export function verbKinds(p: Profile): Record<string, string> {
  return Object.fromEntries(p.elements.flatMap((e) => e.verbs.map((v) => [v.name, e.kind])));
}

/** A profile file is a spec too: `intent check` reports what is wrong with it. */
export function checkProfile(text: string, file: string): Diagnostic[] {
  let p: Profile;
  try {
    p = parseProfile(text, file);
  } catch (e) {
    const m = /^([^:]+):(\d+): (.*)$/.exec((e as Error).message);
    return [{ level: "error", code: "PROFILE", line: m ? Number(m[2]) : 1, col: 1, message: m ? m[3] : (e as Error).message }];
  }
  const diags: Diagnostic[] = [];
  if (!p.name) diags.push({ level: "error", code: "PROFILE", line: p.line, col: 1, message: "a profile is `profile(name) { … }`" });
  const kinds = new Set<string>();
  for (const el of p.elements) {
    if (kinds.has(el.kind)) diags.push({ level: "error", code: "DUPLICATE", line: el.line, col: 1, message: `element kind \`${el.kind}\` is declared twice` });
    kinds.add(el.kind);
    const pres = new Set<string>();
    for (const pr of el.presentations) {
      if (pres.has(pr.name)) diags.push({ level: "error", code: "DUPLICATE", line: el.line, col: 1, message: `presentation \`${pr.name}\` is declared twice on \`${el.kind}\`` });
      pres.add(pr.name);
    }
  }
  if (!p.elements.length) diags.push({ level: "error", code: "PROFILE", line: p.line, col: 1, message: "a profile declares at least one `element`" });
  return diags;
}
