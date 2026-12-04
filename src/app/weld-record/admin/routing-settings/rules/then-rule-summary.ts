/** Describe the condition separately from the destination in Routing Settings. */
import { describeConditions } from '../../../conditions-logic/condition-text';
import { hasClauses } from '../../../conditions-logic/condition-group';
import { RouteToRule } from '../../../routing-logic/route-to-rules';
import { ConditionCatalogField } from '../../../catalogs/field-catalog';
import type { JointType } from '../../../../data/jobs';

export function thenRuleSummary(rule: RouteToRule, jointType: JointType, fields: ConditionCatalogField[], destination: string): string {
  const summaryFields = fields.map(field => ({
    ...field,
    label: field.label.replace(/ - Volumetric inspection \(UT\/RT\) is required$/, ''),
  }));
  if (!hasClauses(rule.when)) return `Always → Then go to ${destination}`;
  return `If ${describeConditions(rule.when, jointType, summaryFields, true)} → Then go to ${destination}`;
}
