#!/usr/bin/env node
// intent CLI: check | build | converge
import { DSL_EXT, specFile } from "./dsl/files.ts";
import { isDsl } from "./dsl/lower.ts";
import { schemaJson } from "./dsl/schema.ts";
import { upgradeText } from "./dsl/upgrade.ts";
import { specName } from "./dsl/files.ts";
import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { formatDiagnostics, parseSyntax } from "./parse.ts";
import { compilerPins, load as loadSpec, modelPinProblem, readCompilerLock, sha, writeLock } from "./load.ts";
import { install, publish, readProject } from "./registry.ts";
import { stepText } from "./print.ts";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { componentHosts } from "./hosts.ts";
import { applySkins, buildTheme, parseTheme } from "./theme.ts";
import { printApp } from "./print.ts";
import { toBraces } from "./braces.ts";
import { fixFile } from "./fix.ts";
import { typedCoverage } from "./fit.ts";
import { DEFAULT_QUALITY, loadRuleSets, type QualityConfig } from "./quality.ts";
import { checkProfile } from "./profile.ts";
import { compileApp } from "./twin.ts";
import type { Target } from "./gen.ts";
import { converge, reanalyse } from "./converge.ts";
import { review } from "./review.ts";
import { closeBrowser } from "./browser.ts";
import { config, configWithSources, OPTIONS, setFlags } from "./config.ts";
import { TARGETS } from "./targets/index.ts";
import { bin } from "./tools.ts";

