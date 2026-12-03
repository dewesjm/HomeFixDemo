/* Admin → Signoff Type Forms: one definition per Type (Admin > Signoff Types), plus
   Excavation NDT's own (one shared by every round). A row expands to one line per field, its rules
   stacked as Conditions | Behaviors; editing picks any field from the catalog and sets when it shows,
   when it's prepopulated (from a routing step, this step, the WTN or EWACC; several rules are tried in
   order, the first that holds wins), when it's disabled, when it's
   required (Never / Always / When), and its Checks (field-checks-box, check-edits.ts). The dialog's Layout list sets each field's and heading's line
   number (which also places Inspection Results) and the fields' widths, and a definition with
   verify-grid rows says what they're checked against. Conditions are AND/OR groups
   (field-condition-editor, condition-group-editor; their edits are written back by
   definition-edits.ts); the Layout list is definition-layout-list. Add's list is the Types; picking
   one that already has a definition edits it. Stored by data/signoff-type-forms.ts. */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { formFieldValues } from '../../catalogs/field-choices';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LucidePencil, LucideCheck, LucideTrash2,
  LucideChevronDown, LucideChevronRight,
} from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import {
  defaultTypeDefinitions, TypeDefinition, FieldActivation, getStepFieldConfig, setStepFieldConfig, resetStepFieldConfig,
  DECISION_KEY, type VerifyAgainst,
} from '../../../data/signoff-type-forms';
import { getActivationForStep, definitionFields } from '../../signoff-forms-logic/signoff-type-form-rules';
import { activeFormFields, catalogFieldOptionsFrom, catalogFieldTypeLabel, isVerifyRow, lookupCatalogField } from '../../catalogs/field-catalog';
import { ewaccSourceField } from '../../catalogs/option-sources';
import { getTemplates } from '../../routing-logic/routing-settings-rules';
import {
  isAlwaysReadOnly,
  requiredRuleText,
  requiredMode,
  withRequiredMode,
  withRequiredMessage,
  standardRequiredMessage,
  showRuleText,
  disabledRuleText,
  hasBuiltInShowRule,
  hasFixedRules,
  effectiveFills,
  fillRuleTexts,
} from '../../signoff-forms-logic/field-rules';
import { signoffTypeOptions } from '../../signoff-forms-logic/signoff-type-routing-rules';
import { getSignoffTypes } from '../../../data/signoff-types';
import { isDefinitionLockedField } from '../../signoff-forms-logic/stage-rules';
import { drawnByOwnForm } from '../../signoff-forms-logic/signoff-parts';
import { fieldRuleLines } from '../../signoff-forms-logic/field-rule-lines';
import type { FieldRuleLine } from '../../signoff-forms-logic/field-rule-lines';
import type { RequiredMode } from '../../signoff-forms-logic/field-rules';
import { WTN_FILL_FIELDS } from '../../../future/weld-engineering/procedure-service/procedure-usage';
import { EWACC_FIELDS } from '../../ewacc-service/ewacc-service';
import { WorkGroup, conditionToWork } from './rules/condition-work';
import { StepFieldChoice } from './condition-group-editor.component';
import { CondKind, EWACC, OpenCondition, THIS_STEP, WTN, applyOpenCondition, copyActivation, fillChoices, fillSourceId, moveFillUp } from './rules/definition-edits';
import { FieldConditionEditorComponent } from './field-condition-editor.component';
import { FieldChecksBoxComponent } from './field-checks-box.component';
import { operandChoices, withChecks, withoutIncompleteChecks } from './rules/check-edits';
import type { FieldCheck } from '../../../data/signoff-type-forms';
import type { Choice } from './choice-select.component';
import { JOINT_AND_FABRICATION_FIELDS, fieldChoiceLabel } from '../../catalogs/field-choices';
import { DefinitionLayoutListComponent } from './definition-layout-list.component';
import { withNewField } from '../../signoff-forms-logic/definition-layout';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';
import { JointTypeSelectComponent } from '../joint-type-settings/joint-type-select.component';

interface DefRow {
  uid: string;
  typeId: string;
  typeLabel: string;
  fieldLabels: string;          // flat text used for table search
  fieldActivations: FieldActivation[];
  fieldRules: { key: string; label: string; typeLabel: string; lines: FieldRuleLine[] }[];
  verifyAgainst?: VerifyAgainst;
}

