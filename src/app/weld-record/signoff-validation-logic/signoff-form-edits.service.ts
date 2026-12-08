/* What happens when a value changes on the joint page's sign-off form, before Signoff is pressed: the
   value is saved to the step, fields it hides are blanked, fill rules and the GWP/WTN cascade run, a
   field Filtered by it loses a value it no longer allows, and the
   field's red message is updated (SignoffFormErrorsService). Covers the step's fields, its sign-off
   fields, Type and SAT/UNSAT. The rules themselves are in this folder and
   signoff-forms-logic/. Provided by JointPageComponent, one per joint page. */
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { FormField } from '../catalogs/field-catalog';
import { Injectable, WritableSignal, inject } from '@angular/core';
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { RoutingService } from '../services/routing.service';
import { SignoffService } from '../services/signoff.service';
import { WeldAssignmentService } from '../services/weld-assignment.service';
import { FormFillService } from '../services/form-fill.service';
import { show } from '../signoff-forms-logic/stage-display';
import { fillChanges } from '../signoff-forms-logic/field-fill';
import { REQUIREMENT_KEYS, hiddenFieldsWithValues } from './stage-form';
import { requiredError } from './sign-validation';
import { selectChangeCascade, typedRequirementChanges } from './weld-cascade';
import { filteredFieldsToClear } from '../signoff-forms-logic/filtered-by';
import { typeChange } from '../signoff-forms-logic/stage-rules';
import { typeAllowed } from '../attribute-codes-logic/type-allowed';
import { JointOverridesService } from '../joint-page/joint-overrides.service';
import { SignoffFormErrorsService } from './signoff-form-errors.service';

/* what the page hands over: its joint and live workflow */
interface SignoffFormEditsSource {
  job: Job;
  wf: WritableSignal<JobWorkflow>;
}

@Injectable()
export class SignoffFormEditsService {
  private wfService = inject(RoutingService);
  private signoffService = inject(SignoffService);
  private weldAssignment = inject(WeldAssignmentService);
  private formFill = inject(FormFillService);
  private overrides = inject(JointOverridesService);
  private errors = inject(SignoffFormErrorsService);

  private src: SignoffFormEditsSource | null = null;

  init(src: SignoffFormEditsSource) { this.src = src; }

  /* ── The step's fields ── */

  private setInput(stage: WorkflowStage, key: string, value: string) {
    const field = formInputFields(stage).find(f => f.key === key);
    if (this.src && field) this.wfService.setStageInput(this.src.job, stage.id, field, value);
  }

  /* blank any dependent field whose trigger no longer matches */
  private clearHidden(stage: WorkflowStage) {
    if (!this.src) return;
    const hidden = hiddenFieldsWithValues(stage);
    if (hidden.length) this.wfService.setStageInputs(this.src.job, stage.id, hidden.map(field => ({ field, value: '' })));
  }

  /* a typed field lost focus */
  stageInputBlur(stage: WorkflowStage, field: FormField, value: string) {
    if (stage.engineeringEntry && REQUIREMENT_KEYS.has(field.key)) {
      this.typedRequirementBlur(stage, field, value);
      return;
    }
    if (this.src && value !== (stage.inputs[field.key] ?? '')) {
      this.wfService.setStageInput(this.src.job, stage.id, field, value);
      this.clearHidden(stage);
      this.applyFills(stage);
      this.clearTypeNotAllowed(stage);
    }
    this.errors.afterBlur(stage, field);
    /* clear required error if now filled */
    if (field.required && value && this.errors.fieldError(stage.id, field.key) === requiredError(field)) {
      this.errors.clearFieldError(stage.id, field.key);
    }
  }

  /* a typed PH/IP requirement (engineering override); see typedRequirementChanges */
  private typedRequirementBlur(stage: WorkflowStage, field: FormField, raw: string) {
    if (!this.src) return;
    const changes = typedRequirementChanges(stage, field, raw);
    if (changes.length) {
      this.wfService.setStageInputs(this.src.job, stage.id, changes);
      this.applyFills(stage);
    }
    this.errors.afterBlur(stage, field);
  }

