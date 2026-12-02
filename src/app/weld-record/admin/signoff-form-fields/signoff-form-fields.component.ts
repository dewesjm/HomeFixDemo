/* Admin > Signoff Form Fields: every field a signoff form can show, with its default rules. Edit
   changes a field's label, format, typed-in choices and default rules (Show when, Prepopulated from,
   Disabled when, Required), within what that field allows (rules/field-edits.ts); its key and type
   stay fixed. Add field makes a new one (its Type picked once, its key made from the label on Save);
   an added field can be made Inactive, never deleted. The rules use Signoff Type Forms' condition
   editor. Saved to data/signoff-form-fields.ts. */
import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideCheck, LucideChevronDown, LucideChevronRight, LucidePencil, LucidePlus, LucideTrash2 } from '@lucide/angular';

import { catalogFieldTypeLabel, formFields, lookupCatalogField } from '../../catalogs/field-catalog';
import { formFieldValues } from '../../catalogs/field-choices';
import { FieldOption, getSignoffFormFields, resetSignoffFormFields, setSignoffFormFields, SignoffFormField } from '../../../data/signoff-form-fields';
import { disabledRuleText, fillRuleTexts, requiredRuleText, showRuleText } from '../../signoff-forms-logic/field-rules';
import type { RequiredMode } from '../../signoff-forms-logic/field-rules';
import { WTN_FILL_FIELDS } from '../../../future/weld-engineering/procedure-service/procedure-usage';
import { EWACC_FIELDS } from '../../ewacc-service/ewacc-service';
import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { FieldConditionEditorComponent } from '../signoff-type-forms/field-condition-editor.component';
import { StepFieldChoice } from '../signoff-type-forms/condition-group-editor.component';
import { WorkGroup, conditionToWork } from '../signoff-type-forms/rules/condition-work';
import { CondKind, EWACC, OpenCondition, THIS_STEP, WTN, fillChoices, fillSourceId } from '../signoff-type-forms/rules/definition-edits';
import { SignoffFormFieldRow, signoffFormFieldRow } from './rules/field-rows';
import {
  applyOpenRule, asActivation, canEditDisabledRule, canEditFills, canEditLabel, canEditOtherRules, canEditShowRule,
  canSetActive, defaultRequiredMode, fieldProblem, formatNumber, hasNumberFormat, hasTextFormat, hasTypedOptions, isStartingOption,
  moveDefaultFillUp, NEW_FIELD_KEY, NEW_FIELD_TYPES, NewFieldType, newField, newFieldKey, newFieldType, withDefaultRequiredMode, withNewOption,
} from './rules/field-edits';

/* the dialog's working copy of one field, with the condition editor open on at most one of its rules */
interface EditState extends OpenCondition {
  row: SignoffFormField;
  newOption: string;
  /* a field being added (Add field), not yet saved */
  isNew: boolean;
}

@Component({
  selector: 'app-admin-signoff-form-fields',
  standalone: true,
  imports: [
    NgTemplateOutlet, FormsModule, TableToolbarComponent, SortHeaderComponent, FieldConditionEditorComponent,
    LucidePencil, LucideCheck, LucidePlus, LucideTrash2, LucideChevronDown, LucideChevronRight,
  ],
  templateUrl: './signoff-form-fields.component.html'
})
export class AdminSignoffFormFieldsComponent {
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  table = new TableState<SignoffFormFieldRow>(['label', 'key', 'typeLabel', 'optionsFrom', 'active']);
  editing = signal<EditState | null>(null);

