// `intent wireframe`: rough wireframes of a spec's screens and a replay of its examples, in one
// HTML file, without a build and without a model. Only what the spec itself states is drawn as
// known: the structure of the screens, labels and literal texts, the state's defaults and seed
// rows, and, while an example plays, what its steps do and its `see` lines promise. Everything the
// app computes (a `derive`, a `{…}` in a text, a condition) is drawn as a placeholder that carries
// its sentence: a wireframe never guesses what a sentence means.
// Every box keeps its spec name (`data-el`) and its spec line, so pointing at one leads to the spec.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { App, Element, Example, Field, Literal, RecordDecl, RowRef, Step, Type } from "./ast.ts";
import { where } from "./load.ts";
import { screenMatch } from "./parse.ts";
import { colorRoles } from "./styled.ts";
import { ROOT } from "./targets/shared.ts";

/** A piece of a text: literal characters, or a `{…}` the app computes. */
export type Part = string | { hole: string };

/** An element of a screen, as the spec declares it. A list's children are one row's elements. */
export interface WNode {
  id: number;
  kind: Element["kind"];
  name: string;
  label?: string; // a heading's text, a field's or select's label, a button's static label, a section's title
  as?: string; // the built-in presentation it is drawn by (a component's base)
  component?: string; // the declared component it is shown as
  parts?: Part[]; // a text's (or a dynamic button label's) template
  says?: string; // the sentence that computes its value, when it is not a template
  options?: { value: string; label: string }[]; // a select over a choice
  optionsFrom?: string; // a select over a list's field
  when?: string; // visibleWhen
  enabledWhen?: string;
  tones?: string[]; // the tones it may take
  look?: string;
  align?: string; // `align(…)`: start, center, end, between
  width?: string; // `width(…)`: narrow, medium, wide, full (shares of the width there is)
  tone?: string; // the tone it always has (its one `tone(…)` without a condition)
  spec: Source; // where it is declared
  handlers?: (Source & { on: string })[]; // what the app does with it
  children?: WNode[];
}

export interface Source {
  file: string;
  line: number;
  text: string;
}

/**
 * What is known about one element at one moment. `age`: "start" (the state's default), "seen" (a
 * `see` of this moment promises it), "did" (the step itself did it: typed text, a chosen option)
 * or "before" (known at an earlier moment; a step has happened since).
 */
export interface Fact {
  v?: string; // the text shown, a field's value, a select's chosen value
  enabled?: boolean;
  checked?: boolean;
  hidden?: boolean;
  tone?: string;
  note?: string; // a promise that is not a value (`at least 3`)
  keys?: string[]; // a list: its rows' keys, in order ("1", "2", …; `~text`: the row showing that text)
  rowsNote?: string; // a list: `at least 2 rows`
  age: "start" | "seen" | "did" | "before";
}

/** The address of an element: its name, or `list#key/name` inside a row (`tasks#1/items#2/done`). */
export type Facts = Record<string, Fact>;

export interface Moment {
  step?: Source & { addr?: string; kind: Step["do"] }; // the step taken (none: the app has just started)
  sees: (Source & { addr?: string })[]; // what the spec promises after it
  screen: string;
  path?: string;
  facts: Facts;
}

export interface WireDoc {
  app: string;
  purpose: string[];
  file: string;
  screens: { name: string; path?: string; nodes: WNode[] }[];
  look: "sketch" | "ui"; // the look the page opens in
  design: { vars: Record<string, string> }; // the spec's `design`, as the polished look's variables
  start: Facts;
  examples: { name: string; line: number; moments: Moment[] }[];
  always: Source[];
}

// ---------------------------------------------------------------- the spec's text

