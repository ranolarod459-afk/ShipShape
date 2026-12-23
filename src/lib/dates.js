export function localDayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDayKey(dayKey) {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(dayKey, amount) {
  const date = parseDayKey(dayKey);
  date.setDate(date.getDate() + amount);
  return localDayKey(date);
}

export function formatDay(dayKey, options = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat(undefined, options).format(parseDayKey(dayKey));
}

export function dayDifference(fromDayKey, toDayKey) {
  return Math.round((parseDayKey(toDayKey) - parseDayKey(fromDayKey)) / 86400000);
}

export function monthGrid(dayKey) {
  const [year, month] = dayKey.split('-').map(Number);
  const first = new Date(year, month - 1, 1, 12);
  const dayCount = new Date(year, month, 0).getDate();
  const cellCount = Math.ceil((first.getDay() + dayCount) / 7) * 7;
  first.setDate(first.getDate() - first.getDay());
  return Array.from({ length: cellCount }, (_, index) => {
    const day = new Date(first);
    day.setDate(first.getDate() + index);
    return localDayKey(day);
  });
}
