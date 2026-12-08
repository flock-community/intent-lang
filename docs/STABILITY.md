# Intent: the stability promise

Status: in force for language 3 (`language(3)`), the language a spec is written in. How the language
got here is the development history in CHANGELOG.md. Section 10 records the decisions this promise
rests on.

Language 3 replaced language 2. It did not extend it: every module is now known by its contract, and
that changed what a checked spec means. Language 2 specs are not read, and nothing converts them: the
checker shows the new form for each old one. This is the one break. It was made before anyone outside
this repository depended on the promise.

## 1. The promise in one paragraph

A spec that checks and passes its examples under `language(3)` keeps checking, keeps passing, and
keeps meaning the same thing under every later compiler. Change arrives as additions. When a change
would break specs, it goes into a new edition that a spec opts into with its `language(…)` line. The
spec is what is promised. Generated code is not: it can be thrown away and rebuilt at any time.

## 2. Who relies on what

| You | You rely on | Promised in |
|---|---|---|
| write specs | syntax, meaning, §9 defaults, compiler diagnostics | §3, §4 |
| use a module (a component, a layer, a service, a platform) | its contract: ports with their sentences, listed elements, `always` rules, examples | §3, §6 |
| build on bundles | computed versions, contracts, examples and `always` rules as conformance tests | §6 |
| host generated apps | `data-el`, `sourcemap.json`, `manifest.json`, `job.mjs`, `screen.mjs`, `job-host.mjs`, the transport, the wire, the audit, stored data | §5 |

## 3. The language

**The version line.** A spec says the language it is written in, right after its purpose:

```
app(Board) {
    purpose("A tiny kanban board.")
    language(3)
    …
}
```

- There is one version today, `language(3)`. A spec without the line is an error (`SYNTAX`): a spec
  never means "the newest language", so it does not change meaning because the compiler moved on.
- A spec with another number is not read. It gets one error on that line (`LANGUAGE`), and no other.
  For `language(2)` the error names the forms such a spec most likely still has, each with its new
  form.
- A release only adds things: a new keyword or form, a new element kind, a lifted `NOT_YET`, a new
  optional param. An addition does not break a language 3 spec.
- No rule depends on the line beyond that. An edition will be the first to key a rule to it, on
  purpose and on a schedule (§4).

**A module is known by its contract.** A component with behaviour, a layer with ports, a service and
a platform each say what they are to their user in a contract: a `contract { … }` block, a contract
in a file of its own, or, for a platform, its whole block.

- What is promised to the user of a module is its contract: its ports (`param`, `provides`,
  `operation`, `event`, and for a service `endpoint`), each with its sentence, the elements and slots
  it lists, its `always` rules and its examples.
- Everything behind the contract is private: state, derived values, handlers, elements the contract
  does not list, the steps of an operation. Nothing outside can name it (`SEALED`), so it may change
  without breaking a user.
- A screen app or a job that nothing calls writes no contract. What its examples see is what its
  domain shows: a screen's elements, a job's state.

**What counts as breaking.** Following Rust RFC 1122, a change is breaking when a spec that
checked and passed its examples then:

1. gets a compiler error it did not have (a new error, a changed type rule, a new reserved name),
2. means something else: a §9 default, a phrase's reading, a keyword's scope, or an example step's
   semantics changes, or
3. makes the harness write something else to the wire, the DOM or the stored data (§5).

A new compiler *warning* is not breaking. Neither is a new quality hint, or an error where the
spec was already `NOT_YET` or ambiguous (a twin disagreement).

**§9 defaults are frozen.** "Silence has a default" only works if the default holds still. Within
language 3 a default is only ever added, for a case that was an error or `NOT_YET` before. Changing one (for
example the Decimal display in §9.2) needs an edition.

**Diagnostics.**

