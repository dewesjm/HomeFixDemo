/* Admin > Signoff Type Forms rows: one definition per Type (Admin > Signoff Types), matched by the
   Type's value. Each says which catalog fields the Type's form has, under what conditions, and how the
   form lays them out (line numbers, widths, headings, where Inspection Results goes, see
   weld-record/signoff-forms-logic/definition-layout.ts). The model, the starting definitions, load and
   save (localStorage). The rules that read them are in
   weld-record/signoff-forms-logic/signoff-type-form-rules.ts. */
import { repairCodesVersion } from './repair-codes';
import { signoffFormFieldsVersion } from './signoff-form-fields';
import { settingsKey } from './storage-keys';
import type { JointType } from './jobs';
import { ET_TYPE, WELD_BUILDUP_TYPE } from './signoff-types';
import { FieldCondition } from '../weld-record/conditions-logic/form-conditions';
import { type FieldFill } from '../weld-record/catalogs/field-catalog';
import { ENGINEERING_OVERRIDE_KEY, REJECTED_PHASE_NQC_UTRT_KEY, REJECTED_PHASE_UTRT_KEY } from '../weld-record/signoff-forms-logic/stage-property-keys';
import { FILLER_KEYS } from '../weld-record/signoff-forms-logic/weld-fields';

/* One activated field within a step, with all of its rules: nothing comes from Admin > Signoff Form Fields */
export interface FieldActivation {
  key: string;
  showIf?: FieldCondition;
  disabledIf?: FieldCondition;
  /* Prepopulated from rules, tried in order (the first that holds fills the field) */
  fills?: FieldFill[];
  required?: boolean;
  /* required only while this holds; unset or empty = always */
  requiredIf?: FieldCondition;
  /* the error shown when it's required and left empty (or unchecked); unset = the standard wording */
  requiredMessage?: string;
  /* Degree of RT Performed: at least the joint's RT Degree for the routing's phase (Root or Final);
     unset = no minimum from the form (Attribute Code Exceptions can still set one) */
  minimum?: 'jointRtDegree';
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

/* the signoff section's fields, placed in the form by the Layout list like any field: Type,
   Inspection Results (SAT/UNSAT) and Comments */
export const TYPE_KEY = 'type';
export const DECISION_KEY = 'decision';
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
  when?: FieldCondition;
  /* the error shown when it fails; unset = the standard wording */
  message?: string;
}

/* what a step's verify-grid rows are checked against: the joint's Fabrication values (Fit-Up Insp)
   or its record (Records Review) */
export type VerifyAgainst = 'fabrication' | 'record';

export interface TypeDefinition {
  /* the Type's value (Signoff Types) */
  typeId: string;
  fields: FieldActivation[];
  /* unset = the default definition's, else the record */
  verifyAgainst?: VerifyAgainst;
}

/* ── Condition shorthands ── */
/* Weld Process and the PH/IP requirements come from the WTN, and GWP, WTN and Filler Metal Type/Size
   from EWACC, except under an engineering override (EWACC sent nothing, the values are typed) */
const ENGINEERING_OVERRIDE_OFF: FieldCondition = { all: [{ source: 'stageProperty', key: ENGINEERING_OVERRIDE_KEY, equals: '' }] };
const fillFromWtn = (fieldKey: string): FieldFill => ({ from: 'wtn', fieldKey, when: ENGINEERING_OVERRIDE_OFF });
const fillFromEwacc = (fieldKey: string): FieldFill => ({ from: 'ewacc', fieldKey, when: ENGINEERING_OVERRIDE_OFF });
/* an actual is NC, and can't be typed, while its requirement is NC */
const ifNc = (requirement: string): FieldCondition => ({ all: [{ source: 'field', key: requirement, equals: 'NC' }] });
/* an Actual PH/IP between its requirement pair, with the wording the warning had before checks */
const betweenFields = (low: string, high: string): FieldCheck[] =>
  [{ rule: 'between', value: { from: 'field', key: low }, high: { from: 'field', key: high }, message: 'Out of Range' }];
/* an Actual Max no lower than its Actual Min */
const notBelow = (minKey: string, message: string): FieldCheck =>
  ({ rule: 'atLeast', value: { from: 'field', key: minKey }, message });
