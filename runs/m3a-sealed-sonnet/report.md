# Convergence report — m3a-sealed-sonnet

3 builds per target (ts), 40 random sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | TS | Code sim. TS | Cost |
|---|---|---|---|---|---|---|---|
| Helpdesk | 3/3 | 3/3 | 3/3 | 100% | 100% | 37% | $1.12 |
| Crm | 3/3 | 2/3 | 3/3 | 100% | 100% | 62% | $0.85 |
| Team | 3/3 | 3/3 | 3/3 | 100% | 100% | 79% | $0.55 |

*Same app* = share of random sessions in which every build showed identical screens after every action. *Cost* includes the twin builds of the app's providers and layers made for this run (a cached one costs nothing).

## Helpdesk

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## Crm

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓ (2 attempts)

- ts-3 first problem: app.ts(1,28): error TS2305: Module '"./spec.ts"' has no exported member 'Model'.

Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## Team

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%
