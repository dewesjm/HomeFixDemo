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
}

const labelOf = (key: string) => lookupCatalogField(key)?.label ?? key;

/* a number checked against two other fields (Actual PH Min: between PH Min and PH Max), and its unit */
export function fieldFormat(f: Pick<SignoffFormEntry, 'type' | 'unit' | 'minField' | 'maxField'>): string {
  if (f.type !== 'number') return '';
  const parts: string[] = [];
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
  };
}
