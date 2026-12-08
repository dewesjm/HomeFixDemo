/* Fields prepopulated from another value (a field's "Prepopulated from" rules, Admin > Signoff Type
   Forms; tried in order, the first that holds fills the field): GWP, WTN and Filler Metal Type/Size
   from EWACC, Weld Process and PH/IP from the WTN, an actual set to NC by its requirement, Root's
   filler from Fit's Consumable Insert while "Only Consumable Insert used as filler" is checked, and
   values from the joint (Weld Build-Up's Joining Item and Join To Item). Whether the field can then be
   typed into is its separate Disabled when rule or Read-only (field-locks.ts). */
import { ewaccSourceField } from '../catalogs/option-sources';
import { formInputFields } from './form-fields';
import { WorkflowStage } from '../model/workflow-types';
import { Fabrication, FieldFill, lookupRuleField } from '../catalogs/field-catalog';
import { Job } from '../../data/jobs';
import { formConditionMatches } from '../conditions-logic/form-conditions';
import { stepOnlyReader } from './condition-context';
import { isDisabledByOwnRule } from './field-locks';
import { fieldActivation } from './signoff-type-form-rules';
import { effectiveFills } from './field-rules';
import { getWtnFillValue } from '../../future/weld-engineering/procedure-service/procedure-usage';
import { procedurePair } from './procedure-fields';

/* what a Prepopulated from the joint rule reads: the joint and its Fabrication values. Left out, a
   joint rule leaves its field alone. */
export interface JointValues {
  job: Job;
  fab: Fabrication;
}

/* the field's first fill rule that holds right now on this step. An EWACC rule holds only once EWACC
   has answered for the step (stage.ewacc, set when the joint page opens). */
export function activeFill(stage: WorkflowStage, key: string): FieldFill | undefined {
  if (!formInputFields(stage).some(f => f.key === key)) return undefined;
  const ctx = stepOnlyReader(stage);
  return effectiveFills(fieldActivation(stage, key))
    .find(fill => (fill.from !== 'ewacc' || !!stage.ewacc) && formConditionMatches(fill.when, ctx));
}

/* prepopulated right now */
export function isFilledByRule(stage: WorkflowStage, key: string): boolean {
  return !!activeFill(stage, key);
}

/* prepopulated right now by a rule that copies a value, not EWACC's (whose values a person picks
   among, or under a Foreman Override replaces): a GWP or WTN change leaves it alone (weld-cascade.ts),
   and it's never off-list (deviations.ts) */
export function isCopiedByRule(stage: WorkflowStage, key: string): boolean {
  const fill = activeFill(stage, key);
  return !!fill && fill.from !== 'ewacc';
}

function filledKeys(stage: WorkflowStage): string[] {
  return formInputFields(stage).map(f => f.key).filter(k => isFilledByRule(stage, k));
}

/* EWACC's value for field `key`: its one value, or with several the one already picked (blank until
   then); blank when it sent none; undefined (leave the field alone) before EWACC has been asked */
function ewaccValue(fill: FieldFill, stage: WorkflowStage, key: string): string | undefined {
  if (!stage.ewacc) return undefined;
  const values = stage.ewacc.values[fill.fieldKey] ?? [];
  if (values.length === 1) return values[0];
  const picked = stage.inputs[key] ?? '';
  return values.includes(picked) ? picked : '';
}

/* the value a fill brings in to field `key`; undefined leaves the field alone (a step or field with
   nothing recorded, or a joint rule without the joint). The WTN always sets its values, blank when
   GWP+WTN matches no procedure; the joint sets its value, blank when the joint has none. */
function fillValue(fill: FieldFill, stage: WorkflowStage, stages: WorkflowStage[], key: string, joint?: JointValues): string | undefined {
  if (fill.from === 'ewacc') return ewaccValue(fill, stage, key);
  if (fill.from === 'joint') return joint ? lookupRuleField(fill.fieldKey)?.get(joint.job, stages, joint.fab) ?? '' : undefined;
  if (fill.from === 'wtn') {
    const { gwp, wtn } = procedurePair(stage);
    return getWtnFillValue(gwp, wtn, fill.fieldKey);
  }
  if (fill.from === 'thisStep') return stage.inputs[fill.fieldKey] || undefined;
  const src = stages.find(s => s.id === fill.stepId);
  return src?.signoffInputs[fill.fieldKey] || src?.inputs[fill.fieldKey] || undefined;
}

