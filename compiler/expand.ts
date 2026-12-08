// Instantiating behaviour components: `use pager = Pager` + bindings becomes plain spec,
// deterministically. Names of the component become `pager.<name>`; `{local}` anchors in its
// sentences become `{pager.local}`; `{param}` anchors become the bound value.
//
// A behaviour component is sealed: its user reaches its contract and nothing past it (SEALED). While
// components are inlined, the contract's two ports that happen at a moment are inlined too: a call of an
// operation becomes the operation's steps, and a `publish` becomes the steps of the user's handler for
// that event (or nothing, when the user has none).
import { mapRefs, refsIn } from "./refs.ts";
import type { App, Component, Element, Handler, RowRef, Step, Stmt, Type } from "./ast.ts";
import { lineType } from "./words.ts";
import { callOf, checkPublishLast, flattenBody, publishOf } from "./parse.ts";

type Err = (l: number, c: string, m: string, col?: number) => void;

const QN = /^[a-z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)*$/;

/** Every name a component declares: its state, derived values and screen elements (not row children). */
export function localNames(body: App): Set<string> {
  const names = new Set<string>([...body.state.map((f) => f.name), ...body.derive.map((d) => d.name)]);
  const walk = (els: Element[]) => {
    for (const el of els) {
      if (el.slot) {
        walk(el.children); // a slot is the app's place, not a name; its default content is the component's
        continue;
      }
      if (el.kind !== "heading") names.add(el.name);
      if (el.kind === "section") walk(el.children); // list rows keep their own names
    }
  };
  walk(body.screen);
  return names;
}

/** An operation of one instance, with its names qualified and its params as places to fill. */
interface OpInst {
  key: string; // `pager.goTo`
  inst: string; // `pager`; "" for a private operation of the app itself
  comp?: Component; // the component it belongs to; none for the app's own
  name: string;
  listed: boolean; // in the contract; otherwise the component's own
  params: string[];
  body: Stmt[];
  line: number; // of its `operation(name) { … }` block, in the component's own spec
}
/** What expansion knows of the instances, for linking calls and events once every component is in place. */
interface Links {
  ops: Map<string, OpInst>;
  events: Map<string, { inst: string; comp: Component; name: string }>;
  owner: Map<Handler, string>; // the instance a handler belongs to; the app's own handlers have none
  instances: Map<string, Component>;
}

/** The place of an operation's param in its steps, until a call says its value: "the given @page". */
const given = (i: number) => `\u27E6${i}\u27E7`;
const GIVEN = /\u27E6(\d+)\u27E7/g;
const STRING = /"(?:[^"\\]|\\.)*"/g;
/** A value that stands in a sentence as it is: a text, a number, a name. Anything else goes in parentheses. */
const SIMPLE = /^(?:"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false|nothing|@[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)*)$/;
/** `(a + 1)`: one pair of parentheses around everything, which needs no second pair. */
const closed = (v: string) => {
  if (!v.startsWith("(") || !v.endsWith(")")) return false;
  let depth = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '"') for (i++; i < v.length && v[i] !== '"'; i++) if (v[i] === "\\") i++;
    if (v[i] === "(") depth++;
    else if (v[i] === ")" && --depth === 0 && i < v.length - 1) return false;
  }
  return depth === 0;
};
const wrap = (v: string) => (SIMPLE.test(v) || closed(v) ? v : `(${v})`);

/** Every statement of a body with its sentences rewritten (steps, conditions, answers, and the list of a loop). */
const mapStmts = (body: Stmt[], f: (text: string) => string, line?: number): Stmt[] =>
  body.map((s): Stmt =>
    s.k === "step" || s.k === "answer"
      ? { ...s, text: f(s.text), line: line ?? s.line }
      : s.k === "if"
        ? { k: "if", branches: s.branches.map((b) => ({ ...b, cond: b.cond === undefined ? undefined : f(b.cond), body: mapStmts(b.body, f, line), line: line ?? b.line })) }
        : s.k === "for"
          ? { ...s, list: f(s.list), where: s.where === undefined ? undefined : f(s.where), body: mapStmts(s.body, f, line), line: line ?? s.line }
          : { ...s, line: line ?? s.line },
  );

