// Dependencies and a registry. A project lists what it requires in `intent.project`; versions
// are chosen with minimal version selection (Go modules): for every bundle, the highest of the
// minimum versions anyone requires — never a newer release nobody asked for. Downloads land in
// .intent/deps/ and are pinned (version + hash) in intent.lock. A local lib/ bundle always wins,
// so bundles can be developed in place.
//
// The registry is static files, so any file server can host it:
//   <registry>/index.json                     { bundles: { "std.list": { versions: { "1.0.0": { sha, file, language, requires, published } } } } }
//   <registry>/<bundle path>/<version>.intent.dsl
// A published version is immutable and stays where it is. Each says the language its text is written in:
// a version of another language than the compiler reads is never picked, and never read.
import { fromBraces } from "./braces.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import type { App, Type } from "./ast.ts";
import { stepText } from "./print.ts";
import { PROJECT_ROOT } from "./gen.ts";
import { parseSyntax } from "./parse.ts";
import { LANGUAGE, otherLanguage } from "./dsl/lower.ts";

export const PROJECT = join(PROJECT_ROOT, "intent.project");
export const DEPS = join(PROJECT_ROOT, ".intent/deps");

export interface Project {
  name: string;
  registry?: string;
  requires: { name: string; version: string; line: number }[];
  /** How the compiler runs (the `compiler` block: `model …`, `twin …`): option → raw value, checked in config.ts. */
  compiler?: Record<string, string>;
  /** Quality checks (the `quality` block): the rule sets used, and a level per rule. */
  quality?: { use: string[]; levels: Record<string, "off" | "warning" | "error"> };
}

export interface IndexEntry {
  sha: string;
  file: string;
  /** The language the version's text is written in (its `language(…)` line). */
  language: number;
  requires: Record<string, string>;
  published: string;
  api: string[]; // the exported surface, for computing the next version
  examples: string[]; // fingerprints of the demo's examples: behaviour is part of the contract
  /** What each port of a contract means, in its own sentence: for the reader. A changed sentence is no change of the surface. */
  docs?: Record<string, string>;
}
export type RegistryIndex = { bundles: Record<string, { versions: Record<string, IndexEntry> }> };

/** The language of a published version. An index from before its entries said so holds language 2. */
export const languageOf = (e: { language?: number }): number => e.language ?? 2;
/** The language this compiler reads, as an index holds it. */
const READS = Number(LANGUAGE);

/** The newest version of a bundle that is written in the language this compiler reads. */
export const newestReadable = (index: RegistryIndex, name: string): string | undefined =>
  Object.keys(index.bundles[name]?.versions ?? {}).filter((v) => languageOf(index.bundles[name].versions[v]) === READS).sort(cmpVersion).pop();

/** What to do about a version in another language: the newest one in this language, or that there is none. */
const moveTo = (index: RegistryIndex, name: string): string => {
  const newest = newestReadable(index, name);
  return newest ? `the newest version of ${name} in language ${LANGUAGE} is ${newest}: require \`${name} ${parseVersion(newest).slice(0, 2).join(".")}\` in intent.project, then run \`intent install\`` : `no version of ${name} is published in language ${LANGUAGE} yet`;
};

// ---------------------------------------------------------------- versions

export const parseVersion = (v: string): [number, number, number] => {
  const [a = 0, b = 0, c = 0] = v.split(".").map(Number);
  return [a, b, c];
};
export const cmpVersion = (x: string, y: string): number => {
  const a = parseVersion(x), b = parseVersion(y);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
};
const fmtVersion = (v: [number, number, number]) => v.join(".");

// ---------------------------------------------------------------- project file

