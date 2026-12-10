/* per-stage sign-off: signing a step (where it routes is routing-logic/on-signoff/signoff-routing.ts), saving it with its
   History entries and in the joint's record, Correct, and Fit-Up Release */
import { ViewerService } from '../access-logic/viewer.service';
import { RoutingConfigurationError } from '../routing-logic/routing-configuration-error';
import { formInputFields, formSignoffFields } from '../signoff-forms-logic/form-fields';
import { Injectable, inject } from '@angular/core';
import { ToastService } from '../../shared/toast.service';
import { Job } from '../../data/jobs';
import { SignoffAttribution, SignoffInput } from '../model/history';
import { WorkflowStage, JobWorkflow } from '../model/workflow-types';
import { activeStage } from '../routing-logic/current-routing';
import { withEvent } from '../routing-logic/routing-record';
import { openBefore } from '../routing-logic/replay-routing';
import { signAlso } from '../routing-logic/on-signoff/type-routing';
import { routeSignoff } from '../routing-logic/on-signoff/signoff-routing';
import { fabricationSnapshot } from '../fabrication-logic/fabrication-fields';
import { isRoutingLockedField } from '../signoff-forms-logic/stage-rules';
import { outcomeText, readsRejection } from '../routing-logic/rejection';
import { readsIncludedWhen } from '../routing-logic/included-when-reads';
import { labelFor, snapshotInputs, displayValue } from '../signoff-forms-logic/stage-display';
import { fieldsShown, shownInspecting, visibleSignoffFields } from '../signoff-forms-logic/shown-fields';
import { isUserEditable } from '../signoff-forms-logic/field-locks';
import { isOwnType } from '../signoff-forms-logic/signoff-type-routing-rules';
import { namedAfterType } from '../signoff-forms-logic/stage-display';

/* signed by the Release to Welding button, not a sign-off form */
const FITUP_RELEASE = 'fitup-release';
import { WorkflowStore } from './workflow-store.service';
import { additionalSignoffs } from '../signoff-forms-logic/additional-signoffs';
import { carriedInputs } from '../signoff-forms-logic/carried-inputs';
import { typeLabel } from '../../data/signoff-types';

/* History names a signoff with a Type other than the step's own (Weld Build-Up) and Layer's Interim
   Layer after the chosen option; the routing column still shows the stage (Fit, Layer) */
function signedActionLabel(st: WorkflowStage): string {
  if (st.insertion) return st.label;
  const named = !isOwnType(st.jointType, st.id, st.signoffType) || namedAfterType(st.id);
  if (!named) return st.label;
  return st.typeOptions?.find(o => o.value === st.signoffType)?.label ?? st.label;
}

@Injectable({ providedIn: 'root' })
export class SignoffService {
  private store = inject(WorkflowStore);
  private messages = inject(ToastService);
  private viewer = inject(ViewerService);

  /* patch a stage's sign-off fields (decision, Type, signoff inputs) before it's signed; logged under
     'Stages' like other field edits, which History hides -- the Signed off entry records them all */
  updateStageSignoff(job: Job, stageId: string, patch: Partial<WorkflowStage>,
                     meta: { action: string; from?: string; to?: string }) {
    this.store.update(job, wf => {
      const stages = wf.stages.map(s => (s.id === stageId ? { ...s, ...patch } : s));
      const st = stages.find(s => s.id === stageId)!;
      return this.store.withHistory(wf, { ...wf, stages }, {
        section: 'Stages',
        who: st.signoffInputs['inspectorName'] || wf.technician,
        ...meta
      });
    });
  }

  /* lock a stage's sign-off and advance (or route back on reject) */
  /* engineeringHold: the sign-off accepted deviations, so the joint goes to Engineering Hold */
  signStage(job: Job, stageId: string, inputs?: SignoffInput[], engineeringHold = false) {
    const workflow = this.store.workflowFor(job)();
    const stage = workflow.stages.find(s => s.id === stageId);
    const attribution = this.viewer.signoffAttribution();
    if (!attribution || !stage || !this.viewer.canSignRouting(stage, stage.signoffType)) return false;
    let r: ReturnType<SignoffService['applySignoff']>;
    try {
      r = this.applySignoff(workflow, job, stageId, inputs, engineeringHold, attribution);
    } catch (error) {
      if (!(error instanceof RoutingConfigurationError)) throw error;
      this.messages.add({ severity: 'error', summary: 'Routing configuration blocks signoff', detail: error.message });
      return false;
    }
    this.store.update(job, () => r.wf);
    const { signedLabel, refitNumber, repairNumber } = r;
    if (refitNumber) job.refitNumber = refitNumber;
    if (repairNumber) job.repairNumber = repairNumber;
    this.messages.add({ severity: 'success', summary: 'Joint Signoff Complete', detail: signedLabel });
    return true;
  }

