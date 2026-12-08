// A component proves itself through its contract: the `always` checks and the examples in its `contract`
// block name only its ports and the elements it lists, and every implementation of the contract has to
// pass them. They run in a host app the compiler builds from the contract alone, as stories run in
// Storybook; nobody writes the host. The host is the bundle's declarations, line for line (so every
// diagnostic points into the bundle), and then what the examples need around one `use` of the component:
//
// - a state value per param that some example gives (`given(size, 2)`), bound in the `use`, and a button
//   per distinct set of givens whose handler sets those values (the first set is how the host starts);
// - a button per distinct `call(op, p = value)`, whose handler is the step `call @it.op with p = value`;
// - an element per provided value: a text, or a list whose rows show the items;
// - per event a state value that holds what it last carried, set by the host's `on(event, it.name)`, and
//   an element that shows it, so `see(event, absent)` is "not shown";
// - the contract's `always` checks, on those elements.
//
// The host is an ordinary app: it is checked, built and verified like any other. Everything in it leads
// back to the line of the bundle it came from (`origin`).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LINE_BASE, type App, type Check, type Component, type Diagnostic, type Element, type Example, type Literal, type Param, type RowRef, type Step } from "./ast.ts";
import { localNames } from "./expand.ts";
import { stepText } from "./print.ts";
import { isDsl, lower } from "./dsl/lower.ts";
import { fromBraces } from "./braces.ts";
import { parseArgValue } from "./parse.ts";
import { lineType } from "./words.ts";
import { fixed } from "../runtime/ts/fmt.ts";

export interface Host {
  component: string;
  name: string; // the host app's name: `PagerExamples`
  text: string;
  /**
   * A host line → the bundle line it came from (the bundle's own lines are the same lines). A line of a contract
   * that stands in a file of its own (`implements`) is that file's line, as the bundle holds it: encoded with the
   * index of the file among the bundle's sources (`files`).
   */
  origin: (line: number) => number;
  /** The bundle's sources, by index: what an encoded origin line points into. */
  files: string[];
}

/** What a contract's examples say that the host cannot hold, on the line that says it. */
export interface HostProblem {
  line: number;
  code: string;
  message: string;
}

/** A generated line of the host, and the line of the bundle it stands for. */
type Gen = { text: string; from: number };

const PLAIN = ["Text", "Int", "Decimal", "Bool", "Date", "DateTime"];
const WORDS = ["table", "list", "text", "field", "button", "checkbox", "select", "section", "progress", "heading", "screen", "state", "use", "slot", "record", "choice", "union", "example", "always", "derive", "nothing"];
const q = (s: string) => JSON.stringify(s);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : (xs[0] ?? ""));

/** A literal in the compiler's own lines. */
function litText(l: Literal): string {
  switch (l.k) {
    case "text": return q(l.v);
    case "number": return l.raw;
    case "bool": return String(l.v);
    case "emptyList": return "[]";
    case "nothing": return "nothing";
    case "value": case "date": case "instant": return l.v;
    case "dateTime": return l.v.replace("T", " ");
    case "list": return `[${l.items.map(litText).join(", ")}]`;
    case "record": return `{ ${l.fields.map((f) => `${f.name} = ${litText(f.value)}`).join(", ")} }`;
    case "table": return "table";
  }
}
/** A literal as a spec writes it, for a message. */
const litSpec = (l: Literal): string => (l.k === "emptyList" ? "listOf()" : l.k === "list" ? `listOf(${l.items.map(litSpec).join(", ")})` : l.k === "record" ? `recordOf(${l.fields.map((f) => `${f.name} = ${litSpec(f.value)}`).join(", ")})` : litText(l));
/** A literal as a sentence says it: a text, a number, yes or no, nothing, a choice value. Anything else has no word. */
const said = (l: Literal): string | undefined => (l.k === "text" ? q(l.v) : l.k === "number" ? l.raw : l.k === "bool" ? String(l.v) : l.k === "nothing" ? "nothing" : l.k === "value" ? `@${l.v}` : undefined);

/** The name the host gives its one instance: the component's, unless that is a word of the language. */
const instanceOf = (comp: Component) => ((n) => (WORDS.includes(n) ? `${n}1` : n))(comp.name[0].toLowerCase() + comp.name.slice(1));

/** The host apps of the components a bundle (or an app) declares whose contracts have examples. */
export function componentHosts(bundleText: string, bundle: App): Host[] {
  // A bundle is read in the compiler's own lines: the same lines, so every diagnostic still points into the bundle.
  if (isDsl(bundleText)) bundleText = lower(bundleText).text;
  // A contract whose examples say something wrong has said so on its own lines: it gets no host.
  return bundle.components.filter((c) => c.body && !c.from && c.contract?.examples.length && !plan(c, bundle).problems.length).map((c) => host(bundleText, c, bundle));
}

/** What the examples in a component's contract say wrong: checked with the component, on its own lines. */
export function contractProblems(comp: Component, declared: Pick<App, "records" | "choices">, alone = false): HostProblem[] {
  return comp.contract && comp.body ? plan(comp, declared, alone).problems : [];
}