export function readProject(path = PROJECT): Project | undefined {
  if (!existsSync(path)) return undefined;
  const p: Project = { name: "", requires: [] };
  let inRequires = false;
  let inCompiler = false;
  let inQuality = false;
  fromBraces(readFileSync(path, "utf8")).text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/#.*$/, "").trimEnd();
    if (!line.trim()) return;
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^project\s+(\S+)$/))) (p.name = m[1]), (inRequires = inCompiler = inQuality = false);
    else if ((m = line.match(/^registry\s+(\S+)$/))) (p.registry = m[1]), (inRequires = inCompiler = inQuality = false);
    else if (line === "requires") (inRequires = true), (inCompiler = inQuality = false);
    else if (line === "compiler") (inCompiler = true), (inRequires = inQuality = false), (p.compiler ??= {});
    else if (line === "quality") (inQuality = true), (inRequires = inCompiler = false), (p.quality ??= { use: [], levels: {} });
    else if (inQuality && (m = line.match(/^\s+use\s+(\S+)$/))) p.quality!.use.push(m[1]);
    else if (inQuality && (m = line.match(/^\s+([A-Za-z][\w-]*)\s+(off|warning|error)$/))) p.quality!.levels[m[1]] = m[2] as "off";
    else if (inQuality) throw new Error(`intent.project:${i + 1}: in \`quality\`: \`use <rule set>\` (std.quality, or a path to a module), or \`<RULE> off|warning|error\``);
    else if (inRequires && (m = line.match(/^\s+([a-z][\w.]*)\s+(\d+(?:\.\d+){0,2})$/))) p.requires.push({ name: m[1], version: m[2], line: i + 1 });
    else if (inCompiler && (m = line.match(/^\s+(llm|model|targets|twin|sessions|length|repairs)\s+(.+)$/))) p.compiler![m[1]] = m[2].trim();
    else if (inCompiler) throw new Error(`intent.project:${i + 1}: in \`compiler\`: \`llm\`, \`model\`, \`targets\`, \`twin\`, \`sessions\`, \`length\` or \`repairs\`, then its value (keys stay in the environment)`);
    else throw new Error(`intent.project:${i + 1}: expected \`project <name>\`, \`registry <folder or url>\`, \`requires\` with \`<bundle> <version>\` lines, or \`compiler\` with options, in its block`);
  });
  return p;
}

// ---------------------------------------------------------------- registry access (folder or http)

function registryBase(project: Project): string {
  const r = project.registry ?? "./registry";
  return /^https?:\/\//.test(r) ? r.replace(/\/$/, "") : join(PROJECT_ROOT, r);
}

async function fetchText(base: string, path: string): Promise<string> {
  if (/^https?:\/\//.test(base)) {
    const res = await fetch(`${base}/${path}`);
    if (!res.ok) throw new Error(`registry: ${base}/${path}: ${res.status}`);
    return res.text();
  }
  return readFileSync(join(base, path), "utf8");
}

export async function readIndex(base: string): Promise<RegistryIndex> {
  try {
    return JSON.parse(await fetchText(base, "index.json"));
  } catch {
    return { bundles: {} };
  }
}

/** The registry's index as the last `intent install` saw it: what the loader, which fetches nothing, reads. */
const SEEN_INDEX = join(DEPS, "index.json");

/**
 * A version in `.intent/deps/` that is written in another language than this compiler reads (a lock from
 * before the language changed): what the line that names it is told. One error, with the version to move to.
 */
