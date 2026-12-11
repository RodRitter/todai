export function formatCredits(value: number) {
  return value > 0 && value < .01 ? "<0.01" : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function formatUsageDuration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  if (seconds < 60) return milliseconds > 0 && seconds === 0 ? "<1s" : `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60).toLocaleString()}h ${minutes % 60}m ${seconds % 60}s`;
}
