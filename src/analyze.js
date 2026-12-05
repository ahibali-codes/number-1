/**
 * Number theory on integers, using BigInt internally so results are exact for
 * the full safe-integer range.
 *
 * Everything here is pure: no I/O, no globals, no clock. That makes it cheap
 * to test exhaustively and safe to cache aggressively at the edge.
 */

/** Primality bases that make Miller-Rabin deterministic below 3.3e24. */
const MR_BASES = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

const ROMAN_NUMERALS = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

/** Numbers above this lose precision as `number`, so we emit strings instead. */
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Modular exponentiation: (base ** exponent) % modulus, in O(log exponent).
 * @param {bigint} base
 * @param {bigint} exponent
 * @param {bigint} modulus
 */
export function modPow(base, exponent, modulus) {
  if (modulus === 1n) return 0n;
  let result = 1n;
  let b = base % modulus;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % modulus;
    b = (b * b) % modulus;
    e >>= 1n;
  }
  return result;
}

/**
 * Deterministic Miller-Rabin primality test for the entire safe-integer range.
 * @param {bigint} n
 */
export function isPrimeBig(n) {
  if (n < 2n) return false;

  for (const p of MR_BASES) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }

  let d = n - 1n;
  let r = 0n;
  while (d % 2n === 0n) {
    d /= 2n;
    r += 1n;
  }

  for (const a of MR_BASES) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;

    let composite = true;
    for (let i = 1n; i < r; i += 1n) {
      x = (x * x) % n;
      if (x === n - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }

  return true;
}

/** @param {number} n */
export function isPrime(n) {
  return isPrimeBig(BigInt(n));
}

function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/**
 * Integer square root (floor), Newton's method.
 * @param {bigint} n non-negative
 */
export function integerSqrt(n) {
  if (n < 0n) throw new RangeError('integerSqrt expects a non-negative value');
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

/**
 * Pollard's rho: find a non-trivial factor of a composite `n`.
 * @param {bigint} n
 */
function pollardRho(n) {
  if (n % 2n === 0n) return 2n;

  for (let c = 1n; ; c += 1n) {
    let x = 2n;
    let y = 2n;
    let d = 1n;
    // Cache-busted Floyd cycle detection; the iteration cap guarantees progress
    // on the rare inputs where this seed produces a cycle that never splits.
    for (let i = 0; d === 1n && i < 1_000_000; i += 1) {
      x = (x * x + c) % n;
      y = (y * y + c) % n;
      y = (y * y + c) % n;
      const diff = x > y ? x - y : y - x;
      d = gcd(diff, n);
    }
    if (d !== 1n && d !== n) return d;
  }
}

/** @param {bigint} n @param {bigint[]} out */
function factorizeInto(n, out) {
  if (n === 1n) return;
  if (isPrimeBig(n)) {
    out.push(n);
    return;
  }
  const d = pollardRho(n);
  factorizeInto(d, out);
  factorizeInto(n / d, out);
}

/**
 * Prime factorization of |n| as sorted { prime, exponent } pairs.
 * @param {number} n
 * @returns {Array<{ prime: number, exponent: number }>}
 */
export function primeFactorization(n) {
  let value = BigInt(Math.abs(n));
  if (value < 2n) return [];

  const factors = [];
  factorizeInto(value, factors);
  factors.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  return factors.reduce((acc, prime) => {
    const last = acc[acc.length - 1];
    if (last && last.bigPrime === prime) {
      last.exponent += 1;
    } else {
      acc.push({ bigPrime: prime, exponent: 1 });
    }
    return acc;
  }, []).map(({ bigPrime, exponent }) => ({
    prime: toNumberOrString(bigPrime),
    exponent,
  }));
}

/** Render an exact BigInt as a number when it is safe, otherwise a string. */
function toNumberOrString(value) {
  return value <= MAX_SAFE_BIGINT ? Number(value) : value.toString();
}

/** Convert Roman numerals for 1..3999, otherwise null. @param {number} n */
export function toRoman(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return null;
  let remaining = n;
  let out = '';
  for (const [value, symbol] of ROMAN_NUMERALS) {
    while (remaining >= value) {
      out += symbol;
      remaining -= value;
    }
  }
  return out;
}

function decimalDigits(n) {
  return Math.abs(n).toString().length;
}

function digitSumOf(n) {
  return Math.abs(n)
    .toString()
    .split('')
    .reduce((sum, digit) => sum + Number(digit), 0);
}

/**
 * Full analysis of an integer.
 *
 * Divisor statistics are null for n < 1, where "divisor" is not meaningful.
 *
 * @param {number} n safe integer
 */
export function analyze(n) {
  const abs = Math.abs(n);
  const bigAbs = BigInt(abs);
  const factors = primeFactorization(n);

  let divisorCount = null;
  let divisorSum = null;
  let classification = null;

  if (abs >= 1) {
    if (factors.length === 0) {
      // |n| === 1: the only divisor is 1. Not derivable from an empty
      // factorisation, so it is handled explicitly.
      divisorCount = 1;
      divisorSum = 1;
    } else {
      let count = 1n;
      let sum = 1n;
      for (const { prime, exponent } of factors) {
        const p = BigInt(prime);
        const e = BigInt(exponent);
        count *= e + 1n;
        sum *= (p ** (e + 1n) - 1n) / (p - 1n);
      }
      divisorCount = toNumberOrString(count);
      divisorSum = toNumberOrString(sum);
    }

    const aliquot = BigInt(divisorSum) - bigAbs;
    classification = aliquot === bigAbs ? 'perfect' : aliquot > bigAbs ? 'abundant' : 'deficient';
  }

  const root = integerSqrt(bigAbs);
  const isPerfectSquare = root * root === bigAbs;

  // A non-negative integer is Fibonacci iff 5n^2 +/- 4 is a perfect square.
  let isFibonacci = false;
  if (n >= 0) {
    const fiveNsq = 5n * bigAbs * bigAbs;
    for (const candidate of [fiveNsq + 4n, fiveNsq - 4n]) {
      if (candidate < 0n) continue;
      const s = integerSqrt(candidate);
      if (s * s === candidate) {
        isFibonacci = true;
        break;
      }
    }
  }

  const digits = decimalDigits(n);

  return {
    input: n,
    absolute: abs,
    isNegative: n < 0,
    isZero: n === 0,
    isEven: n % 2 === 0,
    isPrime: abs >= 2 && isPrimeBig(bigAbs) && n > 0,
    factorization: factors,
    divisorCount,
    divisorSum,
    aliquotSum: divisorSum === null ? null : toNumberOrString(BigInt(divisorSum) - bigAbs),
    classification,
    isPerfectSquare,
    isFibonacci,
    digitCount: digits,
    digitSum: digitSumOf(n),
    digitalRoot: abs === 0 ? 0 : 1 + ((abs - 1) % 9),
    isPalindrome: abs.toString() === abs.toString().split('').reverse().join(''),
    representations: {
      binary: abs.toString(2),
      octal: abs.toString(8),
      hexadecimal: abs.toString(16).toUpperCase(),
      roman: toRoman(n),
    },
  };
}
