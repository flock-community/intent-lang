// Loading a spec with its imports: resolve bundles from lib/, verify them against intent.lock,
// merge their declarations, expand `use` of behaviour components, then check the whole app.
// Lines of imported files are encoded as fileIndex * LINE_BASE + line (see App.sources).
import { specFile } from "./dsl/files.ts";
import { parseChange } from "./changes.ts";
import { accessSources, keyOwners, rulesByTarget } from "./access.ts";
import { buildSites, drawMap, type Space } from "./draws.ts";
import { bareWords, refsIn, sentences, usesClock } from "./refs.ts";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { applyQuality, withStdQuality, type QualityConfig, type RuleSet } from "./quality.ts";
import { otherLanguageDep, readProject } from "./registry.ts";
import { LINE_BASE, type App, type ChoiceDecl, type Component, type Diagnostic, type Design, type Element, type RecordDecl, type RefinedDecl, type Type } from "./ast.ts";
import { expandUses } from "./expand.ts";
import { PROJECT_ROOT, ROOT } from "./gen.ts";
import { LANGUAGE } from "./dsl/lower.ts";
import { callOf, checkApp, checkContract, emptyApp, jobScreen, parseSyntax, sigLineOf, typeToString } from "./parse.ts";
import { baseTarget, refine, targetOf } from "./refine.ts";
import { checkHosts, contractProblems } from "./hosts.ts";
import { model } from "./llm.ts";
import { config } from "./config.ts";
import { printApp } from "./print.ts";

export const LIB = join(PROJECT_ROOT, "lib");
export const LOCK = join(PROJECT_ROOT, "intent.lock");

export interface Loaded {
  app?: App; // undefined when there are errors
  diagnostics: Diagnostic[];
  sources: { file: string; text: string }[];
  bundles: { name: string; file: string; sha: string }[];
  base?: App; // the published app this spec extends
  read?: App; // the app as read, with its errors; never built
}

/**
 * Where a bundle's source is: the project's lib/ first (so bundles can be developed in place), else
 * the version pinned in intent.lock and downloaded by `intent install` into .intent/deps/, else,
 * for the standard library (`std.*`), the one that comes with the Intent installation.
 */
export const bundlePath = (name: string): string => {
  const local = specFile(join(LIB, ...name.split(".")));
  if (existsSync(local)) return local;
  const version = readLockVersions().get(name);
  if (version) return join(PROJECT_ROOT, ".intent/deps", `${name}@${version}.intent.dsl`);
  const std = specFile(join(ROOT, "lib", ...name.split(".")));
  return name.startsWith("std.") && existsSync(std) ? std : local;
};
/** A file as the project shows it: relative to the project, or `intent:lib/std/…` for one from the Intent installation. */
export const shown = (file: string): string => {
  const inProject = relative(PROJECT_ROOT, file);
  const inIntent = relative(ROOT, file);
  return inProject.startsWith("..") && !inIntent.startsWith("..") ? `intent:${inIntent}` : inProject;
};
export const sha = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);

export function readLock(): Map<string, string> {
  const lock = new Map<string, string>();
  if (!existsSync(LOCK)) return lock;
  for (const line of readFileSync(LOCK, "utf8").split("\n")) {
    const m = line.match(/^([a-z][\w.]*)\s+(?:\d+\.\d+\.\d+\s+)?sha256:([0-9a-f]+)/);
    if (m) lock.set(m[1], m[2]);
  }
  return lock;
}

/** Bundles installed from a registry, with the version pinned for each. */
export function readLockVersions(): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(LOCK)) return out;
  for (const line of readFileSync(LOCK, "utf8").split("\n")) {
    const m = line.match(/^([a-z][\w.]*)\s+(\d+\.\d+\.\d+)\s+sha256:/);
    if (m) out.set(m[1], m[2]);
  }
  return out;
}

/**
 * The compiler is part of what a build depends on: the language reference is the compiler's
 * prompt, and the model turns it into code. Both are pinned in intent.lock like bundles.
 */
export function compilerPins(): { language: string; languageVersion: string; model: string; probeLlm: string; probeModel: string } {
  const doc = readFileSync(join(ROOT, "docs/LANGUAGE.md"), "utf8");
  const c = config();
  return { language: sha(doc), languageVersion: doc.match(/language reference \((\d+(?:\.\d+)?)\)/)?.[1] ?? "?", model: model(), probeLlm: c.probeLlm, probeModel: c.probeModel };
}

/** A build reads the model intent.lock pins: a changed model is a warning for \`intent check\`, but
 *  \`intent build\` and \`intent converge\` refuse until \`intent lock\` pins the new one. */
export function modelPinProblem(): string | undefined {
  const locked = readCompilerLock();
  const now = compilerPins().model;
  if (locked.model && locked.model !== now) return `the compiler model is ${now}, but intent.lock pins ${locked.model}: review the change, then run \`intent lock\` (a build never picks up a new model silently)`;
}

export function readCompilerLock(): { language?: string; model?: string } {
  if (!existsSync(LOCK)) return {};
  const text = readFileSync(LOCK, "utf8");
  return { language: text.match(/^@language\s+\S+\s+sha256:([0-9a-f]+)/m)?.[1], model: text.match(/^@model\s+(\S+)/m)?.[1] };
}

/** Add every node's line offset for an imported file. */
/** The same declaration, wherever it was written: equal but for lines, notes and origin. An expanded
 *  spec (\`intent expand\`) declares what its imports declare; read back, the two are one. */
function sameDecl(a: object, b: object): boolean {
  const plain = (x: object) => JSON.stringify(x, (k, v) => (k === "line" || k === "note" || k === "from" || k === "stepLines" ? undefined : v));
  return plain(a) === plain(b);
}

function offsetLines(v: any, base: number) {
  if (Array.isArray(v)) v.forEach((x) => offsetLines(x, base));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v))
      if (k === "line" && typeof x === "number") v[k] = x + base;
      else if ((k === "stepLines" || k === "ruleLines") && Array.isArray(x)) v[k] = x.map((n: number) => n + base);
      else offsetLines(x, base);
}

