# Contributing to Number One

Thanks for contributing. This document covers everything you need; the README
covers the API in detail.

## Getting started

1. Fork the repository (or create a branch if you have write access).
2. Install [Node.js 20+](https://nodejs.org/).
3. `npm install`
4. `npm run dev` — the app is at <http://localhost:3000>.
5. `npm test` — must pass before you open a PR.

## Branches

Branch from `main` and use a descriptive name:

| Prefix | Use for | Example |
| --- | --- | --- |
| `feat/` | New functionality | `feat/divisor-list` |
| `fix/` | Bug fixes | `fix/roman-4000` |
| `docs/` | Documentation only | `docs/api-examples` |
| `chore/` | Tooling, dependencies | `chore/update-ci` |

## Where code goes

| Directory | Purpose | Rules |
| --- | --- | --- |
| `src/analyze.js` | Number theory | **Pure** — no I/O, no globals, no clock. |
| `src/parse.js` | Input validation | Returns results, never throws for bad input. |
| `src/server.js` | HTTP, headers, routing | No maths; call into `src/`. |
| `public/` | Browser UI | No frameworks. Render only via `textContent`. |
| `test/` | Tests | One `*.test.js` per source file. |

Keeping `analyze` pure is what makes the test suite exhaustive. Please do not
add I/O or randomness to it.

## Commits

Write commit messages in the imperative mood:

```
Add divisor list to the analyze response
Fix Roman numeral overflow at 4000
```

Keep each commit to one logical change.

## Tests

```bash
npm test            # run once
npm run test:watch  # re-run on change
```

Add tests for any behaviour you change. A bug fix should include a test that
fails before the fix and passes after. New maths should be checked against a
published sequence or an independent reference, not just the implementation.

## Pull requests

- One concern per PR; small PRs get reviewed faster.
- Fill in the PR template — especially **how you tested**.
- Link the related issue: `Closes #12`.
- CI (Node 20 and 22, plus a live smoke test) must be green.

## Reporting bugs

Use the bug report template and include the failing input, expected output,
actual output, and your `node --version`.

For **security vulnerabilities, do not open a public issue** — see
[SECURITY.md](SECURITY.md).
