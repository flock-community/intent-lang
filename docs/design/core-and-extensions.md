# Design: a core language with domain extensions

Status: proposal. It continues `profiles.md`, whose step 1 is done, and replaces that file's steps 2–5.
The language stays language 2: no spec changes, and the harness snapshot stays the same until the last step.

## The goal

Intent is one language for many kinds of software. The **core** says what every kind of software has:
data, state, what follows from it, what happens, the rules that always hold, examples that prove them, and
reuse. An **extension** brings the words of one domain (screens, HTTP, jobs, and later a CLI, AI
workflows, an architecture of services) and the harness that builds and tests them. A new domain is a new
extension. It is never an edit to the core.

## Where we are

`profiles.md` set this direction and listed five steps.

| Step in `profiles.md` | State |
|---|---|
| 1. The UI profile as a spec, read by the checker | **Done.** `lib/profile/ui.profile.dsl` gives the checker the element kinds, verbs and presentations (`compiler/profile.ts`). |
| 2. A generic element line and generic steps | **Half done, by accident.** dsl-lang gave every element the same shape, `kind(name, "label", as = presentation) { … }`. But the steps (`click`, `type`, `call`, …) are still separate keywords in the grammar, and nothing derives them from the profile's verbs. |
| 3. An API profile and its harness | **Built by hand, not from the profile.** The api profile works (§4f, `targets/ts-service.ts`, `compiler/api.ts`). But `lib/profile/api.profile.dsl` is 9 lines that only a test reads. The compiler decides with `profile === "api"`. |
| 4. The UI harness reads its profile | **Not done.** Renderers and drivers per element kind are written by hand in `targets/elm.ts`, `targets/ts.ts` and `runtime/`. |
| 5. Kotlin as a second API target | **Not done.** |

Two things grew alongside the plan:

- **`job` is a third profile with no profile file.** It exists only as `profile === "job"` checks in the compiler.
- **The grammar is one flat list.** `compiler/dsl/schema.ts` holds every keyword of every domain: `button`
  next to `endpoint` next to `rule`. The profile files describe elements, but the grammar does not come from
  them.

The result: about 70 checks of `profile === "api"`, `"job"`, `kind === "contract"` and the like across
18 compiler files (`parse.ts` 20, `quality/hints.ts` 8, `load.ts` 6, `twin.ts` 5, …). Adding a domain means
editing all of them.

## The core

The core is what every spec can say, in every domain.

| Area | Keywords |
|---|---|
| What a file is | `app`, `bundle`, `platform` |
| Header | `purpose`, `language`, `import`, `profile` |
| Data | `refined`, `record`, `key`, `has`, `choice`, `union`, `columns`, `row` |
| State and what follows | `state`, `stored`, `derive`, `let` |
| What happens | `on`, `step`, `if`, `elseIf`, `else`, `forEach`, `stop` |
| Time and chance | `clock`, `every`, `examplesStartAt`, `tick`, `wait`, `steerRandom` |
| Rules | `always`, `rule`, `rules` |
| Proof | `example`, `see`, `restart`, `snapshot` |
| Reuse | `component`, `param`, `examplesWith`, `set`, `extends`, `override`, `addTo`, `dropElement`, `dropExample`, `dropHandler` |
| Host functions | `function` (in a `platform`) |

The core has no element kinds and no verbs of its own. `on(verb, element)` and `see(element, …)` are
core keywords, but which verbs and elements exist comes from the extension. The core also owns
everything that is the same in every domain: the checker for types and references (`fit.ts`), sentences
and their `@` references, the examples driver, twin builds, random sessions, `always`, the lock and the
registry.

## An extension

An extension is a spec file, like the profile files are now. It gives:

1. **Its words:** element kinds, the verbs that act on them, the example steps those verbs become, what an
   example can see of each element, presentations, and any keywords of its own that are not elements.
2. **Its roots, if any:** new kinds of file (`contract` and `layer` belong to HTTP).
3. **Its defaults** for when the spec is silent: its part of §9.
4. **Its harness**, per target: a module that generates and renders, a driver that performs the verbs and
   reports what can be seen, and the extension's part of the prompt.

```
profile(ui) {
    purpose("Interactive screens: what people see, and what they can do on them.")
    language(2)

    elementsIn(screen, section, list)          // where its elements may stand

    keyword(screen, "What is on screen.") {    // a keyword that is not an element; same shape as a schema entry
        arguments(any, string)
        block(path, elements)
    }
    keyword(design, "The design of the app.") { block(look, color, font, radius, density) single(font, radius, density) }

    element(button, "a button") {
        shows(label, Text)
        shows(enabled, Bool)
        verb(click, "the user clicks it") {
            step("click(add) or click(remove, row = 1)")   // the example step this verb becomes
        }
        modifier(enabledWhen)
        presentation(primary, "filled with the brand colour")
    }

    default("A list with no rows shows its empty section, if it has one.")
}
```

`element`, `verb`, `shows` and `presentation` are what `ui.profile.dsl` already says. `elementsIn`,
`keyword` and the block of `verb` are new. They carry what `schema.ts` now hard-codes for each domain.

### What an app chooses

An app chooses **one host** with `profile(...)`, as it does today, and the default is `ui`. The host says what
runs the app and what an example sees: a screen, a server, a job runner, and later a terminal or a CLI.
An app can also *use* the client half of another extension: a screen calls an API with `uses(...)`, so
`call` and `on(answer, …)` come from HTTP in a `ui` app too. One host plus the client halves it uses: that
keeps a spec readable, and it is what apps already do.