export function load(file: string, opts: { ignoreLock?: boolean; quality?: false | { sets: RuleSet[]; config: QualityConfig }; hosts?: false; core?: true } = {}): Loaded {
  const sources = [{ file: shown(file), text: readFileSync(file, "utf8") }];
  const diagnostics: Diagnostic[] = [];
  const at = (line: number): { file: string; line: number } => ({ file: sources[Math.floor(line / LINE_BASE)]?.file ?? sources[0].file, line: line % LINE_BASE });
  const push = (level: "error" | "warning") => (line: number, code: string, message: string, col = 1) => diagnostics.push({ level, code, line, col, message });
  const err = push("error");
  const warn = push("warning");

  const main = parseSyntax(sources[0].text, opts.core ? { core: true } : {});
  // A text that is no spec, or a spec of another language, is not read: its one error, and nothing else.
  if (main.diagnostics.some((d) => d.code === "LANGUAGE")) return { diagnostics: main.diagnostics.filter((d) => d.code === "LANGUAGE").map((d) => ({ ...d, file: sources[0].file })), sources, bundles: [] };
  diagnostics.push(...main.diagnostics);
  let app = main.app;
  // What this file names itself (for the direct-imports rule): its own imports, before anything is merged in.
  const ownImports = new Set([...(app.imports ?? []).map((i) => i.bundle), ...[app.extends?.name, app.implements?.name, ...(app.uses ?? []).map((u) => u.contract), ...app.components.map((c) => c.implements?.name)].filter((x): x is string => !!x)]);
  if (app.kind === "contract" && !app.componentContract) app.profile = "api"; // the contract of a service is checked with the api vocabulary
  const lock = readLock();
  let baseApp: App | undefined;
  if (!opts.ignoreLock && app.kind !== "bundle") {
    const pins = compilerPins();
    const locked = readCompilerLock();
    if (locked.language && locked.language !== pins.language)
      warn(1, "LOCK", `the language reference changed since intent.lock was written (now ${pins.languageVersion}); builds will read the new version. Review docs/CHANGELOG.md, then run \`intent lock\``);
    if (locked.model && locked.model !== pins.model) warn(1, "LOCK", `the compiler model is ${pins.model}, but intent.lock pins ${locked.model}: \`intent build\` and \`intent converge\` refuse until you run \`intent lock\``);
  }
  const bundles: Loaded["bundles"] = [];
  /**
   * A spec this one names that is written in another language is not read: one error, on the line that
   * names it. For a version from a registry it says which version to move to.
   */
  const unread = (name: string, path: string, parsed: { language?: string }, line: number): boolean => {
    if (parsed.language === undefined || parsed.language === LANGUAGE) return false;
    const dep = shown(path).match(/^\.intent\/deps\/.+@(\d+\.\d+\.\d+)\.intent\.dsl$/);
    err(line, "LANGUAGE", dep ? otherLanguageDep(name, dep[1], parsed.language) : `\`${name}\` (${shown(path)}) is written in language ${parsed.language}, and this compiler reads language ${LANGUAGE}: run \`intent check ${shown(path)}\` for what to change in it`);
    return true;
  };

  // Refinement: start from the published base app, apply the explicit overrides.
  if (app.extends) {
    const base = app.extends;
    /** A base, with its own base applied first (refinement is as deep as the chain; a cycle is an error). */
    const resolveBase = (ref: { name: string; line: number }, chain: string[]): { app: App; text: string; digest: string } | undefined => {
      const path = bundlePath(ref.name);
      if (!existsSync(path)) {
        err(ref.line, "UNKNOWN_NAME", `no published app \`${ref.name}\` (looked for ${shown(path)})`);
        return undefined;
      }
      const text = readFileSync(path, "utf8");
      const idx = sources.push({ file: shown(path), text }) - 1;
      const parsed = parseSyntax(text);
      if (unread(ref.name, path, parsed, ref.line)) return undefined;
      offsetLines(parsed.app, idx * LINE_BASE);
      diagnostics.push(...parsed.diagnostics.map((d) => ({ ...d, line: d.line + idx * LINE_BASE })));
      if (parsed.app.kind !== "app") err(ref.line, "BAD_BINDING", `${shown(path)} is a bundle; \`extends\` takes a published app`);
      const digest = sha(text);
      bundles.push({ name: ref.name, file: shown(path), sha: digest });
      let resolved = parsed.app;
      const up = parsed.app.extends;
      if (up) {
        if ([...chain, ref.name].includes(up.name)) err(up.line, "BAD_BINDING", `\`extends(${up.name})\` makes a cycle (${[...chain, ref.name, up.name].join(" → ")}): a base cannot extend what extends it`);
        else {
          if (!opts.ignoreLock) {
            const locked = lock.get(up.name);
            const grandText = existsSync(bundlePath(up.name)) ? readFileSync(bundlePath(up.name), "utf8") : undefined;
            if (grandText !== undefined && !locked) err(base.line, "LOCK", `the base's base \`${up.name}\` is not locked; run \`intent lock ${sources[0].file}\``);
            else if (grandText !== undefined && locked !== sha(grandText)) err(base.line, "LOCK", `the base's base \`${up.name}\` changed since it was locked; review it, then run \`intent lock ${sources[0].file}\``);
          }
          const grand = resolveBase(up, [...chain, ref.name]);
          if (grand) resolved = refine(grand.app, parsed.app, parsed.app.refinements ?? [], err, warn);
        }
      }
      return { app: resolved, text, digest };
    };
    const got = resolveBase(base, [sources[0].file]);
    if (got) {
      const { app: resolvedBase, digest } = got;
      const parsed = { app: resolvedBase };
      if (!opts.ignoreLock) {
        const locked = lock.get(base.name);
        if (!locked) err(base.line, "LOCK", `the base \`${base.name}\` is not locked; run \`intent lock ${sources[0].file}\``);
        else if (locked !== digest) {
          // Which of this spec's overrides touch a part the base changed?
          const fp = readOverrideLock(sources[0].file);
          const changed = (app.refinements ?? []).filter((r) => fp.has(targetOf(r)) && fp.get(targetOf(r)) !== sha(JSON.stringify(baseTarget(parsed.app, r) ?? null)));
          for (const r of changed) warn(r.line, "BASE_CHANGED", `the base changed the part this overrides (${targetOf(r)}): review your override against the new base`);
          err(base.line, "LOCK", `the base \`${base.name}\` changed since it was locked; review it${changed.length ? ` (it changed ${changed.length} part(s) you override)` : ""}, then run \`intent lock ${sources[0].file}\``);
        }
      }
      app = refine(parsed.app, app, app.refinements ?? [], err, warn);
      baseApp = parsed.app;
    }
  } else if (app.refinements?.length) err(app.refinements[0].line, "SYNTAX", "`override`, `addTo`, `dropElement`, `dropExample` and `dropHandler` need `extends(<published app>)`");

  // A contract: the app implements it. Its types and endpoint signatures come from the contract;
  // the app adds only behaviour. Anything that does not match is an error, never a silent drift.
  if (app.implements) {
    const c = app.implements;
    const path = bundlePath(c.name);
    if (!existsSync(path)) err(c.line, "UNKNOWN_NAME", `no contract \`${c.name}\` (looked for ${shown(path)}): a contract lives in \`lib/<area>/<name>.intent.dsl\` and starts with \`contract(${c.name})\`; run \`intent lock\` after writing it`);
    else {
      const text = readFileSync(path, "utf8");
      const idx = sources.push({ file: shown(path), text }) - 1;
      const parsed = parseSyntax(text);
      if (!unread(c.name, path, parsed, c.line)) {
        offsetLines(parsed.app, idx * LINE_BASE);
        diagnostics.push(...parsed.diagnostics.map((d) => ({ ...d, line: d.line + idx * LINE_BASE })));
        if (parsed.app.kind !== "contract") err(c.line, "BAD_BINDING", `${shown(path)} is not a contract (it starts with \`${parsed.app.kind ?? "?"}\`): \`implements\` names a file that starts with \`contract(${c.name})\``);
        else if (parsed.app.name !== c.name) err(c.line, "BAD_BINDING", `${shown(path)} must declare \`contract(${c.name})\` (it declares \`contract(${parsed.app.name})\`)`);
        const digest = sha(text);
        bundles.push({ name: c.name, file: shown(path), sha: digest });
        if (!opts.ignoreLock) {
          const locked = lock.get(c.name);
          if (!locked) err(c.line, "LOCK", `the contract \`${c.name}\` is not locked; run \`intent lock ${sources[0].file}\``);
          else if (locked !== digest) err(c.line, "LOCK", `the contract \`${c.name}\` changed since it was locked; review it, then run \`intent lock ${sources[0].file}\``);
        }
        implementContract(app, parsed.app, err);
      }
    }
  }

  // Layers: `layer cors = std.http.cors` in an api app. Each layer is a checked, locked spec of its
  // own; the app binds its params. Its build is reused by every app (keyed by its canonical text).
  for (const l of app.layers ?? []) {
    if (app.profile !== "api") err(l.line, "BAD_BINDING", "layers wrap an api: add `profile(api)`");
    const path = bundlePath(l.layer);
    if (!existsSync(path)) {
      err(l.line, "UNKNOWN_NAME", `no layer \`${l.layer}\` (looked for ${shown(path)})`);
      continue;
    }
    const loaded = load(path, { ...opts, quality: undefined });
    if (!loaded.app) {
      err(l.line, "BAD_BINDING", `the layer ${l.layer} has errors; run \`intent check ${shown(path)}\``);
      continue;
    }
    if (loaded.app.kind !== "layer") {
      err(l.line, "BAD_BINDING", `${l.layer} is not a layer`);
      continue;
    }
    const text = readFileSync(path, "utf8");
    bundles.push({ name: l.layer, file: shown(path), sha: sha(text) });
    if (!opts.ignoreLock) {
      const locked = lock.get(l.layer);
      if (!locked) err(l.line, "LOCK", `the layer \`${l.layer}\` is not locked; run \`intent lock ${sources[0].file}\``);
      else if (locked !== sha(text)) err(l.line, "LOCK", `the layer \`${l.layer}\` changed since it was locked; review it, then run \`intent lock ${sources[0].file}\``);
    }
    l.spec = loaded.app;
    l.digest = sha(printApp(loaded.app)).slice(0, 12);
    const params = new Map((loaded.app.params ?? []).map((p) => [p.name, p]));
    // The layer's records are the app's too (a state field bound to \`keys: List ApiKey\` holds ApiKeys).
    app.records.push(...(loaded.app.records ?? []).filter((r) => !app.records.some((x) => x.name === r.name)));
    for (const b of l.bindings) {
      const p = params.get(b.name);
      // A param bound to the app's state (\`keys = apiKeys\`): the layer reads it on every request, so it can change (sign-up).
      const st = b.state ? app.state.find((f) => f.name === b.state) : undefined;
      if (p && b.state && !st) err(b.line, "UNKNOWN_NAME", `no state \`${b.state}\` to bind \`${b.name}\` to`);
      else if (p && st && JSON.stringify(st.type) !== JSON.stringify(p.type)) err(b.line, "BAD_BINDING", `\`${b.name}\` is ${typeToString(p.type)}, but state \`${b.state}\` is ${typeToString(st.type)}`);
      if (!p) err(b.line, "UNKNOWN_NAME", `layer ${l.layer} has no param \`${b.name}\` (${[...params.keys()].join(", ") || "none"})`);
      else if (Array.isArray(b.value) && p.type.k !== "List") err(b.line, "BAD_BINDING", `\`${b.name}\` is one ${p.type.k === "Named" ? p.type.name : p.type.k}, not a list`);
      else if (!Array.isArray(b.value) && b.value.k === "table" && p.type.k !== "List") err(b.line, "BAD_BINDING", `\`${b.name}\` is not a list; a table does not fit`);
    }
    for (const p of params.values()) if (p.default === undefined && !l.bindings.some((b) => b.name === p.name)) err(l.line, "BAD_BINDING", `layer ${l.layer} needs \`${p.name}\`: set it in the block of \`behind\` (\`set(${p.name}, …)\`)`);
    for (const pv of loaded.app.provides ?? [])
      for (const ep of app.endpoints ?? []) if (ep.params.some((x) => x.name === pv.name)) err(sigLineOf(ep), "DUPLICATE", `endpoint ${ep.name} has a param \`${pv.name}\`, which layer ${l.alias} also provides`);
  }

  // Clients: `uses <contract> as <alias>` brings the contract's types, and its endpoints as calls.
  const declared = new Set<RecordDecl | ChoiceDecl>([...app.records, ...app.choices]); // the app's own, before any layer's
  for (const u of app.uses ?? []) {
    const path = bundlePath(u.contract);
    if (!existsSync(path)) {
      err(u.line, "UNKNOWN_NAME", `no contract \`${u.contract}\` (looked for ${shown(path)}): a contract lives in \`lib/<area>/<name>.intent.dsl\` and starts with \`contract(${u.contract})\`; run \`intent lock\` after writing it`);
      continue;
    }
    const text = readFileSync(path, "utf8");
    const idx = sources.push({ file: shown(path), text }) - 1;
    const parsed = parseSyntax(text);
    if (unread(u.contract, path, parsed, u.line)) continue;
    offsetLines(parsed.app, idx * LINE_BASE);
    diagnostics.push(...parsed.diagnostics.map((d) => ({ ...d, line: d.line + idx * LINE_BASE })));
    if (parsed.app.kind === "platform") err(u.line, "BAD_BINDING", `\`${u.contract}\` is a platform: its operations are done at once, in the app's own build, so it is imported, not used: \`import(${u.contract})\` (\`uses\` names a contract whose operations answer later, from a module that runs somewhere else)`);
    else if (parsed.app.kind !== "contract") err(u.line, "BAD_BINDING", `${shown(path)} is not a contract (it starts with \`${parsed.app.kind ?? "?"}\`): \`uses\` names a file that starts with \`contract(${u.contract})\``);
    else if (parsed.app.name !== u.contract) err(u.line, "BAD_BINDING", `${shown(path)} must declare \`contract(${u.contract})\` (it declares \`contract(${parsed.app.name})\`)`);
    const digest = sha(text);
    bundles.push({ name: u.contract, file: shown(path), sha: digest });
    if (!opts.ignoreLock) {
      const locked = lock.get(u.contract);
      if (!locked) err(u.line, "LOCK", `the contract \`${u.contract}\` is not locked; run \`intent lock ${sources[0].file}\``);
      else if (locked !== digest) err(u.line, "LOCK", `the contract \`${u.contract}\` changed since it was locked; review it, then run \`intent lock ${sources[0].file}\``);
    }
    let providerDigest: string | undefined;
    let providerCallers: string[] | undefined;
    let providerAccess: Record<string, string[]> | undefined;
    let providerDraws: { what: string; space?: Space }[] | undefined;
    let providerClock = false;
    // The line of the `wire` that names the module: what is wrong with that module is said there.
    const wireLine = app.wires?.find((w) => w.alias === u.alias)?.line ?? u.line;
    if (u.testedWith && !existsSync(join(PROJECT_ROOT, u.testedWith))) err(wireLine, "UNKNOWN_NAME", `no provider spec at ${u.testedWith}`);
    else if (u.testedWith) {
      // The provider the examples run against: it must implement this contract, and build.
      const p = load(join(PROJECT_ROOT, u.testedWith), opts);
      if (!p.app) err(wireLine, "PROVIDER", `the provider ${u.testedWith} has errors; run \`intent check ${u.testedWith}\``);
      else if (p.app.implements?.name !== u.contract) err(wireLine, "PROVIDER", `${u.testedWith} does not implement \`${u.contract}\``);
      else {
        providerDigest = sha(printApp(p.app)).slice(0, 12);
        // Whom a test may act as against it (its key owners), and its access rules per endpoint (the source map's).
        providerCallers = keyOwners(p.app).owners;
        if (p.app.access) providerAccess = rulesByTarget(p.app);
        // What the provider draws: a screen's example may steer it (`steer random BookingCode = …` reaches the provider).
        const drawn = buildSites(p.app).map((s) => ({ what: s.form === "shuffle" ? "shuffle" : s.form === "pick" ? "pick" : (s.type ?? ""), ...(s.space ? { space: s.space } : {}) })).filter((d) => d.what);
        if (drawn.length) providerDraws = drawn;
        // A provider that reads the clock: the screen's \`wait\` moves it on.
        providerClock = usesClock(p.app);
      }
    }
    app.imports = [...(parsed.app.imports ?? []), ...(app.imports ?? [])];
    for (const r of parsed.app.refined ?? []) if (!(app.refined ?? []).some((x) => sameDecl(x, r))) (app.refined ??= []).push(r); // an expanded app prints them: the same one again is no second declaration
    app.records.push(...parsed.app.records.filter((r) => !app.records.some((x) => x.name === r.name)));
    app.choices.push(...parsed.app.choices.filter((c) => !app.choices.some((x) => x.name === c.name)));
    // A client's layer (`through std.http.sendKey`): checked and locked like a service's layer; its params bind to state or literals.
    if (u.through) {
      const l = u.through;
      const lpath = bundlePath(l.layer);
      const loaded = existsSync(lpath) ? load(lpath, opts) : undefined;
      if (!loaded) err(l.line, "UNKNOWN_NAME", `no layer \`${l.layer}\` (looked for ${shown(lpath)})`);
      else if (!loaded.app) err(l.line, "BAD_BINDING", `the layer ${l.layer} has errors; run \`intent check ${shown(lpath)}\``);
      else if (!loaded.app.beforeCall) err(l.line, "BAD_BINDING", `${l.layer} is not a client's layer (it has no \`beforeEveryCall\`)`);
      else {
        const text = readFileSync(lpath, "utf8");
        bundles.push({ name: l.layer, file: shown(lpath), sha: sha(text) });
        if (!opts.ignoreLock) {
          const locked = lock.get(l.layer);
          if (!locked) err(l.line, "LOCK", `the layer \`${l.layer}\` is not locked; run \`intent lock ${sources[0].file}\``);
          else if (locked !== sha(text)) err(l.line, "LOCK", `the layer \`${l.layer}\` changed since it was locked; review it, then run \`intent lock ${sources[0].file}\``);
        }
        l.spec = loaded.app;
        // A client layer's records and choices are the app's too (`std.actions` declares Permission).
        // The app cannot declare one of its own with the same name: the layer reads its own.
        for (const t of [...(loaded.app.records ?? []), ...(loaded.app.choices ?? [])]) {
          const mine = [...declared].find((x) => x.name === t.name);
          if (mine && !sameDecl(mine, t))
            err(mine.line, "DUPLICATE", `\`${t.name}\` comes from the layer ${l.layer}: the app cannot declare its own (use the layer's, or give yours another name)`);
        }
        for (const r of loaded.app.records ?? []) if (!app.records.some((x) => x.name === r.name)) app.records.push(r);
        for (const c of loaded.app.choices ?? []) if (!app.choices.some((x) => x.name === c.name)) app.choices.push(c);
        l.digest = sha(printApp(loaded.app)).slice(0, 12);
        const params = new Map((loaded.app.params ?? []).map((p) => [p.name, p]));
        for (const b of l.bindings) {
          const p = params.get(b.name);
          const st = b.state ? app.state.find((f) => f.name === b.state) : undefined;
          if (!p) err(b.line, "UNKNOWN_NAME", `layer ${l.layer} has no param \`${b.name}\` (${[...params.keys()].join(", ") || "none"})`);
          else if (b.state && !st) err(b.line, "UNKNOWN_NAME", `no state \`${b.state}\` to bind \`${b.name}\` to`);
          else if (st && JSON.stringify(st.type) !== JSON.stringify(p.type)) err(b.line, "BAD_BINDING", `\`${b.name}\` is ${typeToString(p.type)}, but state \`${b.state}\` is ${typeToString(st.type)}`);
        }
        for (const p of params.values()) if (p.default === undefined && !l.bindings.some((b) => b.name === p.name)) err(l.line, "BAD_BINDING", `layer ${l.layer} needs \`${p.name}\`: set it in the block of \`through\` (\`set(${p.name}, <state or value>)\`)`);
      }
    }
    (app.clients ??= []).push({ alias: u.alias, contract: parsed.app, testedWith: u.testedWith, providerDigest, through: u.through, ...(u.only ? { only: u.only } : {}), line: u.line, ...(providerCallers ? { providerCallers } : {}), ...(providerAccess ? { providerAccess } : {}), ...(providerDraws ? { providerDraws } : {}), ...(providerClock ? { providerClock } : {}) });
  }

  // Load bundles depth-first; every bundle once.
  const loaded = new Map<string, App>();
  const loadBundle = (name: string, fromLine: number): App | undefined => {
    if (loaded.has(name)) return loaded.get(name);
    const path = bundlePath(name);
    if (!existsSync(path)) {
      err(fromLine, "UNKNOWN_NAME", `no bundle \`${name}\` (looked for ${shown(path)})`);
      return;
    }
    const text = readFileSync(path, "utf8");
    const idx = sources.push({ file: shown(path), text }) - 1;
    const parsed = parseSyntax(text);
    if (unread(name, path, parsed, fromLine)) return;
    offsetLines(parsed.app, idx * LINE_BASE);
    diagnostics.push(...parsed.diagnostics.map((d) => ({ ...d, line: d.line + idx * LINE_BASE })));
    if (parsed.app.kind === "contract" && parsed.app.componentContract) err(fromLine, "BAD_BINDING", `\`${name}\` is the contract of a component, not a bundle: a component names it as its first line (\`component(Name) { implements(${name}) … }\`), and an app imports the bundle that holds such a component; drop this \`import\``);
    else if (parsed.app.kind === "contract") err(fromLine, "BAD_BINDING", `\`${name}\` is a contract, not a bundle: its records and choices come with it where you name it — \`uses(${name}, as = <alias>)\` in a screen or job that calls it, \`implements(${name})\` in the service; drop this \`import\` (import a domain bundle the contract imports, when you use its names)`);
    else if (parsed.app.kind !== "bundle" && parsed.app.kind !== "platform") err(fromLine, "BAD_BINDING", `${shown(path)} is not a bundle or a platform (it starts with \`${parsed.app.kind ?? "?"}\`)`);
    else if (parsed.app.name !== name) err(idx * LINE_BASE + 1, "BAD_BINDING", `this file must declare \`${parsed.app.kind}(${name})\` (it declares \`${parsed.app.kind}(${parsed.app.name})\`)`);
    const digest = sha(text);
    bundles.push({ name, file: shown(path), sha: digest });
    if (!opts.ignoreLock) {
      const locked = lock.get(name);
      if (!locked) err(fromLine, "LOCK", `bundle \`${name}\` is not locked; run \`intent lock ${sources[0].file}\``);
      else if (locked !== digest) err(fromLine, "LOCK", `bundle \`${name}\` changed since it was locked (${locked} → ${digest}); review the change, then run \`intent lock ${sources[0].file}\``);
    }
    loaded.set(name, parsed.app);
    for (const imp of parsed.app.imports ?? []) loadBundle(imp.bundle, imp.line);
    return parsed.app;
  };
  for (const imp of app.imports ?? []) loadBundle(imp.bundle, imp.line);
  // Platforms an app imports: their functions are available by name (the installation implements them).
  for (const imp of app.imports ?? []) {
    const p = loaded.get(imp.bundle);
    if (p?.kind === "platform" && !app.platforms?.some((x) => x.name === p.name)) (app.platforms ??= []).push({ name: p.name, functions: p.functions ?? [], records: p.records });
  }

  // Contracts of components: `implements(std.pager)` as the first line of a component names a contract that stands
  // in a file of its own. It is read once, put where the `contract` block would stand, and the body is checked
  // against it as the parser checks it against a block. Its records and choices come with it, as a bundle's do.
  const contracts = new Map<string, { app: App; idx: number; file: string } | undefined>();
  const readContract = (ref: { name: string; line: number }) => {
    if (contracts.has(ref.name)) return contracts.get(ref.name);
    contracts.set(ref.name, undefined);
    const path = bundlePath(ref.name);
    if (!existsSync(path)) return void err(ref.line, "UNKNOWN_NAME", `no contract \`${ref.name}\` (looked for ${shown(path)}): a contract lives in \`lib/<area>/<name>.intent.dsl\` and starts with \`contract(${ref.name})\`; run \`intent lock\` after writing it`);
    const text = readFileSync(path, "utf8");
    const idx = sources.push({ file: shown(path), text }) - 1;
    const parsed = parseSyntax(text);
    if (unread(ref.name, path, parsed, ref.line)) return;
    offsetLines(parsed.app, idx * LINE_BASE);
    diagnostics.push(...parsed.diagnostics.map((d) => ({ ...d, line: d.line + idx * LINE_BASE })));
    const digest = sha(text);
    bundles.push({ name: ref.name, file: shown(path), sha: digest });
    if (!opts.ignoreLock) {
      const locked = lock.get(ref.name);
      if (!locked) err(ref.line, "LOCK", `the contract \`${ref.name}\` is not locked; run \`intent lock ${sources[0].file}\``);
      else if (locked !== digest) err(ref.line, "LOCK", `the contract \`${ref.name}\` changed since it was locked; review it, then run \`intent lock ${sources[0].file}\``);
    }
    if (parsed.app.kind !== "contract") return void err(ref.line, "BAD_BINDING", `${shown(path)} is not a contract (it starts with \`${parsed.app.kind ?? "?"}\`): \`implements\` names a file that starts with \`contract(${ref.name})\``);
    if (parsed.app.name !== ref.name) return void err(ref.line, "BAD_BINDING", `${shown(path)} must declare \`contract(${ref.name})\` (it declares \`contract(${parsed.app.name})\`)`);
    if (!parsed.app.componentContract) return void err(ref.line, "BAD_BINDING", `\`${ref.name}\` is the contract of a service (its ports are endpoints): a component implements the contract of a component, which holds \`param\`, \`provides\`, \`operation\` and \`screen\``);
    const got = { app: parsed.app, idx, file: shown(path) };
    contracts.set(ref.name, got);
    loaded.set(ref.name, parsed.app); // its records and choices are merged below
    for (const imp of parsed.app.imports ?? []) loadBundle(imp.bundle, imp.line);
    return got;
  };
  const implementing: Component[] = [];
  const unfit = new Set<Component>(); // a body that does not keep its contract: the contract's examples are not run on it
  for (let grew = true; grew; ) {
    grew = false;
    for (const owner of [app, ...loaded.values()])
      for (const comp of owner.components) {
        const ref = comp.implements;
        if (!ref || implementing.includes(comp)) continue;
        implementing.push(comp);
        grew = true;
        const k = readContract(ref);
        if (!k) continue;
        const cc = structuredClone(k.app.componentContract!);
        comp.contract = cc.contract;
        comp.params = cc.params;
        const said = (tps?: string[]) => (tps?.length ? `\`of = ${tps.length > 1 ? `listOf(${tps.join(", ")})` : tps[0]}\`` : "no type parameter");
        if ((comp.typeParams ?? []).join(",") !== (cc.typeParams ?? []).join(",") && unfit.add(comp))
          err(comp.line, "CONTRACT", `component ${comp.name} implements \`${ref.name}\`, which has ${said(cc.typeParams)} (${k.file}:${cc.contract.line % LINE_BASE}), but the component has ${said(comp.typeParams)}: a component has the type parameters of its contract, by the same names`);
        if (!comp.body) continue;
        // What the body does not keep is said at the component (its `implements` line), with the contract's line.
        checkContract(comp.name, cc.contract, comp.body, (line, code, message, col) => {
          unfit.add(comp);
          return Math.floor(line / LINE_BASE) === k.idx ? err(ref.line, code, `${message} (\`${ref.name}\`, ${k.file}:${line % LINE_BASE})`) : err(line, code, message, col);
        });
        if (comp.examplesWith && !cc.contract.examples.length) err(comp.examplesWith.line, "SYNTAX", `component ${comp.name} has \`examplesWith\` but its contract \`${ref.name}\` has no \`example\``);
      }
  }

  // Merge declarations of all loaded bundles. One flat namespace: a clash is an error.
  const owner = new Map<string, string>();
  for (const r of app.records) owner.set(r.name, "this file");
  for (const c of app.choices) owner.set(c.name, "this file");
  for (const r of app.refined ?? []) owner.set(r.name, "this file");
  for (const c of app.components) owner.set(c.name, "this file");
  const claim = (name: string, by: string, line: number) => {
    const prev = owner.get(name);
    if (prev && prev !== by) err(line, "DUPLICATE", `\`${name}\` comes from both ${prev} and ${by}; rename one with \`import(${by}.${name}, as = Other${name})\``);
    owner.set(name, by);
  };
  const aliases = new Map<string, Map<string, string>>(); // bundle → name → alias
  const renamedAt = new Map<string, number>(); // "bundle.Name" → the import line that renamed it (a clash is reported there)
  for (const imp of app.imports ?? []) {
    if (!imp.name) continue;
    const b = loaded.get(imp.bundle);
    if (b && ![...b.records, ...b.choices, ...(b.refined ?? []), ...b.components].some((d) => d.name === imp.name))
      err(imp.line, "UNKNOWN_NAME", `bundle ${imp.bundle} has no \`${imp.name}\``);
    // A new name that the bundle or the app already has would declare it twice: say so at the import.
    const taken = b && imp.alias ? [...b.records, ...b.choices, ...(b.refined ?? []), ...b.components, ...app.records, ...app.choices, ...(app.refined ?? []), ...app.components].find((d) => d.name === imp.alias && d.name !== imp.name) : undefined;
    if (taken) err(imp.line, "DUPLICATE", `\`${imp.alias}\` is already a name here (from ${b!.records.includes(taken as RecordDecl) || b!.choices.includes(taken as ChoiceDecl) || b!.components.includes(taken as Component) ? `bundle ${imp.bundle}` : "this app"}): rename \`${imp.name}\` to something else`);
    else if (imp.alias) {
      if (!aliases.has(imp.bundle)) aliases.set(imp.bundle, new Map());
      aliases.get(imp.bundle)!.set(imp.name, imp.alias);
      renamedAt.set(`${imp.bundle}.${imp.name}`, imp.line);
    }
  }
  // Rename the types a field or answer uses: an aliased record or choice, everywhere in the bundle.
  const renameType = (t: Type, m: Map<string, string>): Type => {
    if (t.k === "Named" || t.k === "Ref") return m.has(t.name) ? { ...t, name: m.get(t.name)! } : t;
    if (t.k === "List" || t.k === "Maybe" || t.k === "Map") return { ...t, of: renameType(t.of, m) };
    return t;
  };
  const designs: Design[] = [];
  for (const [name, b] of loaded) {
    const m = aliases.get(name);
    for (const r of b.records) {
      const rec: RecordDecl = m ? { ...r, name: m.get(r.name) ?? r.name, fields: r.fields.map((f) => ({ ...f, type: renameType(f.type, m) })) } : r;
      if (app.records.some((x) => sameDecl(x, rec))) continue; // this file says it as the bundle does (an expanded spec): one declaration
      claim(rec.name, name, renamedAt.get(`${name}.${r.name}`) ?? r.line);
      app.records.push(rec);
    }
    for (const c of b.choices) {
      const ch: ChoiceDecl = m ? { ...c, name: m.get(c.name) ?? c.name } : c;
      if (app.choices.some((x) => sameDecl(x, ch))) continue;
      claim(ch.name, name, renamedAt.get(`${name}.${c.name}`) ?? c.line);
      app.choices.push(ch);
    }
    for (const r of b.refined ?? []) {
      const rf: RefinedDecl = m ? { ...r, name: m.get(r.name) ?? r.name } : r;
      if ((app.refined ?? []).some((x) => sameDecl(x, rf))) continue;
      claim(rf.name, name, renamedAt.get(`${name}.${r.name}`) ?? r.line);
      (app.refined ??= []).push(rf);
    }
    for (const c of b.components) {
      const alias = m?.get(c.name);
      const comp: Component = { ...c, name: alias ?? c.name, from: name };
      if (app.components.some((x) => sameDecl(x, comp))) continue;
      // A refinement overrode this imported component (`override component`): the override is the one.
      if (app.components.some((x) => x.name === comp.name && x.from === "override")) continue;
      claim(comp.name, name, renamedAt.get(`${name}.${c.name}`) ?? c.line);
      app.components.push(comp);
    }
    if (b.design) designs.push(b.design);
  }
  // Design: bundles in import order, then the app's own settings on top.
  if (designs.length) {
    const merged: Design = { colors: {} };
    for (const d of [...designs, ...(app.design ? [app.design] : [])]) {
      Object.assign(merged.colors, d.colors);
      for (const k of ["look", "font", "radius", "density"] as const) if (d[k]) merged[k] = d[k];
    }
    app.design = merged;
  }

  // A contract's \`ref\` params (\`path id: ref Ticket\`) hold the record's key: its type, from the app's records.
  for (const c of app.clients ?? [])
    for (const ep of c.contract.endpoints ?? [])
      for (const p of ep.params) {
        const t = p.type.k === "Maybe" ? p.type.of : p.type;
        if (t.k !== "Ref" || t.key) continue;
        const rec = [...app.records, ...c.contract.records].find((r) => r.name === t.name);
        const key = rec?.fields.find((f) => f.name === (rec.key ?? "id"));
        if (key) t.key = key.type;
      }
  // `Problem` is the body of every refusal: { "error": "…" }. Built in for services and contracts.
  if ((app.profile === "api" || (app.kind === "contract" && !app.componentContract) || app.clients?.length) && !app.records.some((r) => r.name === "Problem"))
    app.records.push({ name: "Problem", fields: [{ name: "error", type: { k: "Text" }, line: 0 }], line: 0 });
  // The examples of a contract of another file, with the component that implements it: what they say wrong is said on
  // the contract's own lines. The contract of a component, on its own: its examples name its ports and listed elements.
  for (const c of implementing) if (c.contract && c.body && !unfit.has(c)) for (const p of contractProblems(c, app)) err(p.line, p.code, p.message);
  if (app.componentContract) for (const p of contractProblems({ name: app.name, look: "", line: 1, params: app.componentContract.params, typeParams: app.componentContract.typeParams, contract: app.componentContract.contract, body: emptyApp() }, app, true)) err(p.line, p.code, p.message);
  for (const c of app.components) if (c.body) lintComponent(c, warn);
  const used = expandUses(app, err, warn);
  jobScreen(app, err);
  app.sources = sources;
  if (app.name && app.kind !== "bundle" && !app.componentContract) {
    // (the contract of a service is checked as an api without behaviour; the contract of a component as a bundle is: by its form)
    diagnostics.push(...checkApp(app, main.clockLine, used, new Set(diagnostics.filter((d) => d.code === "SYNTAX").map((d) => d.line))));
    checkDirectImports(app, sources, bundles, ownImports, err);
  }
  // The compiler's checks, then std.quality's hints at the project's levels (`intent check` adds the
  // project's own rule sets: it loads with `quality: false` and applies them all).
  if (opts.quality !== false && app.name)
    diagnostics.splice(0, diagnostics.length, ...(opts.quality ? applyQuality(file, app, diagnostics, opts.quality.sets, opts.quality.config) : withStdQuality(file, app, diagnostics, readProject()?.quality?.levels)));
  // One diagnostic once: a component used twice says its own findings once.
  const said = new Set<string>();
  const out = diagnostics.map((d) => ({ ...d, ...at(d.line) })).filter((d) => {
    const k = `${d.file}:${d.line}:${d.col}:${d.code}:${d.message}`;
    return said.has(k) ? false : (said.add(k), true);
  });
  // The examples in the contracts of this file's components: each component runs them in a host app the
  // compiler writes, checked here on this file's lines.
  if ((app.kind === "bundle" || app.kind === "app") && opts.hosts !== false && app.components.some((c) => c.contract?.examples.length && !c.from))
    out.push(...checkHosts(sources[0].file, sources[0].text, unfit.size ? { ...app, components: app.components.filter((c) => !unfit.has(c)) } : app, (f) => load(f, { ignoreLock: true, quality: false, hosts: false, core: true }), out).map((d) => ({ ...d, file: d.file ?? sources[0].file })));
  out.sort((a, b) => (a.file === b.file ? a.line - b.line || a.col - b.col : a.file === sources[0].file ? -1 : 1));
  // What a spec names in another language is not read, so nothing else can be said of the spec: those errors alone.
  if (out.some((d) => d.code === "LANGUAGE")) return { diagnostics: out.filter((d) => d.code === "LANGUAGE"), sources, bundles, read: app };
  return { app: out.some((d) => d.level === "error") ? undefined : app, diagnostics: out, sources, bundles, base: baseApp, read: app };
}

