# Convergence report — m3d-contracts-sonnet

3 builds per target (ts), 40 random sessions × 25 actions per app.

| App | Builds OK | First-try OK | `always` held | Same app: all | TS | Code sim. TS | Cost |
|---|---|---|---|---|---|---|---|
| Pomodoro | 3/3 | 3/3 | 3/3 | 100% | 100% | 75% | $0.85 |
| PayoutsApi | 0/3 | 0/3 | 0/0 | – | – | – | $3.21 |
| SpecsApi | 0/3 | 0/3 | 0/0 | – | – | – | $3.00 |
| NoticesApi | 3/3 | 3/3 | 3/3 | 100% | 100% | 77% | $0.35 |

*Same app* = share of random sessions in which every build showed identical screens after every action. *Cost* includes the twin builds of the app's providers and layers made for this run (a cached one costs nothing).

## Pomodoro

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%

## PayoutsApi

Builds: ts-1 ✗ (2 attempts), ts-2 ✗ (2 attempts), ts-3 ✗ (2 attempts)

- ts-1 first problem: a lead may request and approve, never their own: expected audit[2].rules = "[\"apps/api/payouts-api.intent.dsl:59\"]", got "[\"apps/api/payouts-api.intent.dsl:98\"]"
- ts-2 first problem: a lead may request and approve, never their own: expected audit[2].rules = "[\"apps/api/payouts-api.intent.dsl:59\"]", got "[\"apps/api/payouts-api.intent.dsl:98\"]"
- ts-3 first problem: a lead may request and approve, never their own: expected audit[2].rules = "[\"apps/api/payouts-api.intent.dsl:59\"]", got "[\"apps/api/payouts-api.intent.dsl:98\"]"

Agreement with the majority: 

## SpecsApi

Builds: ts-1 ✗ (4 attempts), ts-2 ✗ (4 attempts), ts-3 ✗ (4 attempts)

- ts-1 first problem: crashed:  file://runs/m3d-contracts-sonnet/specs-api/ts-1/test.mjs?t=1796727234721:5713             throw ExceptionInInitializerError$ExceptionInInitializerError_init_$Create$(reason);                   ^ ExceptionInInitializerError     at staticIniti
- ts-2 first problem: crashed:  file://runs/m3d-contracts-sonnet/specs-api/ts-2/test.mjs?t=1796727242491:5713             throw ExceptionInInitializerError$ExceptionInInitializerError_init_$Create$(reason);                   ^ ExceptionInInitializerError     at staticIniti
- ts-3 first problem: crashed:  file://runs/m3d-contracts-sonnet/specs-api/ts-3/test.mjs?t=1796727243472:5713             throw ExceptionInInitializerError$ExceptionInInitializerError_init_$Create$(reason);                   ^ ExceptionInInitializerError     at staticIniti

Agreement with the majority: 

## NoticesApi

Builds: ts-1 ✓, ts-2 ✓, ts-3 ✓


Agreement with the majority: ts-1 100%, ts-2 100%, ts-3 100%