const [cmd, ...rest] = process.argv.slice(2);
const BOOLEAN_FLAGS = new Set(["json", "typed", "styled", "kit", "check", "replace", "stdout", "write"]);
const flags: Record<string, string> = {};
const args: string[] = [];
for (let i = 0; i < rest.length; i++) {
  // Yes/no flags take no value: `check --typed apps/a.intent.dsl` checks apps/a.intent.dsl too.
  if (rest[i].startsWith("--")) flags[rest[i].slice(2)] = BOOLEAN_FLAGS.has(rest[i].slice(2)) || rest[i + 1]?.startsWith("--") || rest[i + 1] === undefined ? "true" : rest[++i];
  else args.push(rest[i]);
}
// The compiler's options: flags win over the environment, which wins over intent.project.
setFlags(flags);
try {
  configWithSources();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

// The spec files a command reads must be there and be files: a missing file or a directory is said
// plainly (on stderr), never a stack trace.
const FILE_COMMANDS = new Set(["check", "install", "lock", "publish", "client", "fmt", "fix", "expand", "review", "build", "converge", "reanalyse", "mutate"]);
if (FILE_COMMANDS.has(cmd)) {
  const bad = args.flatMap((f) => (!existsSync(resolve(f)) ? [`${f}: no such file`] : statSync(resolve(f)).isDirectory() ? [`${f}: is a directory; name the .intent.dsl files in it (${f.replace(/\/$/, "")}/*.intent.dsl)`] : []));
  if (bad.length) {
    for (const b of bad) console.error(b);
    process.exit(2);
  }
}
const readable = (f: string) => existsSync(resolve(f)) && !statSync(resolve(f)).isDirectory();

/** Load and report. `say`: where the report goes (stderr when stdout is the spec itself, `intent expand`). */
function load(file: string, say: (s: string) => void = console.log) {
  const { app, diagnostics, sources } = loadSpec(resolve(file));
  const errors = diagnostics.filter((d) => d.level === "error").length;
  if (diagnostics.length) say(formatDiagnostics(file, sources[0].text, diagnostics, sources));
  say(`${file}: ${errors ? "FAIL" : "ok"} — ${errors} error(s), ${diagnostics.length - errors} warning(s)`);
  // The compiler reads the canonical, expanded form of the spec.
  return { app, src: app ? printApp(app) : "" };
}

switch (cmd) {
  case "check": {
    // A profile spec (`profile ui { element … }`) is a checked kind of file too.
    const first = (text: string) => text.split("\n").find((l) => l.trim() && !l.trim().startsWith("//")) ?? "";
    const isProfile = (text: string) => /^profile\(/.test(first(text));
    const checkProfileFile = (f: string): number => {
      const text = readFileSync(resolve(f), "utf8");
      const diags = checkProfile(text, f);
      console.log(formatDiagnostics(f, text, diags));
      const errors = diags.filter((d) => d.level === "error").length;
      console.log(`${f}: ${errors ? "FAIL" : "ok"} — ${errors} error(s), ${diags.length - errors} warning(s)`);
      return errors;
    };
    if (flags.typed) {
      // How much of each spec the checker types whole, and the sentences left to judgement.
      let all = 0, typed = 0;
      for (const file of args) {
        const { app } = loadSpec(resolve(file));
        if (!app) {
          console.log(`${file}: does not load (run intent check ${file})`);
          continue;
        }
        const cov = typedCoverage(app);
        const n = cov.filter((c) => c.typed).length;
        all += cov.length;
        typed += n;
        console.log(`${file}: ${n}/${cov.length} sentences with references typed${cov.length ? ` (${Math.round((100 * n) / cov.length)}%)` : ""}`);
        for (const c of cov.filter((x) => !x.typed)) console.log(`  ${c.line}  ${c.where}: ${c.text.length > 110 ? c.text.slice(0, 107) + "…" : c.text}`);
      }
      if (args.length > 1) console.log(`all: ${typed}/${all} typed (${all ? Math.round((100 * typed) / all) : 100}%)`);
      // Exit once the report is written: exiting at once cuts it short when piped.
      process.stdout.write("", () => process.exit(0));
      break;
    }
    if (flags.json) {
      // Machine-readable diagnostics, for editors and CI (the project's quality rule sets included).
      const quality: QualityConfig = readProject()?.quality ?? DEFAULT_QUALITY;
      const sets = await loadRuleSets(quality.use.length ? quality : DEFAULT_QUALITY);
      const out = args.map((file) => {
        const text = readFileSync(resolve(file), "utf8");
        if (isProfile(text)) return { file, diagnostics: checkProfile(text, file) };
        return { file, diagnostics: loadSpec(resolve(file), { quality: { sets, config: quality } }).diagnostics };
      });
      console.log(JSON.stringify(out, null, 2));
      // Exit once the report is written: exiting at once cuts it short when piped.
      const code = out.some((f) => f.diagnostics.some((d) => d.level === "error")) ? 1 : 0;
      process.stdout.write("", () => process.exit(code));
      break;
    }
    // The compiler's checks, then the project's quality rule sets (std.quality unless intent.project says otherwise).
    const quality: QualityConfig = readProject()?.quality ?? DEFAULT_QUALITY;
    if (!quality.use.length) quality.use.push("std.quality");
    const sets = await loadRuleSets(quality);
    let ok = true;
    for (const f of args) {
      if (isProfile(readFileSync(resolve(f), "utf8"))) {
        if (checkProfileFile(f)) ok = false;
        continue;
      }
      if (/^theme\(/.test(first(readFileSync(resolve(f), "utf8")))) {
        const { errors } = parseTheme(resolve(f));
        for (const e of errors) console.log(`${f}: error: ${e}`);
        console.log(`${f}: ${errors.length ? "FAIL" : "ok"} — ${errors.length} error(s) (a theme)`);
        if (errors.length) ok = false;
        continue;
      }
      const { diagnostics, sources } = loadSpec(resolve(f), { quality: { sets, config: quality } });
      const errors = diagnostics.filter((d) => d.level === "error").length;
      if (diagnostics.length) console.log(formatDiagnostics(f, sources[0].text, diagnostics, sources));
      console.log(`${f}: ${errors ? "FAIL" : "ok"} — ${errors} error(s), ${diagnostics.length - errors} warning(s)`);
      if (errors) ok = false;
    }
    // Exit once everything is written: a long report piped elsewhere is otherwise cut short.
    process.stdout.write("", () => process.exit(ok ? 0 : 1));
    break;
  }
  case "install": {
    const project = readProject();
    if (!project) {
      console.log("no intent.project here: nothing to install");
      process.exit(0);
    }
    const { installed, problems } = await install(project);
    for (const d of installed) console.log(`${d.name} ${d.version}  → ${d.file}`);
    for (const p of problems) console.log(`problem: ${p}`);
    // Pin the versions first, so the specs can be loaded against them for the override fingerprints.
    writeLock([], installed);
    writeLock(args.map((f) => resolve(f)), installed);
    process.exit(problems.length ? 1 : 0);
  }
  case "publish": {
    // The version is computed from the bundle's names and its demo's examples, never chosen.
    const file = resolve(args[0]);
    // A published spec says the language it needs (checked before its demo is loaded).
    if (!parseSyntax(readFileSync(file, "utf8")).language) {
      console.log(`${args[0]} has no \`language\` line: a published spec says the language version it needs (\`intent fix\` adds \`language 1\`)`);
      process.exit(1);
    }
    // A bundle is proven by its demo app; a published app or contract is its own proof.
    const isApp = /^(app|contract)[\s(]/m.test(readFileSync(file, "utf8").split("\n").find((l) => l.trim() && !/^(#|\/\/)/.test(l.trim())) ?? "");
    const demo = isApp ? file : specFile(file.replace(/\.intent\.dsl$/, ".demo"));
    // 1.1: a bundle's components may prove themselves (their examples); then a demo app is optional.
    const own = isApp ? undefined : loadSpec(resolve(file));
    const proven = (own?.app?.components ?? []).filter((c) => c.body?.examples.length && !c.from);
    if (own && own.diagnostics.some((x) => x.level === "error")) {
      console.log(formatDiagnostics(file, own.sources[0].text, own.diagnostics, own.sources));
      console.log("the bundle (or its components' examples) does not pass the checker");
      process.exit(1);
    }
    if (!existsSync(demo) && !proven.length) {
      console.log(`publishing needs a demo app that proves the bundle (${demo.replace(process.cwd() + "/", "")}), or examples in its components`);
      process.exit(1);
    }
    const d = existsSync(demo) ? loadSpec(demo) : undefined;
    if (d && !d.app) {
      console.log(formatDiagnostics(demo, d.sources[0].text, d.diagnostics, d.sources));
      console.log("the demo app does not pass the checker");
      process.exit(1);
    }
    const fingerprints = [
      ...(d?.app?.examples ?? []).map((ex) => sha(ex.name + "\n" + ex.steps.map(stepText).join("\n"))),
      ...proven.flatMap((c) => c.body!.examples.map((ex) => sha(`${c.name}: ${ex.name}\n` + ex.steps.map(stepText).join("\n")))),
    ];
    const registry = resolve(flags.registry ?? readProject()?.registry ?? "registry");
    const r = await publish(file, registry, sha, fingerprints);
    console.log(`published ${r.name} ${r.version} to ${registry}\n  ${r.why.join("\n  ")}`);
    process.exit(0);
  }
  case "client": {
    // A typed client for a contract, for consumers (another service, a web app, a test).
    const { app } = load(args[0]);
    if (!app || app.kind !== "contract") (console.log("`intent client` takes a contract"), process.exit(1));
    const { genClient } = await import("./api.ts");
    const out = resolve(flags.out ?? `${specName(args[0])}.client.ts`);
    writeFileSync(out, genClient(app));
    console.log(`typed client for ${app.name} → ${out}`);
    process.exit(0);
  }
  case "fmt": {
    // Rewrite specs in the canonical layout: blocks with braces. `--check` only reports.
    let changed = 0;
    for (const f of args) {
      const text = readFileSync(f, "utf8");
      // A language 2 spec is dsl-lang: its braces are its syntax, there is no other layout to rewrite it from.
      if (isDsl(text)) continue;
      const out = toBraces(text).replace(/\n*$/, "\n");
      if (out === text) continue;
      changed++;
      if (flags.check) console.log(`${f}: not formatted`);
      else (writeFileSync(f, out), console.log(`formatted ${f}`));
    }
    process.exit(flags.check && changed ? 1 : 0);
  }
  case "fix": {
    // Apply the mechanical fixes the checker names: `Maybe T` → `T or nothing`, `UNMARKED`
    // (`@name`), a lookup's other spelling, a missing `import`, and the `language 1` line.
    // `--check` only reports. Nothing is refused silently: what was not fixed says why.
    let changed = 0;
    for (const f of args) {
      if (!readable(f)) continue;
      if (isDsl(readFileSync(resolve(f), "utf8"))) {
        console.log(`${f}: a language 2 spec: \`intent fix\` rewrites language 1 only (\`intent check\` names what to change)`);
        continue;
      }
      const { out, fixes, refused, judgements, bundle } = fixFile(resolve(f));
      if (!fixes.length && !refused.length && !judgements.length) {
        console.log(`${f}: nothing to fix`);
        continue;
      }
      if (fixes.length) changed++;
      for (const x of fixes) console.log(`${f}:${x.line}: ${x.what}`);
      for (const x of refused) console.log(`${f}:${x.line || 1}: not fixed — ${x.what}: it would add ${x.why.length === 1 ? "an error" : `${x.why.length} errors`} (${x.why.join("; ")})`);
      for (const x of judgements) console.log(`${f}:${x.line || 1}: needs you — ${x.what}`);
      if (flags.check) continue;
      if (fixes.length) writeFileSync(f, out);
      // What is left, as `intent check` sees the file where it is (with intent.lock): every error, each on its line.
      const now = loadSpec(resolve(f)).diagnostics.filter((d) => d.level === "error");
      if (now.length) {
        console.log(`${f}: ${now.length} error(s) left${fixes.length ? " after fixing" : ""}:`);
        for (const d of now) console.log(`  ${d.file ?? f}:${d.line}: ${d.code}: ${d.message}`);
      }
      if (bundle && fixes.length) console.log(`${f} is a bundle and it changed: run \`intent lock\` on the specs that import it`);
      else if (now.some((d) => d.code === "LOCK")) console.log(`${f}: a pinned bundle or base changed: review it, then run \`intent lock ${f}\``);
    }
    // Exit once everything is written: a long report piped elsewhere is otherwise cut short.
    process.stdout.write("", () => process.exit(flags.check && changed ? 1 : 0));
    break;
  }
  case "upgrade": {
    // Language 1 → language 2: the same spec in dsl-lang, written next to it as `<name>.intent.dsl`.
    // A spec is rewritten only when the new one reads back as the app the old one was.
    let failed = 0;
    for (const f of args) {
      if (!readable(f)) continue;
      const r = upgradeText(readFileSync(resolve(f), "utf8"));
      if ("error" in r) {
        failed++;
        console.log(`${f}${r.line ? `:${r.line}` : ""}: not upgraded — ${r.error}`);
        continue;
      }
      const to = f.replace(/\.intent$/, "") + DSL_EXT;
      if (flags.check) console.log(`${f}: would be written as ${to}`);
      else if (flags.stdout) process.stdout.write(r.out);
      else {
        writeFileSync(resolve(to), r.out);
        if (flags.replace && resolve(to) !== resolve(f)) rmSync(resolve(f));
        console.log(`${f} → ${to}${flags.replace ? "" : ` (the two are the same spec: keep one; \`--replace\` removes ${f})`}`);
      }
    }
    process.stdout.write("", () => process.exit(failed ? 1 : 0));
    break;
  }
  case "schema": {
    // The schema of language 2, as dsl-lang reads it: `.dsl/intent.json` of a project.
    if (flags.write) {
      mkdirSync(resolve(".dsl"), { recursive: true });
      writeFileSync(resolve(".dsl/intent.json"), schemaJson());
      console.log("wrote .dsl/intent.json");
    } else process.stdout.write(schemaJson());
    process.exit(0);
  }
  case "doctor": {
    // Is this machine and project ready to build? Nothing is guessed: each line says what was found.
    const ok: boolean[] = [];
    const line = (name: string, good: boolean, detail: string) => {
      ok.push(good);
      console.log(`${good ? "ok  " : "MISS"} ${name.padEnd(9)} ${detail}`);
    };
    const major = Number(process.versions.node.split(".")[0]);
    line("node", major >= 22, `v${process.versions.node}${major >= 22 ? "" : " (22+ can run the .ts sources directly)"}`);
    const project = readProject();
    const locked = existsSync(resolve("intent.lock"));
    line("project", !!project || locked, project ? "intent.project / intent.lock found" : locked ? "intent.lock found" : "none here (run `intent lock` to start one)");
    const pins = compilerPins();
    const lock = readCompilerLock();
    line("language", !lock.language || pins.language === lock.language, lock.language && pins.language !== lock.language ? `${pins.languageVersion} (intent.lock is older: run \`intent lock\`)` : `${pins.languageVersion}`);
    line("model", !lock.model || pins.model === lock.model, lock.model && pins.model !== lock.model ? `${pins.model} (intent.lock pins ${lock.model})` : pins.model);
    for (const t of ["elm", "esbuild"]) line(t, existsSync(bin(t)), existsSync(bin(t)) ? bin(t) : "not installed (npm install)");
    // Chromium runs the examples of a styled build and the browser tests (Playwright's own copy).
    const { chromium } = await import("playwright");
    const chrome = (() => {
      try {
        return chromium.executablePath();
      } catch {
        return "";
      }
    })();
    line("chromium", !!chrome && existsSync(chrome), chrome && existsSync(chrome) ? chrome : "not installed (npx playwright install chromium)");
    // Elm's packages are fetched once, on the first Elm build (it needs the network then).
    const elmHome = process.env.ELM_HOME ?? join(homedir(), ".elm");
    const elmCore = existsSync(elmHome) && readdirSync(elmHome).some((v) => existsSync(join(elmHome, v, "packages", "elm", "core")));
    console.log(`${elmCore ? "ok  " : "note"} ${"elm pkgs".padEnd(9)} ${elmCore ? elmHome : `none yet in ${elmHome}: the first Elm build fetches them (it needs the network once)`}`);
    const c = config();
    const needsKey: Record<string, string> = { anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY" };
    const found = c.llm === "claude-cli" ? spawnSync("which", ["claude"], { encoding: "utf8" }).status === 0 : needsKey[c.llm] ? !!process.env[needsKey[c.llm]] : true;
    const why = c.llm === "claude-cli" ? (found ? " (claude in PATH)" : " (claude not in PATH: run `claude login`, or set ANTHROPIC_API_KEY)") : needsKey[c.llm] ? (found ? ` (${needsKey[c.llm]} set)` : ` (set ${needsKey[c.llm]})`) : "";
    line("llm", found, `${c.llm}${why}`);
    console.log(ok.every(Boolean) ? "\nintent looks ready." : "\nsomething above needs attention.");
    process.exit(ok.every(Boolean) ? 0 : 1);
  }
  case "lock": {
    const rows = writeLock(args.map((f) => resolve(f)));
    for (const r of rows) console.log(`locked ${r.name} sha256:${r.sha}  ${r.file}`);
    process.exit(0);
  }
  case "expand": {
    // stdout is the spec (`intent expand x > y`); the check's report goes to stderr.
    if (args.length !== 1) (console.error("usage: intent expand <file.intent.dsl>"), process.exit(2));
    const { app, src } = load(args[0], console.error);
    if (!app) process.exit(1);
    // Exit once the text is written: exiting at once cuts a long spec short when piped.
    process.stdout.write(src + "\n", () => process.exit(0));
    break;
  }
  case "review": {
    for (const f of args) {
      if (!load(f).app) process.exit(1);
      const r = await review(f);
      console.log(`\n${r.text}\n\n(review cost $${r.costUsd.toFixed(2)})`);
    }
    process.exit(0);
  }
  case "build": {
    // A theme (1.1): its skin, written by the model and verified on the gallery (compiler/theme.ts).
    if (/^theme\(/.test(readFileSync(resolve(args[0]), "utf8").split("\n").find((l) => l.trim() && !l.trim().startsWith("//")) ?? "")) {
      const out = resolve(flags.out ?? `runs/themes/${specName(args[0])}`);
      const r = await buildTheme(resolve(args[0]), out, (m) => (flags.json ? console.error : console.log)(`[theme] ${m}`));
      await closeBrowser();
      if (flags.json) console.log(JSON.stringify({ file: args[0], ok: r.ok, theme: { dir: r.dir, attempts: r.attempts, costUsd: r.costUsd } }, null, 2));
      else console.log(`${args[0]}: ${r.ok ? "OK" : "FAILED"}, $${r.costUsd.toFixed(2)} → ${r.dir}/skin.css (gallery: ${r.dir}/gallery.png)${r.ok ? "" : `\n${r.attempts.at(-1)?.detail ?? ""}`}`);
      process.stdout.write("", () => process.exit(r.ok ? 0 : 1));
      break;
    }
    // --json: stdout is one JSON report (docs/STABILITY.md §5), everything else goes to stderr.
    const say = flags.json ? (m: string) => console.error(m) : (m: string) => console.log(m);
    const report = (r: object, ok: boolean) => {
      console.log(JSON.stringify({ file: args[0], ok, ...r }, null, 2));
      process.stdout.write("", () => process.exit(ok ? 0 : 1));
    };
    const fail = (problems: string[]) => {
      if (!flags.json) (console.log(problems.join("\n")), process.exit(1));
      say(problems.join("\n"));
      report({ problems, targets: [] }, false);
      return true;
    };
    // The model intent.lock pins, before anything rewrites the lock: a new model is locked on purpose.
    const pinProblem = modelPinProblem();
    if (pinProblem && fail([pinProblem])) break;
    // Dependencies first: a project's required bundles are downloaded and pinned.
    const project = readProject();
    if (project?.requires.length) {
      const { installed, problems } = await install(project);
      if (problems.length && fail(problems)) break;
      writeLock([], installed);
      writeLock([resolve(args[0])], installed);
    }
    // Twin compilation: a verified build of this exact spec is reused; anything new is compiled
    // twice, and the build stops when the two compilers disagree (the spec is ambiguous).
    const file = args[0];
    const { app, src } = load(file, say);
    if (!app) {
      if (!flags.json) process.exit(1);
      report({ diagnostics: loadSpec(resolve(file)).diagnostics, targets: [] }, false);
      break;
    }
    const c = config();
    // A service (an api, a layer) is built by the configured targets that can build services.
    const service = app.profile === "api" || app.kind === "layer";
    // A job (`profile job`) likewise, by the targets that write a job's entry (job.mjs).
    const job = app.profile === "job";
    const able = (t: Target) => (service ? !!TARGETS[t].service : !job || !!TARGETS[t].job);
    const wanted = (c.targets ?? (service || job ? ["ts"] : ["elm", "ts"])) as Target[];
    const targets = service || job ? (wanted.filter(able).length ? wanted.filter(able) : (["ts"] as Target[])) : wanted;
    const out = resolve(flags.out ?? `runs/single/${specName(file)}`);
    const opts = (t: Target, tag: string = t) => ({ styled: !!flags.styled, kit: !!flags.kit, twin: c.twin, incremental: c.incremental === "auto", cleanCheck: c.cleanCheck === "always", sessions: c.sessions, length: c.length, repairs: c.repairs, log: (m: string) => say(`[${tag}] ${m}`) });
    // A bundle (1.1): every component with examples is built in its host app, and its examples run there.
    const jobs =
      app.kind === "bundle"
        ? componentHosts(readFileSync(resolve(file), "utf8"), app).flatMap((h) => {
            mkdirSync(out, { recursive: true });
            const hf = join(out, `${h.name}.intent.dsl`);
            writeFileSync(hf, h.text);
            const hosted = loadSpec(hf, { ignoreLock: true });
            if (!hosted.app) {
              say(formatDiagnostics(hf, h.text, hosted.diagnostics, hosted.sources));
              return [];
            }
            return (["elm", "ts"] as Target[]).filter((t) => targets.includes(t)).map((t) => () => compileApp(hosted.app!, `${h.name}.intent.dsl`, printApp(hosted.app!), t, `${out}/${h.component}/${t}`, opts(t, `${h.component} ${t}`)));
          })
        : targets.map((t) => () => compileApp(app, basename(file), src, t, `${out}/${t}`, opts(t)));
    if (!jobs.length) say(`${file}: a bundle without component examples: nothing to build (its demo app proves it)`);
    const results = await Promise.all(jobs.map((j) => j()));
    await closeBrowser();
    // `--skin <skin.css>`: the build looks as that theme says (its skin instead of the default look).
    if (flags.skin) for (const r of results) if (r.ok) applySkins(r.dir, flags.skin.split(",").map((f) => resolve(f.trim())));
    if (flags.json) {
      const targets = results.map((r) => {
        const last = r.builds[r.builds.length - 1];
        return {
          target: r.target, ok: r.ok, dir: r.dir, cached: r.cached, verified: r.verified,
          ...(r.ambiguous ? { ambiguous: { sessions: r.ambiguous.sessions, of: r.ambiguous.of, report: `${out}/ambiguity-${r.target}.md` } } : {}),
          examples: last?.examples ?? null, attempts: last?.attempts ?? [], compiler: last?.compiler ?? compilerPins(), costUsd: r.costUsd,
        };
      });
      report({ targets }, results.every((r) => r.ok));
      break;
    }
    for (const r of results) {
      const how = r.cached ? "from cache" : r.verified === "twin" ? "twin-verified" : r.verified === "single" ? "single build" : "";
      if (r.ambiguous) console.log(`${r.target}: STOPPED — the two compilers built different apps (${r.ambiguous.sessions} of ${r.ambiguous.of} sessions differ). The spec is ambiguous; see ${out}/ambiguity-${r.target}.md\n\n${r.ambiguous.report.split("## What the spec leaves open")[1]?.trim() ?? ""}`);
      else console.log(`${r.target}: ${r.ok ? `OK (${how})` : "FAILED"}, $${r.costUsd.toFixed(2)} → ${app.profile === "api" ? `${r.dir}/server.mjs (run: node server.mjs)` : `${r.dir}/index.html`}`);
    }
    process.exit(results.every((r) => r.ok) ? 0 : 1);
  }
  case "converge":
  case "reanalyse": {
    for (const f of args) if (!load(f).app) process.exit(1);
    const pinProblem = cmd === "converge" ? modelPinProblem() : undefined;
    if (pinProblem) (console.log(pinProblem), process.exit(1));
    const tag = flags.tag ?? "run";
    const out = resolve(flags.out ?? `runs/${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${tag}`);
    const reports = await (cmd === "converge" ? converge : reanalyse)(args, {
      builds: Number(flags.builds ?? 3),
      targets: (flags.targets ?? "elm,ts").split(",") as Target[],
      out,
      traces: Number(flags.traces ?? 40),
      length: Number(flags.length ?? 25),
      concurrency: Number(flags.concurrency ?? 8),
      tag,
      styled: !!flags.styled,
      kit: !!flags.kit,
    });
    const report = `${out}/${cmd === "converge" ? "report" : `report-${tag}`}.md`;
    console.log(readFileSync(report, "utf8").split("\n## ")[0]);
    console.log(`full report: ${report}`);
    process.exit(reports.every((r) => r.builds.every((b) => b.ok)) ? 0 : 1);
  }
  case "mutate": {
    // Rule mutation (v70): does some example catch each access rule dropped (or its condition)? On
    // existing verified builds, no LLM calls. \`--build\` is the api's build (\`intent build\` writes it to
    // <out>/ts); \`--screen <spec>=<dir>\` (comma-separated) adds screens tested with the api.
    const file = args[0];
    const { app } = load(file);
    if (!app || !app.access || !flags.build) {
      console.log(!app ? "" : !app.access ? `${file} has no \`access\` block: there are no rules to mutate` : "usage: intent mutate <api.intent.dsl> --build <dir> [--screen <screen.intent.dsl>=<dir>[,…]]");
      process.exit(2);
    }
    const { mutateAccess } = await import("./mutate.ts");
    const screens = (flags.screen ?? "").split(",").filter(Boolean).map((pair) => {
      const [spec, dir] = pair.split("=");
      const s = loadSpec(resolve(spec)).app;
      const client = s?.clients?.find((c) => c.testedWith && resolve(c.testedWith) === resolve(file));
      if (!s || !client) throw new Error(`${spec} does not load, or is not tested with ${file}`);
      return { name: specName(spec), app: s, dir: resolve(dir), target: existsSync(join(resolve(dir), "elm.json")) ? "elm" : "ts", alias: client.alias };
    });
    const results = await mutateAccess(app, resolve(flags.build), screens, (m) => console.log(m));
    const survivors = results.filter((r) => !r.caughtBy.length);
    console.log(`${results.length} mutants, ${results.length - survivors.length} caught, ${survivors.length} surviving${survivors.length ? `:\n${survivors.map((s) => `  ${s.source}  ${s.what}`).join("\n")}\n(each is a rule no example proves: add an example that one call permits and another refuses, or that a screen hears)` : ""}`);
    process.exit(survivors.length ? 1 : 0);
  }
  case "run": {
    // `intent run --terminal <build dir>`: a screen build in this terminal (runtime/ts/terminal.ts).
    const dir = resolve(args[0] ?? ".");
    const mod = join(dir, "screen.mjs");
    if (!existsSync(mod)) (console.error(`${args[0]}: no screen.mjs here (build a screen app first)`), process.exit(2));
    if (!flags.terminal) (console.error("intent run needs a host: --terminal"), process.exit(2));
    const { runTerminal } = await import("../runtime/ts/terminal.ts");
    const { default: screen } = await import(pathToFileURL(mod).href);
    const now = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
    const keep = join(dir, ".terminal-stored.json");
    const { randomBytes } = await import("node:crypto");
    const opts = {
      ...(screen.meta.clock ? { clock: { now: `${today}T${p(now.getHours())}:${p(now.getMinutes())}`, today } } : {}),
      ...(screen.meta.draws ? { seed: randomBytes(32).toString("hex") } : {}),
      ...(screen.meta.stored.length && existsSync(keep) ? { saved: JSON.parse(readFileSync(keep, "utf8")) } : {}),
    };
    process.stdin.setRawMode?.(true);
    process.stdin.setEncoding("utf8");
    let session: { stored?: () => unknown } | undefined;
    const wrapped = { start: async (o: object) => (session = (await screen.start(o)) as { stored?: () => unknown }) };
    await runTerminal(wrapped, opts, { write: (t) => process.stdout.write(t), keys: process.stdin as AsyncIterable<string> });
    if (screen.meta.stored.length && session?.stored) writeFileSync(keep, JSON.stringify(session.stored()));
    process.stdout.write("\n", () => process.exit(0));
    break;
  }
  case "config": {
    // The compiler's options for this project, and where each came from.
    const { config: c, from } = configWithSources();
    for (const key of Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]) {
      const v = c[key];
      const shown = Array.isArray(v) ? v.join(", ") : v === undefined ? "(per spec: elm, ts for screens; ts for services)" : String(v);
      console.log(`${key.padEnd(9)} ${shown.padEnd(24)} ${from[key]}${OPTIONS[key].env ? `  (${OPTIONS[key].env})` : ""}`);
    }
    process.exit(0);
  }
  default:
    console.log(`usage:
  intent check <file.intent.dsl>... [--json] [--typed]   syntax and consistency check; --typed: how much is typed
  intent lock <file.intent.dsl>...             pin the bundles these specs import (intent.lock)
  intent install [<file.intent.dsl>...]        download intent.project's requirements (minimal version selection)
  intent publish <lib/x/y.intent.dsl> [--registry dir]   publish with a computed version (needs its demo app)
  intent client <contract.intent.dsl> [--out file.ts]    a typed client for a contract
  intent fmt <file.intent>... [--check]    language 1: rewrite a spec in its canonical layout
  intent fix <file.intent>... [--check]    language 1: apply the mechanical fixes the checker names
  intent upgrade <file.intent>... [--check] [--replace] [--stdout]
                                           write a language 1 spec as language 2 (<name>.intent.dsl, dsl-lang)
  intent schema [--write]                  the schema of language 2 (.dsl/intent.json, for the dsl-lang language server)
  intent expand <file.intent.dsl>              print the canonical, expanded spec the compiler reads
  intent review <file.intent.dsl>              list what the spec leaves to defaults (one LLM call)
  intent build <file.intent.dsl> [--target elm,ts] [--out dir] [--styled --kit] [--twin auto|always|off]
                                           auto: reuse a verified build, else compile twice and
                                           stop when the two compilers disagree
  intent converge <file.intent.dsl>... [--builds N] [--targets elm,ts] [--traces N] [--length N] [--out dir] [--tag name]
  intent reanalyse <file.intent.dsl>... --out <earlier run dir>   re-test existing builds
  intent mutate <api.intent.dsl> --build <dir> [--screen <screen.intent.dsl>=<dir>,…]   do the examples prove each access rule? (no LLM)
  intent doctor                            is this machine ready to build?
  intent run --terminal <build dir>        a screen build (screen.mjs) in this terminal
  intent config                            the compiler's options and where each comes from

Options (a flag wins over the environment, which wins over \`compiler { … }\` in intent.project):
  --llm <provider>   --model <name>   --target elm,ts   --twin auto|always|off
  --sessions <n>     --length <n>     --repairs <n> (0: fail at the first problem)   --budget <usd>
Keys stay in the environment (the provider reads them), never in a file.`);
    process.exit(2);
}