/**
 * A name used in this file must be declared in it, or in a spec it names itself (`import`, `uses`,
 * `implements`, `extends`): not one that only arrives through another spec. Checked for references
 * in sentences (`@Solved`) and for types in this file's own declarations (`mine: List Ticket`).
 */
function checkDirectImports(app: App, sources: { file: string }[], bundles: { name: string; file: string }[], ownImports: Set<string>, err: (line: number, code: string, message: string) => void) {
  const fileOf = (line: number) => sources[Math.floor(line / LINE_BASE)]?.file;
  const direct = new Set<string | undefined>([sources[0]?.file]);
  for (const b of bundles) if (ownImports.has(b.name)) direct.add(b.file);
  // Where each type, field, choice and value is declared (a name may be declared in several places).
  const decls = new Map<string, { line: number; what: string }[]>();
  const add = (name: string, line: number, what: string) => decls.set(name, [...(decls.get(name) ?? []), { line, what }]);
  for (const r of app.records) {
    add(r.name, r.line, `record ${r.name}`);
    for (const f of r.fields) add(f.name, r.line, `a field of ${r.name}`);
  }
  for (const c of app.choices) {
    add(c.name, c.line, `choice ${c.name}`);
    for (const v of c.values) add(v, c.line, `a value of choice ${c.name}`);
  }
  for (const r of app.refined ?? []) add(r.name, r.line, `type ${r.name}`);
  // One report per missing import: at the first use, with the names this file takes from it.
  const missing = new Map<string, { line: number; file: string; names: string[] }>();
  const check = (name: string, line: number, how: string) => {
    const ds = decls.get(name);
    if (!ds || ds.some((d) => d.line === 0 || direct.has(fileOf(d.line)))) return;
    const file = fileOf(ds[0].line)!;
    const bundle = bundles.find((b) => b.file === file)?.name ?? file;
    const m = missing.get(bundle) ?? missing.set(bundle, { line, file, names: [] }).get(bundle)!;
    if (line < m.line) m.line = line;
    if (!m.names.includes(how)) m.names.push(how);
  };
  for (const s of sentences(app)) if (s.line < LINE_BASE) for (const r of refsIn(s.text)) check(r.split(".")[0], s.line, `\`@${r.split(".")[0]}\``);
  const types = (t: Type): string[] => (t.k === "Named" || t.k === "Ref" ? [t.name] : t.k === "List" || t.k === "Maybe" || t.k === "Map" ? types(t.of) : []);
  for (const f of app.state) if (f.line < LINE_BASE) for (const n of types(f.type)) check(n, f.line, `\`${n}\``);
  for (const r of app.records) if (r.line < LINE_BASE && r.line > 0) for (const f of r.fields) for (const n of types(f.type)) check(n, r.line, `\`${n}\``);
  const walk = (els: Element[]) => els.forEach((el) => (el.line < LINE_BASE && el.of && check(el.of, el.line, `\`${el.of}\``), walk(el.children)));
  walk(app.screen);
  if (!app.implements) for (const ep of app.endpoints ?? []) if (ep.line < LINE_BASE) for (const t of [...ep.params.map((p) => p.type), ...(ep.returns ? [ep.returns] : []), ...(ep.answers ?? []).flatMap((a) => (a.type ? [a.type] : []))]) for (const n of types(t)) check(n, sigLineOf(ep), `\`${n}\``);
  for (const e of app.events ?? []) if (e.line < LINE_BASE) for (const n of types(e.type)) check(n, e.line, `\`${n}\``);
  for (const [bundle, m] of missing) {
    const shown = m.names.slice(0, 5).join(", ") + (m.names.length > 5 ? ` and ${m.names.length - 5} more` : "");
    err(m.line, "IMPORT", `this file uses ${shown} from ${bundle} (${m.file}), but does not import it: add \`import(${bundle})\``);
  }
}

