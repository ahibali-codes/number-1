/**
 * Build-output checks.
 *
 * A broken module path is invisible to unit tests that import files directly,
 * but ships as a blank page. (That exact bug happened: the UI imported
 * `../src/store.js`, which resolves to `/src/store.js` — outside the deployed
 * `public/` output — so the page loaded with an empty month label.)
 *
 * These tests assert that everything the browser loads at runtime is reachable
 * from inside `public/`, which is the only thing that gets deployed.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');

const IMPORT_RE = /(?:^|\n)\s*(?:import|export)[\s\S]*?from\s+['"]([^'"]+)['"]/g;

/** Collect relative import targets from a module. */
function importsOf(file) {
  const source = readFileSync(file, 'utf8');
  const found = [];
  for (const match of source.matchAll(IMPORT_RE)) {
    found.push(match[1]);
  }
  return found.filter((spec) => spec.startsWith('.'));
}

/** Walk the module graph from an entry point inside public/. */
function resolveGraph(entry) {
  const seen = new Set();
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);

    for (const spec of importsOf(file)) {
      const target = resolve(dirname(file), spec);
      if (!existsSync(target)) {
        return { ok: false, file, spec, target };
      }
      const rel = relative(PUBLIC, target);
      if (rel.startsWith('..')) {
        return { ok: false, file, spec, target, outside: true };
      }
      queue.push(target);
    }
  }

  return { ok: true, files: [...seen] };
}

describe('deployed assets', () => {
  test('every module the browser loads lives inside public/', () => {
    const result = resolveGraph(join(PUBLIC, 'app.js'));

    assert.equal(
      result.ok,
      true,
      result.ok
        ? ''
        : `${relative(ROOT, result.file)} imports "${result.spec}", which resolves to ` +
          `${relative(ROOT, result.target)} — ` +
          (result.outside ? 'outside public/, so it is not deployed.' : 'which does not exist.'),
    );
  });

  test('index.html references only files that exist', () => {
    const html = readFileSync(join(PUBLIC, 'index.html'), 'utf8');
    const refs = [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map((m) => m[1]);

    assert.ok(refs.length > 0, 'index.html should reference at least one asset');

    for (const ref of refs) {
      if (ref.startsWith('//')) continue;
      const file = join(PUBLIC, ref.replace(/^\//, ''));
      assert.ok(existsSync(file), `index.html references ${ref}, which is missing from public/`);
    }
  });

  test('no browser module imports from outside public/', () => {
    const result = resolveGraph(join(PUBLIC, 'app.js'));
    assert.equal(result.ok, true);

    for (const file of result.files) {
      for (const spec of importsOf(file)) {
        const target = resolve(dirname(file), spec);
        assert.ok(
          !relative(PUBLIC, target).startsWith('..'),
          `${relative(ROOT, file)} imports ${spec} from outside public/`,
        );
      }
    }
  });
});
