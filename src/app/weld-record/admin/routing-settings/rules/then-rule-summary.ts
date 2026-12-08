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

/* The fall-through line under the rules: plain "Continue ..." with no rules, "Otherwise: ..." after rules,
   nothing when the last rule always matches. */
export function thenOtherwiseLine(rules: RouteToRule[], afterInsertedWork: boolean): string | null {
  const next = afterInsertedWork ? 'continue after inserted work' : 'continue in order';
  if (!rules.length) return next.charAt(0).toUpperCase() + next.slice(1);
  return hasClauses(rules[rules.length - 1].when) ? `Otherwise: ${next}` : null;
}
