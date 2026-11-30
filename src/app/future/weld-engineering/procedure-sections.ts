/* Weld Engineering - procedure sections. Every section of a procedure (one WTN) is a row here, edited in
   Admin > Procedure Sections; sections are numbered by list order. The 11 starting sections are
   seeded below. Only the section/field definitions live here; each procedure keeps its values for
   every field in one bag, Procedure.extraFields, keyed by ExtraField.key. A new field is a new key in
   that bag, never a new property on Procedure -- in a real database the definitions are two tables
   and the bag is one JSON column on the procedure row.
   Each procedure ticks which sections it has (Procedure.sectionIds). Locked fields have fixed keys
   because other systems read them (only through procedure-usage.ts); they can be renamed and moved
   to another section but never removed or change type. Sections and fields can be added, renamed,
   reordered and removed; what blocks a removal or move is in procedure-section-usage.ts.
   Value rules (blank, text, validation) are in procedure-field-values.ts. */
import { signal } from '@angular/core';
import { STORAGE } from '../../data/storage-keys';
import type { QualGroup } from './qualifications-logic/qual-requirements';
import type { OptionSourceId } from './procedure-option-sources';

export type ExtraFieldType = 'text' | 'number' | 'range' | 'list' | 'multi' | 'table' | 'limit' | 'grid' | 'images' | 'override' | 'quals';

/* the types a new field can be; override and quals are only the seeded locked fields' types */
export const EXTRA_FIELD_TYPE_OPTIONS: { label: string; value: ExtraFieldType }[] = [
  { label: 'Text', value: 'text' },
  { label: 'Number', value: 'number' },
  { label: 'Min / Max range', value: 'range' },
  { label: 'Pick one from a list', value: 'list' },
  { label: 'Pick many from a list', value: 'multi' },
  { label: 'Pick from another admin table', value: 'table' },
  { label: 'Number or NC = no limit', value: 'limit' },
  { label: 'Grid (rows of set columns)', value: 'grid' },
  { label: 'Images', value: 'images' },
];

/* the kinds of value a grid column holds; the same rules as a field of that type */
export type GridColumnType = 'text' | 'number' | 'range' | 'list' | 'limit';
export const GRID_COLUMN_TYPE_OPTIONS: { label: string; value: GridColumnType }[] = [
  { label: 'Number or NC = no limit', value: 'limit' },
  { label: 'Number', value: 'number' },
  { label: 'Text', value: 'text' },
  { label: 'Min / Max range', value: 'range' },
  { label: 'Pick one from a list', value: 'list' },
];

/* one column of a grid field, set when the field is added; key is unique within the field */
export interface GridColumn { key: string; label: string; type: GridColumnType; options: string[]; }

/* the most images one images field holds (the demo keeps them in browser storage) */
export const MAX_IMAGES_PER_FIELD = 6;

const TYPE_LABELS: Record<ExtraFieldType, string> = {
  ...Object.fromEntries(EXTRA_FIELD_TYPE_OPTIONS.map(o => [o.value, o.label])) as Record<ExtraFieldType, string>,
  override: 'Override group',
  quals: 'Qualification requirement',
};

export function fieldTypeLabel(type: ExtraFieldType): string {
  return TYPE_LABELS[type];
}

export interface ExtraField {
  key: string;        /* unique across all sections; the extraFields key. Set once from the label, or fixed for a locked field */
  label: string;
  type: ExtraFieldType;
  required: boolean;
  options: string[];  /* the choices typed in for a 'list' or 'multi' field, empty otherwise */
  source?: OptionSourceId;  /* where a 'table' field's choices come from (or a locked list field's) */
  locked?: boolean;
  width?: FieldWidth; /* form and PDF width; unset = Auto (procedure-field-width.ts) */
  columns?: GridColumn[]; /* a 'grid' field's columns */
}

/* a set width in pixels, or a line of its own */
export type FieldWidth = number | 'full';

export interface ProcedureSection {
  id: string;
  name: string;
  fields: ExtraField[];
}

export interface RangeValue { min: number | null; max: number | null; }

/* an override group's parts, in form/PDF order */
export const OVERRIDE_PARTS = [
  { key: 'phMin', label: 'PH Min' }, { key: 'phMax', label: 'PH Max' },
  { key: 'ipMin', label: 'IP Min' }, { key: 'ipMax', label: 'IP Max' },
  { key: 'note', label: 'Note' },
] as const;
export type OverrideValue = Record<typeof OVERRIDE_PARTS[number]['key'], string>;

/* one grid row: column key -> cell (text, list and limit cells are strings) */
export type GridCell = string | number | RangeValue | null;
export type GridRow = Record<string, GridCell>;
export interface GridValue { rows: GridRow[]; }

