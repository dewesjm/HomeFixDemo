/* What an additional signoff records on the routing it signs: the values its rule's Records set, and
   the signing form's answers for each field the routing's form also shows (as the Type it is signed as),
   including the ones asked for it (asked-for-additional.ts). A value the routing already has is kept. */
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { AdditionalSignoffMatch } from './additional-signoffs';
import { fieldsShown } from './shown-fields';
import { typeValues } from './stage-rules';

export function carriedInputs(source: WorkflowStage, match: AdditionalSignoffMatch, job: Job, stages: WorkflowStage[], fab: Record<string, string>): Record<string, string> {
  const target = match.stage;
  const asSigned = { ...target, ...typeValues(match.type), inputs: { ...target.inputs, ...match.records } };
  const sourceKeys = new Set(fieldsShown(source, job, stages, fab).map(f => f.key));
  const answers = fieldsShown(asSigned, job, stages, fab)
    .filter(f => sourceKeys.has(f.key) && source.inputs[f.key])
    .map(f => [f.key, source.inputs[f.key]]);
  return Object.fromEntries([...Object.entries(match.records), ...answers].filter(([key]) => !target.inputs[key]));
}
