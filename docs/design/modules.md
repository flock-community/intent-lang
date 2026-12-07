# Plan: Intent as code — modules, contracts and a code repository

Status: plan, reviewed once (the review is at the end). Nothing here is built. It sits above
`core-and-extensions.md`, which stays the plan for the extension track (step 8 below).

## What we want

1. **Intent is the source.** A spec is code: it has units, modules and libraries, and it is reused, mixed
   and layered like code.
2. **Every boundary between intents is a contract.** A component and the app that uses it, a screen and the
   API it calls, a job and its host: each side knows the other only through a contract.
3. **Libraries are built once.** An app that uses a UI library links the library's verified code. It does
   not generate it again.
4. **The generated code lives in a repository.** A build changes only the files whose intent changed.
   A reviewer sees a small spec diff and a small code diff.
5. **The repository is still disposable.** Delete it and build again: the result behaves the same and
   reads almost the same. Where it doesn't, the intent was too vague, and the build says where.
6. **A domain is an extension module.** Screens, HTTP, jobs, a CLI, AI workflows: each brings its words and
   tells the compiler how to build and test them.

## Where we are

| Want | What exists | What is missing |
|---|---|---|
| Units | `compiler/units.ts`: every derived value, handler, element, endpoint and rule is a unit with a digest and its dependencies (`units.json`). | A unit has no place of its own in the code. The model writes one file per app (`Model`, `init`, `update`, `view`), and units are found back by `// @spec` marks. The marks fail on larger apps (regions were reused in 3 of 10 recorded edits, `runs/incremental-edits.md`). |
| Contracts | `contract` for HTTP (endpoints, events). `param` and `provides` for layers. `function` for platforms. | Nothing between a component and its app: the app reads and sets a component's state (`set @pager.page to 1`, `set @toast.message to '…'`), and `intent publish` counts every state value, derived value and element as the component's public surface. |
| Built once | Layers: built and verified once, and their module is copied into each API build (`docs/design/layers.md`). A component's own examples already run in a host app that is built and verified (`compiler/hosts.ts`). | Components are copied into the app as text (`compiler/expand.ts`) and generated again with it. The verified code of the component's host is not used. The registry holds spec text only. |
| Code repository | A build cache keyed on the canonical spec and the harness. An edit that only adds an example reuses the app code. Incremental rewriting of regions (off by default). | No stable output tree, no file per unit, no lock from unit to file. A change to one handler regenerates the app unless the marks hold. |
| Disposable | Twin builds compare two independent builds on random sessions. `cleanCheck` compares an incremental build with one from scratch. `intent converge` measures how often builds agree. | The comparison is per app, on behaviour only. It does not say which unit is vague, and it does not measure how alike the code is. |
| Extensions | `lib/profile/ui.profile.dsl`, read by the checker. | See `core-and-extensions.md`: one flat grammar, about 70 domain checks in the compiler, `job` without a file. |

## The concepts

| Concept | What it is | In the code repository |
|---|---|---|
| **Unit** | The smallest piece of a spec that produces code: a derived value, a handler, an element's value, an endpoint, a job. | One file with one function. The harness gives its name and signature. |
| **Module** | Units with their own state, behind a contract: an app, a component, a layer, a service. | One directory. |
| **Contract** | What a module shows the outside: its ports, its types, and the examples and `always` rules every implementation passes. | The generated interface of the module's directory. |
| **Library** (a bundle) | Modules, contracts and types, with a computed version. | Published with its modules' verified directories. |
| **Extension** | The words of a domain and the harness that builds and tests them. | The harness part of the tree. |

## Contracts

A contract has four kinds of port: a value or a message, going in or coming out.

| | A value (always there) | A message (at a moment) |
|---|---|---|
| **In** | `param` | `operation` (new) |
| **Out** | `provides` | `event` |

Three of the four words exist. `param` is a component's or layer's param. `provides` is what a layer hands
to the API behind it. `event` is what an API announces. `operation` is new as a core word: an HTTP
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
        param(items, List(T))
        param(size, Int, default = 5)
        provides(visible, List(T))          // a derived value of the body, by name
        operation(goTo) { param(page, Int) }
        event(pageChanged, Int)
    }
    state { has(page, Int, 1) }             // private from here on
    derive { … let(visible, "…") }
    screen { … button(next, "Next") }
    on(call, goTo) { step("set @page to the given @page") }
    on(click, next) { step("increase @page by 1") step("announce @pageChanged with @current") }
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
  error (`UNKNOWN_NAME`) that names the contract.
