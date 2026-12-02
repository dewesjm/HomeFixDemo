/* Admin > Signoff Form Fields rows: every input a signoff form can show, one table shared by Pipe and
   Structural. Signoff Type Forms picks each Type's fields from these; it cannot define fields outside
   them. The model, the starting rows, load and save (localStorage). A droplist whose choices come from
   an admin table or another system stores only its "Options from"; the catalog
   (weld-record/catalogs/field-catalog.ts) attaches the live list. Admin can add fields of its own
   (never deleted, only made Inactive) next to the starting rows. */
import { STORAGE } from './storage-keys';
import { RT_DEGREE_OPTIONS } from './jobs';
import { nqcStepId } from './welding-step-ids';
import type { FieldCondition } from '../weld-record/conditions-logic/form-conditions';
import type { FieldFill } from '../weld-record/catalogs/field-catalog';
import { ENGINEERING_OVERRIDE_KEY, REJECTED_PHASE_NQC_UTRT_KEY, REJECTED_PHASE_UTRT_KEY } from '../weld-record/signoff-forms-logic/stage-property-keys';

export type SignoffFormFieldType = 'text' | 'number' | 'select' | 'checkbox' | 'radio';

export interface FieldOption { label: string; value: string; detail?: string }

/* a Signoff Form field the built-in rules read by a fixed key, once its routing is signed */
export interface FixedAnswer {
  key: string;
  stageIds: string[];
  label: string;
}

export interface SignoffFormField {
  key: string;
  label: string;
  type: SignoffFormFieldType;
  /* Numeric values may also hold the procedure's NC (no control) value. */
  allowsNc?: boolean;
  unit?: string;
  /* Format: a Text field's most characters; a Number field's decimal places (0-4) and lowest and
     highest values allowed, checked when signing and correcting (signoff-validation-logic/field-format.ts) */
  maxLength?: number;
  decimals?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  /* the choices typed into this list; a list from an admin table or system is attached by the catalog */
  options?: FieldOption[];
  /* a droplist or radio's "Options from" in admin: the admin table or system its choices come from;
     unset = the choices typed into this list */
  optionsFrom?: string;
  defaultShowIf?: FieldCondition;
  /* conditionally disabled (e.g. Actual PH Min when PH Min is NC) */
  defaultDisabledIf?: FieldCondition;
  /* Prepopulated from rules, tried in order */
  defaultFills?: FieldFill[];
  /* always read-only */
  disabled?: boolean;
  defaultRequired?: boolean;
  /* a required field is required only while this holds (e.g. an MIC only when traceability applies) */
  defaultRequiredIf?: FieldCondition;
  minField?: string;
  maxField?: string;
  fullWidth?: boolean;
  description?: string;
  /* the steps where it's a sign-off field, saved with the sign-off (Pre-Fit/Fit's insert, ring and
     Defer Tack); on any other step it's an ordinary field of that step */
  ownFormSteps?: string[];
  /* saved with the sign-off on whichever step lists it (Comments) */
  signoffValue?: boolean;
  /* drawn by its own component on whichever step lists it, never as an ordinary field */
  ownComponent?: boolean;
  /* typed with the person search (a name from People) */
  personSearch?: boolean;
  /* the Type shown in admin when it isn't a plain input (References, Signoff History, Affected Item: 'Special') */
  typeLabel?: string;
  fixedAnswer?: FixedAnswer;
  /* an added field taken out of use: off every form and its values hidden on screen, while the
     values already saved stay on the joint records */
  inactive?: boolean;
}

/* ── Starting rows ── */

const showIfHasProbationary: FieldCondition = { all: [{ source: 'field', key: 'hasProbationary', equals: 'yes' }] };
const showIfPartial: FieldCondition = { all: [{ source: 'field', key: 'partial', equals: 'yes' }] };
const showIfTitanium: FieldCondition = { all: [{ source: 'jointDetail', key: 'material.titanium', equals: 'Yes' }] };
const showIfUnsat: FieldCondition = { all: [{ source: 'field', key: 'result', equals: 'unsat' }] };
/* Weld Process and the PH/IP requirements come from the WTN, and GWP, WTN and Filler Metal Type/Size
   from EWACC, except under an engineering override (EWACC sent nothing, the values are typed). Root's
   own rule for its filler (Fit's Consumable Insert) is on its definition (data/signoff-type-forms.ts). */
