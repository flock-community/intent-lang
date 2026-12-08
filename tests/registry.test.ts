// Bundle versions are computed (STABILITY.md §6): `apiOf` is the surface, `nextVersion` compares it
// with the last release. Removing or changing an entry is a major version: a record field's type (in
// every bundle, not only a contract), a choice value's wire name, a bundle's `always` and change rules,
// a contract's events. Adding one is a minor; neither is a patch. And `intent publish` refuses a spec
// without a `language` line. Every version says the language its text is written in: another language
// than the last release is a major version, a version of another language is never picked or read, and
// the consumer example installs and checks as a project of its own.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseSyntax } from "../compiler/parse.ts";
import { apiOf, docsOf, languageOf, newestReadable, nextVersion, publish, selectVersions, type IndexEntry, type RegistryIndex } from "../compiler/registry.ts";
import { sha } from "../compiler/load.ts";

const api = (src: string) => apiOf(parseSyntax(src).app);
const entry = (src: string): IndexEntry => ({ sha: "x", file: "x", language: 3, requires: {}, published: "", api: api(src), examples: [] as string[] });
/** The version after 1.0.0 of `before`, when `after` is published. */
const bump = (before: string, after: string) => nextVersion(entry(before), "1.0.0", api(after), []);

// A bundle's state, screen and rules live in a component: its rules are on the surface under its name.
const bundle = (body: string) => `bundle(shop.items) {\n    purpose("Items for sale.")\n    language(3)\n\n${body}\n}\n`;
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
const contract = (events: string) => `contract(shop.itemsApi) {\n    purpose("Items over HTTP.")\n    language(3)\n\n    record(Item) {\n        has(id, Int)\n        has(name, Text)\n    }\n\n${events}\n\n    endpoint(listItems, GET, "/items", "the items") {\n        answers(200, List(Item))\n    }\n}\n`;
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

// `intent publish` needs the `language` line (`language(3)`; the schema asks for it too, publish says so itself),
// refuses a spec of another language, and records the language with the version.
const dir = mkdtempSync(join(tmpdir(), "registry-test-"));
const file = join(dir, "items.intent.dsl");
writeFileSync(file, bundle(items).replace("    language(3)\n", ""));
await assert.rejects(publish(file, join(dir, "registry"), () => "sha", []), /does not say its language: a published spec says the language it is written in \(`language\(3\)`\)/);
writeFileSync(file, bundle(items).replace("language(3)", "language(2)"));
await assert.rejects(publish(file, join(dir, "registry"), () => "sha", []), /items\.intent\.dsl: this compiler reads language 3: `language\(3\)`\. Language 2 is no longer read/);
writeFileSync(file, bundle(items));
const p = await publish(file, join(dir, "registry"), () => "sha", []);
assert.equal(p.version, "1.0.0");
assert.equal((JSON.parse(readFileSync(join(dir, "registry/index.json"), "utf8")) as RegistryIndex).bundles["shop.items"].versions["1.0.0"].language, 3, "the entry says its language");

