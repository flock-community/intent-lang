# Plan: Intent as code — modules, contracts, plugins and a code repository

Status: plan, third draft. Nothing here is built. It was reviewed twice, and the last section says what
each review changed.
`core-and-extensions.md` stays as the detail of the plugin track (step 9).

## What we want

1. **Intent is the source.** A spec is code: it has units, modules and libraries, and it is reused, mixed
   and layered like code.
2. **Every boundary between intents is a contract.** A component and the app that uses it, a screen and the
   API it calls, a job and its host: each side knows the other only through a contract.
3. **Libraries are built once.** An app that uses a UI library links the library's verified code. It does
   not generate it again.
4. **The generated code lives in a repository.** A build changes only the files whose intent changed.
5. **The repository is still disposable.** Delete it and build again: the result behaves the same and
   reads almost the same. Where it doesn't, the intent was too vague, and the build says where.
6. **The compiler stays small and stable.** What it knows about a domain (screens, HTTP, jobs) or a target
   language (Elm, TypeScript, Kotlin) lives in plugins. A new domain or target is a new plugin, and a
   change in one is a change of that plugin, not of the compiler.

## What is different about programming by intent

Four things set the design apart from a compiler for code. Each one shapes a part of this plan.

- **A sentence is not a function.** A sentence leaves things open, and examples and `always` rules close
  them. So a piece of generated code is only as good as what pins it. The plan keeps, next to every piece
  of code, the **proof** that it does what the intent says, and measures how much the intent left open.
- **Both writers are mostly models.** One model writes the spec with a person, and another writes the
  code. Each works best with little to read. A contract is the most either has to read about a module
  it doesn't own.
- **Built once is about meaning, not only cost.** Today the same `Pager` sentences are compiled again in
  every app, so two apps can get two readings of one library. Linked code gives every app the same
  `Pager`.
- **Every finding is a spec line and a fix.** The fix for anything a build reports is a spec change,
  most often an example. This already holds for checker errors and twin reports. It has to hold for
  everything this plan adds.

## Where we are

| Want | What exists | What is missing |
|---|---|---|
| Units | `compiler/units.ts`: every derived value, handler, element, endpoint and rule is a unit with a digest and its dependencies (`units.json`). | A unit has no place of its own in the code. The model writes one file per app (`Model`, `init`, `update`, `view`), and units are found back by `// @spec` marks. In the recorded edits on four small apps (`runs/incremental-edits.md`) a changed handler reused its region each time, but a changed label or a derived value that an element reads rebuilt the whole app: elements have no region. On the helpdesk the model left a handler unmarked (`docs/design/incremental.md`). |
| Contracts | `contract` for HTTP (endpoints, events). `param` and `provides` for layers. `function` for platforms. | Nothing between a component and its app: the app reads and sets a component's state (`set @pager.page to 1`, `set @toast.message to '…'`), and `intent publish` counts every state value, derived value and element as the component's public surface. |
| Built once | Layers: built and verified once, and their module is copied into each API build (`docs/design/layers.md`). A component's own examples already run in a host app that is built and verified (`compiler/hosts.ts`). | Components are copied into the app as text (`compiler/expand.ts`) and generated again with it. The registry holds spec text only. |
| Code repository | `intent build --out dir`. A build cache keyed on the canonical spec and a digest of the harness. An edit that only adds an example reuses the app code. Incremental rewriting of regions (off by default). | No tree that is stable between builds, no file per unit, no lock from unit to file. Any change to the harness makes every cached build stale. |
| Disposable | Twin builds compare two independent builds on random sessions. `cleanCheck` compares an incremental build with one from scratch. `intent converge` measures how often builds agree. Quality hints say which elements and endpoints no example checks (`UNPROVEN`), and `intent mutate` says which access rules no example proves. | The comparison is per app. `converge` already records how alike the code of two builds is (the "Code sim." column of the README), but for the whole app. Neither measure points at the vague unit. |
| Plugins | Targets and providers are modules behind one interface (`compiler/targets/`, `compiler/providers/`). `lib/profile/ui.profile.dsl` is read by the checker. | Domain knowledge is in the compiler: one flat grammar, about 70 checks of `profile === …` in 18 files, and a target interface that mixes the core with screens, services and jobs. |

