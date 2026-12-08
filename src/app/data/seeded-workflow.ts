/* Demo data: each job's workflow with a deterministic run of steps already signed, so joints sit at
   different points in their routing. A few are seeded on Fit-Up Release, Deferred Tack, Engineering Hold or Repair.
   Saved (real) workflows always replace this. */
import { formInputFields, formSignoffFields } from '../weld-record/signoff-forms-logic/form-fields';
import { FormField, lookupCatalogField } from '../weld-record/catalogs/field-catalog';
import { Job } from './jobs';
import { SEEDED_INSPECTOR_NAMES, stampWho } from './people';
import { inspectionProcedureOptions } from './inspection-procedures';
import { DEFAULT_REJECT_RULES } from './welding-steps';
import { DeviationItem } from '../weld-record/model/deviation';
import { JobWorkflow, StageOutcome, WorkflowStage } from '../weld-record/model/workflow-types';
import { typeValues } from '../weld-record/signoff-forms-logic/stage-rules';
import { outcomeText } from '../weld-record/routing-logic/rejection';
import { labelFor, snapshotInputs } from '../weld-record/signoff-forms-logic/stage-display';
import { fieldsShown, visibleSignoffFields } from '../weld-record/signoff-forms-logic/shown-fields';
import { nextRepairStage, rejectHoldReason, stageFromTemplate } from '../weld-record/routing-logic/inserted-routing/added-routings';
import { replayRouting } from '../weld-record/routing-logic/replay-routing';
import { SignoffEvent, SignoffRoute } from '../weld-record/model/routing-record';
import { baseStepId, isFitupInspId } from './welding-step-ids';
import { newWorkflow } from '../weld-record/routing-logic/build-stages';
import { fabricationSnapshot } from '../weld-record/fabrication-logic/fabrication-fields';
import { seeded, seededMic } from './seed-fabrication';

/* which jobs get each seeded situation: a job id hash modulo EVERY equal to AT */
const SEEDED_REPAIR_EVERY = 18;
const SEEDED_REPAIR_AT = 16;
const SEEDED_PT_HOLD_EVERY = 8;
const SEEDED_PT_HOLD_AT = 6;
const SEEDED_HOLD_STEPS = ['tack', 'root-weld', 'root-layer', 'final-weld'];
const SEEDED_HOLD_EVERY = 23;
const SEEDED_DEFER_EVERY = 15;
const SEEDED_DEFER_AT = 4;
const PHASE_WELD_STEP: Record<string, string> = { root: 'root-weld', layer: 'root-layer', final: 'final-weld' };

type SignFn = (s: WorkflowStage, at: number, inputs: Record<string, string>, signoffInputs: Record<string, string>,
  inspectionType: string, outcome: StageOutcome, who: string) => SignoffEvent;

/* how many leading stages are already signed off — varies the "current routing" per job.
   Deterministic per job: ensures coverage of every stage including all NDT types. Only a joint still
   on its first step (Pre-Fit, or Fit when the joint has no Pre-Fit) starts with no history: any
   count past that signs at least the first required step. */
function signedStageCount(job: Job, total: number): number {
  if (total <= 0) return 0;
  // Cycle through all stages so every position gets represented
  const id = String(job.id);
  return Math.abs(id.charCodeAt(0) * 7 + id.charCodeAt(1) * 3) % total;
}

