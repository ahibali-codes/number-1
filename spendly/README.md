# Spendly

A fast, private expense tracker. **Your data never leaves your browser** — no
accounts, no servers, no tracking. Everything is stored in `localStorage`.

Built with **zero runtime dependencies**: plain HTML, CSS and JavaScript.

## Features

- **Add, edit and delete** expenses with amount, category, date and note
- **Month-by-month** view with prev/next navigation
- **Monthly budget** with progress bar and overspend warnings
- **Spending by category** as a proportional bar chart
- **CSV export** of all expenses (RFC 4180-escaped, Excel-safe)
- **Keyboard shortcuts**: `n` for new expense, `←`/`→` to change month
- **Light and dark** themes that follow your system setting
- **Accessible**: labelled inputs, `role="alert"` errors, skip link, focus styles
- **Resilient**: corrupt stored data is repaired, blocked storage falls back to
  in-memory, hostile text is rendered as text (never markup)

## Requirements

- [Node.js](https://nodejs.org/) **20 or newer** — only to run the local server
  and the tests. The app itself is static files.

## Getting started

```bash
npm install    # installs nothing; there are no dependencies
npm start      # http://localhost:3000
```

Use `npm run dev` to restart on file changes.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Serve `public/` on port 3000. |
| `npm run dev` | Same, with file watching. |
| `npm test` | Run the full test suite. |
| `npm run check` | Alias of `npm test` — what CI runs. |

## Structure

```
.
├── public/            # Everything deployed — served as static files
│   ├── index.html
│   ├── app.js         # UI controller (renders from state, textContent only)
│   ├── styles.css
│   └── lib/
│       ├── store.js   # Pure logic: validation, totals, budgets, CSV
│       └── storage.js # localStorage with in-memory fallback
├── test/
│   ├── store.test.js  # 31 tests on the core logic
│   ├── ui.test.js     # 10 tests driving the UI through a DOM stub
│   └── assets.test.js # 3 tests: every browser import resolves inside public/
├── server.js          # Dev-only static server
└── vercel.json        # Static hosting + security headers
```

`public/lib/store.js` is pure — no DOM, no clock, no storage — which is what makes it
exhaustively testable. The UI receives state and returns new state, so there is
no synchronisation to get wrong.

## Testing

Tests use Node's built-in runner; there is nothing to install.

```bash
npm test
```

**44 tests** covering: amount/category/date validation (including leap years and
impossible dates), cent-accurate float handling, id stability after deletes,
month filtering and totals, category grouping, budget maths (including a zero
budget), CSV escaping, repair of corrupt stored data, and the full UI flow —
add, edit, delete, budget, chart, month switches, and XSS-safe rendering.

`assets.test.js` guards the deploy boundary: only `public/` ships, so it walks
the module graph from `public/app.js` and fails if any import resolves outside
that directory or to a missing file. This catches the class of bug where unit
tests pass but the deployed page is blank.

## Privacy

There is no backend. No data is transmitted anywhere; there are no cookies,
analytics or third-party requests. The Content-Security-Policy forbids all
external connections, so this is enforced, not just promised.

Clearing your browser data deletes your expenses — use **Export CSV** to keep a
backup.

## Deploying

`vercel.json` serves `public/` as static files with security headers, so any
static host works. On Vercel:

```bash
npx vercel deploy --prod
```

## License

MIT
