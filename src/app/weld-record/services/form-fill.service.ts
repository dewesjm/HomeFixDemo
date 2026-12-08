/* Puts the joint's values into the fields of its unsigned steps that are Prepopulated from the joint
   (Admin > Signoff Type Forms, signoff-forms-logic/field-fill.ts), e.g. Weld Build-Up's Joining Item.
   Changes on the form run the fill rules themselves (signoff-form-edits.service.ts); this covers the
   form opening, a Type change and a Fabrication change. It's the system's value, so no History entry. */
import { Injectable, inject } from '@angular/core';
import { Job } from '../../data/jobs';
import { JobWorkflow } from '../model/workflow-types';
import { withFills } from '../signoff-forms-logic/field-fill';
import { WorkflowStore } from './workflow-store.service';

@Injectable({ providedIn: 'root' })
export class FormFillService {
  private store = inject(WorkflowStore);

  /* every unsigned step; call when the joint page opens or Fabrication changes */
  applyAll(job: Job) {
    this.store.update(job, wf => wf.stages.reduce((acc, s) => !s.signed ? this.withJointFills(acc, job, s.id) : acc, wf));
  }

  /* one step, e.g. after a Type change */
  apply(job: Job, stageId: string) {
    this.store.update(job, wf => this.withJointFills(wf, job, stageId));
  }

  private withJointFills(wf: JobWorkflow, job: Job, stageId: string): JobWorkflow {
    const stage = wf.stages.find(s => s.id === stageId);
    if (!stage) return wf;
    const filled = withFills(stage, stage, wf.stages, { job, fab: wf.fabricationData });
    if (filled === stage) return wf;
    return { ...wf, stages: wf.stages.map(s => s.id === stageId ? filled : s) };
  }
}