// ---------------------------------------------------------------- the language of a version
// Another language than the last release was written in is a breaking change, whatever else changed.
r = nextVersion({ ...entry(bundle(items)), language: 2 }, "1.4.2", api(bundle(items)), []);
assert.deepEqual(r, { version: "2.0.0", why: ["the language changed: 1.4.2 is written in language 2, this version in language 3"] });
assert.equal(nextVersion(entry(bundle(items)), "1.4.2", api(bundle(items)), []).version, "1.4.3", "the same language, nothing changed: a patch");
// An index from before its entries said their language holds language 2.
assert.equal(languageOf({}), 2);
{
  const v = (language: number, requires: Record<string, string> = {}): IndexEntry => ({ sha: "x", file: "x", language, requires, published: "", api: [], examples: [] });
  const index: RegistryIndex = {
    bundles: {
      "shop.items": { versions: { "1.0.0": v(2), "1.1.0": v(2), "2.0.0": v(3), "2.1.0": v(3) } },
      // (a line of one major that changed language halfway: the rule makes it a major, but an index may hold it)
      "shop.mixed": { versions: { "1.0.0": v(2), "1.1.0": v(3) } },
      "shop.old": { versions: { "1.0.0": v(2) } },
      "shop.desk": { versions: { "1.0.0": v(3, { "shop.items": "1.0" }), "2.0.0": v(3, { "shop.items": "2.0" }) } },
    },
  };
  const select = (...requires: [string, string][]) => selectVersions({ name: "p", requires: requires.map(([name, version], i) => ({ name, version, line: i + 1 })) }, index);
  // A range never picks a version of another language: it is one problem that names the newest version in language 3.
  let got = select(["shop.items", "1.0"]);
  assert.deepEqual([...got.selected], []);
  assert.deepEqual(got.problems, ["shop.items 1.0: the versions that satisfy it (1.0.0, 1.1.0) are written in language 2, and this compiler reads language 3: language 2 is no longer read; the newest version of shop.items in language 3 is 2.1.0: require `shop.items 2.1` in intent.project, then run `intent install`"]);
  got = select(["shop.items", "2.0"]);
  assert.deepEqual([[...got.selected], got.problems], [[["shop.items", "2.0.0"]], []], "minimal version selection, among the versions of language 3");
  got = select(["shop.mixed", "1.0"]);
  assert.deepEqual([[...got.selected], got.problems], [[["shop.mixed", "1.1.0"]], []], "the lowest version that satisfies the range and is written in language 3");
  got = select(["shop.old", "1.0"]);
  assert.deepEqual(got.problems, ["shop.old 1.0: the version that satisfies it (1.0.0) is written in language 2, and this compiler reads language 3: language 2 is no longer read; no version of shop.old is published in language 3 yet"]);
  // What a selected version requires is held to the same rule.
  got = select(["shop.desk", "1.0"]);
  assert.deepEqual([...got.selected], [["shop.desk", "1.0.0"]]);
  assert.match(got.problems.join("\n"), /^shop\.items 1\.0: the versions that satisfy it \(1\.0\.0, 1\.1\.0\) are written in language 2/);
  got = select(["shop.desk", "2.0"]);
  assert.deepEqual([[...got.selected].sort(), got.problems], [[["shop.desk", "2.0.0"], ["shop.items", "2.0.0"]], []]);
  // A version that is not there at all is said as before.
  assert.deepEqual(select(["shop.items", "3.0"]).problems, ["no published version of shop.items satisfies 3.0 (published: 1.0.0, 1.1.0, 2.0.0, 2.1.0)"]);
  assert.equal(newestReadable(index, "shop.items"), "2.1.0");
  assert.equal(newestReadable(index, "shop.old"), undefined);
}

// ---------------------------------------------------------------- this repository's registry
// A published version stays where it is, and its entry says the language its text says. A version in language 3
// is the text that was published (it has the hash the index holds; the versions from before dsl-lang were
// rewritten into it once, so theirs is the hash of what was published then). Every bundle has a version in
// language 3, and such a version requires versions in language 3 only.
const ROOT = new URL("..", import.meta.url).pathname;
const registry = JSON.parse(readFileSync(join(ROOT, "registry/index.json"), "utf8")) as RegistryIndex;
let published = 0;
for (const [name, b] of Object.entries(registry.bundles)) {
  for (const [version, e] of Object.entries(b.versions)) {
    const text = readFileSync(join(ROOT, "registry", e.file), "utf8");
    if (e.language === 3) assert.equal(sha(text), e.sha, `${name} ${version} is the text that was published`);
    assert.equal(String(e.language), text.match(/^[ \t]*language\(([^)\s]+)\)[ \t]*$/m)?.[1], `${name} ${version}: the index says the language its text says`);
    assert.equal(parseSyntax(text).diagnostics.some((d) => d.code === "LANGUAGE"), e.language !== 3, `${name} ${version}: read if and only if it is language 3`);
    if (e.language === 3) for (const [dep, v] of Object.entries(e.requires)) assert.equal(languageOf(registry.bundles[dep].versions[v]), 3, `${name} ${version} requires ${dep} ${v}, a version in language 3`);
    published++;
  }
  assert.ok(newestReadable(registry, name), `${name} has a version in language 3`);
}
assert.ok(published >= 26, `only ${published} published versions`);

