# Convergence report — m0-baseline-sonnet

3 builds per target (ts), 40 random sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | Elm | TS | Elm≡TS | Code sim. Elm / TS | Cost |
|---|---|---|---|---|---|---|---|---|---|
| Helpdesk | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 54% | $0.23 |
| Crm | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 53% | $0.21 |
| Team | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 77% | $0.06 |
| TicketsUi | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 66% | $0.66 |
| TicketPages | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 51% | $0.07 |
| OrderLines | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 44% | $0.10 |
| Pomodoro | 3/3 | 3/3 | 3/3 | 100% | – | 100% | – | – / 75% | $0.29 |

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
