/* The one list of everything available for configuration. Each entry says what the field is and where
   its value comes from, its Source: Joint Details, Calculated, Fabrication or Signoff Form.
   The catalog says what a field is; other code decides when it is used. Which fields each admin screen
   offers, and the per-routing fields generated from these rows, are in field-choices.ts. The Fabrication
   form builds its fields from fabrication-logic/fabrication-fields.ts; this list only maps them in.

   How the file is laid out, top to bottom:
   1. What an entry is: the types every row uses.
   2. Joint Details rows: values read straight off the joint record.
   3. Calculated rows: Yes/No facts worked out from the joint (and, for some, from Fabrication).
   4. Fabrication rows: one row per Fabrication form field.
   5. Signoff Form rows: the stored Admin > Signoff Form Fields table, with live option lists attached.
   6. The list itself, plus small lookups other code asks about a single field. */

/* lists and lookups the rows below read their values or choices from */
import { getProcedureFillerMetalSizes, getProcedureFillerMetalTypes } from '../../future/weld-engineering/procedure-service/procedure-catalog-service';
import { PROGRESSION_ATTRIBUTE_CODES } from '../../data/attribute-codes';
import { defectCodeOptions } from '../../data/defect-codes';
import { inspectionProcedureOptions } from '../../data/inspection-procedures';
import { getJointDesign, jointDesignOptions } from '../../data/joint-designs';
import { Job, MCL_POOL, SS_VALUES, DSS_VALUES, N_IND_POOL, NDT_EACH_VALUES, NDT_REQUIREMENT_VALUES, PIPE_SIZES, PLATE_THICKNESSES, WALL_THICKNESSES, WELD_TYPES } from '../../data/jobs';
import { hasMaterialFlag, MaterialFlag } from '../../data/material-classification';
import { requiresTraceability } from '../../data/mcl-traceability';
import { NDT_LABELS } from '../../data/ndt-labels';
import { penetrantManufacturerOptions, penetrantTypeOptions } from '../../data/penetrants';
import { isShipboardLocation, locationOptions } from '../../data/locations';
import { weldColorOptions } from '../../data/weld-colors';
import { jointAttributeCodes } from '../attribute-codes-logic/attribute-context';
import { FABRICATION_FIELDS } from '../fabrication-logic/fabrication-fields';
import { jointDetailsUt, jointDetailsVt } from '../joint-details-logic/joint-details-values';
import { WorkflowStage } from '../model/workflow-types';
import { fabricationSigned } from '../fabrication-logic/fabrication-steps';
import { FieldCondition } from '../conditions-logic/form-conditions';
import { repairCodeOptions } from '../signoff-forms-logic/repair-code-options';
import { weldPositionOptions } from '../signoff-forms-logic/weld-position-options';
/* the stored Signoff Form Fields table and the shape of one of its rows */
import { FieldOption, FixedAnswer, getSignoffFormFields, SignoffFormField } from '../../data/signoff-form-fields';

/* ── What an entry is ── */

/* where a field's value comes from; shown as the Source in admin droplists */
export type FieldSource = 'Joint Details' | 'Calculated' | 'Fabrication' | 'Signoff Form';

/* the part of a workflow stage a condition reads (kept structural to avoid importing the workflow files) */
export interface StageAnswers {
  id: string;                               /* the routing's id, e.g. 'fit' */
  signed: boolean;                          /* routing answers only count once this is true */
  inputs: Record<string, string>;           /* the routing's ordinary field values, by field key */
  signoffInputs: Record<string, string>;    /* values saved with the sign-off itself (Comments, Defer Tack, ...) */
  inspectionType?: string;                  /* the Type picked on this routing, e.g. MT or PT */
  insertion?: { originInspectionType?: string };   /* an added routing: the Type of the inspection that added it */
}

/* the joint's Fabrication values, by Fabrication field key; blank until entered */
export type Fabrication = Record<string, string>;

/* a field a condition can test: a catalog row, or one field-choices.ts generates for a routing */
export interface ConditionCatalogField {
  key: string;            /* what a saved condition clause stores to name this field */
  label: string;          /* the name admin screens and rule text show */
  source: Exclude<FieldSource, 'Signoff Form'> | 'Routing answers' | 'This routing';
  values: string[];       /* none = a typed value (is / is not compare whole text, any case) */
  /* only has a value once a routing is signed or Fabrication is filled in, so it is re-checked as the joint moves */
  stepAnswer?: boolean;
  /* reads this field's current value for a joint, as text; the condition compares against it */
  get: (job: Job, stages: StageAnswers[], fab?: Fabrication) => string;
  /* shown instead of the stored value (a routing's own option values, e.g. straw -> Straw) */
  valueLabel?: (v: string) => string;
  /* a Yes/No field's sentence in a Signoff Type Form's rule text */
  yesText?: string;
  noText?: string;
}

