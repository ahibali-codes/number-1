/**
 * End-to-end-ish tests for the Spendly UI controller.
 *
 * No browser in CI, so `app.js` is driven through a DOM stub. This catches the
 * failures that matter: a missing element id, a crash on submit, a broken
 * delete, or a wrong total after adding rows — the things a user would hit
 * within ten seconds of opening the page.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

/* ------------------------------------------------------------------ DOM stub */

function createNode(tag = 'div') {
  const node = {
    tagName: tag.toUpperCase(),
    textContent: '',
    value: '',
    hidden: false,
    className: '',
    style: {},
    type: '',
    dataset: {},
    children: [],
    attributes: {},
    listeners: {},
    focus() {},
    scrollIntoView() {},
    close() { this.open = false; },
    showModal() { this.open = true; },
    reset() {
      if (this === globalThis.document.getElementById('expense-form')) {
        for (const id of ['amount', 'note']) {
          const field = globalThis.document.getElementById(id);
          if (field) field.value = '';
        }
      }
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return this.attributes[name] ?? null; },
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(type, handler) { (this.listeners[type] ??= []).push(handler); },
    dispatch(type, event = {}) {
      for (const handler of this.listeners[type] ?? []) {
        handler({ preventDefault() {}, target: this, ...event });
      }
    },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes.flat().filter(Boolean); },
    get classList() {
      const self = this;
      return {
        add(name) { if (!self.className.includes(name)) self.className += ` ${name}`; },
        remove(name) { self.className = self.className.replace(name, '').trim(); },
        toggle(name, force) {
          const has = self.className.includes(name);
          const should = force === undefined ? !has : force;
          if (should && !has) self.className += ` ${name}`;
          if (!should && has) self.className = self.className.replace(name, '').trim();
        },
      };
    },
  };
  return node;
}

const IDS = [
  'month-label', 'month-summary', 'prev-month', 'next-month', 'storage-note',
  'expense-form', 'amount', 'category', 'date', 'note', 'submit-btn', 'cancel-edit',
  'amount-error', 'category-error', 'date-error', 'note-error',
  'expense-list', 'empty-state', 'count-badge',
  'category-chart', 'chart-empty',
  'budget-panel', 'budget-label', 'budget-percent', 'budget-bar', 'budget-bar-wrap', 'budget-remaining',
  'open-budget', 'budget-dialog', 'budget-form', 'budget-input', 'budget-error', 'budget-cancel',
  'export-csv',
];

function buildDocument() {
  const nodes = new Map();
  for (const id of IDS) {
    const tag = id === 'expense-form' || id === 'budget-form' ? 'form'
      : id.startsWith('prev') || id.startsWith('next') || id.includes('cancel') || id.includes('budget-') || id === 'export-csv' || id === 'open-budget' ? 'button'
      : id === 'expense-list' || id === 'category-chart' ? 'ul'
      : id === 'budget-dialog' ? 'dialog'
      : 'div';
    const node = createNode(tag);
    node.id = id;
    nodes.set(id, node);
  }
  return nodes;
}

let nodes;
let store;
let docListeners;

function installGlobals() {
  nodes = buildDocument();
  store = new Map();
  docListeners = {};

  globalThis.document = {
    getElementById: (id) => nodes.get(id) ?? null,
    createElement: (tag) => createNode(tag),
    addEventListener: (type, handler) => { (docListeners[type] ??= []).push(handler); },
    querySelector: () => null,
  };

  globalThis.window = {
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
  };

  globalThis.Blob = class { constructor(parts) { this.parts = parts; } };
  globalThis.URL.createObjectURL = () => 'blob:mock';
  globalThis.URL.revokeObjectURL = () => {};
}

const el = (id) => nodes.get(id);

/** Fill the form and submit it. */
function submitExpense({ amount, category = 'Food', date, note = '' }) {
  el('amount').value = amount;
  el('category').value = category;
  el('date').value = date;
  el('note').value = note;
  el('expense-form').dispatch('submit');
}

let moduleVersion = 0;

async function loadApp() {
  moduleVersion += 1;
  await import(`../public/app.js?test=${moduleVersion}`);
}

