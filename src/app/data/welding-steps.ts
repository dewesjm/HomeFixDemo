/* Admin > Routing Settings starting rows: the built-in Welding routing in order, its starting Included when,
   Reject routes to and Then go to rules, and the added routings (Repair, Excavation NDT, Engineering Hold).
   Saved changes are in routing-settings.ts. Type options are in signoff-type-routing.ts. */
import { StageOption, StageTemplate } from '../weld-record/model/stage-template';
import { NQC_SPLIT_STEP_IDS, PHASE_NDT_KINDS, nqcStepId } from './welding-step-ids';
import { ConditionGroup } from '../weld-record/conditions-logic/condition-group';
import { all, any, is, isNot } from '../weld-record/conditions-logic/condition-builders';
import { RouteToRule } from '../weld-record/routing-logic/route-to-rules';
import { ENGINEERING_HOLD_TARGET } from '../weld-record/routing-logic/on-signoff/rule-targets';

/* the starting Rejected when of every routing that inspects: its Inspection Results is UNSAT */
const unsatRejects = (): ConditionGroup => all(is('self.result', 'unsat'));

export type NdtPhase = 'root' | 'layer' | 'final';
type NdtKind = 'utrt' | 'mtpt' | 'vt5x';

/* each NDT routing's method pair, and the Types it starts with on Signoff Type to Routing */
export const NDT_KINDS: Record<NdtKind, { label: string; options: StageOption[] }> = {
  utrt: { label: 'RT/UT', options: [{ label: 'RT', value: 'rt' }, { label: 'UT', value: 'ut' }] },
  mtpt: { label: 'MT/PT', options: [{ label: 'MT', value: 'mt' }, { label: 'PT', value: 'pt' }] },
  vt5x: { label: '5X/VT', options: [{ label: 'VT', value: 'vt' }, { label: '5X', value: '5x' }] },
};

/* one NDT routing: a phase (root/layer/final) x method pair */
export function ndtStage(phase: NdtPhase, kind: NdtKind): StageTemplate {
  return {
    id: `${phase}-ndt-${kind}`,
    label: `${phase[0].toUpperCase()}${phase.slice(1)} NDT ${NDT_KINDS[kind].label}`,
    required: true,
    persona: 'Inspector',
    rejectedWhen: unsatRejects(),
    rejectToStage: 'repair',
  };
}

export const BUILT_IN_STEPS: StageTemplate[] = [
  { id: 'pre-fit', label: 'Pre-Fit', description: 'Pre-Fit is a required step where NQC validates the consumable insert or backing ring being utilized prior to fitting. Only applies on Nuclear Joints, where a consumable insert or backing ring is required', required: true, persona: 'NQC Inspector' },
  { id: 'fit', label: 'Fit', required: true, persona: 'Fitting|Welding' },
  { id: 'tack', label: 'Tack', displayName: 'Tack', required: true, persona: 'Welding' },
  { id: 'fitup-insp', label: 'Fit-Up Insp', required: true, persona: 'Foreman|Inspector', rejectedWhen: unsatRejects(), rejectToStage: 'fit' },
  { id: 'fitup-release', label: 'Fit-Up Release', displayName: 'Fit-Up Release', required: false, persona: 'Foreman' },
  { id: 'deferred-tack', label: 'Deferred Tack', displayName: 'Tack', required: false, persona: 'Welding' },
  { id: 'root-weld', label: 'Root', required: true, persona: 'Welding' },
  ...PHASE_NDT_KINDS.root.map(kind => ndtStage('root', kind)),
  { id: 'root-layer', label: 'Layer', required: true, persona: 'Welding' },
  ...PHASE_NDT_KINDS.layer.map(kind => ndtStage('layer', kind)),
  { id: 'final-weld', label: 'Final Weld', required: true, persona: 'Welding' },
  ...PHASE_NDT_KINDS.final.map(kind => ndtStage('final', kind)),
  { id: 'review-o63', label: 'O63 Records Review', required: true, persona: 'O63 Records', rejectedWhen: unsatRejects(), rejectToStage: 'review-o63' },
  { id: 'review-o04', label: 'O04 Records Review', required: true, persona: 'O04 Records', rejectedWhen: unsatRejects(), rejectToStage: 'review-o04' },
  { id: 'sold', label: 'Sold', required: true, persona: 'View' },
];

