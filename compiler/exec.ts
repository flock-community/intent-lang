// Runs examples and action traces against a compiled build. Target-agnostic: every target
// exposes the same Node observations and accepts the same Wire events.
// Used in-process via `runJobs`, and as a child process (`node exec.ts <dir> <target> <jobs.json>`)
// so a hanging build can be killed.
import { run } from "./proc.ts";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { agreement, heldAnswer, keyFor, outgoing, persist, refused, rejectedAnswer, type Answer, type CallDesc, type CallOut, type Outgoing } from "../runtime/ts/calls.ts";
import { keep, memory } from "../runtime/ts/outbox.ts";
import { fromWire, type TypeDesc } from "../runtime/ts/api.ts";
import { addMinutes } from "../runtime/ts/fmt.ts";
import { clockAt } from "../runtime/ts/clock.ts";
import { literalJson } from "./api.ts";
import { varyOther } from "./fuzz.ts";
import { screenMatch } from "./parse.ts";
import { targetModule } from "./targets/index.ts";
import type { Session } from "./targets/target.ts";
import type { Target } from "./gen.ts";
import { difference, stable } from "./diff.ts";
import { duplicateKey, harnessKey } from "./keys.ts";
import { coveredKeys, loadChanges, type ChangeBroken, type ChangeWatch } from "./changes.ts";
import { canonicalValues, drawer, literalOf, loadDrawTable, providerDrawTables, routed, splitLiterals, steerSteps, type Drawer } from "./drawer.ts";
import { sha256 } from "../runtime/ts/platform/std.crypto.ts";
import { actingAs, type ActsAs } from "../runtime/ts/access.ts";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Check, Example, RowRef, Step } from "./ast.ts";

export type Obs = any; // Ui Node as JSON

/** Rule mutation (compiler/mutate.ts): a mutant of a provider's access plan, per alias, for the sessions opened in this process. */
let providerPlans: Record<string, import("../runtime/ts/access.ts").Plan> | undefined;
export const useProviderPlans = (p?: Record<string, import("../runtime/ts/access.ts").Plan>) => void (providerPlans = p);

/** Another client's call in a test, made as a caller (\`call desk.solveTicket as "Sam"\`): with their key in the provider. */
export type Acting = CallOut & { as?: string };

export interface Action {
  on: "click" | "toggle" | "input" | "choose" | "tick" | "other" | "restart" | "steer" | "open" | "back" | "size" | "random" | "dismiss";
  target: string; // element name ("" for tick; the endpoint for another client's call)
  call?: Acting; // on "other": another client calls the provider (as a caller, when the example says so)
  ms?: number; // on "tick" from a `wait`: how far the clock moves
  list?: string;
  row?: number; // 1-based
  rowWith?: string; // or: the first row showing this text
  outer?: RowAt; // a row inside a row: the row of the outer list it is in (list, row and rowWith are the inner row's)
  text?: string;
  value?: string; // on "random": the values as a step writes them (`"308122", "555001"`), `keep` / `reverse` for a shuffle, the pick
  pick?: number; // choose the (pick mod n)-th option: for selects whose options come from the model
  times?: number;
}

/** One level of rows: a list, and its row by position or by what it shows. */
export interface RowAt {
  list: string;
  row?: number;
  rowWith?: string;
}

/** The rows an action is in, outermost first (none for an element outside lists). */
export const rowsOf = (a: { list?: string; row?: number; rowWith?: string; outer?: RowAt }): RowAt[] => (a.list ? [...(a.outer ? [a.outer] : []), { list: a.list, row: a.row, rowWith: a.rowWith }] : []);

export type Job =
  | { kind: "example"; example: Example; always?: Step[] }
  | { kind: "trace"; actions: Action[]; always?: Step[] }
  | { kind: "explore"; prefix: Action[]; length: number; seed: number; pools: Record<string, string[]>; pool: string[]; ticks: number[]; others?: Action[]; waits?: number[]; restarts?: boolean; sizes?: string[]; steers?: string[]; paths?: string[]; always?: Step[] };

/** The first broken `always` check in a session: after `actions`, `check` failed on `screen`. */
export interface Violation {
  line: number;
  message: string;
  restart?: boolean; // not an \`always\` rule: stored state that did not survive a restart
  ambiguous?: boolean; // not a broken rule: the sentence is read two ways (the probe disagrees)
  actions: Action[];
  screen: string;
}

export interface ExploreResult {
  actions: Action[];
  violation?: Violation;
  error?: string;
  made?: Record<number, string[]>; // per transition rule (its line), the changes the session made
}

export interface ExampleResult {
  name: string;
  pass: boolean;
  failure?: { line: number; message: string; screen: string };
}

export interface TraceResult {
  steps: string[]; // canonical observation after each action, or "-" when the action was unavailable
  violation?: Violation;
  error?: string;
  made?: Record<number, string[]>; // per transition rule (its line), the changes the session made
}

/** Invariants only apply to what is on the screen: a check on an absent element is skipped. */
function brokenInvariant(obs: Obs, always: Step[] | undefined, actions: Action[]): Violation | undefined {
  // A sentence in `always` over the data (checked by openSession).
  if (obs?.dataViolation) return { line: obs.dataViolation.line, message: obs.dataViolation.message, restart: obs.dataViolation.restart, actions: [...actions], screen: `${describe(obs)}\n\nThe app's data (from data(model)):\n${JSON.stringify(obs.dataViolation.data, null, 1).slice(0, 2500)}` };
  // The sentence is read two ways (the probe disagrees): not a broken rule, an imprecise sentence.
  if (obs?.dataAmbiguity) return { line: obs.dataAmbiguity.line, message: obs.dataAmbiguity.message, ambiguous: true, actions: [...actions], screen: describe(obs) };
  for (const s of always ?? []) {
    if (s.do !== "see") continue;
    if (!s.every && s.check.is !== "hidden" && s.check.is !== "shown" && "missing" in locate(obs, s.target)) continue;
    const msg = checkSee(obs, s, true);
    if (msg) return { line: s.line, message: msg, actions: [...actions], screen: describe(obs) };
  }
}


/**
 * Apps that make calls (\`providers.json\` in the build): after every event, the calls it made are
 * answered by the real provider (its test client, fresh per session), in order, until nothing is
 * pending. The screen after a step is the settled screen. Each observation also lists the calls
 * made since the previous one, so two builds that call differently are different apps.
 */
/**
 * A session, plus the checks over the app's data (`- sentence` lines in `always`, invariants.mjs):
 * after every observation they run on the app's data, and a sentence that does not hold is marked
 * on the observation, where the `always` handling picks it up.
 */
