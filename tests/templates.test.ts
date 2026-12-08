// Spec text never becomes code: every template puts spec text in a comment through `doc()` (nothing in
// it ends the comment, opens another or starts a line); the checker keeps paths to a closed alphabet.
// A hostile path, note or phrase that got past the checker (an AST built by hand) stays inside its
// comment: the generated module runs clean.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { doc, html } from "../compiler/targets/shared.ts";
import { load } from "../compiler/load.ts";
import { parse } from "../compiler/parse.ts";
import { genApiSpec, genClient } from "../compiler/targets/ts-service.ts";
import { genTsCalls } from "../compiler/targets/ts.ts";

// ---------------------------------------------------------------- the escapers
for (const bad of ["*/", "/*", "\n", "\r", " ", " ", "\u0000"]) assert.ok(!doc(`a ${bad} b`).includes(bad), `doc() neutralises ${JSON.stringify(bad)}`);
assert.equal(doc("GET /tickets/{id}"), "GET /tickets/{id}", "ordinary text is kept");
assert.ok(html("A</title><script>", "").includes("A&lt;/title&gt;&lt;script&gt;"), "the page title is escaped");

// ---------------------------------------------------------------- the checker keeps paths to a closed alphabet
{
  const api = (path: string) => `app(Notes) {\n    purpose("Notes.")\n    language(2)\n\n    profile(api)\n\n    contract {\n        endpoint(list, GET, "${path}", "the tickets") {\n            returns(List(Note))\n        }\n    }\n\n    record(Note) {\n        has(id, Int)\n    }\n\n    state {\n        has(notes, List(Note), listOf())\n    }\n\n    endpoint(list) {\n        answer("200 with the @notes")\n    }\n\n    example("lists") {\n        call(list)\n        see(list.status, 200)\n    }\n}\n`;
  const errs = (src: string) => parse(src).diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code}`);
  assert.deepEqual(errs(api("/notes*/;globalThis.PWNED=1;/*")), ["8:SYNTAX"], "a path that would leave its comment is refused");
  assert.deepEqual(errs(api("/notes/`+x+`")), ["8:SYNTAX"]);
  assert.deepEqual(errs(api("/notes/a b")), ["8:SYNTAX"]);
  assert.deepEqual(errs(api("/v1/notes/sub-items.json_~x")), [], "every safe path character is allowed");
  const screen = (path: string) => `app(Pages) {\n    purpose("Pages.")\n    language(2)\n\n    screen(home, "${path}") {\n        text(hello, "Hi")\n    }\n\n    example("home") {\n        see(hello, "Hi")\n    }\n}\n`;
  assert.deepEqual(errs(screen("/home`+alert(1)+`")), ["5:SYNTAX"], "a screen's path too");
}

// ---------------------------------------------------------------- hostile text past the checker stays in its comment
const HOSTILE = "*/;globalThis.PWNED=1;/*";
const dir = mkdtempSync(join(tmpdir(), "templates-"));
try {
  const runs = async (name: string, ts: string) => {
    const f = join(dir, name);
    writeFileSync(f, ts.replace(/^import .*$/gm, "").replace(/^export (type )?\{.*$/gm, "").replace(/^export declare function .*$/gm, ""));
    delete (globalThis as { PWNED?: number }).PWNED;
    await import(pathToFileURL(f).href).catch(() => undefined);
    return (globalThis as { PWNED?: number }).PWNED;
  };
  // An api: the endpoint's path, and a layer's note on what it provides.
  const api = load("apps/api/desk-api.intent.dsl", { ignoreLock: true }).app!;
  api.endpoints![0].path = "/x" + HOSTILE;
  const auth = api.layers!.find((l) => l.spec?.provides?.length)!;
  auth.spec!.provides![0].note = HOSTILE;
  const spec = genApiSpec(api);
  assert.ok(spec.includes("* /;globalThis.PWNED=1;/ *"), "the path is in its comment, escaped");
  assert.equal(await runs("api.ts", spec), undefined, "the api's spec module does not run spec text");
  // A contract's typed client.
  const contract = load("lib/support/deskApi.intent.dsl", { ignoreLock: true }).app!;
  contract.endpoints![0].path = "/x" + HOSTILE + "`+(globalThis.PWNED=2)+`${globalThis.PWNED=3}";
  const client = genClient(contract);
  assert.equal(await runs("client.ts", client), undefined, "the client's comment is not broken");
  const mod = await import(pathToFileURL(join(dir, "client.ts")).href + "?again");
  let asked = "";
  const fake = (async (url: string) => ((asked = url), { status: 200, text: async () => "null" })) as unknown as typeof fetch;
  await mod.client("http://h", fake)[contract.endpoints![0].name]({});
  assert.equal((globalThis as { PWNED?: number }).PWNED, undefined, "nor its path's template literal");
  assert.ok(asked.startsWith("http://h/x*/;globalThis.PWNED=1;/*"), `the path is sent as written: ${asked}`);
  // A screen's calls.
  const checkout = load("apps/18-checkout.intent.dsl", { ignoreLock: true }).app!;
  checkout.clients![0].contract.endpoints![0].path = "/x" + HOSTILE;
  assert.ok(!/\/\*\*[^\n]*\*\/;globalThis/.test(genTsCalls(checkout)) && genTsCalls(checkout).includes("* /;globalThis.PWNED=1;/ *"), "a screen's calls: the comment is not broken");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log("ok templates: doc(), paths in a closed alphabet, hostile spec text stays in its comment (api spec, client, a screen's calls)");