/* each NQC_SPLIT_STEP_IDS step is followed by its NQC row: same step, signed by NQC Inspector, shown
   under the same Display Name (its Included when, below, splits them by N Ind) */
export const WELDING_STEPS: StageTemplate[] = BUILT_IN_STEPS.flatMap(t => NQC_SPLIT_STEP_IDS.includes(t.id)
  ? [t, { ...t, id: nqcStepId(t.id), label: `NQC ${t.label}`, displayName: t.displayName ?? t.label, persona: 'NQC Inspector' }]
  : [t]);

/* ── Starting Included when / Reject routes to / Then go to rules ── */

const RT_TAKEN = ['10', '100', '360', '60', '75'];
const utrtRule = (ndtKey: string, rtKey: string) => any(is(ndtKey, 'UT'), is(rtKey, ...RT_TAKEN));
const mtptRule = (ndtKey: string) => any(is(ndtKey, 'MT', 'PT', 'MT/PT'));

/* the rules the app was built with, before the NQC split below (Structural's rows use them as they are) */
export const BUILT_IN_CONDITIONS: Record<string, ConditionGroup> = {
  'pre-fit': any(is('nInd', '1', '2'), is('jdInsert', 'Yes'), is('jdRing', 'Yes')),
  /* Fit's Defer Tack and Fit-Up Insp's Release to welding, read as routing answers (blank until signed) */
  'tack': all(isNot('step.fit.deferTack', 'Yes')),
  'fitup-release': any(is('step.fitup-insp.releaseToWelding', 'No'), is(`step.${nqcStepId('fitup-insp')}.releaseToWelding`, 'No')),
  'deferred-tack': all(is('step.fit.deferTack', 'Yes')),
  'root-ndt-mtpt': mtptRule('ndtRoot'),
  'root-ndt-utrt': utrtRule('ndtRoot', 'rtRoot'),
  /* Layer NDT comes up only when NDT Each is set */
  'layer-ndt-vt5x': any(is('ndtEach', 'VT', '5X')),
  'layer-ndt-mtpt': mtptRule('ndtEach'),
  'final-ndt-mtpt': mtptRule('ndtFinal'),
  'final-ndt-utrt': utrtRule('ndtFinal', 'rtFinal'),
  /* O04 when any of SFCC, DSS-SOC or SS is positive (SFCC is Y, DSS-SOC is F, SS is H or S); O63 when none is */
  'review-o63': all(is('sfff', 'N'), is('dssAaa', 'N'), is('ss', 'NS')),
  'review-o04': any(is('sfff', 'Y'), is('dssAaa', 'F'), is('ss', 'H', 'S')),
};

/* the step's rule (if it has one) AND "N Ind. is <values>" */
const withNInd = (when: ConditionGroup | undefined, values: string[]): ConditionGroup =>
  when ? all(when, is('nInd', ...values)) : all(is('nInd', ...values));

/* the rules the app was built with; Admin > Routing Settings can change any of them. An NQC row
   (welding-step-ids.ts) is included when N Ind is 1 or 2, its regular row when N Ind is 3, each on top of the
   step's own rules */
export const DEFAULT_STEP_CONDITIONS: Record<string, ConditionGroup> = {
  ...BUILT_IN_CONDITIONS,
  ...Object.fromEntries(NQC_SPLIT_STEP_IDS.flatMap(id => [
    [id, withNInd(BUILT_IN_CONDITIONS[id], ['3'])],
    [nqcStepId(id), withNInd(BUILT_IN_CONDITIONS[id], ['1', '2'])],
  ])),
};


/* built-in reject rules (Admin > Routing Settings can change them): a PT failure on a GTAW weld goes to
   Engineering Hold instead of Repair; the weld that counts is that phase's own weld step */
const gtawPtHold = (weldStepId: string): RouteToRule[] => [{
  when: all(is('self.inspectionType', 'pt'), is(`step.${weldStepId}.weldProcess`, 'gtaw')),
  to: ENGINEERING_HOLD_TARGET,
}];
export const BUILT_IN_REJECT_RULES: Record<string, RouteToRule[]> = {
  'root-ndt-mtpt': gtawPtHold('root-weld'),
  'layer-ndt-mtpt': gtawPtHold('root-layer'),
  'final-ndt-mtpt': gtawPtHold('final-weld'),
};
/* an NQC row starts with its regular row's reject rules */
export const DEFAULT_REJECT_RULES: Record<string, RouteToRule[]> = {
  ...BUILT_IN_REJECT_RULES,
  ...Object.fromEntries(Object.entries(BUILT_IN_REJECT_RULES).map(([id, rules]) => [nqcStepId(id), rules])),
};

