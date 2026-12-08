/* Admin > Signoff Type Forms: which fields a field's rules can draw on (a condition's "This step
   field", Checks' Compared to, Prepopulated from's sources), whether a field can have Checks, and the
   warning when its Options from and Prepopulated from EWACC name different EWACC fields. */
import type { FieldActivation } from '../../../../data/signoff-type-forms';
import type { JointType } from '../../../../data/jobs';
import { jointFillFields, lookupCatalogField, type SignoffFormEntry } from '../../../catalogs/field-catalog';
import { ewaccSourceField } from '../../../catalogs/option-sources';
import { EWACC_FIELDS } from '../../../ewacc-service/ewacc-fields';
import { WTN_FILL_FIELDS } from '../../../../future/weld-engineering/procedure-service/procedure-usage';
import { definitionFields } from '../../../signoff-forms-logic/signoff-type-form-rules';
import { drawnByOwnForm } from '../../../signoff-forms-logic/signoff-parts';
import { signoffTypeOptions } from '../../../signoff-forms-logic/signoff-type-routing-rules';
import { isAlwaysReadOnly, effectiveFills } from '../../../signoff-forms-logic/field-rules';
import { EWACC, FABRICATION, JOINT_DETAILS, THIS_STEP, WTN } from './definition-edits';

const label = (key: string) => lookupCatalogField(key)?.label ?? key;

/* the definition's own typed-in fields other than `except`: fields drawn their own way aren't in the
   step's values, and keys no longer in the catalog are left out */
export function ownTypedFields(acts: FieldActivation[], jointType: JointType, typeId: string, except: string | null): SignoffFormEntry[] {
  return definitionFields(acts)
    .filter(a => a.key !== except && !drawnByOwnForm({ jointType, typeId }, a.key))
    .flatMap(a => { const cat = lookupCatalogField(a.key); return cat ? [cat] : []; });
}

/* a Prepopulated from source's fields: the WTN's values, what EWACC returns, the joint's Joint Details
   or Fabrication values, this step's other fields, or the fields of every Type the routing step offers
   (`typeFields` gives a Type's fields) */
export function fillSourceFields(sourceId: string, thisStep: { acts: FieldActivation[]; except: string | null },
  jointType: JointType, typeFields: (typeId: string) => FieldActivation[]): { key: string; label: string }[] {
  if (sourceId === WTN) return WTN_FILL_FIELDS.map(f => ({ key: f.key, label: f.label }));
  if (sourceId === EWACC) return EWACC_FIELDS.map(f => ({ key: f.key, label: f.label }));
  if (sourceId === JOINT_DETAILS) return jointFillFields().filter(f => f.source === 'Joint Details').map(f => ({ key: f.key, label: f.label }));
  /* Fabrication rows are labelled "Fabrication: ..." in conditions; here the source names them */
  if (sourceId === FABRICATION) return jointFillFields().filter(f => f.source === 'Fabrication').map(f => ({ key: f.key, label: f.label.replace(/^Fabrication: /, '') }));
  const acts = sourceId === THIS_STEP ? thisStep.acts.filter(a => a.key !== thisStep.except)
    : (signoffTypeOptions(jointType, sourceId) ?? []).flatMap(o => typeFields(o.value));
  const keys = [...new Set(definitionFields(acts).map(a => a.key))];
  return keys.map(key => ({ key, label: label(key) }));
}

/* Checks are for fields with a value: Text, Number and droplists (e.g. Degree of RT Performed) */
export function canCheck(key: string): boolean {
  const type = lookupCatalogField(key)?.type;
  return (type === 'text' || type === 'number' || type === 'select') && !isAlwaysReadOnly(key);
}

/* a field whose Options from is one EWACC field but whose Prepopulated from EWACC rule fills from
   another: the droplist would offer one field's values and fill in the other's ('' = they agree) */
export function ewaccMismatchWarning(act: FieldActivation): string {
  const listed = ewaccSourceField(lookupCatalogField(act.key)?.optionsFrom);
  if (!listed) return '';
  const filled = effectiveFills(act).find(f => f.from === 'ewacc' && f.fieldKey !== listed);
  if (!filled) return '';
  const ewaccLabel = (k: string) => EWACC_FIELDS.find(f => f.key === k)?.label ?? k;
  return `Options from is EWACC > ${ewaccLabel(listed)}, but Prepopulated from EWACC fills from ${ewaccLabel(filled.fieldKey)}.`;
}
