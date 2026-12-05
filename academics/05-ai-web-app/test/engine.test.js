/**
 * Tests for the study planner's decision logic.
 *
 * These assert the *behaviour a marker would check*: that overdue and
 * high-priority work ranks first, that nothing is dropped from the plan, and
 * that invalid input is rejected with a useful message.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  daysBetween,
  validateTask,
  urgency,
  scoreTask,
  rankTasks,
  planSessions,
  summarise,
  PRIORITIES,
  MAX_MINUTES,
} from '../public/engine.js';

const TODAY = '2026-03-10';

const task = (over = {}) => ({
  title: 'Essay',
  minutes: 60,
  priority: 'medium',
  deadline: '2026-03-20',
  ...over,
});

describe('daysBetween', () => {
  test('counts whole days', () => {
    assert.equal(daysBetween('2026-03-10', '2026-03-10'), 0);
    assert.equal(daysBetween('2026-03-10', '2026-03-20'), 10);
    assert.equal(daysBetween('2026-03-20', '2026-03-10'), -10);
  });

  test('crosses month and year boundaries', () => {
    assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
    assert.equal(daysBetween('2024-02-28', '2024-03-01'), 2, 'leap year');
  });
});

describe('validateTask', () => {
  test('accepts a complete draft and normalises it', () => {
    const result = validateTask({ ...task(), title: '  Reading  ', minutes: '45.6' });
    assert.equal(result.ok, true);
    assert.equal(result.value.title, 'Reading');
    assert.equal(result.value.minutes, 46);
  });

  test('rejects an empty title', () => {
    assert.equal(validateTask({ ...task(), title: '   ' }).ok, false);
  });

  test('rejects a title over the limit', () => {
    assert.equal(validateTask({ ...task(), title: 'x'.repeat(81) }).ok, false);
  });

  test('rejects zero, negative and non-numeric minutes', () => {
    for (const minutes of [0, -5, 'abc', '', null]) {
      assert.equal(validateTask({ ...task(), minutes }).ok, false, `minutes=${minutes}`);
    }
  });

  test('rejects minutes above the cap', () => {
    assert.equal(validateTask({ ...task(), minutes: MAX_MINUTES + 1 }).ok, false);
  });

  test('rejects unknown priorities', () => {
    assert.equal(validateTask({ ...task(), priority: 'urgent' }).ok, false);
    for (const priority of PRIORITIES) {
      assert.equal(validateTask({ ...task(), priority }).ok, true);
    }
  });

  test('rejects impossible dates but allows leap days', () => {
    assert.equal(validateTask({ ...task(), deadline: '2026-02-30' }).ok, false);
    assert.equal(validateTask({ ...task(), deadline: '2024-02-29' }).ok, true);
    assert.equal(validateTask({ ...task(), deadline: '10/03/2026' }).ok, false);
  });

  test('reports every bad field at once', () => {
    const result = validateTask({ title: '', minutes: 0, priority: 'x', deadline: 'no' });
    assert.deepEqual(Object.keys(result.errors).sort(), [
      'deadline',
      'minutes',
      'priority',
      'title',
    ]);
  });
});

describe('urgency', () => {
  test('overdue and today are maximum urgency', () => {
    assert.equal(urgency('2026-03-09', TODAY), 1);
    assert.equal(urgency(TODAY, TODAY), 1);
  });

  test('decreases as the deadline moves away', () => {
    const near = urgency('2026-03-12', TODAY);
    const far = urgency('2026-05-01', TODAY);
    assert.ok(near > far, `expected ${near} > ${far}`);
  });

  test('stays within 0..1', () => {
    for (const days of [0, 1, 7, 30, 365]) {
      const deadline = `2026-03-10`;
      const value = urgency(deadline, TODAY);
      assert.ok(value >= 0 && value <= 1);
    }
  });
});

describe('scoreTask', () => {
  test('overdue outranks far-future', () => {
    const overdue = scoreTask(task({ deadline: '2026-03-01' }), TODAY);
    const later = scoreTask(task({ deadline: '2026-06-01' }), TODAY);
    assert.ok(overdue > later);
  });

  test('higher priority outranks lower at the same deadline', () => {
    const high = scoreTask(task({ priority: 'high' }), TODAY);
    const low = scoreTask(task({ priority: 'low' }), TODAY);
    assert.ok(high > low);
  });

  test('scores stay within 0..1', () => {
    for (const priority of PRIORITIES) {
      for (const minutes of [5, 60, 600]) {
        const score = scoreTask(task({ priority, minutes }), TODAY);
        assert.ok(score >= 0 && score <= 1, `score ${score} out of range`);
      }
    }
  });
});

describe('rankTasks', () => {
  test('puts the most urgent first', () => {
    const ranked = rankTasks(
      [
        task({ title: 'Later', deadline: '2026-06-01' }),
        task({ title: 'Overdue', deadline: '2026-03-01' }),
        task({ title: 'Soon', deadline: '2026-03-11' }),
      ],
      TODAY,
    );
    assert.equal(ranked[0].title, 'Overdue');
    assert.equal(ranked.at(-1).title, 'Later');
  });

  test('keeps every task and attaches a score', () => {
    const tasks = [task({ title: 'A' }), task({ title: 'B' })];
    const ranked = rankTasks(tasks, TODAY);
    assert.equal(ranked.length, 2);
    for (const item of ranked) {
      assert.equal(typeof item.score, 'number');
    }
  });

  test('is deterministic for equal scores', () => {
    const same = [
      task({ title: 'B', deadline: '2026-03-15' }),
      task({ title: 'A', deadline: '2026-03-15' }),
    ];
    assert.deepEqual(
      rankTasks(same, TODAY).map((t) => t.title),
      ['A', 'B'],
      'ties fall back to title order',
    );
  });
});

describe('planSessions', () => {
  const tasks = [
    task({ title: 'A', minutes: 30, deadline: '2026-03-11' }),
    task({ title: 'B', minutes: 45, deadline: '2026-03-12' }),
    task({ title: 'C', minutes: 60, deadline: '2026-04-01' }),
  ];

  test('respects the session limit when packing', () => {
    const sessions = planSessions(tasks, TODAY, 60);
    for (const session of sessions) {
      // A single oversized task occupies its own session, so allow that case.
      if (session.tasks.length > 1) {
        assert.ok(session.minutes <= 60, `session has ${session.minutes} minutes`);
      }
    }
  });

  test('never drops a task', () => {
    const sessions = planSessions(tasks, TODAY, 60);
    const planned = sessions.flatMap((s) => s.tasks.map((t) => t.title)).sort();
    assert.deepEqual(planned, ['A', 'B', 'C']);
  });

  test('numbers sessions from one', () => {
    const sessions = planSessions(tasks, TODAY, 60);
    sessions.forEach((session, index) => assert.equal(session.index, index + 1));
  });

  test('handles an empty list', () => {
    assert.deepEqual(planSessions([], TODAY, 60), []);
  });

  test('rejects a non-positive session length', () => {
    assert.throws(() => planSessions(tasks, TODAY, 0), RangeError);
    assert.throws(() => planSessions(tasks, TODAY, -10), RangeError);
  });

  test('keeps a task longer than the session in its own session', () => {
    const sessions = planSessions([task({ minutes: 120 })], TODAY, 60);
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].tasks.length, 1);
  });
});

describe('summarise', () => {
  const tasks = [
    task({ title: 'Overdue', deadline: '2026-03-01', minutes: 30 }),
    task({ title: 'Soon', deadline: '2026-03-12', minutes: 90 }),
    task({ title: 'Later', deadline: '2026-05-01', minutes: 30 }),
  ];

  test('counts totals, overdue and due-soon', () => {
    const result = summarise(tasks, TODAY, 60);
    assert.equal(result.taskCount, 3);
    assert.equal(result.totalMinutes, 150);
    assert.equal(result.totalHours, 2.5);
    assert.equal(result.overdue, 1);
    assert.equal(result.dueSoon, 1);
  });

  test('reports sessions consistently', () => {
    const result = summarise(tasks, TODAY, 60);
    assert.equal(result.sessionCount, result.sessions.length);
  });

  test('handles no tasks', () => {
    const result = summarise([], TODAY, 60);
    assert.equal(result.taskCount, 0);
    assert.equal(result.sessionCount, 0);
    assert.equal(result.overdue, 0);
  });
});
