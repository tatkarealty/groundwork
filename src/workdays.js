// Business days: weekends and US federal holidays (with their observed weekday) are off.
const nthWeekday = (y, m, wd, n) => { const d = new Date(y, m, 1); const shift = (wd - d.getDay() + 7) % 7; return new Date(y, m, 1 + shift + (n - 1) * 7); };
const lastWeekday = (y, m, wd) => { const d = new Date(y, m + 1, 0); return new Date(y, m, d.getDate() - ((d.getDay() - wd + 7) % 7)); };
const observed = (d) => (d.getDay() === 6 ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1) : d.getDay() === 0 ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) : d);
const key = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const cache = new Map();
export function holidays(y) {
  if (!cache.has(y)) {
    const list = [
      ['New Year’s Day', observed(new Date(y, 0, 1))], ['Martin Luther King Jr. Day', nthWeekday(y, 0, 1, 3)], ['Presidents’ Day', nthWeekday(y, 1, 1, 3)],
      ['Memorial Day', lastWeekday(y, 4, 1)], ['Juneteenth', observed(new Date(y, 5, 19))], ['Independence Day', observed(new Date(y, 6, 4))],
      ['Labor Day', nthWeekday(y, 8, 1, 1)], ['Columbus Day', nthWeekday(y, 9, 1, 2)], ['Veterans Day', observed(new Date(y, 10, 11))],
      ['Thanksgiving', nthWeekday(y, 10, 4, 4)], ['Christmas Day', observed(new Date(y, 11, 25))],
    ];
    cache.set(y, new Map(list.map(([n, d]) => [key(d), n])));
  }
  return cache.get(y);
}
export const holidayName = (d) => holidays(d.getFullYear()).get(key(d)) || (d.getMonth() === 11 && d.getDate() === 31 ? holidays(d.getFullYear() + 1).get(key(d)) : null) || null;
export const isWorkday = (d) => d.getDay() !== 0 && d.getDay() !== 6 && !holidayName(d);
// Why a day is off, for labels: "Sat", "Sun" or the holiday's name.
export const offReason = (d) => (d.getDay() === 6 ? 'Saturday' : d.getDay() === 0 ? 'Sunday' : holidayName(d));
export function shiftToWorkday(d, dir) {
  const out = new Date(d);
  for (let i = 0; i < 10 && !isWorkday(out); i++) out.setDate(out.getDate() + dir);
  return out;
}
