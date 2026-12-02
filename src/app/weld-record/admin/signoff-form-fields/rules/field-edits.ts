/* Admin > Signoff Form Fields edits: typed options on a row, a new field's starting row, and Active
   for added fields. What each field lets admin change is signoff-forms-logic/form-field-edits.ts
   (shared with Reference Data Service's saveSignoffFormField). A field's rules are set per form on
   Signoff Type Forms. */
import { FieldOption, isAddedSignoffFormField, SignoffFormField } from '../../../../data/signoff-form-fields';
import { optionValue } from '../../../signoff-forms-logic/form-field-edits';

/* ── Typed options ── */

export function withNewOption(options: FieldOption[], label: string): FieldOption[] {
  return [...options, { label: label.trim(), value: optionValue(label, options.map(o => o.value)) }];
}

/* ── Adding a field ── */

/* the Types a field added in admin can have (Special belongs to fields code draws); a Text field can take Number or NC in its Format */
export const NEW_FIELD_TYPES = ['Text', 'Number', 'Droplist', 'Radio', 'Checkbox', 'Person'] as const;
export type NewFieldType = typeof NEW_FIELD_TYPES[number];

/* a new field's key while its dialog is open; the real key is made on Save */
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
