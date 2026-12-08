// The language (language 3): an Intent spec is written in dsl-lang (`*.intent.dsl`, compiler/dsl/). What is promised:
// 1. `.dsl/intent.json` is the schema the compiler checks against, and it is a schema dsl-lang can use.
// 2. The parser reads dsl-lang as dsl-lang does.
// 3. Every spec of this repository is dsl-lang, reads line for line, and printed again means the same;
//    nothing is left of the form before it.
// 4. A wrong spec is told so on the line that is wrong.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "../compiler/load.ts";
import { parse, parseSyntax } from "../compiler/parse.ts";
import { printApp } from "../compiler/print.ts";
import { isDsl, lower, sentenceToCore } from "../compiler/dsl/lower.ts";
import { raise, sentenceToDsl } from "../compiler/dsl/raise.ts";
import { SCHEMA, schemaJson } from "../compiler/dsl/schema.ts";
import { checkSchema, parseDsl } from "../compiler/dsl/syntax.ts";
import type { App } from "../compiler/ast.ts";
import { actionText, makeTraces } from "../compiler/fuzz.ts";
import { apiTraces, callText } from "../compiler/api.ts";

/** What a spec means: the app as it is read, without where each thing stands. */
const meaning = (app: App): string => {
  const skip = new Set(["line", "sigLine", "stepLines", "ruleLines", "language"]);
  const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).filter((k) => !skip.has(k)).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])])) : v);
  return JSON.stringify(sorted(app));
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(ROOT);

// ---- 1. the schema
assert.equal(readFileSync(".dsl/intent.json", "utf8"), schemaJson(), ".dsl/intent.json is not the schema of compiler/dsl/schema.ts: run `intent schema --write`");
for (const r of SCHEMA.root) assert.ok(SCHEMA.keywords[r], `root \`${r}\` is not a keyword`);
for (const [name, k] of Object.entries(SCHEMA.keywords)) {
  for (const b of k.block ?? []) assert.ok(SCHEMA.keywords[b], `\`${b}\`, in the block of \`${name}\`, is not a keyword`);
  for (const b of [...(k.required ?? []), ...(k.single ?? [])]) assert.ok(k.block?.includes(b), `\`${b}\` is required or single in \`${name}\`, but not in its block`);
  for (const a of k.arguments ?? []) assert.ok(["string", "number", "boolean", "any"].includes(a), `\`${name}\`: \`${a}\` is not a kind of argument`);
  assert.ok(k.description, `\`${name}\` has no description`);
}
// Every keyword can be reached from a root: none is declared and then allowed nowhere.
const reached = new Set<string>(SCHEMA.root);
for (const name of reached) for (const b of SCHEMA.keywords[name].block ?? []) reached.add(b);
assert.deepEqual(Object.keys(SCHEMA.keywords).filter((k) => !reached.has(k)), [], "keywords that stand nowhere");

// ---- 2. the syntax of dsl-lang
{
  const f = parseDsl('service("orders") {\n    replicas(3); strict\n    uses(a.b.Client, auth = true, x = null)\n    retry(backoff(seconds = 1.5), `x-key` = "a\\"b ${c}")\n} // done\n/* more */');
  assert.deepEqual(f.problems, []);
  const service = f.statements[0];
  assert.ok(service.kind === "call" && service.name === "service" && service.block);
  const [replicas, strict, uses, retry] = service.block.statements;
  assert.ok(replicas.kind === "call" && replicas.arguments[0].value.kind === "number" && replicas.arguments[0].value.value === 3);
  assert.ok(strict.kind === "call" && strict.name === "strict" && strict.arguments.length === 0);
  assert.ok(uses.kind === "call" && uses.arguments[0].value.kind === "qualified" && uses.arguments[0].value.path === "a.b.Client");
  assert.ok(uses.kind === "call" && uses.arguments[1].name === "auth" && uses.arguments[1].value.kind === "boolean" && uses.arguments[2].value.kind === "null");
  assert.ok(retry.kind === "call" && retry.arguments[0].value.kind === "call" && retry.arguments[1].name === "x-key");
  assert.ok(retry.kind === "call" && retry.arguments[1].value.kind === "string" && retry.arguments[1].value.value === 'a"b ${c}');
  assert.deepEqual(f.comments.map((c) => [c.text, c.block]), [["done", false], ["more", true]]);
  assert.deepEqual([service.range.start.line, replicas.range.start.line, replicas.range.start.column, uses.range.start.line], [1, 2, 5, 3]);
  // What is wrong is a problem, and the rest is still read.
  const bad = parseDsl('a("x) \nb(1 \nc { d(2) \n');
  assert.deepEqual(bad.problems.map((p) => [p.range.start.line, p.message]), [[1, "Missing '\"' to end the string"], [2, "Missing ')' to end the arguments of the call"], [3, "Missing '}' to close this block"]]);
  assert.equal(bad.statements.length, 3);
  assert.deepEqual(parseDsl("a b").problems.map((p) => p.message), ["Expected a line break or ';' before 'b'"]);
  assert.deepEqual(parseDsl("wait(30m)\nx(1_000, 0xFF, 1.5)").statements.map((s) => s.kind === "call" && s.arguments.map((a) => a.value.kind === "number" && a.value.value)), [[null], [1000, 255, 1.5]]);
  const sch = { root: ["a"], keywords: { a: { block: ["b", "c"], required: ["b"], single: ["c"] }, b: {}, c: {} } };
  assert.deepEqual(checkSchema(parseDsl("a { c\n c\n d\n }\nb\na { b { } }"), sch).map((p) => p.code), ["missing-keyword", "repeated-keyword", "unknown-keyword", "misplaced-keyword", "unexpected-block"]);
}