- *Stable:* the compiler's codes and their levels (`SYNTAX`, `UNKNOWN_NAME`, `TYPE`, `NOTHING`,
  `NOT_YET`, `ACCESS`, `NO_ACCESS`, `CONTRACT`, `NO_CONTRACT`, `SEALED`, `LANGUAGE`, … the error rows
  of the code table in TOOLS.md §6, plus the compiler's own warnings `LOCK`, `BASE_CHANGED`). A
  code is never renamed and never reused for another meaning. An error never becomes a warning
  silently, and a warning never becomes an error outside an edition. The message text is not
  stable.
- *Not frozen:* the quality rule sets, `std.quality` included (`compiler/quality/std.ts`: `SPELLING`,
  `UNPROVEN`, `UNCHECKED`, `CONTRACT_UNPROVEN`, …). A new hint may appear in any release. Rules are
  about completeness and style, not meaning, and a quality error fails `intent check`, never the
  build. A new std.quality rule ships at `warning` or `off`, never at `error` (every rule of
  std.quality is one of the two today). It is promoted to an error only in an edition, or by a
  project's own levels in `intent.project`.
- `NOT_YET` is the only way the checker says "the language cannot say this yet". It is always an
  error, and lifting it is an addition. The candidates live in CHANGELOG.md, "Next candidates".

## 4. How change arrives

1. **Deprecation first.** An old spelling keeps working and becomes a `SPELLING` warning whose
   message names the spelling to write. The warning lasts at least two releases or six months,
   whichever is longer, and it becomes an error only in the next edition. That is Kotlin's warning,
   then error, cycle, stretched across an edition. Editions come at most once a year, and only when
   there is something to remove; none is scheduled for its own sake.
2. **A breaking change is an edition.** A spec opts into it by changing its `language(…)` line, and
   until then it means what it meant. An edition says, for everything it removes, what to write
   instead.
3. **A compatibility suite gates every release.** Before a release, every spec in the suite checks
   clean (`intent check`: no error, and no `SPELLING` or `LOCK` warning); `npm test` passes, which
   checks the checker, harness and ambiguity fixtures, the harness snapshot (every generated file
   and prompt, `tests/harness/snapshot.ts`) and that every spec of the repository, printed again,
   means the same (`tests/dsl.test.ts`); and the release's converge round builds the measured apps
   and runs their examples (`runs/history.jsonl`). The suite is `apps/` (all levels), `lib/` (all
   levels), the test fixtures, and the registry's published versions in language 3. Registry
   consumers may opt their specs in, as Swift's suite takes outside projects; none has yet. The
   result is recorded with each release in CHANGELOG.md. This is Rust's crater and Swift's source
   compatibility suite at Intent's scale. A release that breaks one of them is itself a bug.

   Outside the suite, and why: the versions published in language 2. A published version is
   immutable and stays in the registry, and the compiler does not read it (§6).
4. **Editions compose.** From language 3 on, an app of one edition can import a bundle of another.
   Each file is checked under its own `language(…)` line, as Rust crates of different editions link
   together. The rule RFC 2052 sets for Rust holds here too: a spec with no deprecation warnings
   under one edition checks under the next and behaves the same. Language 2 is not an edition in this
   sense: it is not read at all.
5. **Security and soundness are the exception.** A fix for a security hole in the harness or the
   access checks, or for a checker that accepted a spec with two meanings, may break specs in a
   release without a deprecation period. Go and Rust make the same exception. As RFC 1122
   asks, the suite measures the impact first, and a warning goes out a release ahead whenever the
   hole allows the wait. Each one is listed in CHANGELOG.md under a **Breaking (security)**
   heading, with the codes it adds and what to write instead. The `LOCK`
   check makes every project see it: the reference's hash changes, and `intent check` warns until
   someone runs `intent lock` again. The model: an access permit that held only because a row was
   missing is closed.

## 5. Behaviour: "same spec in, same app out"

An LLM writes part of every build, so the promise is about behaviour we can observe, not about
the code. Every accepted build of a spec:

- passes every example, `always` rule, change rule and access rule of the spec and of every
  bundle it uses. A build that fails one is never accepted (LANGUAGE.md §8).
