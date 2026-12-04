/* Structural's Admin > Routing Settings starting rows: Pipe's rows for the steps Structural has
   (STRUCTURAL_STEP_IDS), with Pipe's rules before the NQC split; each MT/PT routing is named ET/MT/PT
   (its ET Type is in signoff-type-routing.ts). No NQC
   rows, so N Ind doesn't pick a row and Repair's NQC destinations are left out. */
import { StageTemplate } from '../weld-record/model/stage-template';
import { RouteToRule } from '../weld-record/routing-logic/route-to-rules';
import { withoutClauses } from '../weld-record/conditions-logic/condition-builders';
import { ADDED_STAGE_TEMPLATES, BUILT_IN_CONDITIONS, BUILT_IN_REJECT_RULES, BUILT_IN_STEPS, DEFAULT_THEN_RULES } from './welding-steps';
import { STRUCTURAL_STEP_IDS } from './welding-step-ids';

/* Pipe's step, with the MT/PT routings named ET/MT/PT (e.g. "Root NDT ET/MT/PT") */
const STEPS_BY_ID = new Map(BUILT_IN_STEPS
  .map(s => /-ndt-mtpt$/.test(s.id) ? { ...s, label: s.label.replace('MT/PT', 'ET/MT/PT') } : s)
  .map(s => [s.id, s]));

/* Repair without the destinations that name an NQC row, and without the N Ind half of its other rules */
const withoutNqc = (rules: RouteToRule[] = []): RouteToRule[] => rules
  .filter(r => !r.to.includes('nqc'))
  .map(r => ({ ...r, when: withoutClauses(r.when, c => c.field === 'nInd') }));

/* Repair, Excavation NDT (the regular one only, for every joint) and Engineering Hold */
const STRUCTURAL_ADDED: StageTemplate[] = ADDED_STAGE_TEMPLATES
  .filter(t => t.id !== 'nqc-excavation-ndt')
  .map(t => t.id === 'repair' ? { ...t, thenRules: withoutNqc(t.thenRules) }
    : t.id === 'excavation-ndt' ? { ...t, includeWhen: undefined } : t);

export const STRUCTURAL_WELDING_STEPS: StageTemplate[] = STRUCTURAL_STEP_IDS.map((id): StageTemplate => {
  const step = STEPS_BY_ID.get(id)!;
  const includeWhen = BUILT_IN_CONDITIONS[id];
  return {
    ...step,
    ...(includeWhen ? { includeWhen } : {}),
    thenRules: DEFAULT_THEN_RULES[id] ?? [],
    ...(BUILT_IN_REJECT_RULES[id] ? { rejectRules: BUILT_IN_REJECT_RULES[id] } : {}),
  };
}).concat(STRUCTURAL_ADDED);
