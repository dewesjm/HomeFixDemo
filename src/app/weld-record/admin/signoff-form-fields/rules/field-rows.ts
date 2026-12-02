/* Admin > Signoff Form Fields: one table row per catalog field, with its Type, Options from, Format
   and default rules as the page and its export show them. */
import { catalogFieldOptionsFrom, catalogFieldTypeLabel, lookupCatalogField, SignoffFormEntry } from '../../../catalogs/field-catalog';
import { fieldRuleLines } from '../../../signoff-forms-logic/field-rule-lines';

export interface SignoffFormFieldRow {
  key: string;
  label: string;
  typeLabel: string;
  optionsFrom: string;
  format: string;
  /* "Condition: Behaviors", e.g. "Always: Show, Required" */
  rules: string[];
  /* Yes, or No for an added field made Inactive */
  active: string;
}

const labelOf = (key: string) => lookupCatalogField(key)?.label ?? key;

/* a Text field's max length; a number's decimals, lowest/highest allowed, the two fields it must
   fall between (Actual PH Min: between PH Min and PH Max), and its unit */
export function fieldFormat(f: Pick<SignoffFormEntry, 'type' | 'unit' | 'minField' | 'maxField' | 'maxLength' | 'decimals' | 'min' | 'max'>): string {
  if (f.type === 'text') return f.maxLength ? `Max length ${f.maxLength}` : '';
  if (f.type !== 'number') return '';
  const parts: string[] = [];
  if (f.decimals !== undefined) parts.push(`${f.decimals} ${f.decimals === 1 ? 'decimal' : 'decimals'}`);
  if (f.min !== undefined) parts.push(`At least ${f.min}`);
  if (f.max !== undefined) parts.push(`At most ${f.max}`);
  if (f.minField && f.maxField) parts.push(`Between ${labelOf(f.minField)} and ${labelOf(f.maxField)}`);
  if (f.unit) parts.push(f.unit);
  return parts.join(', ');
}

/* the table's own defaults; a Type's form can still change them on Signoff Type Forms. Default
   rules never prepopulate from another step, so the step label is the step id. */
export function signoffFormFieldRow(f: SignoffFormEntry): SignoffFormFieldRow {
  return {
    key: f.key,
    label: f.label,
    typeLabel: catalogFieldTypeLabel(f),
    optionsFrom: catalogFieldOptionsFrom(f),
    format: fieldFormat(f),
    rules: fieldRuleLines({ key: f.key }, id => id).map(l => `${l.condition}: ${l.behaviors.join(', ')}`),
    active: f.inactive ? 'No' : 'Yes',
  };
}
