// `intent wireframe` (compiler/wireframe.ts, runtime/wireframe): the screens of a spec as rough
// boxes and its examples as moments to click through, without a build and without a model. Only
// what the spec states is drawn as known; what the app computes stays a placeholder with its sentence.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { load } from "../compiler/load.ts";
import { template, wireframe, wireframeHtml, type WNode } from "../compiler/wireframe.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const doc = (spec: string) => wireframe(load(join(ROOT, spec)).app!);
const find = (ns: WNode[], name: string): WNode | undefined => ns.reduce<WNode | undefined>((hit, n) => hit ?? (n.name === name ? n : find(n.children ?? [], name)), undefined);

// A text's value: a template with its holes, or a sentence.
assert.deepEqual(template('"Nothing here"'), ["Nothing here"]);
assert.deepEqual(template('"{number of @items not @done} left"'), [{ hole: "number of @items not @done" }, " left"]);
assert.deepEqual(template('"#{@id} {the @subject, or "No such ticket" when there is none}"'), ["#", { hole: "@id" }, " ", { hole: 'the @subject, or "No such ticket" when there is none' }], "a text inside a hole belongs to the hole");
assert.equal(template('the text users see for @page: "Inbox", "Reports" or "Settings"'), undefined, "a sentence is not a template");
assert.equal(template('"Yes" when @done, else "No"'), undefined, "two texts with words between them: a sentence");