## The concepts

| Concept | What it is | In the code repository |
|---|---|---|
| **Unit** | The smallest piece of a spec that produces code: a derived value, a handler, an element's value, an endpoint, a job. | One file with one function. A plugin gives its name and signature. |
| **Module** | Units with their own state, behind a contract: an app, a component, a layer, a service. | One directory. |
| **Contract** | What a module shows the outside: its ports, each with a sentence, its types, and the rules and examples every implementation passes. | The generated interface of the module's directory. |
| **Proof** | What shows that a piece of code does what its intent says: the examples that reach it, the `always` rules, the twin's agreement, the model and plugins that wrote it. | A record per unit in the lock, and `proof.json` per published module. |
| **Library** (a bundle) | Modules, contracts and types, with a computed version. | Published with its modules' verified directories and their proofs. |
| **Plugin** | What the compiler knows about one domain, or about one domain in one target language. | The harness part of the tree. |

## Contracts

A contract has four kinds of port: a value or a message, going in or coming out.

| | A value | A message (at a moment) |
|---|---|---|
| **In** | `param` | `operation` (new) |
| **Out** | `provides` | `event` |

Three of the four words exist. `param` is a component's or layer's param. `provides` is what a layer hands
to the API behind it (there it is set for each request; for a component it is a value the app can always
read). `event` is what an API announces, with the step `publish @x with …`. `operation` is new as a core word: an HTTP
`endpoint` is an operation with a method, a path and statuses, and a platform's `function` is an
operation that answers with a value.

| Boundary | In | Out | Today |
|---|---|---|---|
| Screen or job and an API | `endpoint` | answers, `event` | `contract` |
| App and a component | `param`, `operation`, slots | `provides`, `event` | none: everything is open |
| API and a layer | `param`, the request | `provides`, an answer | `layer` (its own words) |
| App and a platform | `function` | its value | `platform` |
| A host and an app | `start`, `send`, `run` | `observe`, the data | harness contracts `intent.screen/1`, `intent.job/1` |

### A component with a contract

```
component(Pager, of = T) {
    contract {
        param(items, List(T), doc = "the list to show one page at a time")
        param(size, Int, default = 5)
        provides(visible, List(T), "the @items on the page that is shown")
        operation(goTo, "shows that page, or the last one when there are fewer") { param(page, Int) }
        event(pageChanged, Int, "the user went to another page")
        always { see(visible, rows = atMost(size)) }
        example("never past the last page") { … }
    }
    state { has(page, Int, 1) }             // private from here on
    derive { … let(visible, "…") }
    screen { … button(next, "Next") }
    on(call, goTo) { step("set @page to the given @page") }
    on(click, next) { step("increase @page by 1") step("publish @pageChanged with @current") }
}
```

The app uses it the way it already uses an API:

```
use(pager, Pager) { set(items, sorted) }
list(shown, of = Ticket, is = "@pager.visible") { … }

on(type, search)              { step("call @pager.goTo with page = 1") }
on(event, pager.pageChanged)  { step("…") }

example("paging") {
    click(pager.next)
    see(pager.pageInfo, "Page 2 of 2")
}
```

- **A `contract` block seals the component.** Outside it, only the ports are visible. `@pager.page` is an
  error that names the port to use.
- **Every port has a sentence and a type.** The contract is all that the app's author and the model that
  writes the app get to read, so it has to say what each port means. A sealed component declares its
  params only in the contract, and they are values at run time. Today a param's value is pasted into
  the component's sentences when the component is copied in, which code that is built once can't do.
- **A contract has its own examples.** They and its `always` rules are the conformance tests of every
  implementation, so a sealed component must have some. They need three example steps that don't exist
  yet: see a provided value, call an operation, and see an event. `Pager` and `Toast` have no examples
  of their own today.
- **Elements stay visible to examples.** A user sees the Next button, so an example may click it and see
  it, and it keeps its `data-el` (`pager.next`). The app's handlers and sentences can't reach it.
- **A contract can stand alone.** `contract(ui.pager) { … }` in a library, and
  `component(Pager, implements = ui.pager)`. Two libraries can then implement one contract, and an app
  swaps one for the other by changing an import. This is how a design-system library replaces a plain one.
