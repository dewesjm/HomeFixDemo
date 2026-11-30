import { signal } from '@angular/core';
import { makeupDate } from '../weld-record/makeup-logic/makeup-rules';
import { STORAGE } from './storage-keys';

export interface MakeupGrant {
  id: string;
  personId: string;
  foremanId: string;
  startDate: string;
  endDate: string;
  changedBy: string;
}

/** Display-only records for the Makeup table. They are separate from saved grants and people. */
export function makeupExamples(today: string): (MakeupGrant & { personLabel: string })[] {
  const dateAt = (offset: number) => {
    const date = new Date(today + 'T00:00:00');
    date.setDate(date.getDate() + offset);
    return makeupDate(date);
  };
  const samples = [
    { id: 'makeup-example-active', personLabel: 'Casey Merritt · Welder', start: -2, end: 4 },
    { id: 'makeup-example-upcoming', personLabel: 'Drew Palmer · Fitter', start: 9, end: 14 },
    { id: 'makeup-example-expired-recent', personLabel: 'Jamie Rowan · Fitter', start: -12, end: -5 },
    { id: 'makeup-example-expired-older', personLabel: 'Taylor Bell · Welder', start: -37, end: -29 },
  ];
  return samples.map(({ id, personLabel, start, end }) => ({
    id,
    personLabel,
    personId: id,
    foremanId: 'foreman',
    startDate: dateAt(start),
    endDate: dateAt(end),
    changedBy: 'Morgan',
  }));
}

function load(): MakeupGrant[] {
  try {
    const raw = localStorage.getItem(STORAGE.makeup);
    if (raw) return JSON.parse(raw);
  } catch { /* Use the sample grant when saved data is unavailable. */ }
  const today = makeupDate();
  return [{
    id: 'mk-demo', personId: 'E10238', foremanId: 'foreman',
    startDate: today, endDate: today, changedBy: 'Morgan',
  }];
}

const grants = signal(load());
export const makeupGrants = grants.asReadonly();

export function refreshMakeupGrants(event: StorageEvent): void {
  if (event.storageArea === localStorage && (event.key === STORAGE.makeup || event.key === null)) {
    grants.set(load());
  }
}

export function saveMakeupGrants(rows: MakeupGrant[]): void {
  localStorage.setItem(STORAGE.makeup, JSON.stringify(rows));
  grants.set(rows);
}
