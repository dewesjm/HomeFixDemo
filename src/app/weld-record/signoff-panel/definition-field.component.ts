/* One field on a form laid out from its Signoff Type Form (definition-form): the control its
   type calls for, its error or warning, and the description under it. A step field saves to the
   step's inputs; a sign-off field (Pre-Fit/Fit's insert, backing ring and Defer Tack) to its
   sign-off inputs. */
import { FormField } from '../catalogs/field-catalog';
import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ENGINEERING_ENTRY_KEYS } from '../signoff-forms-logic/weld-fields';
import { WorkflowStage } from '../model/workflow-types';
import { isFieldLocked, isReadonlyText } from '../signoff-forms-logic/field-locks';
import { isPersonField } from '../catalogs/field-catalog';
import { qualCheck, QualCheckResult } from '../qualifications-logic/qualifications';
import { conditionRequirements, heldQuals } from '../qualifications-logic/qual-conditions';
import { PersonSearchInputComponent } from '../../shared/person-search-input.component';
import { SignoffContext } from './signoff-context';
import { numberStep } from '../signoff-validation-logic/field-format';
import { isNumberOrNc } from '../../data/signoff-form-fields';
import { fieldActivation } from '../signoff-forms-logic/signoff-type-form-rules';

@Component({
  selector: 'app-definition-field',
  standalone: true,
  imports: [FormsModule, PersonSearchInputComponent],
  templateUrl: './definition-field.component.html'
})
export class DefinitionFieldComponent {
  ctx = input.required<SignoffContext>();
  stage = input.required<WorkflowStage>();
  field = input.required<FormField>();
  /* a sign-off field rather than a step field */
  signoff = input(false);

  readonly numberStep = numberStep;

  stageField(): FormField { return this.field() as FormField; }
  signoffField(): FormField { return this.field() as FormField; }

  error(): string | undefined {
    return this.ctx().fieldError(this.stage().id, this.field().key);
  }

  warning(): string {
    return this.signoff() ? '' : this.ctx().fieldWarning(this.stage(), this.field().key);
  }

  /* disabled by its rules, an engineering override value saved on an earlier visit, or a value the
     page doesn't let change (Correct) */
  disabled(): boolean {
    const st = this.stage(), f = this.field();
    if (this.ctx().fixed(st, f.key)) return true;
    if (this.signoff()) return !this.ctx().editable(st) || this.ctx().qualLocked(st) || !!f.disabled;
    return !this.ctx().inputsEditable(st, this.ctx().selectedRouting()) || !!f.disabled
      || isFieldLocked(st, f) || this.ctx().engineeringLocked(st, f.key)
      || (this.ctx().engineeringEntryOnly(st) && !ENGINEERING_ENTRY_KEYS.has(f.key));
  }

  value(): string {
    const st = this.stage(), key = this.field().key;
    return (this.signoff() ? st.signoffInputs[key] : st.inputs[key]) ?? '';
  }

  qualCheck(): QualCheckResult {
    return qualCheck(heldQuals(), conditionRequirements(this.ctx().job, this.stage(), this.ctx().wf().fabricationData, this.ctx().wf().stages));
  }

  isPerson(): boolean { return isPersonField(this.field().key); }
  isReadonlyText(): boolean { return isReadonlyText(this.stage(), this.field().key); }
  /* a Number or NC field Prepopulated from another field on its step (an Actual PH/IP) takes whole
     numbers only: its NC comes from that field, never typed */
  digitsOnlyField(): boolean {
    const f = this.field();
    return isNumberOrNc(f) && !!fieldActivation(this.stage(), f.key).fills?.some(fill => fill.from === 'thisStep');
  }

  /* GWP/WTN options carry descriptions: the closed select shows just the chosen code over them */
  hasDetails(): boolean {
    return !!this.stageField().options?.some(o => o.detail);
  }
  selectedLabel(): string {
    return this.field().options?.find(o => o.value === this.value())?.label ?? '';
  }

  /* strips anything but digits as it's typed or pasted (digitsOnlyField) */
  digitsOnly(el: HTMLInputElement) {
    const clean = el.value.replace(/[^0-9]/g, '');
    if (clean !== el.value) el.value = clean;
  }

  checkboxChange(checked: boolean) {
    const st = this.stage(), f = this.field();
    if (this.signoff()) { this.ctx().signoffCheckboxChange(st, this.signoffField(), checked); return; }
    if (f.key === 'consumableInsertOnly') { this.ctx().onConsumableInsertChange(st, checked ? 'yes' : ''); return; }
    /* saved like a droplist pick: fill rules run, fields it hides are blanked, errors are redone */
    this.ctx().stageSelectChange(st, this.stageField(), checked ? 'yes' : '');
  }

  selectChange(value: string | null) {
    if (this.signoff()) this.ctx().signoffSelectChange(this.stage(), this.signoffField(), value);
    else this.ctx().stageSelectChange(this.stage(), this.stageField(), value);
  }

  commit(value: string) {
    if (this.signoff()) this.ctx().blurSignoffField(this.stage(), this.signoffField(), value);
    else this.ctx().stageInputBlur(this.stage(), this.stageField(), value);
  }
}
