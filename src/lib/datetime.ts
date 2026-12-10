import { ValidationError } from "./errors.ts";

export const DHAKA_TIME_ZONE = "Asia/Dhaka";

// Bangladesh uses a fixed UTC+6 offset and observes no daylight saving.
const DHAKA_OFFSET_MINUTES = 6 * 60;
const MS_PER_MINUTE = 60_000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

type DateParts = { year: number; month: number; day: number };

function dateParts(dateKey: string): DateParts {
  return {
    year: Number(dateKey.slice(0, 4)),
    month: Number(dateKey.slice(5, 7)),
    day: Number(dateKey.slice(8, 10))
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function parseDateKey(value: unknown, field = "date"): string {
  if (typeof value !== "string" || !DATE_KEY_PATTERN.test(value)) {
    throw new ValidationError(`${field} must use YYYY-MM-DD format.`);
  }

  const { year, month, day } = dateParts(value);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new ValidationError(`${field} is not a valid calendar date.`);
  }

  return value;
}

export function parseTimeOfDay(value: unknown, field = "time"): string {
  if (typeof value !== "string" || !TIME_PATTERN.test(value)) {
    throw new ValidationError(`${field} must use HH:mm (24-hour) format.`);
  }

  return value;
}

export function timeToMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

export function minutesToTime(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Converts an Asia/Dhaka local date and time to the corresponding UTC instant. */
export function dhakaDateTimeToUtc(dateKey: string, time: string): Date {
  const { year, month, day } = dateParts(dateKey);
  const minutes = timeToMinutes(time);
  const utcMidnight = Date.UTC(year, month - 1, day);

  return new Date(utcMidnight + (minutes - DHAKA_OFFSET_MINUTES) * MS_PER_MINUTE);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const { year, month, day } = dateParts(dateKey);
  const date = new Date(Date.UTC(year, month - 1, day + days));

  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function enumerateDateKeys(from: string, to: string): string[] {
  const keys: string[] = [];
  let current = from;

  while (current <= to) {
    keys.push(current);
    current = addDaysToDateKey(current, 1);
  }

  return keys;
}

/** 0 = Sunday ... 6 = Saturday for the calendar date. */
export function weekdayOfDateKey(dateKey: string): number {
  const { year, month, day } = dateParts(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function toDhakaDateKey(value: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DHAKA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(value);
}
