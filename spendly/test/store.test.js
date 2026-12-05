import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  createState,
  validateExpense,
  addExpense,
  updateExpense,
  deleteExpense,
  setBudget,
  monthlyTotal,
  expensesInMonth,
  byCategory,
  budgetStatus,
  monthsWithData,
  toCSV,
  migrateState,
  toCents,
  MAX_AMOUNT,
} from '../public/lib/store.js';

const valid = { amount: '12.50', category: 'Food', note: 'Lunch', date: '2026-03-04' };

/** Build a state from a list of drafts. */
function seed(...drafts) {
  return drafts.reduce((state, draft) => addExpense(state, draft).state, createState());
}

describe('toCents', () => {
  test('avoids floating point drift', () => {
    assert.equal(toCents(0.1) + toCents(0.2), toCents(0.3));
    assert.equal(toCents('12.50'), 1250);
  });
});

describe('validateExpense', () => {
  test('accepts a complete draft', () => {
    const result = validateExpense(valid);
    assert.equal(result.ok, true);
    assert.equal(result.value.amount, 12.5);
    assert.equal(result.value.category, 'Food');
  });

  test('rejects missing, zero and negative amounts', () => {
    for (const amount of ['', null, undefined, '0', '-5']) {
      const result = validateExpense({ ...valid, amount });
      assert.equal(result.ok, false, `amount ${amount} should fail`);
      assert.ok(result.errors.amount);
    }
  });

  test('rejects non-numeric and oversized amounts', () => {
    assert.equal(validateExpense({ ...valid, amount: 'abc' }).ok, false);
    assert.equal(validateExpense({ ...valid, amount: String(MAX_AMOUNT + 1) }).ok, false);
  });

  test('rejects a missing category', () => {
    assert.equal(validateExpense({ ...valid, category: '  ' }).ok, false);
  });

  test('rejects impossible dates but accepts leap days', () => {
    assert.equal(validateExpense({ ...valid, date: '2026-02-30' }).ok, false);
    assert.equal(validateExpense({ ...valid, date: '2024-02-29' }).ok, true);
    assert.equal(validateExpense({ ...valid, date: '2026-02-29' }).ok, false);
    assert.equal(validateExpense({ ...valid, date: '04/03/2026' }).ok, false);
  });

  test('caps note length', () => {
    assert.equal(validateExpense({ ...valid, note: 'x'.repeat(201) }).ok, false);
    assert.equal(validateExpense({ ...valid, note: 'x'.repeat(200) }).ok, true);
  });

  test('reports every bad field at once', () => {
    const result = validateExpense({ amount: '', category: '', date: 'nope' });
    assert.equal(result.ok, false);
    assert.deepEqual(Object.keys(result.errors).sort(), ['amount', 'category', 'date']);
  });
});

describe('addExpense', () => {
  test('assigns incrementing ids without mutating the input', () => {
    const start = createState();
    const first = addExpense(start, valid);
    const second = addExpense(first.state, { ...valid, amount: '3' });

    assert.equal(first.expense.id, 1);
    assert.equal(second.expense.id, 2);
    assert.equal(start.expenses.length, 0, 'original state must be untouched');
  });

  test('keeps ids unique after deletion', () => {
    const state = seed(valid, valid, valid);
    const afterDelete = deleteExpense(state, 2).state;
    const added = addExpense(afterDelete, valid);
    assert.equal(added.expense.id, 4);
  });

  test('returns errors and the original state when invalid', () => {
    const start = createState();
    const result = addExpense(start, { ...valid, amount: '-1' });
    assert.equal(result.ok, false);
    assert.equal(result.state, start);
  });
});

describe('updateExpense', () => {
  test('replaces fields by id', () => {
    const state = seed(valid, { ...valid, amount: '5', category: 'Fun' });
    const result = updateExpense(state, 2, { ...valid, amount: '9.99', category: 'Bills' });
    assert.equal(result.ok, true);
    assert.equal(result.state.expenses[1].amount, 9.99);
    assert.equal(result.state.expenses[1].category, 'Bills');
    assert.equal(result.state.expenses[0].amount, 12.5, 'other rows unchanged');
  });

  test('rejects unknown ids', () => {
    const result = updateExpense(seed(valid), 99, valid);
    assert.equal(result.ok, false);
    assert.ok(result.errors.id);
  });

  test('rejects invalid drafts', () => {
    const result = updateExpense(seed(valid), 1, { ...valid, amount: '0' });
    assert.equal(result.ok, false);
    assert.ok(result.errors.amount);
  });
});

describe('deleteExpense', () => {
  test('removes the row', () => {
    const state = seed(valid, valid);
    const result = deleteExpense(state, 1);
    assert.equal(result.ok, true);
    assert.equal(result.state.expenses.length, 1);
  });

  test('reports a miss instead of pretending success', () => {
    assert.equal(deleteExpense(seed(valid), 42).ok, false);
  });
});