/** Merge a contract into the app that implements it, and check that the app matches it exactly. */
function implementContract(app: App, contract: App, err: (line: number, code: string, message: string) => void) {
  app.profile ??= "api";
  app.imports = [...(contract.imports ?? []), ...(app.imports ?? [])];
  app.records.unshift(...contract.records);
  app.choices.unshift(...contract.choices);
  app.refined = [...(contract.refined ?? []), ...(app.refined ?? [])];
  const own = new Map((app.endpoints ?? []).map((e) => [e.name, e]));
  const merged: NonNullable<App["endpoints"]> = [];
  for (const sig of contract.endpoints ?? []) {
    const impl = own.get(sig.name);
    if (!impl) {
      err(app.implements!.line, "CONTRACT", `endpoint \`${sig.name}\` of the contract is not implemented: add \`endpoint(${sig.name}) { … }\` with its steps`);
      continue;
    }
    own.delete(sig.name);
    if (!impl.signatureOnly) {
      const same = impl.method === sig.method && impl.path === sig.path && JSON.stringify(impl.params.map((p) => [p.in, p.name, p.type])) === JSON.stringify(sig.params.map((p) => [p.in, p.name, p.type]));
      err(impl.line, "CONTRACT", same ? `the signature of endpoint \`${sig.name}\` comes from its contract (${sig.method} ${sig.path}): write only \`endpoint(${sig.name}) { … }\` with its steps` : `endpoint \`${sig.name}\` differs from its contract (${sig.method} ${sig.path}); write only \`endpoint(${sig.name}) { … }\` with its steps`);
    }
    if (impl.params.length && impl.signatureOnly) err(impl.line, "CONTRACT", `endpoint \`${sig.name}\`: its params come from the contract`);
    merged.push({ ...sig, steps: impl.steps, stepLines: impl.stepLines, body: impl.body, line: impl.line, sigLine: sig.line, note: impl.note ?? sig.note, returns: sig.returns ?? sig.answers?.find((a) => a.status < 300 && a.type)?.type });
  }
  for (const extra of own.values()) err(extra.line, "CONTRACT", `endpoint \`${extra.name}\` is not in the contract; a contract is the whole public surface. Add it to the contract first`);
  app.endpoints = merged;
  // Events are part of the public surface too: the contract declares them, the app publishes them.
  for (const e of app.events ?? []) if (!contract.events?.some((c) => c.name === e.name)) err(e.line, "CONTRACT", `event \`${e.name}\` is not in the contract; add it to the contract first`);
  app.events = [...(contract.events ?? [])];
  // The contract's examples run on every implementation (consumer-facing behaviour).
  app.examples.unshift(...contract.examples);
}