/* the dialog's working copy of a definition, with the condition editor open on at most one field */
interface EditState extends OpenCondition {
  uid: string | null;   /* null = new row */
  typeId: string;
  typeLabel: string;
  fieldActivations: FieldActivation[];
  verifyAgainst?: VerifyAgainst;
}

let seq = 0;

@Component({
  selector: 'app-admin-signoff-type-forms',
  standalone: true,
  imports: [
    JointTypeSelectComponent,
    CommonModule, FormsModule, TableToolbarComponent, SortHeaderComponent,
    FieldConditionEditorComponent, FieldChecksBoxComponent, DefinitionLayoutListComponent,
    LucidePencil, LucideCheck, LucideTrash2, LucideChevronDown, LucideChevronRight,
  ],
  templateUrl: './signoff-type-forms.component.html',
})
export class AdminSignoffTypeFormsComponent {
  /* the joint type whose settings table this page edits (Joint type select, the URL) */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  /* every active catalog field can be on any step */
  fieldChoices = activeFormFields().map(f => ({ key: f.key, label: f.label, typeLabel: catalogFieldTypeLabel(f), optionsFrom: catalogFieldOptionsFrom(f) }));
  /* the Fields list's search box: fields whose name contains it, any case */
  fieldSearch = signal('');
  shownFieldChoices = computed(() => {
    const text = this.fieldSearch().trim().toLowerCase();
    return text ? this.fieldChoices.filter(f => f.label.toLowerCase().includes(text)) : this.fieldChoices;
  });

  /* Routing sources for Prepopulated from, and the Types whose forms can be edited. */
  private readonly routingSteps = getTemplates(this.jointType).map(s => ({ stepId: s.id, stepLabel: s.label }));
  private readonly types = [
    ...getSignoffTypes(this.jointType).map(t => ({ typeId: t.value, typeLabel: t.label })),
  ];

  rows = signal<DefRow[]>([]);
  editing = signal<EditState | null>(null);
  table = new TableState<DefRow>(['typeLabel', 'fieldLabels']);

  constructor() {
    this.rows.set(this.buildRows());
    effect(() => this.table.setRows(this.rows()));
  }

  /* ── Table rows ── */

  private stepLabel(stepId: string): string {
    return this.routingSteps.find(s => s.stepId === stepId)?.stepLabel ?? stepId;
  }

  private typeLabel(typeId: string): string {
    return this.types.find(t => t.typeId === typeId)?.typeLabel ?? `${typeId} (not in Signoff Types)`;
  }

  /* every Type with a seeded definition, merged with any stored overrides, then any other stored ones */
  private buildRows(): DefRow[] {
    const stored = getStepFieldConfig(this.jointType);
    const defaults = defaultTypeDefinitions(this.jointType);
    const rows: DefRow[] = defaults.map(def => {
      const act = stored.find(a => a.typeId === def.typeId) ?? def;
      return this.toRow(def.typeId, act.fields, act.verifyAgainst ?? def.verifyAgainst);
    });
    for (const act of stored) {
      if (!defaults.some(d => d.typeId === act.typeId)) rows.push(this.toRow(act.typeId, act.fields, act.verifyAgainst));
    }
    return rows;
  }

  private toRow(typeId: string, fields: FieldActivation[], verifyAgainst?: VerifyAgainst): DefRow {
    const fieldRules = definitionFields(fields).map(f => ({
      key: f.key,
      /* a form can still list a field made Inactive since; it isn't drawn */
      label: (lookupCatalogField(f.key)?.label ?? f.key) + (lookupCatalogField(f.key)?.inactive ? ' (Inactive)' : ''),
      typeLabel: catalogFieldTypeLabel(lookupCatalogField(f.key) ?? { type: 'text' }),
      lines: fieldRuleLines(f, id => this.stepLabel(id)),
    }));
    return {
      uid: `sfd-${++seq}`,
      typeId,
      typeLabel: this.typeLabel(typeId),
      fieldLabels: fieldRules.map(f => f.label).join(', '),
      fieldActivations: fields.map(f => ({ ...f })),
      fieldRules,
      ...(verifyAgainst && { verifyAgainst }),
    };
  }

  /* rows expanded to their fields' rules, by Type (kept across saves) */
  expanded = signal(new Set<string>());

  toggleExpanded(typeId: string) {
    this.expanded.update(s => {
      const next = new Set(s);
      if (!next.delete(typeId)) next.add(typeId);
      return next;
    });
  }

  /* the Types (and Excavation NDT); ones that already have a definition say so */
  addableTypes = computed(() => {
    const used = new Set(this.rows().map(r => r.typeId));
    return this.types.map(t => ({ typeId: t.typeId, typeLabel: t.typeLabel + (used.has(t.typeId) ? ' (has a definition)' : '') }));
  });

