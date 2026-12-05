/**
 * Vercel entry point.
 *
 * Vercel calls a Node function with the standard (req, res) pair, which is
 * exactly what `createHandler()` returns. Keeping this file this thin means the
 * server behaviour under test is the same behaviour deployed.
 */
import { createHandler } from '../src/server.js';

export default createHandler();
