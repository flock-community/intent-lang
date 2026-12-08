# Intent: a spec language plus a harness that makes an LLM a stable compiler

You write **what an app must be** in a small, readable language. The harness turns an LLM
(`claude -p`, Sonnet 5.5) into a compiler that emits a working app in **TypeScript**. A
pipeline builds the same spec many times and checks that every build is *the same app*.

```
app(Board) {
    purpose("A tiny kanban board with three columns and at most three cards in progress.")
    language(3)

    choice(Column, Todo, Doing, Done)

    record(Card) {
        has(title, Text)
        has(column, Column)
    }

    state {
        has(cards, List(Card), listOf())
        has(draft, Text, "")
    }

    screen {
        field(draft, "New card")
        button(add, "Add") {
            enabledWhen("@draft is not blank")
        }
        list(todo, of = Card, is = "the @cards in @Todo") {
            text(title)
            button(start, "Start") {
                enabledWhen("not @full")
            }
        }
        …
    }

    on(click, add) {
        step("add a card with the @draft, trimmed, as @title to @Todo")
        step("clear @draft")
    }

    always {
        see(doing, rows = atMost(3))
    }

    example("the limit") {
        type("A", into = draft)
        click(add)
        …
        see(start, disabled, row = "D")
    }
}
```

A spec is written in [dsl-lang](https://dsl-lang.io), the syntax of Kotlin and nothing more: every
statement is a keyword called with values, and a block if it has parts. One schema,
[`.dsl/intent.json`](.dsl/intent.json), says which keyword may stand where; the compiler checks
against it, and an editor with dsl-lang support completes and checks a spec as you type.

**New here? Start with [`docs/GUIDE.md`](docs/GUIDE.md), Intent by example:** a counter, a
todo list, `always` rules, reusable components and designs, improving someone else's app, an
HTTP API with a contract, layers for CORS and API keys, a screen that talks to the API and
follows other people's changes, and signing in with a key. Every snippet is from a real spec.

What the language covers:

| | |
|---|---|
| Screens | state, derived values, lists of records and of plain values, lists inside list rows, records that refer to each other (`ref(T)`, followed with `'s`), `Maybe(T)` with checked handling, several screens, templates, handlers, private operations that handlers share (`operation(nextPhase) { … }`, `call @nextPhase`), a clock, random values drawn from a type |
| Rules | examples, `always` rules on the screen, sentences over the data, rules over changes (`never goes down`, `only changes from @A to @B`) |
| Looks | a `design`, presentations (`as = table`, `as = sidebar`), `look("…")` in words, styled builds checked in a browser |
| Reuse | bundles, behaviour components (`use(pager, Pager)`), refinement (`extends`, `override`), a registry with computed versions |
| APIs | `profile(api)`, a `contract` block (or a contract of its own file) with a sentence, every answer and every event of each endpoint, `endpoint(name) { … }` bodies with the steps, layers (`std.http.cors`, `std.http.apiKey`, `std.http.secure`), `access` rules the harness enforces and audits, effects that happen once |
| Screens + APIs | `uses(<contract>)`, calls and answers, events from other clients, client layers (`through(std.http.sendKey)`), agreement (`through(std.actions)`) |
| Hosts | jobs without a screen (`profile(job)`), `sizes`, a manifest of what an app uses |

**The language is language 3**: a spec is a file `<name>.intent.dsl`, written in dsl-lang, that
says `language(3)` after its `purpose`. It is the one language the compiler reads: every module
that others use (a component, a layer, a platform, a service) is known by its contract, and
everything behind the contract is its own. Language 2 was replaced, not extended: a spec that says
`language(2)` gets one error, with the forms to change. From here on a spec that checks and passes
its examples keeps doing so, with the same meaning: [`docs/STABILITY.md`](docs/STABILITY.md) is the
promise. How the language got here is in [`docs/CHANGELOG.md`](docs/CHANGELOG.md); the phases below
tell it, and quote sentences and names in the spelling of their time.

- The reference, [`docs/LANGUAGE.md`](docs/LANGUAGE.md): how a spec is written (§10 lists every
  keyword) and what it means (the defaults, the checks, what a sentence may say). It is also the
  compiler's prompt.
- The commands, locking, the registry and the checker's codes: [`docs/TOOLS.md`](docs/TOOLS.md).
- Example specs of increasing difficulty: [`apps/`](apps) (46 screens and jobs) and [`apps/api/`](apps/api) (18 APIs).
- `language.md` is the earlier, broader v0.1 design (in Dutch). This project is its app profile.

## For LLMs: the spec-writing skill

[`skills/intent-spec/SKILL.md`](skills/intent-spec/SKILL.md) teaches an LLM to use Intent well:
interviewing the user, reusing bundles, writing, checking and building, changing an existing
app, tracing from the UI back to the spec, and writing bundles. Claude Code loads it
automatically in this repo (it is linked from `.claude/skills/`). It lives next to the language
reference on purpose: whoever changes the language updates the skill in the same commit.

## Quick start

```sh
npm ci                                              # Node 22+; the compiler's tools (esbuild, tsc, playwright)
npx playwright install chromium                     # the browser the examples and browser tests run in
node compiler/cli.ts doctor                         # is this machine and project ready to build?
node compiler/cli.ts check apps/*.intent.dsl            # syntax + consistency checker (add --json for editors)
node compiler/cli.ts review apps/09-board.intent.dsl    # what does the spec leave to defaults? (1 LLM call)
node compiler/cli.ts expand apps/14-supportdesk.intent.dsl   # the spec exactly as the compiler reads it
node compiler/cli.ts build apps/02-todo.intent.dsl      # → runs/single/02-todo/ts/index.html
node compiler/cli.ts build apps/16-desk-ui.intent.dsl   # builds the desk API (and its layers) first, then the screen
node compiler/cli.ts converge apps/*.intent.dsl --builds 5 --tag my-run
node compiler/cli.ts converge apps/10-helpdesk.intent.dsl --styled --kit --builds 3   # styled, in Chromium
npm test                                            # checker regression, the harness snapshot, Fmt's values
```

Open any build's `index.html` directly in a browser.

A fresh machine needs Node 22 or later, `npm ci` and Playwright's Chromium (above); `intent doctor`
says which of these are missing. Building with an LLM needs a provider: `claude` in the PATH (the
default), or a key in the environment (`intent config`).

`npm link` puts the same commands behind `intent` (the package's `bin` entry); `intent doctor`
says whether this machine and project are ready.

### Configuration

The compiler's options live in the `compiler` block of `intent.project`; the environment and
command-line flags override them (flag > environment > file > default). `intent config` shows
every option and where its value came from.

```
project our-desk

compiler {
  llm claude-cli             # the provider (compiler/providers/); INTENT_LLM, --llm
  model claude-sonnet-5-5    # pinned in intent.lock; INTENT_MODEL, --model
  probeLlm ""                # the twin's probe provider (empty: the same as `llm`); INTENT_PROBE_LLM
  probeModel ""              # the twin's probe model (empty: the same as `model`); INTENT_PROBE_MODEL
  targets ts                 # what `build` makes; services use the targets that can build them
  twin auto                  # auto | always | off
  incremental off            # auto: reuse the previous verified build's clean regions; INTENT_INCREMENTAL
  cleanCheck off             # always: after an incremental build, also build from scratch and compare; INTENT_CLEAN_CHECK
  sessions 24                # random sessions comparing a twin build
  length 20                  # steps per session
  repairs 3                  # a build that fails its checks goes back with the problems (0: stop)
  budget 0                   # stop calling the LLM after this many US dollars (0: no limit)
}
```

`intent.lock` pins the language (`@language 3 sha256:…`, the reference's hash) and the model. A
changed model is a `LOCK` warning for `intent check`, and `intent build` and `intent converge`
refuse until `intent lock` has pinned it again.

Keys never go in a file. The `claude-cli` provider runs the Claude Code CLI with its own sign-in
(`claude login`, or `ANTHROPIC_API_KEY` in the environment). The `anthropic` provider
(`llm anthropic`) calls the Anthropic Messages API directly with `ANTHROPIC_API_KEY`, and `openai`
(`llm openai`) speaks to any OpenAI-compatible `/chat/completions` API (`OPENAI_API_KEY`,
`OPENAI_BASE_URL`). A new provider is a module in `compiler/providers/` and a line in the registry
(`compiler/llm.ts`). The compiler was measured with a second one: DeepSeek through `llm openai`
converged 20-approval, 21-tags and 22-hash 12/12 builds, and counter, board, helpdesk, ticket-pages
and the calculator 19/20 builds — every build that succeeded was 100% the same app and Elm≡TS 100%
(`runs/2026-09-26-11-02-deepseek/`, `runs/2026-09-26-11-03-deepseek-screens/`). The one failure
(the calculator's second Elm build) is DeepSeek not getting that app right after repairs, not a
compiler divergence: the builds that did compile agreed on every screen. Elm was a second target
when these runs were made. These runs are shallower than the
Claude rounds (2 builds per target with 12 sessions each, against 3 builds with 40 sessions at r35), so they show the provider works, not that it converges as well.

## How the harness makes the LLM stable

The idea: **take away every degree of freedom that does not need judgement**, and check
the rest.

```
 .intent.dsl ─► parse + check ─► IR ─► generated per target (deterministic, not LLM):
             (errors with            • domain types, Screen record, Event type
              line:col and           • toNode / fromWire, renderer, test driver
              suggestions)           • Fmt helpers (formatting, parsing, rounding)
                                          │
                     LLM writes only ─────┘  Model, init, update, view  (one module)
                                          │
              compile (tsc) ─────────────► run every example ──► hunt for `always` violations
                     ▲                                               │
                     └──────── repair loop: exact errors fed back ───┘  (max 3 repairs)
                     or the LLM answers "SPEC CONFLICT: <lines>" and the build stops
```

1. **The screen is the contract.** The spec names every observable element. The harness
   generates a typed `Screen` record and an `Event` type from it, so the compiler (tsc)
   rejects any build that shows something else. Rendering is harness code, not LLM code.
2. **Every build is observed the same way.** A build is driven by abstract events and
   observed as a JSON tree of named elements. Builds are therefore comparable step by step,
   whatever their target.
3. **Silence has a default.** Where the spec says nothing (trimming, number formats, list
   order, rounding), §9 of the language decides. The LLM is told to apply it, not to choose.
4. **No home-made numerics.** Formatting, parsing and rounding go through `Fmt`, which is
   written once per target; `tests/fmt.test.ts` holds its values.
5. **Pure calls.** `claude -p` runs with no tools, no settings, no session, a neutral cwd
   and a fixed system prompt. The prompt is the language reference, the generated
   interface and the spec.
6. **Examples and invariants gate every build.** Failures come back as the spec line, the
   message and a screen dump. A contradictory spec gets a `SPEC CONFLICT` error, the way a
   compiler errors on bad source.

## How "the same app" is measured

`converge` builds every spec N times per target, independently, then replays user
sessions on every build and compares the screens after every action. Screens, screens that call an
API, APIs (`profile(api)`) and layers all converge: an API's sessions are random calls from its
contract, a layer's random requests, and all of them compare the answers they get.

- **Blind sessions** are generated from the spec alone, before any build exists.
- **Guided sessions** are explored on a reference build: they only take actions the screen
  offers, and they start from prefixes of the spec's examples, so they reach deep states
  (settled debts, applied discount codes, lost games, long breaks).
- **Invariants** (`always`) are checked after every action of every session.

It reports: builds OK / first-try OK, `always` held, **same app** (the share of sessions
in which all builds agree on every screen), the agreement between targets when there are
several, code similarity, cost, and for every
divergence the action sequence and the differing screens. That sequence is ready to paste
into the spec as an example.

The detector is validated: a planted rounding bug that passes every example was caught
in 20 of 40 sessions.

## Results

Elm was a second target when the rounds in this section and in the phases below were measured.
It is no longer a target: the numbers and the text stay as they were, and "Elm≡TS" and "both
targets" there mean the two targets of that time.

Latest full run (v63, `runs/r63-converge/`): 12 apps × 2 targets × 3 independent builds = 72
builds, 40 sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | Elm | TS | Elm≡TS | Code sim. Elm / TS | Cost |
|---|---|---|---|---|---|---|---|---|---|
| Counter | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 85% / 100% | $1.84 |
| Todo | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 74% / 58% | $2.00 |
| Pomodoro | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 93% / 86% | $1.97 |
| Wordle | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 62% / 60% | $2.12 |
| Expenses | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 40% / 30% | $2.50 |
| Shop | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 54% / 76% | $2.31 |
| Calculator | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 58% / 78% | $2.21 |
| Board | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 43% / 44% | $2.06 |
| Crm | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 69% / 66% | $2.96 |
| Habits | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 65% / 65% | $2.44 |
| Library | 6/6 | 3/6 | 6/6 | 100% | 100% | 100% | 100% | 60% / 58% | $4.40 |
| Reservations | 6/6 | 6/6 | 6/6 | 100% | 100% | 100% | 100% | 49% / 57% | $3.01 |

*Same app* = share of random sessions in which every build showed identical screens after every action.
Three Library Elm builds forgot the clock argument on the first try; the repair fixed each. Code
similarity is only 30–100%: the builds are written differently but behave identically, which is
the point. The run cost $29.82. The first final run (r5, v4: 9 apps × 2 targets × 5 builds) was
90/90 first try and 100% the same app, and the first five rounds (about 200 builds) cost about $21.

What each round taught (all numbers are from `runs/history.jsonl`):

| Round | Change | Finding |
|---|---|---|
| r1 (v1) | baseline, 5 apps | 30/30 builds OK first try, 100% same app. But the builds used **6 different home-made epsilons** for "round up to cents": latent divergence that random sessions did not hit. |
| r2 (v2) | `Fmt.roundTo/roundUpTo/roundDownTo/cents`, rule "never your own rounding"; `table` seed data; `select … from`; `SPEC CONFLICT` escape; 2 harder apps | Every build now rounds through `Fmt`. A wrong example (mine) went from 4 futile repair attempts ($1.36) to one precise error ($0.11). |
| r2 re-test | guided exploration from example prefixes | Blind sessions never reached a single debt settlement in Expenses (75% of actions unavailable). Guided: 0% unavailable, twice as many distinct screens. Still 100% same app. |
| r3 (v3) | calculator (edge-case heavy), casually written board; `on row with "…"`, `Fmt.decimal` | Even the casual spec converged 100%, including states like **"Doing 4/3"**. **Stable is not correct:** a literal compiler turns a vague spec into consistent, unintended behaviour. |
| r4 (v4) | `always` invariants, `intent review` | All 6 board builds refused to compile, each with the same `SPEC CONFLICT` pointing at the missing guard. After a one-line fix: 6/6 OK, invariant held. `review` then found all 5 remaining gaps for $0.07. |
| r5 (v4) | final: 9 apps × 2 targets × 5 builds | 90/90 first try, 100% same app, Elm≡TS 100%. |
| r29 (v29) | 12 apps, control words as structure (`if`, `answer`, `stop`) | 72/72 first try, 100% same app (`runs/r29-converge/`). |
| r35 (v35) | the same 12 apps after stored state, effects and effectively-once calls | 72/72 first try. One ambiguity: a trailing "." in a calculator number (90% same app). A spec fix and 6/6 again (`runs/r35-calculator-fix/`). |
| r63 (v63) | the same 12 apps after typed references, typed operators and `NO_ROW` | see table above |
| v68–v70 | new apps: checklists, order lines, recipes (lists inside rows), dice and cards (random values), the desk API with `access` | every build OK, 100% same app, Elm≡TS 100% where both targets apply (`runs/history.jsonl`). |

## Phase 2: styled apps (the hard part)

In phase 1 the harness owned all rendering, so the LLM only wrote logic. In phase 2 a second
LLM stage writes the **whole UI**: Elm `Html`, or Preact TSX, styled with **Tailwind v4**.
It is checked in real Chromium:

- **DOM contract:** every spec element carries `data-el`, rows carry `data-row`, and options
  carry `data-option`. The harness drives the page with real clicks and typing.
- **Render fidelity:** after every step, the DOM must show exactly what the logic's `Screen` says.
- **Visual sameness:** at `snapshot "…"` checkpoints, screenshots are compared pixel by pixel
  and element boxes are compared (the share of boxes within 8px on every edge). Contact sheets
  are written to `runs/<run>/<app>/sheets/`.

Test apps: `10-helpdesk` (3 pages, sidebar nav, stat cards, filter chips, sort dropdown, a
paged table with badges, an empty state, a drawer with a comment timeline, a dialog with a
segmented control and a toggle, toasts, progress and bar chart, a settings form: about 30
component types) and `11-storefront` (product-card grid, category tabs, cart panel, discount
form, summary lines, toast). They use different designs (comfortable/indigo/large radius and
compact/emerald/small radius).

| Round | Change | Helpdesk boxes within 8px (Elm / TS / Elm↔TS) | Pixels differ Elm↔TS |
|---|---|---|---|
| v5 | LLM writes Tailwind freely; the theme comes from `design` | 93% / 58% / 74% (end states) | 2.3% |
| v6 | `snapshot` checkpoints (incl. drawer, dialog); rule "show only what the spec names" | 72% / 35% / 53% | 2.4% |
| v7 | **Kit**: class recipes per presentation, generated from `design` | 81% / 83% / 85% | 0.8% |
| v8 | layout defaults (spec order, button rows, sidebar footer); `data-el` placement precise | 98% / 73% / 85% | 0.7% |
| v9 | card composition rules; components with a base presentation (`component X as card`) | **99% / 97% / 98%** | **0.1%** |

Storefront at v9: 90% / 92% / 91%, pixels differ 0.1%. At every round all builds behaved
100% the same and every page matched its logic. In the last two rounds all builds passed on
the first attempt.

What moved the numbers, in order of effect:
1. **A design system generated from the spec (the Kit)** gave one shared scale for spacing,
   type and colour. It is the biggest lever. Without it every build invents its own scale.
2. **Defaults for silence in layout:** order, button rows, what a `card` does with a table,
   where a sidebar footer goes. Each one came from a concrete divergence in the report.
3. **Typed components** (`component StatCard as card "…"`): a look sentence then only
   describes a *difference* from a known presentation.
4. **A precise measurement contract** (which element carries `data-el`). Part of the "variance"
   was the measurement, not the look.

A harness bug is worth recording. The Kit had a recipe named `main`, which Elm reserves.
The Elm builds "repaired" the compile error by silently not using the Kit, and their numbers
dropped. The pipeline showed the drop, and counting Kit references per build explained it.

## Phase 3: reuse — bundles, behaviour components, lockfile, source map

Specs can now reuse specs. A **bundle** (`lib/std/list.intent.dsl`, starting with `bundle(std.list)`)
holds records, choices, components and a design. An app pulls it in with `import(std.list)`.

```
component(Pager, "The page info on the left; the previous and next buttons on the right.", of = T, as = footer) {
    contract {
        param(items, List(T), "the list to show one page at a time: a state or derived list")
        param(size, Int, "how many rows a page has", default = 5)
        provides(visible, List(T), "the items on the page that is shown")
        operation(goTo, "shows that page, or the last page when there are fewer") {
            param(page, Int)
        }
        screen {
            text(pageInfo)
            button(next)
        }
    }
    state {
        has(page, Int, 1)
    }
    derive {
        let(pageCount, "the number of @items divided by @size, rounded up, but at least 1")
        let(current, "the smaller of @page and @pageCount")
        let(visible, "the @items from position (@current - 1) × @size + 1 on, at most @size of them")
    }
    screen {
        text(pageInfo, "Page {current} of {pageCount}")
        button(next, "Next", as = secondary) {
            enabledWhen("@current is below @pageCount")
        }
    }
    operation(goTo) {
        step("set @page to the given @page")
    }
    on(click, next) {
        step("set @page to @current + 1")
    }
}
```

An app uses it with `use(pager, Pager)` and bindings in its block (`set(items, sorted)`). A behaviour
component is known by its `contract` block, and nothing outside it reaches past the contract: the app
reads `@pager.visible`, asks `call @pager.goTo with page = 1`, and its examples drive the elements the
contract lists; `@pager.page` is a `SEALED` error. The compiler expands this deterministically: names
become `pager.next`, `pager.page`, a call becomes the operation's steps, and the DOM gets
`data-el="pager.next"`.

A component proves itself in its contract: after the ports, `always { see(visible, rows = atMost(size)) }`
and examples that name only the ports and the listed elements (`given(items, listOf(1, 2, 3))`,
`call(goTo, page = 1)`, `see(visible, listOf(1, 2))`, `click(next)`). The compiler writes the host
app they run in (`intent expand lib/std/list.intent.dsl --host Pager` prints it; `intent build
lib/std/list.intent.dsl` builds and verifies it), and every failure leads back to the example's own
line in the bundle.

A contract can stand in a file of its own, so that a second library can take a component's place.
`lib/std/pager.intent.dsl` is `contract(std.pager, of = T) { … }`: the lines above that a `contract`
block holds, with its `always` check and its six examples. The `Pager` of `std.list` says
`implements(std.pager)` as its first line and holds only its body; `lib/ui/paging.intent.dsl`
(`ui.paging`) holds a second `Pager` that implements the same contract with another body (the
position of the first row shown, and previous, the page info and next in one row). An app changes
`import(std.list)` to `import(ui.paging)` and nothing else. `tests/swap.test.ts` proves it without a
model; with one, both hosts build and verify:

```
node compiler/cli.ts build lib/std/list.intent.dsl --out /tmp/pager-std-list
node compiler/cli.ts build lib/ui/paging.intent.dsl --out /tmp/pager-ui-paging
```

`intent show std.list` (a bundle's name, or a file) prints what a module is to its user: its contract,
never its body. For an app it prints its contract, what it uses, and the data it starts with.

- `intent.lock` pins every bundle by content hash. A bundle that changes without being re-locked
  fails the check.
- `intent expand` prints the canonical, expanded spec. The LLM always reads this form, with the
  origin of each line (`# from lib/std/list.intent.dsl:13`). End-of-line comments are kept as notes.
- Each build writes `sourcemap.json`: every element, handler, state field and derived value →
  spec file:line, plus the component instance and bundle when it came from one. Pointing at a
  button in the app leads to the spec line that made it.
- Bundles in `lib/`: `std.list` (Pager, with a demo app that proves it), `std.feedback`
  (Toast), `ui.admin` (design system: design, StatCard, EmptyState) and `support.tickets`
  (the ticket domain with its badges).

Results (styled, 3 builds per target):

| App | Built on | Same app | Boxes within 8px Elm / TS / Elm↔TS | Pixels differ |
|---|---|---|---|---|
| Helpdesk (rewritten) | ui.admin, std.list, std.feedback, support.tickets | 100% | 96% / 94% / 96% | 0.2% |
| CRM (new, untuned) | ui.admin, std.list, std.feedback | 100% | 74% / 72% / 81% | 0.3% |
| CRM after one language fix | the same | 100% | **100% / 98% / 99%** | **0.0%** |

The CRM was the first app written after the styling work, so it is a held-out test for looks.
Almost all of its divergence was one undefined thing: how wide a `search` field is and whether
its label shows. That became a language rule (v10), not a CRM fix. One TS build per CRM run also
needed a repair: the Toast's empty section was not rendered. The contract now says an empty
section may be left out. That code was re-checked afterwards and passes.

### Held-out test: specs by independent authors

Two authors (fresh agents) wrote specs from a plain description, knowing only the reference
and `lib/`: a workshop sign-up app with a waiting list, and a warehouse inventory. Neither was
tuned for; both reuse `ui.admin`, `std.list` and `std.feedback`.

| App | Builds OK first try | Same app (Elm / TS / Elm≡TS) | Page = logic | Local layout (Elm / TS / Elm↔TS) | Pixels differ |
|---|---|---|---|---|---|
| Workshops | 6/6 | 100% / 100% / 100% | 6/6 | 40% / 43% / 49% | 1.3–1.7% |
| Inventory | 6/6 | 100% / 100% / 100% | 6/6 | 48% / 95% / 64% | 0.5–2.7% |

- **Behaviour generalises:** every build of both apps is the same app. The first report said
  otherwise (70% same app, the page matching its logic in 1 of 12 builds). Both causes were
  harness bugs: the browser driver sent an empty value for "choose option N", and the page
  comparison did not collapse whitespace the way HTML does. Both are fixed, and the builds
  were re-measured without rebuilding.
- **Looks generalise less.** By eye the contact sheets are nearly identical: same layout, same
  components. The box metrics count small padding differences inside cards, which cascade.
  A "local layout" metric (position relative to the parent) was added next to the absolute
  one; it is fairer but not perfect. The gap with tuned apps (87–99%) is real: more Kit
  recipes and layout defaults are needed before new specs converge as tightly.
- **The authors' feedback became v11:** reserved names listed and narrowed
  (`Event` is free; the generated type is now `Msg`), `visible when` on `use`, `as` on its own
  line, handler idioms (`and stop`, `otherwise`, `its`), a Pager that never shows a page past
  the end, and the module system documented in the reference (they had to learn it from a
  demo app).

### Second held-out round (after v11/v12)

Two new authors wrote a restaurant reservations app and a library loans app from the
v12 reference and skill.

| App | First try | Same app | Page = logic | Local layout (Elm / TS / Elm↔TS) | Pixels differ |
|---|---|---|---|---|---|
| Reservations | 6/6 | 100% | 6/6 | 86% / 97% / 87% | 1.6–2.0% |
| Library | 6/6 | 100% | 6/6 | 59% / 56% / 63% | 0.8–1.0% |

The first measurement said 0% same app for both. The cause was one language silence: how a
dropdown shows "nothing chosen". Some builds rendered an empty placeholder option, others did
not. The language now says `""` is a placeholder, never an option, and observations normalise
it. Looks on new specs improved (Reservations 82–97%, against 40–64% in the first round), but
still vary per spec.

### Third held-out round (v63)

Two new authors wrote an expense approvals screen and a parcel lockers API from the reference
alone (`apps/held-out-3/`, `runs/r63-held-out-3/`).

| App | First try | Same app | Elm≡TS |
|---|---|---|---|
| Expense approvals | 6/6 | 100% | 100% |
| Parcel lockers (api, TypeScript only) | 3/3 | 100% | – |

Behaviour held. What the authors could not say became language: typed conditions (v64), rules
over changes (v67: the approvals wanted "an approved expense never changes"), random codes (v69: the
lockers made a pickup code from the digits of a hash) and access rules (v70: the approvals promised
"a manager approves", which only prose could say).

## Phase 4: refinement — improving someone else's app

A spec can `extends` a published app and name its changes: `override`, `add to … after …`,
`drop` (v13, §4e). Test: the bundled helpdesk was published as
`lib/support/helpdesk.intent.dsl`, and `apps/14-supportdesk.intent.dsl` refines it. It gets a
different title, triages by priority by default, and adds an SLA note.

- **The base's proofs run on the child.** The first version of the child changed the default
  sort and dropped only the example it knowingly broke. The compiler refused before writing
  code: *"sorting defaults to ByPriority …, so row 1 of page 2 is "#7", but the "paging"
  example expects "#3""*. With two more explicit drops and two new examples, it built first
  try on both targets (9/9 examples).
- **The checker warns statically** (`OVERRIDES_PROOF`) when a base example checks something
  the child changed.
- **The base is pinned with a fingerprint per overridden part.** In a test, a base change to
  the overridden title raised `BASE_CHANGED` on exactly that override line. A base change
  elsewhere asked only for the normal lock review.

## Phase 5: twin compilation, dependencies and a registry

**`intent build` compiles twice.** Compiler A builds the spec the obvious way. Compiler B is a
*probe*: it follows every sentence, example and default, but wherever the spec still leaves a
choice it deliberately takes a different reasonable reading. If the two apps behave
differently, the spec is ambiguous. The build stops and explains, per spec line, what compiler
A and compiler B read, and the sentence or example to add. Two *identical* compilers were not
enough: on a deliberately vague word counter they agreed, because the same model reads the same
way. The probe found three open questions (what separates words, punctuation at the edges,
apostrophes and decimal points inside a word). Because the probe can come from *another vendor*
(`probeLlm`/`probeModel`, `INTENT_PROBE_LLM`), the two readings need not share a model's blind
spots. A twin-verified build is cached by the canonical
spec plus the pinned compiler (language reference, model, and a digest of the harness: generators,
prompts, drivers and runtime files), so building an unchanged spec again is instant and free,
and a harness change builds anew.

**Incremental builds** (`incremental auto`, off by default). Every build writes the spec's units
(records, state, derived values, elements, handlers, …) and their dependencies to `units.json`. With
`incremental auto` the compiler also marks the code each derived value and handler produced (`//
@spec on click up` … `// @end`), checks the marks like it checks examples, and on an edit rewrites
only the units the spec changed — keeping every other region, and everything outside the regions,
byte-identical or else compiling from scratch. Measured on a small app: changing one handler rebuilt
with `reusing the previous build's clean regions (2 kept, 1 rewritten)`. With `cleanCheck always` the
same spec is also built from scratch after an incremental build and the two are compared on the
twin's sessions, so a build the code's history decided cannot slip through. A and B each keep their
own previous code, so after a spec fix both resume from their own clean regions instead of building
again. `docs/design/incremental.md`.

**Dependencies:** `intent.project` lists a registry and requirements. `intent install` resolves
them with minimal version selection, downloads into `.intent/deps/` and pins versions and
hashes in `intent.lock`. `intent publish` computes the version from the bundle's names, its
record field types, a contract's endpoints, events and choice wire names, its `always` and change
rules, and its demo's examples: removing or changing any of them is a major version. For a
component the names are its contract's: what is behind the contract may change in a patch. Every
published version says the language it is written in, and a version in another language than the
compiler reads is never picked: the versions published in language 2 stay in the registry, and a
requirement that only they satisfy is one error that names the newest version in language 3.
`examples/consumer/` depends only on the published helpdesk (`support.helpdesk 2.0`, which pulls in
five more bundles) and refines it, with no local `lib/`; `tests/registry.test.ts` installs and checks
it. `registry/` is a sample registry.

## Phase 6: APIs, contracts, layers, and screens that call them

**The api profile** (v17) builds HTTP services from the same kind of spec: endpoints with
steps, examples that `call` and `see` answers. The harness owns the router, input validation and
error messages; the LLM writes only handlers. **Contracts** (v18) say what goes over the wire,
in the spirit of Wirespec: every status an endpoint may answer, with its body type. The checker,
the typed handlers and a run-time check on every answer in every test hold implementations to
it. **Refined types** (v19, `type Email = Text matching /…/`) get generated checks on every target.

**Screens call APIs through contracts** (v20). `uses support.ticketsApi as tickets` plus, for its
examples, the service that answers it (`examplesWith { wire(tickets, "apps/api/tickets-api.intent.dsl") }`
now); handlers `call tickets.createTicket with …`, and
`on answer tickets.createTicket` handles the typed answer. The harness generates the call and
answer types (with JSON decoders for Elm), performs calls with `fetch` in the browser, and in
tests answers them from the **real provider build**, not mocks. After each step the calls are
answered until nothing is pending, so the observed screen is settled and the same in every
build. The call log is part of the observation, so two builds that call differently count as
different apps. First run of `apps/15-tickets-ui.intent.dsl`: the provider and the screen built on
the first attempt in Elm and TypeScript, both twin-verified (24 sessions each), and 60 of 60
sessions identical across the two targets (801 steps made calls).

**Events** (v22) keep screens up to date with changes made elsewhere. A contract declares
`event ticketCreated: Ticket`, the service's steps `publish` it, and a screen handles it with
`on event tickets.ticketCreated`. A screen's example can let *another client* call the provider
(`call tickets.createTicket with …`) and check that the screen follows. In the browser, events
arrive over Server-Sent Events. `apps/15-tickets-ui.intent.dsl` now keeps its list up to date from
events. It built on the first attempt in Elm and TypeScript, twin-verified, and 60 of 60 random
sessions (with 286 calls by another client) were identical across the two targets. In
Chromium, a second page showed a ticket added in the first.

**Choices as structure** (v29): `if <condition> { … } else if … { … } else { … }`, `answer …`
(ends an endpoint) and `stop` (ends a handler) are language; the conditions and steps stay
prose. The checker reports steps that can never run and endpoints that do not answer on every
path. All specs moved over; todo, shop, pomodoro, library (a held-out author's), both API
screens with their APIs and layers, and the notices API rebuilt on the first attempt with it,
twin-verified.

**Time** (v28): `Date` and `DateTime`, `@today` and `@now` in sentences, and a clock the tests
control: every example starts at `examples start at …`, and `wait 1d` moves it on. Services get
recurring work (`every 1m { … }`). Date arithmetic is in the standard helpers, identical in Elm
and TypeScript (checked by the parity test, including leap years and dates before 1970).
`apps/17-habits.intent.dsl` (streaks per day) and `apps/api/notices-api.intent.dsl` (notices that expire,
at most three an hour) built on the first attempt and twin-verified; the habits screen is the
same in Elm and TypeScript in 60 of 60 random sessions with 286 waits.

**Platform functions** (v37). Work that needs no judgement but can't be written well in sentences
(a hash, running the checker) is declared in a `platform` file and implemented by the
installation, never the compiler: `std.crypto.sha256` (checked against the standard's vectors and
against Node on 501 inputs) and `intent.tools.check`. `apps/api/specs-api.intent.dsl` stores specs
that pass the checker with the digest it computed itself; it built first try, twin-verified,
and its server runs on its own, with the checker bundled in. Since v44 a **screen** can use a pure
platform too, in both targets: `apps/22-hash.intent.dsl` shows the `@sha256` of what the user types, and
the Elm implementation is checked against the TypeScript one by a parity test.

**Several screens** (v36, v48). `screen ticket "/tickets/{id}" { path id: Int … }`, `go to @ticket with
@id = …`, `go back` and `on open ticket`. The harness owns where the app is: a generated `Route`, the
address after `#` in the browser (with the back button), and a history the test driver keeps for
every target. Since v48 a name is unique within a screen and two screens may reuse one (`back` on
both), with the one handler serving both (`apps/23-tabs.intent.dsl`). `apps/19-ticket-pages.intent.dsl`
built on the first attempt in Elm and TypeScript,
twin-verified, and converge found Elm and TypeScript the same app in every session. The first
TypeScript build showed a gap in the interface (`update` did not get the route; the repaired code
copied it into the model): fixed in the harness, and it builds first time since. A handwritten
Elm app and the LLM's TypeScript app behaved identically in 40 of 40 random sessions, which checks
the two targets' routing against each other. Converge at v35 on the 12 measured apps: 72/72 first
try; it found one ambiguity in the calculator spec (a trailing "." in a number), now fixed.

**Checked rules and stored state** (v31, v32). A sentence in `always` (`- no two @dones have the
same @habit and the same @day`) is compiled once per spec by a separate stage and checked on
the app's data after every step; a planted bug (a habit done tomorrow) was caught at its line.
Since v38 the stage also compiles a second, independent reading (a probe), and the driver compares
the two on the app's data: a disagreement stops the build and names the sentence, instead of
trusting one reading. The stage is keyed by what the checks depend on (the sentences, the derived
values, the data shape and the platforms), so changing an example, screen or handler reuses it and
skips its LLM calls — the first step of `docs/design/incremental.md`. The generated app code is
cached separately, without its examples, so a build whose only change is an example copies the
previous code and runs the new examples with **no LLM calls at all**. A
state field marked `stored` survives a restart: in the browser's local storage, or in a data file
on the server. `restart` in an example starts the app again, random sessions restart now and
then, and after every restart the harness checks that the stored fields came back unchanged.
Habits and the tickets API built on the first attempt with it, twin-verified. A `restore` that
drops a row was caught by the examples and by random sessions. In Chromium the habits survived a
reload in both targets, the Elm build read what the TypeScript build had saved, and unreadable
saved data fell back to the spec's defaults (in the first TypeScript run it did not; the saved
data is now checked against the spec's types). Saved data from an older version of a spec is
migrated rather than reset: a removed field is dropped, a new `T or nothing` field becomes
nothing, a new list an empty list, and only a stored field that cannot be migrated keeps the
spec's default (`runtime/ts/api.ts migrate`, `tests/migrate.test.ts`). The tickets server kept a
new ticket across a restart, and the next id continued.

**Effects** (v33). A contract says which endpoints reach outside the system and what takes them
back: `effect external` and `undone by refund with id = @charge.body.id`. The design for the
harness's part (`docs/design/effects.md`) follows the practice of Stripe, the IETF
Idempotency-Key draft, AWS, sagas and Temporal. `lib/pay` and `apps/api/payments-api.intent.dsl`
use it. The first build showed a trap in the runtime (`answer(204)` took its body type from the
surrounding answers, and both compilers stumbled on it the same way); after the fix both built on
the first attempt, twin-verified.

**Effectively once** (v34). A service recognises a repeated request by its idempotency key and
answers it again without running the endpoint twice (following the IETF draft and Stripe: 422 for
the same key with another request, 400 without a key on an `effect external` endpoint, keys kept
24 hours with the stored state). Screens send a key with every call and send it again when the
answer is lost, on a 5xx or a 429, up to three attempts; an external call that still has no
answer is `unknown`, not failed. `steer pay lose answer` in an example makes the way to the api
go wrong, and random sessions do it too; since v50 the same `steer` also injects `slow` (a retry
while the first still runs), `restart after effect` (the service restarts with its keys kept) and
`expire keys` (a late retry after the keys expired). `apps/18-checkout.intent.dsl` proves that a lost
answer does not charge twice. It and its payments API built on the first attempt, twin-verified. With
the provider's replay switched off, that example failed at its line (charge 2 instead of 1).
The tickets and desk screens and the notices and desk APIs rebuilt twin-verified with faults and
duplicate requests in their random sessions.

**Durable outbox.** A screen writes a call to an outbox with its key before it goes out and clears
it when the answer arrives (in both targets' browser entries, `runtime/ts/outbox.ts`), so a page
reload sends an unanswered call again with the same key instead of losing it or making a new one.
`tests/outbox.test.ts` covers the store, and the generated entries are compiled for both targets.

**Agreement** (v40–v45). `through std.actions { agree = permissions  rejected = rejected  stop = stopped }`
gates a screen's calls: an `effect external` endpoint goes out only when a `Permission` in
`permissions` covers it — the endpoint, `count` calls per `per` minutes, the most each may amount to
(`upTo`), and `approver`. With no covering permission the call is **held for approval** — the
service never sees it yet, and the screen can show it is waiting; Approve adds a permission and the
harness sends the held call with its original key, Reject drops it, and none goes out while
`stopped` is on. With `fourEyes` on, a permission the `requester` granted themselves does not count.
`apps/20-approval.intent.dsl` proves held → approved (a one-time permission), held → rejected, the stop,
a lost answer on the approved call, and a restart, on both targets (6/6 examples, 25/25 sessions
identical); `tests/gate.test.ts` covers the gate's decisions and bounds.

**Undo** (v38). A screen takes an effect back with `undo @pay.charge`: it keeps the original
answer in state (`charge: Charge or nothing`), and the harness calls the contract's `undone by`
endpoint with the arguments bound from that answer, through the effectively-once path with its
own key. `apps/18-checkout.intent.dsl` gained a Refund button and a `on answer pay.refund` handler,
and proves on both targets that a lost answer refunds once. Checker errors point at an `undo`
whose endpoint has no `undone by`, and the undo's answer is required to be handled. When the
provider's replay was switched off, the lost-answer example failed at its line (409, "Already
refunded"); with a planted wrong refund id it failed too ("No such charge"). Both targets built
twin-verified with 6/6 examples, and a direct comparison of the two builds agreed on every screen
in 25 sessions (this also fixed the Elm error message for a status the contract does not declare,
which had differed from TypeScript's).

**Loops** (v39). Running steps once per row is structure, not prose: `for each @notice in @notices
where @notice.expiresAt is at or before @now { … }` in a handler, an endpoint or an `every` block.
The loop's name and its record's fields are in scope inside it; an empty list runs the block no
times. `apps/api/notices-api.intent.dsl` replaced its one long sentence ("every notice whose … is
removed …, and for each one publish …") with the form and built twin-verified, 4/4 examples; the
generated service builds a keep-list instead of removing while reading.

**Client layers** (v23) let a screen call a key-protected API. `through std.http.sendKey`
under `uses`, with `key = apiKey` bound to the screen's state, adds the key to every call and
to the event stream. The layer is a verified spec of its own, run by the runtime for both
targets. `apps/16-desk-ui.intent.dsl` signs in to the desk API, shows the agent's tickets, and
follows changes made in another tab. Before signing in, the provider's key layer refuses the
screen's event stream, in tests as in the browser. The contract declares
`every endpoint answers 401 Problem`, so a wrong key shows the service's message. Each api
has its own address in the browser (the page's `<meta name="intent-api" content="desk=…">`, never the page's URL), because hosting is deployment, not intent.

**Layers** are the parts of an HTTP service nobody wants to think through again:
`std.http.secure` (safe headers), `std.http.cors` (which web pages may call) and
`std.http.apiKey` (who calls; provides `caller` to every endpoint). Each is a spec of its own
with a `contract` block (its params and what it provides, each with a sentence) and examples,
compiled once, twin-verified and cached. An api runs behind one with
`behind(cors, std.http.cors) { set(origins, "https://desk.example") }`, which binds its params, and
the verified module is copied in, not recompiled. `apps/api/desk-api.intent.dsl` runs behind all
three, and what an agent may do is its `access` block's to say, by the caller the key layer
provides. How the layers were first built and measured is in
[`docs/CHANGELOG.md`](docs/CHANGELOG.md), at v21.

## Phase 7: toward language 1 (v59–v73)

Two reviews (v59 of v38–v58, v73 before the freeze) cut the language to one spelling per form.
What came in:

- **Typed references** (v49, reworked in v59; followed since v66). `ticket: ref Ticket` holds the
  key of another record (its field marked `key`, or `id`); `its @ticket's @subject` follows it.
  `T or nothing` works like Kotlin's `T?`: using it where a `T` is needed is a `NOTHING` error,
  unless a guard or `…, or X when there is none` handles it. The common phrases and operators are
  typed (v61, v62; `intent check --typed` shows what is left to judgement), and "that ticket" must
  name a row introduced before it (`NO_ROW`, v63).
- **Quality rule sets** (v63). Hints about completeness and style (`UNPROVEN`, `UNCHECKED`,
  `SPELLING`, …) live apart from the compiler's checks, in `std.quality`
  (`compiler/quality/std.ts`, run by `compiler/quality.ts`), or a team's own module; the level of
  each rule is set in `intent.project`'s `quality` block.
- **From a real host** (v60, OurOS): a manifest per api (`uses x as y only …`), `profile job` (an
  app without a screen, `job.mjs`), `sizes`, wire names for choice values, bounded `Text`.
- **Rules over changes** (v67): `… never changes`, `… never goes down`, `an @Expense's @status only
  changes from @Pending to @Approved or @Rejected`, `an @Expense is never removed`, checked by the
  harness itself after every step, with no LLM.
- **Lists inside list rows** (v68): a task with its own checklist, an order with its lines.
- **Random values** (v69): drawn from a type that lists its values (a choice, `Int from 1 to 6`,
  `Text of 6 digits`), by the harness, never the build; examples `steer` them.
- **Access control** (v70): an api's `access` block says who may call which endpoint and hear
  which event. The harness enforces it before the endpoint runs (deny by default), refuses with 403
  and the rule's message, and writes an audit line per decision. `intent mutate` drops each rule
  in turn and names the rules no example misses. An api whose key layer says who calls but that
  has no `access` block is `NO_ACCESS`, an error.
- **Security and robustness** (v71, v72): an independent review of the compiler, harness and
  runtime closed access and key holes; fuzzed and mutated specs no longer crash or hang the checker
  or the printer.
- **Tools apart** (v73): the reference says only what the language is (106 KB as a prompt); the
  commands, locking and the checker's codes moved to [`docs/TOOLS.md`](docs/TOOLS.md).

**Language 1** stamped v73 as the first stable version; language 2 was that language, written in
dsl-lang; language 3 replaced it (see the top of this file and
[`docs/STABILITY.md`](docs/STABILITY.md)). The final measurements on language 1:

| Round | Result |
|---|---|
| Converge, the r63 set (12 apps, 3 builds per target, 40 sessions; `runs/r1-converge/`) | 72/72 builds, 70/72 first try, 100% same app, Elm≡TS 100% |
| Converge, every other spec (43, one build per target, two for services; `runs/r1-all/`) | 86/86 builds, 100% same app, Elm≡TS 100% after one fix (Elm read some call answers differently; `tests/answers-parity.test.ts`) |
| Planted bugs (`runs/r1-planted/`) | 9 bugs in 8 apps (examples, `always`, change rules, draws, nested rows, references) and every access rule on 4 apis: all caught |
| Second provider, DeepSeek (`runs/r1-deepseek/`) | 22/22 builds, 20/22 first try, 100% same app |
| Held-out round 4, three new authors (`runs/r1-held-out-4/`) | todo grown in 8 small requests, a chores app and a clinic booking app; after the fixes they found, every spec builds and converges 100% the same (chores and clinic 4/4 first try) |

Round 4's authors found a harness bug (a screen could not be tested against an api that draws),
nine checker bugs and a set of reference gaps; they are fixed in language 1 (see the changelog),
and the larger wishes are candidates for a later version.

**Reviews** (`docs/reviews/`): the language review at v10 (`language-review.md`, the source of the
structured grammar, references, invariants and versioned bundles), openouros as a real app at v21
(`openouros.md`, specs in `runs/openouros/`), what makes a modern language good at v29
(`modern-languages.md`), why Intent has its own contracts instead of Wirespec (`wirespec.md`), and a
fixed scorecard (`scorecard.md`) scored by independent reviewers: 70.4 at v26, 74.0 at v29 and 78.4
at v36 (`scores/`).

## Layout

```
docs/LANGUAGE.md      the reference: how a spec is written (dsl-lang, `*.intent.dsl`) and what it means (also sent to the LLM)
.dsl/intent.json      the schema of the language (dsl-lang's; made by `intent schema --write`)
docs/TOOLS.md         commands, locking, the registry, the checker's codes
docs/STABILITY.md     what the language promises
docs/CHANGELOG.md     how the language got here (v1–v73, languages 1, 2 and 3) and the next candidates
apps/*.intent.dsl     example specs, easy → hard
compiler/
  parse.ts            parser + checker (syntax checker, lints)
  gen.ts              deterministic codegen: the door to the targets
  targets/            one module per target language, behind one interface (target.ts):
    ts.ts               generated interface, entries, prompt rules, toolchain, test session
    ts-service.ts       TypeScript services: the api profile and layers (router, server, client)
    shared.ts           what every target shares (folders, naming, events, data, layers)
    index.ts            the targets there are
  prompt.ts           the compiler prompt (language-neutral; each target adds its own part)
  llm.ts              the LLM as a provider module (INTENT_LLM, INTENT_MODEL)
  providers/          one module per LLM provider: claude-cli.ts, anthropic.ts, openai.ts
  tools.ts            the toolchains (tsc, esbuild), from the installation
  build.ts            one build: scaffold → LLM → compile → examples → invariants, repair loop
  exec.ts             runs examples / sessions against a build (a TS bundle)
  fuzz.ts             blind + guided sessions, divergence analysis
  converge.ts         the multi-build pipeline and report
  review.ts           pre-build ambiguity review
  styled.ts, kit.ts   styled profile: theme from `design`, the Kit, entry points
  look.ts             stage 2: the LLM writes the Look; checked in the browser
  browser.ts          Playwright driver: DOM contract, fidelity, screenshots, boxes
  visual.ts           pixel diff, box agreement, contact sheets
  dsl/                the language as written: the grammar (schema.ts), the parser from `@flock/dsl-lang` plus
                      the schema check (syntax.ts), each statement, line for line, to the compiler's internal
                      representation (lower.ts), and the printer's step back to dsl-lang (raise.ts)
  load.ts             imports, bundles, intent.lock, source map
  expand.ts           instantiating behaviour components (`use(x, Component)`)
  print.ts            canonical printer (`intent expand`): what the LLM reads
  show.ts             `intent show`: a module's contract, never its body
  twin.ts             `intent build`: twin compilation, the build cache, providers first
  api.ts              api profile: the test driver (examples, random requests, restarts)
  calls.ts            screens that call APIs: endpoints, events, client layers (targets write the types)
  layer.ts            layers: binding params, the driver around a stub app, random requests
  quality.ts          quality rule sets (`std.quality` in quality/std.ts), apart from the checks
  changes.ts          rules over changes (`never goes down`, `only changes from`), checked by the harness
  draws.ts            random values: the draw forms, where they are, their checks
  access.ts           an api's `access` block: the rule grammar, its checks, the plan the harness enforces
  mutate.ts           `intent mutate`: each access rule dropped, on existing builds; which ones no example misses
  registry.ts         `intent install` / `intent publish`
lib/                  bundles, contracts and layers: std.*, std.http.*, ui.admin, support.*, pay, …
runtime/ts            Ui (renderer, node model), Fmt and the other helpers a build links
tests/                checker regression, Fmt's values, the harness snapshot, doc snippets
runs/                 build outputs and reports (history.jsonl is kept)
```

## Limits and next steps

- Phase 1 apps (unstyled) have no layout control; phase 2 adds presentations such as
  `grid`, `row` and `sidebar`, but sizes are still words in `look`.
- The Kit's drawer has no backdrop and overlaps the page: consistent in every build, but a
  design flaw. Stable is not the same as good.
- Chance is uniform draws from types that list their values (v69): weights and other
  distributions are not in the language yet. As with HTTP calls (v20) and stored state (v32), the
  harness owns the effect, and the spec names it.
- Styled builds of screens that make calls are not in the harness yet.
- Behaviour sentences are natural language. Stability comes from the typed interface,
  the defaults, the examples and the invariants, not from a formal semantics. The
  pipeline measures what that buys, and so far it buys a lot.
- `always` holds `see` checks on the screen, rules over changes (read by the harness itself) and
  sentences over the data (v31). Those sentences are compiled by a separate stage, twice (a probe
  reading), so a check is only as right as its reading of the sentence; it is shared by every
  build, never written by the app's own compiler.
- Incremental builds (rebuild only what changed) are off by default. Measured on four apps, 10 of 10
  recorded edits kept a verified build (`runs/incremental-edits.md`), but on a larger app the model
  did not mark every handler and the build fell back to a full one. Every result above is from scratch.
- What may come next, as an addition to language 3 or in a next edition, is in [`docs/CHANGELOG.md`](docs/CHANGELOG.md),
  "Next candidates": a terminal renderer of the same screens, trees and a third level of rows, access
  beyond v1 (field-level access, tenants, bearer tokens) and weighted draws.
