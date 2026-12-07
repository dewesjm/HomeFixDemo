import { ViewerService } from '../access-logic/viewer.service';
//This is the job details page

/* The joint page: page state, wiring to the sign-off panel, and signing. A value changing on the
   sign-off form is SignoffFormEditsService, its red field messages SignoffFormErrorsService, the
   override state JointOverridesService; the form rules live in rules/. */
import { FormField } from '../catalogs/field-catalog';
import { Component, HostListener, computed, inject, signal, OnDestroy } from '@angular/core';
import { LucideHistory } from '@lucide/angular';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmService } from '../../shared/confirm.service';
import { RoutingPanelComponent } from '../routing-panel/routing-panel.component';
import { JointDetailsPanelComponent } from '../joint-details-panel/joint-details-panel.component';
import { StructuralJointDetailsPanelComponent } from '../structural-joint-details-panel/structural-joint-details-panel.component';
import { FabricationPanelComponent } from '../fabrication-panel/fabrication-panel.component';
import { SignoffPanelComponent } from '../signoff-panel/signoff-panel.component';
import { SignoffContext } from '../signoff-panel/signoff-context';
import { DeviationAcceptDialogComponent, DeviationAcceptRequest } from '../deviation-dialog/deviation-accept-dialog.component';
import { JointOverridesService } from './joint-overrides.service';
import { SignoffFormEditsService } from '../signoff-validation-logic/signoff-form-edits.service';
import { SignoffFormErrorsService } from '../signoff-validation-logic/signoff-form-errors.service';

import { Job } from '../../data/jobs';
import { DetailsJointType, SEARCH_PAGE, findJointByRoute, jointHistoryRoute } from '../joint-link-logic/joint-route';
import { JointRoutingWritesService } from '../joint-service/joint-routing-writes.service';
import { SignoffService } from '../services/signoff.service';
import { ReferenceService } from '../services/reference.service';
import { JointRecordEditsService } from '../joint-service/joint-record-edits.service';
import { qualCheckLocked } from '../qualifications-logic/qual-check-lock';
import { DeviationService } from '../services/deviation.service';
import { WeldAssignmentService } from '../services/weld-assignment.service';
import { WorkflowStore } from '../services/workflow-store.service';
import { WorkflowStage, STAGE_RESULT_OPTIONS } from '../model/workflow-types';
import { SignoffInput } from '../model/history';
import {
  isStageLocked,
  currentRoutingLabel,
  activeStageId,
  allRequiredSigned,
  fabricationEditable,
} from '../routing-logic/current-routing';
import { routingPanelSteps } from '../routing-panel/rules/routing-panel-steps';
import { FabricationField } from '../fabrication-logic/fabrication-fields';
import { snapshotInputs } from '../signoff-forms-logic/stage-display';
import { drawnFieldRule, shownInspecting, visibleSignoffFields, withoutHiddenAnswers } from '../signoff-forms-logic/shown-fields';
import { formReader } from '../signoff-forms-logic/condition-context';
import { HistoryRow, historyRows } from '../history-page/rules/history-rows';
import { inspectionTypeRequired } from '../signoff-forms-logic/stage-rules';
import { discardUnsignedEdits } from '../routing-logic/route-changes';
import { isEngineeringHoldId } from '../../data/welding-step-ids';
import { closesJoint } from '../routing-logic/current-routing';
import { featureToggles } from '../../data/feature-toggles';
import { formatDate } from '../../shared/date-format';
import { fabricationErrors, fabricationFieldRequired, fabricationFieldsShown } from '../fabrication-logic/fabrication-form';
import { StageFormContext, visibleStageFields } from '../signoff-validation-logic/stage-form';
import { FABRICATION_PROBLEM, SignContext, generalSignProblems, stageFieldErrors } from '../signoff-validation-logic/sign-validation';
import { routePreviewLabel } from '../routing-logic/routing-preview/route-preview';
import { LoadedJoint, captureLoaded, hasUnsavedEdits, rebaselineAfterSignoff } from './rules/unsaved-edits';

