// One contract, two libraries. `std.pager` is the contract of a pager, in a file of its own; `std.list` and
// `ui.paging` each hold a component `Pager` that implements it, with a body of its own (a page number; the
// position of the first row shown). An app changes library by changing one `import` line. Here: the demo of
// std.list checks with either; both hosts are the same app but for the component's body; the contract's
// examples pass on a stand-in build of the second body; a body that leaves out a port is told so at its own
// line; two libraries that export the same name are told apart by a rename; and the registry's surface of
// std.list is what its `contract` block gave, plus the line that names the contract. No model is called.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { load } from "../compiler/load.ts";
import { componentHosts, loadHost } from "../compiler/hosts.ts";
import { printApp, stepText } from "../compiler/print.ts";
import { parseSyntax } from "../compiler/parse.ts";
import { scaffold } from "../compiler/gen.ts";
import { tsTarget } from "../compiler/targets/ts.ts";
import { runJobs, type ExampleResult } from "../compiler/exec.ts";
import { apiOf, nextVersion } from "../compiler/registry.ts";
import type { App, Element } from "../compiler/ast.ts";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const tmp = mkdtempSync(join(tmpdir(), "swap-"));
const errors = (file: string, opts: { ignoreLock?: boolean } = {}) => load(file, opts).diagnostics.filter((d) => d.level === "error").map((d) => `${d.file}:${d.line} ${d.code}: ${d.message}`);
const written = (name: string, text: string) => (writeFileSync(join(tmp, name), text), join(tmp, name));

