/* "Filtered by" (Admin > Signoff Form Fields): a droplist whose Options from is one half of a paired
   admin table (Penetrant Types: Type) offers only the values paired with what another field on the form
   holds (Penetrant Manufacturer), and every value while that field is blank. The pairing comes from the
   source (catalogs/option-sources.ts pairedWith); the admin picks the field. When the filtering field
   changes, a value it no longer allows is cleared (SignoffFormEditsService). */
import { getSignoffFormFields, SignoffFormField } from '../../data/signoff-form-fields';
import { optionSource } from '../catalogs/option-sources';

/* the source a field with this Options from can be filtered by (undefined = it can't be filtered) */
export const filteringSource = (optionsFrom: string | undefined) => optionSource(optionsFrom)?.pairedWith?.source;

/* the fields `f` may be filtered by: active ones whose Options from is the paired source */
export function filteringChoices(f: SignoffFormField, rows: SignoffFormField[]): SignoffFormField[] {
  const source = filteringSource(f.optionsFrom);
  return source ? rows.filter(r => r.key !== f.key && r.optionsFrom === source && !r.inactive) : [];
}

/* what's wrong with the row's Filtered by, or with a field filtered by it, among the saved rows ('' = nothing) */
export function filteredByProblem(f: SignoffFormField, rows: SignoffFormField[]): string {
  const others = rows.filter(r => r.key !== f.key);
  const leaning = others.find(r => r.filteredBy === f.key);
  if (leaning && filteringSource(leaning.optionsFrom) !== f.optionsFrom) {
    return `${leaning.label} is filtered by this field: change its Filtered by first`;
  }
  if (!f.filteredBy) return '';
  const source = filteringSource(f.optionsFrom);
  if (!source) return `Filtered by needs an Options from that is half of a pair (${f.optionsFrom ?? 'Typed list'} isn't)`;
  const by = others.find(r => r.key === f.filteredBy);
  if (!by) return `No field has the key ${f.filteredBy}`;
  if (by.optionsFrom !== source) return `${by.label} doesn't take its options from ${source}`;
  if (by.inactive) return `${by.label} is Inactive`;
  if (by.filteredBy === f.key) return `${by.label} is already filtered by ${f.label}`;
  return '';
}

/* the values `f` offers given the form's values, or undefined when it isn't filtered right now (no
   Filtered by, the pairing no longer holds, or the filtering field is blank) */
export function filteredValues(f: SignoffFormField, inputs: Record<string, string>): Set<string> | undefined {
  const pair = f.filteredBy ? optionSource(f.optionsFrom)?.pairedWith : undefined;
  if (!pair) return undefined;
  const by = getSignoffFormFields().find(r => r.key === f.filteredBy);
  const value = inputs[f.filteredBy!] ?? '';
  if (!by || by.inactive || by.optionsFrom !== pair.source || !value) return undefined;
  return new Set(pair.values(value));
}

/* the fields whose saved value the new values no longer allow, after `changedKey` changed */
export function filteredFieldsToClear<F extends SignoffFormField>(fields: F[], inputs: Record<string, string>, changedKey: string): F[] {
  return fields.filter(f => {
    if (f.filteredBy !== changedKey || !inputs[f.key]) return false;
    const allowed = filteredValues(f, inputs);
    return !!allowed && !allowed.has(inputs[f.key]);
  });
}