/* an images field holds references; the image files are kept apart (data/procedure-images.ts) and
   fetched one at a time with the image service's getProcedureImage(id) */
export interface ImageRef { id: string; name: string; caption: string; }
export interface ImagesValue { images: ImageRef[]; }

/* text, list, table and limit values are strings; multi is string[] */
export type ExtraFieldValue = string | number | string[] | RangeValue | OverrideValue | QualGroup | GridValue | ImagesValue | null;
export type ExtraFields = Record<string, ExtraFieldValue>;

/* ── Seeded sections ── */
export const JOINT_TYPES = ['Groove', 'Fillet', 'Plug', 'Edge'];
export const BACKING_OPTIONS = ['None', 'Backing Strip', 'Consumable Insert', 'Gas Backing'];
export const WELD_PROGRESSIONS = ['N/A', 'Uphill', 'Downhill'];
export const CURRENT_TYPES = ['AC', 'DCEP', 'DCEN'];

const text = (key: string, label: string): ExtraField => ({ key, label, type: 'text', required: false, options: [] });
const list = (key: string, label: string, options: string[]): ExtraField => ({ key, label, type: 'list', required: false, options });
const num = (key: string, label: string): ExtraField => ({ key, label, type: 'number', required: false, options: [] });
const range = (key: string, label: string): ExtraField => ({ key, label, type: 'range', required: false, options: [] });
/* Travel Speed: a demo grid, a row per pass with its speed range */
const TRAVEL_SPEED_GRID: ExtraField = {
  key: 'travelSpeeds', label: 'Travel Speed (in/min)', type: 'grid', required: false, options: [], width: 'full',
  columns: [
    { key: 'pass', label: 'Pass', type: 'list', options: ['Root', 'Hot', 'Fill', 'Cap'] },
    { key: 'speed', label: 'Speed (in/min)', type: 'range', options: [] },
  ],
};
const locked = (key: string, label: string, type: ExtraFieldType, source?: OptionSourceId): ExtraField =>
  ({ key, label, type, required: false, options: [], locked: true, ...(source ? { source } : {}) });

const SEEDED_SECTIONS: ProcedureSection[] = [
  { id: 'sec-base-metal', name: 'Base Metal', fields: [
    locked('baseMetal1Type', 'Base Metal 1 Type', 'list', 'materialTypes'),
    locked('baseMetal2Type', 'Base Metal 2 Type', 'list', 'materialTypes'),
    num('baseMetalThicknessMin', 'Thickness Min (in)'), num('baseMetalThicknessMax', 'Thickness Max (in)'),
  ] },
  { id: 'sec-joint-design', name: 'Joint Design', fields: [
    list('jointType', 'Joint Type', JOINT_TYPES), num('grooveAngle', 'Groove Angle (deg)'),
    num('rootOpening', 'Root Opening (in)'), list('backing', 'Backing', BACKING_OPTIONS),
  ] },
  { id: 'sec-welding-position', name: 'Welding Position', fields: [
    locked('weldPosition', 'Position', 'table', 'weldPositions'),
    list('weldProgression', 'Progression', WELD_PROGRESSIONS),
  ] },
  { id: 'sec-filler-metal', name: 'Filler Metal', fields: [
    locked('fillerMetalTypes', 'Filler Metal Types', 'multi', 'fillerMetalTypes'),
    locked('fillerMetalClassification', 'Classification', 'list', 'fillerClassifications'),
    locked('fillerMetalSizes', 'Filler Metal Sizes', 'multi', 'fillerMetalSizes'),
  ] },
  { id: 'sec-welder-quals', name: 'Welder Qualifications', fields: [
    locked('requiredQuals', 'Welder Qualifications', 'quals'),
  ] },
  { id: 'sec-preheat-interpass', name: 'Preheat & Interpass Temperatures', fields: [
    locked('phMin', 'PH Min', 'limit'), locked('phMax', 'PH Max', 'limit'),
    locked('ipMin', 'IP Min', 'limit'), locked('ipMax', 'IP Max', 'limit'),
    locked('override', 'Override Requirements', 'override'),
  ] },
  { id: 'sec-equipment', name: 'Equipment', fields: [
    list('currentType', 'Current Type', CURRENT_TYPES), text('powerSource', 'Power Source'),
  ] },
  { id: 'sec-gas', name: 'Gas', fields: [
    text('shieldingGas', 'Shielding Gas'), num('gasFlowRate', 'Gas Flow Rate (CFH)'), text('backingGas', 'Backing Gas'),
  ] },
  { id: 'sec-heat-input', name: 'Heat Input', fields: [
    num('heatInputMin', 'Heat Input Min'), num('heatInputMax', 'Heat Input Max'),
  ] },
  { id: 'sec-parameters', name: 'Parameters', fields: [
    range('amperageRange', 'Amperage (A)'), range('voltageRange', 'Voltage (V)'), TRAVEL_SPEED_GRID,
  ] },
  { id: 'sec-heat-treatment', name: 'Heat Treatment', fields: [
    num('pwhtTemp', 'PWHT Temp (°F)'), num('pwhtTime', 'PWHT Time (hr)'),
  ] },
];

