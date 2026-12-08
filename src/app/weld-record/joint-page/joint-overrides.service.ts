/* The joint page's overrides for one visit: Foreman Override entries, the engineering override
   reason given on a step, and the deviations a sign-off would accept. Provided by JointPageComponent,
   so this state lives exactly as long as the page. */
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { FormField } from '../catalogs/field-catalog';
import { Injectable, inject, signal } from '@angular/core';
import { Job } from '../../data/jobs';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { DeviationItem } from '../model/deviation';
import { ACTUAL_REQUIREMENT, ENGINEERING_ENTRY_KEYS } from '../signoff-forms-logic/weld-fields';
import { displayValue } from '../signoff-forms-logic/stage-display';
import { procedurePair } from '../signoff-forms-logic/procedure-fields';
import { detectDeviations, isActualOutOfRange, BaseMetals } from '../deviation-logic/deviations';
import { deviationsOn } from '../deviation-logic/deviations-switch';
import { conditionRequirements, heldQuals } from '../qualifications-logic/qual-conditions';
import { ConfirmService } from '../../shared/confirm.service';
import { ForemanOverrideService } from '../services/foreman-override.service';
import { WeldAssignmentService } from '../services/weld-assignment.service';
import { EngineeringOverrideService } from '../services/engineering-override.service';

/* what the page hands over: its joint, live workflow, the state as loaded, and its visible fields */
interface JointOverridesSource {
  job: Job;
  wf: () => JobWorkflow;
  loaded: { stages: Record<string, WorkflowStage> };
  visibleFields: (stage: WorkflowStage) => FormField[];
}

@Injectable()
export class JointOverridesService {
  private confirm = inject(ConfirmService);
  private foremanOverrideService = inject(ForemanOverrideService);
  private weldAssignment = inject(WeldAssignmentService);
  private engineeringOverrideService = inject(EngineeringOverrideService);

  private src: JointOverridesSource | null = null;

  init(src: JointOverridesSource) { this.src = src; }

  /* Foreman Override entries typed on each unsigned stage, keyed by stage id. Like any other
     unsigned input they're dropped when leaving the joint; signing records them. */
  reported = signal<Record<string, string[]>>({});

  /* reason given on each unsigned engineeringEntry step this visit, keyed by stage id: asked on the
     first value set (or by the Engineering Override button) and recorded against every value set */
  engineeringReason = signal<Record<string, string>>({});

  /* ── Foreman Override ── */

  /* a Foreman Override lets the fields EWACC fills (GWP, WTN, Filler Metal Type/Size) be picked from
     the full lists instead of EWACC's values */
  offListUnlocked(stage: WorkflowStage): boolean {
    return (this.reported()[stage.id] ?? []).length > 0;
  }

  hasReported(): boolean {
    return Object.values(this.reported()).some(r => r.length);
  }

  foremanOverride(stage: WorkflowStage) {
    this.confirm.confirm({
      header: `Foreman Override - ${stage.label}`,
      message: 'Describe the deviation and why it is necessary',
      textInput: { label: 'What is being overridden', placeholder: 'e.g. preheat applied with a different method' },
      acceptLabel: 'Override',
      accept: (text) => {
        const t = (text ?? '').trim();
        if (t) this.reported.update(r => ({ ...r, [stage.id]: [...(r[stage.id] ?? []), t] }));
      },
    });
  }

  removeForemanOverride(stage: WorkflowStage, index: number) {
    this.reported.update(r => ({ ...r, [stage.id]: (r[stage.id] ?? []).filter((_, i) => i !== index) }));
    if (this.offListUnlocked(stage) || !this.src) return;
    /* last override removed: back to EWACC's values */
    this.weldAssignment.apply(this.src.job, stage.id);
  }

  fieldWarning(stage: WorkflowStage, key: string): string {
    /* with deviations off, out of range is the field's Check error instead */
    if (deviationsOn() && isActualOutOfRange(stage, key)) return 'Out of Range';
    if (stage.inputs[key] && this.mayBeOffList(stage, key) && this.isOffList(stage, key)) {
      return 'Foreman override';
    }
    return '';
  }

  /* ── Deviations ── */

  private baseMetals(): BaseMetals | undefined {
    const job = this.src?.job;
    return job ? { type1: job.materialType1 ?? '', type2: job.materialType2 ?? '' } : undefined;
  }

  private detect(stage: WorkflowStage, visibleKeys: ReadonlySet<string>): DeviationItem[] {
    return detectDeviations(stage, visibleKeys, heldQuals(), this.baseMetals(), conditionRequirements(this.src?.job, stage, this.src?.wf().fabricationData, this.src?.wf().stages));
  }

  /* the fields an off-list deviation can be on: the GWP, and the fields Filtered by the WTN */
  private mayBeOffList(stage: WorkflowStage, key: string): boolean {
    const { gwpField, wtnField } = procedurePair(stage);
    return key === gwpField?.key || (!!wtnField && formInputFields(stage).some(f => f.key === key && f.filteredBy === wtnField.key));
  }

