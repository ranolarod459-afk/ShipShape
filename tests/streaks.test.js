import test from 'node:test';
import assert from 'node:assert/strict';
import { consistencyStats, streakStats } from '../src/lib/streaks.js';

test('streak skips rest days and consistency excludes those days', () => {
  const result = streakStats({
    startDate: '2025-01-01',
    today: '2025-01-04',
    recurrence: { type: 'daily' },
    logs: [{ dayKey: '2025-01-02' }, { dayKey: '2025-01-04' }],
    overrides: [{ dayKey: '2025-01-03', type: 'rest' }]
  });
  assert.equal(result.streak, 2);
  assert.equal(result.consistency, 67);
});

test('off-plan days are excluded from nutrition logging consistency', () => {
  const result = streakStats({
    startDate: '2025-01-01',
    today: '2025-01-03',
    recurrence: { type: 'daily' },
    logs: [{ dayKey: '2025-01-01' }, { dayKey: '2025-01-03' }],
    overrides: [{ dayKey: '2025-01-02', type: 'offPlan' }]
  });
  assert.equal(result.consistency, 100);
});

test('an unfinished scheduled day preserves the completed streak until day end', () => {
  const result = streakStats({
    startDate: '2025-01-01',
    today: '2025-01-03',
    recurrence: { type: 'daily' },
    logs: [{ dayKey: '2025-01-01' }, { dayKey: '2025-01-02' }]
  });
  assert.equal(result.streak, 2);
});

test('consistency can be calculated for a closed historical date range', () => {
  const result = consistencyStats({
    startDate: '2025-01-01',
    endDate: '2025-01-05',
    recurrence: { type: 'daily' },
    logs: [{ dayKey: '2025-01-01' }, { dayKey: '2025-01-03' }],
    overrides: [{ dayKey: '2025-01-02', type: 'rest' }]
  });
  assert.deepEqual(result, { consistency: 50, completed: 2, scheduled: 4 });
});

test('weekly routines only schedule their distributed target days', async () => {
  const { isScheduled } = await import('../src/lib/recurrence.js');
  const scheduled = ['2025-01-07', '2025-01-09', '2025-01-11'];
  assert.deepEqual(
    ['2025-01-05', '2025-01-06', '2025-01-07', '2025-01-08', '2025-01-09', '2025-01-10', '2025-01-11']
      .filter((day) => isScheduled({ type: 'weekly', timesPerWeek: 3 }, day)),
    scheduled
  );
});
