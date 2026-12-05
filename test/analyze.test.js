/**
 * Tests for the number theory core.
 *
 * Known values are taken from published sequences so the tests document the
 * expected mathematics, not just whatever the implementation currently returns.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  analyze,
  isPrime,
  modPow,
  integerSqrt,
  toRoman,
  primeFactorization,
} from '../src/analyze.js';

describe('modPow', () => {
  test('computes modular exponentiation', () => {
    assert.equal(modPow(2n, 10n, 1000n), 24n); // 1024 % 1000
    assert.equal(modPow(3n, 0n, 7n), 1n);
    assert.equal(modPow(5n, 1n, 1n), 0n); // modulus 1 is always 0
  });

  test('handles large exponents without overflow', () => {
    // 2^100 mod 13 == 3 (Fermat: 2^12 == 1 mod 13, 100 = 8*12 + 4, 2^4 = 16 = 3)
    assert.equal(modPow(2n, 100n, 13n), 3n);
  });
});

describe('integerSqrt', () => {
  test('returns the floor square root', () => {
    assert.equal(integerSqrt(0n), 0n);
    assert.equal(integerSqrt(1n), 1n);
    assert.equal(integerSqrt(15n), 3n);
    assert.equal(integerSqrt(16n), 4n);
    assert.equal(integerSqrt(17n), 4n);
  });

  test('is exact for large perfect squares', () => {
    const big = 123456789n;
    assert.equal(integerSqrt(big * big), big);
  });

  test('rejects negative input', () => {
    assert.throws(() => integerSqrt(-1n), RangeError);
  });
});

describe('isPrime', () => {
  const primes = [2, 3, 5, 7, 11, 13, 97, 7919, 104729];
  const composites = [0, 1, 4, 6, 9, 15, 100, 7917, 104730];

  for (const p of primes) {
    test(`${p} is prime`, () => assert.equal(isPrime(p), true));
  }
  for (const c of composites) {
    test(`${c} is not prime`, () => assert.equal(isPrime(c), false));
  }

  test('agrees with a trial-division reference up to 1000', () => {
    const reference = (n) => {
      if (n < 2) return false;
      for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
      return true;
    };
    for (let n = 0; n <= 1000; n += 1) {
      assert.equal(isPrime(n), reference(n), `mismatch at ${n}`);
    }
  });

  test('identifies known pseudoprimes as composite', () => {
    // Carmichael numbers defeat naive Fermat tests.
    for (const n of [561, 1105, 1729, 2465, 2821, 6601, 8911]) {
      assert.equal(isPrime(n), false, `${n} is a Carmichael number`);
    }
  });

  test('handles large primes', () => {
    assert.equal(isPrime(2147483647), true); // 2^31 - 1, a Mersenne prime
    assert.equal(isPrime(1000000007), true);
    assert.equal(isPrime(1000000009), true);
    assert.equal(isPrime(1000000007 * 1000000009), false);
  });
});

describe('primeFactorization', () => {
  test('factorises small numbers', () => {
    assert.deepEqual(primeFactorization(1), []);
    assert.deepEqual(primeFactorization(2), [{ prime: 2, exponent: 1 }]);
    assert.deepEqual(primeFactorization(12), [
      { prime: 2, exponent: 2 },
      { prime: 3, exponent: 1 },
    ]);
    assert.deepEqual(primeFactorization(360), [
      { prime: 2, exponent: 3 },
      { prime: 3, exponent: 2 },
      { prime: 5, exponent: 1 },
    ]);
  });

  test('treats negative numbers by magnitude', () => {
    assert.deepEqual(primeFactorization(-12), primeFactorization(12));
  });

  test('reconstructs the original number', () => {
    for (const n of [97, 1001, 65536, 999983, 2 ** 20]) {
      const product = primeFactorization(n).reduce(
        (acc, { prime, exponent }) => acc * prime ** exponent,
        1,
      );
      assert.equal(product, n);
    }
  });
});

describe('toRoman', () => {
  test('converts known values', () => {
    assert.equal(toRoman(1), 'I');
    assert.equal(toRoman(4), 'IV');
    assert.equal(toRoman(9), 'IX');
    assert.equal(toRoman(14), 'XIV');
    assert.equal(toRoman(1990), 'MCMXC');
    assert.equal(toRoman(2026), 'MMXXVI');
    assert.equal(toRoman(3999), 'MMMCMXCIX');
  });

  test('returns null outside the representable range', () => {
    assert.equal(toRoman(0), null);
    assert.equal(toRoman(-5), null);
    assert.equal(toRoman(4000), null);
    assert.equal(toRoman(1.5), null);
  });
});

describe('analyze', () => {
  test('identifies a perfect number', () => {
    const result = analyze(28);
    assert.equal(result.classification, 'perfect');
    assert.equal(result.divisorSum, 56);
    assert.equal(result.aliquotSum, 28);
    assert.equal(result.divisorCount, 6);
  });

  test('identifies abundant and deficient numbers', () => {
    assert.equal(analyze(12).classification, 'abundant');
    assert.equal(analyze(8).classification, 'deficient');
    assert.equal(analyze(100).classification, 'abundant');
  });

  test('reports 1 as deficient with a single divisor', () => {
    const result = analyze(1);
    assert.equal(result.divisorCount, 1);
    assert.equal(result.divisorSum, 1);
    assert.equal(result.classification, 'deficient');
  });

  test('flags squares and non-squares', () => {
    assert.equal(analyze(16).isPerfectSquare, true);
    assert.equal(analyze(15).isPerfectSquare, false);
    assert.equal(analyze(0).isPerfectSquare, true);
  });

  test('detects Fibonacci numbers', () => {
    for (const n of [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144]) {
      assert.equal(analyze(n).isFibonacci, true, `${n} is Fibonacci`);
    }
    for (const n of [4, 6, 7, 9, 10, 100]) {
      assert.equal(analyze(n).isFibonacci, false, `${n} is not Fibonacci`);
    }
  });

  test('formats representations in several bases', () => {
    const result = analyze(255);
    assert.equal(result.representations.binary, '11111111');
    assert.equal(result.representations.octal, '377');
    assert.equal(result.representations.hexadecimal, 'FF');
    assert.equal(result.representations.roman, 'CCLV');
  });

  test('handles zero and negatives safely', () => {
    const zero = analyze(0);
    assert.equal(zero.isZero, true);
    assert.equal(zero.isEven, true);
    assert.equal(zero.digitalRoot, 0);
    assert.equal(zero.factorization.length, 0);
    assert.equal(zero.representations.roman, null);

    const negative = analyze(-7);
    assert.equal(negative.isNegative, true);
    assert.equal(negative.isPrime, false);
    assert.equal(negative.absolute, 7);
    assert.equal(negative.factorization[0].prime, 7);
  });

  test('round-trips a wide range without throwing', () => {
    for (let n = -200; n <= 200; n += 1) {
      const result = analyze(n);
      assert.equal(typeof result.isPrime, 'boolean');
      assert.ok(result.divisorSum === null || Number(result.divisorSum) > 0);
    }
  });
});