  private isOffList(stage: WorkflowStage, key: string): boolean {
    const f = formInputFields(stage).find(ff => ff.key === key);
    return !!f && this.detect(stage, new Set([key])).some(d => d.kind === 'off-list' && d.label === f.label);
  }

  private visibleKeys(stage: WorkflowStage): Set<string> {
    return new Set((this.src?.visibleFields(stage) ?? []).map(f => f.key));
  }

  /* detected deviations, for the acceptance screen; none while deviations are switched off
     (Admin > Feature Toggles). Off-list GWP/filler picked under a Foreman Override belong to the override
     instead (no hold), see stageOverrideOffList. */
  stageDeviations(stage: WorkflowStage): DeviationItem[] {
    if (!deviationsOn()) return [];
    const items = this.detect(stage, this.visibleKeys(stage));
    return this.offListUnlocked(stage) ? items.filter(d => d.kind !== 'off-list') : items;
  }

  private stageOverrideOffList(stage: WorkflowStage): DeviationItem[] {
    if (!this.offListUnlocked(stage)) return [];
    return this.detect(stage, this.visibleKeys(stage)).filter(d => d.kind === 'off-list');
  }

  /* ── Engineering override ── */

  /* engineering values are locked until the Engineering Override button is pressed and a reason given */
  engineeringLocked(stage: WorkflowStage, key: string): boolean {
    return !!stage.engineeringEntry && ENGINEERING_ENTRY_KEYS.has(key) && !this.engineeringReason()[stage.id];
  }

  /* the Engineering Override button: while the routing's engineering values are locked */
  engineeringOverrideAvailable(stage: WorkflowStage): boolean {
    return !!stage.engineeringEntry && !this.engineeringReason()[stage.id]
      && formInputFields(stage).some(f => ENGINEERING_ENTRY_KEYS.has(f.key));
  }

  /* the Engineering Override button: asks for the reason, which opens the routing's engineering values */
  engineeringOverrideClick(stage: WorkflowStage) {
    this.confirm.confirm({
      header: `Engineering Override - ${stage.label}`,
      message: 'Give the reason for this engineering override. It is recorded against every value set on this signoff.',
      textInput: { label: 'Reason' },
      acceptLabel: 'Continue',
      accept: (text) => {
        const t = (text ?? '').trim();
        if (t) this.engineeringReason.update(r => ({ ...r, [stage.id]: t }));
      },
    });
  }

  /* the engineering values set this visit (plus an Actual made or unmade NC by a typed requirement) */
  engineeringEdits(stage: WorkflowStage): Record<string, string> {
    const snap = this.src?.loaded.stages[stage.id];
    if (!stage.engineeringEntry || !snap || !this.engineeringReason()[stage.id]) return {};
    const out: Record<string, string> = {};
    for (const f of formInputFields(stage)) {
      const v = stage.inputs[f.key] ?? '', was = snap.inputs[f.key] ?? '';
      if (v === was) continue;
      if (ENGINEERING_ENTRY_KEYS.has(f.key)) out[f.key] = v;
      else if (f.key in ACTUAL_REQUIREMENT && (v === 'NC' || was === 'NC')) out[f.key] = v;
    }
    return out;
  }

  /* writes the override to History (and keeps the values when leaving without signing) */
  recordEngineering(stage: WorkflowStage, values: Record<string, string>) {
    const reason = this.engineeringReason()[stage.id];
    if (!this.src || !reason) return;
    const vis = this.src.visibleFields(stage);
    const shown = formInputFields(stage).filter(f => ENGINEERING_ENTRY_KEYS.has(f.key) && f.key in values).map(f => {
      const live = vis.find(v => v.key === f.key) ?? f;
      return { label: f.label, value: displayValue(live, values[f.key]) || '(left blank)' };
    });
    this.engineeringOverrideService.record(this.src.job, stage.id, reason, values, shown);
    this.engineeringReason.update(r => ({ ...r, [stage.id]: '' }));
  }

  /* the steps with an engineering override given this visit and not yet signed, with their values */
  pendingEngineering(stages: WorkflowStage[]): { stage: WorkflowStage; values: Record<string, string> }[] {
    return stages.filter(s => !s.signed && this.engineeringReason()[s.id])
      .map(s => ({ stage: s, values: this.engineeringEdits(s) }));
  }

  /* writes the stage's overrides to History; call right before signing */
  recordOverrides(stage: WorkflowStage) {
    if (!this.src) return;
    this.recordEngineering(stage, this.engineeringEdits(stage));
    this.foremanOverrideService.record(this.src.job, stage.id, this.reported()[stage.id] ?? [], this.stageOverrideOffList(stage));
    this.reported.update(r => ({ ...r, [stage.id]: [] }));
  }
}
