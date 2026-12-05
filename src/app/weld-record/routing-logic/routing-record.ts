/* Adding to and taking from a joint's record (model/routing-record.ts) */
import { JobWorkflow } from '../model/workflow-types';
import { RoutingEvent } from '../model/routing-record';

/* the workflow with `e` added to its record */
export function withEvent(wf: JobWorkflow, e: RoutingEvent): JobWorkflow {
  return wf.record ? { ...wf, record: [...wf.record, e] } : wf;
}

/* the record Deprogress leaves: the last signoff (or Fit-Up Release) taken out, with the Engineering
   Override values typed after it (the steps they were on come up blank). Corrections stay: they only
   change steps still signed. Nothing when the routing was set by hand since. */
export function withoutLastSignoff(record: RoutingEvent[]): RoutingEvent[] | null {
  let at = record.length - 1;
  while (at >= 0 && !['signoff', 'release', 'move'].includes(record[at].kind)) at--;
  if (at < 0 || record[at].kind === 'move') return null;
  return [...record.slice(0, at), ...record.slice(at + 1).filter(e => e.kind === 'correct')];
}
