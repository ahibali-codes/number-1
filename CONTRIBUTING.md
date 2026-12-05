# Contributing to number-1

Thanks for contributing. This document covers the workflow, so it lives in one
place instead of in chat threads or PR comments.

## Getting started

1. Fork the repository (or create a branch if you have write access).
2. Install [Node.js 20+](https://nodejs.org/).
3. `npm install`
4. Make your change.
5. `npm test` — must pass.
6. Open a pull request against `main`.

## Branches

Branch from `main` and use a descriptive name:

| Prefix | Use for | Example |
| --- | --- | --- |
| `feat/` | New functionality | `feat/user-auth` |
| `fix/` | Bug fixes | `fix/null-pointer` |
| `docs/` | Documentation only | `docs/setup-steps` |
| `chore/` | Tooling, dependencies | `chore/update-ci` |

## Commits

Write commit messages in the imperative mood, describing the change:

```
Add retry logic to the upload handler
Fix off-by-one in pagination
```

Keep each commit focused on one logical change.

## Pull requests

- One concern per PR; small PRs get reviewed faster.
- Describe **what** changed, **why**, and **how you tested** it (the PR
  template has these fields).
- Link the related issue, if any: `Closes #12`.
- CI must be green before merge.

## Tests

Tests use Node's built-in test runner; there is nothing to install.

```bash
npm test            # run once
npm run test:watch  # re-run on change
```

Add tests in `test/` for any behaviour you change. Bug fixes should include a
test that fails before the fix and passes after.

## Reporting bugs

Open an issue using the bug report template and include:

- What you expected to happen.
- What actually happened.
- Steps to reproduce.
- Your OS and Node.js version (`node --version`).

For **security vulnerabilities, do not open a public issue** — see
[SECURITY.md](SECURITY.md).
