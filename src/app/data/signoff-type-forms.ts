/* Admin > Signoff Type Forms rows: one definition per Type (Admin > Signoff Types), matched by the
   Type's value. Each says which catalog fields the Type's form has, under what conditions, and how the
   form lays them out (line numbers, widths, headings, where Inspection Results goes, see
   weld-record/signoff-forms-logic/definition-layout.ts). The model, the starting definitions, load and
   save (localStorage). The rules that read them are in
   weld-record/signoff-forms-logic/signoff-type-form-rules.ts. */
import { repairCodesVersion } from './repair-codes';
import { RECORD_VERIFICATION, signoffFormFieldsVersion } from './signoff-form-fields';
import { settingsKey } from './storage-keys';
import type { JointType } from './jobs';
import { ET_TYPE, WELD_BUILDUP_TYPE } from './signoff-types';
import { ConditionGroup } from '../weld-record/conditions-logic/condition-group';
import { all, any, is } from '../weld-record/conditions-logic/condition-builders';
import { selfKey } from '../weld-record/conditions-logic/form-conditions';
import { type FieldFill } from '../weld-record/catalogs/field-catalog';
import { ENGINEERING_OVERRIDE_KEY, REJECTED_PHASE_NQC_UTRT_KEY, REJECTED_PHASE_UTRT_KEY, ROUTING_ID_KEY } from '../weld-record/signoff-forms-logic/stage-property-keys';
import { FILLER_KEYS } from '../weld-record/signoff-forms-logic/weld-fields';

/* One activated field within a step, with all of its rules: nothing comes from Admin > Signoff Form Fields */
export interface FieldActivation {
  key: string;
  showIf?: ConditionGroup;
  disabledIf?: ConditionGroup;
  /* Prepopulated from rules, tried in order (the first that holds fills the field) */
  fills?: FieldFill[];
  required?: boolean;
  /* required only while this holds; unset or empty = always */
  requiredIf?: ConditionGroup;
  /* the error shown when it's required and left empty (or unchecked); unset = the standard wording */
  requiredMessage?: string;
  /* Checks on the value typed in, in order (signoff-validation-logic/field-checks.ts): the first that
     fails is the field's error and blocks signing */
  checks?: FieldCheck[];
  /* the form line it's drawn on: items with the same number sit side by side, in list order. The
     list is kept sorted by it (one count for the whole form, headings included) */
  line?: number;
  /* the most it's drawn wide, in pixels (narrow screens shrink it); unset = it shares its line's width */
  width?: number;
  /* a heading item, not a field: its text (may be blank for a box), and whether it starts a new box */
  heading?: string;
  newBox?: boolean;
}

/* heading items' keys start with this, so they never match a catalog field */
export const HEADING_KEY_PREFIX = 'heading:';

/* the signoff section's fields, placed in the form by the Layout list like any field: Type and Comments */
export const TYPE_KEY = 'type';
export const COMMENTS_KEY = 'comments';


/* ── Checks ──
   A field's value compared with a number, another field on the form, or a joint detail. Numbers are
   compared as numbers; NC or blank on either side skips the comparison (blank is the Required rule's). */
export type CheckRule = 'atLeast' | 'atMost' | 'between' | 'equals' | 'notEquals';
export type CheckOperand =
  | { from: 'number'; value: string }
  | { from: 'field'; key: string }
  | { from: 'jointDetail'; key: string };
export interface FieldCheck {
  rule: CheckRule;
  /* what it's compared with; for between, the low end */
  value: CheckOperand;
  /* between only: the high end */
  high?: CheckOperand;
  /* checked only while this holds; unset or empty = always */
  when?: ConditionGroup;
  /* the error shown when it fails; unset = the standard wording */
  message?: string;
}

export interface TypeDefinition {
  /* the Type's value (Signoff Types) */
  typeId: string;
  fields: FieldActivation[];
}

/* ── Condition shorthands ── */
/* Weld Process and the PH/IP requirements come from the WTN, and GWP, WTN and Filler Metal Type/Size
   from EWACC, except under an engineering override (EWACC sent nothing, the values are typed) */
