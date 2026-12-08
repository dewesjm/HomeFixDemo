/* Admin > Signoff Form Fields rows: every input a signoff form can show, one table shared by Pipe and
   Structural. Signoff Type Forms picks each Type's fields from these; it cannot define fields outside
   them. The model, the starting rows, load and save (localStorage). A droplist whose choices come from
   an admin table or another system stores only its "Options from" (a source in
   weld-record/catalogs/option-sources.ts); the catalog (weld-record/catalogs/field-catalog.ts) attaches
   the live list. The starting rows are seeded configuration, changed like any admin's rows (AGENTS.md);
   admin can add fields of its own. Fields are never deleted, only made Inactive. */
import { STORAGE } from './storage-keys';
import { RT_DEGREE_OPTIONS } from './jobs';

/* Records Review's Verification rows: [value field, its verified checkbox, label]; the value field is
   Prepopulated from the Joint Details value of the same name (data/signoff-type-forms.ts) */
export const RECORD_VERIFICATION: [string, string, string][] = [
  ['recordDrawingValue', 'verifyDrawing', 'Drawing'],
  ['recordDrawingRevValue', 'verifyRecordDrawingRev', 'Drawing Rev'],
  ['recordJointValue', 'verifyJoint', 'Joint'],
  ['recordJointDesignValue', 'verifyJointDesign', 'Joint Design'],
  ['recordWeldTypeValue', 'verifyWeldType', 'Weld Type'],
  ['recordPipeSizeValue', 'verifyPipeSize', 'Pipe Size'],
  ['recordWallThicknessValue', 'verifyWallThickness', 'Wall Thickness'],
  ['recordMaterialType1Value', 'verifyMaterial1', 'Material Type 1'],
  ['recordMaterialType2Value', 'verifyMaterial2', 'Material Type 2'],
  ['recordMcl1Value', 'verifyMcl1', 'MCL 1'],
  ['recordMcl2Value', 'verifyMcl2', 'MCL 2'],
  ['recordNIndValue', 'verifyNInd', 'N Ind.'],
  ['recordOrderValue', 'verifyOrder', 'Order'],
  ['recordWorkPackageValue', 'verifyWorkPackage', 'Work Package'],
];

export type SignoffFormFieldType = 'text' | 'number' | 'select' | 'checkbox' | 'radio';

export interface FieldOption { label: string; value: string; detail?: string }

export interface SignoffFormField {
  key: string;
  label: string;
  type: SignoffFormFieldType;
  /* a Text field's Format: 'numberOrNc' takes a number or NC (the procedure's no-control value) and
     then the number Format below (decimals, lowest/highest, unit) in place of max length */
  textFormat?: 'numberOrNc';
  unit?: string;
  /* Format: a Text field's most characters; a Number (or Number or NC) field's decimal places (0-4)
     and lowest and highest values allowed, checked when signing and correcting (signoff-validation-logic/field-format.ts) */
  maxLength?: number;
  decimals?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  /* the choices typed into this list; a list from a source is attached by the catalog */
  options?: FieldOption[];
  /* a droplist or radio's "Options from" in admin: the id of the source its choices come from
     (weld-record/catalogs/option-sources.ts, e.g. "Admin > Repair Codes", "EWACC > Filler Metal Size");
     unset = the choices typed into this list */
  optionsFrom?: string;
  /* "Filtered by" in admin: the key of another field whose Options from is the paired half of this
     field's source (catalogs/option-sources.ts pairedWith); the form then offers only the values paired
     with that field's value, every value while it's blank (signoff-forms-logic/filtered-by.ts) */
  filteredBy?: string;
  /* Read-only on every form (Admin > Signoff Form Fields): shown but never typed into, e.g. a value
     Prepopulated from the joint */
  disabled?: boolean;
  /* Starts checked (Admin > Signoff Form Fields, Checkbox fields): a routing whose forms list the field
     starts with it ticked (signoff-forms-logic/starting-values.ts) */
  startsChecked?: boolean;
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
  /* a field taken out of use (any field, seeded ones included): off every form and its values hidden on screen, while the
     values already saved stay on the joint records */
  inactive?: boolean;
}

