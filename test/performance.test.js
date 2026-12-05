/**
 * Performance guards.
 *
 * These are not micro-benchmarks; they only catch catastrophic regressions
 * (e.g. replacing Pollard's rho with trial division), so the bounds are
 * deliberately loose to avoid flakiness on shared CI runners.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { analyze, isPrime } from '../src/analyze.js';

describe('performance', () => {
  test('factors a worst-case semiprime near the safe-integer limit', () => {
    // Product of the two largest primes below 2^26.5: the hardest input the
    // API will realistically see, since both factors are near sqrt(2^53).
    const n = 94906249 * 94906247;
    assert.ok(Number.isSafeInteger(n), 'test input must be a safe integer');

    const started = performance.now();
    const result = analyze(n);
    const elapsed = performance.now() - started;

    assert.deepEqual(result.factorization, [
      { prime: 94906247, exponent: 1 },
      { prime: 94906249, exponent: 1 },
    ]);
    assert.ok(elapsed < 2000, `factorisation took ${elapsed.toFixed(0)}ms, expected < 2000ms`);
  });

  test('primality is fast on a large prime', () => {
    const started = performance.now();
    assert.equal(isPrime(2147483647), true);
    const elapsed = performance.now() - started;
    assert.ok(elapsed < 100, `isPrime took ${elapsed.toFixed(0)}ms, expected < 100ms`);
  });
});
