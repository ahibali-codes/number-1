/**
 * Tests for the browser controller in `public/app.js`.
 *
 * There is no browser in CI, so this drives the module with a minimal DOM stub
 * and a stubbed `fetch`. It catches the failure modes that matter at runtime:
 * typos in element IDs, crashes while rendering a response, and escaping of
 * hostile values that must never reach the DOM as markup.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

/** Minimal element stub: records text and children, ignores layout. */
function createElement() {
  return {
    textContent: '',
    value: '',
    hidden: false,
    dataset: {},
    attributes: {},
    children: [],
    listeners: {},
    replaceChildren(...nodes) {
      this.children = nodes.filter(Boolean);
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    addEventListener(type, handler) {
      this.listeners[type] = handler;
    },
  };
}

const ELEMENTS = {};
const IDS = [
  'analyze-form',
  'number-input',
  'status',
  'results',
  'properties',
  'factorization',
  'divisors',
  'digit-facts',
  'representations',
  'verdict-number',
  'verdict-text',
];

let fetchCalls = [];
let fetchImpl;

function installGlobals({ search = '?n=28' } = {}) {
  for (const id of IDS) ELEMENTS[id] = createElement();
  ELEMENTS['number-input'].value = '';

  const url = new URL(`http://localhost/${search}`);

  globalThis.document = {
    querySelector: (selector) => {
      const id = selector.replace(/^#/, '');
      return ELEMENTS[id] ?? null;
    },
    querySelectorAll: () => [],
    createElement,
  };

  globalThis.window = {
    location: { href: url.toString() },
    history: {
      replaceState: () => {},
    },
  };

  globalThis.fetch = async (input, init) => {
    fetchCalls.push(String(input));
    return fetchImpl(String(input), init);
  };
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

/** Import (or re-import) app.js with fresh module state. */
async function loadApp() {
  // A cache-busting query keeps each test isolated from the previous run.
  await import(`../public/app.js?test=${Math.random()}`);
  // Let the initial fetch promise chain settle.
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 0));
}

describe('client rendering', () => {
  beforeEach(() => {
    fetchCalls = [];
    fetchImpl = null;
    for (const key of Object.keys(ELEMENTS)) delete ELEMENTS[key];
  });

  test('renders a successful analysis', async () => {
    installGlobals({ search: '?n=28' });
    fetchImpl = async () =>
      jsonResponse(200, {
        input: 28,
        absolute: 28,
        isNegative: false,
        isZero: false,
        isEven: true,
        isPrime: false,
        factorization: [
          { prime: 2, exponent: 2 },
          { prime: 7, exponent: 1 },
        ],
        divisorCount: 6,
        divisorSum: 56,
        aliquotSum: 28,
        classification: 'perfect',
        isPerfectSquare: false,
        isFibonacci: false,
        digitCount: 2,
        digitSum: 10,
        digitalRoot: 1,
        isPalindrome: false,
        representations: {
          binary: '11100',
          octal: '34',
          hexadecimal: '1C',
          roman: 'XXVIII',
        },
      });

    await loadApp();

    assert.equal(ELEMENTS['verdict-number'].textContent, '28 is perfect.');
    assert.equal(ELEMENTS.factorization.textContent, '2² × 7');
    assert.equal(ELEMENTS.results.hidden, false);
    assert.equal(ELEMENTS.status.textContent, '');
    assert.ok(fetchCalls[0].includes('/api/analyze?n=28'));

    // Six property rows become six <dt>/<dd> pairs.
    assert.equal(ELEMENTS.properties.children.length, 12);
  });

  test('shows the server message on a 400 response', async () => {
    installGlobals({ search: '?n=abc' });
    fetchImpl = async () =>
      jsonResponse(400, { error: 'invalid_input', message: 'Digits only, please.' });

    await loadApp();

    assert.equal(ELEMENTS.status.textContent, 'Digits only, please.');
    assert.equal(ELEMENTS.results.hidden, true);
  });

  test('reports a network failure without throwing', async () => {
    installGlobals({ search: '?n=5' });
    fetchImpl = async () => {
      throw new Error('offline');
    };

    await loadApp();

    assert.match(ELEMENTS.status.textContent, /Could not reach the server/);
  });

  test('handles a prime verdict', async () => {
    installGlobals({ search: '?n=97' });
    fetchImpl = async () =>
      jsonResponse(200, {
        input: 97,
        absolute: 97,
        isNegative: false,
        isZero: false,
        isEven: false,
        isPrime: true,
        factorization: [{ prime: 97, exponent: 1 }],
        divisorCount: 2,
        divisorSum: 98,
        aliquotSum: 1,
        classification: 'deficient',
        isPerfectSquare: false,
        isFibonacci: false,
        digitCount: 2,
        digitSum: 16,
        digitalRoot: 7,
        isPalindrome: false,
        representations: { binary: '1100001', octal: '141', hexadecimal: '61', roman: 'XCVII' },
      });

    await loadApp();

    assert.equal(ELEMENTS['verdict-number'].textContent, '97 is prime.');
    assert.equal(ELEMENTS.factorization.textContent, '97');
  });

  test('renders hostile values as text, never as markup', async () => {
    installGlobals({ search: '?n=1' });
    const hostile = '<img src=x onerror=alert(1)>';
    fetchImpl = async () =>
      jsonResponse(200, {
        input: 1,
        absolute: 1,
        isNegative: false,
        isZero: false,
        isEven: false,
        isPrime: false,
        factorization: [{ prime: 1, exponent: 1 }],
        divisorCount: 1,
        divisorSum: 1,
        aliquotSum: 0,
        classification: 'deficient',
        isPerfectSquare: true,
        isFibonacci: true,
        digitCount: 1,
        digitSum: 1,
        digitalRoot: 1,
        isPalindrome: true,
        representations: { binary: '1', octal: '1', hexadecimal: hostile, roman: 'I' },
      });

    await loadApp();

    // textContent keeps the payload inert; no child nodes are created from it.
    const hexRow = ELEMENTS.representations.children.find((node) => node.textContent === hostile);
    assert.ok(hexRow, 'hostile value should be rendered as text');
    assert.equal(hexRow.children.length, 0);
    assert.equal(ELEMENTS.factorization.textContent, '1');
  });
});
