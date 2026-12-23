import { addDays, localDayKey } from './dates.js';
import { isScheduled } from './recurrence.js';

export function consistencyStats({ logs, startDate, endDate, recurrence, overrides = [] }) {
  const completed = new Set(logs.map((log) => log.dayKey));
  const skipped = new Set(overrides.map((override) => override.dayKey));
  let scheduled = 0;
  let done = 0;
  for (let day = startDate; day <= endDate; day = addDays(day, 1)) {
    if (skipped.has(day) || !isScheduled(recurrence, day)) continue;
    scheduled += 1;
    if (completed.has(day)) done += 1;
  }
  return { consistency: scheduled ? Math.round((done / scheduled) * 100) : 0, completed: done, scheduled };
}

export function streakStats({ logs, startDate, recurrence, overrides = [], today = localDayKey() }) {
  const completed = new Set(logs.map((log) => log.dayKey));
  const skipped = new Set(overrides.map((override) => override.dayKey));
  const start = startDate || [...completed].sort()[0] || today;
  let streak = 0;
  let cursor = today;
  if (!skipped.has(today) && isScheduled(recurrence, today) && !completed.has(today)) {
    cursor = addDays(today, -1);
  }
  while (cursor >= start) {
    if (skipped.has(cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (isScheduled(recurrence, cursor) && !completed.has(cursor)) break;
    if (isScheduled(recurrence, cursor) && completed.has(cursor)) streak += 1;
    cursor = addDays(cursor, -1);
  }
  const monthStart = `${today.slice(0, 7)}-01`;
  return {
    streak,
    ...consistencyStats({ logs, startDate: monthStart, endDate: today, recurrence, overrides })
  };
}