/** Inside a component, its own names must be marked (`@page`) so they can be renamed per instance. */
function lintComponent(c: Component, warn: (line: number, code: string, message: string) => void) {
  const body = c.body!;
  const locals = new Set([...body.state.map((f) => f.name), ...body.derive.map((d) => d.name), ...(c.params ?? []).map((p) => p.name)]);
  const check = (text: string | undefined, line: number) => {
    if (!text) return;
    for (const w of bareWords(text))
      // "on page @page": the bare word is ordinary English when the name is marked in the same sentence.
      if (locals.has(w) && !refsIn(text).includes(w) && !text.includes(`{${w}}`)) return warn(line, "UNSCOPED", `\`${w}\` belongs to component ${c.name}; write \`@${w}\` so each use gets its own`);
  };
  for (const d of body.derive) check(d.sentence, d.line);
  // In a call, `page = …` names the operation's param, not a name of the component.
  const said = (s: string) => (callOf(s) ? s.replace(/(^|[\s,])([a-z][A-Za-z0-9]*)\s*=(?!=)/g, "$1") : s);
  for (const h of [...body.handlers, ...(body.operations ?? [])]) h.steps.forEach((s, i) => check(said(s), h.stepLines?.[i] ?? h.line)); // on the step's own line
  for (const r of body.rules) check(r, c.line);
  const walk = (els: typeof body.screen) => {
    for (const el of els) {
      check(el.visibleWhen, el.line);
      check(el.enabledWhen, el.line);
      for (const t of el.tones ?? []) check(t.when, t.line);
      if (el.expr && !el.expr.startsWith('"')) check(el.expr, el.line);
      walk(el.children);
    }
  };
  walk(body.screen);
}