- **Elements stay visible to examples.** A user sees the Next button, so an example may click it and see
  it, and it keeps its `data-el` (`pager.next`). The app's handlers and sentences can't reach it.
- **A contract can stand alone.** `contract(ui.pager) { … }` in a library, and
  `component(Pager, implements = ui.pager)`. Two libraries can then implement one contract, and an app
  swaps one for the other by changing an import. This is how a design-system library replaces a plain one.
- **The version follows the contract.** For a sealed component `intent publish` counts its ports, its
  elements and its examples. A change to private state is a patch.

### Stability

Everything here is an addition to language 2. A component without a `contract` block works as it does
today. A quality hint (the quality rules are not frozen) suggests a contract for a library's components.
Requiring one is a question for a next edition. Sealing a published component is a major version of its
library, computed as such.

## The code repository

`intent build --out <dir>` writes a tree that is meant to be committed.

```
out/helpdesk/ts/
  intent.code.lock            per unit: the digest of its intent, the hash of its file, how it was verified
  harness/                    generated by the harness: types, state, glue, entries
  app/
    derive/sorted.ts          // @spec apps/12-helpdesk-bundled.intent.dsl:56
    on/click-send.ts
    screen/reports.solvedShare.ts
  use/pager/                  a linked module: the library's verified directory, by hash
```