  /* ── Dialog: open / save / cancel ── */

  addRow() {
    this.table.clearFilters();
    this.fieldSearch.set('');
    this.editing.set({
      uid: null, typeId: '', typeLabel: '', fieldActivations: [], condKey: null, condKind: 'show', condGroup: conditionToWork(undefined),
      fillIndex: 0, fillStepId: '', fillFieldKey: '',
    });
  }

  openEdit(row: DefRow) {
    this.fieldSearch.set('');
    this.editing.set({
      uid: row.uid,
      typeId: row.typeId,
      typeLabel: row.typeLabel,
      fieldActivations: row.fieldActivations.map(copyActivation),
      verifyAgainst: row.verifyAgainst,
      condKey: null,
      condKind: 'show',
      condGroup: conditionToWork(undefined),
      fillIndex: 0,
      fillStepId: '',
      fillFieldKey: '',
    });
  }

  saveEdit() {
    const e = this.editing();
    if (!e) return;
    if (!e.typeId) {
      this.toast.add({ severity: 'warn', summary: 'Pick a type', life: 3000 });
      return;
    }

    /* commit any open condition editor first; checks with nothing to compare with are dropped */
    const fieldActivations = withoutIncompleteChecks(applyOpenCondition(e.fieldActivations, e));

    const updated = this.toRow(e.typeId, fieldActivations, this.hasVerifyRows(e) ? e.verifyAgainst ?? 'record' : undefined);

    if (e.uid) {
      this.rows.update(r => r.map(x => x.uid === e.uid ? { ...updated, uid: e.uid } : x));
    } else {
      this.rows.update(r => [...r, updated]);
    }

    this.persist();
    this.editing.set(null);
    this.toast.add({ severity: 'success', summary: 'Saved', detail: e.typeLabel, life: 3000 });
  }

  cancelEdit() {
    this.editing.set(null);
  }

  /* a Type that already has a definition opens it for editing instead of starting blank */
  setEditType(typeId: string) {
    const existing = this.rows().find(r => r.typeId === typeId);
    if (existing) { this.openEdit(existing); return; }
    this.editing.update(e => e ? { ...e, typeId, typeLabel: this.typeLabel(typeId), fieldActivations: [] } : null);
  }

  /* ── Delete / Reset ── */

  deleteRow(row: DefRow) {
    if (defaultTypeDefinitions(this.jointType).some(d => d.typeId === row.typeId)) {
      this.confirm.confirmDelete(`${row.typeLabel} (resets to defaults)`, () => {
        this.rows.update(r => r.map(x => x.uid === row.uid ? this.toRowFromDefaults(row.typeId, x.uid) : x));
        this.persist();
        this.toast.add({ severity: 'info', summary: 'Reset to defaults', detail: row.typeLabel, life: 3000 });
      });
    } else {
      this.confirm.confirmDelete(row.typeLabel, () => {
        this.rows.update(r => r.filter(x => x.uid !== row.uid));
        this.persist();
        this.toast.add({ severity: 'info', summary: 'Deleted', detail: row.typeLabel, life: 3000 });
      });
    }
  }

  private toRowFromDefaults(typeId: string, uid: string): DefRow {
    const def = defaultTypeDefinitions(this.jointType).find(d => d.typeId === typeId);
    const row = this.toRow(typeId, def?.fields ?? [], def?.verifyAgainst);
    return { ...row, uid };
  }

  resetAll() {
    this.confirm.confirmDelete('all custom definitions', () => {
      resetStepFieldConfig(this.jointType);
      this.rows.set(this.buildRows());
      this.toast.add({ severity: 'info', summary: 'Reset to defaults', life: 3000 });
    });
  }

  /* ── Field toggles ── */

  hasField(key: string): boolean {
    return !!this.editing()?.fieldActivations.some(f => f.key === key);
  }

  /* fields the step's routing reads when it's signed (e.g. Repair Code) can't be removed */
  isLocked(key: string): boolean {
    const e = this.editing();
    return !!e?.typeId && isDefinitionLockedField(e.typeId, key) && this.hasField(key);
  }

  /* what taking a routing-read field off this step does (e.g. Release to welding), or that routing
     ignores it on this step */


