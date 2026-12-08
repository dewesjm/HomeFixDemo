/* Admin > Attribute Code Exceptions rows in plain words, for the table, its export and the notes on
   Routing Settings and Signoff Type to Routing */
import { describeConditions } from '../conditions-logic/condition-text';
import { ConditionCatalogField, lookupCatalogField } from '../catalogs/field-catalog';
import {
  allStepAnswerFields, FABRICATION_DEPENDENT_FIELDS, formFieldValues, JOINT_DETAIL_FIELDS, stageConditionFields,
} from '../catalogs/field-choices';
import { getTemplates } from '../routing-logic/routing-settings-rules';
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

/* what a Type allowed when condition can read: the row's routing's own answers as they stand on the form
   (This routing, the asked field included), then everything Applies when reads */
export function typeAllowedConditionFields(row: Pick<AttributeCodeException, 'routing' | 'asks'>): ConditionCatalogField[] {
  const template = getTemplates('pipe').find(t => t.id === row.routing);
  const own = template ? stageConditionFields('pipe', { ...template, typeOptions: undefined }) : [];
  const asked = row.asks ? lookupCatalogField(row.asks) : undefined;
  if (asked && !own.some(f => f.key === `self.${asked.key}`)) {
    const opts = formFieldValues(asked);
    const labels = new Map(opts.map(o => [o.value, o.label]));
    own.unshift({ key: `self.${asked.key}`, label: `This routing: ${asked.label}`, source: 'This routing',
      values: opts.map(o => o.value), valueLabel: v => labels.get(v) ?? v, get: () => '' });
  }
  return [...own, ...exceptionConditionFields()];
}

export const appliesWhenText = (row: AttributeCodeException) =>
  hasClauses(row.when) ? describeConditions(row.when, 'pipe', exceptionConditionFields()) : 'Always';

export const routingChangeText = (row: AttributeCodeException) =>
  row.routingChange === 'add' ? 'Add' : row.routingChange === 'drop' ? 'Drop' : '-';

export function typesText(row: AttributeCodeException): string {
  if (!row.typesMode || !row.types?.length) return '-';
  return `${row.typesMode === 'only' ? 'Only' : 'Add'}: ${row.types.map(type => typeLabel('pipe', type)).join(', ')}`;
}

/* the field asked above the Type, by its Signoff Form Fields label */
export function asksText(row: AttributeCodeException): string {
  if (!row.asks) return '-';
  const name = lookupCatalogField(row.asks)?.label ?? row.asks;
  return row.keepAnswer ? `${name}; Kept when the Type changes` : name;
}

export function typeAllowedText(row: AttributeCodeException): string {
  const fields = typeAllowedConditionFields(row);
  return (row.typeAllowedWhen ?? []).filter(r => hasClauses(r.when))
    .map(r => `${typeLabel('pipe', r.type)}: ${describeConditions(r.when, 'pipe', fields)}`).join('; ') || '-';
}

export const minRtText = (row: AttributeCodeException) => row.minRt ? `${row.minRt}` : '-';