/** The statement that starts on a line, with its `{ … }` block when it has one. */
function block(app: App, line: number): Source {
  const at = where(app, line);
  const src = app.sources?.find((s) => s.file === at.file) ?? app.sources?.[0];
  const lines = src?.text.split("\n") ?? [];
  let depth = 0;
  const out: string[] = [];
  for (let i = at.line - 1; i < lines.length && out.length < 40; i++) {
    out.push(lines[i]);
    // Braces outside texts: a text may hold `{…}` of its own.
    let quoted = false;
    for (let j = 0; j < lines[i].length; j++) {
      const c = lines[i][j];
      if (c === "\\") j++;
      else if (c === '"') quoted = !quoted;
      else if (!quoted && c === "/" && lines[i][j + 1] === "/") break;
      else if (!quoted && c === "{") depth++;
      else if (!quoted && c === "}") depth--;
    }
    if (depth <= 0) break;
  }
  const indent = Math.min(...out.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return { file: at.file, line: at.line, text: out.map((l) => l.slice(Number.isFinite(indent) ? indent : 0)).join("\n") };
}

/** A text's template: the parts of `"…{…}…"`, or nothing when the value is a sentence. */
export function template(expr: string): Part[] | undefined {
  const t = expr.trim();
  if (t.length < 2 || !t.startsWith('"') || !t.endsWith('"')) return undefined;
  const inner = t.slice(1, -1);
  const parts: Part[] = [];
  let text = "";
  let depth = 0;
  let hole = "";
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (depth === 0) {
      if (c === "\\" && i + 1 < inner.length) text += inner[++i];
      else if (c === '"') return undefined; // two texts with words between them: a sentence
      else if (c === "{") {
        if (text) parts.push(text);
        text = "";
        depth = 1;
      } else text += c;
    } else if (c === "{") (depth++, (hole += c));
    else if (c === "}" && --depth === 0) (parts.push({ hole: hole.trim() }), (hole = ""));
    else hole += c;
  }
  if (depth) return undefined;
  if (text) parts.push(text);
  return parts;
}

const whole = (parts: Part[] | undefined): string | undefined => (parts && parts.every((p) => typeof p === "string") ? parts.join("") : undefined);

// ---------------------------------------------------------------- the screens

interface Shape {
  doc: WireDoc;
  /** An element by name: the lists it is in (outermost first), the sections that may hide it, its screen. */
  homes: Map<string, { lists: string[]; hiders: string[]; screen: string }[]>;
}

const named = (t: Type | undefined): string | undefined => (t?.k === "Named" ? t.name : t?.k === "Maybe" || t?.k === "List" ? named(t.of) : undefined);

/** What a value shows as, when showing it takes no judgement (a text, a whole number, a choice's label). */
function shown(app: App, lit: Literal | undefined, type: Type | undefined): string | undefined {
  if (!lit || !type) return undefined;
  if (type.k === "Maybe") return lit.k === "nothing" ? undefined : shown(app, lit, type.of);
  if (lit.k === "text" && (type.k === "Text" || app.refined?.some((r) => r.name === named(type) && r.base === "Text"))) return lit.v;
  if (lit.k === "number" && type.k === "Int") return lit.raw;
  if (lit.k === "value") return app.choices.find((c) => c.name === named(type))?.labels[lit.v] ?? lit.v;
  return undefined;
}

