/* Admin → Signoff Type to Routing: the seeded table of routing steps that have a Type droplist and
   which Types (Admin > Signoff Types) they offer (data/signoff-type-routing.ts);
   rows are added and removed here */
import { isExcavationNdtStageId } from '../../../data/welding-step-ids';
import { typeExceptionCondition } from '../../signoff-forms-logic/type-exceptions';
import { ENABLE_WHEN_FIELDS } from '../../catalogs/field-choices';
import { catalogSections } from '../../catalogs/editor-sections';
import { NO_CONDITION, groupComplete, hasClauses, pruneConditionGroup } from '../../conditions-logic/condition-group';
import { describeConditions } from '../../conditions-logic/condition-text';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';
import { TypeExceptionsComponent } from './type-exceptions.component';
import { AttributeCodeNoteComponent } from '../attribute-code-exceptions/attribute-code-note.component';
import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePlus, LucidePencil, LucideCheck, LucideX, LucideTrash2, LucideChevronUp, LucideChevronDown } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { typeSourceLabel } from '../../signoff-forms-logic/signoff-type-routing-rules';
import { AvailableType, SignoffTypeRoutingRow, EXCAVATION_TYPE_ROW, getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../../data/signoff-type-routing';
import { getSignoffTypes, typeLabel } from '../../../data/signoff-types';
import { getTemplates } from '../../routing-logic/routing-settings-rules';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';
import { JointTypeSelectComponent } from '../joint-type-settings/joint-type-select.component';

interface TypeRow extends SignoffTypeRoutingRow {
  uid: string;
  stepId: string;
  stepLabel: string;
  types: AvailableType[];
}

const EXCAVATION_NOTE = 'Same as the inspection that rejected the joint';

@Component({
  selector: 'app-admin-signoff-type-routing',
  standalone: true,
  imports: [
    JointTypeSelectComponent,
    ConditionEditorComponent, TypeExceptionsComponent, AttributeCodeNoteComponent, CommonModule, FormsModule, TableToolbarComponent, SortHeaderComponent,
    LucidePlus, LucidePencil, LucideCheck, LucideX, LucideTrash2, LucideChevronUp, LucideChevronDown
  ],
  templateUrl: './signoff-type-routing.component.html'
})
export class AdminSignoffTypeRoutingComponent {
  /* the joint type whose settings table this page edits (Joint type select, the URL) */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private seq = 0;

  readonly excavationNote = EXCAVATION_NOTE;
  readonly typeSourceLabel = typeSourceLabel;
  /* every routing a row can be for: the Routing Settings routings, then Repair and Excavation NDT */
  readonly steps: { id: string; label: string }[] = [
    ...getTemplates(this.jointType).map(s => ({ id: s.id, label: s.label })),
  ];
  /* what an option can be: the Types in Admin > Signoff Types */
  readonly typeChoices = getSignoffTypes(this.jointType);

  rows = signal<TypeRow[]>(getSignoffTypeRoutingRows(this.jointType).map(r => ({ ...this.toRow(r.stepId, r.types), typeSource: r.typeSource, typeExceptions: r.typeExceptions })));
  editingUid = signal<string | null>(null);
  private cloned: Record<string, TypeRow> = {};
  table = new TableState<TypeRow>(['stepLabel']);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  private toRow(stepId: string, types: AvailableType[]): TypeRow {
    return { uid: `st-${++this.seq}`, stepId, stepLabel: this.stepLabel(stepId), types: structuredClone(types) };
  }

  private stepLabel(stepId: string): string {
    if (!stepId) return '';
    return this.steps.find(s => s.id === stepId)?.label ?? `${stepId} (not in Routing Settings)`;
  }

  /* routings without a row yet, plus the row's own */
  stepChoices(row: TypeRow) {
    const used = new Set(this.rows().filter(r => r.uid !== row.uid).map(r => r.stepId));
    return this.steps.filter(s => !used.has(s.id));
  }

  /* Enable when's fields: Joint Details and the returning inspection's Type */
  readonly enableSections = catalogSections(ENABLE_WHEN_FIELDS);
  readonly noCondition = NO_CONDITION;

  hasDefault(row: TypeRow): boolean {
    return row.types.some(t => t.default);
  }

  /* e.g. "Interim Layer (default)" */
  optionText(t: AvailableType): string {
    return typeLabel(this.jointType, t.type) + (t.default ? ' (default)' : '') + ' — Enable when: ' + this.enableText(t);
  }

  enableText(t: AvailableType): string {
    return describeConditions(t.enableWhen, this.jointType, ENABLE_WHEN_FIELDS);
  }

  exportCsv() {
    downloadCsv('signoff-type-routing', [
      { header: 'Routing', value: (r: TypeRow) => r.stepLabel },
      { header: 'Type source', value: (r: TypeRow) => typeSourceLabel(r.typeSource) },
      { header: 'Type exceptions', value: (r: TypeRow) => (r.typeExceptions ?? []).map(e => `${typeLabel(this.jointType, e.from)} -> ${typeLabel(this.jointType, e.to)} (${typeExceptionCondition(e)})`).join('; ') },
      { header: 'Options', value: (r: TypeRow) => r.typeSource === 'rejecting-inspection' ? EXCAVATION_NOTE
          : r.types.map(t => this.optionText(t)).join('; ') },
    ], this.table.sorted());
  }

  addRow() {
    const row: TypeRow = { uid: `st-${++this.seq}`, stepId: '', stepLabel: '', types: [] };
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingUid.set(row.uid);
  }

  /* Type source is read-only, so a re-added Excavation row has to start on its fixed source */
  setStep(row: TypeRow, stepId: string) {
    this.rows.update(r => r.map(x => x.uid === row.uid
      ? { ...x, stepId, stepLabel: this.stepLabel(stepId), types: stepId === EXCAVATION_TYPE_ROW ? [] : x.types,
          typeSource: isExcavationNdtStageId(stepId) ? 'rejecting-inspection' as const : undefined }
      : x));
  }

  deleteRow(row: TypeRow) {
    this.confirm.confirmDelete(row.stepLabel, () => {
      this.rows.update(r => r.filter(x => x.uid !== row.uid));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Deleted', detail: row.stepLabel, life: 3000 });
    });
  }

  startEdit(row: TypeRow) {
    this.cloned[row.uid] = structuredClone(row);
    this.editingUid.set(row.uid);
  }

  saveEdit(row: TypeRow) {
    const current = this.rows().find(r => r.uid === row.uid);
    if (!current?.stepId) {
      this.messages.add({ severity: 'warn', summary: 'Pick a routing', life: 3000 });
      return;
    }
    if (!current.types.every(t => !t.enableWhen || groupComplete(t.enableWhen))) {
      this.messages.add({ severity: 'warn', summary: 'Enter or select a value for every clause', life: 3000 });
      return;
    }
    /* an Enable when left with no clauses is dropped (always enabled) */
    const types = current.types.filter(t => t.type).map(({ enableWhen, ...t }) => {
      const when = enableWhen && pruneConditionGroup(enableWhen);
      return hasClauses(when) ? { ...t, enableWhen: when } : t;
    });
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, types } : x));
    delete this.cloned[row.uid];
    this.editingUid.set(null);
    this.persist();
    this.messages.add({ severity: 'success', summary: 'Saved', detail: current.stepLabel, life: 3000 });
  }

  cancelEdit(row: TypeRow) {
    const original = this.cloned[row.uid];
    this.rows.update(r => original ? r.map(x => x.uid === row.uid ? original : x) : r.filter(x => x.uid !== row.uid));
    delete this.cloned[row.uid];
    this.editingUid.set(null);
  }

  addOption(row: TypeRow) {
    row.types.push({ type: '' });
  }

  /* removing the default option leaves the step with no default */
  removeOption(row: TypeRow, idx: number) {
    row.types.splice(idx, 1);
  }

  moveUp(row: TypeRow, idx: number) {
    if (idx <= 0) return;
    const opts = row.types;
    [opts[idx - 1], opts[idx]] = [opts[idx], opts[idx - 1]];
  }

  moveDown(row: TypeRow, idx: number) {
    const opts = row.types;
    if (idx >= opts.length - 1) return;
    [opts[idx], opts[idx + 1]] = [opts[idx + 1], opts[idx]];
  }

  /* idx -1 = No default */
  setDefault(row: TypeRow, idx: number) {
    row.types.forEach((t, i) => { if (i === idx) t.default = true; else delete t.default; });
  }

  reloadTypeRules() {
    const saved = getSignoffTypeRoutingRows(this.jointType);
    this.rows.update(rows => rows.map(r => {
      const row = saved.find(x => x.stepId === r.stepId);
      return { ...r, typeSource: row?.typeSource, typeExceptions: row?.typeExceptions };
    }));
  }

  private persist() {
    const editing = this.editingUid();
    setSignoffTypeRoutingRows(this.jointType, this.rows().flatMap(r => {
      /* a row still being edited keeps its saved version; an unsaved new row isn't stored */
      const saved = r.uid === editing ? this.cloned[r.uid] : r;
      return saved?.stepId ? [{ stepId: saved.stepId, types: saved.types, typeSource: saved.typeSource, typeExceptions: saved.typeExceptions }] : [];
    }));
  }
}