/** The host's own lines for one component (after the bundle's), and what its contract's examples say wrong. */
/** `alone`: a contract of its own, without a component: what only an implementation says (its `examplesWith`: the values of params no example gives, the names of the examples' surroundings) is not asked for. */
function plan(comp: Component, declared: Pick<App, "records" | "choices">, alone = false): { problems: HostProblem[]; tail: Gen[] } {
  const contract = comp.contract!;
  const body = comp.body!;
  const inst = instanceOf(comp);
  const problems: HostProblem[] = [];
  const say = (line: number, code: string, message: string) => void (problems.some((p) => p.line === line && p.code === code && p.message === message) || problems.push({ line, code, message }));

  // ---- the contract's names
  const params = new Map((comp.params ?? []).map((p) => [p.name, p]));
  const provides = new Map(contract.provides.map((p) => [p.name, p]));
  const events = new Map(contract.events.map((e) => [e.name, e]));
  const ops = new Map(contract.operations.map((o) => [o.name, o]));
  const listed = new Set(contract.elements.filter((e) => e.kind !== "slot").map((e) => e.name));
  const locals = localNames(body);
  const ownOps = new Set((body.operations ?? []).map((o) => o.name));
  const tps = comp.typeParams ?? [];
  // The elements in the rows of the body's lists: a row's elements are the list's, named as they are.
  const rowNames = new Set<string>();
  const rows = (els: Element[], inRow: boolean) => els.forEach((e) => (inRow && e.kind !== "heading" && rowNames.add(e.name), rows(e.children, inRow || (e.kind === "list" && !e.slot))));
  rows(body.screen, false);
  const offers = () => {
    const parts = [
      ...(provides.size ? [`the provided value${provides.size > 1 ? "s" : ""} ${and([...provides.keys()].map((n) => `\`${n}\``))}`] : []),
      ...(ops.size ? [`the operation${ops.size > 1 ? "s" : ""} ${and([...ops.keys()].map((n) => `\`${n}\``))}`] : []),
      ...(events.size ? [`the event${events.size > 1 ? "s" : ""} ${and([...events.keys()].map((n) => `\`${n}\``))}`] : []),
      ...(listed.size ? [`the element${listed.size > 1 ? "s" : ""} ${and([...listed].map((n) => `\`${n}\``))}`] : []),
    ];
    return parts.length ? `its contract has ${and(parts)}` : "its contract has no port and lists no element";
  };

  // ---- `examplesWith`: top-level items, each a first line and its indented lines
  const items: string[][] = [];
  for (const l of comp.examplesWith?.lines ?? []) ((/^\S/.test(l) && l !== "}") || !items.length ? items.push([l]) : items[items.length - 1].push(l));
  const ewDecls = items.filter((it) => /^(record|choice|union)\s/.test(it[0]));
  const ewState = items.filter((it) => /^[a-z]\w*\s*:/.test(it[0]) || /^stored\s+[a-z]\w*\s*:/.test(it[0]));
  const ewUses = items.filter((it) => !ewState.includes(it) && !ewDecls.includes(it));
  // `set(param, value)`: the value for the examples that give none; a name is a state value of the host.
  const ewSets = new Map<string, { value: string; rows: boolean }>();
  for (const it of ewUses) {
    const m = it[0].match(/^([a-z]\w*)\s*=\s*(.+?)\s*(\{)?$/);
    if (m) ewSets.set(m[1], { value: m[2], rows: it.length > 1 });
  }
  const ewStateTypes = new Map<string, string>();
  for (const it of ewState) {
    const m = it[0].match(/^(?:stored\s+)?([a-z]\w*)\s*:\s*([^={]+?)\s*(?:=.*)?$/);
    if (m) ewStateTypes.set(m[1], m[2].trim());
  }
  // What the examples' surroundings declare themselves: the host's state, and the elements that fill slots.
  const ewNames = new Set<string>(ewStateTypes.keys());
  for (const it of ewUses) if (!/=/.test(it[0])) for (const l of it.slice(1)) ((m) => m && ewNames.add(m[1]))(l.match(/^\s*(?:text|field|button|checkbox|select|list|section|progress)\s+([a-z]\w*)/));

  // ---- the types the host can read: the bundle's, and those `examplesWith` declares
  const records = new Map<string, { name: string; type: string }[]>(declared.records.filter((r) => !r.union).map((r) => [r.name, r.fields.map((f) => ({ name: f.name, type: lineType(f.type) }))]));
  const choices = new Map<string, string[]>(declared.choices.map((c) => [c.name, c.values]));
  for (const it of ewDecls) {
    let m: RegExpMatchArray | null;
    if ((m = it[0].match(/^record\s+([A-Z]\w*)/))) records.set(m[1], it.slice(1).flatMap((l) => ((f) => (f ? [{ name: f[1], type: f[2].trim() }] : []))(l.match(/^\s*(?:key\s+)?([a-z]\w*)\s*:\s*([^=]+?)\s*(?:=.*)?$/))));
    else if ((m = it[0].match(/^choice\s+([A-Z]\w*)\s*:\s*(.+)$/))) choices.set(m[1], m[2].split("|").map((v) => v.trim().split(/\s+/)[0]));
  }
  /** A value a text can show: a plain type, or a named one that is no record (a choice, a refined type). */
  const shown = (t: string): boolean => ((x) => PLAIN.includes(x) || x === "Instant" || (/^[A-Z]\w*$/.test(x) && !records.has(x) && !tps.includes(x)))(t.replace(/\s+or\s+nothing$/, "").trim());

  // ---- names of the host's own: none twice, none the instance's
  const taken = new Set<string>([inst, ...ewNames]);
  const fresh = (base: string) => {
    let n = base;
    while (taken.has(n) || WORDS.includes(n)) n += "x";
    taken.add(n);
    return n;
  };

  // ---- givens: each example's leading `given` steps
  const givens = new Map<Example, Map<string, { value: Literal; line: number }>>();
  for (const ex of contract.examples) {
    const g = new Map<string, { value: Literal; line: number }>();
    let leading = true;
    for (const s of ex.steps) {
      if (s.do !== "given") leading = false;
      else if (!leading) say(s.line, "GIVEN_FIRST", `\`given(${s.name}, …)\` stands before the first other step of its example: a param has one value in an example, so far`);
      else if (!params.has(s.name)) say(s.line, "UNKNOWN_NAME", `\`given(${s.name}, …)\`: ${comp.name} has no param \`${s.name}\`${params.size ? ` (${[...params.keys()].join(", ")})` : " (its contract has none)"}`);
      else if (g.has(s.name)) say(s.line, "DUPLICATE", `\`${s.name}\` is given twice in example ${q(ex.name)}`);
      else g.set(s.name, { value: s.value, line: s.line });
    }
    givens.set(ex, g);
  }
  const givenLines = (p: Param) => contract.examples.flatMap((ex) => ((g) => (g ? [g] : []))(givens.get(ex)!.get(p.name)));
  const defaultOf = (p: Param): Literal | undefined => ((t) => (t === undefined ? undefined : parseArgValue(t)))(ewSets.get(p.name)?.value ?? p.default);

  // ---- type parameters: told by `examplesWith` (a param set to a state value of the host), or by the givens
  const typeArgs = new Map<string, string>();
  const subst = (t: string) => t.split(/\b/).map((w) => typeArgs.get(w) ?? w).join("");
  for (const p of params.values()) {
    const state = ewStateTypes.get(ewSets.get(p.name)?.value ?? "");
    if (!p.type || !state) continue;
    const holes: string[] = [];
    const m = state.match(new RegExp(`^${p.type.trim().replace(/[.*+?^$()|[\]\\]/g, "\\$&").split(/\b/).map((w) => (tps.includes(w) ? (holes.push(w), "([A-Z][A-Za-z0-9]*)") : w)).join("")}$`));
    holes.forEach((h, i) => m && !typeArgs.has(h) && typeArgs.set(h, m[i + 1]));
  }
  // A list of plain values is given to a type parameter as rows of a record the host declares (`value` holds each).
  const wrappers = new Map<string, { name: string; type?: string; line: number }>();
  const itemType = (l: Literal): string | undefined =>
    l.k === "text" ? "Text" : l.k === "number" ? (l.raw.includes(".") ? "Decimal" : "Int") : l.k === "bool" ? "Bool" : l.k === "date" ? "Date" : l.k === "dateTime" ? "DateTime" : l.k === "value" ? [...choices].find(([, vs]) => vs.includes(l.v))?.[0] : undefined;
  const held = new Map<string, string>(); // a given param → the type of the host's state value for it
  for (const p of params.values()) {
    const all = givenLines(p);
    if (!all.length) continue;
    const t = (p.type ?? "").trim();
    const set = ewSets.get(p.name);
    if (set && (set.rows || (/^[a-z][\w.]*$/.test(set.value) && !["true", "false", "nothing"].includes(set.value)))) {
      say(all[0].line, "NOT_YET", `\`given(${p.name}, …)\`: \`examplesWith\` sets \`${p.name}\` to a state value of the host (\`${set.rows ? "its rows" : set.value}\`), and an example cannot give another one yet; give \`${p.name}\` in every example, or in none`);
      continue;
    }
    const tp = tps.find((x) => new RegExp(`\\b${x}\\b`).test(t));
    if (!tp) {
      // A param of a type of its own: a value the state can start with (a list of plain values has no starting rows).
      const wrong = all.filter((g) => g.value.k === "list" || g.value.k === "record" || g.value.k === "table");
      for (const g of wrong) say(g.line, "NOT_YET", `\`given(${p.name}, ${litSpec(g.value)})\`: a list or a record can be given to a param of a type parameter only, so far (\`${p.name}\` is ${t || "untyped"}); an empty list (\`listOf()\`) can be given to any list`);
      if (!wrong.length) held.set(p.name, t);
      continue;
    }
    if (t !== `List ${tp}`) {
      say(all[0].line, "NOT_YET", `\`given(${p.name}, …)\`: a param of a type parameter can be given when it is a list of it (\`List(${tp})\`), so far; \`${p.name}\` is ${t}`);
      continue;
    }
    if (typeArgs.has(tp) && !wrappers.has(tp)) {
      say(all[0].line, "NOT_YET", `\`given(${p.name}, …)\`: \`examplesWith\` already says that \`${tp}\` is ${typeArgs.get(tp)}; all examples of one component agree on a type parameter, so far`);
      continue;
    }
    const w = wrappers.get(tp) ?? { name: `${comp.name}${tp}`, line: all[0].line };
    while (!wrappers.has(tp) && (records.has(w.name) || choices.has(w.name))) w.name += "X";
    wrappers.set(tp, w);
    typeArgs.set(tp, w.name);
    let ok = true;
    for (const g of all) {
      if (g.value.k === "emptyList") continue;
      if (g.value.k !== "list") {
        say(g.line, "TYPE", `\`given(${p.name}, ${litSpec(g.value)})\`: \`${p.name}\` is a list (List(${tp})): give its items, \`given(${p.name}, listOf(…))\``);
        ok = false;
        continue;
      }
      for (const item of g.value.items) {
        const it = itemType(item);
        if (!it) (say(g.line, "NOT_YET", `\`given(${p.name}, …)\`: \`${litSpec(item)}\` is not a plain value (a text, a number, true or false, a day, a choice value); for rows of a record, declare the record and the rows in \`examplesWith\` and \`set(${p.name}, …)\` there`), (ok = false));
        else if (!w.type) w.type = it;
        else if (w.type !== it) (say(g.line, "NOT_YET", `\`given(${p.name}, …)\`: \`${litSpec(item)}\` is ${it}, but another given makes \`${tp}\` ${w.type}; all examples of one component agree on a type parameter, so far`), (ok = false));
        if (!ok) break;
      }
    }
    if (ok) held.set(p.name, `List ${w.name}`);
  }
  for (const w of wrappers.values()) {
    w.type ??= "Text"; // only empty lists were given: what the items are makes no difference
    records.set(w.name, [{ name: "value", type: w.type }]);
  }
  const given = [...params.values()].filter((p) => held.has(p.name));

  // ---- cases: the distinct sets of values the given params take; the host starts as the first
  const cases: { values: Map<string, Literal>; line: number }[] = [];
  const caseOf = new Map<Example, number>();
  for (const ex of contract.examples) {
    const values = new Map<string, Literal>();
    // A param has a value in every example: what the example gives, what `examplesWith` sets, or its default.
    for (const p of params.values())
      if (!alone && !givens.get(ex)!.has(p.name) && !ewSets.has(p.name) && p.default === undefined)
        say(ex.line, "BAD_BINDING", `example ${q(ex.name)} gives no \`${p.name}\`, and \`${p.name}\` has no default: \`given(${p.name}, …)\` before its first other step, \`default = …\` on the param, or \`set(${p.name}, …)\` in \`examplesWith\``);
    for (const p of given) {
      const v = givens.get(ex)!.get(p.name)?.value ?? defaultOf(p);
      if (v) values.set(p.name, v);
    }
    if (values.size !== given.length || !given.length) continue;
    const key = (vs: Map<string, Literal>) => given.map((p) => litText(vs.get(p.name)!)).join(" | ");
    let at = cases.findIndex((c) => key(c.values) === key(values));
    if (at < 0) at = cases.push({ values, line: [...givens.get(ex)!.values()][0]?.line ?? ex.line }) - 1;
    caseOf.set(ex, at);
  }
  const stateOf = new Map(given.map((p) => [p.name, fresh(p.name)]));
  // A value a sentence has no word for (a list, a day) starts in a state value of its own, and a case copies it.
  const copies: { name: string; param: Param; value: Literal; line: number }[] = [];
  const copyOf = (p: Param, v: Literal, line: number) => (copies.find((c) => c.param === p && litText(c.value) === litText(v)) ?? copies[copies.push({ name: fresh(`${stateOf.get(p.name)}${copies.filter((c) => c.param === p).length + 2}`), param: p, value: v, line }) - 1]).name;
  const caseButtons = cases.slice(1).map((c, i) => ({
    name: fresh(`given${i + 2}`),
    label: `given ${given.map((p) => `${p.name} = ${litSpec(c.values.get(p.name)!)}`).join(", ")}`,
    steps: given.map((p) => ((v) => `set @${stateOf.get(p.name)} to ${said(v) ?? `@${copyOf(p, v, c.line)}`}`)(c.values.get(p.name)!)),
    line: c.line,
  }));

  // ---- what the host shows of the ports
  const providedEl = new Map<string, { name: string; list?: { of: string; fields: string[] } }>();
  for (const p of provides.values()) {
    const t = subst(p.type).trim();
    const of = t.match(/^List\s+(.+)$/)?.[1].trim();
    if (of === undefined) shown(t) && providedEl.set(p.name, { name: fresh(p.name) });
    else if (PLAIN.includes(of)) providedEl.set(p.name, { name: fresh(p.name), list: { of, fields: [] } });
    else if (records.has(of) && records.get(of)!.some((f) => shown(f.type))) providedEl.set(p.name, { name: fresh(p.name), list: { of, fields: records.get(of)!.filter((f) => shown(f.type)).map((f) => f.name) } });
  }
  const eventEl = new Map<string, { name: string; state: string; type: string; fields?: Map<string, string> }>();
  for (const e of events.values()) {
    const t = subst(e.type).trim();
    if (/\bor\s+nothing$|^(List|Map|Maybe)\s/.test(t)) continue;
    if (shown(t)) eventEl.set(e.name, { name: fresh(e.name), state: fresh(`${e.name}Last`), type: t });
    else if (records.has(t)) eventEl.set(e.name, { name: fresh(e.name), state: fresh(`${e.name}Last`), type: t, fields: new Map(records.get(t)!.filter((f) => shown(f.type)).map((f) => [f.name, fresh(`${e.name}${cap(f.name)}`)])) });
  }
  const counts = new Map<string, string>(); // a provided list → the element that shows how many items it has
  const paramEls = new Set<string>(); // given params an element shows, for a check that compares with one

  // ---- calls: a button per distinct call
  const callButtons: { name: string; label: string; step: string; key: string; line: number }[] = [];
  const callOf = (s: Extract<Step, { do: "call" }>): string | undefined => {
    const op = ops.get(s.endpoint);
    if (!op) {
      if (ownOps.has(s.endpoint)) say(s.line, "SEALED", `\`call(${s.endpoint}, …)\`: \`${s.endpoint}\` is not in the contract of \`${comp.name}\`: it is the component's own operation; ${ops.size ? `the contract has ${and([...ops.keys()].map((n) => `\`${n}\``))}` : "the contract has no operation"}`);
      else say(s.line, "UNKNOWN_NAME", `\`call(${s.endpoint}, …)\`: \`${comp.name}\` has no operation \`${s.endpoint}\`${ops.size ? ` (${[...ops.keys()].join(", ")})` : " (its contract has none)"}`);
      return;
    }
    if (s.as !== undefined || s.headers?.length) return void say(s.line, "STEP", `\`call(${s.endpoint}, …)\`: an operation of a component has no caller and no headers; give its params (\`${op.params.map((p) => `${p.name} = …`).join(", ") || "none"}\`)`);
    const unknown = s.args.find((a) => !op.params.some((p) => p.name === a.name));
    if (unknown) return void say(s.line, "UNKNOWN_NAME", `\`call(${s.endpoint}, …)\`: \`${s.endpoint}\` has no param \`${unknown.name}\`${op.params.length ? ` (${op.params.map((p) => p.name).join(", ")})` : " (it takes none)"}`);
    const missing = op.params.filter((p) => !s.args.some((a) => a.name === p.name));
    if (missing.length) return void say(s.line, "BAD_BINDING", `\`call(${s.endpoint}, …)\` needs ${and(missing.map((p) => `\`${p.name}\``))}: \`call(${s.endpoint}, ${op.params.map((p) => `${p.name} = …`).join(", ")})\``);
    const args: string[] = [];
    for (const p of op.params) {
      const v = s.args.find((a) => a.name === p.name)!.value;
      const word = said(v);
      if (word === undefined) return void say(s.line, "NOT_YET", `\`call(${s.endpoint}, …)\`: \`${p.name} = ${litSpec(v)}\` is not a value a call can give yet (a text, a number, true or false, nothing, a choice value)`);
      args.push(`${p.name} = ${word}`);
    }
    const key = `${s.endpoint} ${args.join(", ")}`;
    const b = callButtons.find((x) => x.key === key) ?? callButtons[callButtons.push({ name: fresh(`${s.endpoint}${callButtons.filter((x) => x.key.startsWith(`${s.endpoint} `)).length + 1}`), label: key.trim(), step: `call @${inst}.${s.endpoint}${args.length ? ` with ${args.join(", ")}` : ""}`, key, line: s.line }) - 1];
    return b.name;
  };

  // ---- a name in a step: a listed element, a provided value, an event, or something of the examples' own
  type Named = { k: "element"; name: string } | { k: "own"; name: string } | { k: "provided"; port: string } | { k: "event"; port: string; path: string[] } | { k: "param"; name: string } | undefined;
  const named = (name: string, line: number, what: string): Named => {
    const [head, ...path] = name.split(".");
    if (listed.has(name)) return { k: "element", name: `${inst}.${name}` };
    if (provides.has(name)) return { k: "provided", port: name };
    if (events.has(head)) return { k: "event", port: head, path };
    // What the examples' surroundings declare (a state value, an element that fills a slot) is theirs to name.
    if (ewNames.has(name)) return { k: "own", name };
    if (params.has(name)) return { k: "param", name };
    if (ops.has(name)) return void say(line, "SEALED", `\`${what}\`: \`${name}\` is an operation of \`${comp.name}\`; an example asks for it: \`call(${name}${ops.get(name)!.params.length ? `, ${ops.get(name)!.params.map((p) => `${p.name} = …`).join(", ")}` : ""})\``);
    if (locals.has(head) || ownOps.has(head)) return void say(line, "SEALED", `\`${what}\`: \`${head}\` is not in the contract of \`${comp.name}\`: an example in a contract names its ports and the elements it lists, so that every implementation can pass it; ${offers()}`);
    if (rowNames.has(name) || name === "screen" || name === "path" || alone) return { k: "own", name };
    return void say(line, "UNKNOWN_NAME", `\`${what}\`: \`${name}\` is not a port or a listed element of \`${comp.name}\`; ${offers()}`);
  };
  /** A list a row is in: a listed list, a provided list, or one of the examples' own. */
  const rowIn = (r: RowRef | undefined, line: number, what: string): RowRef | undefined => {
    if (!r) return undefined;
    const n = r.list === undefined ? undefined : named(r.list, line, what);
    const list = !n ? r.list : n.k === "element" || n.k === "own" ? n.name : n.k === "provided" ? providedEl.get(n.port)?.name : r.list;
    return { ...r, list, parent: rowIn(r.parent, line, what) };
  };
  /** A number a check compares with: a literal, an element, or a param (its value, or the element that shows it). */
  const against = (ref: string, line: number, what: string): { value?: number; ref?: string } | undefined => {
    const n = named(ref, line, what);
    if (!n) return;
    if (n.k === "element" || n.k === "own") return { ref: n.name };
    if (n.k === "provided") return providedEl.get(n.port) && !providedEl.get(n.port)!.list ? { ref: providedEl.get(n.port)!.name } : void say(line, "STEP", `\`${what}\`: \`${ref}\` is not a number an example can compare with`);
    if (n.k === "param") {
      const p = params.get(n.name)!;
      if (stateOf.has(p.name)) return (paramEls.add(p.name), { ref: stateOf.get(p.name)! });
      const v = defaultOf(p);
      return v?.k === "number" ? { value: v.v } : alone ? { value: 0 } : void say(line, "BAD_BINDING", `\`${what}\`: \`${ref}\` must be a number here: give it (\`given(${ref}, …)\`), or set it in \`examplesWith\``);
    }
    return void say(line, "STEP", `\`${what}\`: \`${ref}\` is an event; a check compares with a number, an element, a provided value or a param`);
  };

  /** One step of a contract's example (or `always` check) as the host's steps; none when it cannot be said. */
  const translate = (s: Step, always: boolean): Step[] => {
    const what = stepSpec(s);
    if (s.do === "given") return [];
    if (s.do === "call") return ((b) => (b ? [{ do: "click", target: b, line: s.line }] : []))(callOf(s));
    if (s.do !== "see") {
      const x = { ...s } as Step & { target?: string; at?: RowRef };
      if (typeof x.target === "string" && x.target) {
        const n = named(x.target, s.line, what);
        if (!n) return [];
        if (n.k !== "element" && n.k !== "own") return (say(s.line, "STEP", `\`${what}\`: \`${x.target}\` is ${n.k === "provided" ? "a provided value" : n.k === "event" ? "an event" : "a param"}: an example sees it${n.k === "param" ? " never, it gives it (`given`)" : ""}, and acts on the elements the contract lists`), []);
        x.target = n.name;
      }
      if (x.at) x.at = rowIn(x.at, s.line, what);
      return [x];
    }
    const c = s.check;
    // A field of a row of a provided list of records: `see(title, "one", row = 1, of = top)`.
    const rowOf = s.at?.list !== undefined && provides.has(s.at.list) ? providedEl.get(s.at.list)?.list : undefined;
    const n: Named = rowOf?.fields.includes(s.target) && ![...wrappers.values()].some((w) => w.name === rowOf.of) ? { k: "own", name: s.target } : named(s.target, s.line, what);
    if (!n) return [];
    const numbered = (check: Check): Check | undefined => {
      if (check.is !== "num" || check.ref === undefined) return check;
      const a = against(check.ref, s.line, what);
      return a && { is: "num", op: check.op, ...a };
    };
    if (n.k === "param") return (say(s.line, "SEALED", `\`${what}\`: \`${n.name}\` is a param of \`${comp.name}\`: an example gives it (\`given(${n.name}, …)\`) and sees what the component makes of it; ${offers()}`), []);
    if (n.k === "element" || n.k === "own") {
      const check = numbered(c);
      const every = s.every === undefined ? undefined : rowIn({ row: 0, list: s.every }, s.line, what)?.list;
      return check ? [{ ...s, target: n.name, check, ...(s.at ? { at: rowIn(s.at, s.line, what) } : {}), ...(every !== undefined ? { every } : {}) }] : [];
    }
    if (s.at || s.every) return (say(s.line, "STEP", `\`${what}\`: ${n.k === "provided" ? "a provided value" : "an event"} is seen as a whole, not in a row`), []);
    if (n.k === "provided") {
      const port = provides.get(n.port)!;
      const el = providedEl.get(n.port);
      const type = subst(port.type).trim();
      if (!el) return (say(s.line, "NOT_YET", tps.some((tp) => new RegExp(`\\b${tp}\\b`).test(type)) ? `\`${what}\`: nothing tells what \`${tps.find((tp) => new RegExp(`\\b${tp}\\b`).test(type))}\` is: give a list of it (\`given(…, listOf(…))\`), or say it in \`examplesWith\`` : `\`${what}\`: the examples cannot see a provided value of type ${type} yet (a plain value, or a list of plain values or of records)`), []);
      if (c.is === "hidden" || c.is === "shown") return (say(s.line, "STEP", `\`${what}\`: a provided value is always there: see what it is (\`see(${n.port}, ${el.list ? "rows = N" : "value"})\`)`), []);
      if (!el.list) {
        if (c.is === "rows" || (c.is === "eq" && c.json)) return (say(s.line, "STEP", `\`${what}\`: \`${n.port}\` is ${type}, not a list: \`see(${n.port}, value)\``), []);
        const check = numbered(c);
        return check ? [{ do: "see", target: el.name, check, line: s.line }] : [];
      }
      if (c.is === "rows") {
        if (c.countParam === undefined) return [{ do: "see", target: el.name, check: c, line: s.line }];
        const a = against(c.countParam, s.line, what);
        if (!a) return [];
        if (a.value !== undefined) return [{ do: "see", target: el.name, check: { is: "rows", count: a.value, ...(c.cmp ? { cmp: c.cmp } : {}) }, line: s.line }];
        if (!c.cmp) return (say(s.line, "NOT_YET", `\`${what}\`: a number of rows is compared with a param that examples give with \`atMost(${c.countParam})\` or \`atLeast(${c.countParam})\`, so far`), []);
        // How many items it has, next to what the param is: two numbers on the screen, compared.
        if (!counts.has(n.port)) counts.set(n.port, fresh(`${el.name}Count`));
        return [{ do: "see", target: counts.get(n.port)!, check: { is: "num", op: c.cmp, ref: a.ref }, line: s.line }];
      }
      if (c.is === "eq" && c.items) {
        // Each item as its row shows it: a Decimal with two decimals, everything else as it is written.
        const decimal = [...wrappers.values()].some((w) => w.name === el.list!.of && w.type === "Decimal");
        const asShown = (v: string) => (decimal && /^-?\d+(\.\d+)?$/.test(v) ? fixed(2, Number(v)) : v);
        if (always) return (say(s.line, "SYNTAX", `\`${what}\`: an \`always\` check cannot say every row; count them (\`rows = …\`)`), []);
        if (el.list.fields.length !== 1 || el.list.fields[0] !== "value" || ![...wrappers.values()].some((w) => w.name === el.list!.of))
          return (say(s.line, "STEP", `\`${what}\`: \`${n.port}\` holds ${PLAIN.includes(el.list.of) ? `plain ${el.list.of} values, which show no text of their own` : `rows of ${el.list.of}`} here; \`listOf(…)\` checks a list of plain values that the givens made (\`given(…, listOf(…))\`); count the rows instead (\`rows = ${c.items.length}\`)`), []);
        return [{ do: "see", target: el.name, check: { is: "rows", count: c.items.length }, line: s.line }, ...c.items.map((v, i): Step => ({ do: "see", target: "value", at: { row: i + 1, list: el.name }, check: { is: "eq", value: asShown(v) }, line: s.line }))];
      }
      return (say(s.line, "STEP", `\`${what}\`: \`${n.port}\` is a list: \`see(${n.port}, rows = N)\`${[...wrappers.values()].some((w) => w.name === el.list!.of) ? ` or \`see(${n.port}, listOf(…))\`` : ""}`), []);
    }
    // An event: what the last one carried, or that none was announced.
    const port = events.get(n.port)!;
    const el = eventEl.get(n.port);
    const type = subst(port.type).trim();
    if (!el) return (say(s.line, "NOT_YET", `\`${what}\`: the examples cannot see an event that carries ${type} yet (a plain value or a record)`), []);
    const path = n.path[0] === "body" ? n.path.slice(1) : n.path.length ? undefined : [];
    if (!path) return (say(s.line, "UNKNOWN_NAME", `\`${what}\`: what the event carried is \`${n.port}.body\`${el.fields ? ` (\`${n.port}.body.${[...el.fields.keys()][0] ?? "field"}\`)` : ""}`), []);
    if (c.is === "hidden" || c.is === "shown") return path.length ? (say(s.line, "STEP", `\`${what}\`: \`absent\` is said of the event: \`see(${n.port}, absent)\``), []) : [{ do: "see", target: el.name, check: c, line: s.line }];
    if (c.is === "rows" || (c.is === "eq" && c.json) || c.is === "tone" || c.is === "enabled" || c.is === "disabled" || c.is === "checked" || c.is === "unchecked") return (say(s.line, "STEP", `\`${what}\`: an event is seen by what it carried (\`see(${n.port}, value)\`) or as \`absent\``), []);
    if (!el.fields) {
      if (path.length) return (say(s.line, "TYPE", `\`${what}\`: \`${n.port}\` carries ${type}, which has no fields: \`see(${n.port}, value)\``), []);
      const check = numbered(c);
      return check ? [{ do: "see", target: el.name, check, line: s.line }] : [];
    }
    if (!path.length) return (say(s.line, "STEP", `\`${what}\`: \`${n.port}\` carries a ${type}: see one of its fields (${[...el.fields.keys()].map((f) => `\`see(${n.port}.body.${f}, …)\``).join(", ")})`), []);
    if (path.length > 1) return (say(s.line, "NOT_YET", `\`${what}\`: the examples see the fields of what an event carried, one level deep, so far`), []);
    if (!el.fields.has(path[0])) return (say(s.line, "UNKNOWN_NAME", `\`${what}\`: ${type} has no field \`${path[0]}\` an example can see${el.fields.size ? ` (${[...el.fields.keys()].join(", ")})` : ""}`), []);
    const check = numbered(c);
    return check ? [{ do: "see", target: el.fields.get(path[0])!, check, line: s.line }] : [];
  };

  if (contract.always.length && !contract.examples.length) say(contract.always[0].line, "SYNTAX", `the \`always\` checks of a contract hold in its examples, and the contract of ${comp.name} has none: add an \`example("…") { … }\` after them`);
  const always = contract.always.flatMap((s) => translate(s, true));
  const examples = contract.examples.map((ex) => {
    const at = caseOf.get(ex);
    const start: Step[] = at ? [{ do: "click", target: caseButtons[at - 1].name, line: [...givens.get(ex)!.values()][0]?.line ?? ex.line }] : [];
    return { name: ex.name, line: ex.line, steps: [...start, ...ex.steps.flatMap((s) => translate(s, false))] };
  });

  // ---- the host's own lines, each with the line of the bundle it stands for
  const tail: Gen[] = [];
  const put = (from: number, ...lines: string[]) => lines.forEach((text) => tail.push({ text, from }));
  const with_ = comp.examplesWith?.line ?? comp.implements?.line ?? contract.line;
  put(with_, "");
  for (const d of ewDecls) put(with_, ...d, "");
  for (const w of wrappers.values()) put(w.line, `record ${w.name} {`, `  value: ${w.type}`, "}", "");
  /** A state value that starts as this literal: a list of plain values is the rows of the host's record. */
  const starts = (name: string, type: string, v: Literal): string[] =>
    v.k === "list" ? [`  ${name}: ${type} = table {`, "    value", ...v.items.map((x) => `    ${litText(x)}`), "  }"] : [`  ${name}: ${type} = ${litText(v)}`];
  if (ewState.length || given.length || eventEl.size) {
    put(with_, "state {");
    put(with_, ...ewState.flat().map((l) => `  ${l}`));
    if (cases.length) for (const p of given) put(p.line, ...starts(stateOf.get(p.name)!, held.get(p.name)!, cases[0].values.get(p.name)!));
    for (const c of copies) put(c.line, ...starts(c.name, held.get(c.param.name)!, c.value));
    for (const [name, e] of eventEl) put(events.get(name)!.line, `  ${e.state}: ${e.type} or nothing = nothing`);
    put(with_, "}", "");
  }
  put(with_, "screen {");
  for (const b of caseButtons) put(b.line, `  button ${b.name} ${q(b.label)}`);
  for (const b of callButtons) put(b.line, `  button ${b.name} ${q(b.label)}`);
  put(with_, `  use ${inst} = ${comp.name} {`);
  // What `examplesWith` sets and fills, as written; a param the examples give is bound to its state value.
  for (const it of ewUses) {
    const m = it[0].match(/^([a-z]\w*)\s*=/);
    if (!m || !stateOf.has(m[1]) || !cases.length) put(with_, ...it.map((l) => `    ${l}`));
  }
  if (cases.length) for (const p of given) put(p.line, `    ${p.name} = ${stateOf.get(p.name)}`);
  put(with_, "  }");
  for (const [name, el] of providedEl) {
    const line = provides.get(name)!.line;
    if (!el.list) put(line, `  text ${el.name} = @${inst}.${name}`);
    else if (!el.list.fields.length) put(line, `  list ${el.name} of ${el.list.of} = @${inst}.${name}`);
    else put(line, `  list ${el.name} of ${el.list.of} = @${inst}.${name} {`, ...el.list.fields.map((f) => `    text ${f}`), "  }");
    if (counts.has(name)) put(line, `  text ${counts.get(name)} = the number of @${inst}.${name}`);
  }
  for (const p of given) if (paramEls.has(p.name)) put(p.line, `  text ${stateOf.get(p.name)}`);
  for (const [name, e] of eventEl) {
    const line = events.get(name)!.line;
    if (!e.fields) put(line, `  text ${e.name} = @${e.state} {`, `    visible when there is a @${e.state}`, "  }");
    else put(line, `  section ${e.name} {`, `    visible when there is a @${e.state}`, ...[...e.fields].map(([f, el]) => `    text ${el} = @${e.state}'s @${f}`), "  }");
  }
  put(with_, "}", "");
  for (const b of caseButtons) put(b.line, `on click ${b.name} {`, ...b.steps.map((st) => `  - ${st}`), "}", "");
  for (const b of callButtons) put(b.line, `on click ${b.name} {`, `  - ${b.step}`, "}", "");
  for (const [name, e] of eventEl) put(events.get(name)!.line, `on event ${inst}.${name} {`, `  - set @${e.state} to its body`, "}", "");
  if (always.length) {
    put(contract.always[0].line, "always {");
    for (const s of always) put(s.line, `  ${stepText(s)}`);
    put(contract.always[0].line, "}", "");
  }
  for (const ex of examples) {
    put(ex.line, `example ${q(ex.name)} {`);
    for (const s of ex.steps) put(s.line, `  ${stepText(s)}`);
    put(ex.line, "}", "");
  }
  return { problems, tail };
}