const ncFrom = (requirement: string): FieldFill => ({ from: 'thisStep', fieldKey: requirement, when: ifNc(requirement) });
const fieldIs = (key: string, equals: string): FieldCondition => ({ all: [{ source: 'field', key, equals }] });
const jointIs = (key: string, equals: string): FieldCondition => ({ all: [{ source: 'jointDetail', key, equals }] });
const ndtRootInspection: FieldCondition = { all: [{ source: 'jointDetail', key: 'ndtRoot', anyOf: ['5X', 'VT'] }] };
/* Tack's filler is hidden when a consumable insert is used, and when neither part requires
   material traceability (Yes/No fields in catalogs/field-catalog.ts) */
const tackFiller: FieldCondition = {
  all: [
    { source: 'jointDetail', key: 'consumableInsertRequired', equals: 'No' },
    { source: 'jointDetail', key: 'controlledMaterial', equals: 'Yes' },
  ]
};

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
const DECISION: FieldActivation = { key: DECISION_KEY };
/* the signer's quals checked against the joint's condition quals (Admin > Qualifications) */
const QUAL_CHECK: FieldActivation = { key: 'qualificationCheck' };
const TYPE: FieldActivation = { key: TYPE_KEY };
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
const insertOnly: FieldCondition = { all: [{ source: 'field', key: 'consumableInsertOnly', equals: 'yes' }] };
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
  return { typeId, fields: [TYPE, QUAL_CHECK, ...NDT_COMMON_FIELDS, ...fields, COMMENTS] };
}
const NDT_TYPES: TypeDefinition[] = [
  ndtType('vt', [{ key: 'weldColor' }, DECISION]),
  ndtType('5x', [DECISION]),
  ndtType('mt', [{ key: 'idAccessible' }, DECISION]),
  ndtType('pt', [{ key: 'idAccessible' }, { key: 'penetrantManufacturer' }, same('penetrantType'), DECISION]),
  ndtType('ut', [DECISION, { key: 'references' }]),
  ndtType('rt', [{ key: 'degreeRt', minimum: 'jointRtDegree' }, same('rtFileNumber'), DECISION, { key: 'defectCode', width: 320 }, { key: 'references' }]),
];

const RECORDS_REVIEW_FIELDS: FieldActivation[] = [
  'verifyDrawing', 'verifyDrawingRev', 'verifyJoint', 'verifyJointDesign', 'verifyWeldType',
  'verifyPipeSize', 'verifyWallThickness', 'verifyMaterial1', 'verifyMaterial2',
  'verifyMcl1', 'verifyMcl2', 'verifyNInd', 'verifyOrder', 'verifyWorkPackage',
/* Drawing Rev is also a Fit-Up Insp row, required there; here no row is required */
].map(key => key === 'verifyDrawingRev' ? { key, required: false } : { key });

function weldType(typeId: string, fields = WELD_FIELDS): TypeDefinition {
  return { typeId, fields: [TYPE, ...fields, ...BOXED_COMMENTS] };
}

/* Tack and Deferred Tack: the same fields, the filler hidden as tackFiller says */
const TACK_FIELDS = WELD_FIELDS.map(f => FILLER_KEYS.has(f.key) ? { ...f, showIf: tackFiller } : f);

const FITUP_INSP_FIELDS: FieldActivation[] = [
  { key: 'verifyMic1' }, { key: 'verifyMic2' }, { key: 'verifyDrawingRev' },
  { key: 'verifyActualThickness' }, { key: 'verifyRevisedJointDesign' },
  { key: 'releaseToWelding' }, DECISION, COMMENTS,
];

/* Affected Item and its two MIC verified rows, drawn together by the affected-item component */
const AFFECTED_ITEM_FIELDS: FieldActivation[] = [{ key: 'affectedItem' }, { key: 'affectedMicVerified1' }, { key: 'affectedMicVerified2' }];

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
  /* Weld Build-Up */
  affectedItem: REQ,
  affectedMicVerified1: { ...REQ, showIf: jointIs('part1Traceability', 'Yes') },
  affectedMicVerified2: { ...REQ, showIf: jointIs('part2Traceability', 'Yes') },
  /* Repair: "exceeded" sends the joint to that phase's RT/UT, so it shows only when there is one:
     N Ind 1 and 2 joints have the NQC RT/UT row, N Ind 3 the regular row */
  repairType: REQ,
  allowableThicknessExceededN1: { showIf: { all: [
    { source: 'jointDetail', key: 'nInd', equals: '1' },
    { source: 'stageProperty', key: REJECTED_PHASE_NQC_UTRT_KEY, equals: 'yes' },
  ] } },
  allowableThicknessExceededN23: { showIf: { any: [
    { all: [{ source: 'jointDetail', key: 'nInd', equals: '2' }, { source: 'stageProperty', key: REJECTED_PHASE_NQC_UTRT_KEY, equals: 'yes' }] },
    { all: [{ source: 'jointDetail', key: 'nInd', equals: '3' }, { source: 'stageProperty', key: REJECTED_PHASE_UTRT_KEY, equals: 'yes' }] },
  ] } },
  /* the signoff section */
  decision: REQ,
  /* Fit-Up Insp verify rows: shown when the Fabrication value they check applies */
  verifyMic1: { ...REQ, showIf: jointIs('part1Traceability', 'Yes') },
  verifyMic2: { ...REQ, showIf: jointIs('part2Traceability', 'Yes') },
  verifyDrawingRev: REQ,
  verifyActualThickness: REQ,
  verifyRevisedJointDesign: { ...REQ, showIf: jointIs('revisedJointDesignEntered', 'Yes') },
};

