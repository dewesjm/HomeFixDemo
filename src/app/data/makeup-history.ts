/* Makeup change log (the Changes tab on Makeup): one entry per added makeup status, date change or
   removal, with who made it and the dates before and after. Entries keep the person's and foreman's
   names as they were and stay after the makeup status is removed, so the log shows who could sign for
   which foreman on any day. The seeds are made-up history for the sample makeup statuses. */
import { signal } from '@angular/core';
import { makeupDate } from '../weld-record/makeup-logic/makeup-rules';
import { STORAGE } from './storage-keys';

export type MakeupChangeAction = 'Added' | 'Dates changed' | 'Removed';

export interface MakeupChange {
  id: string;
  when: string;          /* ISO date and time */
  who: string;
  makeupId: string;
  personId: string;
  person: string;        /* the person's name at the time */
  foremanId: string;
  foreman: string;       /* the foreman's name at the time */
  action: MakeupChangeAction;
  oldStart?: string;
  oldEnd?: string;
  newStart?: string;
  newEnd?: string;
}

function seedHistory(today: string): MakeupChange[] {
  const dateAt = (offset: number) => {
    const date = new Date(today + 'T00:00:00');
    date.setDate(date.getDate() + offset);
    return makeupDate(date);
  };
  const entry = (day: number, time: string, makeupId: string, personId: string, person: string,
                 action: MakeupChangeAction, dates: Partial<MakeupChange>): MakeupChange => ({
    id: `seed-${makeupId}-${day}`, when: `${dateAt(day)}T${time}`, who: 'Morgan', makeupId, personId, person,
    foremanId: 'foreman', foreman: 'Morgan', action, ...dates,
  });
  return [
    entry(-40, '06:45:00', 'makeup-example-expired-older', '153806', 'Taylor Bell', 'Added',
      { newStart: dateAt(-37), newEnd: dateAt(-31) }),
    entry(-32, '14:10:00', 'makeup-example-expired-older', '153806', 'Taylor Bell', 'Dates changed',
      { oldStart: dateAt(-37), oldEnd: dateAt(-31), newStart: dateAt(-37), newEnd: dateAt(-29) }),
    entry(-20, '07:05:00', 'makeup-example-removed', '160427', 'Avery Lin', 'Added',
      { newStart: dateAt(-18), newEnd: dateAt(-15) }),
    entry(-19, '09:30:00', 'makeup-example-removed', '160427', 'Avery Lin', 'Removed',
      { oldStart: dateAt(-18), oldEnd: dateAt(-15) }),
    entry(-13, '06:50:00', 'makeup-example-expired-recent', '68319', 'Jamie Rowan', 'Added',
      { newStart: dateAt(-12), newEnd: dateAt(-5) }),
    entry(-3, '07:15:00', 'makeup-example-active', '58142', 'Casey Merritt', 'Added',
      { newStart: dateAt(-2), newEnd: dateAt(4) }),
    entry(-1, '15:40:00', 'makeup-example-upcoming', '142637', 'Drew Palmer', 'Added',
      { newStart: dateAt(9), newEnd: dateAt(14) }),
    entry(0, '06:30:00', 'mk-demo', 'E10238', 'Riley Chen', 'Added', { newStart: today, newEnd: today }),
  ];
}

function load(): MakeupChange[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE.makeupHistory) ?? 'null');
    if (Array.isArray(saved)) return saved;
  } catch { /* use the seeds */ }
  return seedHistory(makeupDate());
}

const history = signal(load());
export const makeupHistory = history.asReadonly();

export function refreshMakeupHistory(event: StorageEvent): void {
  if (event.storageArea === localStorage && (event.key === STORAGE.makeupHistory || event.key === null)) {
    history.set(load());
  }
}

/* adds one entry, stamped with the current time; throws when it can't be saved */
export function recordMakeupChange(change: Omit<MakeupChange, 'id' | 'when'>): void {
  const now = new Date();
  const when = `${makeupDate(now)}T${now.toTimeString().slice(0, 8)}`;
  const next = [...history(), { id: crypto.randomUUID(), when, ...change }];
  localStorage.setItem(STORAGE.makeupHistory, JSON.stringify(next));
  history.set(next);
}
