/* Additional routings signed by the same signoff, without skipping intervening work. A rule names
   one routing exactly; an NQC row needs its own rule. */
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { findSignoffType } from '../../data/signoff-types';
import { formConditionMatches } from '../conditions-logic/form-conditions';
import { formReader } from './condition-context';
import { signoffTypeOptions } from './signoff-type-routing-rules';

/* the caller skips rejected signoffs: only an accepted one signs other routings */
export function additionalSignoffs(source: WorkflowStage, stages: WorkflowStage[], job: Job, fab: Record<string, string>): { stage: WorkflowStage; type: string }[] {
  const context = formReader(source, job, stages, fab);
  const found = new Map<string, { stage: WorkflowStage; type: string }>();
  for (const rule of findSignoffType(source.jointType, source.signoffType)?.alsoSigns ?? []) {
    if (!formConditionMatches(rule.when, context)) continue;
    const target = stages.find(s => s.id === rule.stepId);
    if (!target || target.signed || !target.required || stages.indexOf(target) <= stages.findIndex(s => s.id === source.id)) continue;
    if (!(target.typeOptions ?? signoffTypeOptions(target.jointType, target.id, job) ?? []).some(o => o.value === rule.type)) continue;
    if (!found.has(target.id)) found.set(target.id, { stage: target, type: rule.type });
  }
  return [...found.values()];
}