const ENGINEERING_OVERRIDE_OFF: ConditionGroup = all(is(selfKey(ENGINEERING_OVERRIDE_KEY), ''));
const fillFromWtn = (fieldKey: string): FieldFill => ({ from: 'wtn', fieldKey, when: ENGINEERING_OVERRIDE_OFF });
const fillFromEwacc = (fieldKey: string): FieldFill => ({ from: 'ewacc', fieldKey, when: ENGINEERING_OVERRIDE_OFF });
/* an actual is NC, and can't be typed, while its requirement is NC */
const ifNc = (requirement: string): ConditionGroup => all(is(selfKey(requirement), 'NC'));
/* an Actual PH/IP between its requirement pair, with the wording the warning had before checks */
const betweenFields = (low: string, high: string): FieldCheck[] =>
  [{ rule: 'between', value: { from: 'field', key: low }, high: { from: 'field', key: high }, message: 'Out of Range' }];
/* an Actual Max no lower than its Actual Min */
const notBelow = (minKey: string, message: string): FieldCheck =>
  ({ rule: 'atLeast', value: { from: 'field', key: minKey }, message });
/* Degree of RT Performed: at least the joint's RT Degree for the phase, on that phase's RT/UT routing
   (regular or NQC) */
const atLeastJointRt = (detail: 'rtRoot' | 'rtFinal', phase: 'root' | 'final'): FieldCheck =>
  ({ rule: 'atLeast', value: { from: 'jointDetail', key: detail }, when: all(is(selfKey(ROUTING_ID_KEY), `${phase}-ndt-utrt`, `nqc-${phase}-ndt-utrt`)) });
const ncFrom = (requirement: string): FieldFill => ({ from: 'thisStep', fieldKey: requirement, when: ifNc(requirement) });
const fieldIs = (key: string, equals: string): ConditionGroup => all(is(selfKey(key), equals));
const jointIs = (key: string, equals: string): ConditionGroup => all(is(key, equals));
/* Fit-Up Insp's verified checkboxes that show only when their Fabrication value applies (required too) */
const STARTING_RULES_VERIFY = {
  verifyMic1: { required: true, showIf: jointIs('part1Traceability', 'Yes') },
  verifyMic2: { required: true, showIf: jointIs('part2Traceability', 'Yes') },
  verifyRevisedJointDesign: { required: true, showIf: jointIs('revisedJointDesignEntered', 'Yes') },
};
const ndtRootInspection: ConditionGroup = all(is('ndtRoot', '5X', 'VT'));
/* Tack's filler is hidden when a consumable insert is used, and when neither part requires
   material traceability (Yes/No fields in catalogs/field-catalog.ts) */
const tackFiller: ConditionGroup = all(is('consumableInsertRequired', 'No'), is('controlledMaterial', 'Yes'));

/* an item that shares the line of the item before it; written by the seed shorthand `same` below and
   turned into line numbers by numberLines() */
type SameLineItem = FieldActivation & { sameLine?: boolean };

/* every item without a line number gets one: the line of the item before when it's marked to share
   it, else the next number */
export function numberLines(items: SameLineItem[]): FieldActivation[] {
  let last = 0, max = 0;
  return items.map(({ sameLine, ...a }) => {
    const line = a.line ?? (sameLine && last ? last : max + 1);
    last = line;
    max = Math.max(max, line);
    return { ...a, line };
  });
}

/* layout shorthands: a field on the same line as the one before (and its width), a heading, a heading
   that starts a box, Inspection Results */
const same = (key: string, width?: number): SameLineItem => ({ key, sameLine: true, ...(width ? { width } : {}) });
const heading = (id: string, text: string): FieldActivation => ({ key: HEADING_KEY_PREFIX + id, heading: text });
const box = (id: string, text = ''): FieldActivation => ({ key: HEADING_KEY_PREFIX + id, heading: text, newBox: true });
const INSPECTION_RESULTS: FieldActivation = { key: 'result' };
/* the signer's quals checked against the joint's condition quals (Admin > Qualifications) */
const QUAL_CHECK: FieldActivation = { key: 'qualificationCheck' };
const TYPE: FieldActivation = { key: TYPE_KEY };
/* what the inspection routing inspects, read-only, under Type */
const INSPECTING: FieldActivation = { key: 'inspecting' };
const COMMENTS: FieldActivation = { key: COMMENTS_KEY };
const SIGNOFF_HISTORY: FieldActivation = { key: 'signoffHistory' };
/* Comments under forms that end in a box: a box of its own, so it isn't drawn inside the last one */
const BOXED_COMMENTS: FieldActivation[] = [box('comments'), COMMENTS];

/* Insert and ring fields: shown when the joint design requires each (STARTING_RULES) */
const INSERT_FIELDS: FieldActivation[] = [
  { key: 'consumableInsertType' }, same('consumableInsertSize'), same('consumableInsertId'),
];
const RING_FIELDS: FieldActivation[] = [
  { key: 'backingRingType' }, same('backingRingId'),
];

