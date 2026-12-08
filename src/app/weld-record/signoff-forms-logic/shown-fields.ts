/* Fields shown by the selected Type form, resolved from the catalog at read time. The joint page adds runtime options on top (signoff-validation-logic/stage-form.ts);
   History and Correct use these as they are, so all three list the same fields. */
import { formSignoffFields } from './form-fields';
import { FormField } from '../catalogs/field-catalog';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { lookupCatalogField } from '../catalogs/field-catalog';
import { FormReader, formConditionMatches } from '../conditions-logic/form-conditions';
import { formReader } from './condition-context';
import { rejectionFieldKeys } from '../routing-logic/rejection';
import { getActivationForStep } from './signoff-type-form-rules';
import { DEFINITION_REMOVAL_NOTES } from './stage-rules';
import { effectiveDisabledIf, effectiveShowIf, isRequiredNow, requiredMessageProp } from './field-rules';
import { drawnByOwnForm } from './signoff-parts';
import { INSPECTING_KEY, inspectingValue } from './inspecting';

type Fab = Record<string, string>;

export interface DrawnFieldRule {
  shown: boolean;
  disabled: boolean;
  required: boolean;
  requiredMessage?: string;
}

/* A field drawn by its own component (Inspection Results, Affected Item and its MIC rows, References,
   Signoff History): the same Show when, Disabled when and Required rules as any other field. Not on
   the form = not shown. */
export function drawnFieldRule(stage: WorkflowStage, condCtx: FormReader, key: string): DrawnFieldRule {
  const act = getActivationForStep(stage).fields.find(a => a.key === key);
  if (!act) return { shown: false, disabled: false, required: false };
  const show = effectiveShowIf(act);
  const shown = !show || formConditionMatches(show, condCtx);
  const disabled = effectiveDisabledIf(act);
  return { shown, disabled: !!disabled && formConditionMatches(disabled, condCtx), required: shown && isRequiredNow(act, condCtx), ...requiredMessageProp(act) };
}

/* Inspecting as the form shows it: its value when the Type form lists the field, its Show when holds, the
   field is Active and the routing inspects something; '' otherwise */
export function shownInspecting(stage: WorkflowStage, job: Job | undefined, stages: WorkflowStage[], fab: Fab): string {
  if (lookupCatalogField(INSPECTING_KEY)?.inactive) return '';
  if (!drawnFieldRule(stage, formReader(stage, job, stages, fab), INSPECTING_KEY).shown) return '';
  return inspectingValue(stage, stages);
}

/* The stage as signing reads it: a hidden field its Rejected when reads, or a hidden checkbox routing
   reads, counts as never answered, like a form that doesn't list it. */
export function withoutHiddenAnswers(stage: WorkflowStage, job: Job | undefined, stages: WorkflowStage[], fab: Fab): WorkflowStage {
  const acts = getActivationForStep(stage).fields;
  const ctx = formReader(stage, job, stages, fab);
  const hidden = (key: string) => acts.some(a => a.key === key) && !drawnFieldRule(stage, ctx, key).shown;
  const drop = (values: Record<string, string>, keys: string[]) => Object.fromEntries(Object.entries(values).filter(([k]) => !keys.includes(k)));
  const keys = [...new Set([...Object.keys(DEFINITION_REMOVAL_NOTES), ...rejectionFieldKeys(stage)])].filter(hidden);
  return {
    ...stage,
    ...(keys.length ? { inputs: drop(stage.inputs, keys), signoffInputs: drop(stage.signoffInputs, keys) } : {}),
  };
}

/* The definition's active fields whose Show when holds, each required and disabled as its rules say right now */
export function definedFields(stage: WorkflowStage, condCtx: FormReader): FormField[] {
  return getActivationForStep(stage).fields.flatMap(act => {
    const cat = lookupCatalogField(act.key);
    if (!cat || cat.inactive || drawnByOwnForm(stage, act.key)) return [];
    const show = effectiveShowIf(act);
    if (show && !formConditionMatches(show, condCtx)) return [];
    const disabledCond = effectiveDisabledIf(act);
    const disabled = !!disabledCond && formConditionMatches(disabledCond, condCtx);
    const method = condCtx('ndtRoot').toUpperCase();
    const inspectionQuestion = cat.key === 'performed5x' && (method === 'VT' || method === '5X') ? {
      label: `Did you perform ${method} inspection and was it successful?`,
      options: [{ label: `No I didn't perform ${method}`, value: 'no' }, { label: `Yes I performed ${method} and it was successful`, value: 'yes' }],
    } : {};
    return [{ ...cat, ...inspectionQuestion, required: isRequiredNow(act, condCtx), ...requiredMessageProp(act), ...(cat.disabled || disabled ? { disabled: true } : {}) }];
  });
}

/* The step's fields as the joint page shows them, without runtime options; History and Correct
   list these. A routing without a Type form has no fields. */
export function fieldsShown(stage: WorkflowStage, job: Job, stages: WorkflowStage[] = [], fab: Fab = {}): FormField[] {
  const ctx = formReader(stage, job, stages, fab);
  return definedFields(stage, ctx);
}

/* The fields stored with the sign-off (signoffInputs) rather than on the routing: Comments on any
   routing, and Consumable Insert / Backing Ring / Defer Tack on Pre-Fit and Fit. The ones the Type
   form lists, each shown when its condition is met (the insert and ring fields when the joint design
   needs them), with whether it's required and disabled right now. `stages` = the joint's routings, for
   rules that read another routing's answers. */
export function visibleSignoffFields(stage: WorkflowStage, job: Job | undefined, fab: Fab, stages: WorkflowStage[] = []): FormField[] {
  const activation = getActivationForStep(stage);
  const condCtx = formReader(stage, job, stages, fab);
  return formSignoffFields(stage).flatMap(f => {
    const act = activation.fields.find(a => a.key === f.key);
    if (!act) return [];
    const cond = effectiveShowIf(act);
    if (cond && !formConditionMatches(cond, condCtx)) return [];
    const disabledCond = effectiveDisabledIf(act);
    return [{ ...f, required: isRequiredNow(act, condCtx), ...requiredMessageProp(act), ...(disabledCond && formConditionMatches(disabledCond, condCtx) ? { disabled: true } : {}) }];
  });
}
