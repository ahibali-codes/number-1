/**
 * Front-end controller for Number One.
 *
 * All rendering goes through textContent and DOM nodes — never innerHTML — so
 * API values can never be interpreted as markup.
 */

const form = document.querySelector('#analyze-form');
const input = document.querySelector('#number-input');
const status = document.querySelector('#status');
const results = document.querySelector('#results');

const propertyList = document.querySelector('#properties');
const factorization = document.querySelector('#factorization');
const divisors = document.querySelector('#divisors');
const digitFacts = document.querySelector('#digit-facts');
const representations = document.querySelector('#representations');

const verdictNumber = document.querySelector('#verdict-number');
const verdictText = document.querySelector('#verdict-text');

const formatter = new Intl.NumberFormat('en-US');

const SUPERS = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

function superscript(n) {
  return String(n)
    .split('')
    .map((digit) => SUPERS[digit] ?? digit)
    .join('');
}

function formatBig(value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number') return formatter.format(value);
  // Values above Number.MAX_SAFE_INTEGER arrive as strings. Fall back to the
  // raw text rather than throwing, so one odd field cannot blank the page.
  try {
    return formatter.format(BigInt(value));
  } catch {
    return String(value);
  }
}

function yesNo(value) {
  return value ? 'Yes' : 'No';
}

/** Build a <dl> pair set from [term, value] tuples. */
function renderFacts(target, rows) {
  target.replaceChildren(
    ...rows.flatMap(([term, value]) => {
      const dt = document.createElement('dt');
      dt.textContent = term;
      const dd = document.createElement('dd');
      dd.textContent = value;
      return [dt, dd];
    }),
  );
}

function factorizationText(data) {
  if (data.input === 0) return '0 is not factorable into primes.';
  if (data.factorization.length === 0) return `${data.absolute} has no prime factors.`;

  const parts = data.factorization.map(({ prime, exponent }) =>
    exponent === 1 ? formatBig(prime) : `${formatBig(prime)}${superscript(exponent)}`,
  );

  const product = parts.join(' × ');
  return data.isNegative ? `−1 × ${product}` : product;
}

function verdictFor(data) {
  const n = formatBig(data.input);
  if (data.isZero) return [`${n} is zero.`, 'Neither positive, negative, prime nor composite.'];
  if (data.isPrime) return [`${n} is prime.`, 'Its only divisors are 1 and itself.'];
  const label = data.classification ? data.classification : 'composite';
  return [`${n} is ${label}.`, `It has ${formatBig(data.divisorCount)} divisors.`];
}

function render(data) {
  const [headline, detail] = verdictFor(data);
  verdictNumber.textContent = headline;
  verdictText.textContent = detail;

  renderFacts(propertyList, [
    ['Prime', yesNo(data.isPrime)],
    ['Even', yesNo(data.isEven)],
    ['Perfect square', yesNo(data.isPerfectSquare)],
    ['Fibonacci', yesNo(data.isFibonacci)],
    ['Classification', data.classification ?? '—'],
    ['Palindrome', yesNo(data.isPalindrome)],
  ]);

  factorization.textContent = factorizationText(data);

  renderFacts(divisors, [
    ['Divisor count', formatBig(data.divisorCount)],
    ['Divisor sum', formatBig(data.divisorSum)],
    ['Aliquot sum', formatBig(data.aliquotSum)],
  ]);

  renderFacts(digitFacts, [
    ['Digit count', formatBig(data.digitCount)],
    ['Digit sum', formatBig(data.digitSum)],
    ['Digital root', formatBig(data.digitalRoot)],
  ]);

  renderFacts(representations, [
    ['Binary', data.representations.binary],
    ['Octal', data.representations.octal],
    ['Hexadecimal', data.representations.hexadecimal],
    ['Roman', data.representations.roman ?? 'not representable'],
  ]);

  results.hidden = false;
}

async function load(rawValue) {
  const value = String(rawValue ?? input.value).trim();

  if (value === '') {
    status.textContent = 'Enter a number to analyse.';
    return;
  }

  status.textContent = 'Analysing…';
  form.setAttribute('aria-busy', 'true');

  try {
    const response = await fetch(`/api/analyze?n=${encodeURIComponent(value)}`);
    const data = await response.json();

    if (!response.ok) {
      status.textContent = data.message ?? 'That input could not be analysed.';
      results.hidden = true;
      return;
    }

    status.textContent = '';
    render(data);
    syncUrl(value);
  } catch {
    status.textContent = 'Could not reach the server. Check your connection and try again.';
  } finally {
    form.removeAttribute('aria-busy');
  }
}

/** Keep the URL shareable without adding history entries per keystroke. */
function syncUrl(value) {
  const url = new URL(window.location.href);
  url.searchParams.set('n', value);
  window.history.replaceState(null, '', url);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  load(input.value);
});

for (const chip of document.querySelectorAll('[data-example]')) {
  chip.addEventListener('click', () => {
    input.value = chip.dataset.example;
    load(chip.dataset.example);
  });
}

// Restore from a shared link, or analyse the default on first load.
const initial = new URL(window.location.href).searchParams.get('n');
if (initial) input.value = initial;
load(input.value);