/** A sentence with something replaced outside its texts, and in the holes of its texts. */
function replaceIn(text: string, re: RegExp, value: (m: RegExpExecArray) => string, onProblem: () => void): string {
  const g = new RegExp(re.source, "g");
  const code = (part: string) => part.replace(g, (...m) => wrap(value(m as unknown as RegExpExecArray)));
  let out = "";
  let last = 0;
  for (const m of text.matchAll(STRING)) {
    out += code(text.slice(last, m.index));
    // A text's holes (`{…}`) and its described places (`<…>`) are read as sentences; the rest of a text is said as it is.
    out += m[0].replace(/\{([^{}]*)\}|<([^<>]*)>/g, (hole, curly: string | undefined, angle: string | undefined) => {
      const inner = curly ?? angle!;
      const whole = new RegExp(`^\\s*(?:${re.source})\\s*$`).exec(inner);
      if (!new RegExp(re.source).test(inner)) return hole;
      const v = value((whole ?? new RegExp(re.source).exec(inner)) as RegExpExecArray);
      // A text takes a text as it is, and a number or a name in its hole; a phrase with a text of its own cannot stand in a text.
      if (whole && /^"(?:[^"\\]|\\.)*"$/.test(v)) return v.slice(1, -1);
      if (/["{}<>]/.test(v)) return (onProblem(), hole);
      const filled = inner.replace(g, () => (whole ? v : wrap(v)));
      return curly !== undefined ? `{${filled}}` : `<${filled}>`;
    });
    last = m.index! + m[0].length;
  }
  return out + code(text.slice(last));
}

/** `page = 1, size = @n + 1`: the value of each param of a call, as written. */
function callArgs(text: string, params: string[]): { values: Map<string, string>; unknown?: string } {
  const values = new Map<string, string>();
  if (!text.trim()) return { values };
  // Where each `name =` starts, outside texts and parentheses.
  const marks: { name: string; at: number; from: number }[] = [];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === "\\") i++;
    } else if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    else if (depth === 0 && (i === 0 || /[\s,]/.test(text[i - 1]))) {
      const m = /^@?([a-z][A-Za-z0-9]*)\s*=(?!=)\s*/.exec(text.slice(i));
      if (m && (params.includes(m[1]) || !marks.length)) (marks.push({ name: m[1], at: i, from: i + m[0].length }), (i += m[0].length - 1));
    }
  }
  if (!marks.length || marks[0].at !== 0) return { values, unknown: text.trim().split(/\s*=/)[0] };
  marks.forEach((k, i) => values.set(k.name, text.slice(k.from, marks[i + 1]?.at ?? text.length).trim().replace(/(?:,|\s+and)$/, "").trim()));
  return { values, unknown: [...values.keys()].find((n) => !params.includes(n)) };
}

const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : (xs[0] ?? ""));
/** What a contract offers its user, in words, for a SEALED message. */
export function offers(comp: Component, only?: "operations"): string {
  const c = comp.contract;
  const ops = (c?.operations ?? []).map((o) => `\`${o.name}\``);
  if (only === "operations") return ops.length ? `it offers the operation${ops.length > 1 ? "s" : ""} ${list(ops)}` : "its contract has no operation that changes it";
  const parts = [
    ...(c?.provides.length ? [`the provided value${c.provides.length > 1 ? "s" : ""} ${list(c.provides.map((p) => `\`${p.name}\``))}`] : []),
    ...(ops.length ? [`the operation${ops.length > 1 ? "s" : ""} ${list(ops)}`] : []),
    ...(c?.events.length ? [`the event${c.events.length > 1 ? "s" : ""} ${list(c.events.map((e) => `\`${e.name}\``))}`] : []),
  ];
  return parts.length ? `it offers ${list(parts)}` : "its contract offers nothing to read, call or hear";
}
const listed = (comp: Component) => (comp.contract?.elements ?? []).filter((e) => e.kind !== "slot").map((e) => `\`${e.name}\``);

/** The `use` elements of a screen (also those inside a `use`'s slot contents), by the name the user gives each. */
function usesOf(screen: Element[], byName: Map<string, Component>): Map<string, Component> {
  const out = new Map<string, Component>();
  const walk = (els: Element[]) => {
    for (const el of els) {
      const comp = el.kind === "use" ? byName.get(el.component!) : undefined;
      if (comp?.contract) out.set(el.name, comp);
      walk(el.children);
      for (const f of Object.values(el.fills ?? {})) walk(f);
    }
  };
  walk(screen);
  return out;
}

/**
 * Sealed: what a user (an app, or a component that uses another) writes about the components on its screen
 * reaches their contracts and nothing past them. Checked on the user's own text, before anything is inlined.
 * Returns the handlers that reach past a contract: they are left out, so one mistake is one error.
 */
