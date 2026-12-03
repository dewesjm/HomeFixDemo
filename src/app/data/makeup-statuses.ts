import { signal } from '@angular/core';
import { makeupDate } from '../weld-record/makeup-logic/makeup-rules';
import { STORAGE } from './storage-keys';

export interface MakeupStatus {
  id: string;
  personId: string;
  foremanId: string;
  startDate: string;
  endDate: string;
  changedBy: string;
}

export type MakeupExample = MakeupStatus & { personName: string };

function seedMakeupExamples(today: string): MakeupExample[] {
  const dateAt = (offset: number) => {
    const date = new Date(today + 'T00:00:00');
    date.setDate(date.getDate() + offset);
    return makeupDate(date);
  };
  const samples = [
    { id: 'makeup-example-active', personId: '58142', personName: 'Casey Merritt', start: -2, end: 4 },
    { id: 'makeup-example-upcoming', personId: '142637', personName: 'Drew Palmer', start: 9, end: 14 },
    { id: 'makeup-example-expired-recent', personId: '68319', personName: 'Jamie Rowan', start: -12, end: -5 },
    { id: 'makeup-example-expired-older', personId: '153806', personName: 'Taylor Bell', start: -37, end: -29 },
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

/** These examples are stored separately from the makeup statuses used for acting access. */
export function loadMakeupExamples(today: string): MakeupExample[] {
  try {
    const saved = localStorage.getItem(STORAGE.makeupExamples);
    if (saved !== null) {
      const rows = JSON.parse(saved);
      if (Array.isArray(rows)) return rows;
    }
  } catch { /* Use the examples when saved demo data cannot be read. */ }
  return seedMakeupExamples(today);
}

export function saveMakeupExamples(rows: MakeupExample[]): void {
  localStorage.setItem(STORAGE.makeupExamples, JSON.stringify(rows));
}

function load(): MakeupStatus[] {
  try {
    const raw = localStorage.getItem(STORAGE.makeup);
    if (raw) return JSON.parse(raw);
  } catch { /* Use the sample makeup status when saved data is unavailable. */ }
  const today = makeupDate();
  return [{
    id: 'mk-demo', personId: 'E10238', foremanId: 'foreman',
    startDate: today, endDate: today, changedBy: 'Morgan',
  }];
}

const statuses = signal(load());
export const makeupStatuses = statuses.asReadonly();

export function refreshMakeupStatuses(event: StorageEvent): void {
  if (event.storageArea === localStorage && (event.key === STORAGE.makeup || event.key === null)) {
    statuses.set(load());
  }
}

export function saveMakeupStatuses(rows: MakeupStatus[]): void {
  localStorage.setItem(STORAGE.makeup, JSON.stringify(rows));
  statuses.set(rows);
}