async function openSession(dir: string, target: string, run: { name: string; edges?: () => number } = { name: "" }): Promise<Session & { watch?: ChangeWatch; drawer?: Drawer }> {
  // Change rules (changes.json): checked on every event the app handles, below the provider's settling.
  const watch = await loadChanges(dir);
  const box: { broken?: ChangeBroken & { event: string } } = {};
  // Draws (draws.json): every event gets its seed from the run and its number, and the run's steering.
  const sites = loadDrawTable(dir);
  const draws = Object.keys(sites).length ? drawer(sites, run.name, run.edges) : undefined;
  // A provider that draws gets its own draws per request, seeded from the run and its alias; the
  // example steers them as it steers the screen's (\`steer random BookingCode = …\`).
  const theirs = Object.fromEntries(Object.entries(providerDrawTables(dir)).map(([alias, t]) => [alias, { drawer: drawer(t, `${run.name}|${alias}`, run.edges), sites: t }]));
  const all = routed(draws, sites, theirs);
  const providerDraws = Object.fromEntries(Object.entries(theirs).map(([alias, p]) => [alias, p.drawer]));
  const session = { ...(await changed(box, await keyed(dir, await restartable(dir, await navigable(dir, await openSessionInner(dir, target, watch ? { watch, box } : undefined, draws, providerDraws, all)))))), watch, drawer: all };
  if (!existsSync(join(dir, "invariants.mjs")) || !existsSync(join(dir, "invariants.json"))) return session;
  const loadChecks = async (file: string) => ((await import(pathToFileURL(join(dir, file)).href + `?t=${Date.now()}`)).invariants ?? []) as { line: number; holds: (d: unknown, c: unknown) => boolean }[];
  const checks = await loadChecks("invariants.mjs");
  const probes = existsSync(join(dir, "invariants-probe.mjs")) ? await loadChecks("invariants-probe.mjs") : undefined;
  const texts: { line: number; text: string }[] = JSON.parse(readFileSync(join(dir, "invariants.json"), "utf8"));
  return {
    ...session,
    observe: async () => {
      const obs = await session.observe();
      if (obs?.dataViolation) return obs; // a change rule broken by an event of this step: reported first
      const data = await session.data?.();
      const clock = (await session.clock?.()) ?? clockAt("2026-01-05T09:00");
      let ambiguity: { line: number; message: string } | undefined;
      for (const [i, check] of checks.entries()) {
        const holds = (c: { holds: (d: unknown, c: unknown) => boolean } | undefined) => {
          try {
            return !!c!.holds(data, clock);
          } catch {
            return false;
          }
        };
        const a = holds(check);
        const b = probes ? holds(probes[i]) : a;
        if (a !== b) {
          ambiguity ??= { line: check.line, message: `the check for "${texts[i].text}" is inconclusive: a second, independent reading disagrees (one holds, the other does not); make the sentence precise` };
          continue;
        }
        if (!a) return { ...obs, dataViolation: { line: check.line, message: `"${texts[i].text}" does not hold`, data } };
      }
      if (ambiguity) return { ...obs, dataAmbiguity: ambiguity };
      return obs;
    },
  };
}

/**
 * Change rules (v67): a rule about before and after is about one update, so it is checked on every
 * event the app handles (a click, each answer and event the provider settles, each tick, each \`on
 * open\`), not per settled step: a settled step could hide a transient break, or join a legal chain
 * (Open → Solved → Closed) into a pair the table does not list. \`Program.step\` is pure: the data
 * before and after each wire is the step's. A restart is not a step (stored state comes back as it
 * was, checked by \`restartable\`); a step that changes nothing passes (stuttering).
 */
function watching(session: Session, w: { watch: ChangeWatch; box: { broken?: ChangeBroken & { event: string } } }, clock: () => unknown): Session {
  if (!session.data) return session;
  return {
    ...session,
    send: async (wire) => {
      const on = (wire as { on?: string }).on;
      if (on === "restart" || w.box.broken) return session.send(wire);
      const before = await session.data!();
      await session.send(wire);
      const after = await session.data!();
      const b = w.watch.step(before, after, clock());
      const t = wire as { on?: string; target?: string; key?: string; keys?: string[] };
      if (b) w.box.broken = { ...b, event: `${t.on}${t.target ? ` ${t.target}` : ""}${t.keys?.length ? ` (rows ${t.keys.join(" / ")})` : t.key ? ` (row ${t.key})` : ""}` };
    },
  };
}

/** A broken change rule, marked on the next observation (where the \`always\` handling picks it up). */
async function changed(box: { broken?: ChangeBroken & { event: string } }, session: Session): Promise<Session> {
  return {
    ...session,
    observe: async () => {
      const obs = await session.observe();
      const b = box.broken;
      if (!b) return obs;
      box.broken = undefined;
      if (b.ambiguous) return obs?.dataAmbiguity ? obs : { ...obs, dataAmbiguity: { line: b.line, message: b.detail } };
      return { ...obs, dataViolation: { line: b.line, message: `"${b.text}" does not hold: ${b.detail} (at the event ${b.event})`, data: { before: b.before, after: b.after } } };
    },
  };
}

/**
 * The lists a reference points into (`keys.json` in the build): after every step their keys are
 * unique, like a primary key; the step that made two rows with one key fails with that step.
 */
async function keyed(dir: string, session: Session): Promise<Session> {
  if (!existsSync(join(dir, "keys.json"))) return session;
  const keys = JSON.parse(readFileSync(join(dir, "keys.json"), "utf8"));
  return {
    ...session,
    observe: async () => {
      const obs = await session.observe();
      if (obs?.dataViolation) return obs;
      const data = await session.data?.();
      const dup = duplicateKey(keys, data);
      return dup ? { ...obs, dataViolation: { ...dup, data } } : obs;
    },
  };
}

/**
 * Stored state (`stored.json` in the build): a `restart` saves the stored fields of the app's data,
 * starts the app again with them, and checks that they came back unchanged.
 */
async function restartable(dir: string, session: Session): Promise<Session> {
  if (!existsSync(join(dir, "stored.json"))) return session;
  const stored: { field: string; line: number }[] = JSON.parse(readFileSync(join(dir, "stored.json"), "utf8"));
  const pick = (d: any) => Object.fromEntries(stored.map((s) => [s.field, d?.[s.field]]));
  let lost: { line: number; message: string; data: unknown; restart: boolean } | undefined;
  return {
    ...session,
    send: async (w) => {
      if ((w as { on?: string }).on !== "restart") return session.send(w);
      const saved = pick(await session.data?.());
      await session.send({ ...w, saved });
      // With `on start`, it runs after the stored fields are put back and may change them: what came back is the data before it ran.
      const back = pick((await session.restored?.()) ?? (await session.data?.()));
      const wrong = stored.find((s) => stable(saved[s.field]) !== stable(back[s.field]));
      if (wrong) lost = { line: wrong.line, restart: true, message: `after a restart, stored \`${wrong.field}\` did not come back as it was saved: ${difference(saved[wrong.field], back[wrong.field])}`, data: { saved: saved[wrong.field], afterRestart: back[wrong.field] } };
    },
    observe: async () => {
      const obs = await session.observe();
      if (!lost) return obs;
      const v = lost;
      lost = undefined;
      return { ...obs, dataViolation: v };
    },
  };
}

/**
 * Several screens (`screens.json` in the build): the driver keeps the history, as a browser does.
 * The app starts at "/"; after every event it may ask for an address (`go to`) or to go back, and
 * the driver shows it (a `navigate` event, which is \`on open\`). `open "/…"` in an example arrives by
 * address, `go back` is the back button. Observations say which screen is shown and its address.
 */
async function navigable(dir: string, session: Session): Promise<Session> {
  if (!existsSync(join(dir, "screens.json"))) return session;
  const screens: { name: string; path: string }[] = JSON.parse(readFileSync(join(dir, "screens.json"), "utf8"));
  const history: string[] = [];
  const here = () => history[history.length - 1];
  const show = (path: string) => session.send({ on: "navigate", target: path });
  const follow = async () => {
    for (let n = 0; n < 10; n++) {
      const go = await session.nav?.();
      if (!go) return;
      if (go === "back") {
        if (history.length < 2) continue; // the first entry: going back does nothing
        history.pop();
      } else history.push(go);
      await show(here());
    }
    throw new Error("the screens do not settle: 10 addresses in a row");
  };
  history.push("/");
  await show("/");
  await follow();
  return {
    ...session,
    send: async (w) => {
      const wire = w as { on?: string; target?: string };
      if (wire.on === "open") {
        history.push(wire.target ?? "/");
        await show(here());
      } else if (wire.on === "back") {
        if (history.length > 1) {
          history.pop();
          await show(here());
        }
      } else {
        await session.send(w);
        // A restart starts the app again at the address it was at.
        if (wire.on === "restart") await show(here());
      }
      await follow();
    },
    observe: async () => ({ ...(await session.observe()), screen: (screens.find((s) => screenMatch(s.path, here())) ?? screens[0]).name, path: here() }),
  };
}