- applies the §9 defaults wherever the spec is silent.
- agrees with an independent twin build on random sessions (`twin auto`: twin unless a verified
  build is already cached, `compiler/config.ts`). A disagreement stops the build and names the
  spec line to sharpen.
- is pinned by `intent.lock`: `@language 3 sha256:…` (the reference's version and hash) and
  `@model`. The build cache is keyed on the canonical spec, that pin, a digest of the harness and
  how deep the build is verified. An unchanged spec on an unchanged pin is a cache hit, so it is
  the same app byte for byte. A changed pin never goes unnoticed: a changed reference or model is a
  `LOCK` warning for `intent check`, and a changed model stops `intent build` and `intent converge`
  until `intent lock` pins it (`compiler/load.ts`, `modelPinProblem`).

Not promised: that two builds have the same code, or that behaviour the spec, its examples and §9
leave open stays the same across builds. Twin builds and `intent converge` measure that gap. They
do not close it. The fix is always a spec change. **Generated code is never hand-patched**: a patch
is lost on the next build and breaks the trace back to the spec.

**Harness contracts.** The harness writes these, not the LLM, and they are stable within language 3:

| Contract | What is fixed |
|---|---|
| `data-el` | every element carries its spec name, qualified in a component instance (`pager.next`), in plain and styled builds alike. Each row of a list is one element with `data-row="<the row's key>"`, the key its events carry (an element belongs to its nearest `data-row`); a select's options carry `data-option="<value>"`. The compiler asks for a record's key as the key of a row that shows that record; a styled build is refused when a row's `data-row` is not its key. The screen tree, and the plain renderers as `data-as`, `data-tone`, `data-component`, `data-part`, also carry what a host draws an element by: its presentation, its tone, the component an instance is and an element's part in it (docs/design/look.md) |
| `sourcemap.json` | per build: element, handler, step, endpoint, event, layer, rule, example → file:line |
| `manifest.json` | per api the app uses: its contract, endpoints and events (the `only =` list of its `uses`) |
| `job.mjs` | ES module, default export `{ run }`; `run({ event: { event, body } })` or `run()`, resolving with the job's data |
| `screen.mjs` | a screen build: ES module, no platform, default export `{ meta, start }`; `start({ clock?, size?, saved?, seed? })` (awaited) returns `observe`, `send` (awaited), `calls`, `stored`, `nav`, `through`; it touches no platform global (docs/design/screen-host.md, contract `intent.screen/1`) |
| `job-host.mjs` | a job build: ES module, no platform, default export `{ meta, start }`; `start({ transport, clock?, saved?, seed? })` returns `run({ event?, tick?, clock? })`, resolving with the job's data once every call is answered, and `stored()`; `transport` has the shape of `__intentTransport` (`send` is used); calls go out once each, without a key (the host owns keys, retries, the outbox and approval); it touches no platform global and no `__intentTransport` or `localStorage` (docs/design/screen-host.md "Jobs", contract `intent.job/1`). `job.mjs` stays as it is |
| `globalThis.__intentTransport` | the host transport a job or screen uses when calls do not go over HTTP |
| `<meta name="intent-api" content="alias=url">` | where a browser build sends calls, else the page's origin |
| the wire | JSON; nothing is `null`; a choice value is its wire name, or else its spec name; fixed answers `400/404/405/413 {"error": …}`, `401`/`403 {"error": …}` from access; `idempotency-key` kept 24 h; retries of lost/5xx/429 answers, three attempts; a `Json` value is written canonically: objects with their keys in code-point order at every depth, `null` kept, nothing else changed; the same in stored data and in `calls()` and `stored()` of the host entries |
| `x-intent-source` | with `INTENT_TRACE=1` only: the spec line that gave the answer, as `file:line`. A debug contract: the header's name and form are stable, it is off by default, and nothing in production may rely on it (it names files) |
| the audit | JSON lines in `INTENT_AUDIT` (default `audit.jsonl`): `at`, `caller`, `endpoint`, `decision` (`allowed`/`refused`), `rules` (`file:line`), `status`, `key?`; never a secret (`runtime/ts/access.ts`, `AuditEntry`) |
| stored data | `INTENT_DATA` (default `data.json`) on a server, local storage in a browser; migrated, not reset, when records change (LANGUAGE.md §3) |
| server | `node server.mjs`, `PORT`, `INTENT_MAX_BODY` |
| `--json` | `intent check --json` and `intent build --json`: one JSON report on stdout, fields as in TOOLS.md §1 (`level`, `code`, `line`, `col`, `message`, `file` per diagnostic; `ok`, `targets`, `verified`, `examples`, `attempts[].stage`, `compiler` per build). The message text stays outside the promise |
| exit codes | every command: `0` done, `1` failed, `2` a usage error |

A field may be added to any of these files. Removing or renaming one needs an edition.

## 6. Bundles

**A bundle's version is computed from its contract.** `intent publish` computes it, nobody chooses
it (`compiler/registry.ts`, `nextVersion`, `apiOf`; `tests/registry.test.ts`). It compares what the
bundle promises with the last release:

- **major:** a promise is removed or changed: a name, a record field or its type, a choice value or
  its wire name; a port of a component's contract (a param or its type, a provided value, an
  operation and its params, an event) or an element or slot it lists; an `always` or change rule
  (the bundle's, or a contract's: its conformance tests); a param becomes required; an example of the
  contract or of the demo app changed or disappeared. For a service's contract, the endpoint
  signatures, the param and answer types and its events (with their payload types) count as well.
  And **another language** than the last release was written in is a major version, whatever else
  changed.