try {
  // ---------------------------------------------------------------- the demo, with either library
  const DEMO = "lib/std/list.demo.intent.dsl";
  const demo = readFileSync(DEMO, "utf8");
  assert.deepEqual(errors(DEMO), [], "the demo checks as it is (std.list, locked)");
  assert.ok(demo.includes("    import(std.list)\n"), "the demo imports std.list");
  const swappedFile = written("swapped.intent.dsl", demo.replace("    import(std.list)\n", "    import(ui.paging)\n"));
  assert.deepEqual(errors(swappedFile, { ignoreLock: true }), [], "the demo checks with `import(ui.paging)` in the place of `import(std.list)`: nothing else changes");
  // What the app says of its pager is the same with both: the same names, the same examples; the body differs.
  const names = (els: Element[]): string[] => els.flatMap((e) => [...(e.kind === "heading" ? [] : [`${e.kind} ${e.name}`]), ...names(e.children)]);
  const shape = (app: App) => ({
    elements: names(app.screen).sort(),
    handlers: app.handlers.map((h) => `${h.verb} ${h.target ?? ""}`).sort(),
    examples: app.examples.map((ex) => [ex.name, ...ex.steps.map(stepText)]),
    always: app.always.map(stepText),
  });
  const asIs = load(DEMO, { ignoreLock: true }).app!;
  const swapped = load(swappedFile, { ignoreLock: true }).app!;
  assert.deepEqual(shape(swapped), shape(asIs), "the demo with ui.paging has the elements, handlers and examples it has with std.list");
  assert.deepEqual([asIs.components.find((c) => c.name === "Pager")!.from, swapped.components.find((c) => c.name === "Pager")!.from], ["std.list", "ui.paging"]);
  assert.ok(asIs.state.some((f) => f.name === "pager.page") && !asIs.state.some((f) => f.name === "pager.first"), "std.list's Pager keeps the page number");
  assert.ok(swapped.state.some((f) => f.name === "pager.first") && !swapped.state.some((f) => f.name === "pager.page"), "ui.paging's Pager keeps the position of the first row shown");
  // One row: previous, the page info, next, in that order (std.list: the page info, then the two buttons).
  const order = (app: App) => names(app.screen).filter((n) => /pager\./.test(n)).map((n) => n.split(".")[1]);
  assert.deepEqual([order(asIs), order(swapped)], [["pageInfo", "previous", "next"], ["previous", "pageInfo", "next"]]);

  // ---------------------------------------------------------------- both hosts: one contract, one set of examples
  const hostOf = (bundle: string) => {
    const text = readFileSync(bundle, "utf8");
    const loaded = load(bundle, { ignoreLock: true });
    assert.deepEqual(loaded.diagnostics.filter((d) => d.level === "error"), [], `${bundle} checks, the contract's examples on its host included`);
    assert.equal(loaded.app!.components.find((c) => c.name === "Pager")!.implements?.name, "std.pager", `${bundle}: Pager implements std.pager`);
    const hosts = componentHosts(text, loaded.app!);
    assert.deepEqual(hosts.map((h) => h.name), ["PagerExamples"], `${bundle} has one host`);
    const hosted = loadHost(hosts[0], bundle, text, (f) => load(f, { ignoreLock: true, quality: false, hosts: false, core: true }), printApp);
    assert.deepEqual(hosted.diagnostics.filter((d) => d.level === "error"), [], `the host of ${bundle} checks`);
    return hosted.app!;
  };
  const stdHost = hostOf("lib/std/list.intent.dsl");
  const uiHost = hostOf("lib/ui/paging.intent.dsl");
  assert.deepEqual(shape(uiHost), shape(stdHost), "the two hosts have the same elements, the same handlers and the same examples");
  assert.deepEqual(shape(stdHost).examples.map((e) => e[0]), ["the first page", "next and previous stop at the ends", "never past the last page", "goTo beyond the last page shows the last page", "goTo below the first page shows the first page", "an empty list has one page"]);
  assert.deepEqual(shape(stdHost).handlers, ["click given2", "click given3", "click goTo1", "click goTo2", "click goTo3", "click pager.next", "click pager.previous"]);
  // Every example of both hosts is the contract's, at the contract's own line.
  for (const host of [stdHost, uiHost])
    for (const ex of host.examples) assert.equal(host.sources![Math.floor(ex.line / 100000)].file, "lib/std/pager.intent.dsl", `example "${ex.name}" leads to the contract's file`);
  // `intent expand <bundle> --host Pager` prints each.
  const cli = (...args: string[]) => spawnSync(process.execPath, [join(root, "compiler/cli.ts"), ...args], { cwd: root, encoding: "utf8" });
  for (const [bundle, state] of [["lib/std/list.intent.dsl", "has(page, Int, 1)"], ["lib/ui/paging.intent.dsl", "has(first, Int, 1)"]]) {
    const shown = cli("expand", bundle, "--host", "Pager");
    assert.equal(shown.status, 0, shown.stderr);
    assert.ok(shown.stdout.startsWith("app(PagerExamples) {") && shown.stdout.includes("        implements(std.pager)\n") && shown.stdout.includes(state) && shown.stdout.includes('example("an empty list has one page")'), `the host of ${bundle} as a spec`);
  }

  // ---------------------------------------------------------------- the contract's examples on the second body
  // A stand-in for the model's code of ui.paging's host: the body as the spec says it (the position of the first
  // row asked for; the page it is on, kept between the first page and the last), and nothing of std.list's.
  const APP = `import type { Msg, PagerT, Screen } from "./spec.ts";
import { items2Initial, itemsInitial } from "./spec.ts";

export type Model = { items: PagerT[]; size: number; first: number };

export function init(): Model {
  return { items: itemsInitial, size: 2, first: 1 };
}

const pageCount = (m: Model) => Math.max(1, Math.ceil(m.items.length / m.size));
const current = (m: Model) => Math.max(1, Math.min(Math.floor((m.first - 1) / m.size) + 1, pageCount(m)));

export function update(msg: Msg, m: Model): Model {
  switch (msg.tag) {
    case "Given2Clicked":
      return { ...m, items: items2Initial, size: 2 };
    case "Given3Clicked":
      return { ...m, items: [], size: 5 };
    case "GoTo1Clicked":
      return { ...m, first: (1 - 1) * m.size + 1 };
    case "GoTo2Clicked":
      return { ...m, first: (9 - 1) * m.size + 1 };
    case "GoTo3Clicked":
      return { ...m, first: (0 - 1) * m.size + 1 };
    case "PagerPreviousClicked":
      return { ...m, first: (current(m) - 2) * m.size + 1 };
    case "PagerNextClicked":
      return { ...m, first: current(m) * m.size + 1 };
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
    pager: { previous: { enabled: c > 1 }, pageInfo: "Page " + c + " of " + pageCount(m), next: { enabled: c < pageCount(m) } },
    visible: visible.map((x) => ({ key: String(x.value), value: String(x.value) })),
    visibleCount: String(visible.length),
    current: String(c),
    size: String(m.size),
  };
}

export const data = (m: Model) => ({ items: m.items, size: m.size, first: m.first });
export const restore = (_saved: unknown, m: Model): Model => m;
`;
  const dir = mkdtempSync(join(tmpdir(), "swap-host-"));
  try {
    scaffold(uiHost, "ts", dir);
    writeFileSync(join(dir, "app.ts"), APP);
    writeFileSync(join(dir, "keys.json"), "[]");
    writeFileSync(join(dir, "stored.json"), "[]");
    const problems = await tsTarget.compile(dir);
    assert.equal(problems, "", `the stand-in build of ui.paging's host compiles: ${problems}`);
    const results = (await runJobs(dir, "ts", uiHost.examples.map((example) => ({ kind: "example" as const, example, always: uiHost.always })))) as ExampleResult[];
    assert.equal(results.length, 6);
    for (const r of results) assert.ok(r.pass, `ui.paging, example "${r.name}": ${r.failure?.message}\n${r.failure?.screen}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // ---------------------------------------------------------------- a body that does not keep the contract
  const paging = readFileSync("lib/ui/paging.intent.dsl", "utf8");
  const IMPLEMENTS = paging.split("\n").findIndex((l) => l.includes("implements(std.pager)")) + 1;
  const broken = (name: string, from: string, to: string) => {
    assert.ok(paging.includes(from), `lib/ui/paging.intent.dsl has ${JSON.stringify(from)}`);
    const text = paging.replace("bundle(ui.paging)", `bundle(test.${name})`).replace(from, to);
    const file = written(`${name}.intent.dsl`, text);
    return load(file, { ignoreLock: true }).diagnostics.filter((d) => d.level === "error").map((d) => `${d.file === load(file, { ignoreLock: true }).sources[0].file ? "" : `${d.file}:`}${d.line} ${d.code}: ${d.message}`);
  };
  assert.deepEqual(broken("noVisible", '            let(visible, "the @items from position (@current - 1) × @size + 1 on, at most @size of them")\n', ""), [
    `${IMPLEMENTS} CONTRACT: the contract of Pager provides \`visible\`, but the body has no state or derived value of that name: \`let(visible, "…")\` in \`derive\`, or \`has(visible, …)\` in \`state\` (\`std.pager\`, lib/std/pager.intent.dsl:7)`,
  ], "a provided value left out: the existing error, at the component's `implements` line, with the contract's line");
  assert.deepEqual(broken("noGoTo", '        operation(goTo) {\n            step("set @first to (the given @page - 1) × @size + 1")\n        }\n', ""), [
    `${IMPLEMENTS} CONTRACT: the contract of Pager has the operation \`goTo\`, but the body does not say what it does: \`operation(goTo) { … }\` (\`std.pager\`, lib/std/pager.intent.dsl:9)`,
  ], "an operation left out: the existing error, at the component's `implements` line, with the contract's line");
  assert.deepEqual(broken("wrongType", 'let(current, "@asked, but at least 1 and at most @pageCount")', 'let(current, Text, "@asked, but at least 1 and at most @pageCount")'), [
    `${paging.split("\n").findIndex((l) => l.includes("let(current,")) + 1} CONTRACT: the contract of Pager provides \`current\` as Int, but the body's \`current\` is Text`,
  ], "a provided value of another type: the existing error, at the body's own line");

  // ---------------------------------------------------------------- two libraries, one name
  const both = written("both.intent.dsl", demo.replace("    import(std.list)\n", "    import(std.list)\n    import(ui.paging)\n"));
  assert.deepEqual(errors(both, { ignoreLock: true }), ["lib/ui/paging.intent.dsl:5 DUPLICATE: `Pager` comes from both std.list and ui.paging; rename one with `import(ui.paging.Pager, as = OtherPager)`"], "two libraries that export `Pager`: the error imports gave before, DUPLICATE");
  const renamed = load(written("renamed.intent.dsl", demo.replace("    import(std.list)\n", "    import(std.list)\n    import(ui.paging.Pager, as = RowPager)\n")), { ignoreLock: true });
  assert.deepEqual(renamed.diagnostics.filter((d) => d.level === "error"), [], "with a rename both are there");
  assert.deepEqual(renamed.app!.components.filter((c) => c.implements).map((c) => `${c.name} from ${c.from}`), ["Pager from std.list", "RowPager from ui.paging"]);

  // ---------------------------------------------------------------- the registry: a block moved into a contract of its own
  // std.list 2.2.0 held the contract as a block. Its surface now is the same lines and one more; nothing is removed.
  const index = JSON.parse(readFileSync("registry/index.json", "utf8")) as { bundles: Record<string, { versions: Record<string, { api: string[]; examples: string[]; requires: Record<string, string>; language: number }> }> };
  const before = index.bundles["std.list"].versions["2.2.0"];
  const now = load("lib/std/list.intent.dsl", { ignoreLock: true }).app!;
  const own = { ...now, components: now.components.filter((c) => !c.from) };
  const api = apiOf(own);
  assert.deepEqual(api.filter((a) => !before.api.includes(a)), ["implements Pager: std.pager"], "one line more: which contract it implements");
  assert.deepEqual(before.api.filter((a) => !api.includes(a)), [], "no line less: every port is where the block had it");
  // (compared within the language 2.2.0 was published in: the surface is what is compared here, and another language is a major version by itself)
  assert.deepEqual(nextVersion(before as never, "2.2.0", api, before.examples, before.language), { version: "2.3.0", why: ["added: implements Pager: std.pager"] }, "moving a block into a contract of its own is not breaking");
  // The contract is a bundle of its own in the registry, and both libraries require it.
  const contract = parseSyntax(readFileSync("lib/std/pager.intent.dsl", "utf8")).app;
  assert.deepEqual(apiOf(contract), ["always see visible has at most size rows", "element next: button", "element pageInfo: text", "element previous: button", "of T", "operation goTo(page: Int)", "param items", "param size?", "provides current: Int", "provides visible: List T", "takes items: List T", "takes size: Int"]);
  assert.deepEqual(apiOf({ ...uiHost, kind: "bundle", components: load("lib/ui/paging.intent.dsl", { ignoreLock: true }).app!.components, records: [], choices: [], always: [], invariants: [] }).filter((a) => a.startsWith("implements ")), ["implements Pager: std.pager"]);
  for (const lib of ["std.list", "ui.paging"]) {
    const latest = Object.keys(index.bundles[lib]?.versions ?? {}).pop();
    assert.ok(latest && index.bundles[lib].versions[latest].requires["std.pager"], `${lib} is published and requires std.pager`);
    // In language 3 too: the newest version of each requires the contract's version in language 3.
    assert.equal(index.bundles[lib].versions[latest].language, 3, `${lib} ${latest} is written in language 3`);
    assert.equal(index.bundles["std.pager"].versions[index.bundles[lib].versions[latest].requires["std.pager"]].language, 3);
  }
  assert.ok(index.bundles["std.pager"]?.versions["1.0.0"], "std.pager is published as a bundle of its own");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log("ok swap: one contract (std.pager), two libraries (std.list, ui.paging): the demo checks with either, both hosts hold the same elements, handlers and examples, the examples pass on the second body, a body that leaves out a port fails at its own line, two libraries with one name are told apart by a rename, and the move is not breaking in the registry");
