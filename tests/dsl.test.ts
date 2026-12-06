// The language (language 2): an Intent spec is written in dsl-lang (`*.intent.dsl`, compiler/dsl/). What is promised:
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
import { parseSyntax } from "../compiler/parse.ts";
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
  const skip = new Set(["line", "stepLines", "ruleLines", "language", "edition", "spelledUse", "since"]);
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
for (const f of ["apps", "lib", "examples", "registry", "tests/checker", "tests/ambiguity", "tests/harness"].flatMap(specs)) {
  const src = readFileSync(f, "utf8");
  assert.ok(isDsl(src), `${f} is not language 2`);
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
// A language 2 spec says so, and a language 1 spec is not read as one.
assert.ok(parseSyntax("app(A) {\n    language(1)\n}\n").diagnostics.some((d) => d.line === 2 && /language\(2\)/.test(d.message)));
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
        const problems = parseSyntax(`app(X) {\n    purpose("x")\n    language(2)\n\n    example("e") {\n        ${t}\n    }\n}\n`).diagnostics.filter((d) => d.code === "SYNTAX");
        assert.deepEqual(problems.map((d) => d.message), [], `${f}: the written step \`${t}\` is not a step of a spec`);
      }
    }
  assert.ok(shapes.size > 100, `only ${shapes.size} kinds of written steps were tried`);
}

// An optional list and a list of optional values are printed as they were written.
{
  const printed = printApp(parseSyntax('app(A) {\n    purpose("x")\n    language(2)\n    state {\n        has(a, Maybe(List(Text)), nothing)\n        has(b, List(Maybe(Text)), listOf())\n        has(c, Maybe(Map(Int)), nothing)\n    }\n    screen {\n        heading("x")\n    }\n}\n').app!);
  for (const line of ["has(a, Maybe(List(Text)), nothing)", "has(b, List(Maybe(Text)), listOf())", "has(c, Maybe(Map(Int)), nothing)"]) assert.ok(printed.includes(line), `printed: ${printed}`);
}

const reference = readFileSync("docs/LANGUAGE.md", "utf8");
for (const name of Object.keys(SCHEMA.keywords)) assert.ok(reference.includes(`| \`${name}\` |`), `docs/LANGUAGE.md does not list the keyword ${name}`);
console.log(`ok dsl: the schema (${Object.keys(SCHEMA.keywords).length} keywords), ${upgraded} specs read line for line and printed again the same, nothing left of the line form, and the errors on their lines`);