export function otherLanguageDep(name: string, version: string, language: string): string {
  let index: RegistryIndex | undefined;
  try {
    const project = readProject();
    const base = project ? registryBase(project) : undefined;
    index = JSON.parse(readFileSync(base && !/^https?:\/\//.test(base) ? join(base, "index.json") : SEEN_INDEX, "utf8"));
  } catch {
    // no registry to ask here: `intent install` says which version to move to
  }
  return `${name} ${version} is written in language ${language}, and this compiler reads language ${LANGUAGE}: language ${language} is no longer read; ${index ? moveTo(index, name) : `require a version of ${name} in language ${LANGUAGE} in intent.project, then run \`intent install\` (it names the newest one)`}`;
}

// ---------------------------------------------------------------- minimal version selection

/**
 * For every bundle reachable from the project's requirements: the highest of the minimum
 * versions required anywhere in the graph (Go's MVS). Deterministic, and it never picks a
 * release that nobody asked for.
 */
export function selectVersions(project: Project, index: RegistryIndex): { selected: Map<string, string>; problems: string[] } {
  const selected = new Map<string, string>();
  const problems: string[] = [];
  const queue: [string, string][] = project.requires.map((r) => [r.name, r.version]);
  while (queue.length) {
    const [name, min] = queue.shift()!;
    const versions = Object.keys(index.bundles[name]?.versions ?? {}).sort(cmpVersion);
    const satisfies = (v: string) => cmpVersion(v, min) >= 0 && parseVersion(v)[0] === parseVersion(min)[0];
    // The lowest published version that satisfies the minimum (same major), among those written in the language
    // this compiler reads: a version of another language is never picked.
    const pick = versions.find((v) => satisfies(v) && languageOf(index.bundles[name].versions[v]) === READS);
    if (!pick) {
      const other = versions.filter(satisfies);
      if (other.length) {
        const languages = [...new Set(other.map((v) => languageOf(index.bundles[name].versions[v])))].sort();
        problems.push(`${name} ${min}: the version${other.length > 1 ? "s" : ""} that satisf${other.length > 1 ? "y" : "ies"} it (${other.join(", ")}) ${other.length > 1 ? "are" : "is"} written in language ${languages.join(" and ")}, and this compiler reads language ${LANGUAGE}: language ${languages.join(" and ")} is no longer read; ${moveTo(index, name)}`);
      } else problems.push(`no published version of ${name} satisfies ${min} (published: ${versions.join(", ") || "none"})`);
      continue;
    }
    const prev = selected.get(name);
    if (prev && parseVersion(prev)[0] !== parseVersion(pick)[0]) problems.push(`${name}: both ${prev} and ${pick} are required, and they are different major versions`);
    if (!prev || cmpVersion(pick, prev) > 0) {
      selected.set(name, pick);
      for (const [dep, v] of Object.entries(index.bundles[name].versions[pick].requires)) queue.push([dep, v]);
    }
  }
  return { selected, problems };
}

/** Download the selected versions into .intent/deps and return what to pin. */
export async function install(project: Project): Promise<{ installed: { name: string; version: string; sha: string; file: string }[]; problems: string[] }> {
  const base = registryBase(project);
  const index = await readIndex(base);
  const { selected, problems } = selectVersions(project, index);
  const installed: { name: string; version: string; sha: string; file: string }[] = [];
  mkdirSync(DEPS, { recursive: true });
  // What a registry on a server said, for the loader to read (a registry in a folder is read where it is).
  if (/^https?:\/\//.test(base)) writeFileSync(SEEN_INDEX, JSON.stringify(index, null, 2) + "\n");
  for (const [name, version] of [...selected].sort()) {
    const entry = index.bundles[name].versions[version];
    const target = depPath(name, version);
    if (!existsSync(target)) {
      const text = await fetchText(base, entry.file);
      const { sha } = await import("./load.ts");
      if (sha(text) !== entry.sha) {
        problems.push(`${name} ${version}: the downloaded file does not match the registry's hash`);
        continue;
      }
      writeFileSync(target, text);
    }
    installed.push({ name, version, sha: entry.sha, file: relative(PROJECT_ROOT, target) });
  }
  return { installed, problems };
}

export const depPath = (name: string, version: string) => join(DEPS, `${name}@${version}.intent.dsl`);

// ---------------------------------------------------------------- publishing

/**
 * The exported surface of a bundle: names, record fields and their types, choice values and their
 * wire names, a component's contract (its ports, the elements and slots it lists), the `always` and change rules (a bundle's conformance
 * tests), and for a contract the wire (endpoints, params, answers, events). Removing or changing any
 * entry is a major version; adding one is a minor.
 */
