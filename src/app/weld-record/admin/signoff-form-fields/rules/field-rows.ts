/* Admin > Signoff Form Fields: one table row per catalog field, with its Type, Options from (and Filtered by) and
   Format as the page and its export show them. */
import { isNumberOrNc } from '../../../../data/signoff-form-fields';
import { deviationsOn } from '../../../deviation-logic/deviations-switch';
import { catalogFieldOptionsFrom, catalogFieldTypeLabel, lookupCatalogField, SignoffFormEntry } from '../../../catalogs/field-catalog';

export interface SignoffFormFieldRow {
  key: string;
  label: string;
  typeLabel: string;
  optionsFrom: string;
  /* the label of the field it's Filtered by ('' = not filtered) */
  filteredBy: string;
  format: string;
  /* Yes for a Read-only field, else No */
  readOnly: string;
  /* Yes for a Checkbox that Starts checked, else No ('' for other types) */
  startsChecked: string;
  /* Yes, or No for a field made Inactive */
  active: string;
}

const labelOf = (key: string) => lookupCatalogField(key)?.label ?? key;

/* a Text field's max length; a number's (or Number or NC's) decimals, lowest/highest allowed, the two
   fields it must fall between (Actual PH Min: between PH Min and PH Max), and its unit */
export function fieldFormat(f: Pick<SignoffFormEntry, 'type' | 'textFormat' | 'unit' | 'minField' | 'maxField' | 'maxLength' | 'decimals' | 'min' | 'max'>): string {
  const numberOrNc = isNumberOrNc(f);
  if (f.type === 'text' && !numberOrNc) return f.maxLength ? `Max length ${f.maxLength}` : '';
  if (f.type !== 'number' && !numberOrNc) return '';
  const parts: string[] = numberOrNc ? ['Number or NC'] : [];
  if (f.decimals !== undefined) parts.push(`${f.decimals} ${f.decimals === 1 ? 'decimal' : 'decimals'}`);
  if (f.min !== undefined) parts.push(`At least ${f.min}`);
  if (f.max !== undefined) parts.push(`At most ${f.max}`);
  /* the pair the deviation check reads; with deviations off the range is a Check on Signoff Type Forms */
  if (deviationsOn() && f.minField && f.maxField) parts.push(`Between ${labelOf(f.minField)} and ${labelOf(f.maxField)}`);
  if (f.unit) parts.push(f.unit);
  return parts.join(', ');
}

export function signoffFormFieldRow(f: SignoffFormEntry): SignoffFormFieldRow {
  return {
    key: f.key,
    label: f.label,
    typeLabel: catalogFieldTypeLabel(f),
    optionsFrom: catalogFieldOptionsFrom(f),
    filteredBy: f.filteredBy ? labelOf(f.filteredBy) : '',
    format: fieldFormat(f),
    readOnly: f.disabled ? 'Yes' : 'No',
    startsChecked: f.type !== 'checkbox' || f.ownComponent ? '' : f.startsChecked ? 'Yes' : 'No',
    active: f.inactive ? 'No' : 'Yes',
  };
}
