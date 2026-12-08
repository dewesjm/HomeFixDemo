/* What the joint page loaded with, and whether anything typed since then would be lost by leaving
   (the leave-page guard). Signing commits; leaving discards (discardUnsignedEdits). */
import { JobWorkflow, WorkflowStage } from '../../model/workflow-types';
import { fabricationSigned } from '../../fabrication-logic/fabrication-steps';
import { lookupCatalogField } from '../../catalogs/field-catalog';

export interface LoadedJoint {
  fabricationData: Record<string, string>;
  stages: Record<string, WorkflowStage>;
}

export function captureLoaded(wf: JobWorkflow): LoadedJoint {
  const stages: Record<string, WorkflowStage> = {};
  for (const s of wf.stages) {
    stages[s.id] = { ...s, inputs: { ...s.inputs }, signoffInputs: { ...s.signoffInputs } };
  }
  return { fabricationData: { ...wf.fabricationData }, stages };
}

function recordEquals(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if ((a[k] ?? '') !== (b[k] ?? '')) return false;
  return true;
}

/* After a sign-off: what the sign-off itself changed (a route-back blanking later steps, a Cut
   blanking Fab) is the routing's doing, not typed by the user, so it becomes the loaded value.
   Updates `loaded` in place, since the leave guard and JointOverridesService share it. */
export function rebaselineAfterSignoff(loaded: LoadedJoint, before: JobWorkflow, after: JobWorkflow) {
  if (!recordEquals(before.fabricationData, after.fabricationData)) loaded.fabricationData = { ...after.fabricationData };
  const prev = new Map(before.stages.map(s => [s.id, s]));
  const now = captureLoaded(after).stages;
  for (const s of after.stages) {
    const b = prev.get(s.id);
    if (!b || !recordEquals(b.inputs, s.inputs) || !recordEquals(b.signoffInputs, s.signoffInputs) || b.signoffType !== s.signoffType) {
      loaded.stages[s.id] = now[s.id];
    }
  }
}

/* a step's values without its Read-only fields (Admin > Signoff Form Fields): they follow the joint,
   nobody types them */
function typedValues(inputs: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(inputs).filter(([k]) => !lookupCatalogField(k)?.disabled));
}

/* true when Fab or step data was entered on an unsigned stage and not yet signed. `kept` gives the
   values on a stage that survive leaving anyway (an engineering override's), so they don't count;
   Read-only fields never count. */
export function hasUnsavedEdits(wf: JobWorkflow, loaded: LoadedJoint, kept: (stage: WorkflowStage) => Record<string, string>): boolean {
  if (!fabricationSigned(wf.stages) && !recordEquals(wf.fabricationData, loaded.fabricationData)) return true;
  for (const s of wf.stages) {
    if (s.signed) continue;
    const snap = loaded.stages[s.id];
    if (!snap) continue;
    if (!recordEquals(typedValues(s.inputs), typedValues({ ...snap.inputs, ...kept(s) }))) return true;
    if (!recordEquals(s.signoffInputs, snap.signoffInputs)) return true;
    if (s.signoffType !== snap.signoffType) return true;
  }
  return false;
}
