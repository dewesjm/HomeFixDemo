import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideTrash2, LucidePencil, LucideCheck, LucideX, LucideArrowLeft } from '@lucide/angular';
import { ToastService } from '../../shared/toast.service';
import { ConfirmService } from '../../shared/confirm.service';
import { PersonSearchInputComponent } from '../../shared/person-search-input.component';
import { TableState } from '../../shared/table-state';
import { TableToolbarComponent } from '../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../shared/sort-header.component';
import { downloadCsv } from '../../shared/export-csv';
import { AppDatePipe, AppDateTimePipe, formatDate, formatDateTime } from '../../shared/date-format';
import { DEMO_PEOPLE } from '../../data/demo-people';
import { PEOPLE, Person, fullName } from '../../data/people';
import { loadMakeupExamples, saveMakeupExamples, type MakeupExample } from '../../data/makeup-statuses';
import type { MakeupChangeAction } from '../../data/makeup-history';
import { ViewerService } from '../access-logic/viewer.service';
import { MakeupService } from '../services/makeup.service';
import { makeupState, MAKEUP_TITLES, makeupDate, makeupLatestDate, validateMakeupDates, type MakeupState } from '../makeup-logic/makeup-rules';

interface StatusRow {
  id: string;
  person: string;
  status: MakeupState;
  startDate: string;
  endDate: string;
  changedBy: string;
  sample: boolean;
}

/* one line of the Changes tab */
interface ChangeRow {
  id: string;
  when: string;
  who: string;
  action: MakeupChangeAction;
  person: string;
  foreman: string;
  oldDates: string;
  newDates: string;
}

const dateRange = (start?: string, end?: string) => start && end ? `${formatDate(start)} to ${formatDate(end)}` : '';

const STATUS_ORDER: Record<MakeupState, number> = { Active: 0, Upcoming: 1, Inactive: 2 };

