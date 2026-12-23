import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dayDifference, localDayKey, monthGrid, parseDayKey } from '../src/lib/dates.js';

test('day keys are local calendar dates and roll across month boundaries', () => {
  assert.equal(localDayKey(new Date(2025, 0, 9, 23, 30)), '2025-01-09');
  assert.equal(addDays('2025-01-31', 1), '2025-02-01');
  assert.equal(addDays('2025-03-01', -1), '2025-02-28');
});

test('day-key parsing and difference use calendar days', () => {
  assert.equal(localDayKey(parseDayKey('2024-02-29')), '2024-02-29');
  assert.equal(dayDifference('2025-01-30', '2025-02-02'), 3);
});

test('month grids start on Sunday and include every day of short and long months', () => {
  const february = monthGrid('2025-02-15');
  assert.equal(february[0], '2025-01-26');
  assert.equal(february[february.length - 1], '2025-03-01');
  assert.equal(february.length, 35);
  const leapFebruary = monthGrid('2024-02-15');
  assert.equal(leapFebruary.filter((day) => day.startsWith('2024-02-')).length, 29);
});