/** A step as a spec writes it, shortly, for a message: `see(visible, …)`, `click(next)`. */
function stepSpec(s: Step): string {
  switch (s.do) {
    case "see": return `see(${s.target}, …)`;
    case "call": return `call(${s.endpoint}${s.args.length ? ", …" : ""})`;
    case "given": return `given(${s.name}, …)`;
    case "type": return `type(…, into = ${s.target})`;
    case "choose": return `choose(…, in = ${s.target})`;
    case "click": case "toggle": return `${s.do}(${s.target})`;
    default: return stepText(s);
  }
}

function host(bundleText: string, comp: Component, bundle: App): Host {
  const name = `${comp.name}Examples`;
  // The bundle as an app: its header line becomes the host's, its language line 1.1; nothing moves.
  const lines = bundleText.split("\n");
  const head = lines.findIndex((l) => /^(bundle|app)\s+/.test(l));
  const ofApp = head >= 0 && lines[head].startsWith("app");
  if (head >= 0) lines[head] = lines[head].replace(/^(bundle|app)\s+\S+/, `app ${name}`);
  // An app's own component: the host holds what the app declares (its types, its components, what it
  // imports), and nothing of what the app itself shows and does. Those lines stay, empty.
  if (ofApp) {
    let keep = true;
    lines.forEach((l, i) => {
      if (/^[^\s#]/.test(l)) keep = /^(app|language|import|record|choice|union|type|component)\b/.test(l);
      if (!keep) lines[i] = "";
    });
  }
  const lang = lines.findIndex((l) => /^language\s+\S+\s*$/.test(l));
  if (lang >= 0) lines[lang] = "language 1.1";
  else lines.splice(head + 1, 0, "language 1.1");
  const { tail } = plan(comp, bundle);
  // The host's own lines, each remembering the line of the bundle it stands for. They are written with
  // braces (as `examplesWith` is kept) and read as their indented form, line for line.
  // (A line of the bundle's own file is that line; a line of the contract's file stays as the bundle holds it.)
  const own = Math.floor(comp.line / LINE_BASE);
  const from = new Map<number, number>(tail.map((g, i) => [lines.length + i + 1, Math.floor(g.from / LINE_BASE) === own ? g.from % LINE_BASE : g.from]));
  const text = [...lines, fromBraces(tail.map((g) => g.text).join("\n")).text].join("\n");
  return { component: comp.name, name, text, origin: (l) => from.get(l) ?? l, files: (bundle.sources ?? []).map((s) => s.file) };
}

/** Where a finding of a host is said: on the bundle's line, or on the line of the contract's own file. */
const placed = (h: Host, bundleFile: string, origin: number): { file: string; line: number } => (origin < LINE_BASE ? { file: bundleFile, line: origin } : { file: h.files[Math.floor(origin / LINE_BASE)] ?? bundleFile, line: origin % LINE_BASE });

/**
 * A host as the app the compiler builds, with every line of it the line of the bundle it came from: the
 * source map and every failure lead to the contract's example, never to a line of the generated host.
 * `text` is the host's own text, as it is printed before the lines are the bundle's.
 */
export function loadHost<L extends { app?: App; diagnostics: Diagnostic[]; sources: { file: string; text: string }[] }>(h: Host, bundleFile: string, bundleText: string, load: (f: string) => L, print: (app: App) => string): L & { text: string } {
  const dir = mkdtempSync(join(tmpdir(), "intent-host-"));
  const f = join(dir, `${h.name}.intent.dsl`);
  writeFileSync(f, h.text);
  try {
    const loaded = load(f);
    const mine = (d: Diagnostic) => !d.file || d.file === f || d.file.endsWith(`${h.name}.intent.dsl`);
    const diagnostics = loaded.diagnostics.map((d) => (mine(d) ? { ...d, ...placed(h, bundleFile, h.origin(d.line)), message: `(examples of ${h.component}) ${d.message}` } : d));
    // A line of the contract's own file, as the host's sources hold that file.
    const inHost = (o: number) => {
      if (o < LINE_BASE) return o;
      const idx = loaded.sources.findIndex((s) => s.file === h.files[Math.floor(o / LINE_BASE)]);
      return idx > 0 ? idx * LINE_BASE + (o % LINE_BASE) : o % LINE_BASE;
    };
    const text = loaded.app ? print(loaded.app) : "";
    // The host's own lines (file 0) become the bundle's; the lines of what the bundle imports stay.
    const seen = new Set<object>();
    const walk = (v: unknown) => {
      if (!v || typeof v !== "object" || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v)) return v.forEach(walk);
      const o = v as Record<string, unknown>;
      for (const [k, x] of Object.entries(o)) {
        if (k === "sources") continue;
        if (k === "line" && typeof x === "number") o[k] = x < LINE_BASE ? inHost(h.origin(x)) : x;
        else if ((k === "stepLines" || k === "ruleLines") && Array.isArray(x)) o[k] = x.map((n: number) => (n < LINE_BASE ? inHost(h.origin(n)) : n));
        else walk(x);
      }
    };
    if (loaded.app) {
      walk(loaded.app);
      loaded.app.sources = [{ file: bundleFile, text: bundleText }, ...(loaded.app.sources ?? []).slice(1)];
    }
    return { ...loaded, diagnostics, sources: [{ file: bundleFile, text: bundleText }, ...loaded.sources.slice(1)], text };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Check each host of a bundle (written next to nothing: a temporary file), its findings on the bundle's lines. */
export function checkHosts(file: string, text: string, bundle: App, load: (f: string) => { diagnostics: Diagnostic[] }, known: Diagnostic[] = []): Diagnostic[] {
  const out: Diagnostic[] = [];
  // What the bundle said itself is not said again by each of its hosts (they hold the bundle's lines).
  const said = (d: Diagnostic) => known.some((k) => k.line === d.line && k.code === d.code && k.message === d.message);
  for (const h of componentHosts(text, bundle)) {
    const dir = mkdtempSync(join(tmpdir(), "intent-host-"));
    const f = join(dir, `${h.name}.intent.dsl`);
    writeFileSync(f, h.text);
    try {
      for (const d of load(f).diagnostics) if ((!d.file || d.file === f || d.file.endsWith(`${h.name}.intent.dsl`)) && !said(d)) out.push({ ...d, ...placed(h, file, h.origin(d.line)), message: `(examples of ${h.component}) ${d.message}` });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return out;
}