/** Every event the app gets carries its draws (the seed of this event, and the run's steering). */
const drawing = (session: Session, d?: Drawer): Session => (!d ? session : { ...session, send: (w) => session.send({ ...w, draw: d.next() }) });

async function openSessionInner(dir: string, target: string, changes?: { watch: ChangeWatch; box: { broken?: ChangeBroken & { event: string } } }, draws?: Drawer, providerDraws: Record<string, Drawer> = {}, all?: Drawer): Promise<Session> {
  // Apps that read the clock (clock.json): the driver owns it. It starts at `examples start at`,
  // moves with every tick and every `wait`, and comes with every event (and every call to a provider).
  const ownClock: { start: string; tickMs: number; sizes?: string[] } | undefined = existsSync(join(dir, "clock.json")) ? JSON.parse(readFileSync(join(dir, "clock.json"), "utf8")) : undefined;
  // A screen that does not read the clock, over a provider that does: the driver still keeps the
  // time (from the provider's \`examples start at\`), moved by \`wait\`, for the provider's requests only.
  const providerDirs: Record<string, string> = existsSync(join(dir, "providers.json")) ? JSON.parse(readFileSync(join(dir, "providers.json"), "utf8")).providers : {};
  const theirClock = Object.values(providerDirs).map((p) => (existsSync(join(p, "clock.json")) ? (JSON.parse(readFileSync(join(p, "clock.json"), "utf8")) as { start: string }) : undefined)).find(Boolean);
  const clockSpec: { start: string; tickMs: number; sizes?: string[] } | undefined = ownClock ?? (theirClock ? { start: theirClock.start, tickMs: 0 } : undefined);
  let elapsed = 0; // ms since the start
  // The size the host shows the app at (`sizes` in the spec): the first, until an example says `size …`.
  let size = clockSpec?.sizes?.[0];
  const clockNow = () => (clockSpec ? { ...clockAt(addMinutes(clockSpec.start, Math.floor(elapsed / 60000))), ...(size ? { size } : {}) } : undefined);
  const opened = drawing(await openRawSession(dir, target, ownClock ? clockNow() : undefined), draws);
  const inner = changes ? watching(opened, changes, () => clockNow() ?? clockAt("2026-01-05T09:00")) : opened;
  const raw: Session = !clockSpec
    ? inner
    : {
        ...inner,
        clock: async () => clockNow()!,
        send: async (w) => {
          const wire = w as { on?: string; ms?: number };
          // Only the provider reads the clock: time moves for it, and the screen gets its wires as they are.
          if (!ownClock) {
            if (wire.on === "wait") elapsed += wire.ms ?? 0;
            return inner.send(w);
          }
          if (wire.on === "wait") {
            // Time passes without an event: the screen is shown again at the new time.
            elapsed += wire.ms ?? 0;
            return inner.send({ on: "noop", target: "", clock: clockNow() });
          }
          if (wire.on === "tick") elapsed += clockSpec.tickMs;
          if (wire.on === "size") {
            // The host shows the app at another size: the screen is shown again.
            size = (w as { target: string }).target;
            return inner.send({ on: "noop", target: "", clock: clockNow() });
          }
          return inner.send({ ...w, clock: clockNow() });
        },
      };
  // `steer random …`: the next draws of that type take these values (the app never sees this step).
  const steerer = all ?? draws;
  const steered: Session = !steerer
    ? raw
    : {
        ...raw,
        send: async (w) => {
          const r = w as { on?: string; target?: string; value?: string };
          if (r.on === "random") return steerer.steer(r.target!, r.target === "shuffle" || r.target === "pick" ? [r.value!] : splitLiterals(r.value ?? ""));
          return raw.send(w);
        },
      };
  if (!existsSync(join(dir, "providers.json"))) return steered;
  const { endpoints, providers, events: eventTypes = {} } = JSON.parse(readFileSync(join(dir, "providers.json"), "utf8")) as { endpoints: CallDesc[]; providers: Record<string, string>; events?: Record<string, TypeDesc> };
  const clients: Record<string, { send: (m: string, p: string, q: Record<string, string>, b: unknown, h?: Record<string, string>, clock?: unknown, draw?: unknown) => any; stream?: (h: Record<string, string>, q: Record<string, string>) => number; hear?: (h: Record<string, string>, q: Record<string, string>, ev: { event: string; body: unknown }) => boolean; data?: () => unknown }> = {};
  // How another client in a test acts as a caller against each provider (\`call desk.solveTicket as "Sam"\`).
  const acting: Record<string, ActsAs | undefined> = Object.fromEntries(Object.entries(providers).map(([alias, pdir]) => [alias, existsSync(join(pdir, "acting.json")) ? JSON.parse(readFileSync(join(pdir, "acting.json"), "utf8")) : undefined]));
  // The client layers (\`through\` under \`uses\`), as the build composed them: calls and event streams go through them.
  const layers: { apply: (alias: string, req: Outgoing, config: Record<string, unknown> | undefined) => Outgoing } | undefined = existsSync(join(dir, "through.mjs")) ? await import(pathToFileURL(join(dir, "through.mjs")).href + `?t=${Date.now()}`) : undefined;
  for (const [alias, pdir] of Object.entries(providers)) clients[alias] = (await import(pathToFileURL(join(pdir, "test.mjs")).href + `?t=${Date.now()}`)).start(providerPlans?.[alias]);
  const log: string[] = [];
  // Faults the examples (\`steer tickets lose answer\`) and random sessions inject, per api, in order.
  const faults: Record<string, { kind: string; left: number }[]> = {};
  let made = 0; // idempotency keys in tests: one per call, the same for all its attempts
  // A call from this screen goes through its api's client layer and the runtime's rule for sending
  // again (persist: the same as in the browser); another client's call (\`mine = false\`) is sent once.
  const send = async (c: CallOut, mine = true): Promise<{ alias: string; answer: Answer; events: { event: string; body: unknown }[]; note: string }> => {
    const alias = c.endpoint.split(".")[0];
    const client = clients[alias];
    if (!client) throw new Error(`a call to ${c.endpoint}, but no provider for \`${alias}\` (add \`wire(${alias}, "…")\` to the app's \`examplesWith\` block)`);
    // Another client acting as a caller sends their key (anonymous: none).
    let acted: Record<string, string> = {};
    const as = (c as Acting).as;
    if (!mine && as) {
      const hdr = acting[alias] ? actingAs(acting[alias]!, as, client.data?.()) : undefined;
      if (!hdr) throw new Error(`no key belongs to ${as} in the provider of \`${alias}\``);
      acted = hdr;
    }
    const call = { ...c, headers: { ...(c.headers ?? {}), ...acted }, key: c.key ?? `${alias}-${++made}` };
    const h = outgoing(endpoints, call, mine && layers ? (a, req) => layers.apply(a, req, c.config) : undefined);
    const events: { event: string; body: unknown }[] = [];
    const notes: string[] = [];
    const deliver = () => {
      // The provider's request carries the example's clock and its own draws (steered by the example).
      const res = client.send(h.method, h.path, h.query, h.body, h.headers, clockNow(), providerDraws[alias]?.next());
      if (res.contractError) throw new Error(`the provider broke the contract: ${res.contractError}`);
      events.push(...(res.events ?? [])); // events travel on their own stream: they arrive even when the answer is lost
      return res;
    };
    const attempt = async (): Promise<Answer> => {
      const queue = mine ? faults[alias] : undefined;
      const f = queue?.[0];
      if (f && --f.left <= 0) queue!.shift();
      if (f?.kind === "lose request") return notes.push("request lost"), { endpoint: c.endpoint, status: 0, error: "no answer (request lost)" };
      if (f?.kind === "fail") return notes.push("503"), { endpoint: c.endpoint, status: 503, body: { error: "Service unavailable" } };
      // `slow`: the first attempt runs and holds the key, but is still busy when the client retries:
      // the client sends the same key again and gets the replayed answer (docs/design/effects.md).
      if (f?.kind === "slow") {
        const r = deliver();
        return notes.push(`${r.status}, still running`), { endpoint: c.endpoint, status: 409, error: "another attempt is in progress", inProgress: true };
      }
      let res = deliver();
      if (f?.kind === "duplicate") (res = deliver()), notes.push("delivered twice");
      if (f?.kind === "lose answer") return notes.push(`${res.status}, answer lost`), { endpoint: c.endpoint, status: 0, error: "no answer (answer lost)" };
      // `restart after effect`: the effect stands and the service restarts with its keys kept, so the
      // retry replays the answer; `expire keys`: the keys are gone, so the retry runs the endpoint again.
      if (f?.kind === "restart after effect") {
        // The service really starts again: only its stored fields and its remembered keys survive.
        const svc = client as { restart?: (saved: unknown) => void; data?: () => unknown };
        svc.restart?.(svc.data?.());
        return notes.push(`${res.status}, service restarted`), { endpoint: c.endpoint, status: 0, error: "no answer (service restarted)" };
      }
      if (f?.kind === "expire keys") {
        (client as { remembered?: { set: (k: unknown) => void } }).remembered?.set({});
        return notes.push(`${res.status}, keys expired`), { endpoint: c.endpoint, status: 0, error: "no answer (keys expired)" };
      }
      if (res.headers?.["idempotent-replayed"] === "true") notes.push("replayed");
      // A choice comes back by its wire name: the screen reads it in the spec's names, as in the browser.
      const answers = endpoints.find((e) => e.name === c.endpoint)?.answers;
      return { endpoint: c.endpoint, status: res.status, body: answers ? fromWire(res.body, answers[res.status]) : res.body };
    };
    const answer = mine ? await persist(endpoints.find((e) => e.name === c.endpoint), attempt) : await attempt();
    return { alias, answer, events, note: notes.length ? ` (${notes.join(", ")})` : "" };
  };
  // The events a call published go to the screen right after its answer, in the order published.
  const deliverEvents = async (alias: string, events: { event: string; body: unknown }[] | undefined) => {
    const made: CallOut[] = [];
    if (!events?.length) return made;
    // Only a stream the provider's layers let through gets events (a screen that is not signed in gets none).
    const config = (await raw.through?.())?.[alias];
    const req = layers ? layers.apply(alias, { method: "GET", path: "/events", query: {}, headers: {}, body: undefined }, config) : { headers: {} as Record<string, string>, query: {} as Record<string, string> };
    if (clients[alias].stream) {
      const status = clients[alias].stream!(req.headers, req.query);
      if (status !== 200) {
        log.push(`(event stream refused: ${status})`);
        return made;
      }
    }
    for (const ev of events) {
      // With an access block, each event goes only to a stream whose caller may hear it (per listener).
      if (clients[alias].hear && !clients[alias].hear!(req.headers, req.query, ev)) {
        log.push(`(event ${alias}.${ev.event} not for this screen's caller)`);
        continue;
      }
      log.push(`event ${alias}.${ev.event}`);
      await raw.send({ on: "event", target: `${alias}.${ev.event}`, event: { event: `${alias}.${ev.event}`, body: fromWire(ev.body, eventTypes[`${alias}.${ev.event}`]) } });
      made.push(...(await raw.calls!()));
    }
    return made;
  };
  // Test keys are counted (a replay is reproducible); an undo's key is what it undoes, as in the browser.
  const withKey = (c: CallOut): CallOut => (c.key ? c : { ...c, key: c.undo ? keyFor(c) : harnessKey(`${c.endpoint.split(".")[0]}-${++made}`) });
  // The agreement (`through std.actions`, runtime/ts/calls.ts), the same one the browser runs: a call
  // no permission covers is held, a rejection drops the calls held when it is given, and the
  // emergency stop answers at once. `now` is the test clock, so a permission's period can pass.
  const agreed = agreement(endpoints, keep("agreement", memory()));
  const nowMs = async (): Promise<number> => {
    const clock = await raw.clock?.();
    return clock?.now ? Date.parse(clock.now) : Date.now();
  };
  const settle = async (first: CallOut[] = []) => {
    const queue: CallOut[] = [...first, ...(await raw.calls!())].map(withKey);
    const now = await nowMs();
    for (let n = 0; queue.length; n++) {
      if (n >= 100) throw new Error("the calls do not settle: 100 answers in a row led to new calls");
      const c = withKey(queue.shift()!); // every call has its key before it is held or sent
      const decision = agreed.offer(c, c.config, now);
      if (decision === "hold") {
        log.push(`${c.endpoint} ${stable(c.args)} → held for approval`);
        // The screen learns it waits (`its status is held`), as in the browser.
        await raw.send({ on: "answer", target: c.endpoint, answer: heldAnswer(c) });
        queue.push(...(await raw.calls!()).map(withKey));
        continue;
      }
      if (decision === "stop") {
        log.push(`${c.endpoint} ${stable(c.args)} → stopped`);
        await raw.send({ on: "answer", target: c.endpoint, answer: { endpoint: c.endpoint, status: 0, error: refused(c.config)! } });
        queue.push(...(await raw.calls!()));
        continue;
      }
      const { alias, answer, events, note: why } = await send(c);
      log.push(`${c.endpoint} ${stable(c.args)} → ${answer.unknown ? "unknown" : answer.status}${why}`);
      await raw.send({ on: "answer", target: c.endpoint, answer });
      const made = await raw.calls!();
      queue.push(...(await deliverEvents(alias, events)), ...made);
    }
  };
  // After an update, the held calls a new rejection covers are dropped, and the ones a permission
  // now covers go out (with their original key). Released before the update's own calls are offered.
  const release = async () => {
    const config = ((await raw.through?.()) ?? {}) as Record<string, Record<string, unknown>>;
    const { send: out, dropped } = agreed.release((alias) => config[alias], await nowMs());
    for (const c of dropped) {
      log.push(`${c.endpoint} ${stable(c.args)} → rejected`);
      await raw.send({ on: "answer", target: c.endpoint, answer: rejectedAnswer(c) });
      await settle();
    }
    for (const c of out) {
      const { alias, answer, events, note: why } = await send(c);
      log.push(`${c.endpoint} ${stable(c.args)} → ${answer.unknown ? "unknown" : answer.status}${why} (approved)`);
      await raw.send({ on: "answer", target: c.endpoint, answer });
      await settle(await deliverEvents(alias, events));
    }
  };
  await settle();
  return {
    data: raw.data,
    clock: raw.clock,
    nav: raw.nav,
    observe: async () => {
      const obs = { ...(await raw.observe()), calls: [...log] };
      log.length = 0;
      return obs;
    },
    // Another client calls the provider (an example's \`call tickets.createTicket …\`): the screen sees only its events.
    send: async (w) => {
      const other = (w as { on?: string; call?: CallOut }).on === "other" ? (w as { call: CallOut }).call : undefined;
      if (other) {
        const { alias, answer, events } = await send(other, false);
        log.push(`(another client) ${other.endpoint} ${stable(other.args)} → ${answer.status}`);
        return settle(await deliverEvents(alias, events));
      }
      // \`steer random …\`: queued for the draws, not an event.
      if ((w as { on?: string }).on === "random") return steered.send(w);
      // \`wait\`: a provider's recurring work runs when the wait passes its time (start + k × its
      // interval, in time order), as in the api's own examples; what it publishes reaches the screen.
      const waited = (w as { on?: string; ms?: number }).on === "wait" ? ((w as { ms?: number }).ms ?? 0) : 0;
      if (waited && clockSpec) {
        const from = elapsed;
        const fires: { at: number; order: number; alias: string; name: string }[] = [];
        for (const [alias, pdir] of Object.entries(providers)) {
          const jobs: { name: string; every: number }[] = existsSync(join(pdir, "clock.json")) ? (JSON.parse(readFileSync(join(pdir, "clock.json"), "utf8")).jobs ?? []) : [];
          jobs.forEach((j, order) => {
            for (let at = (Math.floor(from / j.every) + 1) * j.every; at <= from + waited; at += j.every) fires.push({ at, order, alias, name: j.name });
          });
        }
        fires.sort((a, b) => a.at - b.at || a.order - b.order);
        const heard: { alias: string; events: { event: string; body: unknown }[] }[] = [];
        for (const f of fires) {
          const c = clients[f.alias] as { runJob?: (name: string, clock: unknown, draw?: unknown) => { event: string; body: unknown }[] };
          const events = c.runJob?.(f.name, clockAt(addMinutes(clockSpec.start, Math.floor(f.at / 60000))), providerDraws[f.alias]?.next()) ?? [];
          log.push(`(${f.alias} ${f.name})`);
          heard.push({ alias: f.alias, events });
        }
        await raw.send(w);
        for (const h of heard) await settle(await deliverEvents(h.alias, h.events));
        await release();
        await settle();
        return;
      }
      // \`steer <api> …\`: the next attempts to that api go wrong in this way.
      const steer = w as { on?: string; target?: string; value?: string; times?: number };
      if (steer.on === "steer") {
        (faults[steer.target!] ??= []).push({ kind: steer.value!, left: steer.value === "fail" ? (steer.times ?? 1) : 1 });
        log.push(`(steer ${steer.target} ${steer.value}${steer.value === "fail" ? ` ${steer.times ?? 1}` : ""})`);
        return;
      }
      await raw.send(w);
      await release();
      await settle();
    },
  };
}