function checkSealed(user: App, instances: Map<string, Component>, err: Err): Set<Handler> {
  const dropped = new Set<Handler>();
  if (!instances.size) return dropped;
  const said = new Set<string>();
  const sealed = (line: number, message: string) => {
    if (said.has(`${line}:${message}`)) return;
    said.add(`${line}:${message}`);
    err(line, "SEALED", message);
    // Said once: what is not there after expansion (a param) is not reported again as undeclared.
    const ref = /^`@([a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*)+)`/.exec(message)?.[1];
    if (ref) (user.reached ??= []).push(ref);
  };
  const split = (ref: string) => {
    const [inst, name] = ref.split(".");
    const comp = name !== undefined ? instances.get(inst) : undefined;
    return comp ? { inst, name, comp } : undefined;
  };
  const esc = (x: string) => x.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
  /** A sentence: `@pager.visible` reads a provided value; nothing else of the component stands in it. */
  const sentence = (text: string | undefined, line: number, step = false) => {
    if (!text) return;
    const call = step ? callOf(text) : undefined;
    const lone = [...text.matchAll(STRING)].flatMap((m) => [...m[0].matchAll(/\{\s*([a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*)+)\s*\}/g)].map((h) => h[1]));
    for (const ref of new Set([...refsIn(text), ...lone])) {
      const r = split(ref);
      if (!r) continue;
      const { contract } = r.comp;
      const at = `@${r.inst}.${r.name}`;
      if (call?.operation === `${r.inst}.${r.name}`) continue; // a call: linked below, where the operation is looked up
      // A call inside a longer sentence, and a `publish` of the component's event: one error each, where the steps are linked.
      if (step && new RegExp(`\\bcall\\s+${esc(at)}(?![\\w.])`).test(text)) continue;
      if (step && publishOf(text)?.event === `${r.inst}.${r.name}`) continue;
      const written = new RegExp(`(?:\\b(?:set|clear|increase|decrease|toggle)\\s+(?:the\\s+)?|(?:,|\\band)\\s+(?=\\S+\\s+to\\b))${esc(at)}(?![\\w.])|\\b(?:add|remove)\\b[^.;]*\\b(?:to|from)\\s+(?:the\\s+end\\s+of\\s+)?${esc(at)}(?![\\w.])`).test(text);
      if (contract!.operations.some((o) => o.name === r.name)) sealed(line, `\`${at}\`: \`${r.name}\` is an operation of \`${r.comp.name}\`; ask for it in a step of its own: \`step("call ${at}${contract!.operations.find((o) => o.name === r.name)!.params.length ? ` with ${contract!.operations.find((o) => o.name === r.name)!.params.map((p) => `${p.name} = …`).join(", ")}` : ""}")\``);
      else if (contract!.events.some((e) => e.name === r.name)) sealed(line, `\`${at}\`: \`${r.name}\` is an event of \`${r.comp.name}\`; react to it in a handler: \`on(event, ${r.inst}.${r.name}) { … }\`, where "its body" is what it carries`);
      else if (!contract!.provides.some((p) => p.name === r.name)) sealed(line, `\`${at}\`: \`${r.name}\` is not in the contract of \`${r.comp.name}\`; ${(r.comp.params ?? []).some((p) => p.name === r.name) ? `it is a param, given with \`set(${r.name}, …)\` in \`use(${r.inst}, ${r.comp.name})\`` : offers(r.comp, written ? "operations" : undefined)}`);
      else if (written) sealed(line, `\`${at}\` is a value \`${r.comp.name}\` provides: its user reads it and never changes it; ${offers(r.comp, "operations")}`);
    }
  };
  const elements = (els: Element[]) => {
    for (const el of els) {
      sentence(el.expr, el.line);
      sentence(el.visibleWhen, el.line);
      sentence(el.enabledWhen, el.line);
      for (const t of el.tones ?? []) sentence(t.when, t.line);
      if (el.from && split(`${el.from.list}.x`)) sentence(`@${el.from.list}`, el.line);
      for (const b of el.bindings ?? []) if (QN.test(b.value)) sentence(`@${b.value}`, b.line);
      // What a `use` fills is a slot of the contract.
      const comp = el.kind === "use" ? instances.get(el.name) : undefined;
      for (const slot of Object.keys(el.fills ?? {}))
        if (comp && !comp.contract!.elements.some((e) => e.kind === "slot" && e.name === slot) && comp.body && hasSlot(comp.body.screen, slot)) sealed(el.line, `\`fill(${slot})\`: \`${slot}\` is not a slot in the contract of \`${comp.name}\`${comp.contract!.elements.some((e) => e.kind === "slot") ? `; it lists ${list(comp.contract!.elements.filter((e) => e.kind === "slot").map((e) => `\`${e.name}\``))}` : "; its contract lists no slot"}`);
      elements(el.children);
      for (const f of Object.values(el.fills ?? {})) elements(f);
    }
  };
  elements(user.screen);
  for (const d of user.derive) sentence(d.sentence, d.line);
  user.rules.forEach((r, i) => sentence(r, user.ruleLines?.[i] ?? 1));
  for (const inv of user.invariants ?? []) sentence(inv.text, inv.line);
  for (const b of [...user.handlers, ...(user.operations ?? []), ...(user.jobs ?? [])]) b.steps.forEach((st, i) => sentence(st.replace(/^if\s+/, ""), b.stepLines?.[i] ?? b.line, true));
  // A handler: the user reacts to a component's events, never to what happens on its elements.
  for (const h of user.handlers) {
    const r = split(h.target);
    if (!r) continue;
    if (h.verb === "event" && r.comp.contract!.events.some((e) => e.name === r.name)) continue;
    dropped.add(h);
    if (h.verb === "event") sealed(h.line, `\`on(event, ${h.target})\`: \`${r.name}\` is not an event of \`${r.comp.name}\`${r.comp.contract!.events.length ? `; its contract has ${list(r.comp.contract!.events.map((e) => `\`${e.name}\``))}` : "; its contract has no event"}`);
    else sealed(h.line, `\`on(${h.verb}, ${h.target})\`: \`${r.name}\` is inside \`${r.comp.name}\`, and what happens there is the component's own; ${r.comp.contract!.events.length ? `react to its event${r.comp.contract!.events.length > 1 ? "s" : ""} instead: ${r.comp.contract!.events.map((e) => `\`on(event, ${r.inst}.${e.name})\``).join(", ")}` : "its contract has no event to react to"}`);
  }
  // An example drives and checks the elements the contract lists.
  const target = (name: string | undefined, line: number) => {
    const r = name ? split(name) : undefined;
    if (r && !r.comp.contract!.elements.some((e) => e.kind !== "slot" && e.name === r.name)) sealed(line, `\`${r.inst}.${r.name}\`: an example drives and checks the elements the contract of \`${r.comp.name}\` lists${listed(r.comp).length ? ` (${listed(r.comp).join(", ")})` : " (it lists none)"}, and \`${r.name}\` is not one of them`);
  };
  const rows = (r: RowRef | undefined, line: number) => {
    for (; r; r = r.parent) target(r.list, line);
  };
  for (const st of [...user.always, ...user.examples.flatMap((e) => e.steps)]) {
    if ("target" in st) target(st.target, st.line);
    if ("at" in st) rows(st.at, st.line);
    if (st.do === "see") (target(st.every, st.line), st.check.is === "num" && target(st.check.ref, st.line));
  }
  return dropped;
}
const hasSlot = (els: Element[], name: string): boolean => els.some((e) => (e.slot && e.name === name) || hasSlot(e.children, name));

