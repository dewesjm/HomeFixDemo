/* What built-in rules read a Signoff Form field by its key, or its choices by their stored values.
   Admin > Signoff Form Fields shows this in a field's Edit dialog instead of locking the field
   (AGENTS.md: seeded data is configuration), so an admin knows what a change or Inactive would affect.
   Keep it in step with the code: a rule that starts or stops reading a field updates its line here. */

import { deviationsOn } from '../deviation-logic/deviations-switch';

/* the texts that mention deviations have a second wording while they're switched off (Admin > Feature
   Toggles), so the lines are built on each read */
function fieldUses(on: boolean): Record<string, string> {
  const PH_IP_REQUIREMENT = on
    ? 'Its Actual is checked against it as a number (out of range = a deviation, unless a field Check blocks it); NC makes its Actual NC and locked.'
    : 'NC makes its Actual NC and locked.';
  const PH_IP_ACTUAL = on
    ? 'Checked against its PH/IP requirement (out of range = a deviation, unless a field Check blocks it); while it reads NC, no error is shown on it.'
    : 'While it reads NC, no error is shown on it.';
  const OFF_LIST_FILLER = on
    ? "A value the WTN doesn't allow is a deviation; "
    : "A value the WTN doesn't allow is recorded with the Foreman Override that opened the list; ";
  return {
    weldProcedure: `The WTN and Filler Metal Type/Size lists follow the GWP picked here; the WTN fill, filler checks${on ? ' and deviations' : ''} read it.`,
    wtn: `Filler Metal Type/Size lists, the Weld Process and PH/IP fills and the filler ${on ? 'deviation ' : ''}check read the WTN.`,
    weldProcess: 'Filled from the WTN by its stored value.',
    phMin: PH_IP_REQUIREMENT, phMax: PH_IP_REQUIREMENT, ipMin: PH_IP_REQUIREMENT, ipMax: PH_IP_REQUIREMENT,
    actualPhMin: PH_IP_ACTUAL, actualPhMax: PH_IP_ACTUAL, actualIpMin: PH_IP_ACTUAL, actualIpMax: PH_IP_ACTUAL,
    fillerMetalType: OFF_LIST_FILLER + 'Root copies Fit\'s Consumable Insert into it when Only Consumable Insert is checked.',
    fillerMetalSize: OFF_LIST_FILLER + 'Root copies Fit\'s Consumable Insert into it when Only Consumable Insert is checked.',
    consumableInsertOnly: 'Checked, Root\'s Filler Metal Type/Size/MIC come from Fit\'s Consumable Insert.',
    qualificationCheck: on
      ? 'Shows the qualification check, worked out by code; a failed check is a deviation.'
      : 'Shows the qualification check, worked out by code; a failed check locks the form and blocks signing.',
    performed5x: 'Yes signs Root NDT 5X/VT as 5X SAT together with Root.',
    idAccessible: 'The inner-surface (ID accessible) attribute rules read the answer.',
    degreeRt: 'Checked against the joint\'s required RT degree.',
    repairType: 'Repair routing: Cut sends the joint back to Fit, and other codes follow Routing Settings.',
    allowableThicknessExceededN1: 'Checked, the Repair goes on to that phase\'s RT/UT.',
    allowableThicknessExceededN23: 'Checked, the Repair goes on to that phase\'s RT/UT.',
    releaseToWelding: 'Unchecked holds the joint for Fit-Up Release.',
    deferTack: 'Read once Fit is signed (Defer Tack).',
    type: 'The routing\'s Type droplist: picking a Type loads that Type\'s form.',
    decision: 'SAT/UNSAT decides where the joint goes next.',
    affectedItem: 'Drawn by its own code: the joint members a build-up affects.',
    affectedMicVerified1: 'Drawn by Affected Item, beside its joint member.',
    affectedMicVerified2: 'Drawn by Affected Item, beside its joint member.',
    references: 'Drawn by its own code: the joint\'s References.',
    signoffHistory: 'Drawn by its own code: the joint\'s History table.',
    comments: 'Saved with the sign-off.',
  };
}

const CHOICE_USES: Record<string, string> = {
  weldProcess: 'The WTN fills Weld Process by stored value: a removed choice can no longer be filled.',
  performed5x: 'Root NDT 5X/VT signs with Root when the answer is stored as yes.',
  idAccessible: 'The attribute rules read the stored yes / no.',
  degreeRt: 'The required RT degree check compares these stored values.',
};

/* the built-in rules that read the field ('' = none) */
export function fieldCodeUses(key: string): string {
  const uses = fieldUses(deviationsOn())[key];
  if (uses) return uses;
  if (key.startsWith('verify')) return 'A verify row: checked against the joint value its step names.';
  if (key.startsWith('override')) return 'A weld override value from the WTN (switched off).';
  return '';
}

/* the built-in rules that read the field's choices by stored value ('' = none) */
export const choiceCodeUses = (key: string) => CHOICE_USES[key] ?? '';