/** A session on a compiled build, as its target opens it. */
const openRawSession = (dir: string, target: string, clock?: { now: string; today: string }): Promise<Session> => targetModule(target as Target).open(dir, clock);

// ---------------------------------------------------------------- observation helpers

type Found = { node: any; rowKey?: string; rowKeys?: string[] } | { missing: string };

function findIn(nodes: any[], name: string): any | undefined {
  for (const n of nodes) {
    if (n.n === name && n.k !== "section") return n;
    if (n.k === "section") {
      if (n.n === name) return n;
      const inner = findIn(n.c, name);
      if (inner) return inner;
    }
  }
}

function shows(nodes: any[], text: string): boolean {
  return nodes.some((n) => (n.k === "text" || n.k === "field" ? n.v === text : n.k === "button" || n.k === "checkbox" ? n.label === text : n.k === "section" ? shows(n.c, text) : false));
}

/**
 * An element on the screen, in the rows `levels` (outermost first): a walk down the path, outer list
 * → its row → the inner list in that row → its row. A row showing a text is matched by what its own
 * elements show, not its inner rows'. `rowKeys` are the rows' keys along the path.
 */
function locate(obs: Obs, name: string, levels: RowAt[] = []): Found {
  let nodes: any[] = obs.c;
  const keys: string[] = [];
  const where: string[] = [];
  for (const lv of levels) {
    const l = findIn(nodes, lv.list);
    const inRow = where.length ? ` in ${where[where.length - 1]}` : "";
    if (!l) return { missing: `list \`${lv.list}\` is not on the screen${inRow}` };
    const r = lv.rowWith !== undefined ? l.rows.find((r: any) => shows(r.c, lv.rowWith!)) : l.rows[lv.row! - 1];
    if (!r) return { missing: lv.rowWith !== undefined ? `list \`${lv.list}\`${inRow} has no row showing ${JSON.stringify(lv.rowWith)}` : `list \`${lv.list}\`${inRow} has no row ${lv.row} (it has ${l.rows.length})` };
    keys.push(String(r.key));
    where.push(`row ${lv.rowWith !== undefined ? `with ${JSON.stringify(lv.rowWith)}` : lv.row} of \`${lv.list}\``);
    nodes = r.c;
  }
  const node = findIn(nodes, name);
  if (!levels.length) return node ? { node } : { missing: `\`${name}\` is not on the screen` };
  return node ? { node, rowKey: keys[keys.length - 1], rowKeys: keys } : { missing: `${where[where.length - 1]} has no \`${name}\`` };
}