const ENGINEERING_OVERRIDE_OFF: FieldCondition = { all: [{ source: 'stageProperty', key: ENGINEERING_OVERRIDE_KEY, equals: '' }] };
const fillFromWtn = (fieldKey: string): FieldFill => ({ from: 'wtn', fieldKey, when: ENGINEERING_OVERRIDE_OFF });
const fillFromEwacc = (fieldKey: string): FieldFill => ({ from: 'ewacc', fieldKey, when: ENGINEERING_OVERRIDE_OFF });
/* an actual is NC while its requirement is NC */
const ifNc = (requirement: string): FieldCondition => ({ all: [{ source: 'field', key: requirement, equals: 'NC' }] });
const ncFrom = (requirement: string): FieldFill => ({ from: 'thisStep', fieldKey: requirement, when: ifNc(requirement) });

const showIfNuclear: FieldCondition = { all: [{ source: 'jointDetail', key: 'nInd', equals: '1' }] };
/* Yes/No fields from the catalog's Calculated section */
const showIfInsert: FieldCondition = { all: [{ source: 'jointDetail', key: 'consumableInsertRequired', equals: 'Yes' }] };
const showIfRing: FieldCondition = { all: [{ source: 'jointDetail', key: 'backingRingRequired', equals: 'Yes' }] };
const ifTraceability: FieldCondition = { all: [{ source: 'jointDetail', key: 'controlledMaterial', equals: 'Yes' }] };
const ifPart1Traceability: FieldCondition = { all: [{ source: 'jointDetail', key: 'part1Traceability', equals: 'Yes' }] };
const ifPart2Traceability: FieldCondition = { all: [{ source: 'jointDetail', key: 'part2Traceability', equals: 'Yes' }] };
const ifRevisedJointDesign: FieldCondition = { all: [{ source: 'jointDetail', key: 'revisedJointDesignEntered', equals: 'Yes' }] };

/* Pre-Fit and Fit hold the insert and ring fields as sign-off fields (welding-steps.ts) */
const FIT_STEPS = ['pre-fit', 'fit'];

const BACKING_RING_OPTIONS: FieldOption[] = [
  { label: 'Standard', value: 'standard' }, { label: 'Heavy', value: 'heavy' },
  { label: 'Copper', value: 'copper' }, { label: 'Ceramic', value: 'ceramic' },
];

