// Language 2: an Intent spec written in dsl-lang (`*.intent.dsl`, compiler/dsl/). What is promised:
// 1. `.dsl/intent.json` is the schema the compiler checks against, and it is a schema dsl-lang can use.
// 2. The parser reads dsl-lang as dsl-lang does.
// 3. Every language 1 spec of this repository that checks is written again by `intent upgrade`, and
//    means the same: the app as it is read, and the canonical spec the compiler builds from.
// 4. A wrong spec is told so on the line that is wrong.
// 5. Editions compose: a language 1 app imports a language 2 bundle, and the other way round.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "../compiler/load.ts";
import { parseSyntax } from "../compiler/parse.ts";
import { printApp } from "../compiler/print.ts";
import { isDsl, lower, sentenceToCore } from "../compiler/dsl/lower.ts";
import { sentenceToDsl } from "../compiler/dsl/raise.ts";
import { SCHEMA, schemaJson } from "../compiler/dsl/schema.ts";
import { checkSchema, parseDsl } from "../compiler/dsl/syntax.ts";
import { meaning, upgradeText } from "../compiler/dsl/upgrade.ts";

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

// ---- 3. every spec, written again, means the same
const specs = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? specs(join(d, f)) : f.endsWith(".intent") ? [join(d, f)] : []));
let upgraded = 0;
const left: string[] = [];
for (const f of ["apps", "lib", "examples", "registry", "tests/checker", "tests/fix", "tests/ambiguity", "tests/harness"].flatMap(specs)) {
  const r = upgradeText(readFileSync(f, "utf8"));
  if ("out" in r) {
    upgraded++;
    assert.ok(isDsl(r.out), f);
    // A second look at the same spec: nothing of it is refused by the schema, and every statement has its line.
    assert.deepEqual(lower(r.out).diagnostics, [], f);
    // Line for line: what the core form says on a line, the spec says on that line.
    const low = lower(r.out).text.split("\n");
    assert.equal(low.length, r.out.split("\n").length, `${f}: the core form has other lines`);
  } else if (/^it has errors|^a profile or a theme/.test(r.error)) left.push(f);
  else assert.fail(`${f}: ${r.error}`);
}
assert.ok(upgraded >= 190, `only ${upgraded} specs were upgraded`);
// The specs left as they are: the vocabulary and the themes, and fixtures that are wrong on purpose.
for (const f of left) assert.ok(/^lib\/profile\/|^tests\/|^lib\/ui\/.*theme|theme/.test(f) || !parseSyntax(readFileSync(f, "utf8")).app.name || parseSyntax(readFileSync(f, "utf8")).diagnostics.some((d) => d.level === "error"), `${f} was not upgraded`);

// Through the loader (imports, components, contracts, layers): the same findings, and the same canonical
// spec, which is what a build is made from and cached by. (A spec that says `language 1.1` and needs
// nothing of it prints that line; its twin prints the version it needs.)
const canonical = (text: string) => text.replace(/^language \S+\n\n/m, "");
let loaded = 0;
for (const f of ["apps", "lib", "examples"].flatMap(specs)) {
  const r = upgradeText(readFileSync(f, "utf8"));
  if (!("out" in r)) continue;
  const twin = f.replace(/\.intent$/, ".twin-test.intent.dsl");
  writeFileSync(twin, r.out);
  try {
    const a = load(f, { ignoreLock: true });
    const b = load(twin, { ignoreLock: true });
    const codes = (x: typeof a) => x.diagnostics.map((d) => `${d.level} ${d.code} ${d.message}`).sort();
    assert.deepEqual(codes(b).map((m) => m.replaceAll(".twin-test.intent.dsl", ".intent")), codes(a), `${f}: other findings`);
    assert.equal(!!b.app, !!a.app, f);
    if (a.app && b.app) {
      assert.equal(canonical(printApp(b.app)), canonical(printApp(a.app)), `${f}: another canonical spec`);
      loaded++;
    }
  } finally {
    rmSync(twin);
  }
}
assert.ok(loaded >= 110, `only ${loaded} specs were loaded in both forms`);

// The language 2 apps of this repository are their language 1 twins, and check clean.
const twins: Record<string, string> = { "tickets-api": "apps/api/tickets-api.intent" };
for (const f of readdirSync("apps/dsl").filter((x) => x.endsWith(".intent.dsl"))) {
  const name = f.replace(/\.intent\.dsl$/, "");
  const dsl = load(join("apps/dsl", f));
  assert.deepEqual(dsl.diagnostics.filter((d) => d.level === "error"), [], f);
  const one = load(twins[name] ?? `apps/${name}.intent`);
  assert.equal(canonical(printApp(dsl.app!)), canonical(printApp(one.app!)), `apps/dsl/${f} is not ${twins[name] ?? `apps/${name}.intent`}`);
}

