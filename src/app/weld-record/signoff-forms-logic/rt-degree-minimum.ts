/* The Degree of RT Performed an RT signoff needs, for its "(Required: N)" label: the highest of its
   Signoff Type Form's At least checks that apply (seeded: the joint's RT Degree Root or Final, by the
   routing) and any Attribute Code Exceptions minimum on the routing. NA or blank counts as none. The
   form's checks give their own errors (field-checks.ts); the attribute minimum's error is
   sign-validation.ts's. */
import { WorkflowStage } from '../model/workflow-types';
import { FormReader } from '../conditions-logic/form-conditions';
import { atLeastRequired } from '../signoff-validation-logic/field-checks';

export const DEGREE_RT_KEY = 'degreeRt';

/* a Degree of RT as a number; NA or blank is 0 */
export function rtDegrees(value: string | undefined): number {
  const n = Number(value);
  return value && Number.isFinite(n) ? n : 0;
}

/* the form's At least checks on Degree of RT Performed, right now (0 = none) */
export function formRtDegree(stage: WorkflowStage, ctx: FormReader): number {
  return atLeastRequired(stage, DEGREE_RT_KEY, ctx);
}

/* '' when nothing is required */
export function rtDegreeRequired(stage: WorkflowStage, ctx: FormReader): string {
  const required = Math.max(formRtDegree(stage, ctx), stage.attributeRules?.minRt ?? 0);
  return required ? String(required) : '';
}
