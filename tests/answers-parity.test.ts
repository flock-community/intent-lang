// An answer to a call reaches the app the same way on every target (the harness's glue, no LLM):
// the generated `fromAnswer` gives one message, in one wording, for every answer the drivers
// deliver, or two builds that both pass every example are different apps. Found by the final v1
// converge round (runs/r1-all): a call still in progress after its last attempt (409 with an error
// and no body) was read two ways, and the statuses in "which the contract does not declare (…)"
// were listed in two orders. The wordings are held here.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(ROOT);
const { load } = await import(join(ROOT, "compiler/load.ts"));
const gen = await import(join(ROOT, "compiler/gen.ts"));

const { app } = load("apps/18-checkout.intent.dsl", { ignoreLock: true });
assert.ok(app, "the checkout spec loads");
const fake = mkdtempSync(join(tmpdir(), "answers-layer-"));
for (const f of ["layer.ts", "spec.ts", "http.ts", "fmt.ts"]) writeFileSync(join(fake, f), "export {};\n"); // a layer's build: its code is the model's
const layerDirs = new Proxy({}, { get: () => fake });
const tsDir = mkdtempSync(join(tmpdir(), "answers-ts-"));
gen.scaffold(app, "ts", tsDir, layerDirs);

// What the drivers and the browser runtime deliver (compiler/exec.ts, runtime/ts/calls.ts).
const answers = [
  { endpoint: "pay.refund", status: 409, error: "another attempt is in progress", inProgress: true }, // `steer … slow`, still running
  { endpoint: "pay.refund", status: 503, body: { error: "Service unavailable" } }, // a status the contract does not declare
  { endpoint: "pay.refund", status: 0, error: "no answer (request lost)" },
  { endpoint: "pay.refund", status: 0 }, // no error given
  { endpoint: "pay.charge", status: 0, error: "no answer after 3 attempts (last: 503)", unknown: true }, // effect external
  { endpoint: "pay.charge", status: 418, body: null },
  // Held-out round 4 converge: a body that does not fit the contract was worded two ways.
  { endpoint: "pay.charge", status: 201, body: { id: "seven", amount: 5 } }, // a declared status, a body of the wrong shape
  { endpoint: "pay.refund", status: 200, body: 12 }, // not a record at all
  { endpoint: "pay.refund", status: 200 }, // a body the contract needs is missing
  { endpoint: "pay.sendReceipt", status: 204, body: { sent: true } }, // a body where the contract declares none
  { endpoint: "pay.sendReceipt", status: 204 }, // and none: the answer
];

// TypeScript: the generated spec.ts's fromAnswer.
const spec = await import(join(tsDir, "spec.ts"));
const tsSays = answers.map((a) => {
  const m = spec.fromAnswer(structuredClone(a)) as { answer: { status: number | string; error?: string } } | null;
  if (m && m.answer.status !== "unknown" && m.answer.status !== 0) return "answered"; // a status the contract declares, with its body
  return m ? `${m.answer.status === "unknown" ? "unknown" : m.answer.status === 0 ? "failed" : `status ${m.answer.status}`}: ${m.answer.error ?? ""}` : "none";
});

// Every answer, as it is read (the statuses a contract declares are checked below, not spelled here).
assert.deepEqual(
  tsSays.map((s) => s.replace(/\(\d+(, \d+)*\)$/, "(…)")),
  [
    "failed: another attempt is in progress",
    "failed: pay.refund answered 503, which the contract does not declare (…)",
    "failed: no answer (request lost)",
    "failed: no answer",
    "unknown: no answer after 3 attempts (last: 503)",
    "failed: pay.charge answered 418, which the contract does not declare (…)",
    "failed: pay.charge answered 201, but the body does not fit the contract",
    "failed: pay.refund answered 200, but the body does not fit the contract",
    "failed: pay.refund answered 200, but the body does not fit the contract",
    "failed: pay.sendReceipt answered 204, but the body does not fit the contract",
    "answered",
  ],
);
assert.match(tsSays[0], /^failed: another attempt is in progress$/);
assert.match(tsSays[1], /^failed: pay\.refund answered 503, which the contract does not declare \(\d+(, \d+)*\)$/);
const listed = tsSays[1].match(/\(([^)]*)\)$/)![1].split(", ").map(Number);
assert.deepEqual(listed, [...listed].sort((x, y) => x - y), "the declared statuses are listed in ascending order");
assert.equal(tsSays[3], "failed: no answer");
assert.equal(tsSays[6], "failed: pay.charge answered 201, but the body does not fit the contract");
assert.equal(tsSays[7], "failed: pay.refund answered 200, but the body does not fit the contract");
assert.equal(tsSays[8], "failed: pay.refund answered 200, but the body does not fit the contract");
assert.equal(tsSays[9], "failed: pay.sendReceipt answered 204, but the body does not fit the contract");
assert.equal(tsSays[10], "answered");

rmSync(tsDir, { recursive: true, force: true });
rmSync(fake, { recursive: true, force: true });
console.log(`ok answers-parity: ${answers.length} answers are read in one wording`);