  /* Demo routing preview: runs the real sign-off on a copy (nothing is saved) and returns the
     stage the joint would be at afterward (undefined when it'd be complete) and which special
     routing rules applied. `outcome` tries accepted or rejected in place of what the answers decide. */
  previewSignoff(wf: JobWorkflow, job: Job, stageId: string, outcome?: WorkflowStage['outcome'], engineeringHold = false): { target: WorkflowStage | undefined; reasons: string[]; blocked?: string } {
    try {
      const r = this.applySignoff(wf, job, stageId, undefined, engineeringHold, undefined, outcome ?? undefined);
      return { target: activeStage(r.wf.stages), reasons: r.reasons };
    } catch (error) {
      if (!(error instanceof RoutingConfigurationError)) throw error;
      return { target: wf.stages.find(s => s.id === stageId), reasons: [`Blocked: ${error.message}`], blocked: error.message };
    }
  }

  /* the sign-off itself, without saving: the new workflow plus what signStage() reports/stamps on the job */
  private applySignoff(wf: JobWorkflow, job: Job, stageId: string, inputs?: SignoffInput[], engineeringHold = false, attribution?: SignoffAttribution,
      tryOutcome?: WorkflowStage['outcome']) {
    const now = new Date().toISOString();
    const { stages, fabricationData, recordedId, signed: st, rejected, routedBack, refitNumber, repairNumber, reasons, route } =
      routeSignoff(wf, job, stageId, engineeringHold, undefined, now, tryOutcome);
    const signedLabel = st.label;

    const who = attribution?.signerName ?? (st.signoffInputs['inspectorName'] || wf.technician);
    const signer = attribution ? { attribution, whoId: attribution.signerId } : {};
    const attributedStages = attribution ? stages.map(stage =>
      stage.id === recordedId && stage.signed ? { ...stage, attribution } : stage) : stages;
    let signed: JobWorkflow = this.store.withHistory(wf, { ...wf, stages: attributedStages, fabricationData, ...(repairNumber ? { repairNumber } : {}) }, {
      section: 'Sign-off',
      who,
      ...signer,
      action: `${signedActionLabel(st)} - Signed off`,
      to: outcomeText(st, rejected),
      inputs,
      stageId: recordedId
    });
    const historyWhen = signed.history.at(-1)!.when;
    if (routedBack) {
      /* when it went back to Fit or earlier, fit-up data was blanked; this entry keeps what it was */
      signed = this.store.withHistory(signed, signed, {
        section: 'Routing', who, action: `${signedLabel} - Routed back to ${routedBack.label}`, to: routedBack.label, fabInputs: routedBack.fabBefore,
      });
    }
    if (refitNumber) {
      /* a Cut resets the fit-up (fabrication) data; this entry keeps what it was */
      signed = this.store.withHistory(signed, { ...signed, refitNumber }, {
        section: 'Refit',
        who,
        action: 'Cut - routed back to Fit',
        from: job.refitNumber || '00',
        to: `Refit ${refitNumber}`,
        fabInputs: fabricationSnapshot(wf.fabricationData, job.hull),
      });
    }
    const source = wf.stages.find(s => s.id === stageId)!;
    const also: { stageId: string; type: string; inputs?: Record<string, string> }[] = [];
    if (!engineeringHold && !routedBack && !rejected && signed.stages.find(s => s.id === recordedId)?.signed) {
      for (const extra of additionalSignoffs(source, signed.stages, job, signed.fabricationData)) {
        /* an additional signoff needs the same permission and persona as signing that routing directly */
        if (!this.viewer.canSignRouting(extra.stage, extra.type)) throw new RoutingConfigurationError(
          `Signing ${signedLabel} also signs ${extra.stage.label} as ${typeLabel(extra.stage.jointType, extra.type)}, which you do not have permission to sign.`);
        const carried = carriedInputs(source, extra, job, wf.stages, wf.fabricationData);
        const stages = signAlso(signed.stages, extra.stage.id, extra.type, st.signedAt, attribution, carried);
        const target = stages.find(s => s.id === extra.stage.id)!;
        signed = this.store.withHistory(signed, { ...signed, stages }, {
          section: 'Sign-off', who, ...signer, stageId: target.id, action: `${target.label} - Signed off`, to: outcomeText(target, false),
          reason: `Also signed with ${signedLabel}`,
          inputs: snapshotInputs(target, fieldsShown(target, job, signed.stages, signed.fabricationData), visibleSignoffFields(target, job, signed.fabricationData, signed.stages),
            shownInspecting(target, job, signed.stages, signed.fabricationData)),
        });
        also.push({ stageId: target.id, type: extra.type, ...(Object.keys(carried).length ? { inputs: carried } : {}) });
        reasons.push(`${target.label} is also signed`);
      }
    }
    const open = openBefore(wf.stages, stageId);
    signed = withEvent(signed, {
      kind: 'signoff', stage: source, at: wf.stages.indexOf(source), ...(open.length ? { open } : {}), fabricationData: wf.fabricationData, route,
      ...(engineeringHold ? { engineeringHold } : {}), ...(also.length ? { also } : {}), when: now,
      ...(attribution ? { attribution } : {}), historyWhen,
    });
    return { wf: signed, signedLabel, refitNumber, repairNumber, reasons };
  }