  toggleField(key: string) {
    if (this.isLocked(key)) return;
    this.editing.update(e => {
      if (!e) return e;
      const acts = e.fieldActivations;
      const idx = acts.findIndex(f => f.key === key);
      const next = idx >= 0 ? acts.filter(f => f.key !== key) : withNewField(acts, key);
      /* close condition editor if the field was just removed */
      const condKey = (idx >= 0 && e.condKey === key) ? null : e.condKey;
      return { ...e, fieldActivations: next, condKey };
    });
  }

  /* ── Condition editor ── */

  private activation(key: string): FieldActivation {
    return this.editing()?.fieldActivations.find(a => a.key === key) ?? { key };
  }

  condLabel(key: string): string {
    return showRuleText(this.activation(key));
  }

  disabledLabel(key: string): string {
    return disabledRuleText(this.activation(key));
  }

  /* While its condition editor is open the droplist stays on When, even before a clause is added */
  requiredModeOf(key: string): RequiredMode {
    return this.isCondOpen(key, 'required') ? 'when' : requiredMode(this.activation(key));
  }

  requiredMessageOf(key: string): string {
    return this.activation(key).requiredMessage ?? '';
  }

  /* the standard wording, shown in the empty Error message box */
  requiredMessagePlaceholder(key: string): string {
    const label = lookupCatalogField(key)?.label ?? key;
    return key.startsWith('affectedMicVerified') ? 'Please verify MIC for <item>' : standardRequiredMessage(key, label);
  }

  /* Degree of RT Performed's minimum (rt-degree-minimum.ts); '' = none */
  minimumOf(key: string): string {
    return this.activation(key).minimum ?? '';
  }

  setMinimum(key: string, minimum: string) {
    this.editing.update(e => e && { ...e, fieldActivations: e.fieldActivations.map(a => {
      if (a.key !== key) return a;
      const { minimum: _old, ...rest } = a;
      return minimum === 'jointRtDegree' ? { ...rest, minimum } : rest;
    }) });
  }

  setRequiredMessage(key: string, message: string) {
    this.editing.update(e => e && { ...e, fieldActivations: e.fieldActivations.map(a => a.key === key ? withRequiredMessage(a, message) : a) });
  }

  requiredLabel(key: string): string {
    return requiredRuleText(this.activation(key));
  }

  isBuiltIn(key: string): boolean {
    return hasBuiltInShowRule(key);
  }

  isReadOnly(key: string): boolean {
    return isAlwaysReadOnly(key);
  }

  isFixed(key: string): boolean {
    return hasFixedRules(key);
  }

  /* a Prepopulated from rule needs a field the person could otherwise type into, drawn as an ordinary field of the step */
  canFill(key: string): boolean {
    return !hasFixedRules(key) && !isAlwaysReadOnly(key) && !drawnByOwnForm({ jointType: this.jointType, typeId: this.editing()?.typeId ?? '' }, key);
  }

  /* each Prepopulated from rule's text in order, or "Not prepopulated" (which opens a new rule) */
  fillLabels(key: string): string[] {
    return fillRuleTexts(this.activation(key), id => this.stepLabel(id));
  }

  fillCount(key: string): number {
    return effectiveFills(this.activation(key)).length;
  }

  /* a field whose Options from is one EWACC field but whose Prepopulated from EWACC rule fills from
     another: the droplist would offer one field's values and fill in the other's ('' = they agree) */
  ewaccMismatch(key: string): string {
    const listed = ewaccSourceField(lookupCatalogField(key)?.optionsFrom);
    if (!listed) return '';
    const filled = effectiveFills(this.activation(key)).find(f => f.from === 'ewacc' && f.fieldKey !== listed);
    if (!filled) return '';
    const label = (k: string) => EWACC_FIELDS.find(f => f.key === k)?.label ?? k;
    return `Options from is EWACC > ${label(listed)}, but Prepopulated from EWACC fills from ${label(filled.fieldKey)}.`;
  }

  /* the open Prepopulated from rule moves one place earlier in the order, and stays open */
  moveFillUp() {
    this.editing.update(e => {
      if (!e?.condKey || e.condKind !== 'fill' || e.fillIndex < 1) return e;
      const applied = applyOpenCondition(e.fieldActivations, e);
      return { ...e, fieldActivations: moveFillUp(applied, e.condKey, e.fillIndex), fillIndex: e.fillIndex - 1 };
    });
  }

