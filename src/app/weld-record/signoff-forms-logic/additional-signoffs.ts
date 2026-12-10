/* Additional routings signed by the same signoff, without skipping intervening work. A rule names
   one routing exactly; an NQC row needs its own rule. */
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { findSignoffType } from '../../data/signoff-types';
import { formConditionMatches } from '../conditions-logic/form-conditions';
import { ConditionGroup } from '../conditions-logic/condition-group';
import { formReader } from './condition-context';
import { signoffTypeOptions } from './signoff-type-routing-rules';
import { INSPECTION_TYPES } from '../../data/inspection-procedures';

/* a rule that matches: the routing it signs, as which Type, the values it records there, and its When */
export interface AdditionalSignoffMatch { stage: WorkflowStage; type: string; records: Record<string, string>; when: ConditionGroup }

/* the caller skips rejected signoffs: only an accepted one signs other routings */
export function additionalSignoffs(source: WorkflowStage, stages: WorkflowStage[], job: Job, fab: Record<string, string>): AdditionalSignoffMatch[] {
  const context = formReader(source, job, stages, fab);
  const found = new Map<string, AdditionalSignoffMatch>();
  for (const rule of findSignoffType(source.jointType, source.signoffType)?.alsoSigns ?? []) {
    if (!formConditionMatches(rule.when, context)) continue;
    const target = stages.find(s => s.id === rule.stepId);
    if (!target || target.signed || !target.required || stages.indexOf(target) <= stages.findIndex(s => s.id === source.id)) continue;
    if (!(target.typeOptions ?? signoffTypeOptions(target.jointType, target.id, job) ?? []).some(o => o.value === rule.type)) continue;
    const records = Object.fromEntries((rule.records ?? []).filter(r => r.fieldKey).map(r => [r.fieldKey, r.value]));
    if (!found.has(target.id)) found.set(target.id, { stage: target, type: rule.type, records, when: rule.when });
  }
  return [...found.values()];
}

/* The inspection Types whose procedures a routing's Procedure Used for Inspection offers: its own Type
   when that is an inspection method (or none is picked yet), otherwise the Types its Additional
   Signoffs would record right now (Root answered Yes to its 5X/VT question offers the 5X or VT ones). */
export function procedureTypes(stage: WorkflowStage, job: Job | undefined, stages: WorkflowStage[], fab: Record<string, string> = {}): string[] {
  const own = stage.inspectionType ?? '';
  if (!job || !own || INSPECTION_TYPES.includes(own.toUpperCase())) return [own];
  const recorded = additionalSignoffs(stage, stages, job, fab).map(a => a.type);
  return recorded.length ? recorded : [own];
}

