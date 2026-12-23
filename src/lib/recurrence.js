export function isScheduled(recurrence, dayKey) {
  if (!recurrence || recurrence.type === 'daily') return true;
  const day = new Date(`${dayKey}T12:00:00`).getDay();
  if (recurrence.type === 'days') return (recurrence.days || []).includes(day);
  if (recurrence.type === 'weekly') {
    const target = Math.max(1, Math.min(7, Number(recurrence.timesPerWeek || 1)));
    return Math.floor(((day + 1) * target) / 7) > Math.floor((day * target) / 7);
  }
  return false;
}