### The extensions we have

| Extension | Words | Roots | Harness |
|---|---|---|---|
| `ui` | `screen`, `path`, `heading`, `text`, `field`, `button`, `checkbox`, `select`, `progress`, `list`, `section`, `use`, `slot`, `fill`, `visibleWhen`, `enabledWhen`, `tone`, `look`, `design` (+ `color`, `font`, `radius`, `density`), `sizes`, `size`; steps `type`, `click`, `toggle`, `choose`, `press`, `open`, `goBack` | none | Elm and TS renderers, browser driver |
| `http` (now `api`) | server: `endpoint`, `query`, `body`, `answers`, `returns`, `everyEndpoint`, `event`, `effect`, `undoneBy`, `access`, `roles`, `answer`, `behind`, `implements`; client: `uses`, `testedWith`, `through`, `call`, `on(answer, …)`; tests: `request`, `steer`, `given` | `contract`, `layer` (+ `provides`, `beforeEveryRequest`, `afterEveryAnswer`, `beforeEveryCall`, `actsAs`) | TS service, router and server, request driver |
| `job` | none: its state is what an example sees, and `every` and `tick` are core | none | headless entry (`job.mjs`) |

`job` is the proof that the cut is right: a whole domain that is almost no words. Only a host.

## The grammar and the editor

`intent schema --write` writes `.dsl/intent.json` from the core plus every installed extension. dsl-lang
picks a schema by file name (`*.intent.dsl` → `.dsl/intent.json`), so the editor sees the union: every
keyword of every extension. This is what it sees today. Per-profile file endings (`*.ui.dsl`) would let the
editor narrow it down, at the cost of renaming every spec. That's not worth it now.

The compiler is stricter than the editor: a keyword from an extension the app doesn't use is an error that
names the extension. That message already exists as text written into the code ("endpoints belong to the
api profile: add `profile(api)`"). It would come from the extension's name instead.

## The harness

`TargetModule` (`targets/target.ts`) now mixes the core with UI (`scaffold`, `open`), HTTP (`service`) and
job (`job?: boolean`). It splits into:

- **the target's core:** types, state, derive, handlers, clock, draws, stored state and the generated
  interface;
- **an extension part per target:** `targets/<target>/<extension>.ts` with `scaffold`, `prompt`, `open`
  (start a session) and `perform(step)` / `observe()`.

The examples driver looks up a step's verb in the app's extensions, then calls that extension's
`perform`. `see` calls that extension's `observe`. A target that lacks an extension's part can't build
apps of that extension. That is said once, the same way `job?: boolean` says it now.

## Steps

Each step leaves every spec unchanged. The harness snapshot (`tests/harness/snapshot.ts`) stays byte for
byte the same through step 4. The prompt in the snapshot changes only when an extension's words move into
its own section of the reference.

1. **Split the grammar by owner.** `schema.ts` becomes `core.ts`, `ui.ts`, `http.ts` and `job.ts`, each a
   fragment that has the same shape it has now. The union is written to `.dsl/intent.json`, which must
   stay byte for byte the same (a test). The "belongs to the api profile" messages come from the owner of
   the keyword. This is a pure refactor.
2. **`job` becomes an extension file** (`lib/profile/job.profile.dsl`): no words, one host. The 10
   `profile === "job"` and `!== "job"` checks go behind it. It's the smallest piece, and it shows whether
   the interface holds.
3. **Extension files carry their grammar.** `keyword`, `elementsIn` and the block of `verb` move from the
   fragments into `ui.profile.dsl` and `api.profile.dsl`. `schema.ts` keeps only the core. The compiler
   now reads `api.profile.dsl` too, which nothing reads today.
4. **The harness behind the extension interface.** The 28 `api` checks move into `targets/ts/http.ts`.
   UI rendering and driving move into `targets/{elm,ts}/ui.ts`. `profile.ts` gives one `Extension` per
   host, not just `uiProfile()`. This is the old steps 3 and 4.
5. **A new extension without touching the core.** This is the test of the whole design. Either:
   - `cli`: a `command` element, a `run` verb, and `shows(exitCode, Int)` and `shows(output, Text)`. It's
     deterministic and close to the terminal renderer that is already a candidate. Or:
   - `agent`, for AI workflows: `tool` elements as platform functions, an `ask` verb, and the model's
     answers steered in examples the way `steerRandom` steers draws.

   `cli` first: it has no new questions. `agent` second: it needs a decision on how examples pin a
   model's answer.
6. **Kotlin** as a second target for `http` (the old step 5). It is now a smaller job: the target's core
   plus one extension part.
7. **For a next edition, not language 2:** whether `app` stays the word for something that runs, and
   whether `profile` becomes `extension` and a spec may list more than one host (an *architecture*:
   several services and screens in one system spec, the candidate "several targets per app").

## Open questions

- **Components outside screens.** `component` is in the core, but today a component with a screen is UI.
  A component of an API (an endpoint pattern) or of a job fits the core, but none exists yet.
- **`event` and `on(answer, …)`.** Events now belong to HTTP. An event bus that isn't HTTP (a job announcing
  something to a screen) would make them core. Leave them in HTTP until a second domain needs them.
- **Extensions from the registry.** An extension is a spec, so it can be published, versioned and locked
  like a bundle. Its harness is code. A third-party extension needs a way to trust and pin that code.
  Until then, extensions live in this repository.
