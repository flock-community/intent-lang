// The language (language 2): an Intent spec is written in dsl-lang (`*.intent.dsl`, compiler/dsl/). What is promised:
// 1. `.dsl/intent.json` is the schema the compiler checks against, and it is a schema dsl-lang can use.
// 2. The parser reads dsl-lang as dsl-lang does.
// 3. Every spec of this repository is language 2, reads line for line, and written again means the same;
//    a language 1 spec is refused and `intent upgrade` moves it.
// 4. A wrong spec is told so on the line that is wrong.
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

// ---- 3. every spec of this repository reads line for line, and written again it means the same
const specs = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? specs(join(d, f)) : f.endsWith(".intent.dsl") ? [join(d, f)] : []));
let upgraded = 0;
for (const f of ["apps", "lib", "examples", "registry", "tests/checker", "tests/ambiguity", "tests/harness"].flatMap(specs)) {
  const src = readFileSync(f, "utf8");
  assert.ok(isDsl(src), `${f} is not language 2`);
  const low = lower(src);
  // Line for line: what the core form says on a line, the spec says on that line.
  assert.equal(low.text.split("\n").length, src.split("\n").length, `${f}: the core form has other lines`);
  if (parseSyntax(src).diagnostics.some((d) => d.level === "error")) continue; // a fixture that is wrong on purpose
  // The core form, written as language 2 again (`intent upgrade`), is the same spec.
  const r = upgradeText(low.text);
  assert.ok("out" in r, `${f}: ${"error" in r ? r.error : ""}`);
  assert.equal(meaning(parseSyntax(r.out).app), meaning(parseSyntax(src).app), `${f}: written again, it is another spec`);
  upgraded++;
}
assert.ok(upgraded >= 175, `only ${upgraded} specs were written again`);
// What is left of language 1: the vocabulary (profiles), and fixtures of the compiler's own form.
const old = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? old(join(d, f)) : f.endsWith(".intent") ? [join(d, f)] : []));
for (const f of ["apps", "lib", "examples", "registry"].flatMap(old)) assert.ok(f.startsWith("lib/profile/"), `${f} is a language 1 spec: \`intent upgrade --replace ${f}\``);

// The loader reads language 2 only: a language 1 spec is refused, and told how to move.
{
  const dir = mkdtempSync(join(tmpdir(), "intent-old-"));
  try {
    writeFileSync(join(dir, "old.intent"), 'app Old {\n  "A language 1 app."\n}\nlanguage 1\nstate {\n  n: Int = 0\n}\nscreen {\n  text n\n}\nexample "it shows" {\n  see n = 0\n}\n');
    const env = { ...process.env };
    delete env.INTENT_CORE_FORM;
    const cli = join(ROOT, "compiler/cli.ts");
    let out = "";
    try {
      execFileSync(process.execPath, [cli, "check", "old.intent"], { cwd: dir, encoding: "utf8", env });
      assert.fail("a language 1 spec was read");
    } catch (e) {
      out = String((e as { stdout?: string }).stdout);
    }
    assert.match(out, /error LANGUAGE: this spec is written in language 1, which is no longer read/);
    assert.match(out, /1 error\(s\)/);
    // `intent upgrade` writes it as language 2, and that checks.
    execFileSync(process.execPath, [cli, "upgrade", "--replace", "old.intent"], { cwd: dir, encoding: "utf8", env });
    assert.match(execFileSync(process.execPath, [cli, "check", "old.intent.dsl"], { cwd: dir, encoding: "utf8", env }), /old\.intent\.dsl: ok — 0 error\(s\)/);
    execFileSync(process.execPath, [cli, "schema", "--write"], { cwd: dir, encoding: "utf8", env });
    assert.equal(readFileSync(join(dir, ".dsl/intent.json"), "utf8"), schemaJson());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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

const reference = readFileSync("docs/LANGUAGE2.md", "utf8");
for (const name of Object.keys(SCHEMA.keywords)) assert.ok(reference.includes(`| \`${name}\` |`), `docs/LANGUAGE2.md does not list the keyword ${name}`);
console.log(`ok dsl: the schema (${Object.keys(SCHEMA.keywords).length} keywords), ${upgraded} specs read line for line and written again the same, language 1 refused, and the errors on their lines`);
