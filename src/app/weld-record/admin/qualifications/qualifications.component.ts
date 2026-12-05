/* Admin > Qualifications: two tabs over one stored list (weld-record/qualifications-logic/qual-conditions.ts).
   Requirements: each row an AND/OR group of clauses plus the one Signoff Type it applies to, requiring an AND/OR
   group of quals. Held qualifications: the User rows that say which quals a person holds. SELF is the testing
   entry the Qualification Check runs as (weld-record/qualifications-logic/qualifications.ts). A row is added and
   edited in a dialog and saved on its own. */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePlus, LucidePencil, LucideCheck, LucideTrash2 } from '@lucide/angular';
import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { ALL_QUALS } from '../../qualifications-logic/qualifications';
import { QualCondition, SELF, USER_FIELD } from '../../../data/qualifications';
import {
  conditionSections, conditionTypeText, conditionWhenText, distinctRequirements, heldBy, notOnCheckForm, qualConditions, setQualConditions,
  signoffTypeChoices, signoffTypeLabel, userOf,
} from '../../qualifications-logic/qual-conditions';
import { QualGroup, cloneGroup, pruneGroup, requirementText, termMet } from '../../qualifications-logic/qual-requirements';
import { ConditionGroup, cloneConditionGroup, groupComplete, newClause, pruneConditionGroup } from '../../conditions-logic/condition-group';
import { QualGroupEditorComponent } from '../../qual-group-editor/qual-group-editor.component';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';

interface StoredRow { uid: string; c: QualCondition; }
interface RequirementRow extends StoredRow { when: string; typeText: string; require: string; notOnForm: string; }
interface HeldRow extends StoredRow { user: string; holds: string; }
/* the row open in the dialog: a working copy; uid null = a new row */
interface Editing { uid: string | null; held: boolean; isNew: boolean; c: QualCondition; }

const copy = (c: QualCondition): QualCondition => ({ when: cloneConditionGroup(c.when), require: cloneGroup(c.require), ...(c.type ? { type: c.type } : {}) });
const userWhen = (user: string): ConditionGroup => ({ op: 'all', items: [{ field: USER_FIELD, op: 'is', value: user }] });

/* names a row in messages */
const rowText = (c: QualCondition) => conditionWhenText(c) || 'Condition';

