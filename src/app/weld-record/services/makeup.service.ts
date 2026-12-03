import { Injectable, computed, inject } from '@angular/core';
import { makeupStatuses, saveMakeupStatuses, type MakeupStatus } from '../../data/makeup-statuses';
import { PEOPLE } from '../../data/people';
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

  getMakeupStatuses() {
    if (!this.viewer.canViewMakeup()) return this.failure('Makeup access is required.', 'Access denied');
    return { ok: true as const, data: this.statuses().map(entry => ({ ...entry })) };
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
    return problem ? this.failure(problem, 'Wrong value') : this.save([...makeupStatuses(), entry], entry.id);
  }

  updateMakeupStatus(id: string, startDate: string, endDate: string) {
    if (!this.viewer.canManageMakeup()) return this.denied();
    const existing = this.statuses().find(entry => entry.id === id);
    if (!existing) return this.failure('Makeup status not found.', 'Not found');
    const updated = { ...existing, startDate, endDate };
    const problem = validateMakeupDates(updated, existing);
    return problem ? this.failure(problem, 'Wrong value')
      : this.save(makeupStatuses().map(entry => entry.id === id ? updated : entry), id);
  }

  removeMakeupStatus(id: string) {
    if (!this.viewer.canManageMakeup()) return this.denied();
    if (!this.statuses().some(entry => entry.id === id)) return this.failure('Makeup status not found.', 'Not found');
    return this.save(makeupStatuses().filter(entry => entry.id !== id), id);
  }

  private save(statuses: MakeupStatus[], id: string) {
    try {
      saveMakeupStatuses(statuses);
      return { ok: true as const, data: { id } };
    } catch {
      return this.failure('Could not save Makeup status.', 'Not saved');
    }
  }

  private denied() {
    return this.failure('Manage Makeup permission is required for a foreman.', 'Access denied');
  }

  private failure(error: string, title: string) {
    return { ok: false as const, error, title };
  }
}
