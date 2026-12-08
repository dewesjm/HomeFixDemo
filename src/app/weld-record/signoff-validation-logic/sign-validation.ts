/* What stops a step from being signed. Every problem shows somewhere: a red message on a field of the
   sign-off form (after a sign attempt or on blur), or, with no field, a line beside Signoff. Field
   errors are keyed `${stageId}:${fieldKey}`; Type uses a synthetic key (__inspectionType). */
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { FormField, isVerifyRow } from '../catalogs/field-catalog';
import { typeNotAllowedError } from '../attribute-codes-logic/type-allowed';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { checksFabrication } from '../fabrication-logic/fabrication-steps';
import { DEGREE_RT_KEY, formRtDegree, rtDegrees } from '../signoff-forms-logic/rt-degree-minimum';
import { inspectionTypeRequired } from '../signoff-forms-logic/stage-rules';
import { isRejected, rejectionFieldKeys } from '../routing-logic/rejection';
import { standardRequiredMessage } from '../signoff-forms-logic/field-rules';
import { DrawnFieldRule, drawnFieldRule, visibleSignoffFields, withoutHiddenAnswers } from '../signoff-forms-logic/shown-fields';
import { formReader } from '../signoff-forms-logic/condition-context';
import { formatError } from './field-format';
import { fieldsCheckedAgainst, stageCheckError } from './field-checks';
import { FormReader } from '../conditions-logic/form-conditions';
import { QUAL_CHECK_FAILED, qualCheckLocked } from '../qualifications-logic/qual-check-lock';

export interface SignContext {
  job: Job | undefined;
  fab: Record<string, string>;
  fabErrors: Record<string, string>;
  visibleFields: FormField[];
  /* the joint's steps, for conditions that read another step */
  stages?: WorkflowStage[];
  /* how many References the joint has */
  referenceCount?: number;
}

/* a field drawn by its own component, as its form's rules have it right now */
const drawnRule = (stage: WorkflowStage, ctx: SignContext, key: string): DrawnFieldRule =>
  drawnFieldRule(stage, formReader(stage, ctx.job, ctx.stages ?? [], ctx.fab), key);

const REJECTED_NO_TARGET = 'This signoff is rejected, and rejecting needs a Reject routes to target in Admin > Routing Settings';

/* signing now would be a rejection (answers hidden on the form don't count), and the routing has no Reject routes to */
function rejectedWithoutTarget(stage: WorkflowStage, ctx: SignContext): boolean {
  if (!ctx.job || stage.rejectToStage) return false;
  const stages = ctx.stages ?? [];
  return isRejected(withoutHiddenAnswers(stage, ctx.job, stages, ctx.fab), ctx.job, stages, ctx.fab);
}

/* A shown Degree of RT Performed below an Attribute Code Exceptions minimum on the routing, when that minimum
   is higher than the form's At least checks ask for (they give their own error): compared as plain
   numbers of degrees, NA or blank counting as none. '' when it is enough. */
function attributeRtError(stage: WorkflowStage, ctx: FormReader): string {
  const min = stage.attributeRules?.minRt ?? 0;
  const value = stage.inputs[DEGREE_RT_KEY];
  return min > formRtDegree(stage, ctx) && rtDegrees(value) < min ? `Degree of RT Performed must be at least ${min}` : '';
}

/* the error for a required field left empty (a verify-grid row left unchecked): its definition's
   message, or the standard wording */
export function requiredError(f: FormField): string {
  return f.requiredMessage || standardRequiredMessage(f.key, f.label);
}

/* a typed value's Format error, else its first failing Check (field-checks.ts; only with the step and
   its condition context); '' = none */
function valueError(field: FormField, val: string | undefined, stage?: WorkflowStage, condCtx?: FormReader): string {
  return formatError(field, val) || (stage && condCtx ? stageCheckError(stage, field, val, condCtx) : '');
}