/** Every list with this name, also those inside rows (a list inside each row of another), with where each is. */
function listsNamed(nodes: any[], name: string, where = ""): { list: any; where: string }[] {
  const out: { list: any; where: string }[] = [];
  for (const n of nodes) {
    if (n.k === "list" && n.n === name) out.push({ list: n, where });
    if (n.k === "section") out.push(...listsNamed(n.c, name, where));
    if (n.k === "list") n.rows.forEach((r: any, i: number) => out.push(...listsNamed(r.c, name, `${where} in row ${i + 1} of \`${n.n}\``)));
  }
  return out;
}

/** Observation without row keys (internal) and with stable key order. */
export function canonical(obs: Obs): string {
  const strip = (v: any): any => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object") {
      const out: any = {};
      for (const k of Object.keys(v).sort()) if (k !== "key") out[k] = strip(v[k]);
      // "" is how a select shows "nothing chosen" (a placeholder), never one of its options.
      if (v.k === "select" && Array.isArray(out.options)) out.options = out.options.filter((o: string) => o !== "");
      return out;
    }
    return v;
  };
  return JSON.stringify(strip(obs));
}

/** Human-readable screen dump, used in repair prompts and divergence reports. */
export function describe(obs: Obs): string {
  if (!obs || !Array.isArray(obs.c)) return JSON.stringify(obs, null, 2); // an api response, not a screen
  const lines: string[] = [];
  const walk = (nodes: any[], ind: string) => {
    for (const n of nodes) {
      switch (n.k) {
        case "heading": lines.push(`${ind}heading "${n.v}"`); break;
        case "text": lines.push(`${ind}text ${n.n} = ${JSON.stringify(n.v)}`); break;
        case "field": lines.push(`${ind}field ${n.n} = ${JSON.stringify(n.v)}`); break;
        case "button": lines.push(`${ind}button ${n.n} "${n.label}"${n.enabled ? "" : " (disabled)"}`); break;
        case "checkbox": lines.push(`${ind}checkbox ${n.n} ${n.checked ? "[x]" : "[ ]"}`); break;
        case "progress": lines.push(`${ind}progress ${n.n} = ${n.v}`); break;
        case "select": lines.push(`${ind}select ${n.n} = ${n.v}`); break;
        case "section": lines.push(`${ind}section ${n.n}`); walk(n.c, ind + "  "); break;
        case "list":
          lines.push(`${ind}list ${n.n} (${n.rows.length} rows)`);
          n.rows.forEach((r: any, i: number) => {
            lines.push(`${ind}  row ${i + 1}:`);
            walk(r.c, ind + "    ");
          });
          break;
      }
    }
  };
  walk(obs.c, "");
  if (obs.calls?.length) lines.push("calls made and answered in this step:", ...obs.calls.map((c: string) => `  ${c}`));
  return lines.join("\n");
}

