/* A joint's routing calculated from its record (model/routing-record.ts) and the current settings:
   a new joint's routings, then each recorded signoff and hand move applied in order, the way it was
   applied when it happened. A signoff takes the destination it took then (decision 1 in
   docs/ROUTING-CALCULATION-PLAN.md); everything not yet signed reads the current settings
   (calculateRouting). */
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { RoutingEvent, SignoffEvent } from '../model/routing-record';
import { buildStages } from './build-stages';
import { calculateRouting } from './calculate-routing';
import { routingStart } from './current-routing';
import { moveRouting } from './route-changes';
import { routeSignoff } from './on-signoff/signoff-routing';
import { signAlso } from './on-signoff/type-routing';
import { isEngineeringHoldId } from '../../data/welding-step-ids';

type Routing = { stages: WorkflowStage[]; fabricationData: Record<string, string> };

/* required steps before `stageId`, from where the routing is counted, still unsigned */
export function openBefore(stages: WorkflowStage[], stageId: string): string[] {
  const idx = stages.findIndex(s => s.id === stageId);
  const start = routingStart(stages);
  return stages.filter((s, i) => i >= start && i < idx && s.required && !s.signed).map(s => s.id);
}

/* routings before `stageId` the joint was past when it was signed: one unsigned and required here that
   wasn't open then was added by a settings change since, and the joint skips it (decision 2) */
function passedBefore(stages: WorkflowStage[], stageId: string, open: string[] = []): WorkflowStage[] {
  const added = openBefore(stages, stageId).filter(id => !open.includes(id));
  return added.length ? stages.map(s => added.includes(s.id) ? { ...s, required: false } : s) : stages;
}

/* the signed step as it stood just before signing; one the settings no longer put on the joint goes back
   at its recorded place */
function withSigning(stages: WorkflowStage[], e: SignoffEvent): WorkflowStage[] {
  const { routingFrom: _r, ...stage } = e.stage;
  const idx = stages.findIndex(s => s.id === stage.id);
  if (idx < 0) return [...stages.slice(0, e.at), stage, ...stages.slice(e.at)];
  return stages.map((s, i) => i === idx ? (s.routingFrom ? { ...stage, routingFrom: true } : stage) : s);
}

function workflow(job: Job, r: Routing): JobWorkflow {
  return { jointType: job.jointType, jobId: job.id, technician: job.technician, references: [], history: [], ...r };
}

function applySignoff(job: Job, r: Routing, e: SignoffEvent): Routing {
  /* Fabrication as it was at the signoff; a Fabrication change recalculates the routing first */
  let stages = e.fabricationData === r.fabricationData ? r.stages
    : calculateRouting(job, { stages: r.stages, fabricationData: e.fabricationData });
  stages = withSigning(passedBefore(stages, e.stage.id, e.open), e);
  const done = routeSignoff(workflow(job, { stages, fabricationData: e.fabricationData }), job, e.stage.id, !!e.engineeringHold, e.route, e.when);
  stages = e.attribution ? done.stages.map(s => s.id === done.recordedId && s.signed ? { ...s, attribution: e.attribution } : s) : done.stages;
  for (const extra of e.also ?? []) stages = signAlso(stages, extra.stageId, extra.type, done.signed.signedAt, e.attribution);
  return { stages, fabricationData: done.fabricationData };
}

function applyEvent(job: Job, r: Routing, e: RoutingEvent): Routing {
  switch (e.kind) {
    case 'signoff':
      return applySignoff(job, r, e);
    case 'release':
      return { ...r, stages: passedBefore(r.stages, e.stageId, e.open).map(s => s.id === e.stageId ? { ...s, signed: true, signedAt: e.when, attribution: e.attribution } : s) };
    case 'move': {
      const hold = e.holdRelease;
      const stages = !hold ? r.stages : r.stages.map((s): WorkflowStage => !isEngineeringHoldId(s.id) || s.signed ? s : {
        ...s, signed: true, signedAt: hold.when, result: 'sat', inputs: { ...s.inputs, comments: hold.comments, routeTo: e.targetId },
      });
      const moved = moveRouting(workflow(job, { ...r, stages }), job, e.targetId);
      return { stages: moved.wf.stages, fabricationData: moved.wf.fabricationData };
    }
    case 'correct':
      return { ...r, stages: r.stages.map(s => s.id === e.stageId && s.signed
        ? { ...s, inputs: { ...s.inputs, ...e.inputs }, signoffInputs: { ...s.signoffInputs, ...e.signoffInputs } } : s) };
    case 'engineering-entry':
      return { ...r, stages: r.stages.map(s => s.id === e.stageId && !s.signed ? { ...s, inputs: { ...s.inputs, ...e.values } } : s) };
  }
}

/* the joint's routing from its record; `fabricationData` is the joint's Fabrication before its first signoff */
export function replayRouting(job: Job, record: RoutingEvent[], fabricationData: Record<string, string>): Routing {
  const first = record.find((e): e is SignoffEvent => e.kind === 'signoff')?.fabricationData ?? fabricationData;
  const start: Routing = { stages: calculateRouting(job, { stages: buildStages(job, first), fabricationData: first }), fabricationData: first };
  return record.reduce((r, e) => applyEvent(job, r, e), start);
}