- **minor:** something is added (an entry, or a new example).
- **patch:** neither. Everything behind a contract is private, so it changes in a patch: a
  component's state, its derived values, the elements its contract does not list, the steps of its
  operations. So does a port's sentence: it is what the reader is told, not what is compared.

This is Elm's enforced semver (`elm diff`/`elm bump`) with one step further: Elm compares types
only, Intent compares behaviour too, through the examples. Resolution is minimal version selection
within one major. Versions are pinned with their hash in `intent.lock`. The registry is static
files, so a published version stays immutable. A bundle's examples and `always` rules are its
conformance tests, and every app that uses it must pass them.

**Every version says its language.** The registry records, for each version, the language its text
is written in. A range (`support.helpdesk 1.0`) never picks a version of another language than the
compiler reads. Installing or naming such a version is one error, and it names the newest version
of that bundle in the language the compiler reads.

**A contract can stand in a file of its own** (`contract(std.pager)`), published as a bundle of its
own. Several libraries can implement it (`implements(std.pager)`), and each requires it at the
version it is published at. The contract's `always` rules and examples are the tests of every
implementation: each library's build runs them in a host app the compiler writes
(`intent build lib/x/y.intent.dsl`), and a body that does not keep the contract does not check.

## 7. Targets and providers

TypeScript (screens, apis, jobs) is the one target. The Elm target is gone: it went with language 2.
Kotlin, for apis, is planned. A new target or a
new model or provider is a module (`compiler/targets/`, `compiler/providers/`) plus a line in a
registry. It must pass the same examples, `always` rules and twin builds, with a converge run
recorded in `runs/history.jsonl`. A target changes how an app is made, never what counts as
correct (`compiler/targets/target.ts`). Dropping a target is announced one release ahead.

## 8. Outside the promise

- Generated code: its layout, its names and the generated interface (`Screen`, `Msg`, `Fmt`).
- What stands behind a module's contract (§3): it is the module's own.
- Prompt text, including the wording of LANGUAGE.md as a prompt. The *meaning* it states is
  promised; the words may be sharpened.
- The model's choices where the spec is silent and §9 has no default, and cost, speed and the
  number of repairs.
- Tool output formats: `check`, `converge`, `review`, `expand`, `show` (but not `--json`, §5), diagnostic message text,
  `units.json` and the `// @spec` region marks.