@Component({
  selector: 'app-makeup-page',
  standalone: true,
  imports: [AppDatePipe, AppDateTimePipe, CommonModule, FormsModule, RouterLink, PersonSearchInputComponent, TableToolbarComponent, SortHeaderComponent,
    LucideTrash2, LucidePencil, LucideCheck, LucideX, LucideArrowLeft],
  templateUrl: './makeup-page.component.html'
})
export class MakeupPageComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly viewer = inject(ViewerService);
  private makeup = inject(MakeupService);
  readonly statuses = this.makeup.statuses;
  readonly eligibleTitles = MAKEUP_TITLES;
  today = makeupDate();
  latest = makeupLatestDate();
  showInactive = signal(false);

  personById = new Map<string, Person>(PEOPLE.map(p => [p.id, p]));
  personLabel(id: string): string {
    const p = this.personById.get(id);
    if (!p) return id;
    const employeeId = this.employeeId(id);
    return `${employeeId} · ${fullName(p)}`;
  }

  private employeeId(id: string): string | undefined {
    const person = this.personById.get(id);
    if (person) return /^E?(\d{5,6})$/.exec(person.id)?.[1] ?? person.pern.slice(0, 6);
    return DEMO_PEOPLE.find(person => person.id === id)?.employeeId;
  }

  /* Only attribute an ID when the recorded name matches the foreman who set the makeup status. */
  private changedByLabel(foremanId: string, name: string): string {
    const id = this.employeeId(foremanId);
    const foreman = this.personById.get(foremanId);
    const foremanName = foreman ? fullName(foreman) : this.viewer.personName(foremanId);
    return id && name === foremanName ? id + ' · ' + name : name;
  }

  /* one row per makeup status; with no column sorted, Active first, then Upcoming, then Inactive,
     each by start date, most recent first */
  private readonly examples = signal(loadMakeupExamples(this.today));
  private readonly allRows = computed<StatusRow[]>(() => {
    const examples = this.examples().filter(entry => this.viewer.canReviewAllMakeup() ||
      (this.viewer.canManageMakeup() && entry.foremanId === this.viewer.person().id));
    return [
      ...this.statuses().map(entry => ({ entry, person: this.personLabel(entry.personId), sample: false })),
      ...examples.map(entry => ({ entry, person: entry.personId + ' · ' + entry.personName, sample: true })),
    ].map(({ entry, person, sample }) => ({
      id: entry.id,
      person,
      sample,
      status: makeupState(entry, this.today),
      startDate: entry.startDate,
      endDate: entry.endDate,
      changedBy: this.changedByLabel(entry.foremanId, entry.changedBy),
    }));
  });

  private rows = computed(() => this.allRows()
    .filter(row => this.showInactive() || row.status !== 'Inactive')
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.startDate.localeCompare(a.startDate)));

  table = new TableState<StatusRow>(['person', 'id', 'changedBy']);
  inactiveCount = computed(() => this.allRows().filter(row => row.status === 'Inactive').length);

  /* Current (the makeup statuses) or Changes (the change log) */
  readonly tab = signal<'current' | 'changes'>('current');

  /* every added makeup status, date change and removal the viewer can see, newest first */
  changes = new TableState<ChangeRow>(['who', 'action', 'person', 'foreman', 'oldDates', 'newDates']);
  private changeRows = computed<ChangeRow[]>(() => this.makeup.history()
    .map(change => ({
      id: change.id,
      when: change.when,
      who: change.who,
      action: change.action,
      person: `${this.employeeId(change.personId) ?? change.personId} · ${change.person}`,
      foreman: this.changedByLabel(change.foremanId, change.foreman),
      oldDates: dateRange(change.oldStart, change.oldEnd),
      newDates: dateRange(change.newStart, change.newEnd),
    }))
    .sort((a, b) => b.when.localeCompare(a.when)));

  constructor() {
    effect(() => this.table.setRows(this.rows()));
    effect(() => this.changes.setRows(this.changeRows()));
  }

  /* Add: a blank row at the top of the table with the person picker and dates */
  adding = signal(false);
  newPerson = signal<Person | null>(null);
  newStartDate = signal(this.today);
  newEndDate = signal('');

  addRow() {
    this.editingId.set(null);
    this.newPerson.set(null);
    this.newStartDate.set(this.today);
    this.newEndDate.set('');
    this.adding.set(true);
  }

  cancelAdd() {
    this.adding.set(false);
  }

  saveAdd() {
    const result = this.makeup.addMakeupStatus(this.newPerson()?.id ?? '', this.newStartDate(), this.newEndDate());
    if (!result.ok) return this.warn(result.error);
    this.adding.set(false);
    this.messages.add({ severity: 'success', summary: 'Makeup status set', life: 3000 });
  }

  canChange(row: StatusRow): boolean {
    return row.status !== 'Inactive' && this.viewer.canManageMakeup();
  }

  removeStatus(row: StatusRow) {
    if (!this.canChange(row)) return;
    this.confirm.confirmDelete(`makeup for ${row.person}`, () => {
      if (!this.canChange(row)) return;
      if (row.sample) {
        const example = this.examples().find(entry => entry.id === row.id);
        if (!example || !this.saveExamples(this.examples().filter(entry => entry.id !== row.id))) return;
        this.makeup.recordChange(example, 'Removed', { oldStart: example.startDate, oldEnd: example.endDate }, example.personName);
      } else {
        const result = this.makeup.removeMakeupStatus(row.id);
        if (!result.ok) return this.warn(result.error);
      }
      if (this.editingId() === row.id) this.editingId.set(null);
      this.messages.add({ severity: 'info', summary: 'Makeup status removed', life: 3000 });
    });
  }

  /* date edits require an explicit confirm click (editStart()/editEnd() are just a local buffer
     until then): binding straight to (ngModelChange) would commit and re-validate on every native
     date-input tick, including scrolling through months with the picker's own controls */
  editingId = signal<string | null>(null);
  editStart = signal('');
  editEnd = signal('');

  startEdit(row: StatusRow) {
    if (!this.canChange(row)) return;
    this.adding.set(false);
    this.editingId.set(row.id);
    this.editStart.set(row.startDate);
    this.editEnd.set(row.endDate);
  }

  cancelEdit() {
    this.editingId.set(null);
  }

  confirmEdit(row: StatusRow) {
    if (!this.canChange(row)) return;
    const dates = { startDate: this.editStart(), endDate: this.editEnd() };
    if (row.sample) {
      const problem = validateMakeupDates(dates, row);
      if (problem) return this.warn(problem);
      const example = this.examples().find(entry => entry.id === row.id);
      if (!example) return;
      if (example.startDate !== dates.startDate || example.endDate !== dates.endDate) {
        const updated = this.examples().map(entry => entry.id === row.id ? { ...entry, ...dates } : entry);
        if (!this.saveExamples(updated)) return;
        this.makeup.recordChange(example, 'Dates changed', { oldStart: example.startDate, oldEnd: example.endDate,
          newStart: dates.startDate, newEnd: dates.endDate }, example.personName);
      }
    } else {
      const result = this.makeup.updateMakeupStatus(row.id, dates.startDate, dates.endDate);
      if (!result.ok) return this.warn(result.error);
    }
    this.editingId.set(null);
  }

  private saveExamples(rows: MakeupExample[]): boolean {
    try {
      saveMakeupExamples(rows);
      this.examples.set(rows);
      return true;
    } catch {
      this.warn('Could not save Makeup status.');
      return false;
    }
  }

  private warn(summary: string): void {
    this.messages.add({ severity: 'warn', summary, life: 4000 });
  }

  exportCsv() {
    downloadCsv('makeup', [
      { header: 'Person', value: (r: StatusRow) => r.person },
      { header: 'Status', value: (r: StatusRow) => r.status },
      { header: 'Start', value: (r: StatusRow) => formatDate(r.startDate) },
      { header: 'End', value: (r: StatusRow) => formatDate(r.endDate) },
      { header: 'Changed by', value: (r: StatusRow) => r.changedBy },
    ], this.table.sorted());
  }

  exportChanges() {
    downloadCsv('makeup-changes', [
      { header: 'When', value: (r: ChangeRow) => formatDateTime(r.when) },
      { header: 'Changed by', value: (r: ChangeRow) => r.who },
      { header: 'Change', value: (r: ChangeRow) => r.action },
      { header: 'Person', value: (r: ChangeRow) => r.person },
      { header: 'Foreman', value: (r: ChangeRow) => r.foreman },
      { header: 'Old dates', value: (r: ChangeRow) => r.oldDates },
      { header: 'New dates', value: (r: ChangeRow) => r.newDates },
    ], this.changes.sorted());
  }
}
