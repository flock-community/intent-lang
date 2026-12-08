// `intent show <bundle name or file>`: what a module is to the one who uses it. Its contract, never its body.
//
// A library (a bundle, a layer, a platform, a contract): each module it holds, with its kind, its name, its
// purpose and its contract. An app: its contract (a service's `contract` block or the contract it implements; a
// screen app's elements; a job's state), what it uses and through which layers, and the data it starts with.
// What is said about a module stands in `//` lines; its contract is dsl-lang text, as a spec would hold it.
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { LINE_BASE, type App, type Component, type Contract, type Diagnostic, type Element, type Param } from "./ast.ts";
import { toBraces } from "./braces.ts";
import { raise } from "./dsl/raise.ts";
import { bundlePath, load, shown } from "./load.ts";
import { contractLines, printApp } from "./print.ts";
import { lineType } from "./words.ts";

/** A statement at the top of a canonical spec: its keyword, the name it declares, and its lines (as they stand at the top of a file's block, without that indent). */
type Statement = { keyword: string; name: string; lines: string[] };

/** The statements at the top of a canonical spec (`printApp`): everything between its first line and its last `}`. */
function statements(canonical: string): Statement[] {
  const out: Statement[] = [];
  for (const l of canonical.split("\n").slice(1)) {
    const m = l.match(/^ {4}([A-Za-z]+)\b(?:\((?:"[^"]*"|([A-Za-z][\w.]*))?)?/);
    if (m && !l.startsWith("     ")) out.push({ keyword: m[1], name: m[2] ?? "", lines: [l.slice(4)] });
    else if (l.startsWith("    ") && out.length) out[out.length - 1].lines.push(l.slice(4));
  }
  // A statement is its line, or its block up to its closing brace: a note the printer adds after it is not part of it.
  for (const s of out) {
    const block = /\{\s*(\/\/.*)?$/.test(s.lines[0]);
    s.lines = block ? s.lines.slice(0, s.lines.indexOf("}") + 1 || s.lines.length) : s.lines.slice(0, 1);
  }
  return out;
}

/** A component's contract as the block a spec holds: `contract { … }`. */
function contractBlock(params: Param[], contract: Contract): string[] {
  const core = toBraces(["bundle show.it", "component It", "  contract", ...contractLines(params, contract, "    ")].join("\n"));
  const lines = raise(core).split("\n");
  const from = lines.indexOf("        contract {");
  const to = lines.indexOf("        }", from);
  return lines.slice(from, to + 1).filter((l) => l.trim()).map((l) => l.slice(8));
}

/** The elements of a screen, by kind and name: what the app shows, never what each one says. */
function elementLines(els: Element[], ind: string): string[] {
  return els.flatMap((e) => {
    if (e.kind === "heading") return [];
    const inner = elementLines(e.children, ind + "    ");
    return inner.length ? [`${ind}${e.kind}(${e.name}) {`, ...inner, `${ind}}`] : [`${ind}${e.kind}(${e.name})`];
  });
}

const note = (s: string) => `// ${s}`;
const said = (purpose: string[]) => purpose.map(note);
/** The file a name of another spec stands in, as the project shows it. */
const fileOf = (name: string) => shown(bundlePath(name));
const ofParams = (tps?: string[]) => (tps?.length ? `, of = ${tps.length > 1 ? `listOf(${tps.join(", ")})` : tps[0]}` : "");

/** What `intent show` prints for a spec that checks, or what is wrong with it. */
export function show(target: string): { text?: string; file?: string; problem?: string; diagnostics?: Diagnostic[]; sources?: { file: string; text: string }[] } {
  const path = resolve(target);
  const isFile = existsSync(path) && !statSync(path).isDirectory();
  const named = /^[a-z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)+$/.test(target);
  if (!isFile && !named) return { problem: `${target}: no such file, and not the name of a bundle (\`intent show std.list\`, \`intent show lib/std/list.intent.dsl\`)` };
  const file = isFile ? path : bundlePath(target);
  if (!existsSync(file)) return { problem: `no bundle \`${target}\` (looked for ${shown(file)})` };
  const loaded = load(file, { ignoreLock: true, quality: false, hosts: false });
  const app = loaded.app;
  if (!app) return { file, problem: `${shown(file)} does not check: run \`intent check ${shown(file)}\``, diagnostics: loaded.diagnostics, sources: loaded.sources };
  const canonical = printApp(app);
  const all = statements(canonical);
  const own = <T extends { line: number }>(xs: T[]) => xs.filter((x) => x.line > 0 && x.line < LINE_BASE);
  const typeNames = new Set([...app.records, ...app.choices, ...(app.refined ?? [])].map((x) => x.name));
  const TYPES = ["record", "choice", "union", "type"];
  /** The declarations of the types these lines name, and of the types those name. */
  const typesNamed = (lines: string[]): string[] => {
    const want = new Set<string>();
    const scan = (ls: string[]) => {
      for (const w of ls.join("\n").replace(/"(?:[^"\\]|\\.)*"/g, "").match(/\b[A-Z][A-Za-z0-9]*\b/g) ?? [])
        if (typeNames.has(w) && !want.has(w)) (want.add(w), scan(all.find((s) => TYPES.includes(s.keyword) && s.name === w)?.lines.slice(1) ?? []));
    };
    scan(lines);
    return all.filter((s) => TYPES.includes(s.keyword) && want.has(s.name)).flatMap((s) => [...s.lines, ""]);
  };
  const out: string[] = [];
  const imports = [...new Set((app.imports ?? []).filter((i) => i.line < LINE_BASE).map((i) => i.bundle))];
  const importLine = () => (imports.length ? [note(`imports ${imports.map((b) => `${b} (${fileOf(b)})`).join(", ")}`)] : []);

  if (app.kind === "bundle") {
    out.push(note(`bundle ${app.name} (${shown(file)})`), ...said(app.purpose), ...importLine(), "");
    // Its types: the records, choices and refined types it declares, as they are.
    const mine = new Set([...own(app.records), ...own(app.choices), ...own(app.refined ?? [])].map((x) => x.name));
    const types = all.filter((s) => TYPES.includes(s.keyword) && mine.has(s.name));
    if (types.length) out.push(note("its types"), ...types.flatMap((s) => [...s.lines, ""]));
    for (const c of app.components.filter((x) => !x.from)) out.push(...component(c), "");
    if (app.design) out.push(note("a design: its colours, font, radius and density apply to every app that imports it"), "");
  } else if (app.kind === "layer") {
    out.push(note(`layer ${app.name} (${shown(file)}): ${app.beforeCall ? "wraps every call of a client (`through`)" : "wraps every request of a service (`behind`)"}`), ...said(app.purpose), "");
    const block = all.find((s) => s.keyword === "contract")?.lines ?? ["contract {", "}"];
    out.push(...typesNamed(block), ...block, "");
  } else if (app.kind === "platform") {
    out.push(note(`platform ${app.name} (${shown(file)}): operations the installation implements, done at once`), ...said(app.purpose), "");
    const ops = all.filter((s) => s.keyword === "operation").flatMap((s) => [...s.lines, ""]);
    out.push(...typesNamed(ops), ...ops);
  } else if (app.kind === "contract") {
    // A contract of its own is its contract, whole.
    out.push(note(`contract ${app.name} (${shown(file)}): the contract of a ${app.componentContract ? "component (a component names it with `implements`)" : "service (a service names it with `implements`, a client with `uses`)"}`), ...importLine(), "");
    out.push(...canonical.trimEnd().split("\n"), "");
  } else {
    const service = app.profile === "api";
    const job = app.profile === "job";
    out.push(note(`app ${app.name} (${shown(file)}): ${service ? "a service" : job ? "a job" : "a screen app"}`), ...said(app.purpose));
    if (app.extends) out.push(note(`extends ${app.extends.name} (${fileOf(app.extends.name)})`));
    if (app.implements) out.push(note(`implements ${app.implements.name} (${fileOf(app.implements.name)}): its contract is that contract`));
    out.push(...importLine());
    for (const u of app.uses ?? []) out.push(note(`uses ${u.contract} as ${u.alias} (${fileOf(u.contract)})${u.only ? `, only ${u.only.join(", ")}` : ""}${u.through ? `, through the layer ${u.through.layer} (${fileOf(u.through.layer)})` : ""}`));
    for (const l of app.layers ?? []) out.push(note(`behind the layer ${l.layer} as ${l.alias} (${fileOf(l.layer)})`));
    for (const p of app.params ?? []) out.push(note(`param ${p.name}: ${lineType(p.type)}${p.default !== undefined ? " (has a default)" : ""}`));
    out.push("");
    if (service) {
      const block = all.find((s) => s.keyword === "contract")?.lines ?? ["contract {", "}"];
      out.push(note("its contract: its events and its endpoints"), ...block, "");
      const types = typesNamed(block);
      if (types.length) out.push(note("the types its contract names"), ...types);
    } else if (!job) {
      out.push(note("its elements, by kind and name"));
      const screens = app.screens ?? [];
      if (!screens.length) out.push("screen {", ...elementLines(app.screen, "    "), "}");
      for (const s of screens) out.push(`screen(${s.name}, ${JSON.stringify(s.path)}) {`, ...elementLines(app.screen.filter((e) => e.screen === s.name), "    "), "}");
      out.push("");
    }
    // The data it starts with: every state value, with its starting value or its rows.
    const state = all.filter((s) => s.keyword === "state");
    out.push(note(job ? "its state, as it starts" : "the data it starts with"), ...(state.length ? state.flatMap((s) => s.lines) : ["state {", "}"]), "");
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return { file, text: out.join("\n") + "\n" };

  /** A component of a bundle: a look, or a sealed component with its contract (its own block, or the contract it implements). */
  function component(c: Component): string[] {
    const head = `component ${c.name}${ofParams(c.typeParams)}${c.base ? `, as = ${c.base}` : ""}`;
    if (!c.contract) return [note(`${head}: a look for elements (\`as = ${c.name}\`)`), ...(c.look ? [note(c.look)] : [])];
    return [
      note(`${head}: a sealed component (\`use(name, ${c.name}) { … }\`)`),
      ...(c.look ? [note(c.look)] : []),
      ...(c.implements ? [note(`implements ${c.implements.name} (${fileOf(c.implements.name)}): its contract is that contract, which another library's component can implement too`)] : []),
      ...contractBlock(c.params ?? [], c.contract),
    ];
  }
}