@Component({
  selector: 'app-joint-page',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RoutingPanelComponent, JointDetailsPanelComponent, StructuralJointDetailsPanelComponent, FabricationPanelComponent, SignoffPanelComponent,
    DeviationAcceptDialogComponent, LucideHistory
  ],
  providers: [JointOverridesService, SignoffFormEditsService, SignoffFormErrorsService],
  templateUrl: './joint-page.component.html'
})
export class JointPageComponent implements OnDestroy {
  readonly viewer = inject(ViewerService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private store = inject(WorkflowStore);
  private routingWrites = inject(JointRoutingWritesService);
  private signoffService = inject(SignoffService);
  private referenceService = inject(ReferenceService);
  private recordEdits = inject(JointRecordEditsService);
  private deviationService = inject(DeviationService);
  private weldAssignment = inject(WeldAssignmentService);
  private confirm = inject(ConfirmService);
  private overrides = inject(JointOverridesService);
  private formEdits = inject(SignoffFormEditsService);
  private formErrors = inject(SignoffFormErrorsService);

  /* pipe or structural, from the route the page was opened on */
  protected readonly jointType: DetailsJointType = this.route.snapshot.data?.['jointType'] ?? 'pipe';
  job: Job | undefined = findJointByRoute(this.route.snapshot.paramMap.get('hull'), this.route.snapshot.paramMap.get('drawing'), this.route.snapshot.paramMap.get('joint'), this.jointType);
  wf = this.job ? this.store.workflowFor(this.job) : null;

  /* snapshot of state as loaded, so unsigned/unsaved edits (Fab data, stage inputs, sign-off
     fields, Type choice) can be discarded when the user leaves without signing */
  private readonly loadSnapshot = this.wf ? this.assignAndSnapshot() : null;

  constructor() {
    if (this.job && this.wf && this.loadSnapshot) {
      const wf = this.wf;
      this.overrides.init({ job: this.job, wf: () => wf(), loaded: this.loadSnapshot, visibleFields: s => this.visibleFields(s) });
      this.formEdits.init({ job: this.job, wf });
      this.formErrors.init({ job: this.job, wf: () => wf() });
      /* nothing typed is saved until it is signed: the saved copy always has this visit's unsigned edits taken out */
      const snapshot = this.loadSnapshot;
      this.store.setSaveFilter(this.job, w => discardUnsignedEdits(w, snapshot));
    }
  }

  /* the routing is recalculated from the current settings, and EWACC's values go on, before the snapshot,
     so neither is an unsaved edit */
  private assignAndSnapshot(): LoadedJoint {
    if (this.job) this.store.refreshRouting(this.job);
    if (this.job) this.weldAssignment.applyAll(this.job);
    return captureLoaded(this.wf!());
  }

  /* the leave-page guard: false when something typed this visit would be lost */
  canDeactivate(): boolean {
    if (!this.wf || !this.loadSnapshot) return true;
    return !this.overrides.hasReported() && !hasUnsavedEdits(this.wf(), this.loadSnapshot, s => this.overrides.engineeringEdits(s));
  }

  /* reloading or closing the tab with unsigned edits: the browser's own leave-page warning (its wording
     can't be changed). Unsigned edits are never saved, so going ahead loses them. */
  @HostListener('window:beforeunload', ['$event'])
  warnBeforeUnload(event: BeforeUnloadEvent) {
    if (this.canDeactivate()) return;
    event.preventDefault();
    event.returnValue = '';   /* older browsers show the warning only when this is set */
  }

  /* Discard any unsigned/unsaved Fab and sign-off edits made this visit, so re-entering the
     joint later doesn't hold onto data that was never signed off. */
  ngOnDestroy() {
    if (!this.job || !this.wf || !this.loadSnapshot) return;
    const snapshot = this.loadSnapshot;
    const pending = this.overrides.pendingEngineering(this.wf().stages);
    this.store.setSaveFilter(this.job, null);
    this.wf.update(wf => discardUnsignedEdits(wf, snapshot));
    /* engineering doesn't sign: its override is kept, not discarded */
    for (const p of pending) this.overrides.recordEngineering(p.stage, p.values);
  }

  /* ── Page state ── */

  /* the Routing panel's steps (routing-panel/rules/routing-panel-steps.ts) */
  routingModel = computed<{ label: string; disabled: boolean; stageIndex: number }[]>(() =>
    this.wf ? routingPanelSteps(this.wf().stages).map(s => ({ ...s, disabled: this.locked(s.stageIndex) })) : []);
  /* which stage's sign-off shows; defaults to active */
  selectedRouting = signal<number>(this.indexOfActive());

  currentRouting = computed(() => (this.wf ? currentRoutingLabel(this.wf().stages) : ''));
  /* done when all required stages signed */
  jobComplete = computed(() => (this.wf ? allRequiredSigned(this.wf().stages) : false));
  soldSigned = computed(() => !!this.wf?.().stages.some(s => closesJoint(s.id) && s.signed));
  /* fabrication fields locked unless the current step has Fabrication editable (Admin > Routing Settings) */
  fabLocked = computed(() => !this.viewer.canEditFabrication(this.jointType) || !!this.wf && !!this.job && !fabricationEditable(this.wf().stages));
  /* id of stage awaiting sign-off, null when done */
  activeStage = computed(() => (this.wf ? activeStageId(this.wf().stages) : null));
  rejectedCount = computed(() =>
    this.wf ? this.wf().stages.filter(s => s.signed && s.result === 'unsat').length : 0);

  /* the joint's History rows, as the History screen shows them (Records Review) */
  history = computed<HistoryRow[]>(() => (this.wf ? historyRows(this.wf(), this.job) : []));

  /* first unsigned required stage, or last when done */
  private indexOfActive(): number {
    if (!this.wf) return 0;
    const stages = this.wf().stages;
    const idx = stages.findIndex(s => s.id === activeStageId(stages));
    return idx === -1 ? Math.max(0, stages.length - 1) : idx;
  }

  private fab(): Record<string, string> {
    return this.wf ? this.wf().fabricationData : {};
  }

  /* ── Fabrication panel ── */

  /* rebuilt each read so Location options stay fresh */
  fabFields = computed(() => fabricationFieldsShown(this.job, this.fab()));
  fabErrors = computed(() => (this.wf ? fabricationErrors(this.job, this.fab()) : {}));
  fabFieldRequired = (f: FabricationField): boolean => !!this.wf && fabricationFieldRequired(f, this.fab());

  fabInputBlur(key: string, value: string) {
    if (!this.fabLocked() && this.job && this.wf && value !== (this.fab()[key] ?? '')) {
      const { hull, drawing, joint } = this.job;
      this.recordEdits.setFabricationData({ hull, drawing, joint }, key, value);
    }
  }
  fabSelectChange(key: string, value: string | null) {
    this.fabInputBlur(key, value ?? '');
  }

  /* ── What can be edited ── */

  /* locked until prior required stages signed */
  locked(i: number): boolean {
    return this.wf ? isStageLocked(this.wf().stages, i) : true;
  }
  /* sign-off editable only on the active stage */
  editable(stage: WorkflowStage): boolean {
    return this.canSign(stage) && stage.required && !stage.signed && stage.id === this.activeStage() && !this.soldSigned() && !this.heldAt(stage);
  }
  /* inputs editable on active or unlocked optional stage; someone who can't sign it but may enter
     engineering values gets only those (definition-field.component). A failed Qualification Check
     locks them (the Type stays pickable, canChooseType). */
  inputsEditable(stage: WorkflowStage, i: number): boolean {
    return (this.canSign(stage) || this.canEnterEngineering(stage)) && this.canSelectType(stage, i) && !this.qualLocked(stage);
  }

  qualLocked(stage: WorkflowStage): boolean {
    return !!this.wf && qualCheckLocked(stage, this.job, this.wf().stages, this.fab());
  }

  /* an unsigned welding routing the external system sent nothing for, and a viewer who may type its
     engineering values without signing it */
  private canEnterEngineering(stage: WorkflowStage): boolean {
    return !!stage.engineeringEntry && this.viewer.canEnterEngineeringValues(this.jointType);
  }

  private canSelectType(stage: WorkflowStage, i: number): boolean {
    return !stage.signed && !this.locked(i) && !this.soldSigned() && !this.heldAt(stage);
  }

  private canSign(stage: WorkflowStage): boolean {
    return this.viewer.canSignRouting(stage, stage.signoffType);
  }

  /* ── Engineering Hold ── */

  /* the acceptance screen Signoff opens when the stage has deviations */
  deviationRequest = signal<(DeviationAcceptRequest & { stage: WorkflowStage }) | null>(null);

  private openDeviations = computed(() => (this.wf ? this.deviationService.openDeviations(this.wf()) : []));
  holdNote = computed(() => {
    const d = this.openDeviations()[0];
    const hold = this.wf?.().stages.find(s => s.id === this.activeStage() && isEngineeringHoldId(s.id));
    if (!d && hold?.inputs['holdReason']) {
      return `On Engineering Hold: ${hold.inputs['holdReason']}. No later routing can be signed until Engineering sets the routing on Engineering Hold.`;
    }
    if (!d) return '';
    const when = formatDate(d.when);
    return `On Engineering Hold: a deviation was accepted at ${d.stageLabel} on ${when}. No later routing can be signed until Engineering sets the routing on Engineering Hold.`;
  });
  /* an open deviation holds every step except the one it was accepted on, which can still be re-signed after a deprogress */
  private heldAt(stage: WorkflowStage): boolean {
    const open = this.openDeviations();
    return open.length > 0 && !open.some(d => d.stageId === stage.id);
  }

  acceptDeviations(reason: string) {
    const req = this.deviationRequest();
    this.deviationRequest.set(null);
    if (!req || !this.job || !this.editable(req.stage)) return;
    this.deviationService.record(this.job, req.stage.id, req.items, reason);
    this.overrides.recordOverrides(req.stage);
    this.sign(req.stage.id, this.signoffSnapshot(req.stage), true);
    /* no 5X auto-sign: the joint is now on Engineering Hold */
    this.router.navigate([this.backDestination()]);
  }

  /* ── The sign-off panel ── */

  signoffCtx = computed<SignoffContext | null>(() => {
    if (this.viewer.isViewOnly() || !this.job || !this.wf) return null;
    const w = this.wf();
    const job = this.job;
    const ov = this.overrides;
    const edits = this.formEdits;
    const errors = this.formErrors;
    return {
      job,
      wf: () => ({ stages: w.stages, fabricationData: w.fabricationData }),
      history: () => this.history(),
      references: () => this.wf?.().references ?? [],
      selectedRouting: () => this.selectedRouting(),
      jobComplete: () => this.jobComplete(),
      rejectedCount: () => this.rejectedCount(),
      resultOptions: STAGE_RESULT_OPTIONS,
      correcting: false,
      fixed: () => false,
      canSign: (s) => this.canSign(s),
      canSignType: (s, type) => this.viewer.canSignRouting(s, type),
      showRestrictedWorkflowActions: () => this.viewer.showRestrictedWorkflowActions(),
      canChooseType: (s, type) => this.canSelectType(s, this.selectedRouting()) && this.viewer.canSignRouting(s, type),
      canEditReferences: () => this.viewer.canEditReferences(this.jointType),
      canUseForemanOverride: () => this.viewer.canUseForemanOverride(this.jointType),
      canReleaseEngineeringHold: () => this.viewer.canReleaseEngineeringHold(this.jointType),
      canEnterEngineeringValues: () => this.viewer.canEnterEngineeringValues(this.jointType),
      engineeringEntryOnly: (s) => !this.canSign(s) && this.canEnterEngineering(s),
      editable: (s) => this.editable(s),
      inputsEditable: (s, i) => this.inputsEditable(s, i),
      qualLocked: (s) => this.qualLocked(s),
      visibleFields: (s) => this.visibleFields(s),
      visibleSignoffFields: (s) => this.visibleSignoffFields(s),
      fieldError: (sid, fk) => errors.fieldError(sid, fk),
      clearFieldError: (sid, fk) => errors.clearFieldError(sid, fk),
      inspectionTypeRequired: (s) => inspectionTypeRequired(s),
      routePreviewLabel: (s) => this.routePreviewLabel(s),
      holdNote: () => this.holdNote(),
      leaveAfterSignoff: () => this.router.navigate([this.backDestination()]),
      fieldWarning: (s, k) => ov.fieldWarning(s, k),
      reportedDeviations: (s) => ov.reported()[s.id] ?? [],
      foremanOverride: (s) => ov.foremanOverride(s),
      engineeringOverrideAvailable: (s) =>
        (this.viewer.canEnterEngineeringValues(this.jointType) || this.viewer.showRestrictedWorkflowActions()) && ov.engineeringOverrideAvailable(s),
      engineeringOverride: (s) => {
        if (this.viewer.canEnterEngineeringValues(this.jointType)) ov.engineeringOverrideClick(s);
      },
      removeForemanOverride: (s, i) => ov.removeForemanOverride(s, i),
      engineeringLocked: (s, k) => ov.engineeringLocked(s, k),
      offListUnlocked: (s) => ov.offListUnlocked(s),
      stageInputBlur: (s, f, v) => edits.stageInputBlur(s, f, v),
      stageSelectChange: (s, f, v) => edits.stageSelectChange(s, f, v),
      blurSignoffField: (s, f, v) => edits.setSignoffInput(s, f, v),
      signoffSelectChange: (s, f, v) => edits.setSignoffInput(s, f, v ?? ''),
      signoffCheckboxChange: (s, f, c) => edits.setSignoffInput(s, f, c ? 'yes' : '', false),
      toggleAffectedItem: (s, item, e) => edits.toggleAffectedItem(s, item, e),
      onConsumableInsertChange: (s, v) => edits.onConsumableInsertChange(s, v),
      setType: (s, v) => {
        if (this.canSelectType(s, this.selectedRouting()) && this.viewer.canSignRouting(s, v)) edits.setType(s, v);
      },
      setStageResult: (s, r) => edits.setStageResult(s, r),
      signStage: (s) => this.signStage(s),
      signBlockers: (s) => this.signBlockers(s),
      deprogress: (reason) => this.deprogress(reason),
      addReferences: (files) => this.addReferences(files),
      removeReference: (id) => this.removeReference(id),
    };
  });

  private formCtx(stage: WorkflowStage): StageFormContext {
    return { job: this.job, stages: this.wf?.().stages ?? [], offListUnlocked: this.overrides.offListUnlocked(stage), fab: this.fab() };
  }

  visibleFields(stage: WorkflowStage): FormField[] {
    return visibleStageFields(stage, this.formCtx(stage));
  }

  visibleSignoffFields(stage: WorkflowStage): FormField[] {
    return visibleSignoffFields(stage, this.job, this.fab(), this.wf ? this.wf().stages : []);
  }

  /* ── Routing preview ── */

  /* the demo routing preview under the Signoff button (route-preview.ts) */
  private routingPreviewOn = featureToggles().routingPreview;
  routePreviewLabel(stage: WorkflowStage): string {
    if (!this.routingPreviewOn || !this.job || !this.wf) return '';
    const wf = this.wf();
    const job = this.job;
    const hold = () => this.overrides.stageDeviations(stage).length > 0;
    return routePreviewLabel(job, wf.stages, stage, this.activeStage(),
      result => this.signoffService.previewSignoff(wf, job, stage.id, result, hold()), wf.fabricationData);
  }

  /* ── Validation ── */

  private signCtx(stage: WorkflowStage): SignContext {
    return { job: this.job, fab: this.fab(), fabErrors: this.fabErrors(), visibleFields: this.visibleFields(stage), stages: this.wf?.().stages, referenceCount: this.wf?.().references?.length ?? 0 };
  }

  /* what stops this stage being signed that has no field on its sign-off form */
  private generalBlockers(stage: WorkflowStage): string[] {
    if (!this.editable(stage)) return ['Earlier routing must be signed off first'];
    return generalSignProblems(stage, this.signCtx(stage));
  }

  /* the lines beside Signoff: shown once Signoff has been pressed on the stage, live until fixed */
  signBlockers(stage: WorkflowStage): string[] {
    return this.formErrors.signAttempted(stage.id) ? this.generalBlockers(stage) : [];
  }

  /* ── Signing ── */

  /* What History records for a sign-off: every editable field the user was shown, with its value right now
     (blanks included). Read from the live workflow, since the stage object a click handler holds can be stale. */
  private signoffSnapshot(stage: WorkflowStage): SignoffInput[] {
    const stages = this.wf?.().stages ?? [];
    const live = stages.find(s => s.id === stage.id) ?? stage;
    const st = withoutHiddenAnswers(live, this.job, stages, this.fab());
    const out = snapshotInputs(st, this.visibleFields(live), this.visibleSignoffFields(live), shownInspecting(live, this.job, stages, this.fab()));
    if (this.job && drawnFieldRule(live, formReader(live, this.job, stages, this.fab()), 'affectedItem').shown) {
      const names = (st.inputs['affectedItems'] ?? '').split(',').filter(Boolean).map(k => this.job![k as 'joiningItem' | 'joinToItem']);
      out.push({ label: 'Affected Item', value: names.join(', ') });
    }
    return out;
  }

  signStage(stage: WorkflowStage) {
    if (!this.job || (!this.canSign(stage) && stage.inspectionType) || this.heldAt(stage)) return;
    /* every problem shows: red on its field, or a line beside Signoff */
    const general = this.generalBlockers(stage);
    if (this.formErrors.showSigningErrors(stage.id, stageFieldErrors(stage, this.signCtx(stage)), general.length > 0,
      general.includes(FABRICATION_PROBLEM))) return;
    const problem = this.wf && this.signoffService.previewSignoff(this.wf(), this.job, stage.id).blocked;
    if (problem) {
      this.signoffService.signStage(this.job, stage.id);
      return;
    }
    const st = this.wf?.().stages.find(s => s.id === stage.id) ?? stage;
    const deviations = this.overrides.stageDeviations(st);
    if (deviations.length) {
      this.deviationRequest.set({ stage: st, stageLabel: st.label, items: deviations });
      return;
    }
    this.confirm.confirm({
      header: 'Confirm sign-off',
      message: `By signing, I certify that all recorded values are accurate and the work has been performed in accordance with applicable standards.`,
      acceptLabel: 'Continue',
      rejectLabel: 'Cancel',
      securityKey: true,
      accept: () => {
        const live = this.wf?.().stages.find(s => s.id === st.id);
        if (!live || live.signoffType !== st.signoffType || !this.editable(live)) return;
        this.overrides.recordOverrides(st);
        if (this.sign(stage.id, this.signoffSnapshot(stage))) this.router.navigate([this.backDestination()]);
      }
    });
  }

  /* signs, then counts what the sign-off changed (a route-back, a Cut) as loaded, so the leave guard doesn't call it unsaved */
  private sign(stageId: string, inputs: SignoffInput[], engineeringHold = false) {
    if (!this.job || !this.wf) return;
    const before = this.wf();
    if (!this.signoffService.signStage(this.job, stageId, inputs, engineeringHold)) return false;
    if (this.loadSnapshot) rebaselineAfterSignoff(this.loadSnapshot, before, this.wf());
    return true;
  }

  /* Records Review's Deprogress: undoes the latest sign-off, which the leave guard counts as loaded
     (as after signing), and shows the step the joint is now at */
  private deprogress(reason: string) {
    if (!this.job || !this.wf) return;
    const before = this.wf();
    if (!this.routingWrites.deprogress(this.job, reason).ok) return;
    if (this.loadSnapshot) rebaselineAfterSignoff(this.loadSnapshot, before, this.wf());
    this.selectedRouting.set(this.indexOfActive());
  }

  /* ── References and navigation ── */

  addReferences(files: FileList) {
    if (!this.canEditReferences() || !this.job) return;
    for (const f of Array.from(files)) this.referenceService.addReference(this.job, f.name);
  }
  removeReference(id: string) {
    if (this.canEditReferences() && this.job) this.referenceService.removeReference(this.job, id);
  }

  private canEditReferences(): boolean {
    const stage = this.wf?.().stages[this.selectedRouting()];
    return this.viewer.canEditReferences(this.jointType) || (!!stage && this.editable(stage));
  }

  /* where "Back" /post-signoff navigation returns to, based on how this screen was opened */
  private backDestination(): string {
    const from = this.route.snapshot.queryParamMap.get('from');
    if (from === 'assignments') return '/assignments';
    if (from === 'history' && this.viewer.canViewHistoryPage()) return '/history';
    return SEARCH_PAGE[this.jointType];
  }

  /* History filtered to this joint, as the search pages' History button opens it */
  openHistory(job: Job) {
    this.router.navigate(jointHistoryRoute(job));
  }

  back() {
    this.router.navigate([this.backDestination()]);
  }
}
