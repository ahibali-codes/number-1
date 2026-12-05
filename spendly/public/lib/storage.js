/**
 * Persistence layer: localStorage with an in-memory fallback.
 *
 * The fallback keeps the app usable in private windows that block storage, and
 * means a corrupt value can never take the whole page down.
 */
import { migrateState, createState } from './store.js';

const KEY = 'spendly.state.v1';

let memory = createState();
let usingMemory = false;

function storage() {
  try {
    const probe = '__spendly_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    usingMemory = true;
    return null;
  }
}

const backend = typeof window !== 'undefined' ? storage() : null;

export function isPersistent() {
  return backend !== null && !usingMemory;
}

export function load() {
  if (!backend) return memory;
  try {
    const raw = backend.getItem(KEY);
    if (!raw) return createState();
    return migrateState(JSON.parse(raw));
  } catch {
    // Corrupt or unreadable value: start clean rather than crash.
    return createState();
  }
}

export function save(state) {
  memory = state;
  if (!backend) return;
  try {
    backend.setItem(KEY, JSON.stringify(state));
  } catch {
    usingMemory = true;
  }
}

export function clear() {
  memory = createState();
  if (backend) {
    try {
      backend.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }
  return memory;
}