function savedState() {
  const raw = store.get('spendly.state.v1');
  return raw ? JSON.parse(raw) : null;
}

/* -------------------------------------------------------------------- tests */

describe('Spendly UI', () => {
  beforeEach(() => {
    installGlobals();
  });

  test('boots without throwing and renders an empty month', async () => {
    await loadApp();
    assert.ok(el('month-label').textContent.length > 0, 'month label should be set');
    assert.equal(el('count-badge').textContent, '0');
    assert.equal(el('empty-state').hidden, false);
    assert.equal(el('budget-panel').hidden, true);
  });

  test('adds an expense, updates the list and persists it', async () => {
    await loadApp();
    const today = new Date().toISOString().slice(0, 10);

    submitExpense({ amount: '250.75', date: today, note: 'Groceries' });

    assert.equal(el('count-badge').textContent, '1');
    assert.equal(el('empty-state').hidden, true);
    assert.equal(el('expense-list').children.length, 1);

    const saved = savedState();
    assert.equal(saved.expenses.length, 1);
    assert.equal(saved.expenses[0].amount, 250.75);
    assert.equal(saved.expenses[0].note, 'Groceries');
  });

  test('shows field errors and saves nothing for bad input', async () => {
    await loadApp();
    el('amount').value = '';
    el('date').value = '';
    el('expense-form').dispatch('submit');

    assert.ok(el('amount-error').textContent.length > 0);
    assert.ok(el('date-error').textContent.length > 0);
    assert.equal(savedState(), null, 'nothing should be persisted');
  });

  test('deletes an expense', async () => {
    await loadApp();
    const today = new Date().toISOString().slice(0, 10);
    submitExpense({ amount: '10', date: today, note: 'Coffee' });

    const row = el('expense-list').children[0];
    const deleteBtn = row.children.find((child) => child.className?.includes('expense-actions'))
      ?.children.find((child) => child.className?.includes('danger'));
    assert.ok(deleteBtn, 'delete button should exist');
    deleteBtn.dispatch('click');

    assert.equal(el('count-badge').textContent, '0');
    assert.equal(savedState().expenses.length, 0);
  });

  test('sets a budget and reflects overspend', async () => {
    await loadApp();
    const today = new Date().toISOString().slice(0, 10);
    submitExpense({ amount: '500', date: today, note: 'Rent' });

    el('budget-input').value = '200';
    el('budget-form').dispatch('submit');

    assert.equal(el('budget-panel').hidden, false);
    assert.match(el('budget-remaining').textContent, /over budget/i);
    assert.equal(savedState().budget, 200);
  });

  test('rejects a negative budget', async () => {
    await loadApp();
    el('budget-input').value = '-50';
    el('budget-form').dispatch('submit');
    assert.ok(el('budget-error').textContent.length > 0);
  });

  test('groups the chart by category', async () => {
    await loadApp();
    const today = new Date().toISOString().slice(0, 10);
    submitExpense({ amount: '100', category: 'Food', date: today });
    submitExpense({ amount: '50', category: 'Transport', date: today });

    assert.equal(el('category-chart').children.length, 2);
    assert.equal(el('chart-empty').hidden, true);
  });

  test('changes month with the arrows', async () => {
    await loadApp();
    const before = el('month-label').textContent;
    el('next-month').dispatch('click');
    const after = el('month-label').textContent;
    assert.notEqual(before, after, 'month should advance');
  });

  test('escapes hostile notes instead of rendering markup', async () => {
    await loadApp();
    const today = new Date().toISOString().slice(0, 10);
    const hostile = '<img src=x onerror=alert(1)>';
    submitExpense({ amount: '5', date: today, note: hostile });

    const row = el('expense-list').children[0];
    const noteSpan = row.children[0].children[0].children[0];
    assert.equal(noteSpan.textContent, hostile);
    assert.equal(noteSpan.children.length, 0, 'no child nodes created from text');
  });

  test('recovers from corrupt stored data', async () => {
    store.set('spendly.state.v1', 'not json at all');
    await loadApp();
    assert.equal(el('count-badge').textContent, '0');
  });
});