/* ── Starting rows ── */

/* Pre-Fit and Fit hold the insert and ring fields as sign-off fields (welding-steps.ts) */
const FIT_STEPS = ['pre-fit', 'fit'];

const BACKING_RING_OPTIONS: FieldOption[] = [
  { label: 'Standard', value: 'standard' }, { label: 'Heavy', value: 'heavy' },
  { label: 'Copper', value: 'copper' }, { label: 'Ceramic', value: 'ceramic' },
];

const DEFAULT_SIGNOFF_FORM_FIELDS: SignoffFormField[] = [
  /* ── Welding ── */
  { key: 'weldProcedure', label: 'GWP', type: 'select', optionsFrom: 'EWACC > GWP' },
  { key: 'wtn', label: 'WTN', type: 'select', optionsFrom: 'EWACC > WTN', filteredBy: 'weldProcedure' },
  { key: 'weldProcess', label: 'Weld Process', type: 'select',
    options: [{ label: 'SMAW', value: 'smaw' }, { label: 'GMAW', value: 'gmaw' },
      { label: 'GTAW', value: 'gtaw' }, { label: 'FCAW', value: 'fcaw' }] },
  { key: 'qualificationCheck', label: 'Qualification Check', type: 'text' },
  { key: 'phMin', label: 'PH Min', type: 'text', textFormat: 'numberOrNc' },
  { key: 'phMax', label: 'PH Max', type: 'text', textFormat: 'numberOrNc' },
  { key: 'ipMin', label: 'IP Min', type: 'text', textFormat: 'numberOrNc' },
  { key: 'ipMax', label: 'IP Max', type: 'text', textFormat: 'numberOrNc' },
  { key: 'actualPhMin', label: 'Actual PH Min', type: 'text', textFormat: 'numberOrNc',
    minField: 'phMin', maxField: 'phMax' },
  { key: 'actualPhMax', label: 'Actual PH Max', type: 'text', textFormat: 'numberOrNc',
    minField: 'phMin', maxField: 'phMax' },
  { key: 'actualIpMin', label: 'Actual IP Min', type: 'text', textFormat: 'numberOrNc',
    minField: 'ipMin', maxField: 'ipMax' },
  { key: 'actualIpMax', label: 'Actual IP Max', type: 'text', textFormat: 'numberOrNc',
    minField: 'ipMin', maxField: 'ipMax' },
  { key: 'weldPosition', label: 'Weld Position', type: 'select', optionsFrom: 'Navwald > Weld Positions' },
  { key: 'fillerMetalType', label: 'Filler Metal Type', type: 'select', optionsFrom: 'EWACC > Filler Metal Type', filteredBy: 'wtn' },
  { key: 'fillerMetalSize', label: 'Filler Metal Size', type: 'select', optionsFrom: 'EWACC > Filler Metal Size', filteredBy: 'wtn' },
  { key: 'fillerMetalMic', label: 'Filler Metal MIC', type: 'text' },
  { key: 'consumableInsertOnly', label: 'Only Consumable Insert used as filler', type: 'checkbox' },
  /* The stored key is shared by the Root VT/5X question; wording follows NDT Root. */
  { key: 'performed5x', label: 'Did you perform the required Root inspection and was it successful?', type: 'select',
    options: [{ label: 'No', value: 'no' }, { label: 'Yes', value: 'yes' }] },
  /* SWITCHED OFF: weld override fields. Kept in the table so they can be re-enabled without a rewrite. */
  { key: 'overridePhMin', label: 'Override PH Min', type: 'text', textFormat: 'numberOrNc' },
  { key: 'overridePhMax', label: 'Override PH Max', type: 'text', textFormat: 'numberOrNc' },
  { key: 'overrideIpMin', label: 'Override IP Min', type: 'text', textFormat: 'numberOrNc' },
  { key: 'overrideIpMax', label: 'Override IP Max', type: 'text', textFormat: 'numberOrNc' },
  { key: 'overrideNote', label: 'Override Note', type: 'text' },

  /* ── NDT (common) ── */
  { key: 'procedureUsed', label: 'Procedure Used for Inspection', type: 'select', optionsFrom: 'Admin > Inspection Procedures' },
  { key: 'hasProbationary', label: 'Has Probationary Inspector', type: 'checkbox' },
  { key: 'probationaryInspector', label: 'Probationary Inspector', type: 'text', personSearch: true },
  { key: 'oversightInspector', label: 'Oversight Inspector', type: 'text', personSearch: true },
  { key: 'partial', label: 'Partial', type: 'checkbox' },
  { key: 'portionInspected', label: 'Portion of Weld Inspected', type: 'text' },

  /* ── NDT RT/UT ── */
  { key: 'degreeRt', label: 'Degree of RT Performed', type: 'select',
    options: RT_DEGREE_OPTIONS },
  { key: 'rtFileNumber', label: 'RT File Number', type: 'text' },
  { key: 'defectCode', label: 'Defect Code', type: 'select',
    options: [{ label: 'PO - Porosity', value: 'PO' }, { label: 'SI - Slag Inclusion', value: 'SI' },
      { label: 'LF - Lack of Fusion', value: 'LF' }, { label: 'IP - Incomplete Penetration', value: 'IP' },
      { label: 'CR - Crack', value: 'CR' }, { label: 'UC - Undercut', value: 'UC' }] },

  /* ── NDT MT/PT ── */
  { key: 'idAccessible', label: 'Inner surface of the weld / ID is accessible', type: 'select',
    options: [{ label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }] },
  { key: 'penetrantManufacturer', label: 'Penetrant Manufacturer', type: 'select', optionsFrom: 'Admin > Penetrant Types: Manufacturer' },
  { key: 'penetrantType', label: 'Penetrant Type', type: 'select', optionsFrom: 'Admin > Penetrant Types: Type', filteredBy: 'penetrantManufacturer' },

  /* ── NDT 5X/VT ── */
  { key: 'weldColor', label: 'Weld Color', type: 'select',
    options: [{ label: 'Shiny Silver', value: 'shiny-silver' }, { label: 'Straw', value: 'straw' },
      { label: 'Light Blue', value: 'light-blue' }, { label: 'Dark Blue', value: 'dark-blue' },
      { label: 'Gray Powder', value: 'gray-powder' }, { label: 'Yellow Powder', value: 'yellow-powder' }] },

  /* ── Fit / Pre-Fit ── */
  { key: 'consumableInsertType', label: 'Consumable Insert Type', type: 'select', optionsFrom: 'Navwald > Filler Metal Types', ownFormSteps: FIT_STEPS },
  { key: 'consumableInsertSize', label: 'Consumable Insert Size', type: 'select', optionsFrom: 'Navwald > Filler Metal Sizes', ownFormSteps: FIT_STEPS },
  { key: 'consumableInsertId', label: 'Consumable Insert MIC', type: 'text', ownFormSteps: FIT_STEPS },
  { key: 'backingRingType', label: 'Backing Ring Type', type: 'select', options: BACKING_RING_OPTIONS, ownFormSteps: FIT_STEPS },
  { key: 'backingRingId', label: 'Backing Ring MIC', type: 'text', ownFormSteps: FIT_STEPS },
  { key: 'deferTack', label: 'Defer Tack', type: 'checkbox', ownFormSteps: ['fit'] },

  /* ── Weld Build-Up ── */
  /* the joint's two members, read-only (Prepopulated from the joint on Signoff Type Forms), each with a
     checkbox for whether the build-up affects it */
  { key: 'joiningItemName', label: 'Joining Item', type: 'text', disabled: true },
  { key: 'joiningItemAffected', label: 'Joining Item affected', type: 'checkbox' },
  { key: 'joinToItemName', label: 'Join To Item', type: 'text', disabled: true },
  { key: 'joinToItemAffected', label: 'Join To Item affected', type: 'checkbox' },

  /* ── Repair ── */
  { key: 'repairType', label: 'Repair Code', type: 'select', optionsFrom: 'Admin > Repair Codes' },
  /* "exceeded" sends the joint to that phase's RT/UT, so the forms show it only when there is one:
     N Ind 1 and 2 joints have the NQC RT/UT row, N Ind 3 the regular row */
  { key: 'allowableThicknessExceededN1', label: 'Allowable thickness of 3/8 inch or 20% of material thickness, whichever is less, has been exceeded (Nuclear Indicator 1) - Volumetric inspection (UT/RT) is required', type: 'checkbox' },
  { key: 'allowableThicknessExceededN23', label: 'Allowable thickness of 3/16 inch or 20% of material thickness, whichever is less, has been exceeded (Nuclear Indicators 2/3) - Volumetric inspection (UT/RT) is required', type: 'checkbox' },

  /* ── Joint page ── */
  /* the joint's References (file names), the width of the form (Correct shows it on every step regardless) */
  { key: 'references', label: 'References', type: 'checkbox', typeLabel: 'Special', ownComponent: true },

  /* ── Signoff section ── (placed in the form by the Layout list on whichever step lists them) */
  /* the Type droplist; its options and default are on Admin > Signoff Type to Routing */
  { key: 'type', label: 'Type', type: 'select', optionsFrom: 'Admin > Signoff Type to Routing', ownComponent: true },
  /* what an inspection routing inspects, read-only (signoff-forms-logic/inspecting.ts): Fit on Fit-Up Insp, the
     phase's weld routing on Root, Layer and Final NDT, Excavation on Excavation NDT; saved with the signoff */
  { key: 'inspecting', label: 'Inspecting', type: 'text', typeLabel: 'Special', ownComponent: true },
  /* an ordinary field: Admin > Routing Settings "Rejected when" decides what rejects a signoff, seeded as this field is UNSAT */
  { key: 'result', label: 'Inspection Results', type: 'radio', options: [{ label: 'SAT', value: 'sat' }, { label: 'UNSAT', value: 'unsat' }] },
  /* the Comments box, saved in the step's signoffInputs */
  { key: 'comments', label: 'Comments', type: 'text', signoffValue: true },

  /* ── Fit-Up Insp ── */
  { key: 'releaseToWelding', label: 'Release to welding upon inspection', type: 'checkbox', startsChecked: true },
  /* Verification: each Fabrication value, read-only (Prepopulated from the joint on Signoff Type Forms),
     with its "verified" checkbox on the same line (Weld Build-Up's Affected Item uses the MIC pair too) */
  { key: 'fabId1Value', label: 'Joining Item MIC', type: 'text', disabled: true },
  { key: 'verifyMic1', label: 'Joining Item MIC verified', type: 'checkbox' },
  { key: 'fabId2Value', label: 'Join To Item MIC', type: 'text', disabled: true },
  { key: 'verifyMic2', label: 'Join To Item MIC verified', type: 'checkbox' },
  { key: 'fabDrawingRevValue', label: 'Drawing Rev Execution', type: 'text', disabled: true },
  { key: 'verifyDrawingRev', label: 'Drawing Rev Execution verified', type: 'checkbox' },
  { key: 'fabActualThicknessValue', label: 'Actual Thickness', type: 'text', disabled: true },
  { key: 'verifyActualThickness', label: 'Actual Thickness verified', type: 'checkbox' },
  { key: 'fabRevisedJointDesignValue', label: 'Revised Joint Design', type: 'text', disabled: true },
  { key: 'verifyRevisedJointDesign', label: 'Revised Joint Design verified', type: 'checkbox' },

  /* ── Records Review ── */
  /* the joint's History table, so the reviewer can check the signoffs alongside the record */
  { key: 'signoffHistory', label: 'Signoff History', type: 'checkbox', typeLabel: 'Special', ownComponent: true },
  /* Verification: each Joint Details value, read-only (Prepopulated from the joint), with its "verified" checkbox */
  ...RECORD_VERIFICATION.flatMap(([value, check, label]): SignoffFormField[] => [
    { key: value, label, type: 'text', disabled: true },
    { key: check, label: `${label} verified`, type: 'checkbox' },
  ]),
];

/* ── Storage ── */

/* a Text field that takes a number or NC */
export const isNumberOrNc = (f: Pick<SignoffFormField, 'type' | 'textFormat'>) => f.type === 'text' && f.textFormat === 'numberOrNc';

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