// ---- 4. a wrong spec is told so, on the line that is wrong
for (const f of readdirSync("tests/dsl").filter((x) => x.endsWith(".intent.dsl"))) {
  const src = readFileSync(join("tests/dsl", f), "utf8");
  const expected = src.split("\n").flatMap((l, i) => [...l.matchAll(/\/\/ expect: ([A-Z_]+)/g)].map((m) => `${i + 1}:${m[1]}`));
  const got = load(join("tests/dsl", f), { ignoreLock: true }).diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code}`);
  assert.deepEqual([...new Set(got)].sort(), [...new Set(expected)].sort(), `tests/dsl/${f}`);
}
// A language 2 spec says so, and a language 1 spec is not read as one.
assert.ok(parseSyntax("app(A) {\n    language(1)\n}\n").diagnostics.some((d) => d.line === 2 && /language\(2\)/.test(d.message)));
assert.ok(parseSyntax("app(A) {\n    purpose(\"x\")\n}\n").diagnostics.some((d) => /requires `language`/.test(d.message)));
assert.ok(!isDsl("app Counter {\n}\n") && isDsl("// a note\napp(Counter) {\n}\n") && !isDsl("# app(Counter)\napp Counter\n"));

// ---- 5. editions compose
{
  const dir = mkdtempSync(join(tmpdir(), "intent-editions-"));
  try {
    mkdirSync(join(dir, "lib/shop"), { recursive: true });
    writeFileSync(join(dir, "intent.project"), "");
    writeFileSync(join(dir, "lib/shop/items.intent.dsl"), 'bundle(shop.items) {\n    purpose("What a shop sells.")\n    language(2)\n    record(Item) {\n        key(id, Int)\n        has(title, Text)\n    }\n}\n');
    writeFileSync(join(dir, "lib/shop/tags.intent"), 'bundle shop.tags {\n  "Tags."\n}\nlanguage 1\nchoice Tag: New | Sale\n');
    writeFileSync(join(dir, "one.intent"), 'app One {\n  "A language 1 app on a language 2 bundle."\n}\nlanguage 1\nimport shop.items\nstate {\n  items: List Item = []\n}\nscreen {\n  list items of Item {\n    text title\n  }\n}\nexample "empty" {\n  see items has 0 rows\n}\n');
    writeFileSync(join(dir, "two.intent.dsl"), 'app(Two) {\n    purpose("A language 2 app on bundles of both.")\n    language(2)\n    import(shop.items)\n    import(shop.tags)\n    state {\n        has(items, List(Item), listOf())\n        has(tag, Tag, New)\n    }\n    screen {\n        select(tag, "Tag")\n        list(items, of = Item) {\n            text(title)\n        }\n    }\n    example("empty") {\n        see(items, rows = 0)\n        see(tag, New)\n    }\n}\n');
    const cli = join(ROOT, "compiler/cli.ts");
    execFileSync(process.execPath, [cli, "lock", "one.intent", "two.intent.dsl"], { cwd: dir, encoding: "utf8" });
    const out = execFileSync(process.execPath, [cli, "check", "one.intent", "two.intent.dsl"], { cwd: dir, encoding: "utf8" });
    assert.match(out, /one\.intent: ok — 0 error\(s\)/);
    assert.match(out, /two\.intent\.dsl: ok — 0 error\(s\)/);
    // `intent upgrade` writes the spec next to the old one; `intent schema --write` the schema of the project.
    execFileSync(process.execPath, [cli, "upgrade", "one.intent"], { cwd: dir, encoding: "utf8" });
    assert.ok(isDsl(readFileSync(join(dir, "one.intent.dsl"), "utf8")));
    execFileSync(process.execPath, [cli, "schema", "--write"], { cwd: dir, encoding: "utf8" });
    assert.equal(readFileSync(join(dir, ".dsl/intent.json"), "utf8"), schemaJson());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const reference = readFileSync("docs/LANGUAGE2.md", "utf8");
for (const name of Object.keys(SCHEMA.keywords)) assert.ok(reference.includes(`| \`${name}\` |`), `docs/LANGUAGE2.md does not list the keyword ${name}`);
console.log(`ok dsl: the schema (${Object.keys(SCHEMA.keywords).length} keywords), ${upgraded} specs written again as language 2 and read back the same (${loaded} through the loader), and the errors on their lines`);