// ---- sentences: a text in a sentence stands between single quotes
for (const [dsl, core] of [
  ["set @toast to 'Reply sent'", 'set @toast to "Reply sent"'],
  ["for each of that chore's @steps, set its @label to 'Don't stop' and @done to true", 'for each of that chore\'s @steps, set its @label to "Don\'t stop" and @done to true'],
  ["@status is one of: 'a', 'b' ('c')", '@status is one of: "a", "b" ("c")'],
  ['keep "as it is" and \'this "one"\'', 'keep "as it is" and "this \\"one\\""'],
  ["the customers' names", "the customers' names"],
] as const)
  assert.equal(sentenceToCore(dsl), core);
for (const core of ['set @toast to "Reply sent"', 'add "it\'s" and "a \\"b\\"" to @xs', "that chore's @steps", 'show "Ticket #<id> solved", followed by " · notified"'])
  assert.equal(sentenceToCore(parseDslString(sentenceToDsl(core))), core, core);
function parseDslString(s: string): string {
  const v = parseDsl(`x(${s})`).statements[0];
  assert.ok(v.kind === "call" && v.arguments[0].value.kind === "string");
  return v.arguments[0].value.value;
}

// ---- 3. every spec of this repository reads line for line, and written again it means the same
const specs = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? specs(join(d, f)) : f.endsWith(".intent.dsl") ? [join(d, f)] : []));
let upgraded = 0;
let notRead = 0;
for (const f of ["apps", "lib", "examples", "registry", "tests/checker", "tests/ambiguity", "tests/harness"].flatMap(specs)) {
  const src = readFileSync(f, "utf8");
  assert.ok(isDsl(src), `${f} is not a spec`);
  // A published version stays as it was published. One of another language is not read: it gets the one error
  // of its `language` line, and nothing else. Everywhere else a spec is language 3.
  const says = src.match(/^[ \t]*language\(([^)\s]+)\)[ \t]*$/m);
  if (f.startsWith("registry/") && says && says[1] !== "3") {
    const line = src.slice(0, says.index! + says[0].length).split("\n").length;
    assert.deepEqual(parseSyntax(src).diagnostics.map((d) => `${d.line}:${d.code}`), [`${line}:LANGUAGE`], `${f}: a published version in language ${says[1]} is not read`);
    notRead++;
    continue;
  }
  assert.ok(!/language\((?!3\))/.test(src) || f.startsWith("tests/"), `${f} says another language than 3`);
  const low = lower(src);
  // Line for line: what the core form says on a line, the spec says on that line.
  assert.equal(low.text.split("\n").length, src.split("\n").length, `${f}: the core form has other lines`);
  if (parseSyntax(src).diagnostics.some((d) => d.level === "error")) continue; // a fixture that is wrong on purpose
  // Printed again from what the compiler read (the printer of `intent expand`), it is the same spec.
  const again = raise(low.text);
  assert.equal(meaning(parseSyntax(again).app), meaning(parseSyntax(src).app), `${f}: written again, it is another spec`);
  upgraded++;
}
assert.ok(upgraded >= 175, `only ${upgraded} specs were written again`);
// Nothing is left of the form before dsl-lang: no spec file, and a text in it is not a spec.
const old = (d: string): string[] => readdirSync(d).flatMap((f) => (f === "node_modules" || f === "runs" || f.startsWith(".") ? [] : statSync(join(d, f)).isDirectory() ? old(join(d, f)) : f.endsWith(".intent") ? [join(d, f)] : []));
assert.deepEqual(old("."), [], "a spec is a `.intent.dsl` file");
{
  const d = parseSyntax('app Old {\n  "An app in the line form."\n}\nstate {\n  n: Int = 0\n}\nscreen {\n  text n\n}\n').diagnostics;
  assert.deepEqual(d.map((x) => `${x.line}:${x.code}`), ["1:LANGUAGE"]);
  assert.match(d[0].message, /a spec is one statement, `app\(Name\) \{ … \}`/);
}