- **The version follows the contract.** For a sealed component `intent publish` counts its ports, its
  elements, its rules and its examples. A change to private state is a patch.
- **Tools for both writers.** `intent seal <bundle>` proposes a contract block for each component from how
  the specs of the project use it. `intent show std.list` prints a library's contracts, which is what an
  author reads before using it.

### Refinement

`extends` with `override` stays what it is: a spec that changes someone else's app from the inside. It
gains from the code repository (below): a refined app has the same units as its base except the ones it
overrides, so it links the base's verified unit files and builds only the difference. Inside a sealed
component nothing can be overridden. A refinement replaces the whole component.

### Stability

Everything here is an addition to language 2. A component without a `contract` block works as it does
today. Language 2 has no experimental stage: a word that is released stays until an edition. So the words
are tried on paper with held-out authors before any of them is released (step 2). A quality hint (the quality rules are not frozen) suggests a contract for a library's components.
Requiring one is a question for a next edition. Sealing a published component is a major version of its
library, computed as such.

## The code repository

A build writes a tree that is meant to be committed, in the project's repository or in one of its own.
(`intent build --out` exists, but it writes a build directory that is not meant to be kept.)

```
out/helpdesk/ts/
  units.lock                  per unit: the digest of its intent, the hash of its file, its proof
  harness/                    written by the plugins: types, state, glue, entries
  app/
    derive/sorted.ts          // @spec apps/12-helpdesk-bundled.intent.dsl:56
    on/click-send.ts
    screen/reports.solvedShare.ts
  use/pager/                  a linked module: the library's verified directory, by hash
```