/** Resolve an abstract action against the current screen. Returns the wire event(s), or a reason it is unavailable. */
export function resolve(obs: Obs, a: Action): { wires: object[] } | { unavailable: string } {
  // A `wait` in an app without a clock tick only moves the clock on; with one, it ticks that often.
  if (a.on === "tick") return a.times === 0 && a.ms ? { wires: [{ on: "wait", target: "", ms: a.ms }] } : { wires: Array.from({ length: a.times ?? 1 }, () => ({ on: "tick", target: "" })) };
  if (a.on === "other") return { wires: [{ on: "other", call: a.call }] }; // handled by the session: another client calls the provider
  if (a.on === "restart") return { wires: [{ on: "restart", target: "" }] }; // handled by the session: saves, restarts, checks
  if (a.on === "size") return { wires: [{ on: "size", target: a.target }] }; // handled by the session: the host's size, with the clock
  if (a.on === "open" || a.on === "back") return { wires: [{ on: a.on, target: a.target }] }; // handled by the session: the history
  if (a.on === "steer") return { wires: [{ on: "steer", target: a.target, value: a.value, times: a.times }] }; // handled by the session: the next attempts to that api go wrong
  if (a.on === "random") return { wires: [{ on: "random", target: a.target, value: a.value }] }; // handled by the session: the next draws take these values
  // 1.1: Escape dismisses the dialog or drawer named, or else the last one open (the topmost).
  if (a.on === "dismiss") {
    const open: string[] = [];
    const walk = (ns: any[]) => ns?.forEach((n) => (n?.k === "section" && (n.as === "dialog" || n.as === "drawer") && open.push(n.n), n?.k === "section" && walk(n.c)));
    walk(obs?.c);
    const target = a.target || open[open.length - 1];
    if (!target || !open.includes(target)) return { unavailable: a.target ? `\`${a.target}\` is not an open dialog or drawer` : "no dialog or drawer is open" };
    return { wires: [{ on: "dismiss", target, key: "" }] };
  }
  const f = locate(obs, a.target, rowsOf(a));
  if ("missing" in f) return { unavailable: f.missing };
  const n = f.node;
  const want = ({ click: "button", toggle: "checkbox", input: "field", choose: "select" } as Record<string, string>)[a.on];
  if (n.k !== want) return { unavailable: `\`${a.target}\` is a ${n.k}, not a ${want}` };
  if (a.on === "click" && !n.enabled) return { unavailable: `button \`${a.target}\` is disabled` };
  let value = a.value;
  if (a.on === "choose" && a.pick !== undefined) {
    if (!n.options.length) return { unavailable: `\`${a.target}\` has no options` };
    value = n.options[a.pick % n.options.length];
  }
  if (a.on === "choose" && !n.options.includes(value)) return { unavailable: `\`${value}\` is not an option` };
  // The wire target is the list path (`tasks.items.removeItem`); a row inside a row carries its path of keys.
  const target = [...rowsOf(a).map((x) => x.list), a.target].join(".");
  const keys = (f.rowKeys?.length ?? 0) > 1 ? { keys: f.rowKeys } : {};
  return { wires: [{ on: a.on, target, key: f.rowKey ?? "", ...keys, text: a.text ?? "", value: value ?? "" }] };
}

/** A random fault on the way to an api: what random sessions steer. */
export function steerAction(api: string, rnd: () => number): Action {
  const kinds = ["lose request", "lose answer", "duplicate", "fail", "slow", "restart after effect", "expire keys"];
  const kind = kinds[Math.floor(rnd() * kinds.length)];
  return { on: "steer", target: api, value: kind, times: kind === "fail" ? 1 + Math.floor(rnd() * 3) : 1 };
}

/** A step's rows as an action's: the innermost row, and the outer row it is in (`on row 2 on row 1`). */
const rowOfStep = (at?: RowRef): Pick<Action, "list" | "row" | "rowWith" | "outer"> =>
  !at ? {} : { list: at.list, row: at.row, rowWith: at.with, ...(at.parent ? { outer: { list: at.parent.list!, row: at.parent.row, rowWith: at.parent.with } } : {}) };

/** An action's rows as a step's arguments (`row = 1, of = items`, then `inRow`, `inOf` for the row it is in). */
export const rowsText = (a: { list?: string; row?: number; rowWith?: string; outer?: RowAt }) =>
  [...rowsOf(a)].reverse().slice(0, 2).map((x, i) => `, ${i ? "inRow" : "row"} = ${x.rowWith !== undefined ? JSON.stringify(x.rowWith) : x.row}, ${i ? "inOf" : "of"} = ${x.list}`).join("");

export function stepToAction(s: Step): Action | undefined {
  switch (s.do) {
    case "type": return { on: "input", target: s.target, text: s.text, ...rowOfStep(s.at) };
    case "click": return { on: "click", target: s.target, ...rowOfStep(s.at) };
    case "toggle": return { on: "toggle", target: s.target, ...rowOfStep(s.at) };
    case "press": return { on: "dismiss", target: s.target ?? "" };
    case "choose": return { on: "choose", target: s.target, value: s.value, ...rowOfStep(s.at) };
    case "tick": return { on: "tick", target: "", times: s.times, ms: s.ms };
    case "restart": return { on: "restart", target: "" };
    case "size": return { on: "size", target: s.size };
    case "open": return { on: "open", target: s.path };
    case "back": return { on: "back", target: "" };
    case "steer": return { on: "steer", target: s.api, value: s.fault, times: s.times };
    case "random": return { on: "random", target: s.what, value: s.order ?? (s.pick !== undefined ? String(s.pick) : (s.values ?? []).map((v) => (v.k === "text" ? JSON.stringify(v.v) : v.k === "number" ? v.raw : String((v as { v: unknown }).v))).join(", ")) };
    case "call": return s.endpoint.includes(".") ? { on: "other", target: s.endpoint, call: { endpoint: s.endpoint, args: Object.fromEntries(s.args.map((a) => [a.name, literalJson(a.value)])), ...(s.headers?.length ? { headers: Object.fromEntries(s.headers.map((h) => [h.name, String(literalJson(h.value))])) } : {}), ...(s.as !== undefined ? { as: s.as } : {}) } } : undefined;
    default: return undefined;
  }
}

/**
 * The number an element shows: a progress value, or the first number in its text ("10 left" → 10),
 * read as the harness formats numbers (Fmt): a "." for decimals and no thousands separator. A number
 * written with a "," or with more than one "." ("1,250", "1.250.000") is read two ways: NaN.
 */
export function shownNumber(n: any): number | undefined {
  if (n.k === "progress") return Number(n.v);
  const m = String(n.v ?? "").match(/-?\d+(?:[.,]\d+)*/);
  if (!m) return undefined;
  return /,/.test(m[0]) || (m[0].match(/\./g) ?? []).length > 1 ? NaN : Number(m[0]);
}

