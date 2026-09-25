export const TEHRAN_TIMEZONE = 'Asia/Tehran';

const WEEKDAYS = new Set([
  'saturday',
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
]);

// Iran abolished DST in 2022, so Tehran is a fixed UTC+03:30.
const TEHRAN_UTC_OFFSET = '+03:30';
const DAY_MS = 24 * 60 * 60 * 1000;

/** The instant Tehran's calendar day containing [date] began. */
export function getTehranStartOfDay(date = new Date()) {
  const { dateKey } = getTehranDateParts(date);
  return new Date(`${dateKey}T00:00:00${TEHRAN_UTC_OFFSET}`);
}

export function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

export function getTehranDateParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TEHRAN_TIMEZONE,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const weekday = parts.find((part) => part.type === 'weekday')?.value?.toLowerCase();
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const minute = parts.find((part) => part.type === 'minute')?.value;

  return {
    weekday: WEEKDAYS.has(weekday) ? weekday : null,
    time: `${hour}:${minute}`,
    dateKey: dateFormatter.format(date),
  };
}
