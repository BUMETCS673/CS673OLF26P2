// The label under a rating button: "<1m", "6m", "1d", "1.5mo", "100y". Each unit is rounded, and a
// value that rounds up moves to the next unit (59.5 minutes is "1h"). A month is 30 days, a year
// 365, and both keep one decimal place, dropped when it's ".0".

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

export function formatInterval(seconds: number): string {
  if (seconds < MINUTE) return '<1m';

  const minutes = Math.round(seconds / MINUTE);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.round(seconds / HOUR);
  if (hours < 24) return `${hours}h`;

  const days = Math.round(seconds / DAY);
  if (days < 30) return `${days}d`;

  const months = oneDecimal(seconds / MONTH);
  if (months < 12) return `${months}mo`;

  return `${oneDecimal(seconds / YEAR)}y`;
}
