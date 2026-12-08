/* Admin > Signoff Form Fields: every field a signoff form can show. Edit changes a field's label,
   Options from (and Filtered by, for half of a paired table), format, typed-in choices, Read-only and Starts checked, within what that field's type allows
   (signoff-forms-logic/form-field-edits.ts); its key and type stay fixed. Add field makes a new one (its
   Type picked once, its key made from the label on Save; the key isn't shown here, only to developers
   and on Admin > Services). Any field can be made Inactive, never deleted; the dialog says what built-in
   rules read the field (field-code-uses.ts). A field's rules are set per form on Signoff Type Forms.
   Saved to data/signoff-form-fields.ts. */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideCheck, LucidePencil, LucidePlus, LucideTrash2 } from '@lucide/angular';

import { catalogFieldTypeLabel, formFields } from '../../catalogs/field-catalog';
import { getSignoffFormFields, SignoffFormField } from '../../../data/signoff-form-fields';
import { ToastService } from '../../../shared/toast.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { SignoffFormFieldRow, signoffFormFieldRow } from './rules/field-rows';
import {
  canSetActive, formatNumber, NEW_FIELD_TYPES, NewFieldType, newField, newFieldType, withNewOption,
} from './rules/field-edits';
import {
  canSetReadOnly, canSetStartsChecked, canSetTextFormat, hasNumberFormat, hasOptionsFrom, hasTextFormat, hasTypedOptions,
} from '../../signoff-forms-logic/form-field-edits';
import { choiceCodeUses, fieldCodeUses } from '../../signoff-forms-logic/field-code-uses';
import { OptionSource, optionSources } from '../../catalogs/option-sources';
import { saveSignoffFormField } from '../../reference-data-service/reference-data-service';
import { filteringChoices } from '../../signoff-forms-logic/filtered-by';

/* the dialog's working copy of one field */
interface EditState {
  row: SignoffFormField;
  newOption: string;
  /* a field being added (Add field), not yet saved */
  isNew: boolean;
}

@Component({
  selector: 'app-admin-signoff-form-fields',
  standalone: true,
  imports: [
    FormsModule, TableToolbarComponent, SortHeaderComponent, LucidePencil, LucideCheck, LucidePlus, LucideTrash2,
  ],
  templateUrl: './signoff-form-fields.component.html'
})
export class AdminSignoffFormFieldsComponent {
  private toast = inject(ToastService);

  table = new TableState<SignoffFormFieldRow>(['label', 'typeLabel', 'optionsFrom', 'readOnly', 'active']);
  editing = signal<EditState | null>(null);

  readonly hasTextFormat = hasTextFormat;
  readonly hasNumberFormat = hasNumberFormat;
  readonly canSetTextFormat = canSetTextFormat;
  readonly hasTypedOptions = hasTypedOptions;
  readonly hasOptionsFrom = hasOptionsFrom;
  readonly canSetReadOnly = canSetReadOnly;
  readonly canSetStartsChecked = canSetStartsChecked;
  readonly fieldCodeUses = fieldCodeUses;
  readonly choiceCodeUses = choiceCodeUses;
  /* the Options from select's groups */
  readonly sourceGroups: { label: string; sources: OptionSource[] }[] = (['Admin', 'Navwald', 'EWACC'] as const)
    .map(g => ({ label: g, sources: optionSources().filter(s => s.group === g) }));
  readonly typeLabel = catalogFieldTypeLabel;
  readonly canSetActive = canSetActive;
  readonly newFieldTypes = NEW_FIELD_TYPES;
  readonly newFieldType = newFieldType;

  constructor() {
    this.refresh();
  }

  private refresh() {
    this.table.setRows(formFields().map(signoffFormFieldRow));
  }

  /* ── Dialog ── */

  openEdit(key: string) {
    const row = getSignoffFormFields().find(f => f.key === key);
    if (!row) return;
    this.editing.set({ row: structuredClone(row), newOption: '', isNew: false });
  }

  openAdd() {
    this.editing.set({ row: newField('', 'Text'), newOption: '', isNew: true });
  }

  /* a new field's Type: its choices and Format start over, its label and Active are kept */
  setNewType(type: NewFieldType) {
    this.editing.update(e => e && { ...e, row: { ...newField(e.row.label, type), ...(e.row.inactive ? { inactive: true } : {}) } });
  }

  setActive(active: boolean) {
    this.updateRow(r => {
      const { inactive: _old, ...rest } = r;
      return active ? rest : { ...rest, inactive: true };
    });
  }

