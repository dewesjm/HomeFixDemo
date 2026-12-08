/* The routing answers Admin > Routing Settings' Included when rules read ('step.<routing id>.<key>', e.g.
   Tack and Deferred Tack read Fit's Defer Tack). No field is special here: whatever a rule reads counts.
   Correct can't change such a field once its routing is signed (the routings it decided are already on
   the joint), a hidden one counts as never answered when signing, and Signoff Type Forms notes it. */
import type { JointType } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { StageTemplate } from '../model/stage-template';
import { groupClauses } from '../conditions-logic/condition-group';
import { getTemplates } from './routing-settings-rules';

type RoutingRef = Pick<WorkflowStage, 'id' | 'jointType'>;

const answerKey = (routingId: string, key: string) => `step.${routingId}.${key}`;

/* the Routing Settings rows whose Included when reads `routingId`'s answer to `key` */
export function includedWhenReaders(jointType: JointType, routingId: string, key: string): StageTemplate[] {
  const wanted = answerKey(routingId, key);
  return getTemplates(jointType).filter(t => t.includeWhen && groupClauses(t.includeWhen).some(c => c.field === wanted));
}

/* the routing's own fields some Included when reads */
export function includedWhenFieldKeys(stage: RoutingRef): string[] {
  const prefix = answerKey(stage.id, '');
  return [...new Set(getTemplates(stage.jointType).flatMap(t => t.includeWhen
    ? groupClauses(t.includeWhen).flatMap(c => c.field.startsWith(prefix) ? [c.field.slice(prefix.length)] : [])
    : []))];
}

/* whether some Included when reads the routing's answer to `key` */
export const readsIncludedWhen = (stage: RoutingRef, key: string): boolean =>
  includedWhenReaders(stage.jointType, stage.id, key).length > 0;