/* the Type column admin shows for each kind of form input */
const FIELD_TYPE_LABELS = { text: 'Text', number: 'Number', select: 'Droplist', checkbox: 'Checkbox', radio: 'Radio' } as const;

/* "Prepopulated from ... when": when `when` starts holding (checked against this step's own fields
   and whether an engineering override has it), or its source changes while it holds, the field
   copies the source's value; it's blanked when `when` stops holding. Whether it can be typed into
   is its separate Disabled when rule. The source is another step's recorded value, a field on this
   same step, the WTN, or what EWACC sent for the step (ewacc-service/).
   fieldKey is the field to copy from; `from` picks which of the four sources (unset = another step). */
export type FieldFill = { fieldKey: string; when: FieldCondition }
  & ({ from?: 'step'; stepId: string } | { from: 'thisStep' } | { from: 'wtn' } | { from: 'ewacc' });

/* passed through so code that imports the catalog doesn't also need data/signoff-form-fields.ts */
export type { FixedAnswer };

/* A catalog field with the form's rules evaluated for this signoff. Never stored on a routing. */
export interface FormField extends SignoffFormField {
  required?: boolean;           /* the field's Required rule holds on this signoff */
  requiredMessage?: string;     /* the message shown when it's left blank */
}

/* the three kinds of catalog entry: a rule row (Joint Details, Calculated, Fabrication), a Signoff Form
   row, and either one */
export type RuleEntry = ConditionCatalogField & { source: Exclude<FieldSource, 'Signoff Form'> };
export type SignoffFormEntry = SignoffFormField & { source: 'Signoff Form' };
export type CatalogEntry = RuleEntry | SignoffFormEntry;

/* sets the Source on the rows themselves: copying them would freeze rows whose options are live getters */
function inSection<S extends FieldSource, R extends object>(source: S, rows: R[]): (R & { source: S })[] {
  for (const row of rows) (row as R & { source: S }).source = source;
  return rows as (R & { source: S })[];
}

/* a rule row as written below, before inSection adds its Source */
type RuleRow = Omit<ConditionCatalogField, 'source'>;

/* small helpers the rows share */
const YES_NO = ['Yes', 'No'];                                   /* the choices of every Yes/No row */
const yesNo = (b: boolean) => b ? 'Yes' : 'No';                 /* a true/false fact as Yes or No */
const upper = (v: string) => (v || '').trim().toUpperCase();    /* NDT requirement values compare in capitals */
const RT_DEGREES = ['NA', '10', '100', '360', '60', '75'];      /* the RT Root / RT Final choices */

/* ── Joint Details: what the Joint Details panel shows (Routing left out: it's what these rules decide).
   UT/VT read the same values the panel shows (UT X or -, VT X or blank). ── */

/* a row that reads one joint property as it is; `values` are the choices offered (none = typed) */
const text = (key: keyof Job, label: string, values: string[] = []): RuleRow =>
  ({ key, label, values, get: j => String(j[key] ?? '') });