function nodes(app: App, shape: Shape): void {
  let id = 0;
  const builtins = new Map(app.components.map((c) => [c.name, c.base]));
  const record = (name: string | undefined) => app.records.find((r) => r.name === name);
  const handlersOf = (name: string, lists: string[]) =>
    app.handlers
      .filter((h) => h.target === name || lists.some((l) => h.target === `${l}.${name}`))
      .map((h) => ({ ...block(app, h.line), on: h.verb }));
  const build = (e: Element, row: RecordDecl | undefined, lists: string[], hiders: string[], screen: string): WNode => {
    const n: WNode = { id: id++, kind: e.kind, name: e.name, spec: e.kind === "list" || e.kind === "section" ? { ...block(app, e.line), text: where(app, e.line).text } : block(app, e.line) };
    if (e.label !== undefined) n.label = e.label;
    if (e.as) (builtins.has(e.as) ? ((n.component = e.as), builtins.get(e.as) && (n.as = builtins.get(e.as))) : (n.as = e.as));
    if (e.visibleWhen) n.when = e.visibleWhen;
    if (e.enabledWhen) n.enabledWhen = e.enabledWhen;
    if (e.tones?.length) n.tones = e.tones.map((t) => (t.when ? `${t.tone} when ${t.when}` : t.tone));
    if (e.look) n.look = e.look;
    if (e.align) n.align = e.align;
    if (e.width) n.width = e.width;
    if (e.tones?.length === 1 && !e.tones[0].when) n.tone = e.tones[0].tone;
    const field: Field | undefined = (row?.fields ?? app.state).find((f) => f.name === e.name);
    if (e.kind === "text" || e.kind === "progress" || (e.kind === "button" && e.expr)) {
      const parts = e.expr ? template(e.expr) : undefined;
      if (parts) n.parts = parts;
      else n.says = e.expr ?? (row ? `the row's @${e.name}` : `@${e.name}`);
    }
    if (e.kind === "select") {
      if (e.from) n.optionsFrom = `@${e.from.list}.${e.from.field}`;
      const choice = app.choices.find((c) => c.name === named(field?.type));
      if (choice) n.options = choice.values.map((v) => ({ value: v, label: choice.labels[v] ?? v }));
    }
    if (e.kind === "list" && e.expr) n.says = e.expr;
    // A value that is a derived value as it is: its sentence.
    const derived = app.derive.find((d) => d.name === (e.expr ? e.expr.match(/^@(\w+)$/)?.[1] : row ? undefined : e.name));
    if (derived && !n.parts) n.says = derived.sentence;
    const handlers = handlersOf(e.name, lists);
    if (handlers.length) n.handlers = handlers;
    const inside = e.visibleWhen ? [...hiders, e.name] : hiders;
    if (e.name) shape.homes.set(e.name, [...(shape.homes.get(e.name) ?? []), { lists, hiders, screen }]);
    if (e.kind === "list") {
      // A list's row type: its `of`, else the record of the state list (or the row's inner list) it shows.
      const source = (row?.fields ?? app.state).find((f) => f.name === (e.expr?.match(/^@(\w+)$/)?.[1] ?? e.name));
      const rec = record(e.of ?? named(source?.type));
      n.children = e.children.map((c) => build(c, rec, [...lists, e.name], inside, screen));
    } else if (e.children.length) n.children = e.children.map((c) => build(c, row, lists, inside, screen));
    return n;
  };
  const screens = app.screens?.length ? app.screens.map((s) => ({ name: s.name, path: s.path })) : [{ name: "" } as { name: string; path?: string }];
  for (const s of screens) shape.doc.screens.push({ ...s, nodes: app.screen.filter((e) => (e.screen ?? "") === s.name || (!app.screens?.length && !s.name)).map((e) => build(e, undefined, [], [], s.name)) });
}

/** What the screens show when the app starts, as far as the state's defaults say it. */
function startFacts(app: App, doc: WireDoc): Facts {
  const facts: Facts = {};
  const record = (name: string | undefined) => app.records.find((r) => r.name === name);
  const put = (addr: string, f: Omit<Fact, "age">) => (facts[addr] = { ...f, age: "start" });
  // A row's values by field, from a table's row or a record literal.
  const rowsOf = (lit: Literal | undefined): Map<string, Literal>[] | undefined => {
    if (!lit || lit.k === "emptyList") return [];
    if (lit.k === "table") return lit.rows.map((r) => new Map(lit.columns.map((c, i) => [c, r[i]])));
    if (lit.k === "list" && lit.items.every((i) => i.k === "record")) return lit.items.map((i) => new Map((i as Extract<Literal, { k: "record" }>).fields.map((f) => [f.name, f.value])));
    return undefined;
  };
  const walk = (ns: WNode[], prefix: string, fields: Field[], values: Map<string, Literal | undefined>) => {
    for (const n of ns) {
      const addr = prefix + n.name;
      const field = fields.find((f) => f.name === n.name);
      const value = field ? values.get(n.name) : undefined;
      const text = shown(app, value, field?.type);
      if (n.kind === "section") walk(n.children ?? [], prefix, fields, values);
      else if (n.kind === "field" && text !== undefined) put(addr, { v: text });
      else if (n.kind === "checkbox" && value?.k === "bool") put(addr, { checked: value.v });
      else if (n.kind === "select" && value?.k === "value") put(addr, { v: value.v });
      else if (n.kind === "text" || n.kind === "button") {
        // A template whose holes are the row's own plain fields is filled in; any other hole stays open.
        const filled = n.parts?.map((p) => {
          if (typeof p === "string") return p;
          const f = fields.find((x) => x.name === p.hole.replace(/^@/, ""));
          return (f && /^@?\w+$/.test(p.hole) && shown(app, values.get(f.name), f.type)) || p;
        });
        if (n.parts && whole(filled) !== undefined && filled!.some((p, i) => p !== n.parts![i])) put(addr, { v: whole(filled) });
        else if (!n.parts && n.kind === "text" && text !== undefined && (n.says === `@${n.name}` || n.says === `the row's @${n.name}`)) put(addr, { v: text });
      } else if (n.kind === "list") {
        // Rows are known only for a list that shows a state list (or a row's inner list) as it is.
        const source = fields.find((f) => f.name === (n.says ? n.says.match(/^@(\w+)$/)?.[1] : n.name));
        const rows = source?.type.k === "List" ? rowsOf(values.has(source.name) ? values.get(source.name) : { k: "emptyList" }) : undefined;
        if (!rows) continue;
        put(addr, { keys: rows.map((_, i) => String(i + 1)) });
        const rec = record(named(source!.type));
        rows.forEach((r, i) => walk(n.children ?? [], `${addr}#${i + 1}/`, rec?.fields ?? [], new Map((rec?.fields ?? []).map((f) => [f.name, r.has(f.name) ? r.get(f.name) : f.default]))));
      }
    }
  };
  const state = new Map(app.state.map((f) => [f.name, f.default] as [string, Literal | undefined]));
  for (const s of doc.screens) walk(s.nodes, "", app.state, state);
  return facts;
}

