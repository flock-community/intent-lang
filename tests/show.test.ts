// `intent show <bundle name or file>`: a module's contract, never its body. The output is pinned for a bundle
// whose component implements a contract of another file (std.list), a service with starting rows, a layer and a
// platform (tests/show/*.txt; `node tests/show.test.ts --update` writes them again, and the diff says what
// users will now read).
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { show } from "../compiler/show.ts";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const update = process.argv.includes("--update");
const PINNED: [target: string, file: string][] = [
  ["std.list", "std.list.txt"],
  ["apps/api/recipes-api.intent.dsl", "recipes-api.txt"],
  ["std.http.apiKey", "std.http.apiKey.txt"],
  ["std.crypto", "std.crypto.txt"],
];
for (const [target, file] of PINNED) {
  const r = show(target);
  assert.ok(r.text !== undefined, `intent show ${target}: ${r.problem}`);
  const pinned = join("tests/show", file);
  if (update || !existsSync(pinned)) writeFileSync(pinned, r.text!);
  assert.equal(r.text, readFileSync(pinned, "utf8"), `intent show ${target} changed (tests/show/${file}); if intended: node tests/show.test.ts --update`);
}
const text = (target: string) => show(target).text ?? assert.fail(`intent show ${target}: ${show(target).problem}`);

// A bundle's name is found as an import finds it; a path is that file: the same module, the same text.
assert.equal(text("lib/std/list.intent.dsl"), text("std.list"));
assert.equal(text("lib/std/http/apiKey.intent.dsl"), text("std.http.apiKey"));
// The contract, never the body: what the component keeps, derives, shows and does is not there.
const list = text("std.list");
for (const body of ["has(page", "derive {", "let(", "step(", "on(click", "enabledWhen", "Page {current}"]) assert.ok(!list.includes(body), `the body of Pager is not shown (${body})`);
assert.ok(list.includes("// implements std.pager (lib/std/pager.intent.dsl)"), "a component that implements a contract of another file says which");
assert.ok(list.includes('contract {\n    param(items, List(T), "the list to show one page at a time: a state or derived list")') && list.includes('    example("an empty list has one page") {'), "and shows that contract as the block a spec holds");
// The second library shows the same contract: only what is said about the component differs.
const contractOf = (t: string) => t.slice(t.indexOf("contract {"));
assert.equal(contractOf(text("ui.paging")), contractOf(list), "std.list and ui.paging show one contract");
// A component with a block of its own shows that block; a look shows its words.
assert.match(text("ui.controls"), /\/\/ component Stepper: a sealed component .*\n\/\/ A number from 0 up to a highest value, one step at a time\.\ncontract \{\n    param\(highest, Int, "the highest value the number can reach", default = 10\)/);
assert.match(text("support.tickets"), /\/\/ its types\nchoice\(Priority, Urgent, High, Normal, Low\)\n[\s\S]*\/\/ component PriorityBadge, as = badge: a look for elements \(`as = PriorityBadge`\)/);
// A contract of its own is its contract, whole.
assert.ok(text("std.pager").startsWith("// contract std.pager (lib/std/pager.intent.dsl): the contract of a component (a component names it with `implements`)\n\ncontract(std.pager, of = T) {\n"));
assert.ok(text("support.ticketsApi").startsWith("// contract support.ticketsApi (lib/support/ticketsApi.intent.dsl): the contract of a service"));
// A service: its contract (here the one it implements), the types that contract names, and its rows. No endpoint's steps.
const recipes = text("apps/api/recipes-api.intent.dsl");
assert.ok(recipes.includes("// implements kitchen.recipesApi (lib/kitchen/recipesApi.intent.dsl)") && recipes.includes('        row(2, "Tea", 1, ') && !recipes.includes("answer("), "a service: what it implements, its starting rows, no steps");
// A screen app: its elements by kind and name, what it uses, and its data; no label, no sentence, no handler.
const ui = text("apps/15-tickets-ui.intent.dsl");
assert.ok(ui.includes("// uses support.ticketsApi as tickets (lib/support/ticketsApi.intent.dsl)") && ui.includes("// its elements, by kind and name\nscreen {\n    field(draft)\n    button(add)\n") && ui.includes("// the data it starts with\nstate {\n"), "a screen app: its elements and its starting data");
assert.ok(!/\bon\(|step\(|"Add"/.test(ui.slice(ui.indexOf("screen {"), ui.indexOf("// the data"))), "no label and no handler among the elements");
// An app that calls through a layer says so; a job shows its state.
assert.match(text("apps/30-urgent-watch.intent.dsl"), /: a job\n[\s\S]*\/\/ uses notify\.alertsApi as alerts \(lib\/notify\/alertsApi\.intent\.dsl\), only raise, alertRaised\n\n\/\/ its state, as it starts\nstate \{\n    stored\(passedOn, Int, 0\)\n    has\(told, List\(Text\), listOf\(\)\)\n    has\(problem, Text, ""\)\n\}\n$/);
const through = ["apps/16-desk-ui.intent.dsl", "apps/18-checkout.intent.dsl"].map((f) => (existsSync(f) ? text(f) : "")).join("\n");
assert.match(through, /\/\/ uses \S+ as \w+ \(lib\/\S+\)(, only [\w, ]+)?, through the layer std\.\S+ \(lib\/\S+\)/, "a client's layer is named with the contract it wraps");
assert.match(text("apps/api/desk-api.intent.dsl"), /\/\/ behind the layer std\.http\.\w+ as \w+ \(lib\/std\/http\/\w+\.intent\.dsl\)/, "a service's layers are named");

// The command: the text on stdout; a name that is nothing, said plainly.
const cli = (...args: string[]) => spawnSync(process.execPath, [join(root, "compiler/cli.ts"), ...args], { cwd: root, encoding: "utf8" });
const out = cli("show", "std.list");
assert.equal(out.status, 0, out.stderr);
assert.equal(out.stdout, list);
const none = cli("show", "std.nothing");
assert.equal(none.status, 2);
assert.equal(none.stderr.trim(), "no bundle `std.nothing` (looked for lib/std/nothing.intent.dsl)");
assert.match(cli("show").stderr, /^usage: intent show <bundle name or file\.intent\.dsl>/);
console.log(`ok show: a module's contract, never its body (${PINNED.length} pinned: a bundle that implements a contract of another file, a service with rows, a layer, a platform; a contract, a look, a screen app, a job; by name and by path)`);
