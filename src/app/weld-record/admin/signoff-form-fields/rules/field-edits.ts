/* Admin > Signoff Form Fields edits: what each field lets admin change, the condition editor's working
   copy written back to the row's default rules, and the Required droplist and typed options on a row.
   Defaults live on the row itself (defaultShowIf, defaultFills, ...); Signoff Type Forms can still
   change them per form. Also a new field's key and starting row, and Active for added fields. */
import { FieldOption, isAddedSignoffFormField, SignoffFormField, startingSignoffFormField } from '../../../../data/signoff-form-fields';
import { FieldActivation } from '../../../../data/signoff-type-forms';
import { FieldCondition, hasClauses } from '../../../conditions-logic/form-conditions';
import type { FieldFill } from '../../../catalogs/field-catalog';
import { hasBuiltInShowRule, hasFixedRules, RequiredMode } from '../../../signoff-forms-logic/field-rules';
import { workToCondition } from '../../signoff-type-forms/rules/condition-work';
import { EWACC, OpenCondition, THIS_STEP, WTN } from '../../signoff-type-forms/rules/definition-edits';

/* fields whose on-screen name comes from somewhere else, so the label here only names them in admin:
   Inspection Results (Routing Settings' decision label) and Affected Item's MIC rows (the joint member) */
const SCREEN_LABEL_ELSEWHERE = new Set(['decision', 'affectedMicVerified1', 'affectedMicVerified2']);

export const canEditLabel = (f: SignoffFormField) => !SCREEN_LABEL_ELSEWHERE.has(f.key);

/* Special fields (drawn by their own code) keep their label and rules only */
const isSpecial = (f: SignoffFormField) => !!f.ownComponent;

/* Format: Text (not a person search) has max length; Number has decimals, lowest/highest and unit */
export const hasTextFormat = (f: SignoffFormField) => !isSpecial(f) && f.type === 'text' && !f.personSearch;
export const hasNumberFormat = (f: SignoffFormField) => !isSpecial(f) && f.type === 'number';

/* a droplist or radio whose choices are typed into the table (no "Options from") */
export const hasTypedOptions = (f: SignoffFormField) => !isSpecial(f) && (f.type === 'select' || f.type === 'radio') && !f.optionsFrom;

export const canEditShowRule = (f: SignoffFormField) => !hasBuiltInShowRule(f.key);
export const canEditOtherRules = (f: SignoffFormField) => !hasFixedRules(f.key);
export const canEditDisabledRule = (f: SignoffFormField) => canEditOtherRules(f) && !f.disabled;
/* a Prepopulated from rule needs a field the person could otherwise type into, drawn as an ordinary field */
export const canEditFills = (f: SignoffFormField) => canEditDisabledRule(f) && !isSpecial(f) && !f.signoffValue;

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

/* a new choice's stored value, made from its label once: lower case, letters and digits joined by
   dashes, unique in the list (Heavy Duty -> heavy-duty, then heavy-duty-2) */
export function optionValue(label: string, taken: string[]): string {
  const base = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'option';
  let value = base;
  for (let n = 2; taken.includes(value); n++) value = `${base}-${n}`;
  return value;
}

export function withNewOption(options: FieldOption[], label: string): FieldOption[] {
  return [...options, { label: label.trim(), value: optionValue(label, options.map(o => o.value)) }];
}

/* a starting choice can be renamed but not removed: code, rules and saved answers read its value */
export function isStartingOption(key: string, value: string): boolean {
  return !!startingSignoffFormField(key)?.options?.some(o => o.value === value);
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

/* a new field's key, made from its label once and never changed or reused: "custom" and the label in
   camel case (Heat Number -> customHeatNumber), numbered when taken. The prefix keeps it clear of the
   keys code reads (verify rows, override fields, a step's own values). */
export function newFieldKey(label: string, taken: string[]): string {
  const words = label.trim().replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const base = 'custom' + (words.map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('') || 'Field');
  let key = base;
  for (let n = 2; taken.includes(key); n++) key = `${base}${n}`;
  return key;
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

/* what's wrong with the row before it can be saved ('' = nothing) */
export function fieldProblem(f: SignoffFormField): string {
  if (!f.label.trim()) return 'Label is required';
  if (f.min !== undefined && f.max !== undefined && f.min > f.max) return 'Lowest allowed is more than highest allowed';
  if (f.maxLength !== undefined && (f.maxLength < 1 || !Number.isInteger(f.maxLength))) return 'Max length must be a whole number above 0';
  if (f.options?.some(o => !o.label.trim())) return 'Every choice needs a label';
  if (hasTypedOptions(f) && !f.options?.length) return 'Add at least one choice';
  return '';
}
