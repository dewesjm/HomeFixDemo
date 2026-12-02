/* What admin may change on a Signoff Form Fields row, used by Admin > Signoff Form Fields and by
   Reference Data Service's saveSignoffFormField. Key and Type are fixed once a field exists; the label,
   format, typed choices and default rules can change where the field allows it; only added fields can
   be made Inactive. Also a new field's key, a new choice's stored value and the checks before a save. */
import { FieldOption, isAddedSignoffFormField, SignoffFormField, SignoffFormFieldType, startingSignoffFormField } from '../../data/signoff-form-fields';
import { hasBuiltInShowRule, hasFixedRules } from './field-rules';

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

/* ── Typed options ── */

/* a new choice's stored value, made from its label once: lower case, letters and digits joined by
   dashes, unique in the list (Heavy Duty -> heavy-duty, then heavy-duty-2) */
export function optionValue(label: string, taken: string[]): string {
  const base = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'option';
  let value = base;
  for (let n = 2; taken.includes(value); n++) value = `${base}-${n}`;
  return value;
}

/* a starting choice can be renamed but not removed: code, rules and saved answers read its value */
export function isStartingOption(key: string, value: string): boolean {
  return !!startingSignoffFormField(key)?.options?.some(o => o.value === value);
}

/* ── Adding a field ── */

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

/* ── Checks ── */

/* what's wrong with the row before it can be saved ('' = nothing) */
export function fieldProblem(f: SignoffFormField): string {
  if (!f.label.trim()) return 'Label is required';
  if (f.min !== undefined && f.max !== undefined && f.min > f.max) return 'Lowest allowed is more than highest allowed';
  if (f.maxLength !== undefined && (f.maxLength < 1 || !Number.isInteger(f.maxLength))) return 'Max length must be a whole number above 0';
  if (f.options?.some(o => !o.label.trim())) return 'Every choice needs a label';
  if (hasTypedOptions(f) && !f.options?.length) return 'Add at least one choice';
  return '';
}

/* ── Saving one field (Reference Data Service) ── */

type Prop = keyof SignoffFormField;

/* each property a caller may send, and whether this field lets it change */
const CHANGEABLE: Partial<Record<Prop, (f: SignoffFormField) => boolean>> = {
  label: canEditLabel,
  maxLength: hasTextFormat,
  decimals: hasNumberFormat,
  min: hasNumberFormat,
  max: hasNumberFormat,
  unit: hasNumberFormat,
  options: hasTypedOptions,
  defaultShowIf: canEditShowRule,
  defaultDisabledIf: canEditDisabledRule,
  defaultRequired: canEditOtherRules,
  defaultRequiredIf: canEditOtherRules,
  defaultFills: canEditFills,
  inactive: f => isAddedSignoffFormField(f.key),
};

/* the Types a field added through the service can have, as stored (a Person is text + personSearch) */
const NEW_TYPES: SignoffFormFieldType[] = ['text', 'number', 'select', 'radio', 'checkbox'];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isCondition = (v: unknown) => isObject(v) && (Array.isArray(v['all']) || Array.isArray(v['any']));

/* the sent row with values that mean "not set" left out (false, null, an empty rule) */
function tidy(sent: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [prop, value] of Object.entries(sent)) {
    if (value === null || value === undefined || value === false) continue;
    if (Array.isArray(value) && !value.length && prop === 'defaultFills') continue;
    out[prop] = value;
  }
  return out;
}

