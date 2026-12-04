/* Condition catalog fields (field-catalog.ts, field-choices.ts) as the condition editor's field list
   (condition-editor/, conditions-logic/condition-fields.ts): one section per Source. A field's set
   values become its droplist; blank isn't one of them, since "is blank" covers it. */
import { ConditionCatalogField } from './field-catalog';
import { fieldChoiceLabel } from './field-choices';
import { EditorField, EditorSection } from '../conditions-logic/condition-fields';

const SECTIONS: { name: string; source: ConditionCatalogField['source'] }[] = [
  { name: 'This routing', source: 'This routing' },
  { name: 'Joint Details', source: 'Joint Details' },
  { name: 'Calculated', source: 'Calculated' },
  { name: 'Fabrication', source: 'Fabrication' },
  { name: 'Routing answers (once signed)', source: 'Routing answers' },
];

function editorField(f: ConditionCatalogField): EditorField {
  const options = f.values.filter(v => v !== '').map(value => ({ value, label: f.valueLabel?.(value) ?? value }));
  return { key: f.key, label: fieldChoiceLabel(f), ...(options.length ? { options } : {}) };
}

/* the fields in their sections, each field once (the first with its key) and in the order given */
export function catalogSections(fields: ConditionCatalogField[]): EditorSection[] {
  const first = new Map<string, ConditionCatalogField>();
  for (const f of fields) if (!first.has(f.key)) first.set(f.key, f);
  return SECTIONS
    .map(s => ({ name: s.name, fields: [...first.values()].filter(f => f.source === s.source).map(editorField) }))
    .filter(s => s.fields.length);
}