/* the welding steps' boxes; Root's Only Consumable Insert goes between
   the GWP line and the filler, its 5X question at the end */
function weldFields(beforeFiller: FieldActivation[] = [], atEnd: FieldActivation[] = []): FieldActivation[] {
  return [
    box('weld'), { key: 'weldProcedure', width: 320 }, same('wtn', 320), same('weldProcess', 200),
    ...beforeFiller,
    { key: 'fillerMetalType', width: 160 }, same('fillerMetalSize', 160), same('fillerMetalMic', 240),
    box('preheat', 'Preheat/Interpass'),
    heading('requirements', 'Requirements'), { key: 'phMin', width: 150 }, same('phMax', 150), same('ipMin', 150), same('ipMax', 150),
    ...['overridePhMin', 'overridePhMax', 'overrideIpMin', 'overrideIpMax', 'overrideNote'].map(key => ({ key })),
    heading('actuals', 'Actuals'), { key: 'actualPhMin', width: 150 }, same('actualPhMax', 150), same('actualIpMin', 150), same('actualIpMax', 150),
    box('position'), { key: 'weldPosition', width: 200 },
    ...atEnd,
  ];
}
const WELD_FIELDS = weldFields();

/* Root's filler follows Fit's Consumable Insert, and can't be typed, while "Only Consumable Insert
   used as filler" is checked (the checkbox is only on Root); otherwise Type/Size come from EWACC, as
   on every welding Type (the second rule) */
const insertOnly: ConditionGroup = fieldIs('consumableInsertOnly', 'yes');
const fromInsert = (insertKey: string, ewaccKey?: string): Partial<FieldActivation> => ({
  fills: [
    { stepId: 'fit', fieldKey: insertKey, when: insertOnly },
    ...(ewaccKey ? [fillFromEwacc(ewaccKey)] : []),
  ],
  disabledIf: insertOnly,
});
const ROOT_FILLER: Record<string, Partial<FieldActivation>> = {
  fillerMetalType: fromInsert('consumableInsertType', 'fillerMetalType'),
  fillerMetalSize: fromInsert('consumableInsertSize', 'fillerMetalSize'),
  fillerMetalMic: fromInsert('consumableInsertId'),
};
const ROOT_FIELDS = weldFields([{ key: 'consumableInsertOnly' }], [box('performed5x'), { key: 'performed5x', showIf: ndtRootInspection, width: 400 }])
  .map(f => ROOT_FILLER[f.key] ? { ...f, ...ROOT_FILLER[f.key] } : f);

const NDT_COMMON_FIELDS: FieldActivation[] = [
  { key: 'procedureUsed' },
  { key: 'hasProbationary' }, same('probationaryInspector'), same('oversightInspector'),
  { key: 'partial' }, same('portionInspected'),
];

/* the NDT Types' fields; Root, Layer and Final NDT (and their NQC rows) share each one */
function ndtType(typeId: string, fields: FieldActivation[]): TypeDefinition {
  return { typeId, fields: [TYPE, INSPECTING, QUAL_CHECK, ...NDT_COMMON_FIELDS, ...fields, COMMENTS] };
}
const NDT_TYPES: TypeDefinition[] = [
  ndtType('vt', [{ key: 'weldColor' }, INSPECTION_RESULTS]),
  ndtType('5x', [INSPECTION_RESULTS]),
  ndtType('mt', [{ key: 'idAccessible' }, INSPECTION_RESULTS]),
  ndtType('pt', [{ key: 'idAccessible' }, { key: 'penetrantManufacturer' }, same('penetrantType'), INSPECTION_RESULTS]),
  ndtType('ut', [INSPECTION_RESULTS, { key: 'references' }]),
  ndtType('rt', [{ key: 'degreeRt', checks: [atLeastJointRt('rtRoot', 'root'), atLeastJointRt('rtFinal', 'final')] }, same('rtFileNumber'), INSPECTION_RESULTS, { key: 'defectCode', width: 320 }, { key: 'references' }]),
];

/* Prepopulated from the joint: a Joint Details or Fabrication value, always */
const fromJoint = (fieldKey: string): Partial<FieldActivation> => ({ fills: [{ from: 'joint', fieldKey, when: all() }] });

/* a Verification row: the value, read-only and Prepopulated from the joint (a Joint Details or
   Fabrication value), with its "verified" checkbox on the same line */