- The quality rule sets and their hints (§3).
- Tuning variables: `INTENT_BUDGET`, `INTENT_SESSIONS`, `INTENT_LENGTH`, `INTENT_REPAIRS`,
  `INTENT_INCREMENTAL`, `INTENT_CLEAN_CHECK`. Incremental builds (off by default) are
  experimental: which regions they keep may change, but what they accept may not.
- Anything the checker reports as `NOT_YET`, and everything under "Next candidates".

## 9. How Intent compares

| Language | What it promises | Intent |
|---|---|---|
| **Go 1** [1][2] | "Programs written to the Go 1 specification will continue to compile and run correctly, unchanged". The exceptions are security, specification errors, bugs, unspecified behaviour, unkeyed struct literals, dot imports and `unsafe`. The toolchain itself is not covered. Since 1.21 the `go` line in `go.mod` is a minimum: behaviour changes are keyed to it through GODEBUG, kept "for a minimum of two years", and a newer toolchain is fetched when a module needs one. "There will not be a Go 2 that breaks Go 1 programs." | **Follows:** the promise, its exceptions (security, spec errors), tools left out, and a `language` line that keeps a spec's meaning when the compiler moves on. **Departs:** Intent has editions, and it broke once: language 3 replaced language 2 before the promise had outside users. Its wording is younger than Go's, and a vague default costs more when an LLM reads it. |
| **Rust** [3][4][5][6] | "If your code compiles on Rust stable 1.0, it should compile with Rust stable 1.x". RFC 1122 allows breaking changes in a minor release only for compiler bugs and soundness, after a crater run, a warning first and outreach. RFC 1105: "all major changes are breaking, but not all breaking changes are major". Editions are opt-in per crate, "must seamlessly interoperate", and "Warning-free code on edition N must compile on edition N+1 and have the same behavior". `cargo fix --edition` migrates. | **Follows most closely:** the definition of breaking, the soundness exception, editions that compose, and the rule that warning-free specs check unchanged under the next edition. The compatibility suite is Intent's crater. |
| **Kotlin** [7] | Stability levels (Experimental, Alpha, Beta, Stable). Incompatible changes are announced by a warning with automated migration aids, and then become errors (`@Deprecated` levels WARNING, ERROR, HIDDEN). They land only in language releases (2.x.0). `-language-version` and `-api-version` keep old semantics. | **Follows:** the deprecation cycle (a `SPELLING` warning that names the spelling to write, then an error in an edition), and "language releases" as editions. **Departs:** there are no feature stages. A construct that is not ready is `NOT_YET`, not an opt-in flag. |
| **Elm** [8] | `elm diff` and `elm bump` compute the version from the exposed types. The known gap is that "behavior is also part of an API" and is not checked. | **Follows** (`intent publish` computes the version, from the contract) and **closes that gap in part:** a changed or removed example of a contract or of the demo app is a major change. |
| **SemVer 2.0** [9] | MAJOR for incompatible changes, MINOR for compatible additions, PATCH for fixes. "Anything MAY change" in 0.y.z. "It is unacceptable to modify versioned releases." | **Used for bundles.** Published versions are immutable. The language uses editions. |
| **Swift** [10][11] | A source compatibility suite of 200+ real projects is built in CI against development compilers. Language modes (`-swift-version 4/5/6`, SE-0441) keep old code compiling. The Swift 6 mode is opt-in, after the same checks shipped as warnings in 5.10. ABI stability arrived in 5.0. | **Follows:** the compatibility suite, a mode per file (the `language` line), and warnings before errors. **ABI does not apply:** the stable binary surface is the harness contracts in §5. |
| **TypeScript** [12][13] | TypeScript "never claimed to follow semantic versioning" in the sense that breaking changes imply major versions. "If we followed semver rules exactly, literally every single release would be a major version bump." Users learned to pin to `~major.minor`. Since 5.0 a deprecation is an error that `ignoreDeprecations` silences, then a no-op, then an error in the next major. | **Departs:** a release does not break specs. **Learns:** pin the compiler (`intent.lock` does), make every change visible (`LOCK`), and give each deprecation a dated end. |