describe('setBudget', () => {
  test('sets, clears and validates', () => {
    const withBudget = setBudget(createState(), '500');
    assert.equal(withBudget.state.budget, 500);
    assert.equal(setBudget(withBudget.state, null).state.budget, null);
    assert.equal(setBudget(createState(), '-1').ok, false);
    assert.equal(setBudget(createState(), 0).state.budget, 0);
  });
});

describe('month filtering and totals', () => {
  const state = seed(
    { amount: '10', category: 'Food', date: '2026-03-01' },
    { amount: '20', category: 'Food', date: '2026-03-15' },
    { amount: '5.50', category: 'Fun', date: '2026-03-20' },
    { amount: '100', category: 'Bills', date: '2026-02-10' },
  );

  test('filters by month', () => {
    assert.equal(expensesInMonth(state, '2026-03').length, 3);
    assert.equal(expensesInMonth(state, '2026-02').length, 1);
    assert.equal(expensesInMonth(state, '2026-04').length, 0);
  });

  test('sorts newest first', () => {
    const dates = expensesInMonth(state, '2026-03').map((item) => item.date);
    assert.deepEqual(dates, ['2026-03-20', '2026-03-15', '2026-03-01']);
  });

  test('totals a month exactly', () => {
    assert.equal(monthlyTotal(state, '2026-03'), 35.5);
    assert.equal(monthlyTotal(state, '2026-02'), 100);
    assert.equal(monthlyTotal(state, '2026-09'), 0);
  });

  test('groups by category, largest first', () => {
    assert.deepEqual(byCategory(state, '2026-03'), [
      { category: 'Food', total: 30 },
      { category: 'Fun', total: 5.5 },
    ]);
  });

  test('lists months with data, newest first', () => {
    assert.deepEqual(monthsWithData(state), ['2026-03', '2026-02']);
  });
});

describe('budgetStatus', () => {
  const state = seed({ amount: '80', category: 'Food', date: '2026-03-01' });

  test('is null when no budget is set', () => {
    assert.deepEqual(budgetStatus(state, '2026-03'), {
      spent: 80,
      budget: null,
      remaining: null,
      percent: null,
      over: false,
    });
  });

  test('reports remaining and percentage under budget', () => {
    const result = budgetStatus(setBudget(state, 100).state, '2026-03');
    assert.equal(result.remaining, 20);
    assert.equal(result.percent, 80);
    assert.equal(result.over, false);
  });

  test('flags overspend', () => {
    const result = budgetStatus(setBudget(state, 50).state, '2026-03');
    assert.equal(result.remaining, -30);
    assert.equal(result.over, true);
  });

  test('does not divide by a zero budget', () => {
    const result = budgetStatus(setBudget(state, 0).state, '2026-03');
    assert.equal(result.percent, 0);
    assert.equal(result.over, true);
  });
});

describe('toCSV', () => {
  test('writes a header and sorted rows', () => {
    const csv = toCSV(seed(
      { amount: '2', category: 'Fun', date: '2026-03-02' },
      { amount: '1.5', category: 'Food', date: '2026-03-01' },
    ));
    const lines = csv.split('\n');
    assert.equal(lines[0], 'Date,Category,Amount,Note');
    assert.equal(lines[1].startsWith('2026-03-01,Food,1.50'), true);
  });

  test('escapes commas, quotes and newlines', () => {
    const csv = toCSV(seed({ amount: '1', category: 'Food', note: 'a,b "c"\nd', date: '2026-03-01' }));
    assert.ok(csv.includes('"a,b ""c""\nd"'));
  });
});

describe('migrateState', () => {
  test('returns an empty state for garbage', () => {
    for (const raw of [null, undefined, 'x', [], { expenses: 'nope' }]) {
      assert.deepEqual(migrateState(raw), createState());
    }
  });

  test('repairs individual bad rows and drops non-positive amounts', () => {
    const migrated = migrateState({
      expenses: [
        { id: 1, amount: 5, category: 'Food', date: '2026-03-01', note: 'ok' },
        { amount: 0, category: 'x', date: '2026-03-01' },
        { amount: 3, category: 5, date: 'bad-date' },
      ],
      budget: 100,
    });
    assert.equal(migrated.expenses.length, 2);
    assert.equal(migrated.expenses[1].category, 'Other');
    assert.equal(migrated.expenses[1].date, '1970-01-01');
    assert.equal(migrated.budget, 100);
  });

  test('drops an invalid budget', () => {
    assert.equal(migrateState({ expenses: [], budget: -5 }).budget, null);
  });
});