function compareNumber(n: any, c: Extract<Check, { is: "num" }>, scope: any[], what: string): string | undefined {
  const x = shownNumber(n);
  const other = c.ref !== undefined ? findIn(scope, c.ref) : undefined;
  const y = c.ref !== undefined ? (other ? shownNumber(other) : undefined) : c.value;
  if (x === undefined) return `${what} shows no number (${JSON.stringify(n.v)})`;
  if (Number.isNaN(x)) return `${what} shows ${JSON.stringify(n.v)}: a number with a "," (or two ".") is read two ways (1,250 or 1.25); numbers are shown with a "." for decimals and no thousands separator (Fmt)`;
  if (y !== undefined && Number.isNaN(y)) return `\`${c.ref}\` shows a number that is read two ways (with a "," or two ".")`;
  if (y === undefined) return c.ref !== undefined ? `\`${c.ref}\` is not on the screen or shows no number` : undefined;
  const ok = c.op === "atLeast" ? x >= y : c.op === "atMost" ? x <= y : c.op === "above" ? x > y : x < y;
  const words = { atLeast: "at least", atMost: "at most", above: "above", below: "below" }[c.op];
  return ok ? undefined : `expected ${what} to be ${words} ${c.ref ? `\`${c.ref}\` (${y})` : y}, but it shows ${x}`;
}

export function checkSee(obs: Obs, s: Extract<Step, { do: "see" }>, invariant = false): string | undefined {
  const c = s.check;
  // Where an app with several screens is.
  if ((s.target === "screen" || s.target === "path") && !s.at && obs?.[s.target] !== undefined && c.is === "eq")
    return obs[s.target] === c.value ? undefined : `expected the ${s.target} to be ${JSON.stringify(c.value)}, but it is ${JSON.stringify(obs[s.target])}`;
  if (s.every) {
    // Check each row of the list (of every one, for a list inside each row of another). In an
    // example a missing list, or a row without the element, fails (a check of nothing proves
    // nothing); in \`always\`, which holds on every screen, they are skipped.
    const lists = listsNamed(obs.c, s.every);
    if (!lists.length && !invariant && c.is !== "hidden") return `expected every row of \`${s.every}\` to be checked, but there is no list \`${s.every}\` on the screen`;
    for (const { list, where } of lists)
    for (const [i, r] of list.rows.entries()) {
      const n = findIn(r.c, s.target);
      const what = `\`${s.target}\` on row ${i + 1} of \`${s.every}\`${where}`;
      if (c.is === "hidden") {
        if (n) return `expected ${what} to be hidden`;
        continue;
      }
      if (!n) {
        if (invariant) continue;
        return `expected ${what} to be checked, but the row has no \`${s.target}\``;
      }
      const msg =
        c.is === "num" ? compareNumber(n, c, r.c, what) : c.is === "eq" ? (String(n.k === "button" ? n.label : n.v) === c.value ? undefined : `expected ${what} = ${JSON.stringify(c.value)}, got ${JSON.stringify(n.v)}`) : checkSee({ c: r.c }, { ...s, every: undefined });
      if (msg) return msg;
    }
    return;
  }
  const levels = rowsOf(rowOfStep(s.at));
  const f = locate(obs, s.target, levels);
  const what = s.at ? `\`${s.target}\`${[...levels].reverse().map((x, i) => ` on row ${x.rowWith !== undefined ? `with ${JSON.stringify(x.rowWith)}` : x.row}${i ? ` of \`${x.list}\`` : ""}`).join("")}` : `\`${s.target}\``;
  if (c.is === "hidden") return "missing" in f ? undefined : `expected ${what} to be hidden, but it is on the screen`;
  if ("missing" in f) return c.is === "shown" ? `expected ${what} to be shown, but ${f.missing}` : f.missing;
  const n = f.node;
  switch (c.is) {
    case "shown": return;
    case "rows": {
      const ok = c.cmp === "atMost" ? n.rows.length <= c.count : c.cmp === "atLeast" ? n.rows.length >= c.count : n.rows.length === c.count;
      const want = c.cmp === "atMost" ? `at most ${c.count}` : c.cmp === "atLeast" ? `at least ${c.count}` : `${c.count}`;
      return ok ? undefined : `expected ${want} rows in \`${s.target}\`, got ${n.rows.length}`;
    }
    case "enabled":
    case "disabled": return n.enabled === (c.is === "enabled") ? undefined : `expected ${what} to be ${c.is}, but it is ${n.enabled ? "enabled" : "disabled"}`;
    case "checked":
    case "unchecked": return n.checked === (c.is === "checked") ? undefined : `expected ${what} to be ${c.is}`;
    case "tone": return (n.tone ?? "") === c.value ? undefined : `expected ${what} ${c.value ? `to have tone ${c.value}` : "to have no tone"}, but it has ${n.tone ? `tone ${n.tone}` : "none"}`;
    case "num": return compareNumber(n, c, obs.c, what);
    case "eq": {
      const actual = n.k === "button" ? n.label : String(n.v);
      return actual === c.value ? undefined : `expected ${what} = ${JSON.stringify(c.value)}, got ${JSON.stringify(actual)}`;
    }
  }
}

/**
 * Every action that is possible on this screen, with a weight. Rows a change rule freezes or keeps
 * (\`covered\`: their keys, from the data now) weigh more: reach a frozen row, then try every way to
 * touch it (type into it, click it, choose in it).
 */