// The screen as declared: names, labels, conditions, the spec lines and the handlers behind an element.
const todo = doc("apps/02-todo.intent.dsl");
const screen = todo.screens[0].nodes;
assert.deepEqual(screen.map((n) => `${n.kind} ${n.name}`), ["heading ", "field draft", "button add", "select filter", "list shown", "text empty", "text remaining"]);
const add = find(screen, "add")!;
assert.equal(add.enabledWhen, "@draft is not blank");
assert.match(add.spec.text, /^button\(add, "Add"\) \{\n {4}enabledWhen/, "the element's own lines, as written");
assert.equal(add.spec.file, "apps/02-todo.intent.dsl");
assert.match(add.handlers![0].text, /^on\(click, add\) \{[\s\S]*step\("clear @draft"\)\n\}$/, "what a click does, in the spec's words");
assert.deepEqual(find(screen, "filter")!.options!.map((o) => o.value), ["All", "Open", "Finished"]);
assert.match(find(screen, "shown")!.says!, /^the @items that match @filter/, "a derived list carries its sentence");
assert.equal(find(screen, "empty")!.when, "@shown is empty");
// At the start: the state's defaults, and nothing about what the app computes.
assert.deepEqual(todo.start, { draft: { v: "", age: "start" }, filter: { v: "All", age: "start" } });

// An example as moments: a step, what it did, and what its `see` lines promise.
const adding = todo.examples.find((e) => e.name === "adding an item")!.moments;
assert.deepEqual(adding.map((m) => m.step?.text ?? "start"), ["start", 'type("  Milk ", into = draft)', "click(add)"]);
assert.deepEqual(adding[1].facts.draft, { v: "  Milk ", age: "did" }, "typed text is the step's own doing");
assert.equal(adding[1].facts.filter.age, "before", "what was known before a step is from before it");
assert.equal(adding[2].step!.addr, "add", "the element the next step is taken on");
assert.deepEqual(adding[2].facts.shown, { keys: ["1"], hidden: false, age: "seen" });
assert.deepEqual(adding[2].facts["shown#1/title"], { v: "Milk", hidden: false, age: "seen" });
assert.deepEqual(adding[2].facts.draft, { v: "", hidden: false, age: "seen" });
assert.equal(adding[0].facts.shown, undefined, "a later step never changes an earlier picture");
const removing = todo.examples.find((e) => e.name === "removing and the empty message")!.moments;
assert.equal(removing[2].facts.empty.hidden, true);
assert.equal(removing[3].step!.addr, "shown#1/remove");
assert.deepEqual(removing[3].facts.shown.keys, [], "`rows = 0`: the rows are gone");
assert.equal(removing[3].facts.empty.hidden, false);
const blank = todo.examples.find((e) => e.name === "blank drafts cannot be added")!.moments;
assert.equal(blank[0].facts.add.enabled, false);
assert.equal(blank[2].facts.add.enabled, true);

// Seed rows are known, with the texts they fill in; several screens are followed by `open`, `see(screen, …)` and what is seen.
const pages = doc("apps/19-ticket-pages.intent.dsl");
assert.deepEqual(pages.screens.map((s) => `${s.name} ${s.path}`), ["list /", "ticket /tickets/{id}"]);
assert.deepEqual(pages.start.tickets.keys, ["1", "2", "3"]);
assert.equal(pages.start["tickets#2/subject"].v, "Invoice shows wrong VAT");
assert.equal(pages.start["tickets#3/status"].v, "Solved", "a choice shows its label");
const walk = pages.examples[0].moments;
assert.deepEqual(walk.map((m) => `${m.screen} ${m.path ?? "?"}`), ["list /", "ticket /tickets/2", "list /"]);
assert.equal(walk[1].step!.addr, "tickets#2/open");
assert.deepEqual(pages.examples[1].moments.slice(0, 2).map((m) => `${m.screen} ${m.path}`), ["list /", "ticket /tickets/3"], "`open` goes to the screen its address matches");

// A row inside a row has an address of its own.
const lists = doc("apps/32-checklists.intent.dsl");
assert.equal(lists.start["tasks#1/items#2/label"].v, "Eggs");
assert.equal(lists.start["tasks#1/items#2/done"].checked, true);
assert.deepEqual(lists.start["tasks#2/items"].keys, []);

// The page: one file with the document and its viewer, and the viewer draws only what is known.
const html = wireframeHtml(load(join(ROOT, "apps/02-todo.intent.dsl")).app!);
assert.ok(!/<script[^>]+src=|<link/.test(html), "one self-contained file");
assert.doesNotThrow(() => JSON.parse(html.match(/<script type="application\/json" id="doc">([\s\S]*?)<\/script>/)![1]));
const viewer = await import(pathToFileURL(join(ROOT, "runtime/wireframe/page.js")).href);
const first = viewer.page(todo, { ex: -1, at: 0, pick: null }) as string;
assert.match(first, /data-el="add"/, "every box keeps its spec name");
assert.match(first, /class="hole" title="number of @items not @done"/, "a computed value is a placeholder with its sentence");
assert.match(first, /class="[^"]*maybe[^"]*" data-id="\d+" data-el="empty"/, "an element with a condition is drawn as maybe");
const played = viewer.page(todo, { ex: 0, at: 1, pick: null }) as string;
assert.match(played, /class="el el-button next"[^>]*data-el="add"/, "the next step's element is the one to click");
assert.match(played, /next: click\(add\)/);
const after = viewer.page(todo, { ex: 0, at: 2, pick: null }) as string;
assert.match(after, /data-addr="shown#1\/title"><span class="val">Milk</, "a seen value is drawn");
assert.match(after, />1 left</);
assert.match(viewer.page(todo, { ex: 4, at: 2, pick: null }), /^(?![\s\S]*data-el="empty")/, "a hidden element is not drawn");

// Two looks of the same boxes: a rough sketch, and the look of a common UI kit with the spec's design.
assert.match(first, /class="canvas look-ui" style="[^"]*--brand-600:#4f46e5/, "the polished look, in the design's colours (indigo without a design)");
const sketch = viewer.page(todo, { ex: -1, at: 0, pick: null, look: "sketch" }) as string;
assert.match(sketch, /class="canvas look-sketch"/);
const boxes = (h: string) => [...h.matchAll(/data-addr="([^"]*)"/g)].map((m) => m[1]);
assert.deepEqual(boxes(sketch), boxes(first), "both looks draw the same elements");
assert.equal(wireframe(load(join(ROOT, "apps/12-helpdesk-bundled.intent.dsl")).app!).design.vars["neutral-500"], "#64748b", "a design's colour roles are its palettes");

// Layout words (`align`, `width`), and what lies over a screen (a dialog, a drawer, a toast).
const dir = mkdtempSync(join(tmpdir(), "intent-wireframe-"));
const spec = join(dir, "layout.intent.dsl");
writeFileSync(spec, readFileSync(join(ROOT, "tests/checker/layout.intent.dsl"), "utf8").split("\n").filter((l) => !/expect: /.test(l)).join("\n"));
const layout = wireframe(load(spec, { ignoreLock: true }).app!);
rmSync(dir, { recursive: true, force: true });
assert.equal(find(layout.screens[0].nodes, "bar")!.align, "between");
assert.equal(find(layout.screens[0].nodes, "ask")!.width, "narrow");
const all = viewer.page(layout, { ex: -1, at: 0, pick: null }) as string;
assert.match(all, /class="el el-section as-toolbar al-between rowish"/);
assert.match(all, /class="el el-text al-center[^"]*"[^>]*data-el="hint"/);
assert.match(all, /class="frame state"[\s\S]*dialog when @open[\s\S]*class="layer layer-dialog"><section class="el el-section as-dialog w-narrow/, "among all screens a dialog is a state of its own, in its own window");
assert.ok(!/layer-dialog/.test(viewer.page(layout, { ex: 0, at: 0, pick: null })), "while an example plays, a dialog nobody has seen is not drawn");
assert.match(viewer.page(layout, { ex: 0, at: 1, pick: null }), /class="layer layer-dialog">[\s\S]*data-el="name"/, "it lies over the screen once a see says it is shown");
assert.match(viewer.page(layout, { ex: 0, at: 2, pick: null }), /class="layer layer-dialog">[\s\S]*class="el el-button as-primary al-end next"/, "and while the next step is taken inside it");
assert.ok(!/layer-dialog/.test(viewer.page(layout, { ex: 0, at: 3, pick: null })), "and is gone when a see says hidden");

// The command: a file per spec; a spec without a screen has nothing to draw.
const intent = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, "compiler/cli.ts"), ...args], { cwd: ROOT, encoding: "utf8" });
const out = intent("wireframe", "apps/02-todo.intent.dsl", "--stdout");
assert.equal(out.status, 0, out.stderr);
assert.equal(out.stdout, html, "stdout is the page; the check's report goes to stderr");
assert.match(intent("wireframe", "apps/02-todo.intent.dsl", "--stdout", "--look", "sketch").stdout, /"look":"sketch"/, "--look says which look the page opens in");
const api = intent("wireframe", "apps/api/desk-api.intent.dsl", "--stdout");
assert.notEqual(api.status, 0);
assert.match(api.stderr, /nothing to draw: it has no screen/);
console.log("ok wireframe: screens as declared, defaults and seed rows, examples as moments, the viewer, the command");
