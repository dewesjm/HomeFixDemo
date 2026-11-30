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
import { AppDatePipe, formatDate } from '../../shared/date-format';
import { DEMO_PEOPLE } from '../../data/demo-people';
import { PEOPLE, Person, fullName } from '../../data/people';
import { loadMakeupExamples, saveMakeupExamples, type MakeupExample } from '../../data/makeup-grants';
import { ViewerService } from '../access-logic/viewer.service';
import { MakeupService } from '../services/makeup.service';
import { grantStatus, MAKEUP_TITLES, makeupDate, makeupLatestDate, validateMakeupDates, type GrantStatus } from '../makeup-logic/makeup-rules';

interface GrantRow {
  id: string;
  person: string;
  status: GrantStatus;
  startDate: string;
  endDate: string;
  changedBy: string;
  sample: boolean;
}

const STATUS_ORDER: Record<GrantStatus, number> = { Active: 0, Upcoming: 1, Inactive: 2 };

@Component({
  selector: 'app-makeup-page',
  standalone: true,
  imports: [AppDatePipe, CommonModule, FormsModule, RouterLink, PersonSearchInputComponent, TableToolbarComponent, SortHeaderComponent,
    LucideTrash2, LucidePencil, LucideCheck, LucideX, LucideArrowLeft],
  templateUrl: './makeup-page.component.html'
})
export class MakeupPageComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly viewer = inject(ViewerService);
  private makeup = inject(MakeupService);
  readonly grants = this.makeup.grants;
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

  /* Only attribute an ID when the recorded name matches the granting foreman. */
  private changedByLabel(foremanId: string, name: string): string {
    const id = this.employeeId(foremanId);
    const foreman = this.personById.get(foremanId);
    const foremanName = foreman ? fullName(foreman) : this.viewer.personName(foremanId);
    return id && name === foremanName ? id + ' · ' + name : name;
  }

  /* one row per grant; with no column sorted, Active first, then Upcoming, then Inactive,
     each by start date, most recent first */
  private readonly examples = signal(loadMakeupExamples(this.today));
  private readonly allRows = computed<GrantRow[]>(() => {
    const examples = this.examples().filter(grant => this.viewer.canReviewAllMakeup() ||
      (this.viewer.canManageMakeup() && grant.foremanId === this.viewer.person().id));
    return [
      ...this.grants().map(grant => ({ grant, person: this.personLabel(grant.personId), sample: false })),
      ...examples.map(grant => ({ grant, person: grant.personId + ' · ' + grant.personName, sample: true })),
    ].map(({ grant, person, sample }) => ({
      id: grant.id,
      person,
      sample,
      status: grantStatus(grant, this.today),
      startDate: grant.startDate,
      endDate: grant.endDate,
      changedBy: this.changedByLabel(grant.foremanId, grant.changedBy),
    }));
  });

  private rows = computed(() => this.allRows()
    .filter(row => this.showInactive() || row.status !== 'Inactive')
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.startDate.localeCompare(a.startDate)));

  table = new TableState<GrantRow>(['person', 'id', 'changedBy']);
  inactiveCount = computed(() => this.allRows().filter(row => row.status === 'Inactive').length);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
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
    const result = this.makeup.addMakeupGrant(this.newPerson()?.id ?? '', this.newStartDate(), this.newEndDate());
    if (!result.ok) return this.warn(result.error);
    this.adding.set(false);
    this.messages.add({ severity: 'success', summary: 'Makeup status set', life: 3000 });
  }

  canChange(row: GrantRow): boolean {
    return row.status !== 'Inactive' && this.viewer.canManageMakeup();
  }

  removeGrant(row: GrantRow) {
    if (!this.canChange(row)) return;
    this.confirm.confirmDelete(`makeup for ${row.person}`, () => {
      if (!this.canChange(row)) return;
      if (row.sample) {
        if (!this.saveExamples(this.examples().filter(example => example.id !== row.id))) return;
      } else {
        const result = this.makeup.revokeMakeupGrant(row.id);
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

  startEdit(row: GrantRow) {
    if (!this.canChange(row)) return;
    this.adding.set(false);
    this.editingId.set(row.id);
    this.editStart.set(row.startDate);
    this.editEnd.set(row.endDate);
  }

  cancelEdit() {
    this.editingId.set(null);
  }

  confirmEdit(row: GrantRow) {
    if (!this.canChange(row)) return;
    const dates = { startDate: this.editStart(), endDate: this.editEnd() };
    if (row.sample) {
      const problem = validateMakeupDates(dates, row);
      if (problem) return this.warn(problem);
      const updated = this.examples().map(example => example.id === row.id ? { ...example, ...dates } : example);
      if (!this.saveExamples(updated)) return;
    } else {
      const result = this.makeup.updateMakeupGrant(row.id, dates.startDate, dates.endDate);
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
      { header: 'Person', value: (r: GrantRow) => r.person },
      { header: 'Status', value: (r: GrantRow) => r.status },
      { header: 'Start', value: (r: GrantRow) => formatDate(r.startDate) },
      { header: 'End', value: (r: GrantRow) => formatDate(r.endDate) },
      { header: 'Changed by', value: (r: GrantRow) => r.changedBy },
    ], this.table.sorted());
  }
}