// ---------------------------------------------------------------- the examples

const ACTS = new Set<Step["do"]>(["click", "toggle", "type", "choose", "press", "tick", "open", "back", "restart", "call", "request"]);

function play(app: App, shape: Shape, ex: Example): Moment[] {
  const { doc, homes } = shape;
  const first = doc.screens.find((s) => s.path === "/") ?? doc.screens[0];
  let facts: Facts = structuredClone(doc.start);
  let screen = first?.name ?? "";
  let path = first?.path;
  const moments: Moment[] = [{ sees: [], screen, path, facts }];
  const now = () => moments[moments.length - 1];
  const source = (s: Step): Source => where(app, s.line);

  /** The address of a step's target; a row named by its text is the known row showing it, else a row of its own. */
  const address = (target: string, at: RowRef | undefined): string => {
    const levels: RowRef[] = [];
    for (let r = at; r; r = r.parent) levels.unshift(r);
    const home = homes.get(target)?.find((h) => h.lists.length === levels.length) ?? homes.get(target)?.[0];
    let prefix = "";
    levels.forEach((r, i) => {
      const list = prefix + (r.list ?? home?.lists[i] ?? "");
      let key = String(r.row);
      if (r.with !== undefined) {
        const keys = facts[list]?.keys ?? [];
        key = keys.find((k) => Object.entries(facts).some(([a, f]) => a.startsWith(`${list}#${k}/`) && f.v === r.with)) ?? `~${r.with}`;
      }
      const known = facts[list]?.keys;
      if (!known?.includes(key)) facts[list] = { ...(facts[list] ?? { age: "before" }), keys: [...(known ?? (/^\d+$/.test(key) ? Array.from({ length: Number(key) - 1 }, (_, j) => String(j + 1)) : [])), key].filter((k, j, a) => a.indexOf(k) === j) };
      prefix = `${list}#${key}/`;
    });
    return prefix + target;
  };
  const set = (addr: string, f: Partial<Fact>, age: Fact["age"]) => (facts[addr] = { ...facts[addr], ...f, age });
  /** Seeing an element says that the sections around it are shown, and which screen the app is on. */
  const reveal = (target: string) => {
    const home = homes.get(target);
    if (!home?.length) return;
    for (const h of home[0].hiders) set(h, { hidden: false }, "seen");
    if (!home.some((h) => h.screen === screen)) ((screen = home[0].screen), (path = doc.screens.find((s) => s.name === screen)?.path?.includes("{") ? undefined : doc.screens.find((s) => s.name === screen)?.path));
  };

  for (const s of ex.steps) {
    if (s.do !== "see") {
      // A step: what was known is from before it, and the step's own doing is known now.
      // The element the step is taken on is there before the step (its row too), so the moment before can point at it.
      const on = s.do === "type" || s.do === "click" || s.do === "toggle" || s.do === "choose" ? address(s.target, s.at) : undefined;
      if (s.do === "type" || s.do === "click" || s.do === "toggle" || s.do === "choose") reveal(s.target);
      facts = Object.fromEntries(Object.entries(facts).map(([a, f]) => [a, { ...f, ...(ACTS.has(s.do) ? { age: "before" as const } : {}) }]));
      const m: Moment = { step: { ...source(s), kind: s.do }, sees: [], screen, path, facts };
      moments.push(m);
      if (s.do === "type" || s.do === "click" || s.do === "toggle" || s.do === "choose") {
        const addr = on!;
        m.step!.addr = addr;
        if (s.do === "type") set(addr, { v: s.text }, "did");
        if (s.do === "choose") set(addr, { v: s.value }, "did");
        if (s.do === "toggle" && facts[addr]?.checked !== undefined) set(addr, { checked: !facts[addr].checked }, "did");
      } else if (s.do === "press" && s.target) m.step!.addr = s.target;
      else if (s.do === "open") {
        const to = app.screens?.find((x) => screenMatch(x.path, s.path));
        if (to) screen = to.name;
        path = s.path;
      }
      m.screen = screen;
      m.path = path;
      continue;
    }
    const m = now();
    const c = s.check;
    if ((s.target === "screen" || s.target === "path") && !s.at && c.is === "eq" && app.screens?.length) {
      if (s.target === "screen") {
        if (screen !== c.value) path = doc.screens.find((x) => x.name === c.value)?.path?.includes("{") ? undefined : doc.screens.find((x) => x.name === c.value)?.path;
        screen = c.value;
      } else path = c.value;
      m.sees.push(source(s));
      m.screen = screen;
      m.path = path;
      continue;
    }
    // `every = list`: each row of the list that is known.
    const addrs = s.every
      ? Object.keys(facts)
          .filter((a) => (a === s.every || a.endsWith(`/${s.every}`)) && facts[a].keys)
          .flatMap((l) => facts[l].keys!.map((k) => `${l}#${k}/${s.target}`))
      : [address(s.target, s.at)];
    m.sees.push({ ...source(s), ...(s.every ? {} : { addr: addrs[0] }) });
    if (c.is !== "hidden") reveal(s.target);
    for (const addr of addrs) {
      switch (c.is) {
        case "eq": set(addr, { v: c.value, hidden: false }, "seen"); break;
        case "rows": {
          if (c.cmp || c.countParam) set(addr, { rowsNote: `${c.cmp === "atMost" ? "at most" : c.cmp === "atLeast" ? "at least" : ""} ${c.countParam ?? c.count} rows`.trim(), hidden: false }, "seen");
          else {
            // Exactly so many rows: the rows beyond them are gone, with what was known about them.
            const keys = Array.from({ length: c.count }, (_, i) => String(i + 1));
            for (const a of Object.keys(facts)) if (a.startsWith(`${addr}#`) && !keys.includes(a.slice(addr.length + 1).split("/")[0])) delete facts[a];
            delete facts[addr]?.rowsNote;
            set(addr, { keys, hidden: false }, "seen");
          }
          break;
        }
        case "enabled": case "disabled": set(addr, { enabled: c.is === "enabled", hidden: false }, "seen"); break;
        case "checked": case "unchecked": set(addr, { checked: c.is === "checked", hidden: false }, "seen"); break;
        case "hidden": set(addr, { hidden: true }, "seen"); break;
        case "shown": set(addr, { hidden: false }, "seen"); break;
        case "tone": set(addr, { tone: c.value, hidden: false }, "seen"); break;
        case "num": set(addr, { note: `${{ atLeast: "at least", atMost: "at most", above: "above", below: "below" }[c.op]} ${c.ref ?? c.value}`, hidden: false }, "seen"); break;
      }
    }
    m.screen = screen;
    m.path = path;
    m.facts = facts;
  }
  return moments;
}