/** Fingerprints of the base parts a refining spec overrides, as locked: target → sha. */
export function readOverrideLock(file: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(LOCK)) return out;
  for (const line of readFileSync(LOCK, "utf8").split("\n")) {
    const m = line.match(/^@override\s+(\S+)\s+sha256:([0-9a-f]+)\s+(.+)$/);
    if (m && m[1] === file) out.set(m[3], m[2]);
  }
  return out;
}

/** Write intent.lock for every bundle the given files use. */
export function writeLock(files: string[], installed: { name: string; version: string; sha: string; file: string }[] = []): { name: string; sha: string; file: string; version?: string }[] {
  const all = new Map<string, { name: string; sha: string; file: string; version?: string }>();
  const versions = readLockVersions();
  const overrides: string[] = [];
  if (existsSync(LOCK))
    for (const line of readFileSync(LOCK, "utf8").split("\n")) if (line.startsWith("@override") && !files.some((f) => line.split(/\s+/)[1] === shown(f))) overrides.push(line);
  for (const [name, digest] of readLock()) all.set(name, { name, sha: digest, file: shown(bundlePath(name)), version: versions.get(name) });
  for (const d of installed) all.set(d.name, d);
  for (const f of files) {
    const loaded = load(f, { ignoreLock: true });
    for (const b of loaded.bundles) all.set(b.name, { ...b, version: b.file.includes(".intent/deps/") ? all.get(b.name)?.version : undefined });
    const child = parseSyntax(readFileSync(f, "utf8")).app;
    if (loaded.base)
      for (const r of child.refinements ?? []) overrides.push(`@override ${shown(f)} sha256:${sha(JSON.stringify(baseTarget(loaded.base, { ...r } as never) ?? null))} ${targetOf(r)}`);
  }
  const rows = [...all.values()].sort((a, b) => a.name.localeCompare(b.name));
  const width = Math.max(10, ...rows.map((r) => r.name.length)) + 2;
  const pins = compilerPins();
  writeFileSync(
    LOCK,
    `# intent.lock — generated by \`intent lock\`. Commit it.\n# A bundle, the language or the model changing must be reviewed and locked again; builds never pick up a change silently.\n@language ${pins.languageVersion} sha256:${pins.language}  docs/LANGUAGE.md\n@model    ${pins.model}\n${rows.map((r) => `${r.name.padEnd(width)}${r.version ? `${r.version} ` : ""}sha256:${r.sha}  ${r.file}`).join("\n")}\n${overrides.length ? overrides.join("\n") + "\n" : ""}`,
  );
  return rows;
}

