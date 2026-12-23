import { dayDifference } from './dates.js';

export function rotationPhase(rotation, dayKey) {
  if (!rotation?.startDate || !rotation.lengthDays || !rotation.pattern?.length) return null;
  const cycleDays = rotation.pattern.reduce((sum, phase) => sum + Number(phase.days || 0), 0);
  if (!cycleDays) return null;
  const elapsed = dayDifference(rotation.startDate, dayKey);
  const position = ((elapsed % cycleDays) + cycleDays) % cycleDays;
  let offset = 0;
  for (const phase of rotation.pattern) {
    const phaseStart = offset;
    offset += Number(phase.days || 0);
    if (position < offset) return { phase: phase.phase, week: Math.floor((position - phaseStart) / 7) + 1, day: position - phaseStart + 1 };
  }
  return null;
}

export function phaseIsActive(item, phase) {
  return !phase || !item.phaseActive || item.phaseActive[phase] !== false;
}
