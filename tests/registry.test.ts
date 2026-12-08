// Bundle versions are computed (STABILITY.md §6): `apiOf` is the surface, `nextVersion` compares it
// with the last release. Removing or changing an entry is a major version: a record field's type (in
// every bundle, not only a contract), a choice value's wire name, a bundle's `always` and change rules,
// a contract's events. Adding one is a minor; neither is a patch. And `intent publish` refuses a spec
// without a `language` line.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseSyntax } from "../compiler/parse.ts";
import { apiOf, docsOf, nextVersion, publish } from "../compiler/registry.ts";

const api = (src: string) => apiOf(parseSyntax(src).app);
const entry = (src: string) => ({ sha: "x", file: "x", requires: {}, published: "", api: api(src), examples: [] as string[] });
/** The version after 1.0.0 of `before`, when `after` is published. */
const bump = (before: string, after: string) => nextVersion(entry(before), "1.0.0", api(after), []);

// A bundle's state, screen and rules live in a component: its rules are on the surface under its name.
const bundle = (body: string) => `bundle(shop.items) {\n    purpose("Items for sale.")\n    language(2)\n\n${body}\n}\n`;
const items = `    choice(Size, Small(wire = "s"), Large(wire = "l"))

    record(Item) {
        has(id, Int)
        has(name, Text)
        has(size, Size)
    }

    component(Items) {
        contract {
            provides(count, Int, "how many items there are")
            operation(sort, "puts the items in order of their names")
            screen {
                list(shown)
            }
        }

        state {
            has(items, List(Item), listOf())
        }

        derive {
            let(count, Int, "the number of @items")
        }

        screen {
            list(shown, of = Item) {
                text(name)
            }
        }

        operation(sort) {
            step("sort @items by @name from A to Z")
        }

        always {
            rule("an @Item is never removed")
            rule("an @Item's @name never changes")
        }
    }`;
assert.deepEqual(parseSyntax(bundle(items)).diagnostics, [], "the bundle reads without a finding");

// The surface holds what the promise names.
const surface = api(bundle(items));
for (const e of ["field Item.name: Text", "field Item.size: Size", "wire Size.Small = s", "wire Size.Large = l", "always Items: an @Item is never removed", "always Items: an @Item's @name never changes"])
  assert.ok(surface.includes(e), `the surface has \`${e}\` (got ${surface.join("; ")})`);

// Unchanged: a patch.
assert.equal(bump(bundle(items), bundle(items)).version, "1.0.1");

// A sealed component's surface is its contract: what it is given, provides, can be asked and shows.
for (const e of ["component Items", "provides Items.count: Int", "operation Items.sort()", "element Items.shown: list"])
  assert.ok(surface.includes(e), `the surface has \`${e}\` (got ${surface.join("; ")})`);
