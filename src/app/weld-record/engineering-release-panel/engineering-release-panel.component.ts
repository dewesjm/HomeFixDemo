/* Shown on a joint's Engineering Hold step (signoff panel) in place of Signoff: the open deviations,
   then Engineering's comments and the step the routing is set to. Signoff releases the hold
   (DeviationService.disposition) and the joint carries on from that step. Joints on hold are listed
   under Pipe Welding's Engineering role. */
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideCheck } from '@lucide/angular';

import { Job } from '../../data/jobs';
import { isEngineeringHoldId } from '../../data/welding-step-ids';
import { WorkflowStore } from '../services/workflow-store.service';
import { DeviationService } from '../services/deviation.service';
import { ToastService } from '../../shared/toast.service';
import { ConfirmService } from '../../shared/confirm.service';
import { AppDateTimePipe } from '../../shared/date-format';

@Component({
  selector: 'app-engineering-release-panel',
  standalone: true,
  imports: [FormsModule, AppDateTimePipe, LucideCheck],
  templateUrl: './engineering-release-panel.component.html',
})
export class EngineeringReleasePanelComponent {
  job = input.required<Job>();
  /* the hold was signed: the page goes back to its list, as after any signoff */
  signedOff = output<void>();

  private store = inject(WorkflowStore);
  private deviationService = inject(DeviationService);
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);

  private wf = computed(() => this.store.workflowFor(this.job())());
  open = computed(() => this.deviationService.openDeviations(this.wf()));

  /* any step on the joint except the holds themselves */
  steps = computed(() => this.wf().stages.filter(s => !isEngineeringHoldId(s.id))
    .map(s => ({ id: s.id, label: s.label, signed: s.signed })));

  comments = signal('');
  /* empty = where the joint would go next: the first required step not yet signed */
  private picked = signal('');
  routeTo = computed(() => this.picked()
    || this.wf().stages.find(s => s.required && !s.signed && !isEngineeringHoldId(s.id))?.id || '');
  tried = signal(false);

  pick(id: string) { this.picked.set(id); }

  signoff() {
    this.tried.set(true);
    if (!this.comments().trim() || !this.routeTo()) return;
    const label = this.steps().find(s => s.id === this.routeTo())?.label ?? '';
    const comments = this.comments().trim(), target = this.routeTo();
    /* same attestation + YubiKey PIN as any other signoff */
    this.confirm.confirm({
      header: 'Confirm sign-off',
      message: 'The person designated to sign for an action verifies, based on personal observation or certified records, and certifies his signature that the action has actually been performed in accordance with the specified requirements',
      acceptLabel: 'Continue',
      rejectLabel: 'Cancel',
      securityKey: true,
      accept: () => {
        this.deviationService.disposition(this.job(), comments, target);
        this.messages.add({ severity: 'success', summary: 'Joint Signoff Complete', detail: `Engineering Hold, routing set to ${label}` });
        this.signedOff.emit();
      },
    });
  }
}