export function apiOf(b: App): string[] {
  const out: string[] = [];
  const ty = (t: Type): string => (t.k === "List" || t.k === "Maybe" || t.k === "Map" ? `${t.k} ${ty(t.of)}` : t.k === "Named" ? t.name : t.k === "Ref" ? `ref ${t.name}` : t.k);
  const words = (x: string) => x.replace(/\s+/g, " ").trim();
  for (const r of b.records)
    for (const f of r.fields) {
      out.push(`record ${r.name}.${f.name}${f.default ? "?" : ""}`);
      out.push(`field ${r.name}.${f.name}: ${ty(f.type)}`);
    }
  // A union's variants, its tag and each variant's name on the wire: removing or renaming one is major.
  for (const r of b.records.filter((x) => x.union))
    for (const v of r.union!.variants) {
      out.push(`union ${r.name}.${v}`);
      out.push(`wire ${r.name}.${r.union!.tag} = ${r.union!.wire?.[v] ?? v}`);
    }
  for (const c of b.choices)
    for (const v of c.values) {
      out.push(`choice ${c.name}.${v}`);
      out.push(`wire ${c.name}.${v} = ${c.wire?.[v] ?? v}`); // a value's name in JSON: the value itself unless the spec names it
    }
  // The rules every app that uses the bundle must pass: `see` checks and sentences (change rules included).
  const rules = (a: App, owner: string) => {
    for (const st of a.always ?? []) out.push(`always ${owner}${words(stepText(st))}`);
    for (const inv of a.invariants ?? []) out.push(`always ${owner}${words(inv.text)}`);
  };
  rules(b, "");
  for (const c of b.components) {
    out.push(`component ${c.name}`);
    for (const p of c.params ?? []) out.push(`param ${c.name}.${p.name}${p.default !== undefined ? "?" : ""}`);
    // A contract of another file: the surface is the contract's, as a block's is, and which contract it is.
    if (c.implements) out.push(`implements ${c.name}: ${c.implements.name}`);
    if (c.contract) {
      // A sealed component: its surface is its contract (its ports, the elements and slots it lists), never what its body holds.
      // (`takes`, not `param`: whether a param must be given is the entry above, its type is this one.)
      for (const p of c.params ?? []) out.push(`takes ${c.name}.${p.name}: ${words(p.type ?? "")}`);
      for (const p of c.contract.provides) out.push(`provides ${c.name}.${p.name}: ${words(p.type)}`);
      for (const o of c.contract.operations) out.push(`operation ${c.name}.${o.name}(${o.params.map((p) => `${p.name}: ${words(p.type)}`).join(", ")})`);
      for (const e of c.contract.events) out.push(`event ${c.name}.${e.name}: ${words(e.type)}`);
      for (const e of c.contract.elements) out.push(`${e.kind === "slot" ? "slot" : "element"} ${c.name}.${e.name}${e.kind === "slot" ? "" : `: ${e.kind}`}`);
      // What its contract promises after every step, in its own names (its examples are part of the bundle's proof).
      for (const st of c.contract.always) out.push(`always ${c.name}: ${words(stepText(st))}`);
    } else {
      const walk = (els: App["screen"]) => els.forEach((e) => (e.kind !== "heading" && out.push(`element ${c.name}.${e.name}`), walk(e.children)));
      walk(c.body?.screen ?? []);
      for (const f of c.body?.state ?? []) out.push(`state ${c.name}.${f.name}`);
      for (const d of c.body?.derive ?? []) out.push(`derive ${c.name}.${d.name}`);
    }
    if (c.body) rules(c.body, `${c.name}: `);
  }
  if (b.design) out.push("design");
  for (const r of b.refined ?? []) out.push(`type ${r.name} = ${r.base} ${r.pattern ?? ""}${r.min ?? ""}..${r.max ?? ""}${r.minLength !== undefined || r.maxLength !== undefined ? ` length ${r.minLength ?? ""}..${r.maxLength ?? ""}` : ""}`);
  for (const e of b.events ?? []) out.push(`event ${e.name}: ${ty(e.type)}`);
  // The contract of a component: its ports, the elements and slots it lists, and what it promises after every step.
  if (b.componentContract) {
    const k = b.componentContract;
    if (k.typeParams?.length) out.push(`of ${k.typeParams.join(", ")}`);
    for (const p of k.params) out.push(`param ${p.name}${p.default !== undefined ? "?" : ""}`, `takes ${p.name}: ${words(p.type ?? "")}`);
    for (const p of k.contract.provides) out.push(`provides ${p.name}: ${words(p.type)}`);
    for (const o of k.contract.operations) out.push(`operation ${o.name}(${o.params.map((p) => `${p.name}: ${words(p.type)}`).join(", ")})`);
    for (const e of k.contract.events) out.push(`event ${e.name}: ${words(e.type)}`);
    for (const e of k.contract.elements) out.push(`${e.kind === "slot" ? "slot" : "element"} ${e.name}${e.kind === "slot" ? "" : `: ${e.kind}`}`);
    for (const st of k.contract.always) out.push(`always ${words(stepText(st))}`);
  }
  // A contract's surface is the wire: endpoint signatures, param and answer types.
  if (b.kind === "contract") {
    for (const e of b.endpoints ?? []) {
      out.push(`endpoint ${e.name} ${e.method} ${e.path}`);
      for (const p of e.params) out.push(`param ${e.name}.${p.in}.${p.name}: ${ty(p.type)}${p.type.k === "Maybe" ? "?" : ""}`);
      for (const a of e.answers ?? []) out.push(`answers ${e.name} ${a.status}${a.type ? `: ${ty(a.type)}` : ""}`);
    }
  }
  return [...new Set(out)].sort();
}

