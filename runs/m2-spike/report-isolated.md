# Convergence report — m2-spike-isolated

3 builds per target (ts), 40 random sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | Elm | TS | Elm≡TS | Code sim. Elm / TS | Cost |
|---|---|---|---|---|---|---|---|---|---|
| Helpdesk | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 85% | $3.72 |
| Crm | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 87% | $2.54 |
| Team | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 100% | $0.43 |
| TicketsUi | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 95% | $0.67 |
| TicketPages | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 95% | $0.44 |
| OrderLines | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 75% | $0.63 |
| Pomodoro | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 98% | $0.36 |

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