/* a starting form's entry with the starting rules it doesn't set itself; copies, so no two forms share one */
const withStartingRules = (a: FieldActivation): FieldActivation => structuredClone({ ...STARTING_RULES[a.key], ...a });

/* every starting form: starting rules filled in, then line numbers */
const finishForm = (d: TypeDefinition): TypeDefinition => ({ ...d, fields: numberLines(d.fields.map(withStartingRules)) });

export const DEFAULT_TYPE_DEFINITIONS: TypeDefinition[] = ([
  { typeId: 'pre-fit', fields: [TYPE, ...INSERT_FIELDS, ...RING_FIELDS, COMMENTS] },
  { typeId: 'fit', fields: [TYPE, ...INSERT_FIELDS, ...RING_FIELDS, { key: 'deferTack' }, COMMENTS] },
  weldType(WELD_BUILDUP_TYPE, [...AFFECTED_ITEM_FIELDS, ...WELD_FIELDS]),
  weldType('tack', TACK_FIELDS),
  weldType('deferred-tack', TACK_FIELDS),
  { typeId: 'fitup-insp', fields: [TYPE, ...FITUP_INSP_FIELDS], verifyAgainst: 'fabrication' },
  { typeId: 'fitup-release', fields: [TYPE, COMMENTS] },
  weldType('root', ROOT_FIELDS),
  ...NDT_TYPES,
  weldType('interim'),
  weldType('final-weld'),
  { typeId: 'repair', fields: [TYPE, { key: 'repairType' }, { key: 'allowableThicknessExceededN1' }, { key: 'allowableThicknessExceededN23' }, { key: 'references' }, COMMENTS] },
  { typeId: 'review-o63', fields: [TYPE, ...RECORDS_REVIEW_FIELDS, SIGNOFF_HISTORY, DECISION, COMMENTS], verifyAgainst: 'record' },
  { typeId: 'review-o04', fields: [TYPE, ...RECORDS_REVIEW_FIELDS, SIGNOFF_HISTORY, DECISION, COMMENTS], verifyAgainst: 'record' },
  { typeId: 'sold', fields: [TYPE] },
] satisfies TypeDefinition[]).map(finishForm);

/* ── Storage ── */

/* the starting definitions of a joint type's table: Pipe's seeds; Structural's are Pipe's for the
   Types it has, Fit without Defer Tack (no Tack), Records Review without Pipe Size / Wall Thickness,
   and ET with the NDT fields every NDT Type has */
const STRUCTURAL_LEFT_OUT: Record<string, string[]> = {
  fit: ['deferTack'], 'review-o63': ['verifyPipeSize', 'verifyWallThickness'], 'review-o04': ['verifyPipeSize', 'verifyWallThickness'],
};
const without = (d: TypeDefinition, keys: string[] = []): TypeDefinition => !keys.length ? d
  : { ...d, fields: numberLines(d.fields.filter(f => !keys.includes(f.key)).map(({ line: _line, ...f }) => f)) };
const STRUCTURAL_TYPE_DEFINITIONS: TypeDefinition[] = [
  ...DEFAULT_TYPE_DEFINITIONS
    .filter(d => !['pre-fit', 'tack', 'deferred-tack', 'fitup-release', 'interim'].includes(d.typeId))
    .map(d => without(d, STRUCTURAL_LEFT_OUT[d.typeId])),
  finishForm(ndtType(ET_TYPE, [DECISION, { key: 'references' }])),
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
