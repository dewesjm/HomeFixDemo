import { ViewerService } from '../access-logic/viewer.service';
/* The History table: one row per History entry, expandable to the fields recorded, with Deprogress
   and Correct. Used by the History screen (every joint) and Records Review (one joint). The parent
   owns the HistoryTableState (rows, search, paging, expanded rows); this owns the row actions. */
import { Component, computed, forwardRef, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { LucideRotateCcw, LucideArrowUpRight, LucideChevronRight, LucideChevronDown, LucidePencil } from '@lucide/angular';

import { SortHeaderComponent } from '../../shared/sort-header.component';
import { ConfirmService } from '../../shared/confirm.service';
import { AppDateTimePipe } from '../../shared/date-format';
import { JOINT_TYPES, JOINT_TYPE_LABELS } from '../../data/jobs';
import { HistoryRow, correctableKeys, deprogressableKey, historyRowHasDetail, historyRows } from './rules/history-rows';
import { getTemplates } from '../routing-logic/routing-settings-rules';
import { WorkflowStore } from '../services/workflow-store.service';
import { CorrectStageDialogComponent, CorrectTarget } from './correct-stage-dialog.component';
import { HistoryTableState } from './history-table-state';
import { findJointById, jointRoute } from '../joint-link-logic/joint-route';
import { isSold } from '../routing-logic/current-routing';

@Component({
  selector: 'app-history-table',
  standalone: true,
  /* forwardRef: Correct window -> sign-off form -> Signoff History -> History table -> Correct window import each other */
  imports: [AppDateTimePipe, NgTemplateOutlet, SortHeaderComponent, forwardRef(() => CorrectStageDialogComponent),
    LucideRotateCcw, LucideArrowUpRight, LucideChevronRight, LucideChevronDown, LucidePencil],
  /* the History screen's table area: scrolls sideways, sits directly above the pager (.table-page-wrap > .flex-1) */
  host: { class: 'block overflow-x-auto min-w-0 flex-1' },
  templateUrl: './history-table.component.html'
})
export class HistoryTableComponent {
  private store = inject(WorkflowStore);
  private router = inject(Router);
  private confirmSvc = inject(ConfirmService);
  private jobFor = (r: Pick<HistoryRow, 'jointType' | 'jobId'>) => findJointById(r.jointType, r.jobId);

  readonly viewer = inject(ViewerService);
  table = input.required<HistoryTableState>();
  hasDetail = historyRowHasDetail;
  /* the Joint Type column's choices */
  readonly jointTypeOptions = JOINT_TYPES.map(t => ({ label: JOINT_TYPE_LABELS[t], value: JOINT_TYPE_LABELS[t] }));
  /* one joint's history: leaves out the Joint Type, XREFID, Hull, Drawing, Joint and Order columns and the open-joint button */
  oneJoint = input(false);
  /* false: leaves out the Deprogress and Correct columns (Signoff History inside the Correct window) */
  actions = input(true);
  emptyText = input('No activity matches your filters. Each sign-off records every editable field and its value at that moment.');
  /* Deprogress confirmed with a reason; the parent carries it out */
  deprogress = output<{ row: HistoryRow; reason: string }>();

  /* canonical stage order (Routing Settings order of the rows' joint types), so the routing
     filter reads like the actual workflow sequence instead of alphabetically; anything not a
     real stage (e.g. 'All stages complete') sorts to the end */
  private routingOrder = computed(() => {
    const order = new Map<string, number>();
    const types = new Set(this.table().rows().map(r => r.jointType));
    let i = 0;
    for (const s of JOINT_TYPES.filter(t => types.has(t)).flatMap(t => getTemplates(t))) {
      const label = s.displayName || s.label;
      if (!order.has(label)) order.set(label, i++);
    }
    return order;
  });

  /* distinct routing values among the table's rows, for the Routing column's multiselect */
  typeOptions = computed(() => {
    const order = this.routingOrder();
    return [...new Set(this.table().rows().map(r => r.routing))]
      .sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity) || a.localeCompare(b))
      .map(s => ({ label: s, value: s }));
  });

  /* rows offering Deprogress / Correct, worked out from each joint's whole History (not the filtered rows) */
  private actionKeys = computed(() => {
    const deprogress = new Set<string>();
    const sold = new Set<string>();
    const correct = new Map<string, boolean>(); /* row key -> the viewer may correct it */
    const joints = new Map(this.table().rows().map(r => [`${r.jointType}|${r.jobId}`, r]));
    for (const r of joints.values()) {
      const job = this.jobFor(r);
      if (!job) continue;
      const wf = this.store.workflowFor(job)();
      const rows = historyRows(wf, job);
      const d = deprogressableKey(wf, rows);
      if (d) deprogress.add(d);
      if (d && isSold(wf.stages)) sold.add(d);
      for (const k of correctableKeys(wf, rows)) {
        const stage = wf.stages.find(s => s.id === rows.find(row => row.key === k)?.stageId);
        correct.set(k, !!stage && this.viewer.canCorrect(stage));
      }
    }
    return { deprogress, sold, correct };
  });

  isDeprogressable(r: HistoryRow): boolean {
    return (this.viewer.canDeprogressAny(r.jointType) || this.viewer.showRestrictedWorkflowActions()) && this.actionKeys().deprogress.has(r.key);
  }

  /* Deprogress or, on a Sold joint, Deprogress Sold (Admin > Groups) */
  canDeprogress(r: HistoryRow): boolean {
    return this.viewer.canDeprogress(r.jointType, this.actionKeys().sold.has(r.key));
  }

  /* shown when the viewer may correct it; greyed out for groups with restriction messages */
  isCorrectable(r: HistoryRow): boolean {
    const allowed = this.actionKeys().correct.get(r.key);
    return allowed === true || (allowed === false && this.viewer.showRestrictedWorkflowActions());
  }

  canCorrect(r: HistoryRow): boolean {
    return this.actionKeys().correct.get(r.key) === true;
  }

  confirmDeprogress(row: HistoryRow) {
    if (!this.canDeprogress(row)) return;
    this.confirmSvc.confirm({
      header: 'Deprogress',
      message: 'This reverses the job\'s most recent sign-off. Enter a reason for the record.',
      acceptLabel: 'Deprogress',
      textInput: { label: 'Reason for deprogress', placeholder: 'Reason for deprogress…' },
      accept: (reason) => { if (reason?.trim()) this.deprogress.emit({ row, reason: reason.trim() }); }
    });
  }

  correctTarget = signal<CorrectTarget | null>(null);

  openCorrect(r: HistoryRow) {
    const job = this.jobFor(r);
    if (this.canCorrect(r) && job && r.stageId) this.correctTarget.set({ job, stageId: r.stageId });
  }

  closeCorrect() {
    this.correctTarget.set(null);
  }

  openDetails(r: HistoryRow) {
    const job = this.jobFor(r);
    if (job) this.router.navigate(jointRoute(job, r.jointType), { queryParams: { from: 'history' } });
  }
}