/**
 * The sentences of a contract's ports, by their entry in the surface (`endpoint createTicket`, `event ticketCreated`).
 * They are the surface's documentation, never part of it: a changed sentence is a patch, a new port a minor.
 */
export function docsOf(b: App): Record<string, string> {
  const out: Record<string, string> = {};
  if (b.kind !== "contract") return out;
  for (const p of b.componentContract?.params ?? []) if (p.doc !== undefined) out[`param ${p.name}`] = p.doc;
  for (const p of b.componentContract?.contract.provides ?? []) out[`provides ${p.name}`] = p.doc;
  for (const o of b.componentContract?.contract.operations ?? []) out[`operation ${o.name}`] = o.doc;
  for (const e of b.componentContract?.contract.events ?? []) out[`event ${e.name}`] = e.doc;
  for (const e of b.endpoints ?? []) if (e.doc !== undefined) out[`endpoint ${e.name}`] = e.doc;
  for (const e of b.events ?? []) if (e.doc !== undefined) out[`event ${e.name}`] = e.doc;
  return out;
}

/**
 * The next version is computed, not chosen: a removed or changed name, a new required param, or a
 * changed or removed demo example is a breaking change (major); anything new is a minor; else patch.
 * Another language than the last release was written in is a breaking change whatever else changed: a
 * spec that used the last release cannot use this one as it is.
 */
export function nextVersion(prev: IndexEntry | undefined, prevVersion: string | undefined, api: string[], examples: string[], language = READS): { version: string; why: string[] } {
  if (!prev || !prevVersion) return { version: "1.0.0", why: ["first release"] };
  const [maj, min, pat] = parseVersion(prevVersion);
  if (languageOf(prev) !== language) return { version: fmtVersion([maj + 1, 0, 0]), why: [`the language changed: ${prevVersion} is written in language ${languageOf(prev)}, this version in language ${language}`] };
  const removed = prev.api.filter((a) => !api.includes(a) && !api.includes(a.replace(/\?$/, "")) && !api.includes(a + "?"));
  const newRequired = api.filter((a) => a.startsWith("param ") && !a.endsWith("?") && !prev.api.includes(a));
  const nowRequired = api.filter((a) => a.startsWith("param ") && !a.endsWith("?") && prev.api.includes(a + "?"));
  const changedExamples = prev.examples.filter((e) => !examples.includes(e));
  const breaking = [...removed.map((r) => `removed: ${r}`), ...newRequired.map((r) => `new required: ${r}`), ...nowRequired.map((r) => `now required: ${r}`), ...(changedExamples.length ? [`${changedExamples.length} demo example(s) changed or removed: its behaviour changed`] : [])];
  if (breaking.length) return { version: fmtVersion([maj + 1, 0, 0]), why: breaking };
  const added = api.filter((a) => !prev.api.includes(a) && !prev.api.includes(a.replace(/\?$/, "")));
  const newExamples = examples.filter((e) => !prev.examples.includes(e));
  if (added.length || newExamples.length) return { version: fmtVersion([maj, min + 1, 0]), why: [...added.map((a) => `added: ${a}`), ...(newExamples.length ? [`${newExamples.length} new demo example(s)`] : [])] };
  return { version: fmtVersion([maj, min, pat + 1]), why: ["no change in names or demo behaviour"] };
}