  /* Read-only: shown on every form but never typed into */
  setReadOnly(readOnly: boolean) {
    this.updateRow(r => {
      const { disabled: _old, ...rest } = r;
      return readOnly ? { ...rest, disabled: true } : rest;
    });
  }

  /* Starts checked: a new routing starts with this checkbox ticked */
  setStartsChecked(on: boolean) {
    this.updateRow(r => {
      const { startsChecked: _old, ...rest } = r;
      return on ? { ...rest, startsChecked: true } : rest;
    });
  }

  cancelEdit() {
    this.editing.set(null);
  }

  /* saved through Reference Data Service's saveSignoffFormField, the call Admin > Services runs */
  saveEdit() {
    const e = this.editing();
    if (!e) return;
    const { key, ...row } = e.row;
    const result = saveSignoffFormField(e.isNew ? row : { key, ...row });
    if (!result.ok) {
      this.toast.add({ severity: 'warn', summary: result.error });
      return;
    }
    this.refresh();
    this.editing.set(null);
    this.toast.add({ severity: 'success', summary: e.isNew ? 'Added' : 'Saved', detail: result.data.field.label });
  }

  private updateRow(change: (row: SignoffFormField) => SignoffFormField) {
    this.editing.update(e => e && { ...e, row: change(e.row) });
  }

  setLabel(label: string) {
    this.updateRow(r => ({ ...r, label }));
  }

  /* ── Format ── */

  /* a number box's value: blank (null from the input) = not set */
  setFormat(prop: 'maxLength' | 'decimals' | 'min' | 'max', value: number | string | null) {
    const n = value === null ? undefined : formatNumber(String(value));
    this.updateRow(r => {
      const { [prop]: _old, ...rest } = r;
      return n === undefined ? rest as SignoffFormField : { ...rest, [prop]: n };
    });
  }

  /* Any text or Number or NC: the other kind's Format values are dropped */
  setTextFormat(numberOrNc: boolean) {
    this.updateRow(r => {
      const { textFormat: _f, maxLength: _l, decimals: _d, min: _min, max: _max, unit: _u, ...rest } = r;
      return numberOrNc ? { ...rest, textFormat: 'numberOrNc' } : rest;
    });
  }

  setUnit(unit: string) {
    this.updateRow(r => {
      const { unit: _old, ...rest } = r;
      return unit.trim() ? { ...rest, unit: unit.trim() } : rest;
    });
  }

  /* ── Options from ── */

  /* a source's id, or null for a typed list (its choices start empty, or as they were); a new source
     starts not filtered */
  setOptionsFrom(id: string | null) {
    this.updateRow(r => {
      const { optionsFrom: _old, filteredBy: _n, options, ...rest } = r;
      return id ? { ...rest, optionsFrom: id } : { ...rest, options: options ?? [] };
    });
  }

  /* the fields this one can be Filtered by (none = no Filtered by select) */
  filteringChoices(row: SignoffFormField): SignoffFormField[] {
    return filteringChoices(row, getSignoffFormFields());
  }

  /* a field's key, or null for not filtered */
  setFilteredBy(key: string | null) {
    this.updateRow(r => {
      const { filteredBy: _old, ...rest } = r;
      return key ? { ...rest, filteredBy: key } : rest;
    });
  }

  /* ── Typed choices ── */

  setOptionLabel(index: number, label: string) {
    this.updateRow(r => ({ ...r, options: (r.options ?? []).map((o, i) => i === index ? { ...o, label } : o) }));
  }

  removeOption(index: number) {
    this.updateRow(r => ({ ...r, options: (r.options ?? []).filter((_, i) => i !== index) }));
  }

  setNewOption(text: string) {
    this.editing.update(e => e && { ...e, newOption: text });
  }

  addOption() {
    const e = this.editing();
    if (!e?.newOption.trim()) return;
    this.editing.set({ ...e, newOption: '', row: { ...e.row, options: withNewOption(e.row.options ?? [], e.newOption) } });
  }

  /* ── Export ── */

  exportCsv() {
    downloadCsv('signoff-form-fields', [
      { header: 'Label', value: (r: SignoffFormFieldRow) => r.label },
      { header: 'Type', value: r => r.typeLabel },
      { header: 'Options from', value: r => r.optionsFrom },
      { header: 'Filtered by', value: r => r.filteredBy },
      { header: 'Format', value: r => r.format },
      { header: 'Read-only', value: r => r.readOnly },
      { header: 'Starts checked', value: r => r.startsChecked },
      { header: 'Active', value: r => r.active },
    ], this.table.sorted());
  }
}