/* plausible recorded value for a seeded, already-signed stage field */
function seededFieldValue(f: FormField, rand: () => number): string {
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
  if (f.type === 'select' && f.options?.length) {
    return f.options[Math.floor(rand() * f.options.length)].value;
  }
  /* checkboxes: signed verifications are checked, the rest left unchecked */
  if (f.type === 'checkbox') return f.key.startsWith('verify') ? 'yes' : '';
  if (f.type === 'number' || f.textFormat === 'numberOrNc') return String(1 + Math.floor(rand() * 120));
  if (f.type === 'text' && /mic$|^(consumableinsertid|backingringid)$/i.test(f.key)) return seededMic(rand);
  if (f.placeholder && f.placeholder.startsWith('e.g. ')) return f.placeholder.slice(5);
  /* fallback realistic values based on key patterns */
  const key = f.key.toLowerCase();
  if (key.includes('name') || key.includes('inspector')) return pick(['J. Carter', 'M. Nguyen', 'R. Patel', 'S. Williams', 'T. Garcia', 'A. Singh', 'K. Brown', 'L. Chen']);
  if (key.includes('license') || key.includes('lic')) return `LIC-${1000 + Math.floor(rand() * 9000)}`;
  if (key.includes('brand') || key.includes('penetrant')) return pick(['Magnaflux', 'Sherwin', 'NDT Systems', 'Spotcheck']);
  if (key.includes('manufacturer')) return pick(['Magnaflux Corp', 'Sherwin Williams', 'NDT Systems Inc']);
  if (key.includes('procedure') || key.includes('method')) return pick(['ASME V', 'AWS D1.1', 'ISO 17636', 'ISO 3452']);
  if (key.includes('thickness')) return pick(['3/8"', '1/2"', '5/8"', '3/4"', '1"']);
  if (key.includes('date')) return new Date(Date.now() - Math.floor(rand() * 30) * 86400000).toISOString().slice(0, 10);
  if (key.includes('note') || key.includes('comment')) return pick(['Standard procedure followed', 'No issues noted', 'Completed per spec', 'All criteria met']);
  return pick(['Completed', 'Verified', 'Accepted', 'Passed']);
}

/* a fresh workflow with a deterministic run of leading stages pre-signed (accepted, apart from the
   few seeded Engineering Hold and Repair joints), so the current stage differs job-to-job. The seed writes
   the joint's record (its signoffs); the routing is calculated from it like any joint's. */
