# number-1

<!--
  TODO: replace this block with 2-4 sentences describing what this project is
  and who it is for. That single paragraph is what makes the rest of this
  README (and the repository) meaningful to new contributors.
-->

Short description of what this project is and who it is for.

## Requirements

- [Node.js](https://nodejs.org/) **20 or newer** (`engines.node` in `package.json`).
  Check with `node --version`.

## Setup

```bash
git clone https://github.com/ahibali-codes/number-1.git
cd number-1
npm install
```

This project currently has **no runtime dependencies**, so `npm install` only
records the lockfile. It will grow with the application.

## Scripts

| Command | What it does |
| --- | --- |
| `npm test` | Run the test suite once ([`node:test`](https://nodejs.org/api/test.html)). |
| `npm run test:watch` | Re-run tests on file change. |
| `npm run check` | Full local gate: run the tests (what CI runs). |

## Checks

Tests use Node's built-in test runner — no test framework to install.

```bash
npm test
```

## Structure

```
.
├── .github/            # CI workflow, PR and issue templates
├── test/               # Test suite (node:test)
├── package.json        # Manifest and scripts
├── CONTRIBUTING.md     # How to contribute
├── SECURITY.md         # How to report a vulnerability
├── LICENSE             # MIT
└── README.md
```

## Environment variables

None yet. When variables are introduced, document them here and provide a
committed `.env.example`. Real `.env` files are git-ignored — never commit
secrets.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 ahibali-codes
