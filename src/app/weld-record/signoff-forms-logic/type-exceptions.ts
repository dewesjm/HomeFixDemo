/* Ordered replacements apply once to the original Type; replacements never chain. */
import { Job } from '../../data/jobs';
import { conditionsMatch } from '../conditions-logic/joint-conditions';
import { ConditionGroup, hasClauses } from '../conditions-logic/condition-group';
import { describeConditions } from '../conditions-logic/condition-text';
import { ENABLE_WHEN_FIELDS } from '../catalogs/field-choices';

export interface TypeException {
  from: string;
  to: string;
  when?: ConditionGroup;   /* none = always */
}

export function replacedType(rules: TypeException[] | undefined, original: string, job?: Job,
  inputs: Record<string, string> = {}): string {
  if (!job) return original;
  return rules?.find(rule => rule.from === original &&
    conditionsMatch(rule.when, job, [], { id: '', signed: false, inputs, signoffInputs: {} }))?.to ?? original;
}

export function typeExceptionCondition(rule: TypeException): string {
  return hasClauses(rule.when) ? `(${describeConditions(rule.when, 'pipe', ENABLE_WHEN_FIELDS)})` : 'Always';
}