/* seeded procedures tick every seeded section */
export const SEEDED_SECTION_IDS = SEEDED_SECTIONS.map(s => s.id);

/* the sections a procedure has, in list order, each with its number: a section keeps its number on
   every procedure, so a procedure without section 3 goes from 2 to 4 */
export function sectionsOnProcedure(
  sectionIds: string[], sections: ProcedureSection[]
): { section: ProcedureSection; number: number }[] {
  return sections
    .map((section, i) => ({ section, number: i + 1 }))
    .filter(s => sectionIds.includes(s.section.id));
}

/* the section a field key belongs to, if any */
export function sectionOfField(key: string, sections: ProcedureSection[]): ProcedureSection | undefined {
  return sections.find(s => s.fields.some(f => f.key === key));
}

export function findField(key: string, sections: ProcedureSection[]): ExtraField | undefined {
  return sections.flatMap(s => s.fields).find(f => f.key === key);
}

/* ── Validation (Admin > Procedure Sections) ── */
/* exceptId: the section being renamed, so keeping its own name isn't a clash */
export function sectionNameProblem(name: string, sections: ProcedureSection[], exceptId?: string): string {
  const n = name.trim().toLowerCase();
  if (!n) return 'Enter a section name.';
  if (sections.some(s => s.id !== exceptId && s.name.toLowerCase() === n)) return 'There is already a section with that name.';
  return '';
}

/* exceptKey: the field being renamed */
export function fieldLabelProblem(label: string, section: ProcedureSection, exceptKey?: string): string {
  const l = label.trim().toLowerCase();
  if (!l) return 'Enter a field label.';
  if (section.fields.some(f => f.key !== exceptKey && f.label.toLowerCase() === l)) return 'This section already has a field with that label.';
  return '';
}

export interface GridColumnDraft { label: string; type: GridColumnType; options: string[]; }

export interface ExtraFieldDraft {
  label: string; type: ExtraFieldType; required: boolean; options: string[]; source?: OptionSourceId;
  columns?: GridColumnDraft[];
}

function columnsProblem(columns: GridColumnDraft[] | undefined): string {
  if (!columns?.length) return 'Add at least one column to a grid field.';
  const seen: string[] = [];
  for (const c of columns) {
    const l = c.label.trim().toLowerCase();
    if (!l) return 'Enter a label for every column.';
    if (seen.includes(l)) return `There is more than one column called ${c.label.trim()}.`;
    seen.push(l);
    if (!GRID_COLUMN_TYPE_OPTIONS.some(o => o.value === c.type)) return `Column ${c.label.trim()} has a type a column can't be.`;
    if (c.type === 'list' && !c.options.length) return `Enter at least one choice for column ${c.label.trim()}.`;
  }
  return '';
}

export function fieldDraftProblem(draft: ExtraFieldDraft, section: ProcedureSection): string {
  const labelProblem = fieldLabelProblem(draft.label, section);
  if (labelProblem) return labelProblem;
  if ((draft.type === 'list' || draft.type === 'multi') && !draft.options.length) return 'Enter at least one choice for a list field.';
  if (draft.type === 'table' && !draft.source) return 'Pick the admin table the choices come from.';
  if (draft.type === 'grid') {
    const problem = columnsProblem(draft.columns);
    if (problem) return problem;
  }
  if (!EXTRA_FIELD_TYPE_OPTIONS.some(o => o.value === draft.type)) return 'That field type can\'t be added.';
  return '';
}

/* 'Spice Level' -> 'spice_level'; a clash with another field's key gets _2, _3, ... */
export function fieldKey(label: string, takenKeys: string[]): string {
  const base = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'field';
  let key = base;
  for (let n = 2; takenKeys.includes(key); n++) key = `${base}_${n}`;
  return key;
}

