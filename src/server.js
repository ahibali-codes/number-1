/**
 * HTTP layer for Number One.
 *
 * Deliberately dependency-free: Node's built-in `http` plus a small static file
 * server. The application logic lives in `analyze.js`; this file only handles
 * routing, input validation, response shaping and security headers.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyze } from './analyze.js';
import { parseInteger, MAX_SAFE_INTEGER, MIN_SAFE_INTEGER } from './parse.js';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const PUBLIC_DIR = join(ROOT, 'public');

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

/** Headers applied to every response. */
const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
});

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

/** @param {import('node:http').ServerResponse} res */
function sendHtml(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function health() {
  return {
    status: 'ok',
    name: 'number-one',
    uptimeSeconds: Math.round(process.uptime()),
  };
}

function meta() {
  return {
    name: 'Number One',
    description: 'Number theory for any integer in JavaScript’s safe range.',
    endpoints: [
      { method: 'GET', path: '/api/health', description: 'Liveness probe.' },
      { method: 'GET', path: '/api/meta', description: 'This document.' },
      {
        method: 'GET',
        path: '/api/analyze',
        query: { n: 'integer' },
        description: 'Analyse an integer.',
      },
    ],
    limits: { min: MIN_SAFE_INTEGER, max: MAX_SAFE_INTEGER },
  };
}

function handleAnalyze(url, res) {
  const parsed = parseInteger(url.searchParams.get('n'));

  if (!parsed.ok) {
    sendJson(res, 400, { error: 'invalid_input', message: parsed.message });
    return;
  }

  try {
    sendJson(res, 200, analyze(parsed.value));
  } catch (error) {
    // A failure here means a logic bug, not bad input. Do not leak internals.
    console.error('analyze failed', { n: parsed.value, error });
    sendJson(res, 500, { error: 'internal_error', message: 'Analysis failed. Please try again.' });
  }
}

/** Serve a file from `public/`, refusing traversal outside it. */
async function serveStatic(pathname, res, method) {
  const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const target = resolve(PUBLIC_DIR, relative);

  // `resolve` collapses `..`; anything outside PUBLIC_DIR is rejected.
  if (target !== PUBLIC_DIR && !target.startsWith(PUBLIC_DIR + sep)) {
    sendJson(res, 403, { error: 'forbidden', message: 'Path is outside the served directory.' });
    return;
  }

  let filePath = target;
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = join(filePath, 'index.html');
  } catch {
    sendJson(res, 404, { error: 'not_found', message: 'No such file.' });
    return;
  }

  try {
    const body = await readFile(filePath);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': CONTENT_TYPES[extname(filePath)] ?? 'application/octet-stream',
      'Content-Length': body.byteLength,
      'Cache-Control': 'public, max-age=0, must-revalidate',
    });
    res.end(method === 'HEAD' ? undefined : body);
  } catch {
    sendJson(res, 404, { error: 'not_found', message: 'No such file.' });
  }
}

/**
 * Build the request handler. Exported separately from the server so tests can
 * drive it without binding a port.
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void}
 */
export function createHandler() {
  return function handler(req, res) {
    // Only GET and HEAD are supported; anything else is a client error.
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'method_not_allowed', message: 'Only GET and HEAD are supported.' }, { Allow: 'GET, HEAD' });
      return;
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const { pathname } = url;

    if (pathname === '/api/health') return sendJson(res, 200, health());
    if (pathname === '/api/meta') return sendJson(res, 200, meta());
    if (pathname === '/api/analyze') return handleAnalyze(url, res);

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'not_found', message: `Unknown endpoint ${pathname}.` });
    }

    serveStatic(pathname, res, req.method).catch((error) => {
      console.error('static file failed', { pathname, error });
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'internal_error', message: 'Could not serve the file.' });
      } else {
        res.end();
      }
    });
  };
}

/** Start the server. @param {{ port?: number, host?: string }} [options] */
export function startServer({ port = Number(process.env.PORT) || 3000, host = '0.0.0.0' } = {}) {
  const server = createServer(createHandler());
  return new Promise((resolvePromise) => {
    server.listen(port, host, () => resolvePromise(server));
  });
}

// Run directly (`node src/server.js`) but stay importable from tests.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer(createHandler());
  server.listen(port, '0.0.0.0', () => {
    console.log(`Number One listening on http://0.0.0.0:${port}`);
  });
}
