/**
 * Repository health checks.
 *
 * There is no application code yet, so these tests guard the foundation
 * instead: the docs exist and are real, the ignore rules protect against
 * committing dependencies and secrets, and the manifest stays valid.
 *
 * As the application grows, keep these and add unit tests alongside them.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const exists = (rel) => existsSync(join(ROOT, rel));

describe('required files', () => {
  for (const file of [
    'README.md',
    'LICENSE',
    '.gitignore',
    'CONTRIBUTING.md',
    'package.json',
  ]) {
    test(`${file} exists`, () => {
      assert.ok(exists(file), `${file} is missing from the repository root`);
    });
  }
});

describe('README.md', () => {
  const readme = read('README.md');

  test('is more than a bare placeholder', () => {
    assert.ok(
      readme.trim().length > 200,
      'README.md looks like a placeholder; it should explain the project',
    );
  });

  test('documents requirements, setup, API and license', () => {
    for (const heading of [
      '## Requirements',
      '## Getting started',
      '## API',
      '## Testing',
      '## License',
    ]) {
      assert.ok(readme.includes(heading), `README.md is missing "${heading}"`);
    }
  });

  test('ends with a trailing newline', () => {
    assert.ok(readme.endsWith('\n'), 'README.md should end with a newline');
  });
});

describe('.gitignore', () => {
  const ignore = read('.gitignore');

  test('ignores dependencies and secrets', () => {
    for (const entry of ['node_modules/', '.env', '.env.*']) {
      assert.ok(ignore.includes(entry), `.gitignore should ignore ${entry}`);
    }
  });

  test('keeps .env.example committable', () => {
    assert.ok(
      ignore.includes('!.env.example'),
      '.gitignore should re-include .env.example so it can be documented',
    );
  });
});

describe('package.json', () => {
  const pkg = JSON.parse(read('package.json'));

  test('is valid JSON with a name and test script', () => {
    assert.equal(typeof pkg.name, 'string');
    assert.ok(pkg.name.length > 0);
    assert.equal(typeof pkg.scripts?.test, 'string');
  });

  test('declares a minimum Node version', () => {
    assert.equal(typeof pkg.engines?.node, 'string');
  });

  test('is private (not accidentally publishable)', () => {
    assert.equal(pkg.private, true);
  });
});

describe('LICENSE', () => {
  test('names a license', () => {
    assert.match(read('LICENSE'), /MIT License/);
  });
});

describe('no committed secrets', () => {
  test('no .env file is tracked', () => {
    assert.ok(!exists('.env'), '.env must never be committed');
  });
});