const JOINT_DETAILS: RuleEntry[] = inSection('Joint Details', [
  /* Nuclear indicator */
  { key: 'nInd', label: 'N Ind.', values: N_IND_POOL, get: j => j.nInd },
  /* SS is NS (no), SS or HI; a blank SS reads as NS */
  { key: 'ss', label: 'SS', values: SS_VALUES, get: j => j.ss || 'NS' },
  /* stored as true/false on the joint, tested as Yes/No */
  { key: 'sfff', label: 'SFCC', values: YES_NO, get: j => yesNo(!!j.sfff) },
  /* DSS-SOC is F (yes) or N (no); a blank reads as N */
  { key: 'dssAaa', label: 'DSS-SOC', values: DSS_VALUES, get: j => j.dssAaa || 'N' },
  { key: 'weldType', label: 'Weld Type', values: WELD_TYPES, get: j => j.weldType },
  /* the NDT requirements; labels come from NDT_LABELS so they match the Joint Details panel */
  { key: 'ndtRoot', label: NDT_LABELS.ndtRoot, values: NDT_REQUIREMENT_VALUES, get: j => upper(j.ndtRoot) },
  { key: 'rtRoot', label: NDT_LABELS.rtRoot, values: RT_DEGREES, get: j => j.rtRoot },
  /* NDT Each can be blank, offered as "Blank" */
  { key: 'ndtEach', label: NDT_LABELS.ndtEach, values: ['', ...NDT_EACH_VALUES], valueLabel: v => v || 'Blank', get: j => upper(j.ndtEach) },
  { key: 'ndtFinal', label: NDT_LABELS.ndtFinal, values: NDT_REQUIREMENT_VALUES, get: j => upper(j.ndtFinal) },
  { key: 'rtFinal', label: NDT_LABELS.rtFinal, values: RT_DEGREES, get: j => j.rtFinal },
  /* the joint's identity and drawing */
  text('xrefid', 'XREFID'), text('ship', 'Ship'), text('hull', 'Hull'), text('drawing', 'Drawing'),
  text('drawingRev', 'Drawing Rev'), text('joint', 'Joint'), text('jointDesign', 'Joint Design'),
  text('pipeSize', 'Pipe Size', PIPE_SIZES), text('wallThickness', 'Wall Thickness', WALL_THICKNESSES),
  text('sequenceNumber', 'Sequence #'), text('engineeringNotes', 'Engineering Notes'),
  /* the two joint members: material class, material type and item */
  text('mcl1', 'MCL 1', MCL_POOL), text('materialType1', 'Material Type 1'), text('joiningItem', 'Joining Item'),
  text('mcl2', 'MCL 2', MCL_POOL), text('materialType2', 'Material Type 2'), text('joinToItem', 'Join To Item'),
  /* Structural only (blank on pipe joints) */
  text('mcl3', 'MCL 3', MCL_POOL), text('materialType3', 'Material Type 3'), text('item3', 'Material 3 Item'),
  text('thickness1', 'Material 1 Thickness', PLATE_THICKNESSES), text('thickness2', 'Material 2 Thickness', PLATE_THICKNESSES),
  text('thickness3', 'Material 3 Thickness', PLATE_THICKNESSES),
  /* worked out the same way the Joint Details panel shows them */
  { key: 'ut', label: NDT_LABELS.ut, values: ['X', '-'], get: jointDetailsUt },
  { key: 'vt', label: NDT_LABELS.vt, values: ['X'], get: jointDetailsVt },
  /* work paperwork and reference numbers */
  text('order', 'Order'), text('workPackage', 'Work Package'), text('workPermit', 'Work Permit'), text('waff', 'WAFF'),
  text('serialNumber', 'Serial Number'), text('refitNumber', 'Refit #'), text('repairNumber', 'Repair #'),
  text('er1', 'ER1'), text('er2', 'ER2'), text('er3', 'ER3'), text('er4', 'ER4'),
  /* each attribute code slot on its own; "Has attribute code (any slot)" under Calculated tests all four */
  text('attributeCode1', 'Attribute Code 1'), text('attributeCode2', 'Attribute Code 2'),
  text('attributeCode3', 'Attribute Code 3'), text('attributeCode4', 'Attribute Code 4'),
] as RuleRow[]);

/* ── Calculated: worked out from the joint, then (stepAnswer) from what Fabrication and signoffs add ── */

/* Revised Joint Design takes priority; falls back to the Joint Details joint design */
function effectiveJointDesign(job: Job, fab: Fabrication): string {
  return (fab['revisedJointDesign'] ?? '').trim() || job.jointDesign;
}

/* the joint design in use (revised one first) is marked in Admin > Joint Designs as needing an insert */
export function jointDesignRequiresInsert(job: Job, fab: Fabrication): boolean {
  const code = effectiveJointDesign(job, fab);
  return !!code && !!getJointDesign(code)?.requiresConsumableInsert;
}

/* the same, for a backing ring */
export function jointDesignRequiresBackingRing(job: Job, fab: Fabrication): boolean {
  const code = effectiveJointDesign(job, fab);
  return !!code && !!getJointDesign(code)?.requiresBackingRing;
}

/* either joint member's MCL requires material traceability (Admin > Material Traceability) */
function jointRequiresTraceability(job: Job): boolean {
  return requiresTraceability(job.mcl1) || requiresTraceability(job.mcl2);
}

/* the shipboard row's key, exported because other code checks for it by name */
export const SHIPBOARD_FIELD = 'fabricationShipboard';

/* a Yes/No row that reads Fabrication as well as the joint (so it's a stepAnswer row), with its rule-text
   sentences; a missing Fabrication reads as empty */
const fact = (key: string, label: string, get: (job: Job, fab: Fabrication) => boolean, yesText: string, noText: string): RuleRow =>
  ({ key, label, values: YES_NO, stepAnswer: true, get: (job, _stages, fab) => yesNo(get(job, fab ?? {})), yesText, noText });

