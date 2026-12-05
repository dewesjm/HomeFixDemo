/* Adding to and taking from a joint's record (model/routing-record.ts) */
import { JobWorkflow } from '../model/workflow-types';
import { ReleaseEvent, RoutingEvent, SignoffEvent } from '../model/routing-record';

/* the workflow with `e` added to its record */
export function withEvent(wf: JobWorkflow, e: RoutingEvent): JobWorkflow {
  return wf.record ? { ...wf, record: [...wf.record, e] } : wf;
}

/* the record Deprogress leaves: the last signoff (or Fit-Up Release) taken out, with the Engineering
   Override values typed after it (the steps they were on come up blank). Corrections stay: they only
   change steps still signed. Nothing when the routing was set by hand since. */
export function withoutLastSignoff(record: RoutingEvent[]): RoutingEvent[] | null {
  const at = lastSignoffAt(record);
  if (at < 0) return null;
  return [...record.slice(0, at), ...record.slice(at + 1).filter(e => e.kind === 'correct')];
}

/* the signoff (or Fit-Up Release) Deprogress would take out, if any */
export function lastSignoff(record: RoutingEvent[] = []): SignoffEvent | ReleaseEvent | undefined {
  const e = record[lastSignoffAt(record)];
  return e?.kind === 'signoff' || e?.kind === 'release' ? e : undefined;
}

/* the step a signoff or Fit-Up Release was made on */
export const signedStepId = (e: SignoffEvent | ReleaseEvent) => e.kind === 'signoff' ? e.stage.id : e.stageId;

/* index of the last signoff or Fit-Up Release, -1 when none or when the routing was set by hand after it */
function lastSignoffAt(record: RoutingEvent[]): number {
  let at = record.length - 1;
  while (at >= 0 && !['signoff', 'release', 'move'].includes(record[at].kind)) at--;
  return at >= 0 && record[at].kind !== 'move' ? at : -1;
}
