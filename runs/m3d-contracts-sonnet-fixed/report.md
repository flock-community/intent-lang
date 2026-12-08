# Convergence report — m3d-contracts-sonnet-fixed

3 builds per target (ts), 40 random sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | TS | Code sim. TS | Cost |
|---|---|---|---|---|---|---|---|
| PayoutsApi | 3/3 | 3/3 | 3/3 | 100% | 100% | 60% | $1.04 |
| SpecsApi | 3/3 | 3/3 | 3/3 | 100% | 100% | 91% | $0.05 |

*Same app* = share of random sessions in which every build showed identical screens after every action. *Cost* includes the twin builds of the app's providers and layers made for this run (a cached one costs nothing).

## PayoutsApi

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## SpecsApi

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%
