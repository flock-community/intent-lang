# Spike on the grain — step 2 of `docs/design/modules.md`

The question: can the model write **one function per unit**, under a state type and signatures that the
harness owns, and do first-try rate, same-app rate and cost hold against the baseline
(`runs/m0-baseline-sonnet`)?

The answer: **yes, the grain is the unit.** Every build passed at the first try, every app behaved the
same in all its builds, the code came out more alike than the baseline's, and units from different
builds can be mixed freely. A build from nothing with one call per unit costs about 13 times a baseline
build, so a build should write many units in one call when many are due, and one unit in one call
after an edit.

## What was built

A throwaway stage in the TypeScript target (`spike.ts.txt`, hooked in with `build.patch`). Nothing of it
is in the compiler.

- **The harness owns** the `Model` type (one field per state value of the spec), `update` (a switch
  that sends each message to its own function), `view` (builds the screen from one function per
  element), and every unit's signature.
- **The model writes** one function per unit: the starting state, each derived value, each handler
  (one per message), each element (a list with its rows is one unit), and whether each optional
  section is shown.
- **Every call reads** the reference, the spec, the generated interface and the list of all
  signatures. It never reads another unit's body.

Three arms, each 7 apps × 3 builds, `claude-sonnet-5-5` through `claude -p`, 40 random sessions × 25
actions per app:

| Arm | How the units are written |
|---|---|
| `isolated` | one call per unit |
| `whole` | one call writes every unit of the app |
| `mix` | no model: each app is put together from the units of the six builds above, taken in turn |

## Results

| | Baseline | `whole` | `isolated` | `mix` |
|---|---|---|---|---|
| Builds that passed at the first try | 21 of 21 | 21 of 21 | 21 of 21 | 21 of 21 |
| Apps whose three builds behaved the same in every session | 7 of 7 | 7 of 7 | 7 of 7 | 7 of 7 |
| Repairs needed | 0 | 0 | 0 | 0 |
| Likeness of the code the model wrote, mean of the apps | 60% (44–77%) | 76% (61–92%) | 86% (66–100%) | – |
| Units that came out identical in all three builds | – | 166 of 217 (76%) | 177 of 217 (82%) | – |
| Cost of the run | $1.62 | $2.55 | $8.79 | $0.06 |

Likeness is `converge`'s measure (shared lines over all lines). For the baseline it is over the whole
file the model wrote. For the spike it is over the units only: the harness's own lines are left out,
so they don't flatter it. `units.md` has it per app and per unit.

Cost and time of one build of the helpdesk (84 units), with the shared text already cached:

| | Baseline | `whole` | `isolated` |
|---|---|---|---|
| Calls | 1 | 1 | 84 |
| Cost | $0.08 | $0.09 | $1.06 |
| Time | 41 s | 76 s | 92 s |

- A call for one unit costs about $0.012 when the shared text is cached.
- The first call on a cold cache costs $0.25 to $0.35, for a shared text of 160,000 to 210,000
  characters. That is three to four times a whole baseline build, for one unit.

## What it shows

1. **The unit holds as the grain.** A function written alone, from the spec and the signatures, fits
   with functions written by other calls: the `mix` builds take every unit from a different build, and
   all 21 compile, pass every example and `always` rule, and behave the same.
2. **Harness-owned state and signatures make the code more alike.** With the state type, the dispatch
   and the screen's assembly fixed, most units have one obvious body. Elements came out 95% alike and
   handlers 93% when written alone.
3. **Writing alone did not cost coherence.** The risk in the plan was that small functions written apart
   would fit worse than one module written in one go. They fitted, and they were more alike than the
   units written together (86% against 76%).
4. **The measure already points at sentences.** The units that came out least alike are derived values
   with long sentences: `matching` 36% and `pager.pageCount` 38% in the helpdesk, `filteredDeals` 24%
   in the CRM, and the handler that removes an order 16% in the order lines. All behaved the same, so
   these are candidates for the likeness number, not errors.
5. **No derived value has a declared type in these apps, and it did no harm here.** 23 derived values
   chose their own type, and all six builds chose the same one for each. The new language still makes
   the type required: a signature has to be known before the unit is written.
6. **A rule that several handlers use is written once per handler.** The pomodoro's "moving to the next
   phase" stands in `on(tick)` and in `on(click, skip)`, in every build. Both copies agree, because the
   rule is spelled out. But it is the same code twice, and a change to the rule makes both units due.
   A rule that is a procedure should be a unit of its own that handlers call.
7. **The reference is the cost.** Every call carries 160,000 characters or more that it mostly doesn't
   need. Splitting the reference per plugin and per kind of unit matters more for the code repository
   than for today's builds.

## What the spike did not test

- **Repairs.** No build needed one, so the path that rewrites units after a failure never ran.
- **A unit that sees only its own lines.** Every call saw the whole spec. The plan's rule (a unit reads
  its own sentence and the signatures of what it uses) is stricter.
- **Rows as units.** A list with its rows was one function.
- **Signatures from the harness alone.** The shapes of `init`, `update` and `view` were read from the
  baseline build of the same app. They follow the harness's skeleton, but a plugin has to produce them.
- **Other domains.** Seven screen apps on TypeScript. API builds already write one function per
  endpoint. Jobs and layers were not part of it.

## The measurement is sound

A handler that does nothing was planted in three apps (the pomodoro's tick, the helpdesk's next page,
the tickets screen's "ticket created" event). Each build failed its examples at the first attempt.
