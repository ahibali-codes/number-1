# Number One

Analyse any integer. **Number One** reports primality, prime factorisation,
divisor statistics, perfect/abundant/deficient classification, Fibonacci and
perfect-square membership, digit properties, and representations in binary,
octal, hexadecimal and Roman numerals — exact across JavaScript's entire
safe-integer range.

It ships as **one HTTP server with zero runtime dependencies**: the same code
serves the web UI and the JSON API, locally and on Vercel.

```
$ curl 'https://<your-deployment>/api/analyze?n=28'
{
  "input": 28,
  "isPrime": false,
  "factorization": [{ "prime": 2, "exponent": 2 }, { "prime": 7, "exponent": 1 }],
  "divisorCount": 6,
  "divisorSum": 56,
  "aliquotSum": 28,
  "classification": "perfect",
  ...
}
```

## Requirements

- [Node.js](https://nodejs.org/) **20 or newer** (`engines.node` in `package.json`)
- No other services, no database, no environment variables

## Getting started

```bash
git clone https://github.com/ahibali-codes/number-1.git
cd number-1
npm install      # installs nothing; records the lockfile
npm run dev      # http://localhost:3000
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the server with file watching on port 3000. |
| `npm start` | Start the server without watching. |
| `npm test` | Run the full test suite. |
| `npm run test:watch` | Re-run tests on change. |
| `npm run check` | Full local gate — identical to CI. |

Set `PORT` to change the port: `PORT=8080 npm start`.

## API

All responses are JSON. Errors use a stable `{ "error": code, "message": … }`
shape, so clients can branch on `error` and show `message` to a human.

### `GET /api/analyze?n=<integer>`

| Field | Type | Notes |
| --- | --- | --- |
| `input` | number | The integer as supplied. |
| `absolute` | number | Absolute value. |
| `isNegative`, `isZero`, `isEven` | boolean | |
| `isPrime` | boolean | Deterministic (Miller–Rabin) over the whole safe range. |
| `factorization` | `{prime, exponent}[]` | Ascending. Empty for `n` in `{0, ±1}`. |
| `divisorCount`, `divisorSum`, `aliquotSum` | number \| string | `null` for `n < 1`. Strings when the value exceeds `Number.MAX_SAFE_INTEGER`. |
| `classification` | `"perfect" \| "abundant" \| "deficient" \| null` | Based on the aliquot sum. |
| `isPerfectSquare`, `isFibonacci`, `isPalindrome` | boolean | |
| `digitCount`, `digitSum`, `digitalRoot` | number | |
| `representations` | object | `binary`, `octal`, `hexadecimal`, `roman` (roman is `null` outside 1–3999). |

**Status codes**

| Code | When |
| --- | --- |
| `200` | Valid integer. |
| `400` | Missing or malformed `n`, or outside `±(2^53 − 1)`. |
| `405` | Method other than `GET`/`HEAD` (includes an `Allow` header). |
| `500` | Unexpected server error; details are logged, never returned. |

Integers are validated strictly: `1.5`, `1e3`, `1,000` and `0x10` are rejected
rather than silently coerced.

### `GET /api/health`

Liveness probe for uptime checks: `{ "status": "ok", "name": "number-one", "uptimeSeconds": n }`.

### `GET /api/meta`

Machine-readable description of the endpoints and the accepted input range.

## How it works

| File | Responsibility |
| --- | --- |
| `src/parse.js` | Strict integer parsing and range validation. |
| `src/analyze.js` | Pure number theory: Miller–Rabin, Pollard's rho, divisors. |
| `src/server.js` | Routing, static hosting, security headers, error shaping. |
| `public/` | The web UI (plain HTML/CSS/JS, no framework). |
| `api/index.js` | Vercel adapter — three lines, reusing `createHandler()`. |

`analyze` and `parse` are pure functions with no I/O, which is why they can be
tested exhaustively. The server is separated from them so HTTP concerns never
leak into the maths.

**Complexity notes.** Primality is O(k log³n) for 12 fixed Miller–Rabin bases —
deterministic, not probabilistic, below 3.3×10²⁴, so results are exact for every
accepted input. Factorisation is trial division for small factors then Pollard's
rho. The worst realistic case — a semiprime of two primes near √(2^53) — is
covered by a performance test and completes in single-digit milliseconds.

## Testing

Tests use Node's built-in runner; there is no test framework to install.

```bash
npm test
```

The suite covers the maths (against published sequences, plus a trial-division
cross-check), input validation, every HTTP status path, security headers, static
file serving and path-traversal rejection, and performance regressions.

## Deploying to Vercel

The repository is Vercel-ready — `vercel.json` sets the install command, the
function configuration and a catch-all rewrite to the API handler.

```bash
npx vercel deploy --prod
```

Or import the repository at [vercel.com/new](https://vercel.com/new). No
environment variables or build step are required.

## Security

- All responses carry `Content-Security-Policy`, `X-Content-Type-Options`,
  `X-Frame-Options`, `Referrer-Policy` and `Cross-Origin-Opener-Policy`.
- The UI renders exclusively through `textContent` — API values are never
  parsed as HTML.
- Static file serving resolves paths and rejects anything outside `public/`.
- Internal errors are logged, never returned to clients.

To report a vulnerability, see [SECURITY.md](SECURITY.md) — please do not open a
public issue.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 ahibali-codes
