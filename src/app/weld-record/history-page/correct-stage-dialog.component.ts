/* History - "Correct" a signed stage's already-recorded field values in place, with a required
   reason, instead of deprogressing it (see SignoffService.correctStage()). The step's own sign-off
   form is drawn on a draft copy (rules/correction-context.ts): fields a correction may change are open,
   everything else, including values that drove routing (ROUTING_LOCKED_FIELD_KEYS), shows disabled.
   References are listed below the form, as before. */
import { Component, ElementRef, computed, effect, forwardRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { WorkflowStore } from '../services/workflow-store.service';
import { JointRecordEditsService } from '../joint-service/joint-record-edits.service';
import { ReferencesPanelComponent } from '../references-panel/references-panel.component';
import { DefinitionFormComponent } from '../signoff-panel/definition-form.component';
import { SignoffContext } from '../signoff-panel/signoff-context';
import { CorrectionSource, correctionContext, draftChanges, draftProblems } from './rules/correction-context';

export interface CorrectTarget { job: Job; stageId: string }

@Component({
  selector: 'app-correct-stage-dialog',
  standalone: true,
  /* forwardRef: Correct window -> sign-off form -> Signoff History -> History table -> Correct window import each other */
  imports: [FormsModule, ReferencesPanelComponent, forwardRef(() => DefinitionFormComponent)],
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

  /* the copy the form edits; values are compared with the signed step on Save */
  draft = signal<WorkflowStage | null>(null);
  reason = signal('');

  private source = computed<CorrectionSource | null>(() => {
    const t = this.target();
    const wf = this.wf();
    const st = this.stage();
    if (!t || !wf || !st) return null;
    return {
      job: t.job,
      wf: () => this.wf() ?? wf,
      original: () => this.stage() ?? st,
      draft: () => this.draft() ?? st,
      setDraft: d => this.draft.set(d),
    };
  });

  ctx = computed<SignoffContext | null>(() => {
    const src = this.source();
    return src ? correctionContext(src, () => this.references()) : null;
  });

  constructor() {
    /* open/close the native dialog to match target(); a fresh draft and reason each time it opens */
    effect(() => {
      const open = !!this.target();
      const el = this.dlg()?.nativeElement;
      if (!el) return;
      if (open && !el.open) {
        const st = this.stage();
        this.draft.set(st ? { ...st, inputs: { ...st.inputs }, signoffInputs: { ...st.signoffInputs } } : null);
        this.reason.set('');
        el.showModal();
      }
      if (!open && el.open) el.close();
    });
  }

  /* read on each check, not cached: some form controls write the draft in place */
  hasChanges(): boolean {
    const src = this.source();
    if (!src || !this.draft()) return false;
    const c = draftChanges(src);
    return Object.keys(c.inputs).length + Object.keys(c.signoffInputs).length > 0;
  }

  canSave(): boolean {
    const src = this.source();
    return !!src && this.hasChanges() && this.reason().trim().length > 0 && !Object.keys(draftProblems(src)).length;
  }

  save() {
    const t = this.target();
    const src = this.source();
    if (!t || !src || !this.canSave()) return;
    if (this.editsService.correctRouting(t.job, t.stageId, draftChanges(src), this.reason()).ok) this.close();
  }

  addReferences(files: FileList) {
    const t = this.target();
    if (!t) return;
    const source = { kind: 'correction' as const, routing: this.stage()?.label ?? '' };
    for (const f of Array.from(files)) this.editsService.addReference(t.job, f.name, source);
  }

  removeReference(id: string) {
    const t = this.target();
    if (t) this.editsService.removeReference(t.job, id);
  }

  close() {
    this.closed.emit();
  }
}
