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
export function makeupExamples(today: string): (MakeupGrant & { personName: string })[] {
  const dateAt = (offset: number) => {
    const date = new Date(today + 'T00:00:00');
    date.setDate(date.getDate() + offset);
    return makeupDate(date);
  };
  const samples = [
    { id: 'makeup-example-active', personId: 'SAMPLE-001', personName: 'Casey Merritt', start: -2, end: 4 },
    { id: 'makeup-example-upcoming', personId: 'SAMPLE-002', personName: 'Drew Palmer', start: 9, end: 14 },
    { id: 'makeup-example-expired-recent', personId: 'SAMPLE-003', personName: 'Jamie Rowan', start: -12, end: -5 },
    { id: 'makeup-example-expired-older', personId: 'SAMPLE-004', personName: 'Taylor Bell', start: -37, end: -29 },
  ];
  return samples.map(({ id, personId, personName, start, end }) => ({
    id,
    personName,
    personId,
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