[1] https://go.dev/doc/go1compat · [2] https://go.dev/blog/compat, https://go.dev/doc/godebug,
https://go.dev/doc/toolchain · [3] https://blog.rust-lang.org/2014/10/30/Stability/ ·
[4] https://rust-lang.github.io/rfcs/1122-language-semver.html ·
[5] https://rust-lang.github.io/rfcs/1105-api-evolution.html ·
[6] https://rust-lang.github.io/rfcs/2052-epochs.html, https://doc.rust-lang.org/edition-guide/editions/index.html,
https://github.com/rust-lang/crater · [7] https://kotlinlang.org/docs/kotlin-evolution-principles.html,
https://kotlinlang.org/docs/components-stability.html · [8] https://elm-lang.org/,
https://github.com/elm/elm-lang.org/issues/868 · [9] https://semver.org/spec/v2.0.0.html ·
[10] https://www.swift.org/documentation/source-compatibility/ ·
[11] https://github.com/swiftlang/swift-evolution/blob/main/proposals/0441-formalize-language-mode-terminology.md,
https://www.swift.org/blog/announcing-swift-6/, https://www.swift.org/blog/abi-stability-and-more/ ·
[12] https://github.com/microsoft/TypeScript/issues/14116 (maintainers' comments) ·
[13] https://github.com/microsoft/TypeScript/issues/51000,
https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html

## 10. Decided

The decisions this promise rests on:

1. **The version line** is `language(3)`: one whole number, the edition, right after the purpose
   (§3).
2. **No `language` line** is an error: a spec always says its language (§3).
3. **Deprecations** last at least two releases or six months, whichever is longer; errors
   come only with an edition (§4).
4. **Editions** come at most once a year, and only when there is something to remove (§4).
5. **The bundle version** is computed from the contract: its ports, listed elements, `always` and
   change rules and examples, a contract's events, choice wire names, and record field types in
   every bundle (§6).
6. **The model pin** is a warning for `intent check`, and `intent build` and `intent converge`
   refuse a changed one until `intent lock` (§5).
7. **`x-intent-source`** is a debug contract: its name and `file:line` form are stable, it is off
   by default, and production never relies on it (§5).
8. **New std.quality rules** never start at `error` (§3).
9. **The compatibility suite** takes the specs of registry consumers who opt in, and its result is
   published with each release (§4).
10. **A pinned older compiler** may be run: `intent.lock` names `@language`, and a project may
    stay on the compiler it pinned until it chooses to move. That is how a language 2 spec is still
    built. Installing `intent` versions side by side (Go's toolchain line) is not built yet.

Decided with language 3:

11. **Language 3 replaces language 2.** There is no backwards compatibility and no converter. A
    spec of another language is one `LANGUAGE` error on its `language` line (§3).
12. **A module is known by its contract.** What is promised to its user is the contract; what is
    behind it is private and may change in a patch (§3, §6).
13. **Every port has a sentence.** The contract is all a user reads, so each param, provided value,
    operation, event and endpoint says what it means. A changed sentence alone is a patch (§6).
14. **A contract may stand in a file of its own,** with several libraries that implement it. Its
    examples and `always` rules are the tests of each (§6).
15. **A module's examples run with a real provider.** `examplesWith { wire(alias, "file") }` names
    the module that answers a `uses`; it is never a mock. `testedWith` is gone.
16. **A platform is a contract.** Its operations say that they are done at once (`returns`); the
    installation implements them in reviewed code.
17. **A change of language is a major version of a bundle,** and the registry records the language
    of every version. A version of another language is never picked and never read (§6).
18. **TypeScript is the one target.** The Elm target is removed; Kotlin for apis comes next (§7).
19. **There is no command that converts or seals a spec.** The checker shows the form to write, and
    `intent show` prints what a module is to its user.
20. **The repository's model pin is `claude-sonnet-5-5`** from language 3 on (`intent.lock`, and the
    default in `compiler/config.ts`). The rounds recorded before were measured on
    `claude-opus-5-5` and stay as they were recorded (§5).
