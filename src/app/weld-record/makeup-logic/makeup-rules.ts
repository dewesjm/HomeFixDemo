import type { MakeupStatus } from '../../data/makeup-statuses';

/* the furthest out a makeup end date can be set, in days from today */
export const MAKEUP_MAX_DAYS_OUT = 60;
export const MAKEUP_TITLES = ['Fitter', 'Welder', 'Fitter and Welder'];

export function makeupDate(date = new Date()): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

export function validMakeupDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00');
  return Number.isFinite(date.getTime()) && makeupDate(date) === value;
}

/* Active = today is inside the dates, Upcoming = starts later, Inactive = already ended */
export type MakeupState = 'Active' | 'Upcoming' | 'Inactive';
export function makeupState(g: MakeupStatus, today = makeupDate()): MakeupState {
  if (g.endDate < today) return 'Inactive';
  return g.startDate > today ? 'Upcoming' : 'Active';
}

type MakeupDates = Pick<MakeupStatus, 'startDate' | 'endDate'>;

export function validateMakeupDates(entry: MakeupDates, existing?: MakeupDates): string | undefined {
  const { startDate, endDate } = entry;
  if (!validMakeupDate(startDate) || !validMakeupDate(endDate) || endDate < startDate) {
    return 'Enter a valid date range with the end on or after the start.';
  }
  if (startDate !== existing?.startDate && startDate < makeupDate()) return "Start date can't be in the past.";
  if (endDate !== existing?.endDate && endDate > makeupLatestDate()) {
    return "End date can't be more than " + MAKEUP_MAX_DAYS_OUT + ' days out.';
  }
  return undefined;
}

/* the last date makeup can run to: today plus MAKEUP_MAX_DAYS_OUT */
export function makeupLatestDate(today = new Date()): string {
  const latest = new Date(today.getFullYear(), today.getMonth(), today.getDate() + MAKEUP_MAX_DAYS_OUT);
  return makeupDate(latest);
}