/* ── localStorage persistence ── */
function loadSections(): ProcedureSection[] {
  try {
    const raw = localStorage.getItem(STORAGE.procedureSections);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return structuredClone(SEEDED_SECTIONS);
}

function persist(list: ProcedureSection[]) {
  try { localStorage.setItem(STORAGE.procedureSections, JSON.stringify(list)); } catch { /* ignore */ }
}

export const procedureSections = signal<ProcedureSection[]>(loadSections());

/* every change to the definitions; only the section service (procedure-service/section-service.ts)
   calls it, after its checks */
export function changeSections(edit: (list: ProcedureSection[]) => ProcedureSection[]): void {
  procedureSections.update(list => {
    const next = edit(list);
    persist(next);
    return next;
  });
}

/* ── Editing (Admin > Procedure Sections) ──
   Pure list changes. The section service checks each one (names, locked fields, and what
   procedure-section-usage.ts blocks) and saves it with changeSections(). */

export function withSectionAdded(list: ProcedureSection[], id: string, name: string): ProcedureSection[] {
  return [...list, { id, name: name.trim(), fields: [] }];
}

/* takenKeys: every key any procedure still has a value under, so a new field never picks up a
   removed field's leftover hidden values */
export function newField(draft: ExtraFieldDraft, list: ProcedureSection[], takenKeys: string[] = []): ExtraField {
  return {
    key: fieldKey(draft.label, [...list.flatMap(s => s.fields.map(f => f.key)), ...takenKeys]),
    label: draft.label.trim(),
    type: draft.type,
    required: draft.required,
    options: draft.type === 'list' || draft.type === 'multi' ? draft.options : [],
    ...(draft.type === 'table' && draft.source ? { source: draft.source } : {}),
    ...(draft.type === 'grid' ? { columns: gridColumns(draft.columns ?? []) } : {}),
  };
}

/* column keys are made from the labels, like field keys */
function gridColumns(drafts: GridColumnDraft[]): GridColumn[] {
  const keys: string[] = [];
  return drafts.map(d => {
    const key = fieldKey(d.label, keys);
    keys.push(key);
    return { key, label: d.label.trim(), type: d.type, options: d.type === 'list' ? d.options : [] };
  });
}

/* a grid column as a field of its type, so a cell follows the same value rules as a field */
export function columnAsField(c: GridColumn): ExtraField {
  return { key: c.key, label: c.label, type: c.type, required: false, options: c.options };
}

export function withFieldAdded(list: ProcedureSection[], sectionId: string, field: ExtraField): ProcedureSection[] {
  return list.map(s => s.id === sectionId ? { ...s, fields: [...s.fields, field] } : s);
}

/* moves the item at `index` by `delta` places; out-of-range moves return the list unchanged */
function shifted<T>(items: T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (index < 0 || to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item);
  return next;
}

export function withSectionShifted(list: ProcedureSection[], id: string, delta: number): ProcedureSection[] {
  return shifted(list, list.findIndex(s => s.id === id), delta);
}

export function withFieldShifted(list: ProcedureSection[], key: string, delta: number): ProcedureSection[] {
  return list.map(s => {
    const i = s.fields.findIndex(f => f.key === key);
    return i < 0 ? s : { ...s, fields: shifted(s.fields, i, delta) };
  });
}

/* the field goes to the end of the target section, keeping its key and settings */
export function withFieldMoved(list: ProcedureSection[], key: string, targetId: string): ProcedureSection[] {
  const field = findField(key, list);
  if (!field || !list.some(s => s.id === targetId)) return list;
  return list.map(s => s.id === targetId
    ? { ...s, fields: [...s.fields.filter(f => f.key !== key), field] }
    : { ...s, fields: s.fields.filter(f => f.key !== key) });
}

export function withSectionRenamed(list: ProcedureSection[], id: string, name: string): ProcedureSection[] {
  return list.map(s => s.id === id ? { ...s, name: name.trim() } : s);
}

/* the key never changes, so saved values and other systems' reads are unaffected */
export function withFieldRenamed(list: ProcedureSection[], key: string, label: string): ProcedureSection[] {
  return list.map(s => ({ ...s, fields: s.fields.map(f => f.key === key ? { ...f, label: label.trim() } : f) }));
}

/* locked fields are never removed */
/* undefined = back to Auto */
export function withFieldWidth(list: ProcedureSection[], key: string, width: FieldWidth | undefined): ProcedureSection[] {
  return list.map(s => ({ ...s, fields: s.fields.map(f => {
    if (f.key !== key) return f;
    const next = { ...f, width };
    if (width === undefined) delete next.width;
    return next;
  }) }));
}

export function withFieldRemoved(list: ProcedureSection[], key: string): ProcedureSection[] {
  return list.map(s => ({ ...s, fields: s.fields.filter(f => f.key !== key || f.locked) }));
}

/* a section holding a locked field is never removed */
export function withSectionRemoved(list: ProcedureSection[], id: string): ProcedureSection[] {
  return list.filter(s => s.id !== id || s.fields.some(f => f.locked));
}
