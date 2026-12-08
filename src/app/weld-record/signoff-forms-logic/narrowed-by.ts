/* "Narrowed by" (Admin > Signoff Form Fields): a droplist whose Options from is one half of a paired
   admin table (Penetrant Types: Type) offers only the values paired with what another field on the form
   holds (Penetrant Manufacturer), and every value while that field is blank. The pairing comes from the
   source (catalogs/option-sources.ts pairedWith); the admin picks the field. When the narrowing field
   changes, a value it no longer allows is cleared (SignoffFormEditsService). */
import { getSignoffFormFields, SignoffFormField } from '../../data/signoff-form-fields';
import { optionSource } from '../catalogs/option-sources';

/* the source a field with this Options from can be narrowed by (undefined = it can't be narrowed) */
export const narrowingSource = (optionsFrom: string | undefined) => optionSource(optionsFrom)?.pairedWith?.source;

/* the fields `f` may be narrowed by: active ones whose Options from is the paired source */
export function narrowingChoices(f: SignoffFormField, rows: SignoffFormField[]): SignoffFormField[] {
  const source = narrowingSource(f.optionsFrom);
  return source ? rows.filter(r => r.key !== f.key && r.optionsFrom === source && !r.inactive) : [];
}

/* what's wrong with the row's Narrowed by, or with a field narrowed by it, among the saved rows ('' = nothing) */
export function narrowedByProblem(f: SignoffFormField, rows: SignoffFormField[]): string {
  const others = rows.filter(r => r.key !== f.key);
  const leaning = others.find(r => r.narrowedBy === f.key);
  if (leaning && narrowingSource(leaning.optionsFrom) !== f.optionsFrom) {
    return `${leaning.label} is narrowed by this field: change its Narrowed by first`;
  }
  if (!f.narrowedBy) return '';
  const source = narrowingSource(f.optionsFrom);
  if (!source) return `Narrowed by needs an Options from that is half of a pair (${f.optionsFrom ?? 'Typed list'} isn't)`;
  const by = others.find(r => r.key === f.narrowedBy);
  if (!by) return `No field has the key ${f.narrowedBy}`;
  if (by.optionsFrom !== source) return `${by.label} doesn't take its options from ${source}`;
  if (by.inactive) return `${by.label} is Inactive`;
  if (by.narrowedBy === f.key) return `${by.label} is already narrowed by ${f.label}`;
  return '';
}

/* the values `f` offers given the form's values, or undefined when it isn't narrowed right now (no
   Narrowed by, the pairing no longer holds, or the narrowing field is blank) */
export function narrowedValues(f: SignoffFormField, inputs: Record<string, string>): Set<string> | undefined {
  const pair = f.narrowedBy ? optionSource(f.optionsFrom)?.pairedWith : undefined;
  if (!pair) return undefined;
  const by = getSignoffFormFields().find(r => r.key === f.narrowedBy);
  const value = inputs[f.narrowedBy!] ?? '';
  if (!by || by.inactive || by.optionsFrom !== pair.source || !value) return undefined;
  return new Set(pair.values(value));
}

/* the fields whose saved value the new values no longer allow, after `changedKey` changed */
export function narrowedFieldsToClear<F extends SignoffFormField>(fields: F[], inputs: Record<string, string>, changedKey: string): F[] {
  return fields.filter(f => {
    if (f.narrowedBy !== changedKey || !inputs[f.key]) return false;
    const allowed = narrowedValues(f, inputs);
    return !!allowed && !allowed.has(inputs[f.key]);
  });
}
