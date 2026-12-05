import { Injectable, computed, inject } from '@angular/core';
import { makeupStatuses, saveMakeupStatuses, type MakeupStatus } from '../../data/makeup-statuses';
import { makeupHistory, recordMakeupChange, type MakeupChange } from '../../data/makeup-history';
import { PEOPLE, fullName } from '../../data/people';
import { ViewerService } from '../access-logic/viewer.service';
import { MAKEUP_TITLES, validateMakeupDates } from '../makeup-logic/makeup-rules';

@Injectable({ providedIn: 'root' })
export class MakeupService {
  private readonly viewer = inject(ViewerService);
  readonly statuses = computed(() => {
    const viewerId = this.viewer.person().id;
    if (this.viewer.canReviewAllMakeup()) return makeupStatuses();
    if (this.viewer.canManageMakeup()) return makeupStatuses().filter(entry => entry.foremanId === viewerId);
    return makeupStatuses().filter(entry => entry.personId === viewerId);
  });
  /* the change log, with the same reach as the statuses: all of it, a foreman's own, or the viewer's own */
  readonly history = computed(() => {
    const viewerId = this.viewer.person().id;
    if (this.viewer.canReviewAllMakeup()) return makeupHistory();
    if (this.viewer.canManageMakeup()) return makeupHistory().filter(change => change.foremanId === viewerId);
    return makeupHistory().filter(change => change.personId === viewerId);
  });

  getMakeupStatuses() {
    if (!this.viewer.canViewMakeup()) return this.failure('Makeup access is required.', 'Access denied');
    return { ok: true as const, data: this.statuses().map(entry => ({ ...entry })) };
  }

  getMakeupHistory() {
    if (!this.viewer.canViewMakeup()) return this.failure('Makeup access is required.', 'Access denied');
    return { ok: true as const, data: this.history().map(change => ({ ...change })) };
  }

  /* one Changes entry for a makeup status, under the signed-in viewer's name; the page also uses it for
     its sample rows */
  recordChange(entry: Pick<MakeupStatus, 'id' | 'personId' | 'foremanId'>, action: MakeupChange['action'],
               dates: Pick<MakeupChange, 'oldStart' | 'oldEnd' | 'newStart' | 'newEnd'>, person = this.personName(entry.personId)) {
    recordMakeupChange({
      who: this.viewer.personName(this.viewer.person().id), makeupId: entry.id, personId: entry.personId, person,
      foremanId: entry.foremanId, foreman: this.viewer.personName(entry.foremanId), action, ...dates,
    });
  }

  addMakeupStatus(personId: string, startDate: string, endDate: string) {
    if (!this.viewer.canManageMakeup()) return this.denied();
    if (!PEOPLE.some(person => person.id === personId && MAKEUP_TITLES.includes(person.title))) {
      return this.failure('Choose a fitter or welder.', 'Wrong value');
    }
    const entry: MakeupStatus = {
      id: crypto.randomUUID(), personId, foremanId: this.viewer.person().id,
      startDate, endDate, changedBy: this.viewer.personName(this.viewer.person().id),
    };
    const problem = validateMakeupDates(entry);
    return problem ? this.failure(problem, 'Wrong value')
      : this.save([...makeupStatuses(), entry], entry.id,
        () => this.recordChange(entry, 'Added', { newStart: startDate, newEnd: endDate }));
  }

  updateMakeupStatus(id: string, startDate: string, endDate: string) {
    if (!this.viewer.canManageMakeup()) return this.denied();
    const existing = this.statuses().find(entry => entry.id === id);
    if (!existing) return this.failure('Makeup status not found.', 'Not found');
    const updated = { ...existing, startDate, endDate };
    const problem = validateMakeupDates(updated, existing);
    if (problem) return this.failure(problem, 'Wrong value');
    if (existing.startDate === startDate && existing.endDate === endDate) return { ok: true as const, data: { id } };
    return this.save(makeupStatuses().map(entry => entry.id === id ? updated : entry), id,
      () => this.recordChange(existing, 'Dates changed',
        { oldStart: existing.startDate, oldEnd: existing.endDate, newStart: startDate, newEnd: endDate }));
  }

  removeMakeupStatus(id: string) {
    if (!this.viewer.canManageMakeup()) return this.denied();
    const existing = this.statuses().find(entry => entry.id === id);
    if (!existing) return this.failure('Makeup status not found.', 'Not found');
    return this.save(makeupStatuses().filter(entry => entry.id !== id), id,
      () => this.recordChange(existing, 'Removed', { oldStart: existing.startDate, oldEnd: existing.endDate }));
  }

  /* saves the statuses, then logs the change */
  private save(statuses: MakeupStatus[], id: string, log: () => void) {
    try {
      saveMakeupStatuses(statuses);
      log();
      return { ok: true as const, data: { id } };
    } catch {
      return this.failure('Could not save Makeup status.', 'Not saved');
    }
  }

  /* a recipient is anyone in the directory, not just a demo viewer */
  private personName(id: string): string {
    const person = PEOPLE.find(candidate => candidate.id === id);
    return person ? fullName(person) : this.viewer.personName(id);
  }

  private denied() {
    return this.failure('Manage Makeup permission is required for a foreman.', 'Access denied');
  }

  private failure(error: string, title: string) {
    return { ok: false as const, error, title };
  }
}