  /* Correct a signed stage's already-recorded field values without deprogressing it (History —
     distinct from Deprogress, which undoes the sign-off itself and everything it triggered). Only `inputs`/`signoffInputs` are touched, never `outcome`/`inspectionType`/
     `signoffType` -- those drive routing directly and are never offered here. Individual
     field keys that fed a routing decision at the original signoff (see ROUTING_LOCKED_FIELD_KEYS, and the
     fields the routing's Rejected when or any Included when reads) are refused even if the caller passes one -- the dialog already disables them, this is
     defense in depth against a stale form. */
  correctStage(job: Job, stageId: string, patch: { inputs?: Record<string, string>; signoffInputs?: Record<string, string> }, reason: string) {
    this.store.update(job, wf => {
      const st = wf.stages.find(s => s.id === stageId);
      if (!st || !st.signed) return wf;

      const open = ([k]: [string, string]) => !isRoutingLockedField(stageId, k) && !readsRejection(st, k) && !readsIncludedWhen(st, k);
      const inputPatch = Object.fromEntries(Object.entries(patch.inputs ?? {}).filter(open));
      const signoffPatch = Object.fromEntries(Object.entries(patch.signoffInputs ?? {}).filter(open));

      const changes = [
        ...Object.entries(inputPatch), ...Object.entries(signoffPatch)
      ]
        .filter(([key, value]) => (st.inputs[key] ?? st.signoffInputs[key] ?? '') !== value)
        .map(([key, value]) => ({ key, label: labelFor(st, key), from: (st.inputs[key] ?? st.signoffInputs[key] ?? ''), to: value }));
      if (!changes.length) return wf;

      const updated: WorkflowStage = {
        ...st,
        inputs: { ...st.inputs, ...inputPatch },
        signoffInputs: { ...st.signoffInputs, ...signoffPatch },
      };
      const who = updated.signoffInputs['inspectorName'] || wf.technician;
      const stages = wf.stages.map(s => (s.id === stageId ? updated : s));
      const corrected = withEvent({ ...wf, stages }, { kind: 'correct', stageId, inputs: inputPatch, signoffInputs: signoffPatch });
      const inputsSnapshot = snapshotInputs(updated, fieldsShown(updated, job, stages, wf.fabricationData).filter(f => isUserEditable(updated, f)), visibleSignoffFields(updated, job, wf.fabricationData, stages),
        shownInspecting(updated, job, stages, wf.fabricationData));
      /* display-formatted (option labels, not raw values) so it matches inputsSnapshot's own
         convention -- History reads this to show exactly what changed, not just the reason */
      const fieldDefFor = (key: string) => formInputFields(updated).find(f => f.key === key) ?? formSignoffFields(updated).find(f => f.key === key);
      const historyChanges = changes.map(c => {
        const fd = fieldDefFor(c.key);
        return fd ? { ...c, from: displayValue(fd, c.from), to: displayValue(fd, c.to) } : c;
      });
      /* its own History type, so Deprogress and Correct stay on the sign-off row; the routing
         recorded is the stage corrected, not where the joint is now */
      return this.store.withHistory(wf, corrected, {
        section: 'Correction',
        who,
        action: `${updated.label} - Corrected ${changes.map(c => c.label).join(', ')}`,
        stageId,
        inputs: inputsSnapshot,
        changes: historyChanges,
        reason
      }, updated.label);
    });
    this.messages.add({ severity: 'success', summary: 'Sign-off corrected' });
  }

  /* Release a job past the Fit-Up Release stage */
  /* who may: the same as any routing, Fit-Up Release permission and its Persona (Admin > Routing Settings) */
  releaseFitUp(job: Job) {
    const attribution = this.viewer.signoffAttribution();
    const stage = this.store.workflowFor(job)().stages.find(s => s.id === FITUP_RELEASE);
    if (!attribution || !stage || !this.viewer.canSignRouting(stage, FITUP_RELEASE)) return false;
    this.store.update(job, wf => {
      const open = openBefore(wf.stages, FITUP_RELEASE);
      const when = new Date().toISOString();
      const stages = wf.stages.map(s =>
        s.id === FITUP_RELEASE ? { ...s, signed: true, signedAt: when, attribution } : s);
      const next = this.store.withHistory(wf, { ...wf, stages }, {
        section: 'Release',
        who: attribution.signerName,
        whoId: attribution.signerId,
        attribution,
        action: 'Fit-Up Release - Released to Welding'
      });
      const historyWhen = next.history.at(-1)!.when;
      return withEvent(next,
        { kind: 'release', stageId: FITUP_RELEASE, ...(open.length ? { open } : {}), when, attribution, historyWhen });
    });
    this.messages.add({ severity: 'success', summary: 'Released to Welding' });
    return true;
  }
}
