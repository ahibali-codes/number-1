/**
 * HTTP tests. The server is started on an ephemeral port per suite so the tests
 * exercise the real stack (routing, headers, JSON shape) rather than a mock.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

import { createHandler } from '../src/server.js';

let server;
let baseUrl;

before(async () => {
  server = createServer(createHandler());
  await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolvePromise) => server.close(resolvePromise));
});

describe('GET /api/health', () => {
  test('reports ok', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.name, 'number-one');
  });
});

describe('GET /api/meta', () => {
  test('documents the available endpoints', async () => {
    const body = await (await fetch(`${baseUrl}/api/meta`)).json();
    assert.ok(Array.isArray(body.endpoints));
    assert.ok(body.endpoints.some((endpoint) => endpoint.path === '/api/analyze'));
    assert.equal(typeof body.limits.min, 'number');
  });
});

describe('GET /api/analyze', () => {
  test('analyses a valid integer', async () => {
    const response = await fetch(`${baseUrl}/api/analyze?n=28`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.input, 28);
    assert.equal(body.classification, 'perfect');
    assert.equal(body.isPerfectSquare, false);
  });

  test('returns 400 with a helpful message for bad input', async () => {
    const response = await fetch(`${baseUrl}/api/analyze?n=abc`);
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.error, 'invalid_input');
    assert.match(body.message, /digits/i);
  });

  test('returns 400 when the parameter is missing', async () => {
    const response = await fetch(`${baseUrl}/api/analyze`);
    assert.equal(response.status, 400);
  });

  test('does not cache analysis responses', async () => {
    const response = await fetch(`${baseUrl}/api/analyze?n=7`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
});

describe('security headers', () => {
  test('are present on API responses', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  });
});

describe('routing and methods', () => {
  test('unknown API paths return 404 JSON', async () => {
    const response = await fetch(`${baseUrl}/api/nope`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.error, 'not_found');
  });

  test('non-GET methods return 405 with Allow', async () => {
    const response = await fetch(`${baseUrl}/api/analyze?n=1`, { method: 'POST' });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
  });
});

describe('static hosting', () => {
  test('serves the index page', async () => {
    const response = await fetch(`${baseUrl}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    const html = await response.text();
    assert.match(html, /Number One/);
  });

  test('blocks path traversal', async () => {
    const response = await fetch(`${baseUrl}/../package.json`, { redirect: 'manual' });
    assert.ok([403, 404].includes(response.status), `unexpected status ${response.status}`);
  });

  test('returns 404 for missing files', async () => {
    const response = await fetch(`${baseUrl}/does-not-exist.js`);
    assert.equal(response.status, 404);
  });
});
