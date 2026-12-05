/* Admin > Attribute Code Exceptions rows in plain words, for the table, its export and the notes on
   Routing Settings and Signoff Type to Routing */
import { describeConditions } from '../conditions-logic/condition-text';
import { ConditionCatalogField } from '../catalogs/field-catalog';
import { allStepAnswerFields, FABRICATION_DEPENDENT_FIELDS, JOINT_DETAIL_FIELDS } from '../catalogs/field-choices';
import { typeLabel } from '../../data/signoff-types';
import { AttributeCodeException } from '../../data/attribute-code-exceptions';
import { hasClauses } from '../conditions-logic/condition-group';

/* what an Applies when condition can read: Joint Details, Calculated, Fabrication and every routing's
   answers (blank until that routing is signed). Attribute Code Exceptions is shared by every joint type;
   its routings and Types are Pipe's for now. */
export function exceptionConditionFields(): ConditionCatalogField[] {
  return [
    ...JOINT_DETAIL_FIELDS.map(f => ({ ...f, valueLabel: (v: string) => f.valueLabel?.(v) ?? (v || 'Blank') })),
    ...FABRICATION_DEPENDENT_FIELDS,
    ...allStepAnswerFields('pipe'),
  ];
}

export const appliesWhenText = (row: AttributeCodeException) =>
  hasClauses(row.when) ? describeConditions(row.when, 'pipe', exceptionConditionFields()) : 'Always';

export const routingChangeText = (row: AttributeCodeException) =>
  row.routingChange === 'add' ? 'Add' : row.routingChange === 'drop' ? 'Drop' : '-';

export function typesText(row: AttributeCodeException): string {
  if (!row.typesMode || !row.types?.length) return '-';
  return `${row.typesMode === 'only' ? 'Only' : 'Add'}: ${row.types.map(type => typeLabel('pipe', type)).join(', ')}`;
}

export function accessibleText(row: AttributeCodeException): string {
  const rules = (row.accessible ?? []).map(a => `${typeLabel('pipe', a.type)}: ${a.answer === 'yes' ? 'Yes' : 'No'}`);
  return [...(row.askAccessible ? ['Always asked'] : []), ...rules, ...(row.keepAccessible ? ['Kept when the Type changes'] : [])].join('; ') || '-';
}

export const minRtText = (row: AttributeCodeException) => row.minRt ? `${row.minRt}` : '-';
