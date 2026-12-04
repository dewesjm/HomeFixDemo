/* History — "Correct" a signed stage's already-recorded field values in place, with a
   required reason, instead of deprogressing it (see SignoffService.correctStage()). Fields that fed a
   routing decision at the original signoff are shown disabled with an explanation, never editable
   here — see ROUTING_LOCKED_FIELD_KEYS / [[project-correction-feature-fields]]. */
import { FormField, isPersonField } from '../catalogs/field-catalog';
import { formatError, numberStep } from '../signoff-validation-logic/field-format';
import { CorrectionEdits, correctionCheckErrors } from '../signoff-validation-logic/correction-checks';
import { Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Job } from '../../data/jobs';

import { fieldsShown, visibleSignoffFields } from '../signoff-forms-logic/shown-fields';
import { isUserEditable } from '../signoff-forms-logic/field-locks';
import { isRoutingLockedField } from '../signoff-forms-logic/stage-rules';
import { WorkflowStore } from '../services/workflow-store.service';
import { JointRecordEditsService } from '../joint-service/joint-record-edits.service';
import { ReferencesPanelComponent } from '../references-panel/references-panel.component';
import { PersonSearchInputComponent } from '../../shared/person-search-input.component';


export interface CorrectTarget { job: Job; stageId: string }

@Component({
  selector: 'app-correct-stage-dialog',
  standalone: true,
  imports: [FormsModule, ReferencesPanelComponent, PersonSearchInputComponent],
  templateUrl: './correct-stage-dialog.component.html'
})
export class CorrectStageDialogComponent {
  private store = inject(WorkflowStore);
  private editsService = inject(JointRecordEditsService);

  target = input<CorrectTarget | null>(null);
  closed = output<void>();

  private dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  private wf = computed(() => {
    const t = this.target();
    return t ? this.store.workflowFor(t.job)() : null;
  });
  stage = computed(() => this.wf()?.stages.find(s => s.id === this.target()?.stageId) ?? null);
  references = computed(() => this.wf()?.references ?? []);

  fields = computed<FormField[]>(() => {
    const st = this.stage();
    const t = this.target();
    return st && t ? fieldsShown(st, t.job, this.wf()?.stages ?? [], this.wf()?.fabricationData ?? {}).filter(f => isUserEditable(st, f)) : [];
  });
  /* the sign-off fields the step's definition shows on this joint, less disabled ones */
  signoffFields = computed<FormField[]>(() => {
    const st = this.stage();
    const t = this.target();
    return st && t ? visibleSignoffFields(st, t.job, this.wf()?.fabricationData ?? {}, this.wf()?.stages ?? []).filter(f => !f.disabled) : [];
  });

  /* pending edits, keyed by field key; absent = unchanged from the stage's current value */
  private edits = signal<Record<string, string>>({});
  reason = signal('');

  constructor() {
    /* open/close the native dialog to match target(); reset the edit buffer each time it opens */
    effect(() => {
      const open = !!this.target();
      const el = this.dlg()?.nativeElement;
      if (!el) return;
      if (open && !el.open) { this.edits.set({}); this.reason.set(''); el.showModal(); }
      if (!open && el.open) el.close();
    });
  }

  isLocked(key: string): boolean {
    const t = this.target();
    return !!t && isRoutingLockedField(t.stageId, key);
  }

  /* typed with the person search, as on the joint page */
  isPersonField(key: string): boolean {
    return isPersonField(key);
  }

  readonly numberStep = numberStep;

  /* the changed values, by where they are stored */
  private changedValues = computed<CorrectionEdits>(() => {
    const st = this.stage();
    const e = this.edits();
    const pick = (fields: FormField[], saved: Record<string, string>) =>
      Object.fromEntries(fields.filter(f => f.key in e && e[f.key] !== (saved[f.key] ?? '')).map(f => [f.key, e[f.key]]));
    return st ? { inputs: pick(this.fields(), st.inputs), signoffInputs: pick(this.signoffFields(), st.signoffInputs) } : { inputs: {}, signoffInputs: {} };
  });

  /* the Checks on the values as corrected (correction-checks.ts) */
  private checkErrors = computed(() => {
    const st = this.stage();
    const t = this.target();
    if (!st || !t) return {};
    return correctionCheckErrors(st, t.job, this.wf()?.stages ?? [], this.wf()?.fabricationData ?? {},
      { inputs: this.fields(), signoffInputs: this.signoffFields() }, this.changedValues());
  });

  /* the field's Format (max length, decimals, lowest/highest) against the value as edited, else its
     first failing Check */
  fieldProblem(f: FormField, fromSignoff = false): string {
    return formatError(f, this.value(f.key, fromSignoff)) || (this.checkErrors()[f.key] ?? '');
  }

  private hasProblems = computed(() =>
    this.fields().some(f => !this.isLocked(f.key) && this.fieldProblem(f))
    || this.signoffFields().some(f => !this.isLocked(f.key) && this.fieldProblem(f, true)));

  value(key: string, fromSignoff = false): string {
    const e = this.edits();
    if (key in e) return e[key];
    const st = this.stage();
    if (!st) return '';
    return (fromSignoff ? st.signoffInputs[key] : st.inputs[key]) ?? '';
  }

  /* a number box hands over a number (or null when cleared); values are saved as text */
  setValue(key: string, v: string | number | null) {
    this.edits.update(e => ({ ...e, [key]: v === null || v === undefined ? '' : String(v) }));
  }

  toggleCheckbox(key: string, checked: boolean) {
    this.setValue(key, checked ? 'yes' : '');
  }

  hasChanges = computed(() => {
    const st = this.stage();
    if (!st) return false;
    const e = this.edits();
    return [...this.fields(), ...this.signoffFields()].some(f => {
      if (!(f.key in e)) return false;
      const isSignoff = this.signoffFields().includes(f as FormField);
      const current = (isSignoff ? st.signoffInputs[f.key] : st.inputs[f.key]) ?? '';
      return e[f.key] !== current;
    });
  });

  canSave = computed(() => this.hasChanges() && this.reason().trim().length > 0 && !this.hasProblems());

  save() {
    const t = this.target();
    const st = this.stage();
    if (!t || !st || !this.canSave()) return;
    if (this.editsService.correctRouting(t.job, t.stageId, this.changedValues(), this.reason()).ok) this.close();
  }

  addReferences(files: FileList) {
    const t = this.target();
    if (!t) return;
    for (const f of Array.from(files)) this.editsService.addReference(t.job, f.name);
  }

  removeReference(id: string) {
    const t = this.target();
    if (t) this.editsService.removeReference(t.job, id);
  }

  close() {
    this.closed.emit();
  }
}