  readonly canEditLabel = canEditLabel;
  readonly hasTextFormat = hasTextFormat;
  readonly hasNumberFormat = hasNumberFormat;
  readonly hasTypedOptions = hasTypedOptions;
  readonly canEditShowRule = canEditShowRule;
  readonly canEditOtherRules = canEditOtherRules;
  readonly canEditDisabledRule = canEditDisabledRule;
  readonly canEditFills = canEditFills;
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
    this.editing.set({
      row: structuredClone(row), newOption: '', isNew: false,
      condKey: null, condKind: 'show', condGroup: conditionToWork(undefined), fillIndex: 0, fillStepId: '', fillFieldKey: '',
    });
  }

  openAdd() {
    this.editing.set({
      row: newField('', 'Text'), newOption: '', isNew: true,
      condKey: null, condKind: 'show', condGroup: conditionToWork(undefined), fillIndex: 0, fillStepId: '', fillFieldKey: '',
    });
  }

  /* a new field's Type: its choices and Format start over, its label and rules are kept */
  setNewType(type: NewFieldType) {
    this.editing.update(e => {
      if (!e) return e;
      const { key: _key, label: _label, type: _type, options: _options, personSearch: _person, maxLength: _len,
        decimals: _dec, min: _min, max: _max, unit: _unit, ...rules } = applyOpenRule(e.row, e);
      return { ...e, condKey: null, row: { ...newField(e.row.label, type), ...rules } };
    });
  }

  setActive(active: boolean) {
    this.updateRow(r => {
      const { inactive: _old, ...rest } = r;
      return active ? rest : { ...rest, inactive: true };
    });
  }

  cancelEdit() {
    this.editing.set(null);
  }

  saveEdit() {
    const e = this.editing();
    if (!e) return;
    const row = applyOpenRule(e.row, e);
    const problem = fieldProblem(row);
    if (problem) {
      this.toast.add({ severity: 'warn', summary: problem, life: 3000 });
      return;
    }
    const rows = getSignoffFormFields();
    const label = row.label.trim();
    if (e.isNew) {
      const added = { ...row, label, key: newFieldKey(label, rows.map(f => f.key)) };
      setSignoffFormFields([...rows, added]);
    } else {
      const saved = { ...row, label };
      setSignoffFormFields(rows.map(f => f.key === saved.key ? saved : f));
    }
    this.refresh();
    this.editing.set(null);
    this.toast.add({ severity: 'success', summary: e.isNew ? 'Added' : 'Saved', detail: label, life: 3000 });
  }

  resetAll() {
    this.confirm.confirmDelete('all changes to the starting fields (added fields stay)', () => {
      resetSignoffFormFields();
      this.refresh();
      this.toast.add({ severity: 'info', summary: 'Reset to defaults', life: 3000 });
    });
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

  setUnit(unit: string) {
    this.updateRow(r => {
      const { unit: _old, ...rest } = r;
      return unit.trim() ? { ...rest, unit: unit.trim() } : rest;
    });
  }

  /* ── Typed choices ── */

  isStartingOption(o: FieldOption): boolean {
    const key = this.editing()?.row.key ?? '';
    return key !== NEW_FIELD_KEY && isStartingOption(key, o.value);
  }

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

  /* ── Default rules ── */

  showLabel(row: SignoffFormField): string {
    return showRuleText(asActivation(row));
  }

  disabledLabel(row: SignoffFormField): string {
    return disabledRuleText(asActivation(row));
  }

  requiredLabel(row: SignoffFormField): string {
    return requiredRuleText(asActivation(row));
  }

  /* each Prepopulated from rule's text in order, or "Not prepopulated" (which opens a new rule) */
  fillLabels(row: SignoffFormField): string[] {
    return fillRuleTexts(asActivation(row), id => id);
  }

  fillCount(row: SignoffFormField): number {
    return row.defaultFills?.length ?? 0;
  }

  /* While its condition editor is open the droplist stays on When, even before a clause is added */
  requiredMode(row: SignoffFormField): RequiredMode {
    return this.isCondOpen('required') ? 'when' : defaultRequiredMode(row);
  }

  setRequiredMode(mode: RequiredMode) {
    this.editing.update(e => {
      if (!e) return e;
      const editingRequired = e.condKey !== null && e.condKind === 'required';
      if (mode === 'when' && editingRequired) return e;
      const row = withDefaultRequiredMode(applyOpenRule(e.row, e), mode);
      if (mode !== 'when') return { ...e, row, condKey: editingRequired ? null : e.condKey };
      return { ...e, row, condKey: row.key, condKind: 'required', condGroup: conditionToWork(row.defaultRequiredIf) };
    });
  }

  isCondOpen(kind: CondKind, index = 0): boolean {
    const e = this.editing();
    return !!e && e.condKey !== null && e.condKind === kind && (kind !== 'fill' || e.fillIndex === index);
  }

  /* `index`: which Prepopulated from rule; one past the last opens a new one */
  toggleCondEditor(kind: CondKind, index = 0) {
    const open = this.isCondOpen(kind, index);
    this.editing.update(e => {
      if (!e) return e;
      /* closing, or opening another: apply the open editor's clauses first */
      const row = applyOpenRule(e.row, e);
      if (open) return { ...e, row, condKey: null };
      const fill = kind === 'fill' ? row.defaultFills?.[index] : undefined;
      const current = kind === 'show' ? row.defaultShowIf : kind === 'disabled' ? row.defaultDisabledIf
        : kind === 'required' ? row.defaultRequiredIf : fill?.when;
      return { ...e, row, condKey: row.key, condKind: kind, condGroup: conditionToWork(current), fillIndex: index,
        fillStepId: fillSourceId(fill), fillFieldKey: fill?.fieldKey ?? '' };
    });
  }

  setCondGroup(group: WorkGroup) {
    this.editing.update(e => e && { ...e, condGroup: group });
  }

  setFillSource(pick: { fillStepId: string; fillFieldKey: string }) {
    this.editing.update(e => e && { ...e, ...pick });
  }

  moveFillUp() {
    this.editing.update(e => {
      if (!e || e.condKind !== 'fill' || e.fillIndex < 1) return e;
      return { ...e, row: moveDefaultFillUp(applyOpenRule(e.row, e), e.fillIndex), fillIndex: e.fillIndex - 1 };
    });
  }

  /* the fields a default rule's "This step field" can test: Inspection Results, then every other
     ordinary form field (the field's own form isn't known here) */
  private otherFields = computed(() => {
    const key = this.editing()?.row.key;
    return formFields().filter(f => f.key !== key && !f.inactive && !f.ownComponent && !f.signoffValue);
  });

  condStepFields = computed((): StepFieldChoice[] => [
    { key: 'result', label: 'Inspection Results (SAT/UNSAT)', values: [{ value: 'sat', label: 'SAT' }, { value: 'unsat', label: 'UNSAT' }] },
    ...this.otherFields().map(f => ({ key: f.key, label: f.label, values: formFieldValues(f), yesNo: f.type === 'checkbox' })),
  ]);

  /* a default rule can copy from this signoff, the WTN or EWACC (routing steps differ by joint type,
     so step sources are set per form on Signoff Type Forms) */
  fillChoiceList = computed(() => {
    const e = this.editing();
    if (!e) return [];
    const sources = [
      { stepId: THIS_STEP, stepLabel: 'This signoff', fields: this.otherFields().map(f => ({ key: f.key, label: f.label })) },
      { stepId: WTN, stepLabel: 'WTN', fields: WTN_FILL_FIELDS.map(f => ({ key: f.key, label: f.label })) },
      { stepId: EWACC, stepLabel: 'EWACC', fields: EWACC_FIELDS.map(f => ({ key: f.key, label: f.label })) },
    ];
    return fillChoices(sources, { stepId: e.fillStepId, key: e.fillFieldKey }, key => lookupCatalogField(key)?.label ?? key);
  });

  /* ── Export ── */

  exportCsv() {
    downloadCsv('signoff-form-fields', [
      { header: 'Label', value: (r: SignoffFormFieldRow) => r.label },
      { header: 'Key', value: r => r.key },
      { header: 'Type', value: r => r.typeLabel },
      { header: 'Options from', value: r => r.optionsFrom },
      { header: 'Format', value: r => r.format },
      { header: 'Default rules', value: r => r.rules.join('; ') },
      { header: 'Active', value: r => r.active },
    ], this.table.sorted());
  }
}