const CALCULATED: RuleEntry[] = inSection('Calculated', [
  /* the joint's attribute codes from all four slots, comma separated; joint-conditions.ts matches each
     code separately for this key rather than comparing the whole text */
  { key: 'attributeCodes', label: 'Has attribute code (any slot)', values: PROGRESSION_ATTRIBUTE_CODES.map(a => a.code),
    get: j => jointAttributeCodes(j).join(', ') },
  /* one row per material flag (Admin > Material Classification): Yes when either member has it.
     Only titanium has rule-text sentences. */
  ...(['nonFerrous', 'austenitic', 'titanium'] as MaterialFlag[]).map((flag): RuleRow => ({
    key: `material.${flag}`, label: `Either material is ${flag === 'nonFerrous' ? 'non-ferrous' : flag}`,
    values: YES_NO, get: job => yesNo(hasMaterialFlag(job, flag)),
    ...(flag === 'titanium' ? { yesText: 'the joint is titanium', noText: 'the joint is not titanium' } : {}),
  })),
  /* the Joint Details joint design only (ignores a Revised Joint Design; the "Current" rows below don't) */
  { key: 'jdInsert', label: 'Joint Design needs Consumable Insert', values: YES_NO,
    get: j => yesNo(!!getJointDesign(j.jointDesign)?.requiresConsumableInsert) },
  { key: 'jdRing', label: 'Joint Design needs Backing Ring', values: YES_NO,
    get: j => yesNo(!!getJointDesign(j.jointDesign)?.requiresBackingRing) },
  /* material traceability (Admin > Material Traceability), for the joint and for each part */
  { key: 'controlledMaterial', label: 'Controlled Material', values: YES_NO, get: j => yesNo(jointRequiresTraceability(j)),
    yesText: 'either part requires material traceability', noText: 'neither part requires material traceability' },
  { key: 'part1Traceability', label: 'Part 1 requires material traceability', values: YES_NO, get: j => yesNo(requiresTraceability(j.mcl1)),
    yesText: 'part 1 requires material traceability', noText: 'part 1 does not require material traceability' },
  { key: 'part2Traceability', label: 'Part 2 requires material traceability', values: YES_NO, get: j => yesNo(requiresTraceability(j.mcl2)),
    yesText: 'part 2 requires material traceability', noText: 'part 2 does not require material traceability' },
  /* blank until Fit (which signs Fabrication) is signed, then whether the Fabrication Location is
     marked shipboard in Admin > Locations */
  { key: SHIPBOARD_FIELD, label: 'Fabrication Location is shipboard (once Fit is signed)', values: YES_NO, stepAnswer: true,
    get: (_job, stages, fab) => fabricationSigned(stages as WorkflowStage[]) ? yesNo(isShipboardLocation(fab?.['location'])) : '' },
  /* the joint design in use, a Revised Joint Design first */
  fact('consumableInsertRequired', 'Current Joint Design needs Consumable Insert', jointDesignRequiresInsert,
    'the joint design needs a consumable insert', 'the joint design doesn\'t need a consumable insert'),
  fact('backingRingRequired', 'Current Joint Design needs Backing Ring', jointDesignRequiresBackingRing,
    'the joint design needs a backing ring', 'the joint design doesn\'t need a backing ring'),
  /* Yes once anything (not just spaces) is typed in Revised Joint Design */
  fact('revisedJointDesignEntered', 'Revised Joint Design entered', (_job, fab) => !!(fab['revisedJointDesign'] ?? '').trim(),
    'a Revised Joint Design is entered', 'no Revised Joint Design is entered'),
] as RuleRow[]);

/* ── Fabrication: every Fabrication value, blank until entered ── */

/* Location and Revised Joint Design read their admin-edited lists each time they're asked;
   any other field uses its own fixed options (none = typed value) */
function fabricationOptions(key: string, own?: { label: string; value: string }[]): { label: string; value: string }[] {
  if (key === 'location') return locationOptions();
  if (key === 'revisedJointDesign') return jointDesignOptions();
  return own ?? [];
}

/* one row per Fabrication form field, keyed 'fab.<field key>' and labelled "Fabrication: <label>" */
const FABRICATION: RuleEntry[] = inSection('Fabrication', FABRICATION_FIELDS.map((f): RuleRow => ({
  key: `fab.${f.key}`, label: `Fabrication: ${f.label}`, stepAnswer: true,
  /* a getter, so an admin change to Locations or Joint Designs shows without rebuilding the catalog */
  get values() { return fabricationOptions(f.key, f.options).map(o => o.value); },
  /* the option's label for a stored value; a typed value shows as typed */
  valueLabel: v => fabricationOptions(f.key, f.options).find(o => o.value === v)?.label ?? v,
  /* the joint's Fabrication value, blank when not entered */
  get: (_job, _stages, fab) => fab?.[f.key] ?? '',
})));