// ---- 4. a wrong spec is told so, on the line that is wrong
for (const f of readdirSync("tests/dsl").filter((x) => x.endsWith(".intent.dsl"))) {
  const src = readFileSync(join("tests/dsl", f), "utf8");
  const expected = src.split("\n").flatMap((l, i) => [...l.matchAll(/\/\/ expect: ([A-Z_]+)/g)].map((m) => `${i + 1}:${m[1]}`));
  const got = load(join("tests/dsl", f), { ignoreLock: true }).diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code}`);
  assert.deepEqual([...new Set(got)].sort(), [...new Set(expected)].sort(), `tests/dsl/${f}`);
}
// A contract's port without its sentence is told the line to write, in the spec's own names.
{
  const d = load("tests/dsl/contract-sentences.intent.dsl", { ignoreLock: true }).diagnostics;
  assert.equal(d.find((x) => x.line === 13)?.message, 'event `noteRemoved` needs its sentence: what happened, as the one who hears it reads it: `event(noteRemoved, Note, "what happened, in a sentence")`');
  assert.equal(d.find((x) => x.line === 20)?.message, 'endpoint `addNote` needs its sentence: what it does, as the one who calls it reads it: `endpoint(addNote, POST, "/notes", "what it does, in a sentence") { … }`');
}
// A contract of a component in a file of its own, and the component that names it (`implements`): each mistake
// is told at the component, with the line of the contract it does not keep.
{
  const d = load("tests/dsl/implements-component.intent.dsl", { ignoreLock: true }).diagnostics;
  const at = (line: number, code: string) => d.filter((x) => x.line === line && x.code === code && x.file === "tests/dsl/implements-component.intent.dsl").map((x) => x.message);
  assert.deepEqual(at(7, "CONTRACT"), [
    "the contract of Short provides `visible`, but the body has no state or derived value of that name: `let(visible, \"…\")` in `derive`, or `has(visible, …)` in `state` (`std.pager`, lib/std/pager.intent.dsl:7)",
    "the contract of Short has the operation `goTo`, but the body does not say what it does: `operation(goTo) { … }` (`std.pager`, lib/std/pager.intent.dsl:9)",
    "the contract of Short lists `button(next)`, but the body's screen has no `next` (`std.pager`, lib/std/pager.intent.dsl:15)",
  ]);
  assert.deepEqual(at(30, "DUPLICATE"), ["a module has one contract: the `contract` block of component Both, or `implements(std.pager)`, not both"]);
  assert.deepEqual(at(43, "SYNTAX"), ["`implements` is the first line of component Late: what follows it is the body"]);
  assert.match(at(49, "NO_CONTRACT")[0], /^component Bare has behaviour but no contract: its first block is `contract \{ … \}`, .* or its first line names a contract of another file \(`implements\(area\.name\)`\)/);
  assert.match(at(59, "UNKNOWN_NAME")[0], /^no contract `std\.noPager` \(looked for lib\/std\/noPager\.intent\.dsl\)/);
  assert.deepEqual(at(69, "BAD_BINDING"), ["`support.ticketsApi` is the contract of a service (its ports are endpoints): a component implements the contract of a component, which holds `param`, `provides`, `operation` and `screen`"]);
  assert.deepEqual(at(79, "BAD_BINDING"), ["lib/std/feedback.intent.dsl is not a contract (it starts with `bundle`): `implements` names a file that starts with `contract(std.feedback)`"]);
  assert.deepEqual(at(88, "CONTRACT"), ["component Untyped implements `std.pager`, which has `of = T` (lib/std/pager.intent.dsl:1), but the component has no type parameter: a component has the type parameters of its contract, by the same names"]);
  assert.match(at(108, "SYNTAX")[0], /^`implements` takes a contract's name, not a file: `implements\(area\.name\)`/);
  // Nothing is said in the contract's own file: a body that does not keep its contract does not run its examples.
  assert.deepEqual(d.filter((x) => x.level === "error" && x.file !== "tests/dsl/implements-component.intent.dsl").map((x) => `${x.file}:${x.line} ${x.code}`), []);
  const kinds = (f: string) => load(f, { ignoreLock: true }).diagnostics.filter((x) => x.level === "error").map((x) => `${x.line}: ${x.message}`);
  assert.deepEqual(kinds("tests/dsl/component-contract-mixed.intent.dsl"), ["11: a contract is of one kind: this one holds the ports of a component (`param`, line 6), so `endpoint`, which belongs to the contract of a service, does not stand in it: write the service's contract in a file of its own"]);
  assert.deepEqual(kinds("tests/dsl/service-contract-mixed.intent.dsl"), [
    "2: `of =` gives the type parameters of a component's contract (`param`, `provides`, `operation`, `screen`): the contract of a service has none",
    "9: a contract is of one kind: this one holds the ports of a service (`endpoint`, line 6), so `provides`, which belongs to the contract of a component, does not stand in it: write the component's contract in a file of its own (`contract(area.name) { param(…) provides(…) operation(…) screen { … } }`)",
  ]);
  assert.deepEqual(kinds("tests/dsl/import-component-contract.intent.dsl"), ["5: `std.pager` is the contract of a component, not a bundle: a component names it as its first line (`component(Name) { implements(std.pager) … }`), and an app imports the bundle that holds such a component; drop this `import`"]);
  // A contract of its own reads back as it was written (its header with its type parameter, its ports at the top).
  const pager = readFileSync("lib/std/pager.intent.dsl", "utf8");
  const read = load("lib/std/pager.intent.dsl", { ignoreLock: true });
  assert.deepEqual(read.diagnostics, [], "std.pager checks without a finding");
  assert.deepEqual(read.app!.componentContract!.typeParams, ["T"]);
  assert.deepEqual([read.app!.componentContract!.params.map((p) => p.name), read.app!.componentContract!.contract.provides.map((p) => p.name), read.app!.componentContract!.contract.operations.map((o) => o.name), read.app!.componentContract!.contract.elements.map((e) => e.name), read.app!.componentContract!.contract.examples.length], [["items", "size"], ["visible", "current"], ["goTo"], ["pageInfo", "previous", "next"], 6]);
  assert.ok(raise(lower(pager).text).startsWith("contract(std.pager, of = T) {\n"), "the header keeps its type parameter");
  // The component that implements it holds the same contract as a block would give it, and the body is its own.
  const list = load("lib/std/list.intent.dsl", { ignoreLock: true });
  assert.deepEqual(list.diagnostics, [], "std.list checks without a finding");
  const comp = list.app!.components.find((c) => c.name === "Pager")!;
  assert.deepEqual([comp.implements?.name, comp.params?.map((p) => p.name), comp.contract?.examples.length, comp.typeParams], ["std.pager", ["items", "size"], 6, ["T"]]);
  assert.deepEqual(list.bundles.map((b) => b.name), ["std.pager"], "the contract is what the bundle depends on (locked with it)");
}
// A service's contract block: each mistake is told where the line goes, in the spec's own names.
{
  const d = load("tests/dsl/service-contract.intent.dsl", { ignoreLock: true }).diagnostics;
  const at = (line: number, code: string) => d.find((x) => x.line === line && x.code === code)?.message;
  assert.equal(at(23, "SYNTAX"), "in the `contract` block an endpoint holds its params and its answers (`body(…)`, `answers(…)`); what happens stands in its body, after the block: `endpoint(clearNotes) { … }`");
  assert.equal(at(26, "CONTRACT"), "endpoint `countNotes` of the contract has no body: add `endpoint(countNotes) { … }` after the block, with its steps: what happens and what is answered");
  assert.equal(at(30, "SYNTAX"), 'in the `contract` block an endpoint has its method, its path and its sentence: `endpoint(firstNote, POST, "/path", "what it does, in a sentence") { … }`; its steps stand in `endpoint(firstNote) { … }`, after the block');
  assert.match(at(34, "SYNTAX") ?? "", /^`everyEndpoint` is not a port: the `contract` block of a service holds its events and its endpoints' signatures/);
  assert.equal(at(46, "SYNTAX"), 'an event stands in the app\'s `contract` block, with its sentence: `contract { event(noteChanged, Note, "what happened, in a sentence") }`');
  assert.equal(at(53, "CONTRACT"), "endpoint `addNote`: its params and its answers stand in the `contract` block; `endpoint(addNote) { … }` holds its steps");
  assert.equal(at(64, "CONTRACT"), 'endpoint `removeNote` is not in the app\'s `contract` block: the contract is the whole public surface. Add its line there first: `endpoint(removeNote, POST, "/path", "what it does, in a sentence") { … }`');
  assert.equal(at(68, "SYNTAX"), 'the method, path, params and answers of endpoint `lastNote` stand in the app\'s `contract` block, with its sentence, and its steps stay here under its name: `contract { endpoint(lastNote, GET, "/notes/last", "what it does, in a sentence") { … } }`, then `endpoint(lastNote) { … }`');
  const place = load("tests/dsl/service-contract-place.intent.dsl", { ignoreLock: true }).diagnostics;
  assert.deepEqual(place.filter((x) => x.level === "error").map((x) => x.message), ["the `contract` block is the app's first block, after `purpose`, `language`, `profile` and the imports: it stands above `state`"]);
  const two = load("tests/dsl/service-contract-two.intent.dsl", { ignoreLock: true }).diagnostics;
  assert.equal(two.find((x) => x.code === "DUPLICATE")?.message, "a module has one contract: the `contract` block, or `implements(notify.alertsApi)`, not both");
  // Without a contract an endpoint has no signature; a screen has no contract block.
  const bare = parseSyntax('app(A) {\n    purpose("x")\n    language(3)\n    profile(api)\n    endpoint(ping) {\n        answer("204")\n    }\n}\n').diagnostics;
  assert.equal(bare.find((x) => x.code === "CONTRACT")?.message, 'endpoint `ping` has no signature: the app has no contract. Start the app with `contract { endpoint(ping, POST, "/path", "what it does, in a sentence") { … } }`, or name the contract it implements: `implements(area.contract)`');
  const screen = parseSyntax('app(A) {\n    purpose("x")\n    language(3)\n    contract {\n        endpoint(ping, GET, "/ping", "answers") {\n            answers(204)\n        }\n    }\n    endpoint(ping) {\n        answer("204")\n    }\n}\n').diagnostics;
  assert.ok(screen.some((x) => x.line === 4 && x.code === "BAD_BINDING" && /^a `contract` block at the top of an app lists the endpoints and events of a service: add `profile\(api\)`/.test(x.message)));
  // The block and the bodies are one endpoint each, in the contract's order: its signature from the block (with
  // its line), its steps from the body; printed again it is the same service, block first.
  const src = readFileSync("apps/api/notices-api.intent.dsl", "utf8");
  const app = parseSyntax(src).app;
  assert.deepEqual(app.endpoints?.map((e) => [e.name, e.method, e.path, e.doc, e.steps.length > 0, e.sigLine! < e.line]), [
    ["post", "POST", "/notices", "posts a notice that stays for the given number of minutes; at most 3 an hour from one sender", true, true],
    ["list", "GET", "/notices", "the notices, latest first", true, true],
  ]);
  assert.deepEqual(app.events?.map((e) => [e.name, e.doc]), [["noticeExpired", "a notice's time was up, and it was removed"]]);
  const printed = printApp(app);
  assert.ok(printed.indexOf("    contract {\n        event(noticeExpired, Notice, \"a notice's time was up, and it was removed\")") > 0 && printed.indexOf("    contract {") < printed.indexOf("    record(Notice)"), printed);
  assert.ok(printed.includes("    endpoint(list) {\n        answer("), printed);
  assert.deepEqual(parseSyntax(printed).diagnostics.filter((x) => x.level === "error"), []);
  // An app that implements a contract of another file prints the same way: that contract, as its block.
  const impl = load("apps/api/tickets-api.intent.dsl", { ignoreLock: true }).app!;
  const implPrinted = printApp(impl);
  assert.ok(implPrinted.includes('        endpoint(createTicket, POST, "/tickets", "makes a ticket and announces it") {') && implPrinted.includes("    endpoint(createTicket) {"), implPrinted.slice(0, 2000));
}
// A layer's ports stand in its contract block, each with its sentence.
{
  const d = load("tests/checker/layer-errors.intent.dsl", { ignoreLock: true }).diagnostics;
  const at = (line: number) => d.find((x) => x.line === line)?.message;
  assert.match(at(7) ?? "", /^`param` needs a sentence that says what it means/);
  assert.match(at(9) ?? "", /^`provides` needs a sentence that says what it means/);
  assert.equal(at(13), 'a param is a port: it stands in the `contract` block of the layer, with its type and a sentence that says what it means: `contract { param(late, Int, "what it is", default = …) }`');
  assert.equal(at(14), 'what a layer provides is a port: it stands in the `contract` block of the layer, with its type and a sentence that says what it hands to every endpoint: `contract { provides(tenant, Text, "what it is") }`');
  const late = parseSyntax('layer(my.layer) {\n    purpose("x")\n    language(3)\n    beforeEveryRequest {\n        step("every request passes on")\n    }\n    contract {\n        provides(caller, Text, "who calls")\n    }\n}\n').diagnostics;
  assert.deepEqual(late.filter((x) => x.level === "error").map((x) => `${x.line}:${x.code} ${x.message}`), ["7:SYNTAX the `contract` block of a layer stands after `purpose`, `language`, the imports and the records its ports need: it stands above `beforeEveryRequest`"]);
  const key = load("lib/std/http/apiKey.intent.dsl", { ignoreLock: true }).app!;
  assert.deepEqual(key.params?.map((p) => [p.name, p.doc?.slice(0, 30)]), [["keys", "the keys that may call, and wh"], ["keyHeader", "the header that carries the ke"], ["public", "what anyone may call without a"]]);
  assert.deepEqual(key.provides?.map((p) => [p.name, p.doc]), [["caller", 'the owner of the key; "" on a public path and for OPTIONS']]);
  const printed = printApp(key);
  assert.ok(printed.includes('    contract {\n        param(keys, List(ApiKey), "the keys that may call, and who each belongs to")') && printed.includes('        provides(caller, Text, "the owner of the key; \\"\\" on a public path and for OPTIONS")'), printed);
  assert.deepEqual(parseSyntax(printed).diagnostics.filter((x) => x.level === "error"), []);
}
// A private operation of an app is expanded where it is called: in a handler, an endpoint, recurring work and
// another operation, with what the call gives where the steps say "the given @name"; then it is gone.
{
  const pomodoro = load("apps/04-pomodoro.intent.dsl", { ignoreLock: true }).app!;
  const steps = (verb: string, target: string) => pomodoro.handlers.find((h) => h.verb === verb && h.target === target)!.steps;
  const next = ["if @phase is @Work", "increase @completed by 1", "if @completed is now a multiple of 4", "set @phase to @LongBreak", "set @remaining to 900", "set @phase to @ShortBreak", "set @remaining to 300", "set @phase to @Work", "set @remaining to 1500"];
  assert.deepEqual(steps("click", "skip").filter((x) => next.includes(x)), next, steps("click", "skip").join(" | "));
  assert.deepEqual(steps("tick", "").filter((x) => next.includes(x)), next, steps("tick", "").join(" | "));
  assert.ok(!pomodoro.operations && !pomodoro.rules.length && !printApp(pomodoro).includes("nextPhase"));
  assert.equal(pomodoro.examples.length, 5);
  const api = parse(`app(Till) {
    purpose("x")
    language(3)
    profile(api)

    contract {
        endpoint(pay, POST, "/pay", "takes a payment") {
            body(amount, Int)
            answers(200, Int)
        }
    }

    state {
        has(total, Int, 0)
        has(days, Int, 0)
    }

    endpoint(pay) {
        step("call @add with amount = @amount")
        answer("200 with @total")
    }

    every(1d) {
        step("increase @days by 1")
        step("call @add with amount = 1")
    }

    operation(add) {
        step("call @count with by = the given @amount")
    }

    operation(count) {
        step("increase @total by the given @by")
    }

    operation(idle) {
        step("set @days to 0")
    }

    example("paying") {
        call(pay, amount = 5)
        see(pay.body, 5)
    }
}
`);
  assert.deepEqual(api.diagnostics.filter((x) => x.level === "error"), []);
  assert.deepEqual(api.app?.endpoints?.[0].steps, ["increase @total by @amount", "answer 200 with @total"]);
  assert.deepEqual(api.app?.jobs?.[0].steps, ["increase @days by 1", "increase @total by 1"]);
  assert.deepEqual(api.diagnostics.filter((x) => x.code === "UNUSED").map((x) => `${x.line} ${x.message}`), ['36 `operation(idle)` is never called: a handler, an endpoint or another operation asks for it with `step("call @idle")`']);
  const d = load("tests/dsl/private-operation.intent.dsl", { ignoreLock: true }).diagnostics;
  assert.equal(d.find((x) => x.code === "CYCLE")?.message, "`call @ping` calls itself again (@ping → @pong → @ping): an operation is done at once, so a cycle of calls never ends");
  assert.match(d.find((x) => x.line === 63)?.message ?? "", /^a private operation of an app has only its name: `operation\(reset\) \{ … \}` \(a param is what its steps name as "the given @name"\)/);
  // A component does not reach the app's operation.
  const sealed = parse(`app(A) {
    purpose("x")
    language(3)

    component(Box) {
        contract {
            provides(n, Int, "how often it was clicked")
            screen {
                button(more)
            }
            example("more") {
                click(more)
                see(n, 1)
            }
        }
        state {
            has(n, Int, 0)
        }
        screen {
            button(more, "More")
        }
        on(click, more) {
            step("increase @n by 1")
            step("call @tidy")
        }
    }

    state {
        has(note, Text, "")
    }

    screen {
        use(box, Box)
        button(clear, "Clear")
    }

    on(click, clear) {
        step("call @tidy")
    }

    operation(tidy) {
        step("set @note to ''")
    }
}
`).diagnostics.filter((x) => x.level === "error");
  assert.deepEqual(sealed.map((x) => `${x.line}:${x.code} ${x.message}`), ["24:SEALED `call @tidy`: `tidy` is a private operation of the app: only the app's own handlers, endpoints and operations call it, never a component"]);
}
// A word the language had is told what stands in its place, with the spec's own names.
{
  const head = 'app(A) {\n    purpose("x")\n    language(3)\n';
  const gone = parseSyntax(`${head}    uses(support.ticketsApi, as = tickets) {\n        testedWith("services/tickets-api.intent.dsl")\n    }\n}\n`).diagnostics;
  assert.deepEqual(gone.map((d) => `${d.line}:${d.code}`), ["5:SYNTAX"]);
  assert.equal(gone[0].message, "`testedWith` is not a word of the language: the module that answers a `uses` in the examples stands in the app's `examplesWith` block: `examplesWith { wire(tickets, \"services/tickets-api.intent.dsl\") }`");
  // What an app's examples run with: `wire` lines only, so far, each for a `uses` of the app, one for each.
  const wires = (block: string) => parseSyntax(`${head}    uses(support.ticketsApi, as = tickets)\n    examplesWith {\n${block}    }\n}\n`).diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code} ${d.message}`);
  assert.deepEqual(wires('        wire(tickets, "a.intent.dsl")\n'), []);
  assert.deepEqual(wires('        wire(desk, "a.intent.dsl")\n'), ["6:UNKNOWN_NAME `wire(desk, …)`: no `uses` is called `desk` (tickets)"]);
  assert.deepEqual(wires('        wire(tickets, "a.intent.dsl")\n        wire(tickets, "b.intent.dsl")\n'), ["7:DUPLICATE `tickets` is wired twice: one module answers a `uses` in the examples"]);
  assert.deepEqual(wires("        set(size, 2)\n"), ['6:NOT_YET at the top of an app `examplesWith` holds `wire(alias, "path/to/service.intent.dsl")` lines, so far: `set` is not there yet']);
  assert.match(parseSyntax(`${head}    examplesWith {\n        wire(tickets, "a.intent.dsl")\n    }\n}\n`).diagnostics.find((d) => d.code === "UNKNOWN_NAME")?.message ?? "", /this app has no `uses`; declare the contract it calls first: `uses\(<area>\.<contract>, as = tickets\)`/);
  // In a layer the block gives params, and a `wire` there is told where it stands.
  assert.match(parseSyntax('layer(my.layer) {\n    purpose("x")\n    language(3)\n    contract {\n        param(key, Text, "the key")\n    }\n    beforeEveryCall {\n        step("add the header \'x-api-key\' with @key")\n    }\n    examplesWith {\n        wire(tickets, "a.intent.dsl")\n    }\n}\n').diagnostics.find((d) => d.line === 11)?.message ?? "", /`wire` names the module that answers a `uses` of an app/);
}
// A platform's operation: its sentence, its params and the type it returns at once; `function` is told the new form.
{
  const platform = (body: string) => parseSyntax(`platform(my.numbers) {\n    purpose("x")\n    language(3)\n${body}}\n`);
  const errors = (body: string) => platform(body).diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code} ${d.message}`);
  const double = '    operation(double, "twice the number") {\n        param(n, Int)\n        returns(Int)\n    }\n';
  const read = platform(double);
  assert.deepEqual(read.diagnostics, []);
  assert.deepEqual(read.app.functions?.map((f) => [f.name, f.doc, f.params.map((p) => p.name).join(), f.returns.k]), [["double", "twice the number", "n", "Int"]]);
  assert.deepEqual(errors('    function(double, Int, n = Int)\n'), [
    '1:SYNTAX `platform` requires `operation` in its block',
    '1:SYNTAX a platform declares at least one operation: `operation(name, "what it gives, in a sentence") { param(text, Text) returns(Text) }`',
    '4:SYNTAX `function` is not a word of the language: a platform\'s operation says what it gives in a sentence, with its params and the type it returns in its block: `operation(double, "what it gives, in a sentence") { param(n, Int) returns(Int) }`',
  ]);
  assert.deepEqual(errors(`${double}    operation(square, "the number times itself") {\n        param(n, Int)\n    }\n`), ["8:NOT_YET an operation of a platform is done at once and gives a value, so far: say its type with `returns(Type)` in the block of `operation(square, …)`"]);
  assert.deepEqual(errors(`${double}    operation(later, "the number, some time") {\n        param(n, Int)\n        answers(Int)\n    }\n`), ["10:NOT_YET an operation of a platform is done at once and gives a value, so far: `answers` (an operation that answers later) is not there yet"]);
  assert.match(errors(`${double}    operation(triple) {\n        param(n, Int)\n        returns(Int)\n    }\n`).join("\n"), /^8:SYNTAX `operation` needs a sentence that says what it gives: /);
  // A platform is imported: `uses` reaches a module that answers later.
  assert.match(load("tests/checker/load/platform-used.intent.dsl", { ignoreLock: true }).diagnostics.find((d) => d.code === "BAD_BINDING")?.message ?? "", /^`std\.crypto` is a platform: its operations are done at once, in the app's own build, so it is imported, not used: `import\(std\.crypto\)`/);
  // Printed again, an operation is an operation.
  assert.ok(raise(lower(`platform(my.numbers) {\n    purpose("x")\n    language(3)\n${double}}\n`).text).includes(double));
}
// A spec says `language(3)`. A spec of another language is not read: one error, on that line, whatever else
// it holds (here a word that is gone and a statement the schema refuses), with the forms language 2 most likely has.
{
  const two = parseSyntax('app(A) {\n    purpose("x")\n    language(2)\n    uses(support.ticketsApi, as = tickets) {\n        testedWith("apps/api/tickets-api.intent.dsl")\n    }\n    nonsense(1)\n}\n');
  assert.deepEqual(two.diagnostics.map((d) => `${d.line}:${d.col}:${d.level}:${d.code}`), ["3:5:error:LANGUAGE"]);
  assert.equal(two.language, "2");
  assert.equal(
    two.diagnostics[0].message,
    "this compiler reads language 3: `language(3)`. Language 2 is no longer read, and nothing converts a spec. What a language 2 spec most likely still has, and its new form: " +
      '(1) a component with state, a screen or handlers starts with a `contract { … }` block: its `param` lines move into it, each with its type and a sentence (`param(size, Int, "how many rows a page has", default = 5)`), next to what it `provides`, its `operation` lines and the elements it lists in `screen { … }`; an app calls an operation (`step("call @pager.goTo with page = 1")`) and never sets a component\'s state; ' +
      '(2) `uses(area.contract, as = alias) { testedWith("file") }` is `uses(area.contract, as = alias)` and, at the top of the app, `examplesWith { wire(alias, "file") }`; ' +
      '(3) a service that declares its own endpoints writes their signatures and its events in a `contract { … }` block, each with a sentence (`endpoint(createTicket, POST, "/tickets", "makes a ticket") { … }`), and their steps in `endpoint(createTicket) { … }` after it. ' +
      "Then write `language(3)`: the checker shows the new form for every other old one",
  );
  const four = parseSyntax('app(A) {\n    purpose("x")\n    language(4)\n}\n').diagnostics;
  assert.deepEqual(four.map((d) => `${d.line}:${d.code}:${d.message}`), ["3:LANGUAGE:this compiler reads language 3: `language(3)`. `language(4)` is no language it knows"]);
  // The right number reads, and the spec says it once.
  assert.equal(parseSyntax('app(A) {\n    purpose("x")\n    language(3)\n    screen {\n        heading("x")\n    }\n}\n').language, "3");
  assert.deepEqual(parseSyntax('app(A) {\n    purpose("x")\n    language(3, 2)\n    screen {\n        heading("x")\n    }\n}\n').diagnostics.map((d) => `${d.line}:${d.code}`), ["3:SYNTAX"]);
}
assert.ok(parseSyntax("app(A) {\n    purpose(\"x\")\n}\n").diagnostics.some((d) => /requires `language`/.test(d.message)));
assert.ok(!isDsl("app Counter {\n}\n") && isDsl("// a note\napp(Counter) {\n}\n") && !isDsl("# app(Counter)\napp Counter\n"));

