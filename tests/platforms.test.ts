// Every platform's examples, run against its implementation (runtime/ts/platform/<name>.ts): the
// platform file is the contract, the installation's code must keep it.
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "../compiler/parse.ts";
import { readFileSync } from "node:fs";
import { literalJson } from "../compiler/api.ts";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const files: string[] = [];
const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith(".intent.dsl") && files.push(join(d, f))));
walk(join(ROOT, "lib"));
let failures = 0;
let checked = 0;
/** Every call of every example, to make again the way a build's tests make it: under the guard that refuses an app's own randomness. */
const calls: { impl: string; name: string; args: unknown[] }[] = [];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  if (!/^platform\(/m.test(text)) continue;
  const { app, diagnostics } = parse(text);
  if (!app) {
    console.log(`${file}: does not check: ${diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}: ${d.message}`).join("; ")}`);
    failures++;
    continue;
  }
  const impl = join(ROOT, "runtime/ts/platform", `${app.name}.ts`);
  if (!existsSync(impl)) {
    console.log(`${app.name}: no implementation at runtime/ts/platform/${app.name}.ts`);
    failures++;
    continue;
  }
  const mod = await import(pathToFileURL(impl).href);
  for (const f of app.functions ?? []) if (typeof mod[f.name] !== "function") (failures++, console.log(`${app.name}: the implementation has no function ${f.name}`));
  for (const ex of app.examples) {
    const last: Record<string, unknown> = {};
    for (const s of ex.steps) {
      if (s.do === "call") {
        const f = app.functions!.find((x) => x.name === s.endpoint)!;
        const args = f.params.map((p) => literalJson(s.args.find((a) => a.name === p.name)?.value ?? { k: "nothing" }));
        calls.push({ impl: pathToFileURL(impl).href, name: f.name, args });
        last[f.name] = mod[f.name](...args);
      } else if (s.do === "see") {
        const [fn, ...path] = s.target.split(".");
        let v: any = last[fn];
        for (const k of path) v = v?.[k];
        const c = s.check;
        const ok = c.is === "eq" ? String(v) === c.value : c.is === "rows" ? Array.isArray(v) && v.length === c.count : false;
        checked++;
        if (!ok) (failures++, console.log(`${app.name} "${ex.name}" line ${s.line}: expected ${s.target} ${c.is === "rows" ? `to have ${c.count} rows` : `= ${JSON.stringify((c as { value: string }).value)}`}, got ${JSON.stringify(v)?.slice(0, 200)}`));
      }
    }
  }
}
// A build's tests load `norandom.ts` first, and then `Math.random` throws for the app. A platform is the
// installation's code: it must load and answer there too (intent.tools runs the compiler's parser, which
// needs `Math.random`), give the same answers, and leave the guard on for the app.
const guarded = `
await import(${JSON.stringify(pathToFileURL(join(ROOT, "runtime/ts/norandom.ts")).href)});
const out = [];
for (const c of ${JSON.stringify(calls)}) out.push((await import(c.impl))[c.name](...c.args));
let guard = "off";
try { Math.random(); } catch { guard = "on"; }
console.log(JSON.stringify({ out, guard }));
`;
try {
  const r = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", guarded], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })) as { out: unknown[]; guard: string };
  const mods = new Map<string, Record<string, (...a: unknown[]) => unknown>>();
  for (const [i, c] of calls.entries()) {
    if (!mods.has(c.impl)) mods.set(c.impl, await import(c.impl));
    checked++;
    if (JSON.stringify(r.out[i]) !== JSON.stringify(mods.get(c.impl)![c.name](...c.args))) (failures++, console.log(`${c.name}: a different answer in a build's tests (under norandom.ts) than outside`));
  }
  checked++;
  if (r.guard !== "on") (failures++, console.log("after a platform's calls the guard of norandom.ts is off: an app could make its own randomness"));
} catch (e) {
  failures++;
  console.log(`a platform does not load or answer in a build's tests (under norandom.ts): ${String((e as { stderr?: string }).stderr ?? e).split("\n").find((l) => /Error/.test(l)) ?? e}`);
}
if (failures) process.exit(1);
console.log(`ok platforms: ${checked} checks`);
