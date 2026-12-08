/* Whether a signoff is rejected: Admin > Routing Settings "Rejected when" on the signed routing's row (or
   on its inserted definition). The condition reads the routing's own answers ('self.<key>') and the joint
   like any routing rule (conditions-logic/joint-conditions.ts); no field is special here. No condition
   means the routing is never rejected. A rejected signoff goes where Reject routes to and its reject
   rules say (on-signoff/signoff-routing.ts); any other signoff is accepted. */
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { StageTemplate } from '../model/stage-template';
import { ConditionGroup, groupClauses, hasClauses } from '../conditions-logic/condition-group';
import { conditionsMatch } from '../conditions-logic/joint-conditions';
import { selfField } from '../conditions-logic/form-conditions';
import { getTemplates, routingTemplateId } from './routing-settings-rules';

type RoutingRef = Pick<WorkflowStage, 'id' | 'jointType' | 'insertion'>;

/* the settings a routing's rules are read from: its inserted definition, else its Routing Settings row */
export function routingDefinition(stage: RoutingRef): StageTemplate | undefined {
  return stage.insertion?.definition ?? getTemplates(stage.jointType).find(t => t.id === routingTemplateId(stage.id));
}

/* the routing's Rejected when, undefined when it has none (never rejected) */
export function rejectedWhen(stage: RoutingRef): ConditionGroup | undefined {
  const when = routingDefinition(stage)?.rejectedWhen;
  return hasClauses(when) ? when : undefined;
}

/* whether the routing can be rejected at all */
export const canReject = (stage: RoutingRef): boolean => !!rejectedWhen(stage);

/* whether signing `stage` with its answers as they are is a rejection */
export function isRejected(stage: WorkflowStage, job: Job, stages: WorkflowStage[], fab: Record<string, string>): boolean {
  const when = rejectedWhen(stage);
  return !!when && conditionsMatch(when, job, stages, stage, fab);
}

/* the routing's own fields its Rejected when reads (the keys after 'self.') */
export function rejectionFieldKeys(stage: RoutingRef): string[] {
  const when = rejectedWhen(stage);
  return when ? [...new Set(groupClauses(when).flatMap(c => { const k = selfField(c.field); return k === undefined ? [] : [k]; }))] : [];
}

/* whether a field fed the routing's accept/reject decision, so Correct can't change it afterwards */
export const readsRejection = (stage: RoutingRef, key: string): boolean => rejectionFieldKeys(stage).includes(key);

/* what History's To shows for a signoff: Accepted or Rejected on a routing that can be rejected, else blank */
export function outcomeText(stage: RoutingRef, rejected: boolean): string {
  if (!canReject(stage)) return '';
  return rejected ? 'Rejected' : 'Accepted';
}
