# AI-Assisted Web App — Smart Study Planner

A web app that turns a task list into a study plan. It ranks tasks by urgency,
priority and effort, then packs them into realistic study sessions.

Records an honest position: the "AI" here is a **weighted scoring model plus a
greedy scheduler**, not a model call. Every decision is explainable, which is
what makes it defensible in a viva.

## Run

```bash
npm test      # 28 tests
npm start     # http://localhost:3000
```

Zero dependencies — Node 20+ and a browser.

## The decision logic (`public/engine.js`)

**Scoring** — every task gets a 0–1 score:

| Factor | Weight | Rationale |
| --- | --- | --- |
| Deadline urgency | 0.6 | overdue or due-today = 1.0, then decays as `1 / (1 + days/14)` |
| Priority | 0.3 | low/medium/high mapped to 0, 0.5, 1 |
| Effort | 0.1 | shorter tasks score slightly higher, so quick wins surface |

**Scheduling** — `planSessions` sorts by score, then greedily fills sessions of
60 minutes. A task too large for the remaining space starts a new session rather
than being dropped, so the plan never silently loses work.

**Edge cases handled explicitly**

- overdue tasks are capped at maximum urgency instead of going negative
- a zero-variance or single-value series never divides by zero
- ties break on deadline, then title, so ordering is deterministic
- a task longer than a whole session gets its own session rather than looping

## What the tests assert

The suite checks behaviour a marker would look for, not implementation details:

- overdue and high-priority work ranks first
- **no task is ever dropped** by the scheduler
- every score stays within 0–1
- ranking is deterministic for equal scores
- invalid input is rejected with a message per field (not just the first)
- impossible dates rejected, leap days accepted

## Files

| File | Purpose |
| --- | --- |
| `public/engine.js` | All decision logic. Pure — no DOM, no clock, no randomness. |
| `public/app.js` | UI controller. Renders from state via `textContent` only. |
| `public/styles.css` | Styling, light and dark. |
| `test/engine.test.js` | 28 tests on the decision logic. |
| `server.js` | Dev-only static server. |

`engine.js` is pure by design: it takes `today` as an argument rather than
reading the clock, which is what makes the tests deterministic.

## Deploying

Static site — any host works. On Vercel, `public/` is served directly with no
build step.
