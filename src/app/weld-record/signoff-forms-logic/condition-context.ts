/* What a step's form conditions (conditions-logic/form-conditions.ts) read. Joint Details, Calculated,
   Fabrication and routing answers read through the field catalog (catalogs/field-choices.ts), as
   Routing Settings reads them (a routing's answer is blank until that routing is signed, a checkbox
   Yes / No); the Type ('inspectionType') and Inspection Results ('result', SAT/UNSAT) read as this
   form's fields. */
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { FormReader, selfField } from '../conditions-logic/form-conditions';
import { catalogField } from '../catalogs/field-choices';
import { selfValue } from '../conditions-logic/routing-self';

/* the step's own fields, its id and whether an engineering override has it, without the joint or
   other steps (they read as blank): what a fill's "when" may read */
export function stepOnlyReader(stage: WorkflowStage): FormReader {
  const read = formReader(stage, undefined, []);
  return field => selfField(field) !== undefined ? read(field) : '';
}

/* a Joint Details, Calculated, Fabrication or routing-answer field reads as Routing Settings shows it
   (e.g. SS Yes/No, NDT values upper case); with no joint, a Yes/No field counts as No. A Job property
   the catalog doesn't list reads as its text ('yes' or blank for true/false). */
function jointValue(stage: WorkflowStage, key: string, job: Job | undefined, allStages: WorkflowStage[], fab: Record<string, string>): string {
  const listed = catalogField(key, stage.jointType);
  if (listed) return job ? listed.get(job, allStages, fab) : listed.values.includes('No') ? 'No' : '';
  const v = (job as Record<string, unknown> | undefined)?.[key];
  if (v === undefined || v === null) return '';
  if (typeof v === 'boolean') return v ? 'yes' : '';
  return String(v);
}

export function formReader(stage: WorkflowStage, job: Job | undefined, allStages: WorkflowStage[],
    fab: Record<string, string> = {}): FormReader {
  return field => {
    const own = selfField(field);
    if (own !== undefined) return selfValue('form', stage, own, allStages);
    return jointValue(stage, field, job, allStages, fab);
  };
}