  /* select fields commit on change, clear maps to '' */
  stageSelectChange(stage: WorkflowStage, field: FormField, value: string | null) {
    const v = value ?? '';
    if (this.src && v !== (stage.inputs[field.key] ?? '')) {
      const { changes, matchedProc } = selectChangeCascade(stage, field, v, this.overrides.offListUnlocked(stage));
      /* a field Filtered by this one loses a value the new value isn't paired with */
      changes.push(...filteredFieldsToClear(formInputFields(stage), { ...stage.inputs, [field.key]: v }, field.key).map(f => ({ field: f, value: '' })));
      this.wfService.setStageInputs(this.src.job, stage.id, changes);
      this.applyFills(stage);
      this.clearHidden(stage);
      this.clearTypeNotAllowed(stage);
      /* the WTN filled in Weld Process */
      if (field.key === 'wtn' && matchedProc) this.errors.clearFieldError(stage.id, 'weldProcess');
    }
    this.errors.afterSelect(stage.id, field.key);
  }

  /* "Only Consumable Insert used as filler": the filler fields' fill rule follows it (applyFills) */
  onConsumableInsertChange(stage: WorkflowStage, value: string) {
    this.setInput(stage, 'consumableInsertOnly', value);
    this.applyFills(stage);
  }

  /* Fields prepopulated from another value (Admin > Signoff Type Forms, field-fill.ts) after a
     change on the step: copied in when a rule starts holding or its source changes, blanked when none
     holds any more (e.g. Root's filler takes EWACC's values again, its next rule, once "Only
     Consumable Insert used as filler" is unchecked). */
  private applyFills(before: WorkflowStage) {
    if (!this.src) return;
    const { job, wf } = this.src;
    const stages = wf().stages;
    const after = stages.find(s => s.id === before.id);
    if (!after) return;
    const { values } = fillChanges(before, after, stages, { job, fab: wf().fabricationData });
    const changes = Object.entries(values).flatMap(([key, value]) => {
      const field = formInputFields(after).find(f => f.key === key);
      return field ? [{ field, value }] : [];
    });
    if (changes.length) this.wfService.setStageInputs(job, after.id, changes);
  }

  /* ── Type, SAT/UNSAT and the sign-off fields ── */

  /* Type: the form clears and loads the new Type's definition (typeChange), the change is recorded
     in History, a form that uses EWACC asks it again, and the joint's values go in */
  setType(stage: WorkflowStage, value: string) {
    if (!this.src || value === stage.signoffType || !stage.typeOptions?.some(o => o.value === value)) return;
    const { job } = this.src;
    this.errors.clearStageErrors(stage.id);
    const patch = typeChange(stage, value);
    const name = stage.typeOptions?.find(o => o.value === value)?.label ?? value;
    this.signoffService.updateStageSignoff(job, stage.id, patch, { action: `${stage.label} - Type changed to ${name}` });
    this.weldAssignment.apply(job, stage.id);
    this.formFill.apply(job, stage.id);
  }

  /* after a field change: a picked Type the form's answers no longer allow (Attribute Code Exceptions' Type
     allowed when) is cleared */
  private clearTypeNotAllowed(before: WorkflowStage) {
    if (!this.src || !before.attributeRules?.typeAllowedWhen?.length) return;
    const { job, wf } = this.src;
    const stages = wf().stages;
    const stage = stages.find(s => s.id === before.id);
    if (!stage?.inspectionType || typeAllowed(stage, stage.inspectionType, { job, stages, fab: wf().fabricationData })) return;
    this.errors.clearStageErrors(stage.id);
    this.signoffService.updateStageSignoff(job, stage.id, typeChange(stage, ''), { action: `${stage.label} - Type cleared` });
  }

  /* a sign-off field's new value (text blur, select or checkbox); a value clears that field's error */
  setSignoffInput(stage: WorkflowStage, field: FormField, value: string, clearsError = true) {
    if (!this.src) return;
    if (clearsError && value) this.errors.clearFieldError(stage.id, field.key);
    const prev = stage.signoffInputs[field.key] ?? '';
    if (value === prev) return;
    this.signoffService.updateStageSignoff(this.src.job, stage.id,
      { signoffInputs: { ...stage.signoffInputs, [field.key]: value } },
      { action: `${stage.label} - ${field.label}`, from: show(prev), to: show(value) });
  }
}