const verifyRow = (valueKey: string, jointKey: string, checkKey: string, rules: Partial<FieldActivation> = {}): SameLineItem[] => [
  { key: valueKey, width: 320, ...fromJoint(jointKey), ...(rules.showIf ? { showIf: rules.showIf } : {}) },
  { ...same(checkKey), ...rules },
];

/* Records Review: each Joint Details value with its verified checkbox; none required */
const RECORDS_REVIEW_FIELDS: FieldActivation[] = [
  heading('verification', 'Verification'),
  ...RECORD_VERIFICATION.flatMap(([value, check]) =>
    verifyRow(value, value.replace(/^record(.)(.*)Value$/, (_m, first: string, rest: string) => first.toLowerCase() + rest), check)),
];

function weldType(typeId: string, fields = WELD_FIELDS): TypeDefinition {
  return { typeId, fields: [TYPE, ...fields, ...BOXED_COMMENTS] };
}

/* Tack (also signed at the Deferred Tack routing): the filler hidden as tackFiller says */
const TACK_FIELDS = WELD_FIELDS.map(f => FILLER_KEYS.has(f.key) ? { ...f, showIf: tackFiller } : f);

/* Fit-Up Insp: each Fabrication value with its verified checkbox (required, shown when the value applies:
   the checkbox's starting rules) */
const FITUP_INSP_FIELDS: FieldActivation[] = [
  heading('verification', 'Verification'),
  ...verifyRow('fabId1Value', 'fab.id1', 'verifyMic1', STARTING_RULES_VERIFY.verifyMic1),
  ...verifyRow('fabId2Value', 'fab.id2', 'verifyMic2', STARTING_RULES_VERIFY.verifyMic2),
  ...verifyRow('fabDrawingRevValue', 'fab.drawingRev', 'verifyDrawingRev'),
  ...verifyRow('fabActualThicknessValue', 'fab.actualThickness', 'verifyActualThickness'),
  ...verifyRow('fabRevisedJointDesignValue', 'fab.revisedJointDesign', 'verifyRevisedJointDesign', STARTING_RULES_VERIFY.verifyRevisedJointDesign),
  { key: 'releaseToWelding' }, INSPECTION_RESULTS, COMMENTS,
];

/* Weld Build-Up's Affected Item: each joint member (shown when the joint has one, filled from the joint)
   with its "affected" checkbox, at least one ticked; a ticked member's Fabrication MIC with its verified
   checkbox while its material requires traceability */
const AT_LEAST_ONE = 'Select at least one Affected Item';
const jointHas = (key: string): ConditionGroup => all({ field: key, op: 'notBlank' });
const otherUnticked = (key: string): ConditionGroup => all({ field: selfKey(key), op: 'blank' });
const AFFECTED_ITEM_FIELDS: FieldActivation[] = [
  heading('affected', 'Affected Item'),
  { key: 'joiningItemName', width: 320, showIf: jointHas('joiningItem'), ...fromJoint('joiningItem') },
  { ...same('joiningItemAffected'), showIf: jointHas('joiningItem'), required: true, requiredIf: otherUnticked('joinToItemAffected'), requiredMessage: AT_LEAST_ONE },
  { key: 'joinToItemName', width: 320, showIf: jointHas('joinToItem'), ...fromJoint('joinToItem') },
  { ...same('joinToItemAffected'), showIf: jointHas('joinToItem'), required: true, requiredIf: otherUnticked('joiningItemAffected'), requiredMessage: AT_LEAST_ONE },
  ...verifyRow('fabId1Value', 'fab.id1', 'verifyMic1', { required: true, showIf: all(is(selfKey('joiningItemAffected'), 'yes'), is('part1Traceability', 'Yes')) }),
  ...verifyRow('fabId2Value', 'fab.id2', 'verifyMic2', { required: true, showIf: all(is(selfKey('joinToItemAffected'), 'yes'), is('part2Traceability', 'Yes')) }),
];

/* ── Starting rules ──
   The rules a field starts with on every starting form that lists it, unless that form's own entry
   sets the same rule (Tack's filler Show when, Root's filler Prepopulated from, Records Review's
   Drawing Rev not required). Only the starting forms use them; after that each form keeps its own. */