/* ── Signoff Form: every input a signoff form can show, from Admin > Signoff Form Fields
   (data/signoff-form-fields.ts). Signoff Type Forms picks from these; it cannot define fields outside
   them. A list whose choices come from an admin table or another system is read live from it. ── */

/* field key -> where its choices are read from each time they're asked for (the admin table or system
   its "Options from" names); a field not listed here uses the choices typed into its row */
const LIVE_OPTIONS: Record<string, () => FieldOption[]> = {
  weldPosition: () => weldPositionOptions(),                    /* Weld Engineering (Navwald) */
  procedureUsed: () => inspectionProcedureOptions(),            /* Admin > Inspection Procedures */
  defectCode: () => defectCodeOptions('', true),                /* Admin > Defect Codes */
  penetrantManufacturer: () => penetrantManufacturerOptions(),  /* Admin > Penetrants */
  penetrantType: () => penetrantTypeOptions(),
  weldColor: () => weldColorOptions(),                          /* Admin > Weld Colors */
  consumableInsertType: () => getProcedureFillerMetalTypes(),   /* Weld Engineering filler metals */
  consumableInsertSize: () => getProcedureFillerMetalSizes(),
  repairType: () => repairCodeOptions(true),                    /* Admin > Repair Codes */
};

/* a stored row as a catalog entry: a copy with Source 'Signoff Form', and for a live list an `options`
   getter in place of the stored options */
function catalogEntry(row: SignoffFormField): SignoffFormEntry {
  const entry: SignoffFormEntry = { ...row, source: 'Signoff Form' };
  const live = LIVE_OPTIONS[row.key];
  if (live) Object.defineProperty(entry, 'options', { get: live, enumerable: true });
  return entry;
}

/* rebuilt when the stored table is replaced */
let builtFrom: SignoffFormField[] | undefined;   /* the stored rows the entries were last built from */
let built: SignoffFormEntry[] = [];              /* those entries */

/* every Signoff Form field, Inactive ones included. Saving the table replaces its array, so a different
   array means it changed and the entries are rebuilt; otherwise the same entries are handed back. */
export function formFields(): SignoffFormEntry[] {
  const rows = getSignoffFormFields();
  if (rows !== builtFrom) {
    builtFrom = rows;
    built = rows.map(catalogEntry);
  }
  return built;
}

/* the fields a form can use: an Inactive field is left off every form, and its saved values aren't shown */
export function activeFormFields(): SignoffFormEntry[] {
  return formFields().filter(f => !f.inactive);
}

/* whether the Signoff Form field with this key is Inactive (an unknown key is not) */
export function isInactiveFormField(key: string): boolean {
  return !!lookupCatalogField(key)?.inactive;
}

/* ── The list ── */

/* every entry, in Source order: Joint Details, Calculated, Fabrication, Signoff Form */
export function fieldCatalog(): CatalogEntry[] {
  return [...JOINT_DETAILS, ...CALCULATED, ...FABRICATION, ...formFields()];
}

/* a Signoff Form field by key */
export function lookupCatalogField(key: string): SignoffFormEntry | undefined {
  return formFields().find(f => f.key === key);
}

/* Admin describes the allowed value as well as the numeric control. In order: the row's own Type label
   (e.g. Special), Person for a person search, "Number or NC" for a number that takes NC, else the
   input type's name. */
export function catalogFieldTypeLabel(field: Pick<SignoffFormField, 'type' | 'allowsNc' | 'typeLabel' | 'personSearch'>): string {
  if (field.typeLabel) return field.typeLabel;
  if (field.personSearch) return 'Person';
  return field.type === 'number' && field.allowsNc ? 'Number or NC' : FIELD_TYPE_LABELS[field.type];
}

/* where a droplist or radio's choices come from, for admin ("" for other field types) */
export function catalogFieldOptionsFrom(field: Pick<SignoffFormField, 'type' | 'optionsFrom'>): string {
  if (field.type !== 'select' && field.type !== 'radio') return '';
  return field.optionsFrom ?? 'Typed list';
}

/* a verify-grid row (keys start with "verify"): a checkbox ticked against a value its step's
   definition says where to read (verifyAgainst); a step's rows are drawn together as one grid */
export function isVerifyRow(key: string): boolean {
  return key.startsWith('verify');
}

/* whether the field is typed with the person search (a name from People) */
export function isPersonField(key: string): boolean {
  return !!lookupCatalogField(key)?.personSearch;
}
