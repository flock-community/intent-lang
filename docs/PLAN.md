# Working plan

Where the work stands (2026-09-28, language 1) and what comes next, in order. Each step: build,
verify (examples, twin build, harness snapshot, `npm test`, a planted bug where it applies), update
`docs/LANGUAGE.md` (or `docs/TOOLS.md` for tooling) + `docs/CHANGELOG.md`,
`skills/intent-spec/SKILL.md`, README, then commit and push. From language 1 on, a change keeps the
promise in `docs/STABILITY.md`: a `1.x` release only adds, and a breaking change waits for an
edition (`language 2`) with an `intent fix` rewrite.

## State

- Language 1: v73 stamped as the first stable version (`docs/STABILITY.md`). Pre-1 lines
  (`language vNN`) read as `language 1` with a `LANGUAGE` warning that `intent fix`
  rewrites; a spec without the line means `language 1`. **In progress:** a final converge round on
  language 1.
- Last full Claude converge: v63, the same 12 apps, 72/72 builds, 100% the same app on
  both targets, 69/72 first try (three Library Elm builds forgot the clock argument; the repair
  fixed each) (`runs/r63-converge/`). Third held-out round (v63, two new authors from the reference
  alone): expense approvals 6/6 and parcel lockers 3/3 first try, 100% the same app
  (`runs/r63-held-out-3/`). Previous: v35, 72/72 first try (`runs/r35-converge/`). The v68–v70
  features were measured on their own apps (checklists, order lines, recipes, dice and cards, the
  desk API with `access`): every build OK, 100% the same app (`runs/history.jsonl`).
  Independent score at v36: 78.4 (`docs/reviews/scores/v36.md`). The language also converged under
  DeepSeek through the OpenAI-compatible provider (v45): every build that succeeded was 100% the
  same app and Elm≡TS 100% (`runs/2026-09-26-11-0*-deepseek*/`).
- `npm test` includes the harness snapshot (`tests/harness/`): refactors must leave it unchanged;
  deliberate changes `--update` and review the diff.
- Targets and providers are modules (`compiler/targets/`, `compiler/providers/`); options in
  `intent.project` `compiler { … }` (`intent config`).

## Done: undo (effects phase 3, `docs/design/effects.md`)

v38: `undo @pay.charge` in a handler calls the `undone by` endpoint with its arguments from the
original call's answer, through the effectively-once path with its own key. Elm and TypeScript both
generate the call (`PayChargeUndo { answer }` / `{ undo: "pay.charge", answer }`). Proven by
`apps/18-checkout.intent.dsl`'s Refund button: 6/6 examples on both targets, twin-verified; a lost
answer refunds once (the retry replays; with replay off the example fails 409 "Already refunded");
a planted wrong refund id fails "No such charge"; Elm≡TS on every screen in 25 sessions. The
Elm error message for an undeclared status now matches TypeScript's.

## Then, in order

1. **Agreement** (`std.actions`, effects design): ~~the gate, pending / approve / reject, permissions
   with count / period / amount, a durable held box, and four eyes~~ done (v40–v45; unit-tested in
   `tests/gate.test.ts`; `apps/20-approval.intent.dsl`, both targets, 6/6 examples, 25/25 identical).
2. **Durable outbox**: ~~a pending call and its key survive a restart~~ done (`runtime/ts/outbox.ts`:
   a call is written with its key before it goes out, cleared on the answer, and re-sent after a
   reload with the same key; wired into both targets' browser entries, tested in
   `tests/outbox.test.ts`); ~~the faults `slow`, `restart after effect`, `expire keys`~~ done (v50:
   the client sends the same key again on a 409 `idempotent-in-progress`, and the three faults join
   `steer`; `apps/18-checkout.intent.dsl`, 9/9 examples, twin-verified).
