/* Admin > Attribute Code Exceptions' Type allowed when: a Type the signer may pick on a routing only while
   its conditions match. They read the joint like any routing rule, and this routing's own answers as they
   stand on the form ('self.<key>'), such as a field the row asks above the Type. */
import { Job } from '../../data/jobs';
import { StageOption } from '../model/stage-template';
import { WorkflowStage } from '../model/workflow-types';
import { conditionsMatch } from '../conditions-logic/joint-conditions';

/* the joint around the routing being signed */
export interface TypeAllowedContext {
  job: Job | undefined;
  stages: WorkflowStage[];
  fab?: Record<string, string>;
}

export const TYPE_NOT_ALLOWED = "This Type can't be picked with these answers";

/* whether the routing's answers allow this Type (no rule for it = allowed) */
export function typeAllowed(stage: WorkflowStage, type: string, ctx: TypeAllowedContext): boolean {
  const rules = (stage.attributeRules?.typeAllowedWhen ?? []).filter(r => r.type === type);
  if (!rules.length) return true;
  if (!ctx.job) return false;
  return rules.every(r => conditionsMatch(r.when, ctx.job!, ctx.stages, stage, ctx.fab));
}

/* the routing's Types its answers allow now */
export function allowedTypes(stage: WorkflowStage, ctx: TypeAllowedContext): StageOption[] {
  return (stage.typeOptions ?? []).filter(o => typeAllowed(stage, o.value, ctx));
}

/* the error for a picked Type the answers don't allow; '' when allowed or none is picked */
export function typeNotAllowedError(stage: WorkflowStage, ctx: TypeAllowedContext): string {
  return stage.inspectionType && !typeAllowed(stage, stage.inspectionType, ctx) ? TYPE_NOT_ALLOWED : '';
}