// ---------------------------------------------------------------- the consumer example
// `examples/consumer` is a project of its own: it requires the published helpdesk and refines it, with no
// `lib/`. As the tools' guide says: `intent install`, then `intent check`, in its folder. Run here on a copy
// (with the registry beside it, as its `intent.project` names it); the lock it commits is the lock an install writes.
{
  const tmp = mkdtempSync(join(tmpdir(), "consumer-"));
  try {
    const project = join(tmp, "examples/consumer");
    mkdirSync(project, { recursive: true });
    for (const f of readdirSync(join(ROOT, "examples/consumer")).filter((f) => !f.startsWith("."))) cpSync(join(ROOT, "examples/consumer", f), join(project, f));
    cpSync(join(ROOT, "registry"), join(tmp, "registry"), { recursive: true });
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("INTENT_")));
    const intent = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, "compiler/cli.ts"), ...args], { cwd: project, encoding: "utf8", env });
    const committed = readFileSync(join(project, "intent.lock"), "utf8");
    const requires = readFileSync(join(project, "intent.project"), "utf8").match(/^\s*support\.helpdesk\s+(\S+)$/m)![1];
    assert.equal(requires, newestReadable(registry, "support.helpdesk")!.split(".").slice(0, 2).join("."), "the consumer requires the helpdesk in language 3");
    let run = intent("install", "desk.intent.dsl");
    assert.equal(run.status, 0, `intent install in examples/consumer:\n${run.stdout}${run.stderr}`);
    for (const dep of ["support.helpdesk", "support.tickets", "std.list", "std.pager", "std.feedback", "ui.admin"]) assert.match(run.stdout, new RegExp(`^${dep.replace(".", "\\.")} \\d+\\.\\d+\\.\\d+  → \\.intent/deps/`, "m"), `${dep} is installed`);
    assert.equal(readFileSync(join(project, "intent.lock"), "utf8"), committed, "examples/consumer/intent.lock is what `intent install desk.intent.dsl` writes there now (run it in examples/consumer after a change of the reference, the model or the registry)");
    run = intent("check", "desk.intent.dsl");
    assert.equal(run.status, 0, `intent check in examples/consumer:\n${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /^desk\.intent\.dsl: ok — 0 error\(s\), 2 warning\(s\)$/m, run.stdout);
    // (the two: its override of `pageTitle` is checked by two examples of the base that it keeps; they still pass)
    assert.deepEqual(run.stdout.split("\n").filter((l) => / (warning|error) /.test(l)).map((l) => l.match(/ (?:warning|error) ([A-Z_]+)/)![1]), ["OVERRIDES_PROOF", "OVERRIDES_PROOF"]);

    // A lock from before the language changed pins versions in language 2. They are not read: the spec gets one
    // error, on the line that names the bundle, with the version to move to. And such a requirement installs nothing.
    writeFileSync(join(project, "intent.project"), readFileSync(join(project, "intent.project"), "utf8").replace(/support\.helpdesk\s+\S+/, "support.helpdesk 1.0"));
    const before = committed.split("\n").filter((l) => l.startsWith("#") || l.startsWith("@language") || l.startsWith("@model")).join("\n") + "\nsupport.helpdesk  1.1.0 sha256:" + registry.bundles["support.helpdesk"].versions["1.1.0"].sha + "  .intent/deps/support.helpdesk@1.1.0.intent.dsl\n";
    writeFileSync(join(project, "intent.lock"), before);
    cpSync(join(ROOT, "registry", registry.bundles["support.helpdesk"].versions["1.1.0"].file), join(project, ".intent/deps/support.helpdesk@1.1.0.intent.dsl"));
    run = intent("check", "desk.intent.dsl");
    assert.equal(run.status, 1);
    assert.deepEqual(run.stdout.split("\n").filter((l) => / (warning|error) /.test(l)), [`desk.intent.dsl:5:1: error LANGUAGE: support.helpdesk 1.1.0 is written in language 2, and this compiler reads language 3: language 2 is no longer read; the newest version of support.helpdesk in language 3 is ${newestReadable(registry, "support.helpdesk")}: require \`support.helpdesk ${requires}\` in intent.project, then run \`intent install\``], run.stdout);
    run = intent("install", "desk.intent.dsl");
    assert.equal(run.status, 1);
    assert.equal(run.stdout.trim(), `problem: support.helpdesk 1.0: the versions that satisfy it (1.0.0, 1.1.0) are written in language 2, and this compiler reads language 3: language 2 is no longer read; the newest version of support.helpdesk in language 3 is ${newestReadable(registry, "support.helpdesk")}: require \`support.helpdesk ${requires}\` in intent.project, then run \`intent install\``);
    assert.equal(readFileSync(join(project, "intent.lock"), "utf8"), before, "an install that cannot be met leaves the lock as it was");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// A union: its variants and the tag's name on the wire are surface; a map's type is spelled out.
{
  const api = apiOf(parseSyntax(readFileSync("lib/jobs/schedulesApi.intent.dsl", "utf8")).app);
  for (const line of ["union Trigger.Daily", "union Trigger.Weekly", "wire Trigger.kind = daily", "field Schedule.trigger: Trigger"]) assert.ok(api.includes(line), `${line} in ${api.join(" | ")}`);
  const renamed = apiOf(parseSyntax(readFileSync("lib/jobs/schedulesApi.intent.dsl", "utf8").replace('Daily(wire = "daily")', 'Daily(wire = "day")')).app);
  assert.match(nextVersion({ api, examples: [] } as never, "1.0.0", renamed, []).version, /^2\./, "a variant's wire name changed: major");
  assert.ok(apiOf(parseSyntax(readFileSync("lib/prefs/themeApi.intent.dsl", "utf8")).app).some((l) => /Map Color/.test(l)), "Map Color is spelled out");
}
console.log(`ok registry: field types, wire names, always and change rules, a contract's events, and a union's variants are part of a bundle's version; publish needs a \`language\` line; a version says its language (${published} published versions), another language is a major version and is never picked or read; examples/consumer installs and checks`);
