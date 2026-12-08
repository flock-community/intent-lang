// A contract's own examples, and the host that runs them (without an LLM). The examples in a component's
// `contract` block name its ports and listed elements; the compiler writes the app they run in. Here:
// the host of std.list's Pager as text (its contract stands in a file of its own, std.pager, which the component
// `implements`); its lines, which are the bundle's and the contract's (source map, failures); the
// examples on a stand-in build of the host (a real build's app module is the model's), a planted bug that
// a contract example catches on its own line, the contract's `always` in random sessions; the hosts of
// std.feedback's Toast and ui.controls' Stepper; a host with events; and CONTRACT_UNPROVEN.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { load, sourceMap, where } from "../compiler/load.ts";
import { componentHosts, loadHost } from "../compiler/hosts.ts";
import { raise } from "../compiler/dsl/raise.ts";
import { printApp } from "../compiler/print.ts";
import { scaffold } from "../compiler/gen.ts";
import { tsTarget } from "../compiler/targets/ts.ts";
import { runJobs, type ExampleResult, type ExploreResult } from "../compiler/exec.ts";
import { exploreJobs } from "../compiler/fuzz.ts";
import { apiOf } from "../compiler/registry.ts";

const root = new URL("..", import.meta.url).pathname;
const bundle = (f: string) => {
  const file = join(root, f);
  const text = readFileSync(file, "utf8");
  const loaded = load(file, { ignoreLock: true });
  assert.deepEqual(loaded.diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code} ${d.message}`), [], `${f} checks, its hosts included`);
  const hosts = componentHosts(text, loaded.app!);
  const hosted = (component: string) => {
    const h = hosts.find((x) => x.component === component)!;
    assert.ok(h, `${f} has a host for ${component}`);
    return { h, ...loadHost(h, file, text, (x) => load(x, { ignoreLock: true, quality: false, hosts: false, core: true }), printApp) };
  };
  return { file, text, loaded, hosts, hosted, lineOf: (s: string, nth = 1) => text.split("\n").map((l, i) => (l.includes(s) ? i + 1 : 0)).filter(Boolean)[nth - 1] };
};
/** What the host adds to the bundle's own declarations: everything after the component, as the spec it is. */
const own = (hostText: string) => ((t) => t.slice(t.indexOf("\n    record(") >= 0 ? t.indexOf("\n    record(") + 1 : t.lastIndexOf("\n    screen {") + 1))(raise(hostText).replace(/\n\n+/g, "\n").trimEnd());

// ---------------------------------------------------------------- the host of Pager, as text
const list = bundle("lib/std/list.intent.dsl");
assert.deepEqual(list.hosts.map((h) => h.name), ["PagerExamples"]);
const pager = list.hosted("Pager");
assert.deepEqual(pager.diagnostics.filter((d) => d.level === "error"), []);
assert.equal(
  own(pager.h.text),
  `    record(PagerT) {
        has(value, Int)
    }
    state {
        has(items, List(PagerT)) {
            columns(value)
            row(1)
            row(2)
            row(3)
            row(4)
            row(5)
        }
        has(size, Int, 2)
        has(items2, List(PagerT)) {
            columns(value)
            row(1)
            row(2)
            row(3)
        }
        has(items3, List(PagerT), listOf())
    }
    screen {
        button(given2, "given items = listOf(1, 2, 3), size = 2")
        button(given3, "given items = listOf(), size = 5")
        button(goTo1, "goTo page = 1")
        button(goTo2, "goTo page = 9")
        button(goTo3, "goTo page = 0")
        use(pager, Pager) {
            set(items, items)
            set(size, size)
        }
        list(visible, of = PagerT, is = "@pager.visible") {
            text(value)
        }
        text(visibleCount, is = "the number of @pager.visible")
        text(current, is = "@pager.current")
        text(size)
    }
    on(click, given2) {
        step("set @items to @items2")
        step("set @size to 2")
    }
    on(click, given3) {
        step("set @items to @items3")
        step("set @size to 5")
    }
    on(click, goTo1) {
        step("call @pager.goTo with page = 1")
    }
    on(click, goTo2) {
        step("call @pager.goTo with page = 9")
    }
    on(click, goTo3) {
        step("call @pager.goTo with page = 0")
    }
    always {
        see(visibleCount, atMost(size))
    }
    example("the first page") {
        see(pager.pageInfo, "Page 1 of 3")
        see(visible, rows = 2)
        see(value, "1", row = 1, of = visible)
        see(value, "2", row = 2, of = visible)
        see(current, "1")
        see(pager.previous, disabled)
        see(pager.next, enabled)
    }
    example("next and previous stop at the ends") {
        click(pager.next)
        click(pager.next)
        see(pager.pageInfo, "Page 3 of 3")
        see(visible, rows = 1)
        see(value, "5", row = 1, of = visible)
        see(pager.next, disabled)
        click(pager.previous)
        click(pager.previous)
        see(current, "1")
        see(pager.previous, disabled)
    }
    example("never past the last page") {
        click(given2)
        click(pager.next)
        see(pager.pageInfo, "Page 2 of 2")
        see(pager.next, disabled)
        click(goTo1)
        see(visible, rows = 2)
        see(value, "1", row = 1, of = visible)
        see(value, "2", row = 2, of = visible)
        see(current, "1")
    }
    example("goTo beyond the last page shows the last page") {
        click(given2)
        click(goTo2)
        see(current, "2")
        see(pager.pageInfo, "Page 2 of 2")
        see(visible, rows = 1)
        see(value, "3", row = 1, of = visible)
        see(pager.next, disabled)
    }
    example("goTo below the first page shows the first page") {
        click(given2)
        click(pager.next)
        click(goTo3)
        see(current, "1")
        see(pager.pageInfo, "Page 1 of 2")
        see(pager.previous, disabled)
    }
    example("an empty list has one page") {
        click(given3)
        see(pager.pageInfo, "Page 1 of 1")
        see(visible, rows = 0)
        see(pager.previous, disabled)
        see(pager.next, disabled)
    }
}`,
  "the host of Pager: a state value per given param, a button per further set of givens and per call, an element per provided value, the contract's `always`, and the examples on them",
);

// `intent expand <bundle> --host Pager` prints that app; without the flag it says that there is one.
const cli = (...args: string[]) => spawnSync(process.execPath, [join(root, "compiler/cli.ts"), ...args], { cwd: root, encoding: "utf8" });
const shown = cli("expand", "lib/std/list.intent.dsl", "--host", "Pager");
assert.equal(shown.status, 0, shown.stderr);
assert.equal(shown.stdout, raise(pager.h.text) + "\n", "the host as a spec, on stdout");
assert.ok(shown.stdout.startsWith("app(PagerExamples) {") && shown.stdout.includes('of = T, as = footer) {\n        implements(std.pager)\n        state {\n            has(page, Int, 1)'), "the bundle's own lines are in it as they are: the component names its contract, which stays in its file");
assert.match(cli("expand", "lib/std/list.intent.dsl").stderr, /the examples of Pager run in the host app PagerExamples \(intent expand lib\/std\/list\.intent\.dsl --host Pager\)/);
const none = cli("expand", "lib/std/list.intent.dsl", "--host", "Toast");
assert.ok(none.status === 1 && /has no host for `Toast`: its components with examples are Pager/.test(none.stderr), none.stderr);

// ---------------------------------------------------------------- every line of the host is a line of the bundle
const app = pager.app!;
assert.equal(app.sources![0].file, list.file, "the host's source is the bundle");
// The contract's lines are the lines of its own file (the component says `implements(std.pager)`): shown with the file.
const PAGER = "lib/std/pager.intent.dsl";
const contract = ((text) => ({ lineOf: (s: string) => `${PAGER}:${text.split("\n").findIndex((l) => l.includes(s)) + 1}` }))(readFileSync(join(root, PAGER), "utf8"));
assert.equal(app.sources!.find((s) => s.file === PAGER)?.text, readFileSync(join(root, PAGER), "utf8"), "the contract's file is a source of the host");
const at = (line: number) => `${where(app, line).file === PAGER ? `${PAGER}:` : ""}${where(app, line).line}: ${where(app, line).text}`;
const never = app.examples.find((e) => e.name === "never past the last page")!;
assert.equal(at(never.line), `${contract.lineOf('example("never past the last page")')}: example("never past the last page") {`);
// The leading givens are one step, at the first of them; a call is at its own line; a list is seen at its line.
assert.deepEqual(
  never.steps.map((s) => where(app, s.line).text),
  ["given(items, listOf(1, 2, 3))", "click(next)", 'see(pageInfo, "Page 2 of 2")', "see(next, disabled)", "call(goTo, page = 1)", "see(visible, listOf(1, 2))", "see(visible, listOf(1, 2))", "see(visible, listOf(1, 2))", "see(current, 1)"],
  "each step of the host's example is at the step of the contract's example it stands for",
);
assert.equal(where(app, app.always[0].line).text, "see(visible, rows = atMost(size))", "the host's `always` is the contract's");
// The source map: the host's own elements and handlers lead to the port, the call or the given they stand for.
const map = sourceMap(app);
const mapped = (k: string) => `${map[k].file === list.file ? "" : `${map[k].file}:`}${map[k].line}: ${map[k].text}`;
assert.equal(mapped("visible"), `${contract.lineOf("provides(visible")}: provides(visible, List(T), "the items on the page that is shown")`);
assert.equal(mapped("current"), `${contract.lineOf("provides(current")}: provides(current, Int, "the number of the page that is shown: never before the first page and never past the last")`);
assert.equal(mapped("goTo2"), `${contract.lineOf("call(goTo, page = 9)")}: call(goTo, page = 9)`);
assert.equal(mapped("on click goTo1"), `${contract.lineOf("call(goTo, page = 1)")}: call(goTo, page = 1)`);
assert.equal(mapped("given3"), `${contract.lineOf("given(items, listOf())")}: given(items, listOf())`);
assert.equal(mapped("pager.next"), `${list.lineOf('button(next, "Next"')}: button(next, "Next", as = secondary) {`, "the component's own elements are where the bundle has them");
assert.equal(mapped("state items"), `${contract.lineOf("param(items")}: param(items, List(T), "the list to show one page at a time: a state or derived list")`);

// ---------------------------------------------------------------- the examples run: a stand-in build of the host
const APP = (bug: boolean) => `import type { Msg, PagerT, Screen } from "./spec.ts";
import { items2Initial, itemsInitial } from "./spec.ts";

export type Model = { items: PagerT[]; size: number; page: number };

export function init(): Model {
  return { items: itemsInitial, size: 2, page: 1 };
}

const pageCount = (m: Model) => Math.max(1, Math.ceil(m.items.length / m.size));
const current = (m: Model) => ${bug ? "m.page" : "Math.max(1, Math.min(m.page, pageCount(m)))"};

export function update(msg: Msg, m: Model): Model {
  switch (msg.tag) {
    case "Given2Clicked":
      return { ...m, items: items2Initial, size: 2 };
    case "Given3Clicked":
      return { ...m, items: [], size: 5 };
    case "GoTo1Clicked":
      return { ...m, page: 1 };
    case "GoTo2Clicked":
      return { ...m, page: 9 };
    case "GoTo3Clicked":
      return { ...m, page: 0 };
    case "PagerPreviousClicked":
      return { ...m, page: current(m) - 1 };
    case "PagerNextClicked":
      return { ...m, page: current(m) + 1 };
  }
}

export function view(m: Model): Screen {
  const c = current(m);
  const visible = m.items.slice((c - 1) * m.size, c * m.size);
  const on = { enabled: true };
  return {
    given2: on,
    given3: on,
    goTo1: on,
    goTo2: on,
    goTo3: on,
    pager: { pageInfo: "Page " + c + " of " + pageCount(m), previous: { enabled: c > 1 }, next: { enabled: c < pageCount(m) } },
    visible: visible.map((x) => ({ key: String(x.value), value: String(x.value) })),
    visibleCount: String(visible.length),
    current: String(c),
    size: String(m.size),
  };
}

export const data = (m: Model) => ({ items: m.items, size: m.size, page: m.page });
export const restore = (_saved: unknown, m: Model): Model => m;
`;
const buildOf = async (bug: boolean) => {
  const dir = mkdtempSync(join(tmpdir(), `host-${bug ? "bug" : "ok"}-`));
  scaffold(app, "ts", dir);
  writeFileSync(join(dir, "app.ts"), APP(bug));
  writeFileSync(join(dir, "keys.json"), "[]");
  writeFileSync(join(dir, "stored.json"), "[]");
  const problems = await tsTarget.compile(dir);
  assert.equal(problems, "", `the stand-in build of the host compiles: ${problems}`);
  return dir;
};
const good = await buildOf(false);
const bad = await buildOf(true);
try {
  const jobs = app.examples.map((example) => ({ kind: "example" as const, example, always: app.always }));
  const ok = (await runJobs(good, "ts", jobs)) as ExampleResult[];
  assert.deepEqual(ok.map((r) => r.name), ["the first page", "next and previous stop at the ends", "never past the last page", "goTo beyond the last page shows the last page", "goTo below the first page shows the first page", "an empty list has one page"]);
  for (const r of ok) assert.ok(r.pass, `example "${r.name}": ${r.failure && `${at(r.failure.line)}: ${r.failure.message}`}\n${r.failure?.screen}`);
  // A Pager that shows the page asked for, not the last one: the contract's example says so, on its own line.
  const failed = ((await runJobs(bad, "ts", jobs)) as ExampleResult[]).filter((r) => !r.pass);
  assert.deepEqual(failed.map((r) => r.name), ["goTo beyond the last page shows the last page", "goTo below the first page shows the first page"], "the contract's examples catch a page past the last and one before the first");
  assert.equal(at(failed[0].failure!.line), `${contract.lineOf("see(current, 2)")}: see(current, 2)`, "the failure leads to the step of the contract's example, in the contract's file");
  // Random sessions on the host: its buttons (the cases, the calls) and the component's; the contract's `always` holds in each.
  const explored = (await runJobs(good, "ts", exploreJobs({ ...app, examples: [] }, 12, 20, 3))) as ExploreResult[];
  const acted = new Set(explored.flatMap((e) => e.actions.map((a) => a.target)));
  for (const b of ["given2", "given3", "goTo2", "pager.next"]) assert.ok(acted.has(b), `random sessions click ${b} (${[...acted].join(", ")})`);
  for (const e of explored) assert.ok(!(e as { violation?: unknown }).violation, `the contract's \`always\` holds in a random session: ${JSON.stringify((e as { violation?: unknown }).violation)}`);
} finally {
  rmSync(good, { recursive: true, force: true });
  rmSync(bad, { recursive: true, force: true });
}

// ---------------------------------------------------------------- Toast and Stepper
const feedback = bundle("lib/std/feedback.intent.dsl");
assert.equal(
  own(feedback.hosted("Toast").h.text),
  `    screen {
        button(show1, "show message = \\"Saved\\"")
        button(show2, "show message = \\"Sent\\"")
        button(show3, "show message = \\"\\"")
        use(toast, Toast)
    }
    on(click, show1) {
        step("call @toast.show with message = 'Saved'")
    }
    on(click, show2) {
        step("call @toast.show with message = 'Sent'")
    }
    on(click, show3) {
        step("call @toast.show with message = ''")
    }
    example("a message shows until it is dismissed") {
        see(toast.message, hidden)
        see(toast.dismiss, hidden)
        click(show1)
        see(toast.message, "Saved")
        click(toast.dismiss)
        see(toast.message, hidden)
        see(toast.dismiss, hidden)
    }
    example("another message replaces the one on screen") {
        click(show1)
        click(show2)
        see(toast.message, "Sent")
    }
    example("an empty message shows no toast") {
        click(show1)
        click(show3)
        see(toast.message, hidden)
    }
}`,
  "the host of Toast: a button per call of `show`",
);
// `examplesWith` still says what the examples run with: a param no example gives is bound as it sets it.
const controls = bundle("lib/ui/controls.intent.dsl");
const stepper = own(controls.hosted("Stepper").h.text);
assert.ok(stepper.startsWith(`    screen {\n        use(stepper, Stepper) {\n            set(highest, 2)\n        }\n        text(value, is = "@stepper.value")\n    }\n    example("never past its bounds") {\n        see(stepper.shown, "0")\n        see(value, "0")`), stepper);

// ---------------------------------------------------------------- events, a record, `examplesWith` next to givens
const fixture = bundle("tests/hosts/events.intent.dsl");
const events = own(fixture.hosted("Counter").h.text);
for (const part of [
  "        has(stepLast, Maybe(Int), nothing)\n        has(reachedLast, Maybe(Mark), nothing)",
  '        text(step, is = "@stepLast") {\n            visibleWhen("there is a @stepLast")\n        }',
  '        section(reached) {\n            visibleWhen("there is a @reachedLast")\n            text(reachedLabel, is = "@reachedLast\'s @label")\n            text(reachedAt, is = "@reachedLast\'s @at")\n        }',
  '    on(event, counter.step) {\n        step("set @stepLast to its body")\n    }',
  '    on(event, counter.reached) {\n        step("set @reachedLast to its body")\n    }',
  // `see(event, absent)`, `see(event, value)`, `see(event.body.field, value)`.
  '        see(step, hidden)\n        click(counter.more)\n        see(step, "1")\n        see(reached, hidden)',
  '        see(reachedLabel, "full")\n        see(reachedAt, "2")',
  // A param one example gives and `examplesWith` sets for the others: the host starts as the first example has it.
  '        has(limit, Int, 2)',
  '        button(given2, "given limit = 1")',
  '    on(click, given2) {\n        step("set @limit to 1")\n    }',
])
  assert.ok(events.includes(part), `the host of Counter has\n${part}\n\n${events}`);
// The expanded host: the event's handler is inlined where the component publishes (nothing of the contract is left).
const expanded = fixture.hosted("Counter").text;
assert.ok(expanded.includes('step("set @stepLast to @counter.count")') && !/on\(event|publish @/.test(expanded), expanded);

// ---------------------------------------------------------------- CONTRACT_UNPROVEN, and the published surface
const hints = (f: string) => load(join(root, f), { ignoreLock: true }).diagnostics.filter((d) => d.code === "CONTRACT_UNPROVEN").map((d) => `${d.line}: ${d.message}`);
for (const f of ["lib/std/list.intent.dsl", "lib/std/feedback.intent.dsl", "lib/ui/controls.intent.dsl"]) assert.deepEqual(hints(f), [], `every port of ${f} is reached by a contract example`);
assert.deepEqual(hints("tests/hosts/events.intent.dsl"), [], "every port of the fixture is reached");
assert.deepEqual(
  hints("tests/hosts/unproven.intent.dsl").map((h) => h.replace(/ \(.*$/, "")),
  [
    "7: provided value `count` of `Counter` is seen by no example in its contract",
    "8: operation `reset` of `Counter` is called by no example in its contract",
    "9: event `step` of `Counter` is seen by no example in its contract",
    "12: element `less` of `Counter` is named by no example in its contract",
    "39: the contract of `Label` has no example: nothing proves its ports for every implementation of it",
  ],
  "a port no contract example reaches, each on its own line; a bundle's component without any example, once",
);
assert.ok(load(join(root, "tests/hosts/unproven.intent.dsl"), { ignoreLock: true }).diagnostics.every((d) => d.level === "warning"), "CONTRACT_UNPROVEN is a hint, not an error");
// A contract's `always` is part of what the bundle promises its users.
assert.ok(apiOf(list.loaded.app!).includes("always Pager: see visible has at most size rows"), apiOf(list.loaded.app!).join("\n"));

console.log("ok hosts: a contract's examples run in a generated host (Pager as text, lines of the bundle, a stand-in build, a planted bug, random sessions, Toast, Stepper, events), CONTRACT_UNPROVEN");
