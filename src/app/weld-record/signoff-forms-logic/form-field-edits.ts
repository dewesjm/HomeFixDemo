/* What admin may change on a Signoff Form Fields row, used by Admin > Signoff Form Fields and by
   Reference Data Service's saveSignoffFormField. Key and Type are fixed once a field exists; the label,
   format, Options from (and its Filtered by) and typed choices can change where the field's type allows it, any field but a
   Special one can be made Read-only, a Checkbox can Start checked, and any field can be made Inactive. The seeded fields are treated like any admin's fields (AGENTS.md: seeded data
   is configuration): where a built-in rule reads one, the page says so (field-code-uses.ts) instead of
   locking it. A field's rules are set per form on Signoff Type Forms. Also a new field's key, a new
   choice's stored value and the checks before a save. */
import { FieldOption, isNumberOrNc, SignoffFormField, SignoffFormFieldType } from '../../data/signoff-form-fields';
import { optionSource } from '../catalogs/option-sources';
import { filteredByProblem } from './filtered-by';

/* Special fields (drawn by their own code) keep their label only */
const isSpecial = (f: SignoffFormField) => !!f.ownComponent;

/* Format: Text (not a person search) is any text with a max length, or Number or NC; Number and
   Number or NC have decimals, lowest/highest and unit */
const isPlainText = (f: SignoffFormField) => !isSpecial(f) && f.type === 'text' && !f.personSearch;
export const hasTextFormat = (f: SignoffFormField) => isPlainText(f) && !isNumberOrNc(f);
export const hasNumberFormat = (f: SignoffFormField) => !isSpecial(f) && (f.type === 'number' || isNumberOrNc(f));
/* Any text or Number or NC, on any Text field that isn't a person search */
export const canSetTextFormat = isPlainText;

/* Read-only: shown on the form but never typed into (a value Prepopulated from somewhere); Special
   fields draw themselves */
export const canSetReadOnly = (f: SignoffFormField) => !isSpecial(f);

/* Starts checked: a Checkbox field that starts ticked on a new routing */
export const canSetStartsChecked = (f: SignoffFormField) => !isSpecial(f) && f.type === 'checkbox';

/* a droplist or radio: its choices are typed in (Typed list) or come from a source (Options from) */
export const hasOptionsFrom = (f: SignoffFormField) => !isSpecial(f) && (f.type === 'select' || f.type === 'radio');

/* a droplist or radio whose choices are typed into the table (no "Options from") */
export const hasTypedOptions = (f: SignoffFormField) => hasOptionsFrom(f) && !f.optionsFrom;

/* ── Typed options ── */

/* a new choice's stored value, made from its label once: lower case, letters and digits joined by
   dashes, unique in the list (Heavy Duty -> heavy-duty, then heavy-duty-2) */
export function optionValue(label: string, taken: string[]): string {
  const base = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'option';
  let value = base;
  for (let n = 2; taken.includes(value); n++) value = `${base}-${n}`;
  return value;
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
  label: () => true,
  textFormat: canSetTextFormat,
  optionsFrom: hasOptionsFrom,
  filteredBy: hasOptionsFrom,
  maxLength: hasTextFormat,
  decimals: hasNumberFormat,
  min: hasNumberFormat,
  max: hasNumberFormat,
  unit: hasNumberFormat,
  options: hasTypedOptions,
  disabled: canSetReadOnly,
  startsChecked: canSetStartsChecked,
  inactive: () => true,
};

/* the Types a field added through the service can have, as stored (a Person is text + personSearch) */
const NEW_TYPES: SignoffFormFieldType[] = ['text', 'number', 'select', 'radio', 'checkbox'];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/* the sent row with values that mean "not set" left out (false, null) */
function tidy(sent: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [prop, value] of Object.entries(sent)) {
    if (value === null || value === undefined || value === false) continue;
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
  if (f['textFormat'] !== undefined && f['textFormat'] !== 'numberOrNc') return 'textFormat must be numberOrNc or left out';
  if (f['optionsFrom'] !== undefined && !optionSource(f['optionsFrom'] as string)) return `optionsFrom must be a source on Admin > Signoff Form Fields, or left out for a typed list`;
  if (f['filteredBy'] !== undefined && typeof f['filteredBy'] !== 'string') return 'filteredBy must be a field key, or left out';
  if (f['inactive'] !== undefined && f['inactive'] !== true) return 'inactive must be true or false';
  if (f['disabled'] !== undefined && f['disabled'] !== true) return 'disabled (Read-only) must be true or false';
  const options = f['options'];
  if (options !== undefined && !(Array.isArray(options) && options.every(o => isObject(o) && typeof o['label'] === 'string'
    && (o['value'] === undefined || typeof o['value'] === 'string')))) {
    return 'options must be a list of { label, value? }';
  }
  return '';
}