export async function publish(bundleFile: string, registry: string, sha: (t: string) => string, demoExamples: string[]): Promise<{ name: string; version: string; why: string[] }> {
  if (/^https?:\/\//.test(registry)) throw new Error("publishing goes to a registry folder (upload that folder to your server)");
  const text = readFileSync(bundleFile, "utf8");
  const { app, language } = parseSyntax(text);
  // A published spec says the language it is written in, and the registry records it with the version.
  if (!language) throw new Error(`${relative(process.cwd(), bundleFile)} does not say its language: a published spec says the language it is written in (\`language(${LANGUAGE})\`)`);
  if (language !== LANGUAGE) throw new Error(`${relative(process.cwd(), bundleFile)}: ${otherLanguage(language)}`);
  if (app.kind !== "bundle" && app.kind !== "app" && app.kind !== "contract") throw new Error(`${bundleFile} is not a bundle, app or contract`);
  const name = app.name.includes(".") ? app.name : relative(join(PROJECT_ROOT, "lib"), bundleFile).replace(/\.intent.dsl$/, "").split("/").join(".");
  const index = await readIndex(registry);
  const versions = Object.keys(index.bundles[name]?.versions ?? {}).sort(cmpVersion);
  const prevVersion = versions[versions.length - 1];
  const prev = prevVersion ? index.bundles[name].versions[prevVersion] : undefined;
  // A component that names a contract of another file (`implements`): its surface is that contract's.
  const { readLockVersions, bundlePath } = await import("./load.ts");
  for (const c of app.components) {
    if (!c.implements) continue;
    const path = bundlePath(c.implements.name);
    const k = existsSync(path) ? parseSyntax(readFileSync(path, "utf8")).app.componentContract : undefined;
    if (!k) throw new Error(`component ${c.name} implements \`${c.implements.name}\`, which is not the contract of a component (looked for ${relative(process.cwd(), path)})`);
    c.contract = k.contract;
    c.params = k.params;
  }
  const api = apiOf(app);
  const next = nextVersion(prev, prevVersion, api, demoExamples);
  const digest = sha(text);
  if (prev && prev.sha === digest) return { name, version: prevVersion!, why: ["unchanged: already published"] };
  const file = `${name.split(".").join("/")}/${next.version}.intent.dsl`;
  mkdirSync(dirname(join(registry, file)), { recursive: true });
  writeFileSync(join(registry, file), text);
  // What this version requires: the versions its imports resolve to right now (the publisher's lock).
  const pinned = readLockVersions();
  const requires: Record<string, string> = {};
  // An import that is not pinned is the publisher's own source: the registry's latest version of it, in this
  // language (a version of another language is never required: publish what this spec names first).
  const latest = (b: string) => {
    const newest = newestReadable(index, b);
    if (!newest && index.bundles[b]) throw new Error(`${name} names \`${b}\`, which the registry holds only in another language: publish \`${b}\` first, so that this version can require it`);
    return newest;
  };
  for (const imp of app.imports ?? []) requires[imp.bundle] = pinned.get(imp.bundle) ?? latest(imp.bundle) ?? "1.0.0";
  if (app.extends) requires[app.extends.name] = pinned.get(app.extends.name) ?? latest(app.extends.name) ?? "1.0.0";
  // The contract a component implements: this version holds what that version of the contract says.
  for (const c of app.components) if (c.implements) requires[c.implements.name] = pinned.get(c.implements.name) ?? latest(c.implements.name) ?? "1.0.0";
  index.bundles[name] ??= { versions: {} };
  const docs = docsOf(app);
  index.bundles[name].versions[next.version] = { sha: digest, file, language: READS, requires, published: new Date().toISOString(), api, examples: demoExamples, ...(Object.keys(docs).length ? { docs } : {}) };
  writeFileSync(join(registry, "index.json"), JSON.stringify(index, null, 2) + "\n");
  return { name, version: next.version, why: next.why };
}