function available(obs: Obs, job: Extract<Job, { kind: "explore" }>, rnd: () => number, covered?: Set<string>): { w: number; a: Action }[] {
  const pickText = (field: string) => {
    const own = job.pools[field] ?? [];
    const src = own.length && rnd() < 0.6 ? own : job.pool;
    return src[Math.floor(rnd() * src.length)];
  };
  const out: { w: number; a: Action }[] = [];
  // `rows`: the rows the nodes are in, outermost first, with their keys (an inner row's key is its path, `1/2`).
  const walk = (nodes: any[], rows: (RowAt & { key: string })[], hot = 1) => {
    const inner = rows[rows.length - 1];
    const at: Pick<Action, "list" | "row" | "outer"> = inner ? { list: inner.list, row: inner.row, ...(rows.length > 1 ? { outer: { list: rows[0].list, row: rows[0].row } } : {}) } : {};
    for (const n of nodes) {
      if (n.k === "section") walk(n.c, rows, hot);
      else if (n.k === "field") out.push({ w: 2 * hot, a: { on: "input", target: n.n, text: pickText(n.n), ...at } });
      else if (n.k === "button" && n.enabled) out.push({ w: 3 * hot, a: { on: "click", target: n.n, ...at } });
      else if (n.k === "checkbox") out.push({ w: 1 * hot, a: { on: "toggle", target: n.n, ...at } });
      else if (n.k === "select" && n.options.length) out.push({ w: 1 * hot, a: { on: "choose", target: n.n, value: n.options[Math.floor(rnd() * n.options.length)], ...at } });
      else if (n.k === "list")
        n.rows.forEach((r: any, i: number) => {
          const key = [...rows.map((x) => x.key), String(r.key)].join("/");
          walk(r.c, [...rows, { list: n.n, row: i + 1, key }], covered?.has(key) ? 6 : hot);
        });
    }
  };
  walk(obs.c, []);
  if (job.ticks.length) out.push({ w: 3, a: { on: "tick", target: "", times: job.ticks[Math.floor(rnd() * job.ticks.length)] } });
  for (const o of job.others ?? []) out.push({ w: 1, a: varyOther(o, rnd) });
  if (job.waits?.length) out.push({ w: 2, a: { on: "tick", target: "", times: 0, ms: job.waits[Math.floor(rnd() * job.waits.length)] } });
  if (job.restarts) out.push({ w: 1, a: { on: "restart", target: "" } });
  for (const s of job.sizes ?? []) out.push({ w: 1, a: { on: "size", target: s } }); // the host changes the size now and then
  for (const api of job.steers ?? []) out.push({ w: 1, a: steerAction(api, rnd) });
  if (job.paths?.length) {
    out.push({ w: 1, a: { on: "back", target: "" } });
    out.push({ w: 1, a: { on: "open", target: job.paths[Math.floor(rnd() * job.paths.length)] } });
  }
  return out;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The draws an action made that nothing steered, as \`steer random …\` actions to put before it: a
 * session written down with them draws the same values on any build and under any seed (a pasted example).
 */
function heardActions(s: { drawer?: Drawer }, dir: string): Action[] {
  const heard = s.drawer?.heard() ?? [];
  if (!heard.length) return [];
  const sites = loadDrawTable(dir, true);
  return steerSteps(heard).map((x) => ({ on: "random" as const, target: x.what, value: x.what === "shuffle" || x.what === "pick" ? x.values[0] : x.values.map((v) => literalOf(x.what, v, sites)).join(", ") }));
}

export async function runJobs(dir: string, target: string, jobs: Job[]): Promise<(ExampleResult | TraceResult | ExploreResult)[]> {
  const out: (ExampleResult | TraceResult | ExploreResult)[] = [];
  for (const job of jobs) {
    if (job.kind === "explore") {
      // Walk the app on this (reference) build, choosing only actions the current screen offers.
      const actions: Action[] = [];
      const rnd = mulberry32(job.seed);
      try {
        // Draws come from the session's seed, with an edge value now and then (from their own generator,
        // so an app without draws walks as it did); each action's draws are written before it.
        const s = await openSession(dir, target, { name: `session:${job.seed}`, edges: mulberry32(job.seed ^ 0x2545f491) });
        let obs = await s.observe();
        let violation: Violation | undefined = brokenInvariant(obs, job.always, actions);
        const step = async (a: Action) => {
          const r = resolve(obs, a);
          actions.push(a);
          if ("unavailable" in r) return;
          for (const w of r.wires) await s.send(w);
          actions.splice(actions.length - 1, 0, ...heardActions(s, dir));
          obs = await s.observe();
          violation ??= brokenInvariant(obs, job.always, actions);
        };
        for (const a of job.prefix) await step(a);
        for (let i = 0; i < job.length && !violation; i++) {
          const covered = s.watch ? coveredKeys(s.watch.checks, await s.data?.()) : undefined;
          const opts = available(obs, job, rnd, covered);
          const total = opts.reduce((t, o) => t + o.w, 0);
          let x = rnd() * total;
          await step((opts.find((o) => (x -= o.w) < 0) ?? opts[opts.length - 1]).a);
        }
        out.push({ actions, violation, ...made(s.watch) });
      } catch (e) {
        out.push({ actions, error: (e as Error).message });
      }
    } else if (job.kind === "example") {
      const ex = job.example;
      let failure: ExampleResult["failure"];
      let obs: Obs;
      try {
        // Unsteered draws come from a seed of the example's own name: the same in every run and build.
        const s = await openSession(dir, target, { name: ex.name });
        obs = await s.observe();
        for (const step of ex.steps) {
          if (step.do === "snapshot") continue;
          if (step.do === "random") {
            s.drawer?.steer(step.what, step.order ? [step.order] : step.pick !== undefined ? [String(step.pick)] : canonicalValues(step.values ?? []), step.line);
            continue;
          }
          if (step.do === "see") {
            const msg = checkSee(obs, step);
            if (msg) {
              failure = { line: step.line, message: msg, screen: describe(obs) };
              break;
            }
            continue;
          }
          const r = resolve(obs, stepToAction(step)!);
          if ("unavailable" in r) {
            failure = { line: step.line, message: `cannot do this step: ${r.unavailable}`, screen: describe(obs) };
            break;
          }
          for (const w of r.wires) await s.send(w);
          obs = await s.observe();
          const v = brokenInvariant(obs, job.always, []);
          if (v) {
            const why = v.restart ? `${v.message} (stored at line ${v.line})` : v.ambiguous ? `the sentence in \`always\` (line ${v.line}) is read two ways: ${v.message}` : `after this step, the rule \`always\` (line ${v.line}) is broken: ${v.message}`;
            failure = { line: step.line, message: why, screen: v.screen };
            break;
          }
        }
        // A steered value still queued: the draw it was meant for did not happen (or not where the example expected it).
        const left = failure ? [] : (s.drawer?.pending() ?? []);
        if (left.length) failure = { line: left[0].line ?? ex.line, message: `steered ${left[0].what === "shuffle" || left[0].what === "pick" ? `${left[0].what} ${left[0].value}` : `${left[0].what} ${literalOf(left[0].what, left[0].value, loadDrawTable(dir, true))}`} was never drawn: no step after it drew ${left[0].what === "shuffle" ? "a shuffle" : left[0].what === "pick" ? "a random one of a list" : `a ${left[0].what}`}${left.length > 1 ? ` (${left.length} steered values are left)` : ""}`, screen: describe(obs) };
      } catch (e) {
        failure = { line: ex.line, message: `crashed: ${(e as Error).message}`, screen: obs ? describe(obs) : "" };
      }
      out.push({ name: ex.name, pass: !failure, failure });
    } else {
      const steps: string[] = [];
      let error: string | undefined;
      let violation: Violation | undefined;
      let watch: ChangeWatch | undefined;
      try {
        // The same actions draw the same values on every build: the seed is the session's own.
        const s = await openSession(dir, target, { name: `trace:${sha256(JSON.stringify(job.actions))}` });
        watch = s.watch;
        let obs = await s.observe();
        steps.push(canonical(obs));
        violation = brokenInvariant(obs, job.always, []);
        const written: Action[] = []; // the actions, with the draws nothing steered written before each (a session to paste)
        for (const a of job.actions) {
          const r = resolve(obs, a);
          if ("unavailable" in r) {
            written.push(a);
            steps.push("-");
            continue;
          }
          for (const w of r.wires) await s.send(w);
          written.push(...heardActions(s, dir), a);
          obs = await s.observe();
          steps.push(canonical(obs));
          violation ??= brokenInvariant(obs, job.always, [...written]);
        }
      } catch (e) {
        error = `crashed: ${(e as Error).message}`;
      }
      out.push({ steps, violation, error, ...made(watch) });
    }
  }
  return out;
}

/** The transitions a session made, per rule line (for the coverage note of transition tables). */
const made = (watch?: ChangeWatch): { made?: Record<number, string[]> } => (watch?.made.size ? { made: Object.fromEntries([...watch.made].map(([l, xs]) => [l, [...xs]])) } : {});

/** Run jobs in a child process with a timeout, so an infinite loop in generated code cannot hang the harness. */
export async function runJobsIsolated(dir: string, target: string, jobs: Job[] | import("./api.ts").ApiJob[] | import("./layer.ts").LayerJob[], timeoutMs = 120_000): Promise<(ExampleResult | TraceResult | ExploreResult)[] | { error: string }> {
  const jobFile = join(dir, `jobs-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(jobFile, JSON.stringify(jobs));
  const r = await run(process.execPath, [new URL(import.meta.url).pathname, dir, target, jobFile], { timeoutMs });
  if (!r.ok) return { error: r.timedOut ? `timed out after ${timeoutMs / 1000}s (infinite loop?)` : `crashed: ${r.stderr.slice(0, 2000)}` };
  const out = JSON.parse(readFileSync(jobFile + ".out", "utf8"));
  rmSync(jobFile);
  rmSync(jobFile + ".out");
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, target, jobFile] = process.argv.slice(2);
  const jobs: Job[] = JSON.parse(readFileSync(jobFile, "utf8"));
  // api-profile jobs go to the api driver.
  const kind = (jobs[0] as { kind: string } | undefined)?.kind ?? "";
  const res = kind.startsWith("api-") ? await (await import("./api.ts")).runApiJobs(dir, jobs as never) : kind.startsWith("layer-") ? await (await import("./layer.ts")).runLayerJobs(dir, jobs as never) : await runJobs(dir, target, jobs);
  writeFileSync(jobFile + ".out", JSON.stringify(res));
}
