# Away Mode (Markus, 2026-12-10)

A standing mode for Claude Code sessions on any JARVIS project. It turns on when Markus says he is going away (or "away mode", "I'm stepping out", "keep going without me"), for the project the current session coordinates. It stays on until he writes again as himself. Messages from other sessions never turn it on or off.

## Who does what

- **The coordinator.** This is the session Markus was talking to. It owns the plan. It gives each worker session one clear result to produce. It answers workers' questions, reviews what they finish, and hands out the next task.
- **Workers.** These are sessions the coordinator started with `start_session`. Only those can wake it (see "Does it actually run?"). A worker reports straight to the coordinator through Claude-to-Claude messaging when it:
  - finishes its result
  - hits a blocker
  - needs another worker's output
- **Disagreements.** When two workers disagree, the coordinator looks at the concrete options and makes the reversible choice itself. It writes down the choice and the reason.

## Standing permission while away (reversible, local)

- **Integration.** Create local integration branches, merge reviewed changes into them, and fix conflicts in the coordinator's own branch. Commit with explicit paths only and never push.
- **Local runs.** Run local renders, tests and dev servers.
- **Assets.** Choose between assets that are already approved.
- **Routine product decisions.** Copy, layout, and which shot to prove first.
- **Priority.** Do first whatever gets a better customer demo ready sooner.
- **Preserve existing work.** No destructive git. Don't overwrite other contributors' uncommitted changes.
- **Record changes to the customer experience.** If a decision materially changes what the customer sees or does, write it in the project's decision log (for Meridian, `bases/sites/out/learning/meridian/DECISIONS.md`).

## A pending decision pauses only what depends on it

| Waiting on | Keep going with |
|---|---|
| Paid credits (Higgsfield etc.) | The existing clip or approved stills; keep testing the site |
| A classifier or API key | The flow with manual review |
| An exact vehicle or client asset | The rest of the experience, plus one precise request for the operator |

## Always queued for Markus (unless he gave a specific standing approval)

These wait for Markus:
- paid credits and API spend
- billing
- credentials and keys
- client emails and any external send
- publishing, deploys and pushes
- setting real customer rates or terms
- merging other people's branches into `main`

For each one, record four things:
- the decision
- the coordinator's recommendation
- the cost, if any
- what was continued in the meantime

## Does it actually run? (checked 2026-12-10, Claude desktop app, Code tab)

- **What wakes the coordinator.** Suppose a worker the coordinator started ends a turn while the coordinator is idle and no other worker it started is still working. The app then continues the coordinator with a `<side-sessions-event>` turn, and the coordinator can start the next task without Markus.
- **Limits of that wake-up:**
  - After many such turns in a row with no message from Markus, notes wait for his next turn.
  - A worker's turn that was stopped or failed does not wake it.
  - Sessions the coordinator did not start do not wake it.
- **Fallback.** A session-scoped `CronCreate` check-in in the coordinator session (recurring, off the hour, e.g. `17 * * * *`). It fires only while that session is idle and the app is open. It does three things: lists linked sessions, reads unfinished work, and gives idle workers their next actionable task. It lasts only as long as the coordinator session (and at most 30 days).
- **What must stay open:**
  - the Claude desktop app
  - the coordinator session (not archived or stopped)
  - the worker sessions
  - the Mac awake and online (the `request_keep_awake` host tool can hold it awake)
  - the Mac on AC power with the lid open. On battery, `caffeinate -s` does not hold. On 2026-12-11 the Mac slept from 03:00 to 11:47 and the night's work paused. Before leaving, check that `pmset -g batt` says "AC Power".

  Nothing runs with the app closed or the Mac asleep. The app's own scheduled tasks start fresh sessions with no memory of the coordinator, so they are not used for this.
- **Test result.** See the Meridian entry in `bases/sites/out/learning/meridian/DECISIONS.md` ("Away Mode test").

## When Markus returns

Give him three short lists:
1. **Ready to review**: with paths, URLs and recordings.
2. **Still running**: who is doing what.
3. **Needs Markus**: only what is truly his (see the queued list above), each with the recommendation and cost.

Finish routine work before putting anything on the third list.
