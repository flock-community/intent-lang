# Convergence report — m3e-swap-sonnet

3 builds per target (ts), 40 random sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | TS | Code sim. TS | Cost |
|---|---|---|---|---|---|---|---|
| PagerDemo | 3/3 | 3/3 | 3/3 | 100% | 100% | 30% | $0.89 |
| PagerDemoSwapped | 3/3 | 3/3 | 3/3 | 100% | 100% | 34% | $0.34 |

*Same app* = share of random sessions in which every build showed identical screens after every action. *Cost* includes the twin builds of the app's providers and layers made for this run (a cached one costs nothing).

## PagerDemo

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## PagerDemoSwapped

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## What this run is

One contract, two libraries. `PagerDemo` is `lib/std/list.demo.intent.dsl` as it stands (it imports
`std.list`). `PagerDemoSwapped` is the same file with `import(std.list)` replaced by `import(ui.paging)`
and the app's name changed, locked, and nothing else: it existed only in the measurement's worktree.
Model: `claude-sonnet-5-5`.

The hosts the compiler writes for the contract's six examples were built for both libraries too
(`intent build lib/std/list.intent.dsl`, `intent build lib/ui/paging.intent.dsl`): each passed at the
first attempt, and its twin behaved the same in 24 sessions ($0.61 and $0.62).

Not measured: that the two demos behave the same as each other. Their screens differ on purpose (the
order of the three elements), so the existing comparison of screens does not apply across them; what
makes them the same for a user of the contract is that both pass the contract's examples.