**One unit, one file, one function.** The harness owns the state type (the spec's `state` is typed) and
each function's signature: a derived value is `sorted(state): List<Ticket>`, a handler is
`onClickSend(state): State`. The model writes function bodies. The map from intent to code is then the
file tree. It no longer rests on marks the model has to place.

**A build:**

1. Work out the units and what each depends on (exists).
2. A unit's key is the digest of its canonical text, the *signatures* of what it uses, and the harness
   interface version. A unit whose key and file hash are in the lock is kept. No model call.
3. The model writes the other units. It sees the signatures of everything, not the bodies.
4. The harness checks types, runs every example and `always` rule, and runs the twin comparison.
5. The files and the lock are written. Committing is the project's own step.

A changed sentence dirties its own unit. What uses the unit calls it through its signature, so it stays
clean unless the type changed. Today everything that reads a changed unit is dirty, because the model may
have copied its logic.

**A file that was edited by hand** no longer matches its hash in the lock. The build stops with the
unit's spec line: generated code is never patched, and the fix is a spec change.

### Is the intent sharp enough?

Each time a unit is written, a twin writes it too, independently. The two are compared in two ways.

- **Behaviour (the gate).** Both functions run on the states the examples and the random sessions
  reach. A difference stops the build and names the unit's spec line, the input and both results. This
  is today's twin report, but per unit: it points at one sentence.
- **Code (the signal).** How alike the two texts are after formatting and renaming, as a number per
  unit. Two correct functions can be written differently, so this is never an error. A low number on a
  unit, build after build, is a hint that the sentence leaves too much open. `intent converge` records it.

### Throwing it all away

`intent build --clean` builds every unit from nothing into a scratch tree and compares it with the
repository, unit by unit, in the same two ways. Behaviour must be equal. If it isn't, the spec did not
decide something the repository's history decided, and the report names the unit. The code likeness is
reported. This runs before `intent publish`, in `intent converge`, and on a schedule in CI. It extends
the clean check of `docs/design/incremental.md`.

## Libraries built once

A sealed module's directory in the code repository is what a library publishes, next to its spec:

```
registry/std/list/2.0.0.intent.dsl
registry/std/list/2.0.0/ts/…  elm/…        the verified directory per target
registry/std/list/2.0.0/proof.json         examples and rules passed, twin sessions, model, harness interface
```

- **Link.** An app's build copies the directory by hash, as an API build copies a layer today. The harness
  writes the glue: the module's state beside the app's, events routed by their `data-el` prefix, params
  passed in, the module's events turned into the app's.
- **Verify, don't trust.** Before linking, the build runs the module's own examples and `always` rules
  against the copied code. That needs no model call.
- **A smaller prompt.** The model that writes the app sees the contract of each module it uses, not the
  module's body.
- **The interface per target** (`intent.module/1`): `init(params)`, `update(message, state, params)` giving
  the new state and events, `view(state, params, slots)`, `provides(state, params)`. It starts outside the
  stability promise and joins the harness contracts of STABILITY.md §5 once it is measured.

## Extensions as modules

An extension is a module for the compiler: a spec part (its keywords, elements, verbs and defaults) and a
harness part per target, pinned in `intent.lock` like a library. `core-and-extensions.md` has its steps.
Two things change there:

- `contract` and the four ports are core. An extension says how a port looks in its domain: HTTP gives an
  operation a method, a path and statuses; UI adds slots and elements.
- An extension's harness writes into the code repository's `harness/` directory, and says which unit
  kinds its domain has and what their signatures are.

## Steps

Three tracks. Each step is measured with `intent converge` before and after, and each leaves existing
specs unchanged unless it says otherwise.

| # | Track | Step | Done when |
|---|---|---|---|
| 0 | | **Baseline.** Converge on the apps with components (12, 13, 44) and the component hosts: first-try rate, same-app rate, cost, prompt size. | Recorded in `runs/history.jsonl`. |
| 1 | repository | **The output tree at module grain.** `intent build --out`, the lock, keep-if-unchanged, the hand-edit check and `--clean`. The module is the grain: the app's code is one file, as now, and a layer is its own directory. | An edit to one layer's param rebuilds nothing else. `--clean` on every app agrees with its tree. |
| 2 | contracts | **Contracts for components, still copied in.** The `contract` block, `provides`, `operation`, `event`, and the sealed check. First the components nobody reaches into (`ui.controls`, the `Table` and `Dialog` of app 44). `std.list` and `std.feedback` follow as a major version, with the apps that use them. | The checker refuses `@pager.page` outside a sealed `Pager`. Converge is no worse than the baseline. |
| 3 | repository | **Units as files (an experiment, TypeScript first).** The harness owns state and signatures, and the model writes function bodies. | First-try and same-app rates are no worse than the baseline on all measured apps. If they are worse, the grain stays the module and steps 4 and 5 work per module. |
| 4 | repository | **The sharpness check per unit.** A twin per written unit, behaviour as the gate, code likeness as a number in `converge`. | A planted vague sentence is reported at its own line in every run. |
| 5 | contracts | **Link sealed components.** The module interface, the glue, contracts in the prompt. TypeScript, then Elm. | App 12 builds with `Pager` and `Toast` linked, and its prompt no longer holds their bodies. Cost per build is lower than the baseline. |
| 6 | contracts | **Publish and verify.** Verified directories and `proof.json` in the registry. The install runs the module's examples. | A fresh project builds app 12 without one model call for `std.list`. |
| 7 | contracts | **One contract concept.** Standalone contracts for components, `implements`, and swapping an implementation. The reference describes `endpoint` and `function` as operations. No spec changes. | One app builds against two libraries that implement the same contract, by changing an import. |
| 8 | extensions | **Extensions as modules** (`core-and-extensions.md`, steps 1 to 4). It can start beside step 1: it is inside the compiler. | The generated schema and the harness snapshot stay byte for byte the same. |
| 9 | | **New domains.** Components for APIs (a resource), `cli`, `agent`, and a `system` spec that says which implementation of each contract runs where. | Each arrives as an extension or a library, with no edit to the core. |

Suggested order: 0, 1, 2, 3, 4, 5, 6, 7, with 8 beside them. Step 1 gives the repository workflow with the
machinery that exists. Step 2 gives contracts without any risk to the builds. Step 3 is the one real
unknown, and it is placed before the steps that depend on its answer.

## Risks and open questions

- **Writing unit by unit may cost quality.** Small functions with no shared helpers can be less coherent
  than one module written in one go. Step 3 measures it and has a fallback.
- **Elm is harder than TypeScript** for the module interface: nested state, message mapping and typed
  slots. TypeScript goes first, and Elm may stay at "copied in" longer.
- **A cycle between an app and a component:** a param that depends on what the component provides. The
  unit graph can detect it. The checker has to refuse it for a sealed component.
- **Type parameters.** A component that only passes `T` through links as it is. One whose sentences read
  fields of `T` has to be built per binding, or stay copied in.
- **Styled builds and themes** draw the element tree. A linked module's tree is the same tree, but the
  styled build has not been tried with one.
- **Refinement.** `override` of a base app's component replaces the module. Overriding inside a sealed
  component is not possible, and should not be.
- **The model pin.** A linked directory was written by the model the library pinned. The plan accepts it,
  because behaviour is verified, not authorship. `intent.lock` should list it.
- **How alike is "almost the same"?** The code likeness needs a measure that formatting and naming don't
  move, and a baseline per unit kind before any threshold means something.
- **Names.** `operation`, `provides` for components, `on(call, …)` and the `contract` block are proposals.
  They go to held-out authors before they are fixed, like every word of the language.
- **Trust in code from the registry.** A verified directory is checked by its examples before it links.
  An extension's harness runs inside the compiler and cannot be checked that way: it needs a pin and a
  review, and until then extensions live in this repository.
