# Convergence report — m3f-language3-sonnet

3 builds per target (ts), 40 random sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | TS | Code sim. TS | Cost |
|---|---|---|---|---|---|---|---|
| Helpdesk | 3/3 | 3/3 | 3/3 | 100% | 100% | 37% | $1.21 |
| Crm | 3/3 | 3/3 | 3/3 | 100% | 100% | 45% | $0.54 |
| Team | 3/3 | 3/3 | 3/3 | 100% | 100% | 89% | $0.61 |
| TicketsUi | 3/3 | 3/3 | 3/3 | 100% | 100% | 50% | $0.39 |
| TicketPages | 3/3 | 3/3 | 3/3 | 100% | 100% | 50% | $0.35 |
| OrderLines | 3/3 | 3/3 | 3/3 | 100% | 100% | 58% | $0.38 |
| Pomodoro | 3/3 | 3/3 | 3/3 | 100% | 100% | 88% | $0.33 |

*Same app* = share of random sessions in which every build showed identical screens after every action. *Cost* includes the twin builds of the app's providers and layers made for this run (a cached one costs nothing).

## Helpdesk

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## Crm

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## Team

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## TicketsUi

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## TicketPages

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## OrderLines

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## Pomodoro

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## What this run is

The run that closes step 3 of `docs/design/modules.md`: language 3 against the baseline of the plan
(`runs/m0-baseline-sonnet`, language 2 before any slice), the same seven apps, the same model
(`claude-sonnet-5-5`), three builds each.

| | Baseline | Language 3 |
|---|---|---|
| Builds that pass | 21 of 21 | 21 of 21 |
| At the first try | 21 of 21 | 21 of 21 |
| Same app in every build | 7 of 7 | 7 of 7 |
| Code likeness, mean of the apps | 60% | 60% |
| Cost | $1.62 | $3.81 |

Likeness per app, baseline → now: Helpdesk 54 → 37, Crm 53 → 45, Team 77 → 89, TicketsUi 66 → 50,
TicketPages 51 → 50, OrderLines 44 → 58, Pomodoro 75 → 88. With three builds per app these move a lot
between runs (Helpdesk was 58% in a run of this same commit that a usage limit cut short), so the mean
is the number to read; the plan's step 6 measures likeness properly.

Cost is higher because the reference grew with the contracts' sections and because builds that start
together each pay for writing the prompt cache; the plan splits the reference per plugin before step 5.

The hosts the compiler writes for the contract examples of `Table` and `Dialog` (app 44) were built too
(`intent build apps/44-team.intent.dsl`): both passed at the first attempt and their twins behaved the
same ($0.57 each).

A first attempt at this run stopped on a usage limit after three apps; it is not recorded.