export function expandUses(app: App, err: Err, warn: Err) {
  const byName = new Map(app.components.map((c) => [c.name, c]));
  const used = new Set<string>();
  const links: Links = { ops: new Map(), events: new Map(), owner: new Map(), instances: new Map() };
  // Sealed: the app's own text, and the body of every component that uses another.
  const reaching = checkSealed(app, usesOf(app.screen, byName), err);
  if (reaching.size) app.handlers = app.handlers.filter((h) => !reaching.has(h));
  for (const c of app.components) {
    if (!c.body) continue;
    const inner = checkSealed(c.body, usesOf(c.body.screen, byName), err);
    if (inner.size) c.body = { ...c.body, handlers: c.body.handlers.filter((h) => !inner.has(h)) };
    if (c.body.reached) app.reached = [...(app.reached ?? []), ...c.body.reached];
  }
  const expand = (els: Element[], depth: number): Element[] =>
    els.map((el) => {
      if (el.kind === "use") {
        const comp = byName.get(el.component!);
        if (!comp) {
          err(el.line, "UNKNOWN_NAME", `no component \`${el.component}\`; declare or import it`);
          return { ...el, kind: "section", children: [] };
        }
        if (!comp.body) {
          err(el.line, "BAD_BINDING", `component ${comp.name} has only a look; show an element \`as = ${comp.name}\` instead of \`use\``);
          return { ...el, kind: "section", children: [] };
        }
        if (depth > 8) {
          err(el.line, "BAD_BINDING", "components use each other too deeply (a cycle?)");
          return { ...el, kind: "section", children: [] };
        }
        used.add(comp.name);
        const section = instantiate(app, comp, el, err, links);
        section.children = expand(section.children, depth + 1);
        return section;
      }
      if (el.children.length) return { ...el, children: expand(el.children, depth) };
      return el;
    });
  app.screen = expand(app.screen, 0);
  link(app, links, err, warn);
  return used;
}

/**
 * Calls and events, once every component is in place: `call @pager.goTo with page = 1` becomes the
 * operation's steps with "the given @page" as the call gives it, and `publish @pageChanged with @current`
 * becomes the steps of the user's `on(event, pager.pageChanged)` with "its body" as the step gives it.
 */
