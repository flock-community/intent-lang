# Intent — the tools

The language reference (`docs/LANGUAGE.md`) says what a spec means: it is the compiler's prompt,
and holds nothing else. This file is about the tools around it: the command line, projects and the
registry, locking, the schema, the checker's codes, and the settings of a build. Section numbers
like "§4f" point into the reference.

## 1. Commands

```
intent check <file.intent.dsl>... [--json] [--typed]   syntax and consistency check; --typed: how much is typed
intent lock <file.intent.dsl>...             pin the bundles these specs import (intent.lock)
intent install [<file.intent.dsl>...]        download intent.project's requirements (minimal version selection)
intent publish <lib/x/y.intent.dsl> [--registry dir]   publish with a computed version (needs its demo app)
intent client <contract.intent.dsl> [--out file.ts]    a typed client for a contract
intent schema [--write]                  the schema of the language (.dsl/intent.json)
intent show <bundle name or file>            what a module is to its user: its contract, never its body
intent expand <file.intent.dsl>              print the canonical, expanded spec the compiler reads
intent review <file.intent.dsl>              list what the spec leaves to defaults (one LLM call)
intent build <file.intent.dsl> [--target ts] [--out dir] [--styled --kit] [--twin auto|always|off] [--skin skin.css] [--json]
intent converge <file.intent.dsl>... [--builds N] [--targets ts] [--traces N] [--length N] [--out dir] [--tag name]
intent reanalyse <file.intent.dsl>... --out <earlier run dir>   test existing builds again
intent mutate <api.intent.dsl> --build <dir> [--screen <screen.intent.dsl>=<dir>,…]   do the examples prove each access rule? (no LLM)
intent doctor                            is this machine ready to build?
intent run --terminal <build dir>        a screen build (screen.mjs) in this terminal
intent config                            the compiler's options for this project, and where each came from
```

- Every command reads specs written in dsl-lang (`<name>.intent.dsl`). A text that is not one gets
  a single error, `LANGUAGE`.
- `intent schema` prints the schema of the language (section 4 below); `--write` puts it in `.dsl/intent.json`
  of the project.
- `intent show <bundle name or file>` prints what a module is to the one who uses it: its contract,
  never its body. A bundle's name is found as an `import` finds it (`intent show std.list`); a path
  is that file (`intent show apps/15-tickets-ui.intent.dsl`). What is said about a module stands in
  `//` lines; its contract is dsl-lang text, as a spec would hold it.
  - **A library.** A bundle: its types (records, choices, refined types) as they are, and each
    component: a look with its words, or a sealed component with its `contract { … }` block (ports,
    listed elements, `always` checks, examples). A component that names a contract of another file
    (`implements(std.pager)`) shows that contract, after a line that says which one and where it
    is. A layer: its `contract` block (its params and what it provides) and the records they name. A
    platform: its operations, with their params and what they return. A contract of its own (of a
    service or of a component): the contract, whole.
  - **An app.** What it is (a service, a screen app, a job), what it `implements`, imports and
    `uses` (with `only`, and the client's layer it calls `through`), and the layers it runs `behind`.
    Then its contract: a service's `contract` block (its own, or the one it implements) and the
    types that block names; a screen app's elements, by kind and name (no label, no sentence); a
    job's state. Then the data it starts with: every state value with its starting value or its
    rows.
  - It reads the spec as `intent check` does and calls no model; a spec that does not check is told
    so (exit 1), a name that is nothing exits 2.
- `intent expand <app>` prints the app as the compiler reads it: imports resolved, components
  expanded, and each line marked with where it came from (`// from lib/std/list.intent.dsl:5`). Its
  first line says the spec is expanded (`// expanded by intent expand: …`): only such a spec may
  declare a component's qualified names (`has(pager.page, Int, 1)`, `button(pager.next, "Next")`),
  so the expanded spec reads back as it is printed. A call of a component's operation is printed as the
  operation's steps, and a `publish` as the steps of the app's handler for that event. An author who writes one gets a `SYNTAX` error.
- A **theme** (`theme(stad) { look("…") }`, its look in words; optionally `tokens("stad.tokens.json")`,
  W3C design tokens): `intent build themes/stad.theme.dsl` has the model write its
  skin, one stylesheet for the plain renderer's DOM keyed only on the contract of
  docs/design/look.md, and verifies it on a gallery of every element kind, presentation, tone and
  state in a real browser (everything drawn, text contrast per WCAG 1.4.3, presentations and tones
  told apart, a visible focus, a dialog over the page, colours only in tokens); what fails goes back
  to the model. Out: `skin.css` and `gallery.png`. `intent build <app> --skin skin.css` gives a build
  that skin instead of the default look; `--skin a/skin.css,b/skin.css` gives it both, switched at run
  time: `?theme=b`, or the host sets `globalThis.__intentTheme` and dispatches `intenttheme`.
- `intent run --terminal <build dir>` runs a screen build (its `screen.mjs`) in
  the terminal: Tab and the arrows move, Enter and Space act, typing edits a field, ← → choose,
  Escape closes a dialog, Ctrl+C quits (stored data is kept next to the build). Calls are listed,
  not performed.
- A **bundle** whose components have examples in their contracts: `intent build lib/x/y.intent.dsl`
  builds each component's host app (its examples, its random sessions, the contract's `always`) on
  every target, in `<out>/<Component>/<target>`; the host as a spec is written to
  `<out>/<Component>Examples.intent.dsl`. For an app, the hosts of its own components are built after
  the app. Every line of a host is a line of the spec that declares the component: its
  `sourcemap.json` and every failure lead to the contract's example, never to the host.