// What the harness writes down of a session (a rule broken, builds that differ) is a step to paste into a spec:
// every step of random sessions of every app reads as one. (A choice by position has no spelling: its value is on the screen.)
{
  const shapes = new Set<string>();
  for (const dir of ["apps", "apps/api"])
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".intent.dsl"))) {
      const app = load(`${dir}/${f}`, { ignoreLock: true }).app;
      if (!app || app.kind === "layer" || app.kind === "contract" || app.kind === "bundle") continue;
      const texts = app.profile === "api" && app.endpoints?.length ? apiTraces(app, 6, 12, 3).flat().map(callText) : app.screen.length || app.screens?.length ? makeTraces(app, 6, 12, 3).flat().map(actionText) : [];
      for (const t of texts) {
        const shape = t.replace(/"[^"]*"/g, '""').replace(/\d+/g, "0");
        if (shapes.has(shape) || t.startsWith("choose(…")) continue;
        shapes.add(shape);
        const problems = parseSyntax(`app(X) {\n    purpose("x")\n    language(3)\n\n    example("e") {\n        ${t}\n    }\n}\n`).diagnostics.filter((d) => d.code === "SYNTAX");
        assert.deepEqual(problems.map((d) => d.message), [], `${f}: the written step \`${t}\` is not a step of a spec`);
      }
    }
  assert.ok(shapes.size > 100, `only ${shapes.size} kinds of written steps were tried`);
}

// An optional list and a list of optional values are printed as they were written.
{
  const printed = printApp(parseSyntax('app(A) {\n    purpose("x")\n    language(3)\n    state {\n        has(a, Maybe(List(Text)), nothing)\n        has(b, List(Maybe(Text)), listOf())\n        has(c, Maybe(Map(Int)), nothing)\n    }\n    screen {\n        heading("x")\n    }\n}\n').app!);
  for (const line of ["has(a, Maybe(List(Text)), nothing)", "has(b, List(Maybe(Text)), listOf())", "has(c, Maybe(Map(Int)), nothing)"]) assert.ok(printed.includes(line), `printed: ${printed}`);
}

const reference = readFileSync("docs/LANGUAGE.md", "utf8");
for (const name of Object.keys(SCHEMA.keywords)) assert.ok(reference.includes(`| \`${name}\` |`), `docs/LANGUAGE.md does not list the keyword ${name}`);
console.log(`ok dsl: the schema (${Object.keys(SCHEMA.keywords).length} keywords), ${upgraded} specs read line for line and printed again the same, ${notRead} published versions of another language not read, nothing left of the line form, and the errors on their lines`);
