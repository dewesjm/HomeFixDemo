/* Admin > Signoff Types: names and which routing each Type signs. */
import { groupComplete, pruneConditionGroup } from '../../conditions-logic/condition-group';
import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { RecordedValue, SignoffType, getSignoffTypes, setSignoffTypes } from '../../../data/signoff-types';
import { lookupCatalogField } from '../../catalogs/field-catalog';
import { jointPermission, permissionLabel, signoffPermission } from '../../../data/admin-groups';
import { GroupsStore } from '../../access-logic/groups.store';
import { getTemplates } from '../../routing-logic/routing-settings-rules';
import { AdditionalSignoffsEditorComponent } from './additional-signoffs-editor.component';
import { conditionText } from '../../signoff-forms-logic/field-rules';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';
import { JointTypeSelectComponent } from '../joint-type-settings/joint-type-select.component';

interface TypeRow extends SignoffType {
  uid: string;
}

@Component({
  selector: 'app-admin-signoff-types',
  standalone: true,
  imports: [JointTypeSelectComponent, AdditionalSignoffsEditorComponent, CommonModule, FormsModule, TableToolbarComponent, SortHeaderComponent, LucidePencil, LucideCheck, LucideX, LucideTrash2],
  templateUrl: './signoff-types.component.html'
})
export class AdminSignoffTypesComponent {
  /* the joint type whose settings table this page edits (Joint type select, the URL) */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private groups = inject(GroupsStore);
  private seq = 0;

  /* what Signs routing can name: the Routing Settings routings */
  readonly routings = getTemplates(this.jointType).map(s => ({ id: s.id, label: s.label }));

  rows = signal<TypeRow[]>(getSignoffTypes(this.jointType).map(t => this.toRow(t)));
  editingUid = signal<string | null>(null);
  private cloned: Record<string, TypeRow> = {};
  table = new TableState<TypeRow>(['label']);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  private toRow(t: SignoffType): TypeRow {
    return { ...t, uid: `rst-${++this.seq}` };
  }

  signsStepLabel(row: TypeRow): string {
    if (!row.signsStep) return 'Current Routing';
    return this.routings.find(s => s.id === row.signsStep)?.label ?? `${row.signsStep} (not in Routing Settings)`;
  }

  exportCsv() {
    downloadCsv('signoff-types', [
      { header: 'Type', value: (r: TypeRow) => r.label },
      { header: 'Signs routing', value: (r: TypeRow) => this.signsStepLabel(r) },
      { header: 'Additional Signoffs', value: (r: TypeRow) => this.alsoSignsLabel(r) },
    ], this.table.sorted());
  }

  addRow() {
    const row: TypeRow = { uid: `rst-${++this.seq}`, label: '', value: '' };
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingUid.set(row.uid);
  }

  startEdit(row: TypeRow) {
    this.cloned[row.uid] = { ...row };
    this.editingUid.set(row.uid);
  }

  /* a new Type's stored value is made from its name when saved; renaming keeps the value, so steps
     and the definition stay matched */
  saveEdit(row: TypeRow) {
    if (row.alsoSigns?.some(r => !r.stepId || !r.type)) {
      this.messages.add({ severity: 'warn', summary: 'Select a routing and Type for each additional signoff' });
      return;
    }
    if (row.alsoSigns?.some(r => r.records?.some(v => !v.fieldKey || !v.value))) {
      this.messages.add({ severity: 'warn', summary: 'Select a field and value for each recorded value' });
      return;
    }
    if (row.alsoSigns?.some(r => !groupComplete(r.when))) {
      this.messages.add({ severity: 'warn', summary: 'Enter or select a value for every clause' });
      return;
    }
    const label = row.label.trim();
    if (!label) {
      this.messages.add({ severity: 'warn', summary: 'Enter a name' });
      return;
    }
    if (this.rows().some(r => r.uid !== row.uid && r.label.trim().toLowerCase() === label.toLowerCase())) {
      this.messages.add({ severity: 'warn', summary: 'A type with that name already exists' });
      return;
    }
    const alsoSigns = row.alsoSigns?.map(r => ({ ...r, when: pruneConditionGroup(r.when) }));
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, label, ...(alsoSigns ? { alsoSigns } : {}) } : x));
    delete this.cloned[row.uid];
    this.editingUid.set(null);
    this.persist();
    this.messages.add({ severity: 'success', summary: 'Saved', detail: label });
  }

  cancelEdit(row: TypeRow) {
    const original = this.cloned[row.uid];
    this.rows.update(r => original ? r.map(x => x.uid === row.uid ? original : x) : r.filter(x => x.uid !== row.uid));
    delete this.cloned[row.uid];
    this.editingUid.set(null);
  }

  /* a deleted Type drops out of every step that offered it */
  deleteRow(row: TypeRow) {
    this.confirm.confirmDelete(`${row.label} (removed from every routing that offers it)`, () => {
      /* this joint type's Sign permission only; named before the Type is gone */
      const key = jointPermission(this.jointType, signoffPermission(row.value));
      const label = permissionLabel(key);
      this.rows.update(r => r.filter(x => x.uid !== row.uid));
      this.persist();
      this.groups.removePermission(key, label);
      this.messages.add({ severity: 'info', summary: 'Deleted', detail: row.label });
    });
  }

  /* '' = the step it's picked on */
  setSignsStep(row: TypeRow, stepId: string) {
    this.rows.update(r => r.map(x => x.uid === row.uid ? withFlag(x, 'signsStep', stepId || undefined) : x));
  }

  alsoSignsLabel(row: TypeRow): string {
    return (row.alsoSigns ?? []).map(rule => {
      const routing = this.routings.find(r => r.id === rule.stepId)?.label ?? rule.stepId;
      const type = this.rows().find(t => t.value === rule.type)?.label ?? rule.type;
      const records = (rule.records ?? []).map(v => recordedText(v)).join(', ');
      return `${routing} as ${type}${records ? `, recording ${records}` : ''}: ${conditionText(rule.when) || 'Always'}`;
    }).join('; ');
  }

  private persist() {
    const editing = this.editingUid();
    setSignoffTypes(this.jointType, this.rows().flatMap(r => {
      /* a row still being edited keeps its saved version; an unsaved new row isn't stored */
      const saved = r.uid === editing ? this.cloned[r.uid] : r;
      if (!saved) return [];
      const { uid: _, ...type } = saved;
      return [type];
    }));
    this.rows.set(getSignoffTypes(this.jointType).map(t => this.toRow(t)));
  }
}

/* the Type with the setting on, or left off when unset */
function withFlag(row: TypeRow, key: 'signsStep', value: string | undefined): TypeRow {
  const copy: TypeRow = { ...row };
  if (value === undefined) delete copy[key]; else Object.assign(copy, { [key]: value });
  return copy;
}

/* a recorded value in words: the field's label and the value's choice label (Inspection Results = SAT) */
function recordedText(v: RecordedValue): string {
  const field = lookupCatalogField(v.fieldKey);
  const value = field?.options?.find(o => o.value === v.value)?.label ?? v.value;
  return `${field?.label ?? v.fieldKey} = ${value}`;
}
