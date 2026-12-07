# m0-baseline-sonnet: prompt and code size

The baseline of docs/design/modules.md, step 0. Model `claude-sonnet-5-5` through `claude -p`, TypeScript
only, 3 builds per app. Measured in a separate working copy with its own `intent.lock`, so the
repository's pin (`claude-opus-5-5`) is unchanged.

| App | Prompt (characters) | `app.ts` (lines, build 1) |
|---|---|---|
| 04-pomodoro | 158,923 | 58 |
| 12-helpdesk-bundled | 192,128 | 303 |
| 13-crm | 185,612 | 259 |
| 15-tickets-ui | 173,690 | 81 |
| 19-ticket-pages | 161,390 | 71 |
| 33-order-lines | 166,144 | 96 |
| 44-team | 160,110 | 63 |

The prompt is mostly the language reference: the smallest app's prompt is 83% of the largest.
