/* Every Repair Code routes by Repair's Then go to rules; a code with no matching rule blocks signing.
   Only the Refit # count knows Cut (CUT_RESTARTS_AT, signoff-routing.ts). */
import { Job } from '../../../data/jobs';
import { getRepairCodes } from '../../../data/repair-codes';
import { WorkflowStage } from '../../model/workflow-types';
import { StageTemplate } from '../../model/stage-template';
import { firstMatchingRule } from '../route-to-rules';

/* a Repair coded Cut starts the joint over from this step (when the joint has it) */
export const CUT_RESTARTS_AT = 'fit';

export function repairCodeRoutingError(stage: WorkflowStage, job: Job, stages: WorkflowStage[], template?: StageTemplate, fab?: Record<string, string>): string {
  const code = stage.inputs['repairType'];
  if (!code) return '';
  const entry = getRepairCodes().find(r => r.code === code);
  if (!entry?.active) return `Repair Code ${entry?.name ?? code} is inactive or unavailable. Select an active Repair Code.`;
  if (!firstMatchingRule(template?.thenRules, job, stages, stage, fab))
    return `Repair Code ${entry.name} has no matching Repair destination rule. Configure Then go to in Routing Settings.`;
  return '';
}