/* Values to copy in: a fill that holds now but didn't before the change, or whose source value
   changed since, copies its source when that differs from what the step holds; so does any fill on a
   disabled field, which can't have been typed over, and any fill from the joint, which mirrors it. A
   fill on a field that can be typed into, which went on holding with the same source, leaves the field
   alone, so a value typed over it stays. */
function passValues(before: WorkflowStage, stage: WorkflowStage, stages: WorkflowStage[], joint?: JointValues): Record<string, string> {
  const values: Record<string, string> = {};
  for (const key of filledKeys(stage)) {
    const fill = activeFill(stage, key)!;
    const value = fillValue(fill, stage, stages, key, joint);
    const held = activeFill(before, key);
    const unchanged = fill.from !== 'joint' && !isDisabledByOwnRule(stage, key) && !!held
      && JSON.stringify(held) === JSON.stringify(fill) && fillValue(held, before, stages, key, joint) === value;
    if (!unchanged && value !== undefined && value !== (stage.inputs[key] ?? '')) values[key] = value;
  }
  return values;
}

/* A fill can feed another (the WTN sets PH Min to NC, which makes Actual PH Min NC), so the passes
   repeat until nothing changes; this caps them in case two rules feed each other */
const MAX_PASSES = 5;

/* The values a change on the step brings in: each fill that starts holding or whose source changed
   copies its source's value, and a field prepopulated before the change but not after it is blanked.
   `released` lists the blanked ones. `joint` is what Prepopulated from the joint rules read. */
export function fillChanges(before: WorkflowStage, after: WorkflowStage, stages: WorkflowStage[], joint?: JointValues):
    { values: Record<string, string>; released: string[] } {
  const values: Record<string, string> = {};
  let current = after;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const next = passValues(before, current, stages, joint);
    if (!Object.keys(next).length) break;
    Object.assign(values, next);
    current = { ...current, inputs: { ...current.inputs, ...next } };
  }
  const released = filledKeys(before).filter(k => !isFilledByRule(current, k));
  for (const key of released) if (current.inputs[key]) values[key] = '';
  return { values, released };
}

/* the step uses EWACC: one of its fields has a Prepopulated from EWACC rule (whether or not it holds now) */
export function usesEwacc(stage: WorkflowStage): boolean {
  return formInputFields(stage).some(f => effectiveFills(fieldActivation(stage, f.key)).some(fill => fill.from === 'ewacc'));
}

/* the field has a Prepopulated from EWACC rule, whether or not it holds now (typed by hand under an
   engineering override) */
export function hasEwaccRule(stage: WorkflowStage, key: string): boolean {
  return effectiveFills(fieldActivation(stage, key)).some(fill => fill.from === 'ewacc');
}

/* the values EWACC sent that the field's droplist offers: those of the EWACC field its Options from
   names, else of the EWACC field its Prepopulated from EWACC rule fills from. undefined when EWACC
   hasn't been asked, or another rule (e.g. Fit's Consumable Insert) is the one filling it now. */
export function ewaccChoices(stage: WorkflowStage, f: { key: string; optionsFrom?: string }): string[] | undefined {
  if (!stage.ewacc) return undefined;
  const fill = activeFill(stage, f.key);
  if (fill && fill.from !== 'ewacc') return undefined;
  const field = ewaccSourceField(f.optionsFrom) ?? (fill?.from === 'ewacc' ? fill.fieldKey : undefined);
  return field ? stage.ewacc.values[field] ?? [] : undefined;
}

/* what EWACC's rules put in right now, over whatever the fields hold (e.g. a pick from the full
   list under a Foreman Override) */
export function ewaccInputs(stage: WorkflowStage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of formInputFields(stage)) {
    const fill = activeFill(stage, f.key);
    const value = fill?.from === 'ewacc' ? ewaccValue(fill, stage, f.key) : undefined;
    if (value !== undefined) out[f.key] = value;
  }
  return out;
}

/* the step with its fills applied, e.g. after EWACC or an engineering override set its values, or
   (the same step as before and after) when the form opens, so the joint's values go in */
export function withFills(before: WorkflowStage, after: WorkflowStage, stages: WorkflowStage[], joint?: JointValues): WorkflowStage {
  const { values } = fillChanges(before, after, stages, joint);
  return Object.keys(values).length ? { ...after, inputs: { ...after.inputs, ...values } } : after;
}