/* a verify grid's shown rows that are required and not checked */
function unverifiedRows(stage: WorkflowStage, ctx: SignContext): FormField[] {
  return ctx.visibleFields.filter(f => isVerifyRow(f.key) && f.required && stage.inputs?.[f.key] !== 'yes');
}

/* required fields stored with the sign-off (visibleSignoffFields) that are left empty */
function missingSignoffFields(stage: WorkflowStage, ctx: SignContext) {
  return visibleSignoffFields(stage, ctx.job, ctx.fab, ctx.stages ?? []).filter(f => f.required
    && (f.type === 'checkbox' ? stage.signoffInputs[f.key] !== 'yes' : (stage.signoffInputs[f.key] ?? '').trim().length === 0));
}

/* the line beside Signoff while the Fabrication panel has errors on a step that checks it */
export const FABRICATION_PROBLEM = 'Fix the Fabrication fields marked in red';

/* One thing stopping a signoff: a red message on a drawn field of the sign-off form (`field`, the key
   after `${stageId}:`), or with no `field`, a line beside Signoff */
export interface SignProblem { field?: string; message: string }

/* Every check on the step itself, run once; stageFieldErrors() and generalSignProblems() each read
   their part. Holds and locked earlier steps are the caller's to check first. On a field, a later
   problem replaces an earlier one. */
export function signProblems(stage: WorkflowStage, ctx: SignContext): SignProblem[] {
  const out: SignProblem[] = [];
  const onField = (field: string, message: string) => out.push({ field, message });

  if (inspectionTypeRequired(stage) && !stage.inspectionType) onField('__inspectionType', 'Select the type of work performed');
  const typeError = typeNotAllowedError(stage, { job: ctx.job, stages: ctx.stages ?? [], fab: ctx.fab });
  if (typeError) onField('__inspectionType', typeError);

  /* Fabrication: its fields are red on the Fabrication panel all the time; a step that checks it
     stops on any of them, with a line beside Signoff */
  if (checksFabrication(stage.id) && Object.keys(ctx.fabErrors).length) out.push({ message: FABRICATION_PROBLEM });
  if (qualCheckLocked(stage, ctx.job, ctx.stages ?? [], ctx.fab)) out.push({ message: QUAL_CHECK_FAILED });
  const unverified = unverifiedRows(stage, ctx);

  /* the shown fields, required as their rules say now (a definition's field need not be in the template),
     then their Format and their Checks (field-checks.ts) */
  const condCtx = formReader(stage, ctx.job, ctx.stages ?? [], ctx.fab);
  for (const f of ctx.visibleFields) {
    const val = stage.inputs?.[f.key];
    if (f.required && (f.type === 'checkbox' ? val !== 'yes' : val === undefined || val === null || val === '')) onField(f.key, requiredError(f));
    const problem = f.disabled ? '' : valueError(f, val, stage, condCtx);
    if (problem) onField(f.key, problem);
  }
  for (const f of unverified) onField(f.key, requiredError(f));

  /* a rejection with nowhere to go: on the shown fields its Rejected when reads, else beside Signoff */
  if (rejectedWithoutTarget(stage, ctx)) {
    const on = rejectionFieldKeys(stage).filter(k => ctx.visibleFields.some(f => f.key === k));
    if (on.length) on.forEach(k => onField(k, REJECTED_NO_TARGET));
    else out.push({ message: REJECTED_NO_TARGET });
  }

  const references = drawnRule(stage, ctx, 'references');
  if (references.required && !ctx.referenceCount) onField('references', references.requiredMessage || standardRequiredMessage('references', 'References'));

  const rt = ctx.visibleFields.some(f => f.key === DEGREE_RT_KEY && !f.disabled) ? attributeRtError(stage, condCtx) : '';
  if (rt) onField(DEGREE_RT_KEY, rt);
  for (const f of missingSignoffFields(stage, ctx)) onField(f.key, requiredError(f));
  for (const f of visibleSignoffFields(stage, ctx.job, ctx.fab, ctx.stages ?? [])) {
    const val = stage.signoffInputs[f.key];
    const problem = f.disabled ? '' : valueError(f, val, stage, condCtx);
    if (problem) onField(f.key, problem);
  }
  return out;
}