const DEFAULT_SIGNOFF_FORM_FIELDS: SignoffFormField[] = [
  /* ── Welding ── */
  { key: 'weldProcedure', label: 'GWP', type: 'select', optionsFrom: 'EWACC', defaultRequired: true, defaultFills: [fillFromEwacc('weldProcedure')] },
  { key: 'wtn', label: 'WTN', type: 'select', optionsFrom: 'EWACC', defaultRequired: true, defaultFills: [fillFromEwacc('wtn')] },
  { key: 'weldProcess', label: 'Weld Process', type: 'select', defaultRequired: true, defaultFills: [fillFromWtn('weldProcess')],
    defaultDisabledIf: ENGINEERING_OVERRIDE_OFF,
    options: [{ label: 'SMAW', value: 'smaw' }, { label: 'GMAW', value: 'gmaw' },
      { label: 'GTAW', value: 'gtaw' }, { label: 'FCAW', value: 'fcaw' }] },
  { key: 'qualificationCheck', label: 'Qualification Check', type: 'text' },
  { key: 'phMin', label: 'PH Min', type: 'number', allowsNc: true, defaultFills: [fillFromWtn('phMin')],
    defaultDisabledIf: ENGINEERING_OVERRIDE_OFF },
  { key: 'phMax', label: 'PH Max', type: 'number', allowsNc: true, defaultFills: [fillFromWtn('phMax')],
    defaultDisabledIf: ENGINEERING_OVERRIDE_OFF },
  { key: 'ipMin', label: 'IP Min', type: 'number', allowsNc: true, defaultFills: [fillFromWtn('ipMin')],
    defaultDisabledIf: ENGINEERING_OVERRIDE_OFF },
  { key: 'ipMax', label: 'IP Max', type: 'number', allowsNc: true, defaultFills: [fillFromWtn('ipMax')],
    defaultDisabledIf: ENGINEERING_OVERRIDE_OFF },
  { key: 'actualPhMin', label: 'Actual PH Min', type: 'number', allowsNc: true, defaultRequired: true,
    minField: 'phMin', maxField: 'phMax', defaultFills: [ncFrom('phMin')], defaultDisabledIf: ifNc('phMin') },
  { key: 'actualPhMax', label: 'Actual PH Max', type: 'number', allowsNc: true, defaultRequired: true,
    minField: 'phMin', maxField: 'phMax', defaultFills: [ncFrom('phMax')], defaultDisabledIf: ifNc('phMax') },
  { key: 'actualIpMin', label: 'Actual IP Min', type: 'number', allowsNc: true, defaultRequired: true,
    minField: 'ipMin', maxField: 'ipMax', defaultFills: [ncFrom('ipMin')], defaultDisabledIf: ifNc('ipMin') },
  { key: 'actualIpMax', label: 'Actual IP Max', type: 'number', allowsNc: true, defaultRequired: true,
    minField: 'ipMin', maxField: 'ipMax', defaultFills: [ncFrom('ipMax')], defaultDisabledIf: ifNc('ipMax') },
  { key: 'weldPosition', label: 'Weld Position', type: 'select', optionsFrom: 'Navwald', defaultRequired: true, defaultShowIf: showIfNuclear },
  { key: 'fillerMetalType', label: 'Filler Metal Type', type: 'select', optionsFrom: 'EWACC', defaultRequired: true,
    defaultFills: [fillFromEwacc('fillerMetalType')] },
  { key: 'fillerMetalSize', label: 'Filler Metal Size', type: 'select', optionsFrom: 'EWACC', defaultRequired: true,
    defaultFills: [fillFromEwacc('fillerMetalSize')] },
  { key: 'fillerMetalMic', label: 'Filler Metal MIC', type: 'text', defaultRequired: true },
  { key: 'consumableInsertOnly', label: 'Only Consumable Insert used as filler', type: 'checkbox' },
  /* The stored key is shared by the Root VT/5X question; wording follows NDT Root. */
  { key: 'performed5x', label: 'Did you perform the required Root inspection and was it successful?', type: 'select',
    options: [{ label: 'No', value: 'no' }, { label: 'Yes', value: 'yes' }] },
  /* SWITCHED OFF: weld override fields. Kept in the table so they can be re-enabled without a rewrite. */
  { key: 'overridePhMin', label: 'Override PH Min', type: 'number', allowsNc: true },
  { key: 'overridePhMax', label: 'Override PH Max', type: 'number', allowsNc: true },
  { key: 'overrideIpMin', label: 'Override IP Min', type: 'number', allowsNc: true },
  { key: 'overrideIpMax', label: 'Override IP Max', type: 'number', allowsNc: true },
  { key: 'overrideNote', label: 'Override Note', type: 'text' },

  /* ── NDT (common) ── */
  { key: 'procedureUsed', label: 'Procedure Used for Inspection', type: 'select', optionsFrom: 'Admin > Inspection Procedures', defaultRequired: true },
  { key: 'hasProbationary', label: 'Has Probationary Inspector', type: 'checkbox' },
  { key: 'probationaryInspector', label: 'Probationary Inspector', type: 'text', defaultRequired: true,
    defaultShowIf: showIfHasProbationary, personSearch: true },
  { key: 'oversightInspector', label: 'Oversight Inspector', type: 'text', defaultRequired: true,
    defaultShowIf: showIfHasProbationary, personSearch: true },
  { key: 'partial', label: 'Partial', type: 'checkbox' },
  { key: 'portionInspected', label: 'Portion of Weld Inspected', type: 'text', defaultRequired: true,
    defaultShowIf: showIfPartial },

  /* ── NDT RT/UT ── */
  { key: 'degreeRt', label: 'Degree of RT Performed', type: 'select', defaultRequired: true,
    options: RT_DEGREE_OPTIONS },
  { key: 'rtFileNumber', label: 'RT File Number', type: 'text' },
  { key: 'defectCode', label: 'Defect Code', type: 'select', optionsFrom: 'Admin > Defect Codes', defaultRequired: true,
    defaultShowIf: showIfUnsat },

  /* ── NDT MT/PT ── */
  { key: 'idAccessible', label: 'Inner surface of the weld / ID is accessible', type: 'select',
    options: [{ label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }] },
  { key: 'penetrantManufacturer', label: 'Penetrant Manufacturer', type: 'select', optionsFrom: 'Admin > Penetrant Types' },
  { key: 'penetrantType', label: 'Penetrant Type', type: 'select', optionsFrom: 'Admin > Penetrant Types' },

  /* ── NDT 5X/VT ── */
  { key: 'weldColor', label: 'Weld Color', type: 'select', optionsFrom: 'Admin > Weld Colors', defaultRequired: true,
    defaultShowIf: showIfTitanium },

  /* ── Fit / Pre-Fit ── */
  { key: 'consumableInsertType', label: 'Consumable Insert Type', type: 'select', optionsFrom: 'Navwald', defaultRequired: true,
    defaultShowIf: showIfInsert, ownFormSteps: FIT_STEPS },
  { key: 'consumableInsertSize', label: 'Consumable Insert Size', type: 'select', optionsFrom: 'Navwald', defaultRequired: true,
    defaultShowIf: showIfInsert, ownFormSteps: FIT_STEPS },
  { key: 'consumableInsertId', label: 'Consumable Insert MIC', type: 'text', defaultRequired: true,
    defaultRequiredIf: ifTraceability, defaultShowIf: showIfInsert, ownFormSteps: FIT_STEPS },
  { key: 'backingRingType', label: 'Backing Ring Type', type: 'select', defaultRequired: true,
    defaultShowIf: showIfRing, options: BACKING_RING_OPTIONS, ownFormSteps: FIT_STEPS },
  { key: 'backingRingId', label: 'Backing Ring MIC', type: 'text', defaultRequired: true,
    defaultRequiredIf: ifTraceability, defaultShowIf: showIfRing, ownFormSteps: FIT_STEPS },
  { key: 'deferTack', label: 'Defer Tack', type: 'checkbox', ownFormSteps: ['fit'],
    fixedAnswer: { key: 'fitDeferTack', stageIds: ['fit'], label: 'Fit: Defer Tack (once Fit is signed)' } },

  /* ── Weld Build-Up ── */
  /* the joint members the build-up affects (affected-item.component); at least one must be picked on
     any step that lists it */
  { key: 'affectedItem', label: 'Affected Item', type: 'checkbox', typeLabel: 'Special', ownComponent: true, defaultRequired: true },
  /* drawn under Affected Item, beside its joint member while that one is picked */
  { key: 'affectedMicVerified1', label: 'Affected Item: Joining Item MIC verified', type: 'checkbox', typeLabel: 'Special', ownComponent: true,
    defaultRequired: true, defaultShowIf: ifPart1Traceability },
  { key: 'affectedMicVerified2', label: 'Affected Item: Join To Item MIC verified', type: 'checkbox', typeLabel: 'Special', ownComponent: true,
    defaultRequired: true, defaultShowIf: ifPart2Traceability },

  /* ── Repair ── */
  { key: 'repairType', label: 'Repair Code', type: 'select', optionsFrom: 'Admin > Repair Codes', defaultRequired: true },
  /* "exceeded" sends the joint to that phase's RT/UT, so by default it shows only when there is one:
     N Ind 1 and 2 joints have the NQC RT/UT row, N Ind 3 the regular row */
  { key: 'allowableThicknessExceededN1', label: 'Allowable thickness of 3/8 inch or 20% of material thickness, whichever is less, has been exceeded (Nuclear Indicator 1) - Volumetric inspection (UT/RT) is required', type: 'checkbox',
    defaultShowIf: { all: [
      { source: 'jointDetail', key: 'nInd', equals: '1' },
      { source: 'stageProperty', key: REJECTED_PHASE_NQC_UTRT_KEY, equals: 'yes' },
    ] } },
  { key: 'allowableThicknessExceededN23', label: 'Allowable thickness of 3/16 inch or 20% of material thickness, whichever is less, has been exceeded (Nuclear Indicators 2/3) - Volumetric inspection (UT/RT) is required', type: 'checkbox',
    defaultShowIf: { any: [
      { all: [{ source: 'jointDetail', key: 'nInd', equals: '2' }, { source: 'stageProperty', key: REJECTED_PHASE_NQC_UTRT_KEY, equals: 'yes' }] },
      { all: [{ source: 'jointDetail', key: 'nInd', equals: '3' }, { source: 'stageProperty', key: REJECTED_PHASE_UTRT_KEY, equals: 'yes' }] },
    ] } },

  /* ── Joint page ── */
  /* the joint's References (file names), the width of the form (Correct shows it on every step regardless) */
  { key: 'references', label: 'References', type: 'checkbox', typeLabel: 'Special', ownComponent: true },

  /* ── Signoff section ── (placed in the form by the Layout list on whichever step lists them) */
  /* the Type droplist; its options and default are on Admin > Signoff Type to Routing */
  { key: 'type', label: 'Type', type: 'select', optionsFrom: 'Admin > Signoff Type to Routing', ownComponent: true },
  /* SAT/UNSAT, placed in the form by the Layout list; UNSAT needs a reject target to be signed */
  { key: 'decision', label: 'Inspection Results (SAT/UNSAT)', type: 'radio', ownComponent: true, defaultRequired: true },
  /* the Comments box, saved in the step's signoffInputs */
  { key: 'comments', label: 'Comments', type: 'text', signoffValue: true },

  /* ── Fit-Up Insp ── */
  { key: 'releaseToWelding', label: 'Release to welding upon inspection', type: 'checkbox',
    fixedAnswer: { key: 'inspReleaseToWelding', stageIds: ['fitup-insp', nqcStepId('fitup-insp')], label: 'Fit-Up Insp: Release to welding (once Fit-Up Insp is signed)' } },
  /* verify-grid rows: shown when the Fabrication value they check applies; Required = must be checked */
  { key: 'verifyMic1', label: 'Joining Item MIC verified', type: 'checkbox', defaultRequired: true, defaultShowIf: ifPart1Traceability },
  { key: 'verifyMic2', label: 'Join To Item MIC verified', type: 'checkbox', defaultRequired: true, defaultShowIf: ifPart2Traceability },
  { key: 'verifyDrawingRev', label: 'Drawing Rev Execution verified', type: 'checkbox', defaultRequired: true },
  { key: 'verifyActualThickness', label: 'Actual Thickness verified', type: 'checkbox', defaultRequired: true },
  { key: 'verifyRevisedJointDesign', label: 'Revised Joint Design verified', type: 'checkbox', defaultRequired: true,
    defaultShowIf: ifRevisedJointDesign },

  /* ── Records Review ── (verify-grid rows; none required by default) */
  /* the joint's History table, so the reviewer can check the signoffs alongside the record */
  { key: 'signoffHistory', label: 'Signoff History', type: 'checkbox', typeLabel: 'Special', ownComponent: true },
  { key: 'verifyDrawing', label: 'Drawing', type: 'checkbox' },
  { key: 'verifyJoint', label: 'Joint Reference', type: 'checkbox' },
  { key: 'verifyJointDesign', label: 'Joint Design', type: 'checkbox' },
  { key: 'verifyWeldType', label: 'Weld Type', type: 'checkbox' },
  { key: 'verifyPipeSize', label: 'Pipe Size', type: 'checkbox' },
  { key: 'verifyWallThickness', label: 'Wall Thickness', type: 'checkbox' },
  { key: 'verifyMaterial1', label: 'Material Type 1', type: 'checkbox' },
  { key: 'verifyMaterial2', label: 'Material Type 2', type: 'checkbox' },
  { key: 'verifyMcl1', label: 'Joining Item MIC', type: 'checkbox' },
  { key: 'verifyMcl2', label: 'Join To Item MIC', type: 'checkbox' },
  { key: 'verifyNInd', label: 'Nuclear Indicator', type: 'checkbox' },
  { key: 'verifyOrder', label: 'Order', type: 'checkbox' },
  { key: 'verifyWorkPackage', label: 'Work Package', type: 'checkbox' },
];

