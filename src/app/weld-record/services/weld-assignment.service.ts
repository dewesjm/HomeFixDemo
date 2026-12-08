/* Asks EWACC (ewacc-service/) about a joint's unsigned steps that use it (a field has a Prepopulated
   from EWACC rule, Admin > Signoff Type Forms) and writes its answer onto the step (stage.ewacc). The
   fields those rules fill take its values, and the WTN's chain (Weld Process, PH/IP, NC actuals)
   follows by its own fill rules. It's the system's value, not the person's edit, so no History entry.
   A joint EWACC sends nothing for gets engineeringEntry steps instead, typed in by hand. */
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { Injectable, inject } from '@angular/core';
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { ENGINEERING_ENTRY_KEYS, SHOW_WELD_OVERRIDES } from '../signoff-forms-logic/weld-fields';
import { ewaccInputs, isFilledByRule, usesEwacc, withFills } from '../signoff-forms-logic/field-fill';
import { heldQuals } from '../qualifications-logic/qual-conditions';
import { getEwaccAssignment } from '../ewacc-service/ewacc-service';
import { getProcedureOverride } from '../../future/weld-engineering/procedure-service/procedure-usage';
import { procedurePair } from '../signoff-forms-logic/procedure-fields';
import { WorkflowStore } from './workflow-store.service';

@Injectable({ providedIn: 'root' })
export class WeldAssignmentService {
  private store = inject(WorkflowStore);

  /* every unsigned step that uses EWACC; call when the joint page opens */
  applyAll(job: Job) {
    this.store.update(job, wf => wf.stages.reduce((acc, s) => !s.signed ? this.withAssignment(acc, job, s.id) : acc, wf));
  }

  /* one step, e.g. after a Type change or its last Foreman Override is removed */
  apply(job: Job, stageId: string) {
    this.store.update(job, wf => this.withAssignment(wf, job, stageId));
  }

  private withAssignment(wf: JobWorkflow, job: Job, stageId: string): JobWorkflow {
    const stage = wf.stages.find(s => s.id === stageId);
    if (!stage || !usesEwacc(stage)) return wf;
    const sent = getEwaccAssignment(job, stage.id, heldQuals());
    if (!sent) return stage.engineeringEntry ? wf : this.withEngineeringEntry(wf, stage);
    const asked = { ...stage, ewacc: sent };
    const assigned = { ...asked, inputs: { ...stage.inputs, ...ewaccInputs(asked) } };
    const filled = withFills(stage, assigned, wf.stages, { job, fab: wf.fabricationData });
    const inputs = { ...filled.inputs, ...overrideInputs(filled) };
    const same = JSON.stringify(stage.ewacc) === JSON.stringify(sent)
      && Object.entries(inputs).every(([k, v]) => (stage.inputs[k] ?? '') === v);
    if (same) return wf;
    return { ...wf, stages: wf.stages.map(s => s.id === stageId ? { ...filled, inputs } : s) };
  }

  /* first time only: blank anything an earlier assignment left, so the step starts empty (an NC
     actual is released by its fill rule once its requirement is blank) */
  private withEngineeringEntry(wf: JobWorkflow, stage: WorkflowStage): JobWorkflow {
    const { ewacc: _sent, ...rest } = stage;
    const entry = { ...rest, engineeringEntry: true };
    const inputs = { ...stage.inputs };
    for (const f of formInputFields(stage)) {
      if (ENGINEERING_ENTRY_KEYS.has(f.key) && !isFilledByRule(entry, f.key)) inputs[f.key] = '';
    }
    const blanked = withFills(stage, { ...entry, inputs }, wf.stages);
    return { ...wf, stages: wf.stages.map(s => s.id === stage.id ? blanked : s) };
  }
}

/* SWITCHED OFF (SHOW_WELD_OVERRIDES): the override values follow the GWP+WTN EWACC filled in, as they
   do when a WTN is picked (weld-cascade.ts). Kept so they can be turned back on without a rewrite. */
function overrideInputs(stage: WorkflowStage): Record<string, string> {
  if (!SHOW_WELD_OVERRIDES) return {};
  const { gwp, wtn } = procedurePair(stage);
  const ov = getProcedureOverride(gwp, wtn);
  const values: Record<string, string> = {
    overridePhMin: ov?.overridePhMin ?? '', overridePhMax: ov?.overridePhMax ?? '',
    overrideIpMin: ov?.overrideIpMin ?? '', overrideIpMax: ov?.overrideIpMax ?? '', overrideNote: ov?.overrideNote ?? '',
  };
  const keys = new Set(formInputFields(stage).map(f => f.key));
  return Object.fromEntries(Object.entries(values).filter(([k]) => keys.has(k)));
}