// ---------------------------------------------------------------- the document and its page

// Tailwind's palettes at 50, 100, 500, 600 and 700: what a `design`'s colour roles name.
const PALETTES: Record<string, string> = {
  slate: "f8fafc f1f5f9 64748b 475569 334155", gray: "f9fafb f3f4f6 6b7280 4b5563 374151", zinc: "fafafa f4f4f5 71717a 52525b 3f3f46",
  neutral: "fafafa f5f5f5 737373 525252 404040", stone: "fafaf9 f5f5f4 78716c 57534e 44403c", red: "fef2f2 fee2e2 ef4444 dc2626 b91c1c",
  orange: "fff7ed ffedd5 f97316 ea580c c2410c", amber: "fffbeb fef3c7 f59e0b d97706 b45309", yellow: "fefce8 fef9c3 eab308 ca8a04 a16207",
  lime: "f7fee7 ecfccb 84cc16 65a30d 4d7c0f", green: "f0fdf4 dcfce7 22c55e 16a34a 15803d", emerald: "ecfdf5 d1fae5 10b981 059669 047857",
  teal: "f0fdfa ccfbf1 14b8a6 0d9488 0f766e", cyan: "ecfeff cffafe 06b6d4 0891b2 0e7490", sky: "f0f9ff e0f2fe 0ea5e9 0284c7 0369a1",
  blue: "eff6ff dbeafe 3b82f6 2563eb 1d4ed8", indigo: "eef2ff e0e7ff 6366f1 4f46e5 4338ca", violet: "f5f3ff ede9fe 8b5cf6 7c3aed 6d28d9",
  purple: "faf5ff f3e8ff a855f7 9333ea 7e22ce", fuchsia: "fdf4ff fae8ff d946ef c026d3 a21caf", pink: "fdf2f8 fce7f3 ec4899 db2777 be185d",
  rose: "fff1f2 ffe4e6 f43f5e e11d48 be123c",
};
const RADII: Record<string, string> = { none: "0", small: "0.25rem", medium: "0.375rem", large: "0.5rem", xl: "0.75rem", full: "1rem" };
const FONT: Record<string, string> = {
  sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

/** The spec's `design` (colour roles, radius, font) as the variables the polished look is drawn with. */
function design(app: App): WireDoc["design"] {
  const vars: Record<string, string> = {};
  for (const [role, palette] of Object.entries(colorRoles(app))) (PALETTES[palette] ?? PALETTES.gray).split(" ").forEach((hex, i) => (vars[`${role}-${[50, 100, 500, 600, 700][i]}`] = `#${hex}`));
  vars.radius = RADII[app.design?.radius ?? "medium"] ?? RADII.medium;
  vars.font = FONT[app.design?.font ?? "sans"] ?? FONT.sans;
  return { vars };
}

/** The wireframe of an app: its screens, what they show at the start, and each example as moments. */
export function wireframe(app: App, look: WireDoc["look"] = "ui"): WireDoc {
  const doc: WireDoc = { app: app.name, purpose: app.purpose, file: app.sources?.[0]?.file ?? "", screens: [], look, design: design(app), start: {}, examples: [], always: app.always.map((s) => where(app, s.line)) };
  const shape: Shape = { doc, homes: new Map() };
  nodes(app, shape);
  doc.start = startFacts(app, doc);
  // Each moment keeps its own facts: a later step never changes an earlier picture.
  doc.examples = app.examples.map((e) => ({ name: e.name, line: where(app, e.line).line, moments: play(app, shape, e).map((m) => ({ ...m, facts: structuredClone(m.facts) })) }));
  return doc;
}

/** Whether an app has anything to draw (an api, a contract, a layer and a bundle have no screen of their own). */
export const hasScreen = (app: App): boolean => app.screen.length > 0;

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** One self-contained page: the document as data, and the viewer (runtime/wireframe) that draws and plays it. */
export function wireframeHtml(app: App, look: WireDoc["look"] = "ui"): string {
  const dir = join(ROOT, "runtime/wireframe");
  const data = JSON.stringify(wireframe(app, look)).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(app.name)}: wireframe</title>
<style>${readFileSync(join(dir, "page.css"), "utf8")}</style></head>
<body><div id="root"></div>
<script type="application/json" id="doc">${data}</script>
<script type="module">
${readFileSync(join(dir, "page.js"), "utf8")}
start(JSON.parse(document.getElementById("doc").textContent), document.getElementById("root"));
</script></body></html>
`;
}