function link(app: App, links: Links, err: Err, warn: Err) {
  const { ops, events, owner, instances } = links;
  // The app's private operations: steps its handlers, endpoints, recurring work and other operations share. A
  // param is what the steps name as "the given @name". They are expanded where they are called, and gone after.
  const own = app.operations ?? [];
  delete app.operations;
  for (const o of own) {
    if (ops.has(o.name) || instances.has(o.name)) {
      err(o.line, "DUPLICATE", `\`operation(${o.name})\`: \`${o.name}\` is already the name of a component on this screen; give the operation a name of its own`);
      continue;
    }
    const names = [...new Set(o.steps.flatMap((st) => [...st.matchAll(/\bthe given @([a-z][A-Za-z0-9]*)/g)].map((m) => m[1])))];
    const place = (t: string) => t.replace(/\bthe given @([a-z][A-Za-z0-9]*)(?![\w.])/g, (all, p: string) => (names.includes(p) ? given(names.indexOf(p)) : all));
    ops.set(o.name, { key: o.name, inst: "", name: o.name, listed: false, params: names, line: o.line, body: mapStmts(o.body ?? o.steps.map((text, i): Stmt => ({ k: "step", text, line: o.stepLines?.[i] ?? o.line })), place) });
  }
  if (!instances.size && !own.length) return;
  const parent = (inst: string) => inst.split(".").slice(0, -1).join(".");
  const ownerOf = (h: Handler) => owner.get(h) ?? "";
  // The user's handlers for events: inlined where the event is published, so they are no handlers of the app.
  const heard = new Map<string, Handler>();
  app.handlers = app.handlers.filter((h) => {
    const ev = h.verb === "event" ? events.get(h.target) : undefined;
    if (!ev) return true;
    if (parent(ev.inst) !== ownerOf(h)) err(h.line, "SEALED", `\`on(event, ${h.target})\`: an event is heard by what uses the component, here ${parent(ev.inst) ? `\`${parent(ev.inst)}\`` : "the app"}`);
    else if (heard.has(h.target)) err(h.line, "DUPLICATE", `\`on(event, ${h.target})\` is declared twice`);
    else heard.set(h.target, h);
    return false;
  });
  // Which operations publish, through what they call and what the user's handlers for their events call.
  const publishing = new Set<string>();
  const publishes = (st: string, of: Set<string> = publishing) => {
    const p = publishOf(st);
    return (!!p && events.has(p.event)) || of.has(callOf(st)?.operation ?? "");
  };
  for (let grew = true; grew; ) {
    grew = false;
    for (const o of ops.values()) if (!publishing.has(o.key) && flattenBody(o.body).steps.some((st) => publishes(st))) (publishing.add(o.key), (grew = true));
  }
  const cyclic = new Set<string>();
  const called = new Set<string>();
  // Where a cycle closes: the operation (of a component of this spec) or the handler whose step leads back.
  const closes = (stack: string[], line: number) => {
    const top = stack[stack.length - 1] ?? "";
    const op = top.startsWith("call ") ? ops.get(top.slice(5)) : undefined;
    return op && !op.comp?.from ? op.line : top.startsWith("event ") ? (heard.get(top.slice(6))?.line ?? line) : line;
  };
  const inline = (stmts: Stmt[], user: string, stack: string[], what: string): Stmt[] =>
    stmts.flatMap((s): Stmt[] => {
      if (s.k === "if") return [{ k: "if", branches: s.branches.map((b) => ({ ...b, body: inline(b.body, user, stack, what) })) }];
      if (s.k === "for") return [{ ...s, body: inline(s.body, user, stack, what) }];
      if (s.k !== "step") return [s];
      const call = callOf(s.text);
      const op = call ? ops.get(call.operation) : undefined;
      if (call && !op && instances.has(call.operation.split(".").slice(0, -1).join("."))) {
        // An instance, but no operation of that name.
        const inst = call.operation.split(".").slice(0, -1).join(".");
        const comp = instances.get(inst)!;
        err(s.line, "SEALED", `\`call @${call.operation}\`: \`${comp.name}\` has no operation \`${call.operation.split(".").pop()}\`; ${offers(comp, "operations")}`);
        return [];
      }
      if (call && op) {
        called.add(op.key);
        if (op.inst !== user && !(op.listed && parent(op.inst) === user)) {
          err(s.line, "SEALED", !op.comp ? `\`call @${op.key}\`: \`${op.name}\` is a private operation of the app: only the app's own handlers, endpoints and operations call it, never a component` : `\`call @${op.key}\`: \`${op.name}\` is ${op.listed ? `an operation of \`${op.comp.name}\`, which only what uses that component can call` : `not in the contract of \`${op.comp.name}\`: it is the component's own operation; ${offers(op.comp, "operations")}`}`);
          return [];
        }
        if (stack.includes(`call ${op.key}`)) {
          if (!cyclic.has(op.key)) err(closes(stack, s.line), "CYCLE", `\`call @${op.key}\` calls itself again (${[...stack.slice(stack.indexOf(`call ${op.key}`)), `call ${op.key}`].map((x) => x.replace(/^call /, "@").replace(/^event /, "on event ")).join(" → ")}): an operation is done at once, so a cycle of calls never ends`);
          cyclic.add(op.key);
          return [];
        }
        const { values, unknown } = callArgs(call.args, op.params);
        if (unknown !== undefined) {
          err(s.line, "UNKNOWN_NAME", `\`call @${op.key}\`: \`${op.name}\` has no param \`${unknown}\`${op.params.length ? ` (${op.params.join(", ")})` : " (it takes none)"}; a call reads \`call @${op.key}${op.params.length ? ` with ${op.params.map((p) => `${p} = …`).join(", ")}` : ""}\``);
          return [];
        }
        const missing = op.params.filter((p) => !values.has(p));
        if (missing.length) {
          err(s.line, "BAD_BINDING", `\`call @${op.key}\` needs ${list(missing.map((p) => `\`${p}\``))}: \`call @${op.key} with ${op.params.map((p) => `${p} = …`).join(", ")}\``);
          return [];
        }
        const body = mapStmts(op.body, (t) => replaceIn(t, GIVEN, (m) => values.get(op.params[Number(m[1])])!, () => err(s.line, "STEP", `\`call @${op.key}\`: this value stands in a text of the operation, where only a text, a number or a name can stand`)), s.line);
        return inline(body, op.inst, [...stack, `call ${op.key}`], what);
      }
      const pub = publishOf(s.text);
      const ev = pub ? events.get(pub.event) : undefined;
      if (pub && ev) {
        if (ev.inst !== user) {
          err(s.line, "SEALED", `\`publish @${pub.event}\`: an event is announced by the component it belongs to (\`${ev.comp.name}\`)`);
          return [];
        }
        const h = heard.get(pub.event);
        if (!h) return []; // nobody listens
        if (stack.includes(`event ${pub.event}`)) {
          if (!cyclic.has(pub.event)) err(h.line, "CYCLE", `\`on(event, ${pub.event})\` leads to \`${pub.event}\` again (${[...stack.slice(stack.indexOf(`event ${pub.event}`)), `event ${pub.event}`].map((x) => x.replace(/^call /, "@").replace(/^event /, "on event ")).join(" → ")}): a cycle of calls and events never ends`);
          cyclic.add(pub.event);
          return [];
        }
        const body = mapStmts(h.body ?? h.steps.map((text, i): Stmt => ({ k: "step", text, line: h.stepLines?.[i] ?? h.line })), (t) => replaceIn(t, /\bits body\b/, () => pub.value, () => err(h.line, "STEP", `\`on(event, ${pub.event})\`: "its body" stands in a text, where this event's value cannot stand`)));
        return inline(body, ownerOf(h), [...stack, `event ${pub.event}`], what);
      }
      // A call inside a longer sentence: an operation is asked for in a step of its own.
      for (const m of s.text.matchAll(/\bcall\s+@([a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*)*)/g))
        if (ops.has(m[1])) {
          err(s.line, "STEP", `\`call @${m[1]}\` is a step of its own: \`step("call @${m[1]}${ops.get(m[1])!.params.length ? ` with ${ops.get(m[1])!.params.map((p) => `${p} = …`).join(", ")}` : ""}")\`, and nothing else in that sentence`);
          return [];
        }
      return [s];
    });
  const bodyOf = (h: Handler): Stmt[] => h.body ?? h.steps.map((text, i): Stmt => ({ k: "step", text, line: h.stepLines?.[i] ?? h.line }));
  // An event is announced when its handler is done: what the user writes after a call that publishes would run after it.
  for (const h of [...app.handlers, ...heard.values()]) if (!owner.has(h)) checkPublishLast(bodyOf(h), (st) => publishes(st), err, `\`on(${h.verb}${h.target ? `, ${h.target}` : ""})\``);
  for (const h of app.handlers) {
    const uses = h.steps.some((st) => /^(?:call|publish)\s+@/.test(st) || /\bcall\s+@/.test(st));
    if (!uses) continue;
    const what = `on(${h.verb}${h.target ? `, ${h.target}` : ""})`;
    const body = inline(bodyOf(h), ownerOf(h), [], what);
    const { steps, lines } = flattenBody(body);
    Object.assign(h, { body, steps, stepLines: lines });
  }
  // Endpoints and recurring work call the app's private operations too.
  if (own.length)
    for (const b of [...(app.endpoints ?? []).map((e) => ({ at: e, what: `endpoint(${e.name})` })), ...(app.jobs ?? []).map((j) => ({ at: j, what: `every(${j.name.slice(5)})` }))]) {
      if (!b.at.steps.some((st) => /\bcall\s+@/.test(st))) continue;
      const body = inline(b.at.body ?? b.at.steps.map((text, i): Stmt => ({ k: "step", text, line: b.at.stepLines?.[i] ?? b.at.line })), "", [], b.what);
      const { steps, lines } = flattenBody(body);
      Object.assign(b.at, { body, steps, stepLines: lines });
    }
  // An operation nobody calls is in no build: said on its line (and its own calls are still read, for a cycle).
  for (const o of own) {
    const op = ops.get(o.name);
    if (!op || op.inst !== "" || called.has(o.name)) continue;
    inline(op.body, "", [`call ${o.name}`], `operation(${o.name})`);
    if (!cyclic.has(o.name)) warn(o.line, "UNUSED", `\`operation(${o.name})\` is never called: a handler, an endpoint or another operation asks for it with \`step("call @${o.name}${op.params.length ? ` with ${op.params.map((p) => `${p} = …`).join(", ")}` : ""}")\``);
  }
}