- `intent expand <spec> --host <Component>` prints that host app (`intent expand lib/std/list.intent.dsl
  --host Pager`): the spec's declarations, and after them what the compiler wrote around one `use`
  of the component.
- `--json` (`check`, `build`): stdout is one JSON report and nothing else; a build's log goes to
  stderr. `check --json`: `[{ file, diagnostics: [{ level, code, line, col, message, file }] }]`.
  `build --json`: `{ file, ok, targets: [{ target, ok, dir, cached, verified, ambiguous?, examples,
  attempts: [{ stage, detail }], compiler, costUsd }] }`; a spec that does not load gives
  `{ file, ok: false, diagnostics, targets: [] }`, a pin or install problem `{ file, ok: false,
  problems, targets: [] }`. Each built target's folder also holds its own `build.json`.
- Exit codes: `0` done (for `check`: no errors), `1` failed (errors, a failed or ambiguous build), `2` a usage error (an unknown command, a missing file
  or a directory where a file was meant).
- `intent client lib/support/ticketsApi.intent.dsl` writes the typed client of a contract (§4h), for a
  consumer outside Intent.

## 2. Locking

`intent.lock` (one per repository, at its root) pins every bundle by content hash, plus the
language reference and the model the compiler uses. A bundle that changed since it was locked
fails the check (`LOCK`) until someone reviews it and runs `intent lock <app>`. Builds never pick
up a library change silently. A refining spec's base (§4e) is locked with a fingerprint of every
part the spec overrides: when the base changes, the check stops (`LOCK`) and marks each override
whose base part changed (`BASE_CHANGED`). A changed language reference or model is a `LOCK` warning
for `intent check`; `intent build` and `intent converge` refuse a changed model until `intent lock`
pins it. A spec says its language right after its purpose: `language(3)`, the one language the
compiler reads. A spec without the line is an error (`SYNTAX`). A spec with another number gets one
error on that line and no other (`LANGUAGE`): it says that the compiler reads language 3 and, for
`language(2)`, which forms such a spec most likely still has and what each is now. Language 2 is not
read, and nothing converts a spec.

## 3. Projects, dependencies and the registry

A project is the folder with `intent.project` or `intent.lock` nearest to where a command runs,
or that folder itself when there is none yet (`intent lock` starts its lock there). Its `lib/`,
lock and `.intent/` cache are its own. A bundle comes from the project's `lib/`, else the version
pinned in its lock, else, for `std.*`, the standard library of the Intent installation (shown
as `intent:lib/std/…`). A contract, a layer and a published app are found the same way: `support.ticketsApi`
is `lib/support/ticketsApi.intent.dsl`, and it starts with `contract(support.ticketsApi)`. Only a
file in `lib/` has a name; apps, services and their tests live anywhere else in the project, and
`wire(alias, "…")` in an app's `examplesWith` gives a service's file from the project's root. After writing or changing a file
in `lib/`, run `intent lock` on the specs that use it (`LOCK` until then).

A project lists the bundles it needs in `intent.project`, at its root:

```
project our-desk
registry https://registry.example.org       # or a folder: ./registry
requires {
  support.helpdesk 2.0
  std.list 3.0
}
```

`intent install` (and `intent build`, before compiling) picks versions with **minimal version
selection**: for every bundle, the highest of the minimum versions required anywhere, within
the same major version. It never picks a release that nobody asked for. Downloads go to
`.intent/deps/`, and `intent.lock` pins each version with its hash. A bundle in the project's
own `lib/` always wins, so bundles can be developed in place. `intent install <app>` also locks
that app's overrides of its base (§2). An install that cannot meet a requirement says why, pins
nothing and leaves `intent.lock` as it was.

**Every version says its language.** The registry's index records, for each published version, the
language its text is written in. Published versions never change and stay where they are, also the
ones in a language the compiler no longer reads. Picking a version never crosses languages: a
requirement is met only by versions in the language the compiler reads (language 3). When the only
versions that meet a requirement are in another language, the install stops with one problem that
names them and the way on:

```
problem: support.helpdesk 1.0: the versions that satisfy it (1.0.0, 1.1.0) are written in language 2, and this compiler reads language 3: language 2 is no longer read; the newest version of support.helpdesk in language 3 is 2.0.0: require `support.helpdesk 2.0` in intent.project, then run `intent install`
```

A spec that still names a downloaded version of another language (a lock from before) gets the
same message as a `LANGUAGE` error on the line that names it, and no other error.

The project `examples/consumer` shows the whole round: its `intent.project` requires
`support.helpdesk 2.0` from the sample registry in `registry/`, and in that folder
`intent install desk.intent.dsl` downloads the six bundles and writes `intent.lock`, and
`intent check desk.intent.dsl` checks the app against them.

`intent publish lib/x/y.intent.dsl` publishes a bundle with a **computed** version:

- **major:** the language changed (the last release is written in another language than this one:
  a spec in the new language cannot be read as the old one, whatever its names); or a name, field
  or choice value is removed or changed: a record field's type, a choice
  value's wire name, a bundle's `always` or change rule, a contract's endpoint signature, param
  and answer types, and its events; of a component, what its `contract` block says: a param (its
  type; one that becomes required), a provided value, an operation and its params, an event, a
  listed element or slot; or an example of the bundle's demo app changed or disappeared (its
  behaviour changed);
- **minor:** something is added;
- **patch:** anything else. What is inside a component (its state, derived values, elements the
  contract does not list, the steps of its operations) is not part of the version.