export function seededWorkflow(job: Job): JobWorkflow {
  const wf = newWorkflow(job);
  const total = wf.stages.length;
  /* a handful of jobs wait at Fit-Up Release for a Foreman: everything up to it signed, release box unchecked */
  const releaseIdx = wf.stages.findIndex(s => s.id === 'fitup-release');
  const awaitingRelease = releaseIdx >= 0 && [...job.id].reduce((a, c) => a + c.charCodeAt(0) * 31, 0) % 60 === 0;
  const idHash = [...job.id].reduce((a, c) => a + c.charCodeAt(0) * 17, 0);
  /* a few Pipe joints signed Fit with Defer Tack: Tack is skipped and Deferred Tack comes after Fit-Up Insp.
     About half are set to wait there (others land there by their signed count); the rest signed it and went on. */
  const deferredIdx = wf.stages.findIndex(s => s.id === 'deferred-tack');
  /* not on a joint picked for Engineering Hold, the PT reject or Repair below */
  const otherSeed = idHash % SEEDED_HOLD_EVERY === 5 || idHash % SEEDED_PT_HOLD_EVERY === SEEDED_PT_HOLD_AT
    || idHash % SEEDED_REPAIR_EVERY === SEEDED_REPAIR_AT;
  const deferTack = !awaitingRelease && !otherSeed && deferredIdx >= 0 && idHash % SEEDED_DEFER_EVERY === SEEDED_DEFER_AT;
  const awaitingDeferredTack = deferTack && job.id.charCodeAt(job.id.length - 1) % 2 === 0;
  const k = awaitingRelease ? releaseIdx : awaitingDeferredTack ? deferredIdx : signedStageCount(job, total);
  if (k <= 0) return wf;
  /* the steps this joint signs: a deferring joint skips Tack and signs Deferred Tack */
  const signsStep = (s: WorkflowStage) => deferTack ? s.id === 'deferred-tack' || (s.required && s.id !== 'tack') : s.required;

  const rand = seeded(job.id.charCodeAt(0) * 97 + job.id.charCodeAt(1) * 13);
  const DAY = 24 * 60 * 60 * 1000, MIN = 60 * 1000;
  let t = Date.now() - (2 + Math.floor(rand() * 40)) * DAY;

  const names = SEEDED_INSPECTOR_NAMES;
  /* a few joints wait on Engineering Hold: their last signed step was a welding step signed with
     an Actual PH Max over the procedure's range (seededDeviation) */
  let lastSigned = -1;
  wf.stages.forEach((s, i) => { if (i < k && signsStep(s)) lastSigned = i; });
  const holdAt = !awaitingRelease && SEEDED_HOLD_STEPS.includes(wf.stages[lastSigned]?.id)
    && idHash % SEEDED_HOLD_EVERY === 5 ? lastSigned : -1;
  /* and a few after a PT failure on a GTAW weld (the built-in reject rule): that phase's weld step
     is GTAW, its NDT MT/PT was signed PT and UNSAT */
  const ptPhase = /^(root|layer|final)-ndt-mtpt$/.exec(baseStepId(wf.stages[lastSigned]?.id ?? ''))?.[1];
  const ptAllowed = !!wf.stages[lastSigned]?.typeOptions?.some(o => o.value === 'pt');
  const ptHoldAt = !awaitingRelease && ptPhase && ptAllowed && idHash % SEEDED_PT_HOLD_EVERY === SEEDED_PT_HOLD_AT ? lastSigned : -1;
  const ptWeldId = ptPhase ? PHASE_WELD_STEP[ptPhase] : '';
  /* and a handful whose last NDT (5X/VT or RT/UT) was UNSAT, so they wait on Repair; a couple of those
     had a Weld Repair signed and wait on Excavation NDT. MT/PT is left out so the PT reject rule can't apply. */
  const repairPhase = /^(root|layer|final)-ndt-(vt5x|utrt)$/.exec(baseStepId(wf.stages[lastSigned]?.id ?? ''))?.[1];
  const repairAt = !awaitingRelease && holdAt < 0 && ptHoldAt < 0 && repairPhase
    && idHash % SEEDED_REPAIR_EVERY === SEEDED_REPAIR_AT ? lastSigned : -1;
  const repairSigned = repairAt >= 0 && job.id.charCodeAt(4) % 2 === 0;

  /* one seeded sign-off: History entry plus the signoff in the record */
  const sign: SignFn = (s, at, inputs, signoffInputs, inspectionType, outcome, who) => {
    const signedView = { ...s, ...typeValues(inspectionType), inputs, signoffInputs, outcome };
    const when = new Date(t).toISOString();
    wf.history.push({
      when,
      who,
      ...stampWho(who),
      section: 'Sign-off',
      action: s.label,
      from: '',
      to: outcomeText(s, outcome === 'rejected'),
      routing: s.label,
      inputs: snapshotInputs(signedView, fieldsShown(signedView, job, wf.stages, wf.fabricationData), visibleSignoffFields(signedView, job, wf.fabricationData, wf.stages)),
      fabInputs: fabricationSnapshot(wf.fabricationData, job.hull),
      stageId: s.id,
    });
    return { kind: 'signoff', stage: signedView, at, fabricationData: wf.fabricationData, route: { to: '' }, when, historyWhen: when };
  };

  const record: SignoffEvent[] = [];
  wf.stages.forEach((s, i) => {
    /* steps the joint skipped (Fit-Up Release, Deferred Tack or Tack) aren't signed */
    if (i >= k || !signsStep(s)) return;
    t += (20 + Math.floor(rand() * 180)) * MIN;
    const opts = s.typeOptions ?? [];
    /* Defer Tack counts only on the Fit Type, so a deferring joint signs Fit as Fit */
    const inspectionType = i === ptHoldAt ? 'pt' : deferTack && s.id === 'fit' ? 'fit'
      : s.inspectionType || (opts.length ? opts[job.id.charCodeAt(2) % opts.length].value : '');
    /* a signed step was required when signed (Deferred Tack only turns required once Fit defers the Tack) */
    s = { ...s, ...typeValues(inspectionType), required: true };
    const inputs = { ...s.inputs };
    /* a Read-only field (Admin > Signoff Form Fields) is filled from the joint, not typed, so it gets no made-up value */
    for (const f of formInputFields(s)) if (!lookupCatalogField(f.key)?.disabled) inputs[f.key] = seededFieldValue(f, rand);
    /* the checkbox rule above would untick Release to welding; only the joints waiting at Fit-Up Release have it unticked */
    if (isFitupInspId(s.id)) inputs['releaseToWelding'] = awaitingRelease ? '' : 'yes';
    if (ptHoldAt >= 0 && s.id === ptWeldId) inputs['weldProcess'] = 'gtaw';
    if (i === holdAt) {
      const [lo, hi] = [Number(inputs['phMin']), Number(inputs['phMax'])].sort((a, b) => a - b);
      Object.assign(inputs, { phMin: String(lo), phMax: String(hi), actualPhMin: String(lo), actualPhMax: String(hi + 15) });
    }
    const signoffInputs: Record<string, string> = {};
    for (const f of formSignoffFields(s)) {
      if (f.key === 'inspectorName') signoffInputs[f.key] = job.technician;
      else if (f.key === 'licenseNo') signoffInputs[f.key] = `LIC-${1000 + Math.floor(rand() * 9000)}`;
      else signoffInputs[f.key] = seededFieldValue(f, rand);
    }
    /* only the deferring joints defer their Tack */
    if (s.id === 'fit') signoffInputs['deferTack'] = deferTack ? 'yes' : '';
    const who = signoffInputs['inspectorName'] || names[Math.floor(rand() * names.length)];
    /* a procedure designated for the step's Type (picked without rand, so other seeds don't shift) */
    if ('procedureUsed' in inputs) {
      const procs = inspectionProcedureOptions(inspectionType);
      inputs['procedureUsed'] = procs.length ? procs[job.id.charCodeAt(3) % procs.length].value : '';
    }
    /* the PT hold and the Repair start from a rejected NDT: its Inspection Results is UNSAT, which the
       starting Rejected when rejects */
    const outcome: StageOutcome = i === ptHoldAt || i === repairAt ? 'rejected' : 'accepted';
    if ('result' in inputs) inputs['result'] = outcome === 'rejected' ? 'unsat' : 'sat';
    const e = sign(s, i, inputs, signoffInputs, inspectionType, outcome, who);
    /* the deviation accepted at this signoff holds the joint; the PT reject rule sends it to Engineering Hold;
       the rejected NDT adds a Repair */
    if (i === holdAt) e.engineeringHold = true;
    if (i === ptHoldAt) e.route = { rejected: true, to: 'engineering-hold', holdReason: rejectHoldReason(e.stage, DEFAULT_REJECT_RULES[s.id][0]) };
    if (i === repairAt) e.route = { rejected: true, to: 'repair' };
    record.push(e);
  });
  if (repairAt >= 0 && repairSigned) record.push(seededRepair(job, record.at(-1)!, sign, () => {
    t += (30 + Math.floor(rand() * 240)) * MIN;
    return names[Math.floor(rand() * names.length)];
  }));
  wf.record = record;
  const routing = replayRouting(job, record, wf.fabricationData);
  wf.stages = routing.stages;
  if (routing.repairNumber !== '00') wf.repairNumber = routing.repairNumber;
  if (holdAt >= 0) seededDeviation(wf, record.at(-1)!.stage.id, t + (5 + Math.floor(rand() * 30)) * MIN);
  return wf;
}