@Component({
  selector: 'app-admin-qualifications',
  standalone: true,
  imports: [CommonModule, FormsModule, TableToolbarComponent, SortHeaderComponent, QualGroupEditorComponent, ConditionEditorComponent,
    LucidePlus, LucidePencil, LucideCheck, LucideTrash2],
  templateUrl: './qualifications.component.html'
})
export class AdminQualificationsComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private seq = 0;
  allQuals = ALL_QUALS;
  typeChoices = signoffTypeChoices();
  private sections = conditionSections();
  /* the When picker without User: a user's quals are on the Held qualifications tab */
  requirementSections = this.sections.map(s => ({ ...s, fields: s.fields.filter(f => f.key !== USER_FIELD) })).filter(s => s.fields.length);
  userOptions = this.sections.flatMap(s => s.fields).find(f => f.key === USER_FIELD)?.options ?? [{ value: SELF, label: SELF }];

  tab = signal<'requirements' | 'held'>('requirements');
  conditions = signal<StoredRow[]>(qualConditions().map((c, i) => ({ uid: `qc-${i}`, c: copy(c) })));
  editing = signal<Editing | null>(null);

  private requirementRows = computed(() => this.conditions().filter(r => userOf(r.c) === null).map((r): RequirementRow => ({
    ...r, when: conditionWhenText(r.c) || 'Always', typeText: conditionTypeText(r.c), require: requirementText(r.c.require),
    notOnForm: notOnCheckForm(r.c).join(', '),
  })));
  private heldRows = computed(() => this.conditions().filter(r => userOf(r.c) !== null).map((r): HeldRow => ({
    ...r, user: userOf(r.c) ?? '', holds: requirementText(r.c.require),
  })));
  table = new TableState<RequirementRow>(['when', 'typeText', 'require']);
  heldTable = new TableState<HeldRow>(['user', 'holds']);

  /* SELF's quals and the requirements they don't meet, as saved */
  selfHeld = computed(() => heldBy(SELF));
  private requirements = computed(() => distinctRequirements());
  requirementCount = computed(() => this.requirements().length);
  failingCount = computed(() => this.requirements().filter(c => !termMet(c.require, this.selfHeld())).length);

  constructor() {
    effect(() => this.table.setRows(this.requirementRows()));
    effect(() => this.heldTable.setRows(this.heldRows()));
  }

  exportCsv() {
    downloadCsv('qual-requirements', [
      { header: 'When', value: (r: RequirementRow) => r.when },
      { header: 'Signoff Type', value: (r: RequirementRow) => r.typeText },
      { header: 'Require', value: (r: RequirementRow) => r.require },
    ], this.table.sorted());
  }

  exportHeldCsv() {
    downloadCsv('held-quals', [
      { header: 'User', value: (r: HeldRow) => r.user },
      { header: 'Holds', value: (r: HeldRow) => r.holds },
    ], this.heldTable.sorted());
  }

  addRequirement() {
    const first = this.requirementSections.flatMap(s => s.fields).find(f => !f.hidden && !f.alone)?.key ?? '';
    this.editing.set({ uid: null, held: false, isNew: true, c: { when: { op: 'all', items: [newClause(first)] }, require: { op: 'all', items: [] } } });
  }

  addHeld() {
    this.editing.set({ uid: null, held: true, isNew: true, c: { when: userWhen(this.userOptions[0]?.value ?? SELF), require: { op: 'all', items: [] } } });
  }

  startEdit(row: StoredRow) {
    this.editing.set({ uid: row.uid, held: userOf(row.c) !== null, isNew: false, c: copy(row.c) });
  }

  cancelEdit() {
    this.editing.set(null);
  }

  /* checks the working copy, then puts it in the list (a new row at the top) and stores the list */
  saveEdit() {
    const e = this.editing();
    if (!e) return;
    const c: QualCondition = { when: pruneConditionGroup(e.c.when), require: pruneGroup(e.c.require), ...(!e.held && e.c.type ? { type: e.c.type } : {}) };
    if (!groupComplete(c.when)) {
      this.messages.add({ severity: 'warn', summary: 'Enter or select a value for every clause', life: 3000 });
      return;
    }
    if (!e.held && !c.type) {
      this.messages.add({ severity: 'warn', summary: 'Pick a signoff type', life: 3000 });
      return;
    }
    this.conditions.update(cs => e.uid
      ? cs.map(x => x.uid === e.uid ? { ...x, c } : x)
      : [{ uid: `new-${++this.seq}`, c }, ...cs]);
    if (e.isNew) {
      const table = e.held ? this.heldTable : this.table;
      table.clearFilters();
      table.sortField.set(null);
    }
    this.editing.set(null);
    this.persist();
    this.messages.add({ severity: 'success', summary: 'Saved', detail: rowText(c), life: 3000 });
  }

  deleteRow(row: StoredRow) {
    this.confirm.confirmDelete(rowText(row.c), () => {
      this.conditions.update(cs => cs.filter(x => x.uid !== row.uid));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Deleted', detail: rowText(row.c), life: 3000 });
    });
  }

  heldUser(c: QualCondition): string {
    return userOf(c) ?? '';
  }

  private updateEditing(change: (c: QualCondition) => QualCondition) {
    this.editing.update(e => e ? { ...e, c: change(e.c) } : e);
  }

  setWhen(when: ConditionGroup) { this.updateEditing(c => ({ ...c, when })); }
  setUser(user: string) { this.updateEditing(c => ({ ...c, when: userWhen(user) })); }
  setType(type: string) { this.updateEditing(c => ({ ...c, type })); }
  setRequire(require: QualGroup) { this.updateEditing(c => ({ ...c, require })); }

  /* a saved Type no longer offered still shows, rather than a blank box */
  typeOptions(c: QualCondition) {
    const type = c.type;
    return !type || this.typeChoices.some(o => o.value === type) ? this.typeChoices : [{ value: type, label: signoffTypeLabel(type) }, ...this.typeChoices];
  }

  private persist() {
    setQualConditions(this.conditions().map(r => copy(r.c)));
  }
}