  /* a source's fields: the WTN's values, what EWACC returns, this step's other fields, or the fields of every Type that step offers */
  private fillSourceFields(sourceId: string, e: EditState): { key: string; label: string }[] {
    if (sourceId === WTN) return WTN_FILL_FIELDS.map(f => ({ key: f.key, label: f.label }));
    if (sourceId === EWACC) return EWACC_FIELDS.map(f => ({ key: f.key, label: f.label }));
    const acts = sourceId === THIS_STEP ? e.fieldActivations.filter(a => a.key !== e.condKey)
      : (signoffTypeOptions(this.jointType, sourceId) ?? []).flatMap(o => this.rows().find(r => r.typeId === o.value)?.fieldActivations ?? getActivationForStep({ jointType: this.jointType, typeId: o.value }).fields);
    const keys = [...new Set(definitionFields(acts).map(a => a.key))];
    return keys.map(key => ({ key, label: lookupCatalogField(key)?.label ?? key }));
  }

  /* everything a field can be prepopulated from, as one list: this step, the WTN, EWACC, then the routing steps */
  fillChoiceList = computed(() => {
    const e = this.editing();
    if (!e) return [];
    const sources = [{ stepId: THIS_STEP, stepLabel: 'This signoff' }, { stepId: WTN, stepLabel: 'WTN' }, { stepId: EWACC, stepLabel: 'EWACC' }, ...this.routingSteps]
      .map(s => ({ ...s, fields: this.fillSourceFields(s.stepId, e) }));
    return fillChoices(sources, { stepId: e.fillStepId, key: e.fillFieldKey }, key => lookupCatalogField(key)?.label ?? key);
  });

  setFillSource(pick: { fillStepId: string; fillFieldKey: string }) {
    this.editing.update(e => e ? { ...e, ...pick } : e);
  }

  /* When opens the condition editor; Never and Always close it without applying its clauses */
  setRequiredMode(key: string, mode: RequiredMode) {
    this.editing.update(e => {
      if (!e) return e;
      const editingRequired = e.condKey === key && e.condKind === 'required';
      if (mode === 'when' && editingRequired) return e;
      /* opening: apply the clauses of the editor that was open first */
      const current = mode === 'when' ? applyOpenCondition(e.fieldActivations, e) : e.fieldActivations;
      const fieldActivations = current.map(a => a.key === key ? withRequiredMode(a, mode) : a);
      if (mode !== 'when') return { ...e, fieldActivations, condKey: editingRequired ? null : e.condKey };
      const act = fieldActivations.find(a => a.key === key);
      const cond = act?.requiredIf;
      return { ...e, fieldActivations, condKey: key, condKind: 'required', condGroup: conditionToWork(cond) };
    });
  }

  /* `index`: which Prepopulated from rule or Check */
  isCondOpen(key: string, kind: CondKind = 'show', index = 0): boolean {
    const e = this.editing();
    return !!e && e.condKey === key && e.condKind === kind
      && (kind === 'fill' ? e.fillIndex === index : kind === 'check' ? e.checkIndex === index : true);
  }

  isAnyCondOpen(key: string): boolean {
    return this.editing()?.condKey === key;
  }

  /* `index`: which Prepopulated from rule; one past the last opens a new one */
  toggleCondEditor(key: string, kind: CondKind = 'show', index = 0) {
    const open = this.isCondOpen(key, kind, index);
    this.editing.update(e => {
      if (!e) return e;
      /* closing, or opening another: apply the open editor's clauses first */
      const fieldActivations = applyOpenCondition(e.fieldActivations, e);
      if (open) return { ...e, fieldActivations, condKey: null };
      const act = fieldActivations.find(a => a.key === key) ?? { key };
      const fill = kind === 'fill' ? effectiveFills(act)[index] : undefined;
      const current = kind === 'show' ? act.showIf
        : kind === 'disabled' ? act.disabledIf
        : kind === 'required' ? act.requiredIf
        : kind === 'check' ? act.checks?.[index]?.when : fill?.when;
      return { ...e, fieldActivations, condKey: key, condKind: kind, condGroup: conditionToWork(current),
        fillIndex: kind === 'fill' ? index : 0, checkIndex: kind === 'check' ? index : undefined,
        fillStepId: fillSourceId(fill), fillFieldKey: fill?.fieldKey ?? '' };
    });
  }

  /* ── Checks ── */

  /* the field's checks with an open When editor's working copy applied, so an edit keeps it */
  checksOf(key: string): FieldCheck[] {
    const e = this.editing();
    if (!e) return [];
    const acts = e.condKey === key && e.condKind === 'check' ? applyOpenCondition(e.fieldActivations, e) : e.fieldActivations;
    return acts.find(a => a.key === key)?.checks ?? [];
  }

