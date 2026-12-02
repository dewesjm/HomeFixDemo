/* Admin > Signoff Form Fields edits: the condition editor's working copy written back to the row's
   default rules, the Required droplist and typed options on a row, a new field's starting row, and
   Active for added fields. What each field lets admin change is signoff-forms-logic/form-field-edits.ts
   (shared with Reference Data Service's saveSignoffFormField). Defaults live on the row itself
   (defaultShowIf, defaultFills, ...); Signoff Type Forms can still change them per form. */
import { FieldOption, isAddedSignoffFormField, SignoffFormField } from '../../../../data/signoff-form-fields';
import { FieldActivation } from '../../../../data/signoff-type-forms';
import { FieldCondition, hasClauses } from '../../../conditions-logic/form-conditions';
import type { FieldFill } from '../../../catalogs/field-catalog';
import { RequiredMode } from '../../../signoff-forms-logic/field-rules';
import { optionValue } from '../../../signoff-forms-logic/form-field-edits';
import { workToCondition } from '../../signoff-type-forms/rules/condition-work';
import { EWACC, OpenCondition, THIS_STEP, WTN } from '../../signoff-type-forms/rules/definition-edits';

/* the row's default rules as a form's explicit settings, so the shared rule texts (field-rules.ts)
   describe the working copy rather than the saved table */
export function asActivation(f: SignoffFormField): FieldActivation {
  return {
    key: f.key,
    showIf: f.defaultShowIf ?? { all: [] },
    disabledIf: f.defaultDisabledIf ?? { all: [] },
    required: !!f.defaultRequired,
    requiredIf: f.defaultRequiredIf ?? { all: [] },
    fills: f.defaultFills ?? [],
  };
}

const orNothing = (c: FieldCondition) => hasClauses(c) ? c : undefined;

function fillFrom(sourceId: string, fieldKey: string, when: FieldCondition): FieldFill {
  if (sourceId === WTN) return { from: 'wtn', fieldKey, when };
  if (sourceId === EWACC) return { from: 'ewacc', fieldKey, when };
  if (sourceId === THIS_STEP) return { from: 'thisStep', fieldKey, when };
  return { stepId: sourceId, fieldKey, when };
}

function withProp<K extends keyof SignoffFormField>(f: SignoffFormField, prop: K, value: SignoffFormField[K] | undefined): SignoffFormField {
  const next: SignoffFormField = { ...f };
  if (value === undefined) delete next[prop];
  else next[prop] = value;
  return next;
}

/* the row with the open editor's condition written to its default rule. A Prepopulated from rule with
   no source or field is removed (a new one isn't added). */
export function applyOpenRule(f: SignoffFormField, o: OpenCondition): SignoffFormField {
  if (o.condKey !== f.key) return f;
  const cond = workToCondition(o.condGroup);
  if (o.condKind === 'fill') {
    const fills = [...(f.defaultFills ?? [])];
    const at = Math.min(o.fillIndex, fills.length);
    if (o.fillStepId && o.fillFieldKey) fills[at] = fillFrom(o.fillStepId, o.fillFieldKey, cond);
    else fills.splice(at, 1);
    return withProp(f, 'defaultFills', fills.length ? fills : undefined);
  }
  const prop = o.condKind === 'show' ? 'defaultShowIf' : o.condKind === 'disabled' ? 'defaultDisabledIf' : 'defaultRequiredIf';
  return withProp(f, prop, orNothing(cond));
}

/* the default Prepopulated from rule at `index` swapped with the one before it */
export function moveDefaultFillUp(f: SignoffFormField, index: number): SignoffFormField {
  const fills = [...(f.defaultFills ?? [])];
  if (index < 1 || index >= fills.length) return f;
  [fills[index - 1], fills[index]] = [fills[index], fills[index - 1]];
  return { ...f, defaultFills: fills };
}

export function defaultRequiredMode(f: SignoffFormField): RequiredMode {
  if (!f.defaultRequired) return 'never';
  return hasClauses(f.defaultRequiredIf) ? 'when' : 'always';
}

/* Never and Always drop the When condition; When keeps it and the condition editor sets the rest */
export function withDefaultRequiredMode(f: SignoffFormField, mode: RequiredMode): SignoffFormField {
  const required = withProp(f, 'defaultRequired', mode === 'never' ? undefined : true);
  return mode === 'when' ? required : withProp(required, 'defaultRequiredIf', undefined);
}

/* ── Typed options ── */

export function withNewOption(options: FieldOption[], label: string): FieldOption[] {
  return [...options, { label: label.trim(), value: optionValue(label, options.map(o => o.value)) }];
}

/* ── Adding a field ── */

/* the Types a field added in admin can have (Number or NC and Special belong to fields code fills or draws) */
export const NEW_FIELD_TYPES = ['Text', 'Number', 'Droplist', 'Radio', 'Checkbox', 'Person'] as const;
export type NewFieldType = typeof NEW_FIELD_TYPES[number];

/* the key a new field's rules use while its dialog is open; the real key is made on Save */
export const NEW_FIELD_KEY = '__new';

/* a new field of that Type, keeping its label (a droplist or radio starts with no choices) */
export function newField(label: string, type: NewFieldType): SignoffFormField {
  const row = { key: NEW_FIELD_KEY, label };
  switch (type) {
    case 'Number': return { ...row, type: 'number' };
    case 'Droplist': return { ...row, type: 'select', options: [] };
    case 'Radio': return { ...row, type: 'radio', options: [] };
    case 'Checkbox': return { ...row, type: 'checkbox' };
    case 'Person': return { ...row, type: 'text', personSearch: true };
    default: return { ...row, type: 'text' };
  }
}

export function newFieldType(f: SignoffFormField): NewFieldType {
  if (f.personSearch) return 'Person';
  return ({ number: 'Number', select: 'Droplist', radio: 'Radio', checkbox: 'Checkbox', text: 'Text' } as const)[f.type];
}

/* only fields added in admin can be made Inactive: code reads the starting fields by key */
export const canSetActive = (f: SignoffFormField) => f.key !== NEW_FIELD_KEY && isAddedSignoffFormField(f.key);

/* ── Format ── */

/* a typed number box's value: blank = not set; decimals are whole numbers 0-4 */
export function formatNumber(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}