const REQ = { required: true };
const STARTING_RULES: Record<string, Partial<FieldActivation>> = {
  /* welding */
  weldProcedure: { ...REQ, fills: [fillFromEwacc('weldProcedure')] },
  wtn: { ...REQ, fills: [fillFromEwacc('wtn')] },
  weldProcess: { ...REQ, fills: [fillFromWtn('weldProcess')], disabledIf: ENGINEERING_OVERRIDE_OFF },
  phMin: { fills: [fillFromWtn('phMin')], disabledIf: ENGINEERING_OVERRIDE_OFF },
  phMax: { fills: [fillFromWtn('phMax')], disabledIf: ENGINEERING_OVERRIDE_OFF },
  ipMin: { fills: [fillFromWtn('ipMin')], disabledIf: ENGINEERING_OVERRIDE_OFF },
  ipMax: { fills: [fillFromWtn('ipMax')], disabledIf: ENGINEERING_OVERRIDE_OFF },
  actualPhMin: { ...REQ, fills: [ncFrom('phMin')], disabledIf: ifNc('phMin'), checks: betweenFields('phMin', 'phMax') },
  actualPhMax: { ...REQ, fills: [ncFrom('phMax')], disabledIf: ifNc('phMax'), checks: [...betweenFields('phMin', 'phMax'), notBelow('actualPhMin', 'Actual PH Max is below Actual PH Min')] },
  actualIpMin: { ...REQ, fills: [ncFrom('ipMin')], disabledIf: ifNc('ipMin'), checks: betweenFields('ipMin', 'ipMax') },
  actualIpMax: { ...REQ, fills: [ncFrom('ipMax')], disabledIf: ifNc('ipMax'), checks: [...betweenFields('ipMin', 'ipMax'), notBelow('actualIpMin', 'Actual IP Max is below Actual IP Min')] },
  weldPosition: { ...REQ, showIf: jointIs('nInd', '1') },
  fillerMetalType: { ...REQ, fills: [fillFromEwacc('fillerMetalType')] },
  fillerMetalSize: { ...REQ, fills: [fillFromEwacc('fillerMetalSize')] },
  fillerMetalMic: REQ,
  /* NDT */
  procedureUsed: REQ,
  probationaryInspector: { ...REQ, showIf: fieldIs('hasProbationary', 'yes') },
  oversightInspector: { ...REQ, showIf: fieldIs('hasProbationary', 'yes') },
  portionInspected: { ...REQ, showIf: fieldIs('partial', 'yes') },
  degreeRt: REQ,
  defectCode: { ...REQ, showIf: fieldIs('result', 'unsat') },
  weldColor: { ...REQ, showIf: jointIs('material.titanium', 'Yes') },
  /* Fit / Pre-Fit: Yes/No fields from the catalog's Calculated section */
  consumableInsertType: { ...REQ, showIf: jointIs('consumableInsertRequired', 'Yes') },
  consumableInsertSize: { ...REQ, showIf: jointIs('consumableInsertRequired', 'Yes') },
  consumableInsertId: { ...REQ, requiredIf: jointIs('controlledMaterial', 'Yes'), showIf: jointIs('consumableInsertRequired', 'Yes') },
  backingRingType: { ...REQ, showIf: jointIs('backingRingRequired', 'Yes') },
  backingRingId: { ...REQ, requiredIf: jointIs('controlledMaterial', 'Yes'), showIf: jointIs('backingRingRequired', 'Yes') },
  /* Repair: "exceeded" sends the joint to that phase's RT/UT, so it shows only when there is one:
     N Ind 1 and 2 joints have the NQC RT/UT row, N Ind 3 the regular row */
  repairType: REQ,
  allowableThicknessExceededN1: { showIf: all(is('nInd', '1'), is(selfKey(REJECTED_PHASE_NQC_UTRT_KEY), 'yes')) },
  allowableThicknessExceededN23: { showIf: any(
    all(is('nInd', '2'), is(selfKey(REJECTED_PHASE_NQC_UTRT_KEY), 'yes')),
    all(is('nInd', '3'), is(selfKey(REJECTED_PHASE_UTRT_KEY), 'yes')),
  ) },
  /* inspections */
  result: REQ,
  /* Fit-Up Insp's Verification checkboxes (required; shown when the Fabrication value they check applies) */
  ...STARTING_RULES_VERIFY,
  verifyDrawingRev: REQ,
  verifyActualThickness: REQ,
};

/* a starting form's entry with the starting rules it doesn't set itself; copies, so no two forms share one */
const withStartingRules = (a: FieldActivation): FieldActivation => structuredClone({ ...STARTING_RULES[a.key], ...a });

/* every starting form: starting rules filled in, then line numbers */
const finishForm = (d: TypeDefinition): TypeDefinition => ({ ...d, fields: numberLines(d.fields.map(withStartingRules)) });

