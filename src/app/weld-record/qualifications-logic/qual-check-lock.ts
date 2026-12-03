/* While deviations are switched off (DEVIATIONS_ON), a failed Qualification Check locks its form: no
   field, Inspection Results, Comments or References can be entered, and Signoff is blocked. The
   routing's Type stays pickable, since the requirement depends on it. */
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { DEVIATIONS_ON } from '../deviation-logic/deviations-switch';
import { lookupCatalogField } from '../catalogs/field-catalog';
import { drawnFieldRule } from '../signoff-forms-logic/shown-fields';
import { buildConditionContext } from '../signoff-forms-logic/condition-context';
import { conditionRequirements, heldQuals } from './qual-conditions';
import { qualCheck } from './qualifications';

const QUAL_CHECK_KEY = 'qualificationCheck';

/* the line beside Signoff while it's locked */
export const QUAL_CHECK_FAILED = 'Qualification Check failed';

/* true when the step's form shows a Qualification Check that fails for the person signing */
export function qualCheckLocked(stage: WorkflowStage, job: Job | undefined, stages: WorkflowStage[] = [], fab: Record<string, string> = {}): boolean {
  if (DEVIATIONS_ON || !job || stage.signed || lookupCatalogField(QUAL_CHECK_KEY)?.inactive) return false;
  if (!drawnFieldRule(stage, buildConditionContext(stage, job, stages, fab), QUAL_CHECK_KEY).shown) return false;
  return qualCheck(heldQuals(), conditionRequirements(job, stage, fab, stages)).status === 'failed';
}