A published spec says its language (`intent publish` refuses one that does not, or that says
another than the compiler reads), and the index records it. It requires the versions its imports
are pinned to in `intent.lock`; an import that is not pinned (the publisher's own `lib/`) requires
the registry's latest version of it in the same language, so publish what a bundle imports first.

A component's contract in a file of its own (`contract(std.pager)`) is published as itself: its
surface is its ports, its listed elements and slots, its type parameters and its `always` checks, and
its examples are its proof (a changed example is a major version). A bundle whose component
`implements` it requires it, at the version it is published at, and has the surface a `contract`
block would give it, plus one line that says which contract the component implements. So moving a
block into a contract of its own, without changing a port, adds one line: a minor version, not a
breaking one. Publish the contract before the bundles that implement it.

A bundle is published together with its demo app (`lib/x/y.demo.intent.dsl`), which must pass the
checker. A published app is its own demo. The registry is static files (`index.json` plus one
file per version), so any file server can host it.

## 4. The schema and the editor

The language is one dsl-lang schema: which keyword may stand where, with which values. `intent
schema` prints it, and `intent schema --write` puts it in `.dsl/intent.json` of the project, where
the dsl-lang language server finds it for every `*.intent.dsl` (dsl-lang 0.0.10 or later): an editor
completes and checks a spec as it is typed. The compiler checks a spec against the same schema
before it reads one word; a statement the schema does not allow is a `SYNTAX` error that names the
keyword and what may stand there (the reference's §10 lists every keyword).

A profile (`lib/profile/ui.profile.dsl`: `profile(ui) { element(…) { … } }`) and a theme
(`theme(name) { look("…") tokens("f.json") }`) are dsl-lang too, with schemas of their own:
`.dsl/profile.json` and `.dsl/theme.json`.

## 5. Settings

The build's options come from `intent.project` (a `build` block), else the environment, else the
defaults; `intent config` shows each and where it came from.

| Option | Environment | Takes |
|---|---|---|
| `llm` | `INTENT_LLM` | a provider name |
| `model` | `INTENT_MODEL` | a model name (pinned in `intent.lock`) |
| `probeLlm` | `INTENT_PROBE_LLM` | the twin's probe provider (empty: the same as `llm`) |
| `probeModel` | `INTENT_PROBE_MODEL` | the twin's probe model (empty: the same as `model`) |
| `targets` | `INTENT_TARGETS` | targets separated by commas (`ts`) |
| `twin` | `INTENT_TWIN` | `auto`, `always` or `off` |
| `incremental` | `INTENT_INCREMENTAL` | `auto` (reuse the clean regions of the previous verified build of the same spec file, never of another spec with the same app name; the build log says why when it reuses nothing) or `off` |
| `cleanCheck` | `INTENT_CLEAN_CHECK` | `always` (after an incremental build, also build from scratch and compare) or `off` |
| `sessions` | `INTENT_SESSIONS` | random sessions per build, at least 1 |
| `length` | `INTENT_LENGTH` | steps per random session, at least 1 |
| `repairs` | `INTENT_REPAIRS` | repair rounds, 0 or more |
| `budget` | `INTENT_BUDGET` | US dollars, 0 for no limit (a run stops calling the LLM after this) |

Providers (`llm`): `claude-cli` (the default), `anthropic` (`ANTHROPIC_API_KEY`), `openai` (any
OpenAI-compatible API: `OPENAI_BASE_URL`, `OPENAI_API_KEY`) and `replay`. With
`INTENT_RECORD=<folder>`, every answered call is kept there by its prompt (`<hash>.prompt.md`,
`<hash>.response.md`). `llm replay` answers a call from what was recorded for exactly its prompt, in
`INTENT_REPLAY` (a folder, default `.intent/recordings`, read with its subfolders): recordings, and
build logs (`log/prompt-N.md` with `response-N.md`). A prompt with no recording is an error that
names its hash. A recording replays while the prompts stay the same: a new compiler that words a
prompt differently needs a new recording (STABILITY.md §8).

A built service (§4f) reads these on the server:

| Variable | Default | What |
|---|---|---|
| `PORT` | | the port `node server.mjs` listens on |
| `INTENT_DATA` | `data.json` | the file that keeps the `stored` state (§3) |
| `INTENT_AUDIT` | `audit.jsonl` | the access audit (§4f), appended together with the stored state of the same request |
| `INTENT_MAX_BODY` | 1 MiB | the largest request body; a larger one is answered 413 (§9.16) |
| `INTENT_TRACE` | off | `1`: every answer carries `x-intent-source`, the spec line that gave it. Leave it off in production: it names files |

A TypeScript screen build also holds `screen.mjs`, the app for a host that runs it itself (in a
sandbox, with no platform): `start({ clock, size, saved, seed })`, then `send` events and answers and
read `observe()`, `calls()` and `stored()` (STABILITY.md §5, docs/design/screen-host.md). A job
build holds `job-host.mjs` beside `job.mjs`: `start({ transport, saved })`, then `run({ event })` and
`stored()`, with no global (docs/design/screen-host.md, "Jobs").

A build's `sourcemap.json` maps every element, handler, step, endpoint, event, layer, rule and
example to its file and line, and its `manifest.json` lists, per api, the endpoints and events the
screen uses (§4i).

## 6. The checker and its codes (`intent check`)

The checker runs before any compile (the reference's §7). Errors stop the build; warnings are the
backlog of places where the spec is not yet precise. `intent check --typed <files>` reports, per
spec, how many sentences with references are typed whole, and lists the rest: the places where
judgement lives.

**Two kinds of checks.** The compiler's checks decide whether a spec means one thing: syntax,
references, types, relations, which row "that ticket" is. They are built in; a spec that fails one
does not build. **Quality rules** are about completeness, style and a team's policy. They come in
rule sets: `std.quality` by default, and a project can add its own and set each rule's level in
`intent.project`:

```
quality {
  use std.quality
  use ./quality/team.ts          # a module whose default export is { name, rules }
  UNMARKED off
  STATUS_UNPROVEN error
}
```

A rule has an id, a level (`off`, `warning`, `error`), what it asks for and a check over the spec
(the loaded spec, its units, source map, typed coverage and sentences), returning findings with a
line, a message and optionally a fix. A quality error fails `intent check` (and so CI); the build
only enforces the compiler's checks. The compiler's errors cannot be switched off.
`examples/quality/team.ts` is a small rule set to start from.

`std.quality` holds the hints in the table below (`UNPROVEN`, `UNMARKED`,
`UNCHECKED`, `UNTYPED`, `UNANCHORED`, `UNSTRUCTURED`, `SPELLING`, `PIVOT`, `NO_EXAMPLES`,
`NO_HANDLER`, `SHADOWED`, `UNUSED`, `OVERRIDES_PROOF`, `BREAKS_RULE`, `TRANSITION_UNPROVEN`, `CONTRACT_UNPROVEN`, `HAND_ACCESS`, `REUSED_KEY`): the compiler only records what it worked
out (which elements the examples check, which components are used, what a refinement changes), and
the rules judge it. Every `intent check` and build applies std.quality at the
project's levels; `intent check` also runs the project's own rule sets. It adds these rules:

| Rule | Default | Asks for |
|---|---|---|
| `NEVER_UNCHECKED` | warning | a promise in the purpose (never, always, at most, no two) is an `always` rule |
| `STATUS_UNPROVEN` | warning | every status an endpoint answers is seen in some example (a contract is proven by its implementation) |
| `LONG_SENTENCE` | warning | a sentence stays under 40 words; name its parts in `derive` |
| `REDRAW` | warning | an endpoint that stores a drawn value answers with it, not with a new draw of the same type (keep it and refer to it) |
| `UNSTEERED` | warning | an example that compares a value it drew with a literal steers it first (`steerRandom(T, …)`), or carries it forward; a seeded value, or one read before the example did anything, was never drawn and needs no steering |
| `GUESSABLE` | warning | it warns when a type the api draws is taken back as input (a path, query or body param, also one its contract declares) and has fewer than 128 bits: without an attempt limit such a code can be guessed. It asks for 128 bits or more, or an attempt limit |
| `REUSED_KEY` | warning | a new key is never a removed row's: where rows of a list are removed and something keeps their keys (a `ref(…)`, a kept row for an undo, an api's clients), a key comes from a counter in state (`@id = @nextId`, then `increase @nextId by 1`), not `the highest @id in @xs + 1` |
| `ACCESS_UNPROVEN` | warning | every access rule is proven both ways by the examples: one call it permits (as a caller it covers, answered neither 401 nor 403) and one it refuses (a forbid's with its message) |
| `UNENFORCED` | warning | a screen-only app or a job (it calls no service) does not promise who may do what ("only the owner", "a manager approves", "cannot approve their own"): nothing can keep that promise without a service |
| `JUDGEMENT` | off | each sentence left untyped is listed, so it is judgement on purpose |

| Code | Level | When |
|---|---|---|
| `SYNTAX` | error | a statement the schema does not allow where it stands (the message names the keyword and what may stand there); an argument too many or one missing; a block under a statement that takes none (`click(add) { … }`); a spec without its `language` line; a qualified declared name (`has(pager.page, Int, 1)`, `button(pager.next, "Next")`) in a spec that is not an expanded one; a file where a name belongs (`implements("./x.intent.dsl")`: a contract is named, `implements(area.name)`, and lives in `lib/area/name.intent.dsl`); `uses(area.name)` without `as = <alias>` |
| `INDENT` | error | a block under a statement that takes none: a state field that is not a list with rows, a binding |
| `UNKNOWN_NAME` | error | a reference to an undeclared element, field, type or value; a contract or bundle that is not in `lib/` (the message says the file it looked for, and what it must start with); a `wire` for a name no `uses` gives, or for a file that is not there |
| `NO_ROW` | error | "that ticket", "this habit", "the new charge" or "its @f" with no such row before it (the clicked row, a loop row, a lookup, a new record); in an access rule, "that ticket" for an endpoint without a `ref(Ticket)` param (or with two), or in a rule about an event |
| `NO_KEY` | error | a `ref(X)` where `X` has no key: no `key(…)` field and none named `id`; also a change rule about the rows of such a record (`a @Note is never removed`, `the new @notes`): rows are matched by key before and after a step |
| `BAD_BINDING` | error | e.g. `field(x, …)` where state `x` is not Text, `select(x, from = …)` where `x` is not a `Maybe(Text)` (or a `Text`); a code (`refined(Code, Text, count = n, chars = "…")`) with a character twice or fewer than two, or fewer than 1 character; `import` of a contract (its names come with `uses` or `implements`); `uses` of a platform (a platform is imported); a file in `lib/` that names another contract or bundle than its path |
| `TYPE` | error | a reference that does not fit where a phrase puts it (`increase @draft` on a Text, `set @count to @draft`, `@status is @Urgent` for another choice); a type that cannot hold what is declared; a steered value that is not of its type (`steerRandom(PickupCode, "12345")`); `ref(X, in = xs)` where `xs` is not a state list of X; `@x exists` where `@x` is not a reference, `there is a @x` where it is one; a change rule its subject does not fit (`never goes down` on a Text or a row, `only changes from` on a Text, a value that is not the field's choice, `from @A to @A`, `is never removed` on a value); alternatives without `otherwise` whose conditions do not name every value of one choice (`1 when @f is @A; 2 when @f is @B` with a `C`); a `sorted by` key that is not a field of the rows, or a direction its type has not (`earliest` on a text, `A to Z` on a number); a read into a `Json` (`@answer's @text`, a template hole, `sorted by`, a sentence about what is inside), a `Json` where another type is needed; a time form on the wrong kind (`2 hours after @today`: minutes and hours move a moment; `the days between` two moments); in an access rule, a role that is a value of another choice, a comparison a param cannot make (`@amount is at most "x"`, an order on a text), a field compared with the caller that is not text |
| `DUPLICATE` | error | a choice value named like a record, choice or refined type (they share one namespace); a name declared twice in one scope (a row and the rows of a list inside it are one scope); two seeded rows with one key in a list a reference points into; two items with one key in a seeded row's inner list; a pair listed twice in `only changes from … to …`; two `wire` lines for one `uses` |
| `RESERVED` | error | a name that is one of Intent's own words (the reference's §7): `key`, `nothing`, `true`, `false`, `random`, a type word; in an api `path`, `query`, `body`; `random` as an api's alias (it is what `steer random` steers) |
| `STEP` | error | an example step that does not match the element (click a text, …), or names another number of rows than the element is deep (`row =` and `inRow =`, one per level); `steerRandom(T, …)` where no sentence draws a `T` (in the spec, or in a screen's provider), or where both the screen and its provider draw one, `steerRandom(shuffle, …)` / `steerRandom(pick, …)` with nothing shuffled / picked; `click` on a button that is disabled at that step, where the checker can tell (its `enabledWhen` over what the example has set: defaults, seeded rows, fields typed into, selects chosen, boxes ticked; a step it cannot follow leaves it to the harness): prove it with `see(x, disabled)`; `wait` in an app that reads no clock and whose provider reads none; `see(x.body.f, absent)` on a declared `Maybe(T)` (it is written `see(x.body.f, nothing)`), `see(x.body.f, nothing)` on a `T`; an expected value of an audit entry's `rules` that names a line of the spec which is no rule of its `access` block (nor its key layer's line): the message lists the rules with their lines |
| `NOT_YET` | error | a construct the language does not have yet: a list inside a row of a list that is itself inside a row (a third level), a record field `List(R)` where `R` holds a list of records itself (or of its own kind: a tree), a `table` inside a `table` row, a path param that is not an Int, Text, Date or DateTime, a draw in a loop inside a loop, an operation of a component with `returns` or `answers`, an operation of a platform without `returns` or with `answers`, anything but `wire` lines in an app's `examplesWith` (docs/CHANGELOG.md lists the candidates for the next version) |
| `NO_HANDLER` | warning | a button without `on(click, …)` |
| `UNPROVEN` | warning | a dynamic element never checked by any `see` |
| `UNANCHORED` | warning | a rule or handler sentence that mentions no declared name |
| `NO_EXAMPLES` | warning | the app has no examples |
| `LOCK` | error | a bundle is not locked, or changed since it was locked (§4d); a warning when the language reference or the model changed since `intent lock` (a changed model stops `intent build` and `intent converge`) |
| `UNSCOPED` | warning | inside a component, one of its own names is not written with `@` |
| `NO_CONTRACT` | error | a behaviour component (state, a screen, handlers) without a contract: its first block is `contract { … }` (its ports and the elements examples may drive), or its first line names a contract of another file (`implements(std.pager)`) |
| `CONTRACT` | error | (a component) the body does not keep its contract: a `provides` without a state or derived value of that name, or of another type; an operation without its `operation(name) { … }` block; a listed element that is not in the body's screen, or of another kind; a `publish` of an event the contract does not have. With `implements(area.name)` (the contract of another file) what the body leaves out is said at that line, with the file and line of the contract's port; and a component whose type parameters are not its contract's |
| `SEALED` | error | something outside a component reaches past its contract: `@pager.page` in a sentence, a template hole, `is =`, `visibleWhen`, `enabledWhen`, or as what a step sets; a provided value a step changes; a handler on one of its elements (`on(click, pager.next)`); an example on an element the contract does not list; a `fill` of a slot it does not list; a call of the component's own operation; a component's call of a private operation of the app; `override`, `addTo`, `dropElement` or `dropHandler` into a component. The message names what the contract offers instead |
| `PUBLISH_LAST` | error | a step after a step that publishes an event (a `publish` step, or a call of an operation that publishes): an event is announced when the handler is done |
| `CYCLE` | error | a call of an operation that leads back to itself, through operations (a component's, or the app's private ones) and the handlers of events |
| `IMPORT` | error | a name comes from a spec this file does not import itself (add the `import` it names) |
| `UNREACHABLE` | error | a step after `stop` or `answer` in the same block |
| `NO_ANSWER` | error | an endpoint that does not `answer` on every path |
| `UNSTRUCTURED` | warning | control words written as prose ("and stop", "otherwise"): write `if("…") { … } else { … }`, `answer`, `stop` |
| `EFFECT` | error | an `effect` or `undoneBy` that cannot hold: a GET with an effect, an undo endpoint that does not exist, is not bound completely, or has an undo of its own; `undo @alias.endpoint` in a handler names an endpoint that cannot be undone; `its status is held` or `rejected` in the answer handler of a call that is not `effect(external)` through `std.actions` |
| `PIVOT` | warning | in one handler, a call that cannot be undone comes before one that can |
| `NOTHING` | error | a value that may be nothing (a `Maybe(T)`, a lookup, `the highest …`, a read through a reference) where a `T` is needed, with no `…, or X when there is none` and no smart cast (§2); also a sentence the checker cannot type whole that reads one without saying what then; "that ticket" in an endpoint with a `ref(Ticket)` param read before `if("that ticket does not exist") { answer("404 …") }`; an order (`is at most`) on a `Maybe(T)` in an access condition; an order on a row's field that may be nothing in a filter (`the @items whose @due is before @today`: ask first, `whose there is a @due and @due is before @today`); `the hours between` or `N hours after` a value that may be nothing |
| `HOME` | error | a sentence follows a `ref(Ticket)` (`@c's @ticket's @subject`), or a change rule reads `a @Ticket`, and the app has no state list of Tickets, or several: name it on the field (`has(ticket, ref(Ticket, in = tickets))`), or in the rule (`a @Ticket in @tickets`). A record whose rows live only inside the rows of one state list (a list inside a row) is a change rule's subject there, matched by its row's key and its own; a reference cannot find such a row (its key is unique within its row only) |
| `CHANGE` | error | a change form outside `always` (`@x before` in a handler, `was` in a condition, `the removed @xs` in a derived value): a handler, a derived value and the screen read one state; name the old value first (`set @previous to @x`). In a condition or a derived value, also written loosely: `@x used to be`, `the previous @x`, `that item was done`, `that item's done was true`. Also a named rule on a record's key (`a @Ticket's @id never changes`): rows are matched by their key, so a new key is another row; say `a @Ticket is never removed`. And a change rule through a reference (`a @Comment's @ticket's @subject never changes`): write it on the record it belongs to, `a @Ticket's @subject never changes` |
| `BREAKS_RULE` | warning | a handler step writes what a change rule freezes (or removes what it keeps) with no condition before it on the field the rule picks its rows by: `set the @amount of that expense …` while `an @Expense whose @status was @Approved never changes`, without `if("that expense's @status is @Approved") { stop }` |
| `TRANSITION_UNPROVEN` | warning | a pair of `only changes from … to …` that no example makes (a step sets the field to the second value after it was the first) |
| `CONTRACT_UNPROVEN` | warning | a port of a component that no example in its contract reaches: an operation never called (`call`), a provided value or an event never seen (`see`), a listed element never named; and a bundle's component whose contract has no example at all. Judged for a bundle's components (the one rule that judges a bundle), and for an app's own component once its contract has an example |
| `GIVEN_FIRST` | error | in a contract's example, a `given(param, value)` after another step: a param has one value in an example |
| `RANDOM` | error | a draw that cannot be made: `a random @T` where `T` does not list its values (a Text with `matching` or with `minLength`/`maxLength`, an `Int` with one bound or more than 2^32 values, a `Decimal`, a record, a `Json`), `not among` with a list of another type, `a random one of` or `shuffled` on what is not a list (or a list whose type is not known), `2.5 random`; or a draw where nothing may draw: an element, a screen's derived value, `always`, `on(start)`; or `random` / `shuffled` outside the five forms (`a random number from 1 to 6`, `pick one at random`): a draw is one of the forms, with a type that lists its values |
| `COLLISION` | error | a record's key filled from a draw without `not among` while its type has fewer than 2^128 values (the message says after how many a repeat is likely); a key unique within its row is drawn `not among that task's @items's @code` |
| `NAV_WRITE` | error | a step writes through a reference (`set @c's @ticket's @status …`) where its row may be gone: ask first (`if("… does not exist") { stop }`) and write to that ticket |
| `SPELLING` | warning | a sentence worded with another word than the language's; the message names the spelling to write: a lookup `the ticket where …` is `the ticket whose …`; a lookup of a reference's own row is following it (`@c's @ticket's @subject`); a change rule's `only goes up` is `never goes down`, `stays the same` / `is immutable` is `never changes`, `is never deleted` is `is never removed`, `used to be` is `was`, `the previous @x` is `@x before`; `@x is set` / `@x is not nothing` is `there is a @x`, `@x is nothing` / `@x is not set` is `there is no @x`; `A (B when there are none)` and `, or B when there is no @x` are `A, or B when there is none`; `@newToken` is `a random @Token`; `@n.f` in a loop is `@n's @f`; `if no ticket has that @id` in an endpoint with a `ref(Ticket)` param is `if that ticket does not exist`; `the error in its body` is `the error`, `the @f in its body` is `its body's @f`; `that ticket is @Archived` in an access rule is `that ticket's @status is @Archived`, `anyone may call` is `anyone, without a key, may call`; `@today + 14` is `14 days after @today`; `set @x to ''` for the state of a `select(x, from = …)` is `set @x to nothing`; an order written before `sorted by` (`, highest @id first`, `, @name from A to Z`) is `sorted by @id, highest first` (`sorted by @name, A to Z`) |
| `UNCHECKED` | warning | a `rules` sentence reads like an invariant: move it to `always { rule("…") }` so it is checked (one about before and after a step, "never changes", "only goes up", "is never deleted", as a change rule) |
| `UNMARKED` | warning | a sentence uses a declared name without `@` (mark it, or reword if it is English) |
| `UNTYPED` | warning | a derived value is used where its type matters, but its type is neither declared nor known from its form: declare it (`let(total, Decimal, "…")`) |
| `UNUSED` | warning | a declared component is never used, `only` lists a name the app never uses, or a private operation of the app is never called |
| `UNDECLARED` | error | the app calls, undoes through or handles an endpoint or event its `uses(…, only = …)` does not list |
| `CONTRACT` | error | an implementation does not match its contract, the `contract` block of the service or the one it `implements` (missing or extra endpoint or event, an endpoint of the block without its `endpoint(name) { … }` body, a body the block does not list, a method and path written again, params or answers written in a body, undeclared status); with an `access` block, an endpoint that can be refused whose contract does not declare 403 (or 401, where a key is needed) |
| `PROVIDER` | error | the module a `wire` line names has errors, or does not implement the contract of the `uses` it answers |
| `PROFILE` | error | a profile file (`profile(ui) { element(…) … }`) is not well formed: a statement that is no profile statement, no name, or no `element` |
| `SHADOWED` | warning | inside a list, an element's name is both a field of the row and an app-level name; inside a row of a list inside a row, a field of both rows' records (it shows the inner row's) |
| `LANGUAGE` | error | the text is not dsl-lang, so it is not an Intent spec: a spec is one statement, `app(Name) { … }` (or `bundle`, `contract`, `layer`, `platform`); a spec that says another language than `language(3)`: the one error of that spec, on that line, and for `language(2)` it shows the forms such a spec most likely still has, each with its new form (§2); a spec that names a spec in another language (an import, a contract, a base, a downloaded version): on the line that names it, with the newest version in language 3 for a downloaded one (§3) |
| `NO_ACCESS` | error | an api with a layer that says who calls does not say what they may do: without an `access` block every key holder may call every endpoint |
| `OVERRIDES_PROOF` | warning | a base example or `always` check is about something this spec overrides |
| `BASE_CHANGED` | warning | the base changed a part this spec overrides (see §4e) |
| `ACCESS` | error | an `access` block that cannot be enforced: in a screen (`ui`) or a job, a contract or a bundle; no layer provides `caller` (or two do); `roles(…)` names a list whose record lacks `who: Text` or exactly one choice field; a rule names a role without `roles(…)`; a condition that is not one of the typed forms (§4h); a forbid without a condition; `anyone, without a key, may` with a condition, or with a key layer that has no `public`; `public` bound by hand in an app with an `access` block; `may call every event`; a param or `its body` where the rule has none; `as("Zed")` for a caller no key belongs to (or a key layer without `actsAs`); `any caller with a role` without `roles(…)` |
| `UNGRANTED` | warning | with an `access` block, an endpoint or event no rule permits: nobody can call or hear it |
| `HAND_ACCESS` | warning | in an api with an `access` block, an endpoint answers 401 or 403 on a condition about the caller: say it in the block, where it is enforced before the endpoint runs and audited |

## 7. The standard library

What the Intent installation brings (`std.*`, and the layers in `std.http`), so a spec can use it
without reading its files (`intent show std.list` prints any of them: its contract, never its body). Each is proven by its own examples (a bundle by its demo app).

| Name | Kind | Gives | Params (default) |
|---|---|---|---|
| `std.list` | bundle | `Pager` (as a footer): shows a list one page at a time; provides `@pager.visible` (the page's rows) and `@pager.current` (the page shown); operation `call @pager.goTo with page = 1`; elements `pageInfo` ("Page 2 of 3"), `previous`, `next` | `items` (a state or derived list, required), `size` (`5`) |
| `std.pager` | contract of a component | what a pager is, for every library that has one: the ports, elements, `always` check and examples that `std.list`'s `Pager` implements (`implements(std.pager)`). `ui.paging` (not in `std`) holds a second `Pager` that implements it, with previous, the page info and next in one row: `import(ui.paging)` in the place of `import(std.list)` | as `std.list`'s `Pager` |
| `std.feedback` | bundle | `Toast`: a message at the bottom right until dismissed; operation `call @toast.show with message = 'Saved'`; elements `message`, `dismiss` (clears it) | none |
| `std.text` | bundle | refined types: `Email` (something@domain.tld, no spaces), `Token` (32 hex digits: a secret of 128 bits) | none |
| `std.crypto` | platform | `sha256` of a `text`: a Text of 64 lower-case hex digits, for screens and services | none |
| `std.actions` | client layer | agreement before an `effect(external)` call (§4i): `Permission` (`endpoint`, `count`, `per`, `upTo`, `approver`) | `agree` (`listOf()`), `rejected` (`listOf()`), `stop` (`false`), `fourEyes` (`false`), `requester` (`nothing`) |
| `std.http.secure` | layer | safe headers on every answer | none |
| `std.http.cors` | layer | which web pages may call; answers a preflight `204`, another origin `403 "Origin not allowed"` | `origins` (`listOf()`: any), `headers` (`"content-type"`), `maxAge` (`600`) |
| `std.http.apiKey` | layer | who calls: provides `caller`; answers `401 "Missing API key"` / `401 "Unknown API key"` with `www-authenticate: ApiKey`; `ApiKey` (`secret`, `owner`) | `keys` (required), `keyHeader` (`"x-api-key"`), `public` (`listOf()`; with an `access` block, bound from its `anyone, without a key, may` rules) |
| `std.http.sendKey` | client layer | sends the user's key with every call and on the event stream | `key` (required: bind it to state), `keyHeader` (`"x-api-key"`) |
| `intent.tools` | platform | `check`: a spec's checker result, public names, example fingerprints and digest (services only) | none |
