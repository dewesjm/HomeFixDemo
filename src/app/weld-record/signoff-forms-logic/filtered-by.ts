/* "Filtered by" (Admin > Signoff Form Fields): a droplist whose Options from is paired with another
   source offers only the options paired with what another field on the form holds: Penetrant Type
   with Penetrant Manufacturer, WTN with the GWP, Filler Metal Type/Size with the WTN. The pairing comes
   from the source (catalogs/option-sources.ts pairedWith), which also says whether a blank filtering
   field offers every value or nothing; the admin picks the field. Filtering can chain (a filler's
   options need the GWP its WTN field is Filtered by). When a filtering field changes, a value it no
   longer allows is cleared, down the chain (SignoffFormEditsService). */
import { getSignoffFormFields, FieldOption, SignoffFormField } from '../../data/signoff-form-fields';
import { optionSource, PairContext } from '../catalogs/option-sources';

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

/* the options `f` offers given the form's values, or undefined when it isn't filtered right now (no
   Filtered by, the pairing no longer holds, or the filtering field is blank and the pairing then
   offers every value) */
export function filteredOptions(f: SignoffFormField, inputs: Record<string, string>, job?: PairContext['job']): FieldOption[] | undefined {
  const pair = f.filteredBy ? optionSource(f.optionsFrom)?.pairedWith : undefined;
  if (!pair) return undefined;
  const by = getSignoffFormFields().find(r => r.key === f.filteredBy);
  if (!by || by.inactive || by.optionsFrom !== pair.source) return undefined;
  const value = inputs[by.key] ?? '';
  if (!value) return pair.noneWhileBlank ? [] : undefined;
  return pair.options(value, { chained: by.filteredBy ? inputs[by.filteredBy] ?? '' : '', job });
}

/* the values `f` offers given the form's values (see filteredOptions) */
export function filteredValues(f: SignoffFormField, inputs: Record<string, string>, job?: PairContext['job']): Set<string> | undefined {
  const options = filteredOptions(f, inputs, job);
  return options && new Set(options.map(o => o.value));
}

/* the fields whose saved value the new values no longer allow, after `changedKey` changed: a field
   filtered by a changed field, or by a field that is filtered by one (the chain), each cleared value
   counting as a change in turn. `skip` leaves a field alone. */
export function filteredFieldsToClear<F extends SignoffFormField>(fields: F[], inputs: Record<string, string>, changedKey: string,
    job?: PairContext['job'], skip: (f: F) => boolean = () => false): F[] {
  const values = { ...inputs };
  const changed = new Set([changedKey]);
  const cleared: F[] = [];
  const dependsOnChange = (f: F) => {
    if (!f.filteredBy) return false;
    if (changed.has(f.filteredBy)) return true;
    const by = fields.find(b => b.key === f.filteredBy);
    return !!by?.filteredBy && changed.has(by.filteredBy);
  };
  for (let more = true; more;) {
    more = false;
    for (const f of fields) {
      if (cleared.includes(f) || !values[f.key] || !dependsOnChange(f) || skip(f)) continue;
      const allowed = filteredValues(f, values, job);
      if (allowed && !allowed.has(values[f.key])) {
        cleared.push(f);
        values[f.key] = '';
        changed.add(f.key);
        more = true;
      }
    }
  }
  return cleared;
}