**One unit, one file, one function.** The plugin owns the state type (the spec's `state` is typed) and
each function's signature: a derived value is `sorted(state): List<Ticket>`, and a handler takes the
state and what its event carries (a row's key, the route, the clock, the draws) and gives the new state,
the calls to make and where to go. The model writes function bodies. API builds already work this way
in part: the model writes one function per endpoint under a signature the harness gives. The map from intent to code is then the
file tree. It no longer rests on marks the model has to place. A stack trace names a file, the file names
its unit, and the unit names its spec line.

**A build:**

1. Work out the units and what each depends on (exists).
2. A unit's key is the digest of its canonical text, the *signatures* of what it uses, and the interface
   version of the plugin that owns it. A unit whose key and file hash are in the lock is kept. No model
   call.
3. The model writes the other units. Of what a unit uses it reads the sentence and the signature, never
   the code, and of another module the contract only. The harness then checks that the unit's file calls
   every unit its sentence names. So "uses it through its signature" is checked, not assumed.
4. The harness checks types, runs every example and `always` rule, and runs the twin comparison.
5. The files and the lock are written. Committing is the project's own step.

**What makes a unit stale, and what does not.**

- A changed sentence makes its own unit stale. What uses that unit calls it through its signature, so it
  stays, unless the type changed.
- A new version of a plugin rewrites that plugin's files in `harness/`. No model is called. Units stay
  unless the plugin's unit interface changed, which is a major version of the plugin.
- A changed label, presentation or tone is drawn by the plugin. No model is called.
- A fix to what a spec *means* (a soundness fix) raises the plugin's meaning version, which is in the
  key of the unit kinds it touches. Those units become stale.
- A new model still stops the build until `intent lock` pins it, as STABILITY.md promises. After that,
  kept units stay: they were verified by their behaviour. The lock says which model wrote each unit, the
  build reports how many units are from an earlier pin, and `--clean` (below) shows what the new model
  would write.
- **A file that was edited by hand** no longer matches its hash. The build stops with the unit's spec
  line: generated code is never patched, and the fix is a spec change.

### Is the intent sharp enough?

Three measures per unit. The first is a gate, and the other two are numbers that `intent converge`
records and a build reports.

- **Agreement (the gate).** Each time a unit is written, a twin writes it too, independently. Both
  functions run on the states that the examples and the random sessions reach. A difference stops the
  build and names the unit's spec line, the input and both results, with an example to paste. This is
  today's twin report, but it points at one sentence.
- **Pinned.** Which examples reach the unit, and whether a changed copy of it would be caught by one.
  A unit no example reaches was decided by the model alone. This extends the `UNPROVEN` hint and
  `intent mutate` from elements and access rules to every unit.
- **Likeness.** How alike the twin's two texts are after formatting and renaming. `converge` records this
  per app today, and those numbers are the baseline. Two correct functions can be written differently, so
  this is never an error. A unit that scores low build after build has a
  sentence that leaves too much open.

### Throwing it all away

`intent build --clean` builds every unit from nothing into a scratch tree and compares it with the
repository, unit by unit, on the same three measures. Behaviour must be equal. If it isn't, the spec did
not decide something that the repository's history decided, and the report names the unit. This runs
before `intent publish`, in `intent converge`, and on a schedule in CI. It extends the clean check of
`docs/design/incremental.md`.

## Libraries built once

A library publishes the verified code of its sealed modules next to its spec:

```
registry/std/list/2.0.0.intent.dsl
registry/std/list/2.0.0/ts/…  elm/…        the verified unit files, per target and plugin interface
registry/std/list/2.0.0/proof.json         examples and rules passed, twin sessions, model, plugin versions
```

- **What is published** is the module's unit files, its contract, its source map and its proof. The
  harness around them is not published: the plugin of the app that links the module writes it.
- **Link.** An app's build copies the unit files by hash, as an API build copies a layer today. The plugin
  writes the glue: the module's state beside the app's, events routed to it, params passed in, the
  module's events turned into the app's. The app's `sourcemap.json` takes the module's entries.
- **Verify, don't trust.** Before linking, the build runs the contract's examples and `always` rules
  against the copied code. That needs no model call.
- **A smaller prompt.** The model that writes the app reads the contract of each module it uses, not the
  module's body.
- **A published version can gain builds.** The spec of a version never changes. Its code is kept per
  target and per plugin interface, so code for a new target or a new plugin interface is added to the
  same version later. Today `intent publish` stops at "unchanged: already published".
- **The module interface is the target plugin's,** and it is settled in step 6 from what the spike finds.
  It has to carry everything an app's code carries today: the clock, draws, stored state, calls and the
  data that `always` rules read.
- **What links first.** Components like `Pager` and `Toast`. A component with slots, with rows of the
  app's records, or with a type parameter (the `Table` of app 44) comes second: what fills a slot is the
  app's own elements, and a row's key comes from the app's record. Until then such a component is
  copied in, as now.

## The compiler and its plugins

The compiler keeps what is the same for every domain and every target language:

- reading a spec, and checking types, references and contracts;
- units and what they depend on;
- the build: write, verify, twin, link;
- the code repository and its lock, the registry and versions;
- the plugin interface.

Everything else is a plugin. There are two kinds, and a build combines them.

| Kind | Holds | Examples |
|---|---|---|
| **Domain plugin** | The words of a domain: keywords, elements, verbs, the example steps, defaults for silences, its unit kinds, how a port looks in the domain, and its part of the reference. | `ui`, `http`, `job`; later `cli`, `agent` |
| **Target plugin** (a domain in a language) | The code side: the generated harness, the unit signatures and the module interface in that language, the test driver, and its part of the prompt. | `ui` in Elm, `ui` in TypeScript, `http` in TypeScript; later `http` in Kotlin |

- **A plugin is versioned and pinned** in `intent.lock`, like a library. A build report says "the
  `http` Kotlin plugin went from 1.2 to 1.3". It never has to say "the compiler changed".
- **The reference is split the same way.** The model's prompt is the core reference plus the parts of the
  plugins a spec uses. A sharper sentence in the UI part then doesn't raise a `LOCK` warning in a project
  that only has APIs.
- **The end state is checkable:** the compiler has no check of `profile === "api"` left, and API in Kotlin
  arrives as one new plugin with no edit to the compiler.
- **Trust.** A plugin's harness runs inside the compiler, so it can't be checked by examples the way a
  library's code can. It needs a pin and a review. Until that exists, plugins live in this repository.

`core-and-extensions.md` has the steps for moving the grammar and the harness out of the compiler. Read
"extension" there as "domain plugin".

## Steps

Three tracks. Each step is measured with `intent converge` before and after. Each step that changes the
language also changes the reference, the spec-writing skill and the changelog. Existing specs stay as they
are unless a step says otherwise.

| # | Track | Step | Done when |
|---|---|---|---|
| 0 | | **Baseline.** Converge on the apps with components (12, 13, 44) and on one app each with calls, rows inside rows, a clock or draws, and several screens. First-try rate, same-app rate, cost, prompt size, code likeness. | Recorded in `runs/history.jsonl`. |
| 1 | repository | **A spike on the grain** (thrown away after). TypeScript, the baseline apps: the plugin owns state and signatures, and the model writes one function per unit from sentences and signatures. | We know whether first-try rate, same-app rate and cost hold against the baseline. If they do, the grain is the unit. If not, it is the module, with regions that the harness places for the model to fill, and steps 4 and 5 work per region. |
| 2 | contracts | **The contract design on paper, tried by held-out authors.** The whole of it: the block and the standalone contract, the four ports, the example steps over ports, and how `endpoint`, `function` and a layer's words map onto it. | Held-out authors write a sealed component and an app that uses it from the draft reference alone. The words are chosen. |
| 3 | contracts | **Contracts for components, still copied in.** The `contract` block, the sealed check, the new example steps and a component host that runs them, `intent seal` and `intent show`. `std.list` and `std.feedback` get contract examples and become sealed in a major version, and the apps that use them follow. STABILITY.md §6 says what a sealed component's version counts. | The checker refuses `@pager.page` and names `goTo`. Converge on apps 12 and 13 is no worse than the baseline. |
| 4 | repository | **The code repository** at the grain step 1 chose: the stable tree, the lock with proofs, keep-if-unchanged, the hand-edit check, `--clean`. STABILITY.md §5 and §8 say what is promised of it. | On an app of the helpdesk's size: a new example changes no code file, a changed label calls no model, and a changed handler or derived value changes only its own file. `--clean` agrees with the tree on every measured app. |
| 5 | repository | **The sharpness measures:** agreement per unit as the gate, and pinned and likeness as numbers in `converge` and in the build report. | A planted vague sentence is reported at its own line in every run. A planted unit that no example reaches is reported as not pinned. |
| 6 | contracts | **Link sealed components.** First `Pager` and `Toast` in TypeScript, then slots, rows and type parameters (app 44), then Elm. | App 12 builds with `Pager` and `Toast` linked, and its prompt no longer holds their bodies. Cost per build is below the baseline. Two apps that use `Pager` run byte-identical `Pager` code. The same-app rate is reported for the app's own units, so linked code doesn't flatter it. |
| 7 | contracts | **Publish and verify.** Unit files, contracts, source maps and proofs in the registry, per target and plugin interface. The install runs the contract's examples. A refined app links its base's units. | A fresh project builds app 12 without one model call for `std.list`. |
| 8 | contracts | **Standalone contracts and swapping,** as designed in step 2. The reference describes `endpoint` and `function` as operations. | One app builds against two libraries that implement the same contract, by changing an import. |
| 9 | plugins | **Domain knowledge out of the compiler** (`core-and-extensions.md`, steps 1 to 4), then plugin versions in the lock and the reference split per plugin. It can start beside step 3. | Each commit of this track leaves the generated schema and the harness snapshot as its parent had them. No `profile === …` check is left in the compiler. |
| 10 | plugins | **New plugins as the proof.** `http` in Kotlin, then `cli`, components for APIs (a resource), `agent`, and a `system` spec that says which implementation of each contract runs where. | Each arrives with no edit to the compiler. |

Order: 0 to 8, with 9 beside them from step 3 on. The spike comes first because the layout of the
repository and of the module interface depend on its answer. The paper design comes before any word is
released. Contracts for components come next because they carry no risk to the builds and everything
after them needs them.

## Risks and open questions

- **Writing unit by unit may cost quality.** Small functions can be less coherent than one module written
  in one go. Step 1 measures it before anything is built on it.
- **Derived values without a known type.** A unit's signature needs its type. Of the 71 derived values in
  `apps/`, 13 declare a type and 16 have none after checking, `pager.visible` among them. Asking the
  author for the type would be a new error on specs that pass today, which language 2 doesn't allow. So
  the checker's inference has to be widened and made available outside `compiler/fit.ts`, and a unit whose
  type stays unknown is written in one file with the units that read it.
- **Two sentences for one port.** A contract says what `visible` means, and the body's `let(visible, …)`
  says how. Only the contract's examples check that the two agree.
- **Elm is harder than TypeScript** for the module interface: nested state, message mapping and typed
  slots. TypeScript goes first, and Elm may stay at "copied in" longer.
- **A cycle between an app and a component:** a param that depends on what the component provides. The
  unit graph can detect it. The checker has to refuse it for a sealed component.
- **Type parameters.** A component that only passes `T` through links as it is. One whose sentences read
  fields of `T` has to be built per binding, or stay copied in.
- **Styled builds and themes** draw the element tree. A linked module's tree is the same tree, but the
  styled build has not been tried with one.
- **The model pin.** A linked directory was written by the model its library pinned. The plan accepts
  that, because behaviour is verified, not authorship. `intent.lock` should list it.
- **Likeness needs a measure** that formatting and naming don't move, and a baseline per unit kind before
  any number means something.
- **Names.** `operation`, `provides` for components, `on(call, …)` and the `contract` block are proposals.
  Step 2 settles them. The editor's schema has one entry per keyword, so a `contract` block inside a
  component shares its entry with the `contract` file: the editor allows the union of what both take, the
  schema can no longer require `language` in it, and the compiler tells the two apart. Another word for
  the block avoids this, at the cost of two words for one idea.
- **The held-out apps** are measurement records that reach into `Toast`. Whether they move to the sealed
  `std.feedback` or stay on the last open version has to be decided in step 2.

## What the review changed

**The first review** asked how well the plan fits programming by intent.

1. **Proof became a concept.** Code that a model wrote is trusted for what pins it. The lock and the
   registry now carry the proof of every unit and module.
2. **Sharpness is three measures.** Besides the twin's agreement and the likeness of the code, a unit
   is reported when no example reaches it.
3. **Ports carry sentences**, and a contract carries rules and examples. The contract is all that the
   other side reads.
4. **Built once is argued from meaning:** one library, one behaviour in every app. Step 6 checks it.
5. **The compiler stays small.** Extensions became plugins of two kinds, versioned and pinned. A unit goes
   stale with its plugin's interface, never with "the compiler".
6. **A new model or a sharper reference doesn't make code stale.** `--clean` shows what would change.
7. **Inside a module the model reads the units it uses.** Only across modules is it held to the contract.
8. **Refinement links the base's units**, so layering one intent on another builds only the difference.
9. **The spike on the grain moved to the front,** because two later designs depend on it.
10. **Sealing starts with `Pager` and `Toast`,** the components apps reach into. The first draft started
    with the ones nobody reaches into, which proved nothing.
11. **Tools for the two writers:** `intent seal` and `intent show`.

**The second review** was independent, and checked the plan against the implementation and the stability
promise. It found three steps that could not work as written and three wrong claims.

12. **Reading bodies broke keep-if-unchanged.** If the model reads a unit's code it can copy it, and then
    a change to that unit leaves a stale copy behind. The model now reads sentences and signatures, and
    the harness checks the calls. (This takes back point 7.)
13. **A sealed component had nothing to verify.** `Pager` and `Toast` have no examples of their own, and
    the example steps a contract needs don't exist. Step 3 now adds them, and typed params at run time.
14. **The module interface was too thin** (no clock, draws, stored state or calls) and was fixed too
    early. It is now the plugin's, settled after the spike. What is published is unit files, not a
    directory with its harness.
15. **A published version could not gain code** for a new target or plugin. It now can.
16. **Three claims about today were wrong:** how often regions are reused, that code likeness is not
    measured, and that the checker infers most derived types. All three are corrected above.
17. **The new words would have been frozen untested.** The paper design and the held-out round now come
    before the first release of any word. `publish` replaces a second word for announcing an event.
18. **"A new model makes nothing stale" went against the stability promise.** A model change still stops
    the build until it is pinned, and a soundness fix makes the units it touches stale.
19. **The spike and the baseline were too narrow** to decide the grain. They now include calls, rows
    inside rows, a clock or draws, and several screens, and they record cost.
20. **Slots, rows and type parameters** got their own part of the linking step.
21. **The measurements were made sound:** the same-app rate is reported without linked code, and the
    plugin track's "unchanged snapshot" is per commit.