assert.ok(!surface.some((e) => /Items\.items|state/.test(e)), `what is inside the component is not on the surface (got ${surface.join("; ")})`);
// What is inside may change freely: a patch.
let r = bump(bundle(items), bundle(items.replace("sort @items by @name from A to Z", "sort @items by @name from A to Z, and for equal names by @id")));
assert.equal(r.version, "1.0.1", `a changed operation body is a patch (${r.why})`);
r = bump(bundle(items), bundle(items.replace("has(items, List(Item), listOf())", "has(items, List(Item), listOf())\n            has(seen, Int, 0)")));
assert.equal(r.version, "1.0.1", `a state added inside is a patch (${r.why})`);
// A port removed or changed: major. A port added: minor.
const sealedNoSort = items.replace('            operation(sort, "puts the items in order of their names")\n', "").replace(/        operation\(sort\) \{\n.*\n        \}\n\n/, "");
assert.ok(!api(bundle(sealedNoSort)).includes("operation Items.sort()"), api(bundle(sealedNoSort)).join("; "));
assert.deepEqual(parseSyntax(bundle(sealedNoSort)).diagnostics, [], "the bundle without the operation reads");
r = bump(bundle(items), bundle(sealedNoSort));
assert.equal(r.version, "2.0.0", `a removed operation is major (${r.why})`);
assert.ok(r.why.includes("removed: operation Items.sort()"), r.why.join("; "));
r = bump(bundle(sealedNoSort), bundle(items));
assert.equal(r.version, "1.1.0", `an added operation is minor (${r.why})`);
r = bump(bundle(items), bundle(items.replace('provides(count, Int, "how many items there are")', 'provides(count, Decimal, "how many items there are")').replace("let(count, Int,", "let(count, Decimal,")));
assert.equal(r.version, "2.0.0", `a provided value's type change is major (${r.why})`);
// A param with a default may be added (minor); one that must be given, or another type, is major.
const limited = items.replace("        contract {\n", '        contract {\n            param(limit, Int, "how many items it shows", default = 5)\n');
assert.ok(api(bundle(limited)).includes("param Items.limit?") && api(bundle(limited)).includes("takes Items.limit: Int"), api(bundle(limited)).join("; "));
r = bump(bundle(items), bundle(limited));
assert.equal(r.version, "1.1.0", `an added param with a default is minor (${r.why})`);
r = bump(bundle(items), bundle(limited.replace(", default = 5", "")));
assert.equal(r.version, "2.0.0", `an added param that must be given is major (${r.why})`);
r = bump(bundle(limited), bundle(limited.replace("param(limit, Int,", "param(limit, Decimal,")));
assert.equal(r.version, "2.0.0", `a param's type change is major (${r.why})`);
r = bump(bundle(items), bundle(items.replace("                list(shown)\n", "")));
assert.equal(r.version, "2.0.0", `an element taken off the contract is major (${r.why})`);

// A record field's type changed in a (non-contract) bundle: major.
r = bump(bundle(items), bundle(items.replace("has(name, Text)", "has(name, Int)")));
assert.equal(r.version, "2.0.0", `a field type change is major (${r.why})`);
assert.ok(r.why.some((w) => w === "removed: field Item.name: Text"));

// A choice value's wire name changed: major.
r = bump(bundle(items), bundle(items.replace('Large(wire = "l")', 'Large(wire = "large")')));
assert.equal(r.version, "2.0.0", `a wire name change is major (${r.why})`);
assert.ok(r.why.includes("removed: wire Size.Large = l"));
// A wire name given where the value was its own: also major (the JSON changes).
r = bump(bundle(items.replace('Small(wire = "s")', "Small")), bundle(items));
assert.equal(r.version, "2.0.0");

// An `always` rule removed, or a change rule changed: major.
r = bump(bundle(items), bundle(items.replace('            rule("an @Item is never removed")\n', "")));
assert.equal(r.version, "2.0.0", `a removed change rule is major (${r.why})`);
r = bump(bundle(items), bundle(items.replace("an @Item's @name never changes", "an @Item's @size never changes")));
assert.equal(r.version, "2.0.0", `a changed change rule is major (${r.why})`);
// A `see` rule too.
const seen = items.replace("        always {\n", "        always {\n            see(shown, rows = atMost(5))\n");
assert.ok(api(bundle(seen)).includes("always Items: see shown has at most 5 rows"), api(bundle(seen)).join("; "));
r = bump(bundle(seen), bundle(seen.replace("atMost(5)", "atMost(6)")));
assert.equal(r.version, "2.0.0", `a changed \`see\` rule is major (${r.why})`);

// Adding a field, a choice value or a rule: minor.
r = bump(bundle(items), bundle(items.replace("        has(size, Size)\n", "        has(size, Size)\n        has(note, Text, \"\")\n")));
assert.equal(r.version, "1.1.0", `an added field is minor (${r.why})`);
r = bump(bundle(items), bundle(items.replace('            rule("an @Item is never removed")\n', '            rule("an @Item is never removed")\n            rule("an @Item\'s @size never changes")\n')));
assert.equal(r.version, "1.1.0", `an added rule is minor (${r.why})`);