/* the signoff of the Repair a seeded rejected NDT added right after it: a Foreman signed it as a Weld Repair,
   which adds Excavation NDT with the method that failed */
function seededRepair(job: Job, ndtSignoff: SignoffEvent, sign: SignFn, nextSigner: () => string): SignoffEvent {
  const ndt = ndtSignoff.stage;
  const repair = stageFromTemplate(job.jointType, nextRepairStage([], job), {
    originPhase: baseStepId(ndt.id).split('-ndt-')[0], originStageId: ndt.id, originInspectionType: ndt.inspectionType,
  });
  const who = nextSigner();
  const e = sign(repair, ndtSignoff.at + 1, { ...repair.inputs, repairType: 'weld-repair', allowableThicknessExceededN1: '', allowableThicknessExceededN23: '' }, {}, repair.inspectionType, 'accepted', who);
  const route: SignoffRoute = { to: 'add-excavation-ndt' };
  return { ...e, route };
}

/* a seeded joint's accepted deviation on the step signed with it, held on the Engineering Hold its signoff added */
function seededDeviation(wf: JobWorkflow, stageId: string, t: number) {
  const idx = wf.stages.findIndex(st => st.id === stageId);
  const s = wf.stages[idx];
  const item: DeviationItem = {
    kind: 'out-of-range', label: labelFor(s, 'actualPhMax'), entered: s.inputs['actualPhMax'],
    required: `${s.inputs['phMin']} to ${s.inputs['phMax']}`,
  };
  const reason = 'Reading taken after a delay; value recorded as measured.';
  const when = new Date(t).toISOString();
  const holdStageId = wf.stages[idx + 1].id;
  wf.deviations = [{ id: `seed-${wf.jobId}`, stageId: s.id, stageLabel: s.label, items: [item], reason, who: wf.technician, when, status: 'open', holdStageId }];
  wf.history.push({
    when, who: wf.technician, ...stampWho(wf.technician), section: 'Deviation',
    action: `${s.label} - Deviation created`, from: '', to: item.label, routing: s.label,
    inputs: [{ label: 'Reason', value: reason }, { label: item.label, value: `${item.entered} (required: ${item.required})` }],
  });
}