/* every field error on the step, for highlighting after a sign attempt; empty = no field errors */
export function stageFieldErrors(stage: WorkflowStage, ctx: SignContext): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const p of signProblems(stage, ctx)) if (p.field) errors[`${stage.id}:${p.field}`] = p.message;
  return errors;
}

/* the problems with no field on the sign-off form, for the lines beside Signoff */
export function generalSignProblems(stage: WorkflowStage, ctx: SignContext): string[] {
  return signProblems(stage, ctx).filter(p => !p.field).map(p => p.message);
}

/* `errors` after a select field changes: its error is cleared, except a value its Checks (or an
   Attribute Code Exceptions Degree of RT minimum) reject, which is flagged right away. `stage` is the
   live stage, `fields` its shown fields. */
export function errorsAfterSelect(errors: Record<string, string>, stage: WorkflowStage | undefined, stageId: string, fieldKey: string,
    fields: FormField[], condCtx: FormReader | undefined): Record<string, string> {
  const key = `${stageId}:${fieldKey}`;
  const next = { ...errors };
  delete next[key];
  const field = fields.find(f => f.key === fieldKey);
  const value = stage?.inputs[fieldKey];
  if (!stage || !condCtx || !field || field.disabled || !value) return next;
  const problem = stageCheckError(stage, field, value, condCtx) || (fieldKey === DEGREE_RT_KEY ? attributeRtError(stage, condCtx) : '');
  if (problem) next[key] = problem;
  return next;
}

/* `errors` without the step's messages a change made moot: on a field it hid, or on a field that's
   empty but no longer required (e.g. "Select at least one Affected Item" on one joint member once the
   other is ticked). `fields` = the step's shown fields now; `stage` is the live stage. */
export function withoutMootErrors(errors: Record<string, string>, stage: WorkflowStage | undefined, stageId: string, fields: FormField[]): Record<string, string> {
  if (!stage) return errors;
  const shown = new Map(fields.map(f => [f.key, f]));
  const next = { ...errors };
  for (const { key } of formInputFields(stage)) {
    const errorKey = `${stageId}:${key}`;
    if (!(errorKey in next)) continue;
    const f = shown.get(key);
    if (!f || (!f.required && !stage.inputs[key])) delete next[errorKey];
  }
  return next;
}

/* `errors` after one field loses focus: its required / Format / Checks are redone (Checks when
   `condCtx` is given), and so are Format and Checks on the step's other filled-in fields whose Checks
   compare with it (e.g. Actual PH Max against Actual PH Min), from `fields`, the step's shown fields.
   `stage` is the live stage, not a possibly stale copy from the click handler. */
export function errorsAfterBlur(errors: Record<string, string>, stage: WorkflowStage | undefined, stageId: string, field: FormField,
    condCtx?: FormReader, fields: FormField[] = []): Record<string, string> {
  const key = `${stageId}:${field.key}`;
  const val = stage?.inputs?.[field.key];
  const next = { ...errors };
  delete next[key];
  if (field.required && (val === undefined || val === null || val === '')) next[key] = requiredError(field);
  const format = valueError(field, val, stage, condCtx);
  if (format) next[key] = format;
  if (!stage) return next;
  const dependents = fieldsCheckedAgainst(stage, field.key, fields.filter(f => !f.disabled).map(f => f.key));
  for (const dep of fields.filter(f => dependents.includes(f.key))) {
    const depVal = stage.inputs?.[dep.key];
    if (depVal === undefined || depVal === null || depVal === '') continue;
    const depKey = `${stageId}:${dep.key}`;
    const problem = valueError(dep, depVal, stage, condCtx);
    if (problem) next[depKey] = problem; else delete next[depKey];
  }
  return next;
}
