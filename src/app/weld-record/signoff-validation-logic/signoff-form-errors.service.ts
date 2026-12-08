/* The sign-off form's red field messages on the joint page: set when a field loses focus, a droplist
   changes or Signoff is pressed, and cleared the moment the field is fixed, or once a change hides
   the field or makes it no longer required. What counts as an error
   is sign-validation.ts. Provided by JointPageComponent, so the messages last as long as the page. */
import { FormField } from '../catalogs/field-catalog';
import { Injectable, signal } from '@angular/core';
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { isNumberOrNc } from '../../data/signoff-form-fields';
import { errorsAfterBlur, errorsAfterSelect, withoutMootErrors } from './sign-validation';
import { formReader } from '../signoff-forms-logic/condition-context';
import { fieldsShown } from '../signoff-forms-logic/shown-fields';

/* what the page hands over: its joint and live workflow */
interface SignoffFormErrorsSource {
  job: Job;
  wf: () => JobWorkflow;
}

@Injectable()
export class SignoffFormErrorsService {
  private src: SignoffFormErrorsSource | null = null;

  init(src: SignoffFormErrorsSource) { this.src = src; }

  /* key = `${stageId}:${fieldKey}` */
  private errors = signal<Record<string, string>>({});

  private liveStage(stageId: string): WorkflowStage | undefined {
    return this.src?.wf().stages.find(s => s.id === stageId);
  }

  fieldError(stageId: string, fieldKey: string): string | undefined {
    /* a Number or NC field reading NC has nothing to check; drops an error left from an earlier
       Signoff attempt, before a fill rule made it NC (an actual whose requirement is NC) */
    const stage = this.liveStage(stageId);
    const f = stage && stage.inputs[fieldKey] === 'NC' ? formInputFields(stage).find(ff => ff.key === fieldKey) : undefined;
    if (f && isNumberOrNc(f)) return undefined;
    return this.errors()[`${stageId}:${fieldKey}`];
  }

  /* clears one field's error the moment its value changes, so a red highlight from a failed
     signoff attempt (e.g. Fit-Up Insp's unchecked verification boxes) doesn't linger after it's fixed */
  clearFieldError(stageId: string, fieldKey: string) {
    const key = `${stageId}:${fieldKey}`;
    const prev = this.errors();
    if (!prev[key]) return;
    const next = { ...prev };
    delete next[key];
    this.errors.set(next);
  }

  /* every message on a step, when its form clears (a new Type) */
  clearStageErrors(stageId: string) {
    const prefix = `${stageId}:`;
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([k]) => !k.startsWith(prefix))));
  }

  /* a field lost focus: checks required, Format and Checks on the live stage (since the stage a
     handler holds may be stale), and redoes the fields whose Checks compare with it */
  afterBlur(stage: WorkflowStage, field: FormField) {
    const live = this.liveStage(stage.id);
    const wf = this.src?.wf();
    const job = this.src?.job;
    const condCtx = live && wf ? formReader(live, job, wf.stages, wf.fabricationData) : undefined;
    const fields = live && wf && job ? fieldsShown(live, job, wf.stages, wf.fabricationData) : [];
    this.errors.set(withoutMootErrors(errorsAfterBlur(this.errors(), live, stage.id, field, condCtx, fields), live, stage.id, fields));
  }

  /* a droplist, radio or checkbox changed */
  afterSelect(stageId: string, fieldKey: string) {
    const live = this.liveStage(stageId);
    const wf = this.src?.wf();
    const job = this.src?.job;
    const condCtx = live && wf ? formReader(live, job, wf.stages, wf.fabricationData) : undefined;
    const fields = live && wf && job ? fieldsShown(live, job, wf.stages, wf.fabricationData) : [];
    this.errors.set(withoutMootErrors(errorsAfterSelect(this.errors(), live, stageId, fieldKey, fields, condCtx), live, stageId, fields));
  }

  /* steps Signoff has been pressed on; their lines beside Signoff then stay up until fixed */
  private attempted = signal<ReadonlySet<string>>(new Set());

  signAttempted(stageId: string): boolean {
    return this.attempted().has(stageId);
  }

  /* Signoff was pressed: shows every field error at once and brings the first into view, or the
     Fabrication panel's first error when only Fabrication stops it. `general` = problems with no
     field (shown beside Signoff). True when anything stops the signoff. */
  showSigningErrors(stageId: string, errors: Record<string, string>, general: boolean, fabrication: boolean): boolean {
    this.errors.set(errors);
    if (!this.attempted().has(stageId)) this.attempted.set(new Set([...this.attempted(), stageId]));
    const onFields = Object.keys(errors).length > 0;
    if (!onFields && !general) return false;
    if (!onFields && !fabrication) return true;
    setTimeout(() => {
      const err = document.querySelector(onFields ? '.signoff-panel .field-error' : 'app-fabrication-panel .field-error');
      if (!err) return;
      err.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (err.parentElement?.querySelector('input, select') as HTMLElement | null)?.focus({ preventScroll: true });
    });
    return true;
  }
}
