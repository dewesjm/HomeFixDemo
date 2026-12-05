/* Development check while the joint's record is saved beside its routing (ROUTING-CALCULATION-PLAN
   phase 3a): after each change to the record, the routing calculated from the record must match the
   routing the change produced. WorkflowStore runs it in development builds (tests included). */
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { replayRouting } from './replay-routing';

/* values on an unsigned step that the routing sets; the rest, and its Type and decision, are typed, not yet recorded */
const ROUTING_INPUT_KEYS = ['originPhase', 'originStageId', 'originInspectionType', 'holdReason', 'returningInspectionType'];

/* JSON with keys sorted, so key order doesn't count; an undefined value is left out as JSON does */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter(k => (v as Record<string, unknown>)[k] !== undefined)
    .map(k => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

function comparable(s: WorkflowStage): unknown {
  const { ewacc: _e, engineeringEntry: _x, ...rest } = s;
  if (s.signed) return rest;
  const { inputs, signoffInputs: _s, result: _r, attribution: _a, signoffType: _t, inspectionType: _i, ...open } = rest;
  return { ...open, inputs: Object.fromEntries(ROUTING_INPUT_KEYS.filter(k => inputs[k]).map(k => [k, inputs[k]])) };
}

/* how the replayed routing differs from the live one, one line per step */
export function routingDifferences(live: WorkflowStage[], replayed: WorkflowStage[]): string[] {
  const out: string[] = [];
  const ids = (l: WorkflowStage[]) => l.map(s => s.id).join(',');
  if (ids(live) !== ids(replayed)) out.push(`steps: live ${ids(live)} / replayed ${ids(replayed)}`);
  for (const s of live) {
    const r = replayed.find(x => x.id === s.id);
    if (!r) continue;
    const a = stable(comparable(s)), b = stable(comparable(r));
    if (a !== b) out.push(`${s.id}: live ${a} / replayed ${b}`);
  }
  return out;
}

/* where the joint is: which steps it has, signed, required and where the routing was set */
const position = (stages: WorkflowStage[]) => stages.map(s => [s.id, s.signed, s.signedAt, s.required, !!s.routingFrom].join('|')).join(',');

/* throws when the record no longer gives the routing the change produced. Skipped when the joint before
   the change wasn't where its record puts it (a test that set steps signed directly). */
export function checkRecord(job: Job, prev: JobWorkflow, next: JobWorkflow) {
  if (!next.record || next.record === prev.record || !prev.record) return;
  if (position(prev.stages) !== position(replayRouting(job, prev.record, prev.fabricationData).stages)) return;
  const diffs = routingDifferences(next.stages, replayRouting(job, next.record, next.fabricationData).stages);
  if (diffs.length) throw new Error(`Routing record of ${job.id} does not replay:\n${diffs.join('\n')}`);
}