export const DEFAULT_TYPE_DEFINITIONS: TypeDefinition[] = ([
  { typeId: 'pre-fit', fields: [TYPE, ...INSERT_FIELDS, ...RING_FIELDS, COMMENTS] },
  { typeId: 'fit', fields: [TYPE, ...INSERT_FIELDS, ...RING_FIELDS, { key: 'deferTack' }, COMMENTS] },
  { ...weldType(WELD_BUILDUP_TYPE, [...AFFECTED_ITEM_FIELDS, ...WELD_FIELDS]) },
  weldType('tack', TACK_FIELDS),
  { typeId: 'fitup-insp', fields: [TYPE, INSPECTING, ...FITUP_INSP_FIELDS] },
  { typeId: 'fitup-release', fields: [TYPE, COMMENTS] },
  weldType('root', ROOT_FIELDS),
  ...NDT_TYPES,
  weldType('interim'),
  weldType('final-weld'),
  { typeId: 'repair', fields: [TYPE, { key: 'repairType' }, { key: 'allowableThicknessExceededN1' }, { key: 'allowableThicknessExceededN23' }, { key: 'references' }, COMMENTS] },
  { typeId: 'review-o63', fields: [TYPE, ...RECORDS_REVIEW_FIELDS, SIGNOFF_HISTORY, INSPECTION_RESULTS, COMMENTS] },
  { typeId: 'review-o04', fields: [TYPE, ...RECORDS_REVIEW_FIELDS, SIGNOFF_HISTORY, INSPECTION_RESULTS, COMMENTS] },
  { typeId: 'sold', fields: [TYPE] },
] satisfies TypeDefinition[]).map(finishForm);

/* ── Storage ── */

/* the starting definitions of a joint type's table: Pipe's seeds; Structural's are Pipe's for the
   Types it has, Fit without Defer Tack (no Tack), Records Review without Pipe Size / Wall Thickness,
   and ET with the NDT fields every NDT Type has */
const STRUCTURAL_LEFT_OUT: Record<string, string[]> = {
  fit: ['deferTack'],
  'review-o63': ['recordPipeSizeValue', 'verifyPipeSize', 'recordWallThicknessValue', 'verifyWallThickness'],
  'review-o04': ['recordPipeSizeValue', 'verifyPipeSize', 'recordWallThicknessValue', 'verifyWallThickness'],
};
const without = (d: TypeDefinition, keys: string[] = []): TypeDefinition => !keys.length ? d
  : { ...d, fields: numberLines(d.fields.filter(f => !keys.includes(f.key)).map(({ line: _line, ...f }) => f)) };
const STRUCTURAL_TYPE_DEFINITIONS: TypeDefinition[] = [
  ...DEFAULT_TYPE_DEFINITIONS
    .filter(d => !['pre-fit', 'tack', 'fitup-release', 'interim'].includes(d.typeId))
    .map(d => without(d, STRUCTURAL_LEFT_OUT[d.typeId])),
  finishForm(ndtType(ET_TYPE, [INSPECTION_RESULTS, { key: 'references' }])),
];
export function defaultTypeDefinitions(jointType: JointType): TypeDefinition[] {
  return jointType === 'pipe' ? DEFAULT_TYPE_DEFINITIONS : STRUCTURAL_TYPE_DEFINITIONS;
}

let version = 0;
/* also changes when Admin > Signoff Form Fields saves (labels, format, Active) */
export const stepFieldConfigVersion = () => version + repairCodesVersion() * 1_000_000 + signoffFormFieldsVersion() * 1_000_000_000;

const _cache = new Map<JointType, TypeDefinition[]>();

export function getStepFieldConfig(jointType: JointType): TypeDefinition[] {
  const cached = _cache.get(jointType);
  if (cached) return cached;
  let config: TypeDefinition[];
  try {
    const saved = localStorage.getItem(settingsKey('stepFieldConfig', jointType));
    config = saved ? JSON.parse(saved) as TypeDefinition[] : defaultTypeDefinitions(jointType);
  } catch {
    config = defaultTypeDefinitions(jointType);
  }
  _cache.set(jointType, config);
  return config;
}

export function setStepFieldConfig(jointType: JointType, config: TypeDefinition[]): void {
  version++;
  _cache.set(jointType, config);
  localStorage.setItem(settingsKey('stepFieldConfig', jointType), JSON.stringify(config));
}

export function resetStepFieldConfig(jointType: JointType): void {
  version++;
  _cache.delete(jointType);
  localStorage.removeItem(settingsKey('stepFieldConfig', jointType));
}