/* ── Storage ── */

let cache: SignoffFormField[] | undefined;
/* bumped on every save, so caches built from the fields' labels and rules rebuild */
let version = 0;
export const signoffFormFieldsVersion = () => version;

export function getSignoffFormFields(): SignoffFormField[] {
  if (cache) return cache;
  try {
    const saved = localStorage.getItem(STORAGE.signoffFormFields);
    const rows: unknown = saved ? JSON.parse(saved) : undefined;
    cache = Array.isArray(rows) && rows.every(r => r && typeof r.key === 'string' && typeof r.label === 'string' && typeof r.type === 'string')
      ? rows as SignoffFormField[] : structuredClone(DEFAULT_SIGNOFF_FORM_FIELDS);
  } catch {
    cache = structuredClone(DEFAULT_SIGNOFF_FORM_FIELDS);
  }
  return cache;
}

/* replaces the table; the catalog (formFields()) rebuilds from the new array */
export function setSignoffFormFields(rows: SignoffFormField[]): void {
  version++;
  cache = rows;
  localStorage.setItem(STORAGE.signoffFormFields, JSON.stringify(rows));
}

/* the starting rows back as they were; fields added in admin are kept as they are, so their keys
   (and the values saved under them) are never handed to another field */
export function resetSignoffFormFields(): void {
  const added = getSignoffFormFields().filter(f => isAddedSignoffFormField(f.key));
  version++;
  cache = undefined;
  localStorage.removeItem(STORAGE.signoffFormFields);
  if (added.length) setSignoffFormFields([...structuredClone(DEFAULT_SIGNOFF_FORM_FIELDS), ...added]);
}

/* a field's starting row (undefined for a field added in admin) */
export function startingSignoffFormField(key: string): SignoffFormField | undefined {
  return DEFAULT_SIGNOFF_FORM_FIELDS.find(f => f.key === key);
}

export const isAddedSignoffFormField = (key: string) => !startingSignoffFormField(key);
