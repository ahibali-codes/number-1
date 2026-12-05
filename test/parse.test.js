import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { parseInteger, MAX_SAFE_INTEGER, MIN_SAFE_INTEGER } from '../src/parse.js';

describe('parseInteger', () => {
  test('accepts plain integers', () => {
    for (const [raw, expected] of [
      ['0', 0],
      ['7', 7],
      ['-7', -7],
      ['+7', 7],
      ['  42  ', 42],
      ['007', 7],
    ]) {
      const result = parseInteger(raw);
      assert.equal(result.ok, true, `"${raw}" should parse`);
      assert.equal(result.value, expected);
    }
  });

  test('rejects non-integer syntax', () => {
    for (const raw of ['1.5', '1e3', '1,000', '0x10', 'abc', '', '   ', '--1', '1 2', 'NaN', 'Infinity']) {
      const result = parseInteger(raw);
      assert.equal(result.ok, false, `"${raw}" should be rejected`);
      assert.equal(typeof result.message, 'string');
      assert.ok(result.message.length > 0);
    }
  });

  test('rejects non-string input', () => {
    for (const raw of [null, undefined, 7, {}, []]) {
      assert.equal(parseInteger(raw).ok, false);
    }
  });

  test('rejects values outside the safe integer range', () => {
    const tooBig = String(MAX_SAFE_INTEGER + 1);
    const tooSmall = String(MIN_SAFE_INTEGER - 1);
    assert.equal(parseInteger(tooBig).ok, false);
    assert.equal(parseInteger(tooSmall).ok, false);
  });

  test('accepts the exact boundaries', () => {
    assert.equal(parseInteger(String(MAX_SAFE_INTEGER)).ok, true);
    assert.equal(parseInteger(String(MIN_SAFE_INTEGER)).ok, true);
  });
});
