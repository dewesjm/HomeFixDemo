/* Deprogress: undo the joint's most recent signoff and everything it triggered (an added Repair, a
   route-back, a Cut, Defer Tack, an Engineering Hold...). The signoff comes out of the joint's record
   (withoutLastSignoff) and the routing is calculated again from what is left (replayRouting): the
   deprogressed step and everything after it come up blank. Nothing to undo when the routing was set by
   hand (Routing Override, Engineering's release) since the last signoff. */
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { calculateRouting } from './calculate-routing';
import { replayRouting } from './replay-routing';
import { lastSignoff, signedStepId, withoutLastSignoff } from './routing-record';
import { blankFabricationData } from '../fabrication-logic/fabrication-fields';
import { goesBackPastFabrication } from '../fabrication-logic/fabrication-steps';

export function deprogressWorkflow(wf: JobWorkflow, job: Job): { wf: JobWorkflow; stage: WorkflowStage } | null {
  const taken = lastSignoff(wf.record);
  const record = wf.record && withoutLastSignoff(wf.record);
  if (!taken || !record) return null;
  const stageId = signedStepId(taken);
  const stage = wf.stages.find(s => s.id === stageId) ?? (taken.kind === 'signoff' ? taken.stage : undefined);
  if (!stage) return null;
  /* Fabrication as it was before the signoff; blank when the joint goes back to Fit or earlier */
  const before = taken.kind === 'signoff' ? taken.fabricationData : wf.fabricationData;
  const replayed = replayRouting(job, record, before);
  const idx = replayed.stages.findIndex(s => s.id === stageId);
  const fabricationData = idx >= 0 && goesBackPastFabrication(replayed.stages, idx) ? blankFabricationData() : before;
  const stages = calculateRouting(job, { stages: replayed.stages, fabricationData });
  /* deprogressing the sign-off that accepted a deviation takes its Engineering Hold away: the
     deviation stays on record as withdrawn */
  const deviations = wf.deviations?.map(d => d.status === 'open' && d.holdStageId && !stages.some(s => s.id === d.holdStageId)
    ? { ...d, status: 'withdrawn' as const } : d);
  return {
    wf: { ...wf, record, stages, fabricationData, repairNumber: replayed.repairNumber, refitNumber: replayed.refitNumber, ...(deviations ? { deviations } : {}) },
    stage,
  };
}
