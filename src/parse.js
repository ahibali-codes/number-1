/**
 * Integer parsing and validation for user-supplied input.
 *
 * Kept separate from `analyze` so the rules for what counts as a valid number
 * are testable in isolation and shared by every entry point.
 */

/** Smallest and largest integers JavaScript represents exactly. */
export const MIN_SAFE_INTEGER = -(2 ** 53 - 1);
export const MAX_SAFE_INTEGER = 2 ** 53 - 1;

/** Digits only, with an optional sign. Rejects decimals, commas, exponents. */
const INTEGER_PATTERN = /^[+-]?\d+$/;

/**
 * Parse a raw string into a safe integer.
 *
 * @param {unknown} raw
 * @returns {{ ok: true, value: number } | { ok: false, message: string }}
 */
export function parseInteger(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return {
      ok: false,
      message: 'Provide an integer with the "n" query parameter, e.g. /api/analyze?n=28.',
    };
  }

  const text = raw.trim();

  if (!INTEGER_PATTERN.test(text)) {
    return {
      ok: false,
      message: '"n" must be written with digits only: no decimals, separators or exponents.',
    };
  }

  const value = Number(text);

  if (!Number.isSafeInteger(value)) {
    return {
      ok: false,
      message: `"n" must be a safe integer between ${MIN_SAFE_INTEGER} and ${MAX_SAFE_INTEGER}.`,
    };
  }

  return { ok: true, value };
}