/* Starting accepted-signoff rules, editable in Routing Settings. Attribute code IA can add Layer MT/PT
   (Admin > Attribute Code Exceptions), so Layer and Layer VT/5X go back to Layer only without IA and
   Layer MT/PT does it after them. */
const NOT_IA = isNot('attributeCodes', 'IA');
export const DEFAULT_THEN_RULES: Record<string, RouteToRule[]> = {
  fit: [{ when: all(is('self.inspectionType', 'weld-buildup')), to: 'fit' }],
  'root-layer': [{ when: all(is('self.inspectionType', 'interim'), is('ndtEach', ''), NOT_IA), to: 'root-layer' }],
  ...Object.fromEntries(PHASE_NDT_KINDS.layer.flatMap(kind => {
    const id = `layer-ndt-${kind}`;
    const rules: RouteToRule[] = [{ when: all(is('step.root-layer.inspectionType', 'interim'), ...(kind === 'vt5x' ? [NOT_IA] : [])), to: 'root-layer' }];
    return [[id, rules], [nqcStepId(id), rules]];
  })),
};

/* ── Added routings: inserted while a joint is worked ── */

const REPAIR_STAGE: StageTemplate = {
  classification: 'added', lifecycle: 'repair', status: 'active', id: 'repair', label: 'Repair', required: true, persona: 'Foreman',
  description: 'Repair is inserted whenever an NDT is recorded as UNSAT. Repair codes are configurable and are utilized to route the joint further',
};

const ENGINEERING_HOLD_STAGE: StageTemplate = {
  classification: 'added', lifecycle: 'engineering-hold', status: 'active', id: 'engineering-hold', label: 'Engineering Hold', required: true, persona: 'Engineering',
};

export const ADDED_STAGE_TEMPLATES: StageTemplate[] = [
  { ...REPAIR_STAGE, thenRules: [
    { when: all(is('self.allowableThicknessExceededN1', 'yes'), is('nInd', '1', '2')), to: 'rejecting-nqc-utrt' },
    { when: all(is('self.allowableThicknessExceededN23', 'yes'), is('nInd', '1', '2')), to: 'rejecting-nqc-utrt' },
    { when: all(is('self.allowableThicknessExceededN23', 'yes'), is('nInd', '3')), to: 'rejecting-utrt' },
    { when: all(is('self.repairType', 'grind')), to: 'rejecting-ndt' },
    { when: all(is('self.repairType', 'cut')), to: 'fit' },
    { when: all(is('self.repairType', 'weld-repair')), to: 'add-excavation-ndt' },
  ] },
  { classification: 'added', lifecycle: 'excavation', status: 'active', id: 'excavation-ndt', label: 'Excavation NDT', required: true, persona: 'Inspector',
    description: 'Excavation NDT is a request to repair, validating that the joint has been prepared and is ready for the actual repair (weld repair, cut, etc.) to proceed. Requires NQC for nuclear joints',
    includeWhen: all(is('nInd', '3')),
    rejectedWhen: unsatRejects(), rejectToStage: 'own-repair', thenRules: [
      { when: all(is('self.originalInspectionType', 'pt'), is('self.performedInspectionType', '5x')), to: 'rejecting-vt5x' },
      { when: all(), to: 'rejecting-ndt' },
    ] },
  { classification: 'added', lifecycle: 'excavation', status: 'active', id: 'nqc-excavation-ndt', label: 'NQC Excavation NDT', displayName: 'Excavation NDT', required: true, persona: 'NQC Inspector',
    description: 'Excavation NDT is a request to repair, validating that the joint has been prepared and is ready for the actual repair (weld repair, cut, etc.) to proceed. Requires NQC for nuclear joints',
    includeWhen: any(is('nInd', '1', '2')),
    rejectedWhen: unsatRejects(), rejectToStage: 'own-repair', thenRules: [
      { when: all(is('self.originalInspectionType', 'pt'), is('self.performedInspectionType', '5x')), to: 'rejecting-nqc-vt5x' },
      { when: all(), to: 'rejecting-ndt' },
    ] },
  ENGINEERING_HOLD_STAGE,
];