/** Where a (possibly encoded) line comes from, with its text. */
export function where(app: App, line: number): { file: string; line: number; text: string } {
  const src = app.sources?.[Math.floor(line / LINE_BASE)] ?? app.sources?.[0];
  const l = line % LINE_BASE;
  return { file: src?.file ?? "", line: l, text: src?.text.split("\n")[l - 1]?.trim() ?? "" };
}

export interface SourceEntry {
  kind: string;
  file: string;
  line: number;
  text: string;
  instance?: string; // the component instance it belongs to (e.g. "pager")
  component?: string; // and that instance's component, with its bundle
  bundle?: string;
  path?: string; // a screen's address
  origin?: "ai"; // a rule an LLM wrote (`rules by ai`)
  follows?: string[]; // the references the sentence reads through (`Comment.ticket in tickets`)
  form?: string; // a change rule's named form (frozen, order, transitions, kept); a draw's (one, notAmong, many, pick, shuffle)
  draw?: { site: string; type?: string; values?: string; bits?: number }; // a draw (v69): its place in its unit, what it draws from
  covers?: string[]; // an access rule (v70): the endpoints and events it covers
  access?: string[]; // an endpoint's or event's access rules (file:line); a handler's: the provider's rules per endpoint it calls
}

/**
 * Where everything in the app comes from: element names (the DOM's data-el), handlers, state and
 * derived values → spec file and line. The basis for "point at the app, change the spec". With
 * several screens an element's key starts with its screen (`about/title`), because two screens may
 * reuse a name: the address says the screen (`screen about` → its path), the data-el the element.
 */