function instantiate(app: App, comp: Component, use: Element, err: Err, links: Links): Element {
  const inst = use.name;
  const body = comp.body!;
  const locals = localNames(body);
  // Its operations and its events are its names too: `call @goTo` is `call @pager.goTo` in the app.
  for (const o of body.operations ?? []) locals.add(o.name);
  for (const e of comp.contract?.events ?? []) locals.add(e.name);
  const params = new Map((comp.params ?? []).map((p) => [p.name, p]));
  const values = new Map<string, string>();
  for (const b of use.bindings ?? []) {
    if (!params.has(b.name)) err(b.line, "UNKNOWN_NAME", `component ${comp.name} has no param \`${b.name}\` (${[...params.keys()].join(", ") || "none"})`);
    else values.set(b.name, b.value);
  }
  for (const p of params.values()) {
    if (!values.has(p.name)) {
      if (p.default !== undefined) values.set(p.name, p.default);
      else err(use.line, "BAD_BINDING", `\`use(${inst}, ${comp.name})\` needs a value for \`${p.name}\`${p.doc ? ` (${p.doc})` : ""}`);
    }
  }
  // 1.1: typed params. A param bound to a state or derived value of the app must have its type;
  // a type parameter (`component Table of T`) is what the first binding that mentions it says.
  const typeArgs = new Map<string, string>();
  let broken = false; // a binding of the wrong type: the instance is left empty (one error, not its echoes)
  const typeOfName = (n: string): Type | undefined => app.state.find((f) => f.name === n)?.type ?? app.derive.find((d) => d.name === n)?.type;
  for (const p of params.values()) {
    if (!p.type) continue;
    const b = (use.bindings ?? []).find((x) => x.name === p.name);
    const v = values.get(p.name);
    if (!b || v === undefined || !QN.test(v)) continue;
    const t = typeOfName(v);
    if (!t) continue; // a type the expansion cannot see yet: the checker reads the expanded sentences
    const said = lineType(t);
    const holes: string[] = [];
    const re = new RegExp(`^${p.type.replace(/[.*+?^$()|[\]\\]/g, "\\$&").split(/\b/).map((w) => ((comp.typeParams ?? []).includes(w) ? (holes.push(w), "([A-Z][A-Za-z0-9]*)") : w)).join("")}$`);
    const m = said.match(re);
    const known = holes.map((h, i) => [h, m?.[i + 1]] as const);
    if (!m || known.some(([h, x]) => typeArgs.has(h) && typeArgs.get(h) !== x)) {
      const want = p.type.split(/\b/).map((w) => typeArgs.get(w) ?? w).join("");
      err(b.line, "TYPE", `\`set(${p.name}, ${v})\`: ${comp.name}'s \`${p.name}\` is ${want}, but \`${v}\` is ${said}`);
      broken = true;
      continue;
    }
    for (const [h, x] of known) typeArgs.set(h, x!);
  }
  // A type parameter nothing told (a param set to a value whose type is not written down) is an error only
  // where the body needs it: for the rows of a list, or the type of its state or of a derived value.
  const mentions = (t: Type, tp: string): boolean => (t.k === "Named" ? t.name === tp : "of" in t && !!t.of && mentions(t.of, tp));
  const rowsOf = (els: Element[], tp: string): boolean => els.some((e) => e.of === tp || rowsOf(e.children, tp));
  const needs = (tp: string) => rowsOf(body.screen, tp) || body.state.some((f) => mentions(f.type, tp)) || body.derive.some((d) => d.type && mentions(d.type, tp));
  for (const tp of comp.typeParams ?? []) if (!typeArgs.has(tp) && needs(tp) && !broken && (broken = true)) err(use.line, "BAD_BINDING", `\`use(${inst}, ${comp.name})\` cannot tell what \`${tp}\` is: set a typed param to a state or derived value (\`set(${(comp.params ?? []).find((p) => p.type?.split(/\b/).includes(tp))?.name ?? "…"}, …)\`)`);
  const subT = (t: Type): Type => (t.k === "Named" && typeArgs.has(t.name) ? { k: "Named", name: typeArgs.get(t.name)! } : "of" in t && t.of ? ({ ...t, of: subT(t.of) } as Type) : t);
  // 1.1: slots. The content a `use` gives each slot is the app's own: its names, handlers and look.
  const slotNames = new Set<string>();
  const findSlots = (els: Element[]) => els.forEach((e) => (e.slot ? slotNames.add(e.name) : undefined, findSlots(e.children)));
  findSlots(body.screen);
  for (const name of Object.keys(use.fills ?? {})) if (!slotNames.has(name)) err(use.line, "UNKNOWN_NAME", `component ${comp.name} has no slot \`${name}\`${slotNames.size ? ` (${[...slotNames].join(", ")})` : ""}`);

  if (broken) return { kind: "section", name: inst, children: [], line: use.line };
  const q = (name: string) => `${inst}.${name}`;
  // Rewrite anchors inside braces: locals get the instance prefix, params their value.
  const rw = (text: string | undefined): string | undefined =>
    text?.replace(/\{([^{}]*)\}/g, (_, inner: string) => {
      // A param bound to a literal reads as plain text: "divided by {size}" → "divided by 5".
      const whole = inner.trim();
      if (values.has(whole) && !QN.test(values.get(whole)!)) return values.get(whole)!.replace(/^"(.*)"$/, "$1");
      const out = inner.replace(/(?<![\w.])([a-z][A-Za-z0-9]*)(?![\w])/g, (w: string) => {
        if (locals.has(w)) return q(w);
        if (values.has(w)) {
          const v = values.get(w)!;
          return QN.test(v) || /^-?\d+(\.\d+)?$/.test(v) ? v : v.replace(/^"(.*)"$/, "$1");
        }
        return w;
      });
      return `{${out}}`;
    });
  // And `@name` references: `@page` → `@pager.page`, `@items` → `@sorted`, `@size` → `5`.
  const rwBraces = rw;
  const rwAll = (text: string | undefined): string | undefined =>
    text === undefined
      ? undefined
      : mapRefs(rwBraces(text)!, (n) => {
          // Its own name, also where a sentence reads on from it (`@current.subject`, `@inner.visible`).
          if (locals.has(n) || (n.includes(".") && locals.has(n.split(".")[0]) && !values.has(n.split(".")[0]))) return "@" + q(n);
          if (values.has(n)) {
            const v = values.get(n)!;
            return QN.test(v) ? "@" + v : v.replace(/^"(.*)"$/, "$1");
          }
          return "@" + n;
        });
  const renameRef = (name: string) => (locals.has(name) || (name.includes(".") && locals.has(name.split(".")[0]) && !values.has(name.split(".")[0])) ? q(name) : values.has(name) && QN.test(values.get(name)!) ? values.get(name)! : name);

  for (const f of body.state) app.state.push({ ...f, name: q(f.name), type: subT(f.type) });
  for (const d of body.derive) app.derive.push({ ...d, name: q(d.name), sentence: rwAll(d.sentence)!, ...(d.type ? { type: subT(d.type) } : {}) });
  links.instances.set(inst, comp);
  for (const e of comp.contract?.events ?? []) links.events.set(q(e.name), { inst, comp, name: e.name });
  for (const o of body.operations ?? []) {
    // "the given @page" is a place the call fills; everything else in its steps is the component's own.
    const declared = comp.contract?.operations.find((x) => x.name === o.name);
    const names = declared ? declared.params.map((p) => p.name) : [...new Set(o.steps.flatMap((st) => [...st.matchAll(/\bthe given @([a-z][A-Za-z0-9]*)/g)].map((m) => m[1])))];
    const place = (t: string) => t.replace(/\bthe given @([a-z][A-Za-z0-9]*)(?![\w.])/g, (all, p: string) => (names.includes(p) ? given(names.indexOf(p)) : all));
    links.ops.set(q(o.name), { key: q(o.name), inst, comp, name: o.name, listed: !!declared, params: names, line: o.line, body: mapStmts(o.body, (t) => rwAll(place(t))!) });
  }
  body.rules.forEach((r, i) => {
    // Keep rules and their lines side by side (an app's own rules may have none recorded).
    app.ruleLines = [...(app.ruleLines ?? app.rules.map(() => 1)), body.ruleLines?.[i] ?? comp.line];
    if (app.ruleBy || body.ruleBy) app.ruleBy = [...(app.ruleBy ?? app.rules.map(() => "human" as const)), body.ruleBy?.[i] ?? "human"];
    app.rules.push(`(${inst}) ${rwAll(r)}`);
  });
  for (const h of body.handlers) {
    const handler: Handler = { ...h, target: h.verb === "tick" ? "" : renameRef(h.target), steps: h.steps.map((s) => rwAll(s)!), body: h.body && mapStmts(h.body, (t) => rwAll(t)!) };
    links.owner.set(handler, inst);
    app.handlers.push(handler);
  }
  for (const a of body.always) {
    const step = { ...a, target: renameRef((a as { target: string }).target) } as Step;
    if (step.do === "see" && step.check.is === "rows" && step.check.countParam) {
      const v = values.get(step.check.countParam);
      if (v === undefined || !/^\d+$/.test(v)) err(use.line, "BAD_BINDING", `\`${step.check.countParam}\` must be a whole number here (used in \`always\` of ${comp.name})`);
      step.check = { ...step.check, count: Number(v), countParam: undefined };
    }
    app.always.push(step);
  }
  // `- sentence` lines (one-moment rules and change rules): the component's names renamed, as in its steps.
  for (const inv of body.invariants ?? []) (app.invariants ??= []).push({ text: rwAll(inv.text)!, line: inv.line });

  const renameEls = (els: Element[], inRow: boolean): Element[] =>
    els.flatMap((el): Element[] => {
      if (!el.slot) return [renamed(el, inRow)];
      const fill = use.fills?.[el.name];
      if (fill) return fill; // the app's elements, as the app wrote them
      if (el.children.length) return renameEls(el.children, inRow); // the slot's own content
      err(use.line, "BAD_BINDING", `\`use(${inst}, ${comp.name})\` needs the content of slot \`${el.name}\`${el.note ? ` (${el.note})` : ""}: \`fill(${el.name}) { … }\``);
      return [];
    });
  const renamed = (el: Element, inRow: boolean): Element => ({
      ...el,
      name: el.kind === "heading" || inRow ? el.name : q(el.name),
      part: el.kind === "heading" ? undefined : el.name, // its name in the component: the theme's handle
      label: el.label,
      expr: rwAll(el.expr),
      visibleWhen: rwAll(el.visibleWhen),
      enabledWhen: rwAll(el.enabledWhen),
      tones: el.tones?.map((t) => ({ ...t, when: rwAll(t.when) })),
      look: rwAll(el.look),
      from: el.from ? { list: renameRef(el.from.list), field: el.from.field } : undefined,
      bindings: el.bindings?.map((b) => ({ ...b, value: rwAll(b.value)! })),
      of: el.of && typeArgs.has(el.of) ? typeArgs.get(el.of) : el.of,
      children: renameEls(el.children, inRow || el.kind === "list"),
    });

  return {
    kind: "section",
    name: inst,
    as: comp.look || comp.base ? comp.name : undefined,
    instanceOf: comp.name,
    visibleWhen: use.visibleWhen, // the app's condition: not rewritten
    look: use.look,
    children: renameEls(body.screen, false),
    line: use.line,
  };
}