/* the choices with a stored value made for each new one */
function withOptionValues(options: FieldOption[] | undefined): FieldOption[] | string | undefined {
  if (!options) return undefined;
  const taken: string[] = [];
  const out: FieldOption[] = [];
  for (const o of options) {
    const value = o.value || optionValue(o.label, [...taken, ...options.map(x => x.value).filter(Boolean)]);
    if (taken.includes(value)) return `More than one choice is stored as ${value}`;
    taken.push(value);
    out.push({ ...o, label: o.label.trim(), value });
  }
  return out;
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
    /* the Format values and typed choices are judged against the text format and Options from being saved */
    const judged: SignoffFormField = {
      ...existing,
      ...(canSetTextFormat(existing) ? { textFormat: f['textFormat'] as SignoffFormField['textFormat'] } : {}),
      ...(hasOptionsFrom(existing) ? { optionsFrom: f['optionsFrom'] as string | undefined } : {}),
    };
    for (const prop of new Set([...Object.keys(existing), ...Object.keys(f)]) as Set<Prop>) {
      if (same(existing[prop], f[prop])) continue;
      /* a Format value the old text format had and the new one doesn't is dropped */
      if (f[prop] === undefined && CHANGEABLE[prop]?.(existing)) continue;
      if (!CHANGEABLE[prop]?.(prop === 'textFormat' || prop === 'optionsFrom' ? existing : judged)) return { problem: `${prop} can't be changed on ${existing.label}` };
    }
    row = f as unknown as SignoffFormField;
  } else {
    const type = f['type'] as SignoffFormFieldType;
    if (!NEW_TYPES.includes(type)) return { problem: `type must be one of ${NEW_TYPES.join(', ')}` };
    if (f['personSearch'] !== undefined && (f['personSearch'] !== true || type !== 'text')) return { problem: 'personSearch can only be true, on a text field' };
    const start: SignoffFormField = { key: '', label: f['label'] as string, type, ...(f['personSearch'] ? { personSearch: true } : {}) };
    if (f['textFormat'] !== undefined) {
      if (!canSetTextFormat(start)) return { problem: 'textFormat can only be set on a text field' };
      start.textFormat = 'numberOrNc';
    }
    if (f['optionsFrom'] !== undefined) {
      if (!hasOptionsFrom(start)) return { problem: 'optionsFrom can only be set on a select or radio field' };
      start.optionsFrom = f['optionsFrom'] as string;
    }
    for (const prop of Object.keys(f) as Prop[]) {
      if (prop === 'label' || prop === 'type' || prop === 'personSearch' || prop === 'textFormat' || prop === 'optionsFrom') continue;
      if (!CHANGEABLE[prop] || (prop !== 'inactive' && !CHANGEABLE[prop]!(start))) return { problem: `${prop} can't be set on a new ${type} field` };
    }
    row = { ...f, key: newFieldKey(start.label, rows.map(r => r.key)) } as unknown as SignoffFormField;
  }

  /* a list from a source keeps no typed choices */
  if (row.optionsFrom) {
    const { options: _typed, ...rest } = row;
    row = rest;
  }
  const options = withOptionValues(row.options);
  if (typeof options === 'string') return { problem: options };
  row = { ...row, label: row.label.trim(), ...(options ? { options } : {}) };
  const problem = fieldProblem(row) || filteredByProblem(row, rows);
  if (problem) return { problem };
  return existing
    ? { field: row, rows: rows.map(r => r.key === row.key ? row : r), added: false }
    : { field: row, rows: [...rows, row], added: true };
}