export function sourceMap(app: App): Record<string, SourceEntry> {
  const map: Record<string, SourceEntry> = {};
  const instances = new Map<string, { component: string; bundle?: string }>();
  for (const s of app.screens ?? []) map[`screen ${s.name}`] = { kind: "screen", path: s.path, ...where(app, s.line) };
  const walk = (els: App["screen"], list?: string, screen?: string) => {
    for (const el of els) {
      if (el.kind === "heading") continue;
      const on = el.screen ?? screen;
      const comp = el.as && app.components.find((c) => c.name === el.as && c.body);
      if (comp) instances.set(el.name, { component: comp.name, bundle: comp.from });
      const key = `${on ? `${on}/` : ""}${list ? `${list}[].${el.name}` : el.name}`;
      map[key] = { kind: el.kind, ...where(app, el.line) };
      // A list inside a row: its elements' keys carry both lists (`tasks[].items[].removeItem`).
      walk(el.children, el.kind === "list" ? (list ? `${list}[].${el.name}` : el.name) : list, on);
    }
  };
  walk(app.screen);
  for (const f of app.state) map[`state ${f.name}`] = { kind: "state", ...where(app, f.line) };
  for (const d of app.derive) map[`derive ${d.name}`] = { kind: "derive", ...where(app, d.line) };
  for (const h of app.handlers) {
    const key = `on ${h.verb}${h.target ? " " + h.target : ""}`;
    // The effects a handler can cause, inferred from the endpoints it calls (nobody writes them).
    const effects = h.steps.flatMap((st) => [...st.matchAll(/\bcall\s+@?([a-z]\w*)\.([a-z]\w*)/gi)]).flatMap((m) => {
      const ep = app.clients?.find((c) => c.alias === m[1])?.contract.endpoints?.find((e) => e.name === m[2]);
      return ep?.effect ? [`${m[1]}.${m[2]}: external${ep.undoneBy ? `, undone by ${m[1]}.${ep.undoneBy.endpoint}` : ", cannot be undone"}`] : [];
    });
    // The provider's access rules for each endpoint the handler calls (from the provider its \`wire\` names).
    const access = [...new Set(h.steps.flatMap((st) => [...st.matchAll(/\b(?:call|undo)\s+@?([a-z]\w*)\.([a-z]\w*)/gi)]).map((m) => `${m[1]}.${m[2]}`))].flatMap((n) => {
      const rules = app.clients?.find((c) => c.alias === n.split(".")[0])?.providerAccess?.[`endpoint ${n.split(".")[1]}`];
      return rules?.length ? [`${n}: ${rules.join(", ")}`] : [];
    });
    map[key] = { kind: "handler", ...where(app, h.line), ...(effects.length ? { effects } : {}), ...(access.length ? { access } : {}) };
    h.stepLines?.forEach((l, i) => (map[`${key} step ${i + 1}`] = { kind: "step", ...where(app, l) }));
  }
  // Services: every endpoint and its steps, the events, and the layers it runs behind.
  for (const ep of app.endpoints ?? []) {
    map[`endpoint ${ep.name}`] = { kind: "endpoint", ...where(app, ep.line), ...(ep.effect ? { effects: [`external${ep.undoneBy ? `, undone by ${ep.undoneBy.endpoint}` : ", cannot be undone"}`] } : {}) };
    ep.stepLines?.forEach((l, i) => (map[`endpoint ${ep.name} step ${i + 1}`] = { kind: "step", ...where(app, l) }));
  }
  for (const e of app.events ?? []) map[`event ${e.name}`] = { kind: "event", ...where(app, e.line) };
  // Access (v70): each rule, what it covers, and per endpoint and event the rules that govern it.
  if (app.access) {
    map["access"] = { kind: "access", ...where(app, app.access.line) };
    for (const r of accessSources(app)) map[r.key] = { kind: "access", ...where(app, r.line), covers: r.covers, form: r.effect };
    for (const [key, rules] of Object.entries(rulesByTarget(app))) if (map[key]) map[key].access = rules;
  }
  for (const j of app.jobs ?? []) {
    map[`every ${j.name.slice(5)}`] = { kind: "job", ...where(app, j.line) };
    j.stepLines?.forEach((l, i) => (map[`every ${j.name.slice(5)} step ${i + 1}`] = { kind: "step", ...where(app, l) }));
  }
  for (const l of app.layers ?? []) map[`layer ${l.alias}`] = { kind: "layer", ...where(app, l.line) };
  for (const c of app.clients ?? []) if (c.through) map[`through ${c.alias}`] = { kind: "layer", ...where(app, c.through.line) };
  app.rules.forEach((_, i) => app.ruleLines?.[i] && (map[`rule ${i + 1}`] = { kind: "rule", ...where(app, app.ruleLines[i]), ...(app.ruleBy?.[i] === "ai" ? { origin: "ai" } : {}) }));
  for (const ex of app.examples) map[`example ${ex.name}`] = { kind: "example", ...where(app, ex.line) };
  // The sentences in `always`: a broken one (a one-moment rule, or a change rule about before and
  // after a step) is reported with its line, and leads back here.
  for (const inv of app.invariants ?? []) {
    const w = where(app, inv.line);
    const c = parseChange(inv.text);
    map[`always ${w.file}:${w.line}`] = { kind: c ? "change" : "always", ...w, ...(c && "named" in c && c.named ? { form: c.named.form } : {}) };
  }
  // Every draw (\`draw roll1\`: the function the build calls): where it is, and what it draws from.
  for (const [id, d] of Object.entries(drawMap(app))) map[`draw ${id}`] = { kind: "draw", ...where(app, d.line), form: d.form, draw: { site: d.unit, ...(d.type ? { type: d.type } : {}), ...(d.values ? { values: d.values, bits: d.bits } : {}) } };
  // The references each sentence reads through: a wrong value on screen leads to the relation it read.
  const follows = (line: number) => [...new Set((app.facts?.navigations ?? []).filter((n) => n.line === line).flatMap((n) => n.follows))];
  const lineOf = new Map<string, number>();
  const walkLines = (els: App["screen"], list?: string, screen?: string) => {
    for (const el of els) {
      if (el.kind === "heading") continue;
      const on = el.screen ?? screen;
      lineOf.set(`${on ? `${on}/` : ""}${list ? `${list}[].${el.name}` : el.name}`, el.line);
      walkLines(el.children, el.kind === "list" ? (list ? `${list}[].${el.name}` : el.name) : list, on);
    }
  };
  walkLines(app.screen);
  for (const d of app.derive) lineOf.set(`derive ${d.name}`, d.line);
  for (const h of app.handlers) h.stepLines?.forEach((l, i) => lineOf.set(`on ${h.verb}${h.target ? " " + h.target : ""} step ${i + 1}`, l));
  for (const ep of app.endpoints ?? []) ep.stepLines?.forEach((l, i) => lineOf.set(`endpoint ${ep.name} step ${i + 1}`, l));
  for (const [key, line] of lineOf) {
    const f = map[key] && follows(line);
    if (f?.length) map[key].follows = f;
  }
  // Tag everything that belongs to a component instance.
  for (const [key, entry] of Object.entries(map)) {
    const name = key.replace(/^(state|derive|on \w+) /, "").replace(/^\w+\//, "");
    const inst = [...instances.keys()].filter((i) => name.startsWith(i + ".")).sort((a, b) => b.length - a.length)[0];
    if (inst) Object.assign(entry, { instance: inst, component: instances.get(inst)!.component, bundle: instances.get(inst)!.bundle });
  }
  return map;
}