// A contract's events: removing one, or changing its payload, is major; adding one is minor.
const contract = (events: string) => `contract(shop.itemsApi) {\n    purpose("Items over HTTP.")\n    language(2)\n\n    record(Item) {\n        has(id, Int)\n        has(name, Text)\n    }\n\n${events}\n\n    endpoint(listItems, GET, "/items", "the items") {\n        answers(200, List(Item))\n    }\n}\n`;
const two = '    event(itemAdded, Item, "an item was added")\n    event(itemGone, Item, "an item was removed")';
assert.ok(api(contract(two)).includes("event itemAdded: Item"));
r = bump(contract(two), contract('    event(itemAdded, Item, "an item was added")'));
assert.equal(r.version, "2.0.0", `a removed event is major (${r.why})`);
assert.ok(r.why.includes("removed: event itemGone: Item"));
r = bump(contract(two), contract('    event(itemAdded, Item, "an item was added")\n    event(itemGone, Int, "an item was removed")'));
assert.equal(r.version, "2.0.0", `a changed event payload is major (${r.why})`);
r = bump(contract('    event(itemAdded, Item, "an item was added")'), contract(two));
assert.equal(r.version, "1.1.0", `an added event is minor (${r.why})`);
// A port's sentence is what its reader is told, and no part of the surface: a changed sentence alone is a patch.
assert.deepEqual(parseSyntax(contract(two)).diagnostics, []);
assert.deepEqual(docsOf(parseSyntax(contract(two)).app), { "event itemAdded": "an item was added", "event itemGone": "an item was removed", "endpoint listItems": "the items" });
assert.ok(!api(contract(two)).some((l) => /an item was|the items/.test(l)), "a sentence is no line of the surface");
r = bump(contract(two), contract(two.replace("an item was removed", "an item is gone, for everyone")));
assert.equal(r.version, "1.0.1", `a changed sentence is a patch (${r.why})`);

// The bundles of lib/ compute a surface with every kind of entry they have.
const alerts = api(readFileSync(new URL("../lib/notify/alerts.intent.dsl", import.meta.url), "utf8"));
assert.ok(alerts.includes("wire Level.Urgent = urgent") && alerts.includes("field Alert.level: Level"), alerts.join("; "));
const alertsApi = api(readFileSync(new URL("../lib/notify/alertsApi.intent.dsl", import.meta.url), "utf8"));
assert.ok(alertsApi.includes("event alertRaised: Alert"), alertsApi.join("; "));

// `intent publish` needs the `language` line (`language(2)`; the schema asks for it too, publish says so itself).
const dir = mkdtempSync(join(tmpdir(), "registry-test-"));
const file = join(dir, "items.intent.dsl");
writeFileSync(file, bundle(items).replace("    language(2)\n", ""));
await assert.rejects(publish(file, join(dir, "registry"), () => "sha", []), /does not say its language: a published spec says the language version it needs/);
writeFileSync(file, bundle(items));
const p = await publish(file, join(dir, "registry"), () => "sha", []);
assert.equal(p.version, "1.0.0");

// A union (1.1): its variants and the tag's name on the wire are surface; a map's type is spelled out.
{
  const api = apiOf(parseSyntax(readFileSync("lib/jobs/schedulesApi.intent.dsl", "utf8")).app);
  for (const line of ["union Trigger.Daily", "union Trigger.Weekly", "wire Trigger.kind = daily", "field Schedule.trigger: Trigger"]) assert.ok(api.includes(line), `${line} in ${api.join(" | ")}`);
  const renamed = apiOf(parseSyntax(readFileSync("lib/jobs/schedulesApi.intent.dsl", "utf8").replace('Daily(wire = "daily")', 'Daily(wire = "day")')).app);
  assert.match(nextVersion({ api, examples: [] } as never, "1.0.0", renamed, []).version, /^2\./, "a variant's wire name changed: major");
  assert.ok(apiOf(parseSyntax(readFileSync("lib/prefs/themeApi.intent.dsl", "utf8")).app).some((l) => /Map Color/.test(l)), "Map Color is spelled out");
}
console.log("ok registry: field types, wire names, always and change rules, a contract's events, and a union's variants are part of a bundle's version; publish needs a `language` line");
