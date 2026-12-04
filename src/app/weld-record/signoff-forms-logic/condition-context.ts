/* What a step's form conditions (conditions-logic/form-conditions.ts) read. Joint Details and
   Fabrication read through the field catalog (catalogs/field-choices.ts); the Type ('inspectionType')
   and Inspection Results ('result', SAT/UNSAT) read as this form's fields. */
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { FormReader, selfField } from '../conditions-logic/form-conditions';
import { jointOrFabricationField } from '../catalogs/field-choices';
import { nqcStepId } from '../../data/welding-step-ids';
import { ENGINEERING_OVERRIDE_KEY, REJECTED_PHASE_NQC_UTRT_KEY, REJECTED_PHASE_UTRT_KEY, ROUTING_ID_KEY } from './stage-property-keys';

/* the step's own fields, its id and whether an engineering override has it, without the joint or
   other steps (they read as blank): what a fill's "when" may read */
export function stepOnlyReader(stage: WorkflowStage): FormReader {
  const read = formReader(stage, undefined, []);
  return field => selfField(field) !== undefined ? read(field) : '';
}

/* a 'self.' key: the routing's own property or form field */
function selfValue(stage: WorkflowStage, key: string, allStages: WorkflowStage[]): string {
  if (key === ROUTING_ID_KEY) return stage.id;
  if (key === ENGINEERING_OVERRIDE_KEY) return stage.engineeringEntry ? 'yes' : '';
  const utrt = `${stage.inputs['originPhase'] ?? ''}-ndt-utrt`;
  if (key === REJECTED_PHASE_UTRT_KEY) return allStages.some(s => s.id === utrt) ? 'yes' : '';
  if (key === REJECTED_PHASE_NQC_UTRT_KEY) return allStages.some(s => s.id === nqcStepId(utrt)) ? 'yes' : '';
  if (key === 'inspectionType') return stage.inspectionType ?? '';
  if (key === 'result') return stage.result ?? '';
  return stage.inputs[key] ?? '';
}

/* a Joint Details, Calculated or Fabrication field reads as Routing Settings shows it (e.g. SS Yes/No,
   NDT values upper case); with no joint, a Yes/No field counts as No. A Job property the catalog
   doesn't list reads as its text ('yes' or blank for true/false). */
function jointValue(key: string, job: Job | undefined, allStages: WorkflowStage[], fab: Record<string, string>): string {
  const listed = jointOrFabricationField(key);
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
    if (own !== undefined) return selfValue(stage, own, allStages);
    if (field.startsWith('step.')) {
      /* 'step.<routing id>.<key>': routing ids have no dots */
      const rest = field.slice(5), dot = rest.indexOf('.');
      return allStages.find(s => s.id === rest.slice(0, dot))?.inputs[rest.slice(dot + 1)] ?? '';
    }
    return jointValue(field, job, allStages, fab);
  };
}
