const dayMs = 86_400_000;
const parseDate = (date: string) => new Date(`${date}T00:00:00Z`);

function duration(start: Date, end: Date) {
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  if (end.getUTCDate() < Math.min(start.getUTCDate(), lastDay)) months--;
  const days = Math.round((end.getTime() - start.getTime()) / dayMs);
  const [count, unit] = months >= 12 ? [Math.floor(months / 12), "year"] : months >= 1 ? [months, "month"] : [Math.max(1, days), "day"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

export function journalDateLabels(startDate: string, endDate: string, timezone: string, now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  const today = parseDate(`${part("year")}-${part("month")}-${part("day")}`);
  const start = parseDate(startDate), end = parseDate(endDate);
  const age = today.getTime() - end.getTime();
  return {
    range: duration(start, end),
    age: age === 0 ? "Today" : age > 0 ? `${duration(end, today)} ago` : `In ${duration(today, end)}`,
  };
}