  /* a check added or removed closes its When editor (the list already holds what it had) */
  setChecks(key: string, checks: FieldCheck[]) {
    this.editing.update(e => {
      if (!e) return e;
      const openHere = e.condKey === key && e.condKind === 'check';
      const close = openHere && checks.length !== this.checksOf(key).length;
      const fieldActivations = e.fieldActivations.map(a => a.key === key ? withChecks(a, checks) : a);
      return { ...e, fieldActivations, ...(close ? { condKey: null } : {}) };
    });
  }

  /* which check's When is open on this field, or null */
  openCheckIndex(key: string): number | null {
    const e = this.editing();
    return e?.condKey === key && e.condKind === 'check' ? e.checkIndex ?? null : null;
  }

  /* Compared to: a number, the definition's other typed-in fields, then Joint Details and Fabrication */
  checkChoices(key: string): Choice[] {
    const e = this.editing();
    if (!e) return [];
    const form = definitionFields(e.fieldActivations)
      .filter(a => a.key !== key && !drawnByOwnForm({ jointType: this.jointType, typeId: e.typeId }, a.key))
      .flatMap(a => { const cat = lookupCatalogField(a.key); return cat ? [{ key: a.key, label: cat.label }] : []; });
    const joint = JOINT_AND_FABRICATION_FIELDS.map(f => ({ key: f.key, label: fieldChoiceLabel(f) }));
    return operandChoices(form, joint, this.checksOf(key).flatMap(c => [c.value, c.high]));
  }

  /* Checks are for fields a value is typed into: Text and Number */
  canCheck(key: string): boolean {
    const type = lookupCatalogField(key)?.type;
    return (type === 'text' || type === 'number') && !isAlwaysReadOnly(key);
  }

  fieldLabel(key: string): string {
    return lookupCatalogField(key)?.label ?? key;
  }

  setCondGroup(group: WorkGroup) {
    this.editing.update(e => e ? { ...e, condGroup: group } : e);
  }

  /* what a condition's "This step field" can test: Inspection Results (stored on the step itself),
     then the definition's own fields other than the one being edited; fields drawn their own way
     aren't in the step's values, so they're left out. Type is offered only on Excavation NDT, whose one
     definition serves every inspection kind. */
  condStepFields = computed((): StepFieldChoice[] => {
    const e = this.editing();
    if (!e) return [];
    const own = definitionFields(e.fieldActivations)
      .filter(a => a.key !== e.condKey && !drawnByOwnForm({ jointType: this.jointType, typeId: e.typeId }, a.key))
      .flatMap(a => {
        const cat = lookupCatalogField(a.key);
        if (!cat) return [];
        return [{ key: a.key, label: cat.label, values: formFieldValues(cat), yesNo: cat.type === 'checkbox' }];
      });
    const result = e.fieldActivations.some(a => a.key === DECISION_KEY)
      ? [{ key: 'result', label: 'Inspection Results (SAT/UNSAT)', values: [{ value: 'sat', label: 'SAT' }, { value: 'unsat', label: 'UNSAT' }] }] : [];
    return [...result, ...own];
  });

  /* ── Verify grid ── */

  hasVerifyRows(e: EditState): boolean {
    return e.fieldActivations.some(a => isVerifyRow(a.key));
  }

  setVerifyAgainst(value: VerifyAgainst) {
    this.editing.update(e => e ? { ...e, verifyAgainst: value } : e);
  }

  /* ── Edit window sections ── */

  /* Layout and Fields each collapse from their heading; both start open */
  layoutOpen = signal(true);
  fieldsOpen = signal(true);

  toggleSection(label: string) {
    const open = label === 'Layout' ? this.layoutOpen : this.fieldsOpen;
    open.set(!open());
  }

  /* ── Layout ── */

  setLayout(fieldActivations: FieldActivation[]) {
    this.editing.update(e => e ? { ...e, fieldActivations } : e);
  }

  /* ── Persist + Export ── */

  private persist() {
    const config: TypeDefinition[] = this.rows()
      .map(r => ({ typeId: r.typeId, fields: r.fieldActivations, ...(r.verifyAgainst && { verifyAgainst: r.verifyAgainst }) }));
    setStepFieldConfig(this.jointType, config);
  }

  exportCsv() {
    downloadCsv('signoff-type-forms', [
      { header: 'Type', value: (r: DefRow) => r.typeLabel },
      { header: 'Fields', value: (r: DefRow) => r.fieldLabels },
    ], this.table.sorted());
  }
}