3. **From the v36 score** (`docs/reviews/scores/v36.md`):
   - ~~stored-data migration~~ done (`migrate` in `runtime/ts/api.ts`: a removed field is dropped,
     a new `T or nothing` or list field is filled, an unmigratable stored field keeps only its
     default; both browsers and the api server use it, tested in `tests/migrate.test.ts`);
     ~~relations between records are declared and checked~~ done (v47: a `relations` block names
     both sides and the checker requires both records, both fields and equal key types; v49: a field
     is a typed reference, `ticket: ref Ticket`, holding the referenced record's key — the field's
     own type is no longer text; `apps/24-references.intent.dsl`; v59: the key is declared or named `id`,
     and the `relations` block is gone, as `ref` says the same on the field);
     ~~told a param from a field with the same name~~ done (v46: `@path.x` / `@query.x` /
     `@body.x`; `apps/api/payments-api.intent.dsl` uses it);
   - ~~loops as a parser form~~ done (v39: `for each @x in @xs where … { … }`; the notices API
     uses it); ~~a lookup that can find nothing is now guarded~~ done (v66: `NOTHING`, an error,
     replaced the `UNGUARDED` hint); ~~a lookup form and declared references~~ done (v59: one
     spelling, `the ticket whose …`; `ref` fields, followed with `'s` since v66);
   - ~~`see` on the wrong screen~~ done: the checker follows an example's `open`, `go back` and a
     clicked button's `go to`, so `see` of an element on another screen is an error
     (`tests/checker/screens.intent`);
   - ~~twin-compile the `always` checks~~ done (`invariants-probe.mjs`: a second, independent
     reading, compared on the app's data; a disagreement stops the build and names the sentence);
   - ~~put APIs, layers and screens-with-calls in `converge`~~ done (`buildDeps` resolves
     providers and layers; `analyse` uses `apiTraces`/`layerTraces` for those profiles.
     payments-api 2/2, std.actions 2/2, 20-approval 4/4 — all 100% same app, Elm≡TS 100%);
   - ~~run doc snippets through `check` in `npm test`, and fix the stale doc lines~~ done
     (`tests/docs/snippets.ts`, ```` ```intent ```` blocks; durations, names, events, publish,
     randomness, `T or nothing`, README counts).
   - ~~`intent fix`~~ done (criterion 11): applies `Maybe T` → `T or nothing`, an unmarked name
     (`@name`), a missing `import`, and the `language 1` line, only when it adds no error
     (`compiler/fix.ts`, `tests/fix.test.ts`).
   - ~~profiles as checked files~~ done (criterion 4, step 1): `intent check lib/profile/*.intent.dsl`
     now checks a profile with `checkProfile` (duplicate kinds/presentations, the name, bad lines);
     `tests/profile.test.ts`; the profile already drives the vocabulary. The rest of
     `docs/design/profiles.md` (generic element lines, a profile-driven harness) remains.
4. **Incremental builds** (`docs/design/incremental.md`): ~~the `always` checks are keyed by what
   they depend on~~ done; ~~the app code is cached without its examples~~ done (an example-only edit
   copies the previous code and runs the new examples, no LLM calls; measured, $0.00);
   ~~units and dependencies~~ done (`compiler/units.ts` writes `units.json` beside `sourcemap.json`;
   `diffUnits` reports the dirty, removed and clean behaviour units, following dependencies
   transitively; `tests/units.test.ts`); ~~`@spec` regions and an incremental rewrite~~ done
   (`incremental auto`, off by default: the compiler marks each derived value and handler, the
   harness checks the marks and refuses any edit that moves a clean region or the code outside them;
   `compiler/regions.ts`, `compiler/incremental.ts`, `tests/regions.test.ts`; measured on a small
   app: `reusing the previous build's clean regions (2 kept, 1 rewritten)`); ~~the from-scratch
   clean check~~ done (`cleanCheck always`, off by default: after an incremental build the spec is
   also built from scratch and compared on the twin's sessions; measured: A incremental, B probe
   and A′ clean agreed over 24 sessions); ~~resuming a stopped twin build~~ done (A and B each keep
   their own previous code, so after a fix both resume from their own clean regions; measured: both
   logged `reusing the previous build's clean regions (2 kept, 1 rewritten)` and the twin still
   verified); ~~the twin's sessions ordered by dirty unit~~ done (`orderByDirty`); ~~the
   recorded-edit measurement suite~~ done (`tests/incremental/edits.ts`: seeds an app, applies
   recorded edits, and reports cost, what was reused and whether the twin+clean check confirmed;
   measured on the counter, todo, board and tags — 10/10 edits kept a verified build: an example edit
   reused the app code for $0.00, a handler edit rewrote one region with the twin + clean check, an
   element-label (and a derive an element reads) edit correctly fell back to a full build;
   `runs/incremental-edits.md`). Finding: on a larger app the model did not mark every handler, so it
   fell back to a full build — safe, but it means `incremental` stays off by default until the
   marking is reliable across apps (the bad-marks path is best-effort now, never fatal).
5. **Distribution**: ~~an `intent` bin~~ and ~~`intent doctor`~~ done; the **Anthropic API provider**
   and an **OpenAI-compatible provider** done, and ~~measured with converge~~ done
   (DeepSeek via `llm openai`: 20-approval, 21-tags, 22-hash 12/12; counter, board, helpdesk,
   ticket-pages, calculator 19/20 — every successful build 100% same app, Elm≡TS 100%; the one
   failure is DeepSeek not getting the calculator's second Elm build right, not a divergence;
   `runs/2026-09-26-11-0*-deepseek*/`); ~~a probe from another vendor~~ done
   (`probeLlm`/`probeModel`, `INTENT_PROBE_LLM`/`INTENT_PROBE_MODEL`: the twin's probe, and the
   probe reading of `always`, can come from a different provider/model than the main build;
   verified by pointing the probe at an unconfigured Anthropic and watching it consulted;
   `tests/providers.test.ts`).
6. **Smaller**: ~~platforms for screens, both targets~~ done (v44: a screen re-exports a pure
   platform and calls it; `apps/22-hash.intent.dsl`; Elm has its own `Crypto.elm`, kept in step with
   TypeScript by the parity test in `tests/fmt-parity`); ~~`list x of Text`~~ done (v41);
   ~~plain-text answers~~ already work; ~~per-screen element names~~ done (v48: a name is unique
   within a screen, two screens may reuse one, and the one handler serves both;
   `apps/23-tabs.intent.dsl`); ~~`budget`~~ done; ~~named imports for records, choices and refined
   types (v51: `import support.tickets.Ticket as Issue`, references renamed with it; a screen with
   no interactive element now generates a valid interface)~~; ~~a field inside a list row (v54), a
   select inside a list row (v55) and a `select … from …` inside a row (v56) (they edit that row's
   item; `apps/25-row-edit.intent.dsl`, `apps/26-row-status.intent.dsl`, `apps/27-row-assign.intent.dsl`, all
   twin-verified; a list inside a list row followed in v68)~~; Spectavity adopting v35–v38 features
   (Spectavity is the registry and package manager, so its work is not done here).

## Done: the v1 features (v66–v73)

Nothing-safety and following a reference (v66), rules over changes (v67), lists inside list rows
(v68), random values (v69), access control (v70; `NO_ACCESS` is an error), the security review
(v71), robustness (v72) and one spelling per form (v73). Details: `docs/CHANGELOG.md`.

## Next

The final measurements on language 1 are done: README, "Phase 7", and `runs/r1-*`.

1. The candidates in `docs/CHANGELOG.md`, "Next candidates": each a `1.x` addition, or an edition
   when it would break specs.