/* what's wrong with the sent values' shapes ('' = nothing) */
function shapeProblem(f: Record<string, unknown>): string {
  if (typeof f['label'] !== 'string') return 'label must be text';
  for (const prop of ['maxLength', 'decimals', 'min', 'max'] as const) {
    if (f[prop] !== undefined && typeof f[prop] !== 'number') return `${prop} must be a number`;
  }
  const decimals = f['decimals'];
  if (typeof decimals === 'number' && (!Number.isInteger(decimals) || decimals < 0 || decimals > 4)) return 'decimals must be a whole number from 0 to 4';
  if (f['unit'] !== undefined && typeof f['unit'] !== 'string') return 'unit must be text';
  if (f['defaultRequired'] !== undefined && f['defaultRequired'] !== true) return 'defaultRequired must be true or false';
  if (f['inactive'] !== undefined && f['inactive'] !== true) return 'inactive must be true or false';
  for (const prop of ['defaultShowIf', 'defaultDisabledIf', 'defaultRequiredIf'] as const) {
    if (f[prop] !== undefined && !isCondition(f[prop])) return `${prop} must be { all: [...] } or { any: [...] }`;
  }
  const fills = f['defaultFills'];
  if (fills !== undefined && !(Array.isArray(fills) && fills.every(r => isObject(r) && typeof r['fieldKey'] === 'string'
    && (typeof r['stepId'] === 'string' || ['thisStep', 'wtn', 'ewacc'].includes(r['from'] as string)) && isCondition(r['when'])))) {
    return 'each defaultFills rule needs fieldKey, a source (stepId, or from: thisStep, wtn or ewacc) and when';
  }
  const options = f['options'];
  if (options !== undefined && !(Array.isArray(options) && options.every(o => isObject(o) && typeof o['label'] === 'string'
    && (o['value'] === undefined || typeof o['value'] === 'string')))) {
    return 'options must be a list of { label, value? }';
  }
  return '';
}

/* the choices with a stored value made for each new one; a starting choice must still be there */
function withOptionValues(key: string, options: FieldOption[] | undefined): FieldOption[] | string | undefined {
  if (!options) return undefined;
  const taken: string[] = [];
  const out: FieldOption[] = [];
  for (const o of options) {
    const value = o.value || optionValue(o.label, [...taken, ...options.map(x => x.value).filter(Boolean)]);
    if (taken.includes(value)) return `More than one choice is stored as ${value}`;
    taken.push(value);
    out.push({ ...o, label: o.label.trim(), value });
  }
  const removed = startingSignoffFormField(key)?.options?.find(o => !taken.includes(o.value));
  return removed ? `${removed.label} is a starting choice and can't be removed` : out;
}

/* the table with one field saved: a sent key changes that field, no key adds a field (its key made
   from the label). Answers the saved row and the new table, or what's wrong. */
export function savedFormFields(rows: SignoffFormField[], sent: unknown):
  { field: SignoffFormField; rows: SignoffFormField[]; added: boolean } | { problem: string } {
  if (!isObject(sent)) return { problem: 'Send the field as an object' };
  const f = tidy(sent);
  const shape = shapeProblem(f);
  if (shape) return { problem: shape };

  const key = f['key'];
  const existing = typeof key === 'string' ? rows.find(r => r.key === key) : undefined;
  if (key !== undefined && !existing) return { problem: `No field has the key ${String(key)}. Leave key out to add a field.` };

  let row: SignoffFormField;
  if (existing) {
    for (const prop of new Set([...Object.keys(existing), ...Object.keys(f)]) as Set<Prop>) {
      if (same(existing[prop], f[prop])) continue;
      if (!CHANGEABLE[prop]?.(existing)) return { problem: `${prop} can't be changed on ${existing.label}` };
    }
    row = f as unknown as SignoffFormField;
  } else {
    const type = f['type'] as SignoffFormFieldType;
    if (!NEW_TYPES.includes(type)) return { problem: `type must be one of ${NEW_TYPES.join(', ')}` };
    if (f['personSearch'] !== undefined && (f['personSearch'] !== true || type !== 'text')) return { problem: 'personSearch can only be true, on a text field' };
    const start: SignoffFormField = { key: '', label: f['label'] as string, type, ...(f['personSearch'] ? { personSearch: true } : {}) };
    for (const prop of Object.keys(f) as Prop[]) {
      if (prop === 'label' || prop === 'type' || prop === 'personSearch') continue;
      if (!CHANGEABLE[prop] || (prop !== 'inactive' && !CHANGEABLE[prop]!(start))) return { problem: `${prop} can't be set on a new ${type} field` };
    }
    row = { ...f, key: newFieldKey(start.label, rows.map(r => r.key)) } as unknown as SignoffFormField;
  }

  const options = withOptionValues(row.key, row.options);
  if (typeof options === 'string') return { problem: options };
  row = { ...row, label: row.label.trim(), ...(options ? { options } : {}) };
  const problem = fieldProblem(row);
  if (problem) return { problem };
  return existing
    ? { field: row, rows: rows.map(r => r.key === row.key ? row : r), added: false }
    : { field: row, rows: [...rows, row], added: true };
}
