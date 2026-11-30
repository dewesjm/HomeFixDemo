/* The fields searchProcedures' conditions and extra columns can use: the header fields plus every section
   field defined in Admin > Procedure Sections, so a field added there can be searched without code changes.
   Each field's kind says how its conditions match (shared/filter-engine.ts): Min / Max ranges by
   "includes", Welder Qualifications by "requires", grids as text (any cell), numbers and "NC = no limit"
   fields as numbers (NC never matches a number). Images and Override Requirements can't be searched.
   A procedure without a field's section has that field blank. Nothing here reads or writes the store. */
import type { Procedure } from '../../../data/procedures';
import { PROCEDURE_STATUS_OPTIONS, WELD_PROCESSES, PROCESS_TYPES } from '../../../data/procedures';
import type { ExtraField, ProcedureSection } from '../procedure-sections';
import { extraValueText, fieldChoices, isGrid, isQuals, isRange, sectionValue } from '../procedure-field-values';
import { qualsIn } from '../qualifications-logic/qual-requirements';
import { formatDate } from '../../../shared/date-format';
import {
  OPS_BY_KIND, activeConditions, applyFilters, type Condition, type FieldKind, type FilterValues, type MatchField,
} from '../../../shared/filter-engine';

export interface ProcedureSearchField extends MatchField {
  /* 'Procedure' for a header field, else the field's section name */
  group: string;
  /* a list field's fixed choices; empty = the values procedures have */
  options: { label: string; value: string }[];
}

const asOptions = (list: string[]) => list.map(v => ({ label: v, value: v }));
const HEADER_FIELDS: ProcedureSearchField[] = [
  { key: 'gwp', label: 'GWP', kind: 'list', group: 'Procedure', options: [] },
  { key: 'wtn', label: 'WTN', kind: 'text', group: 'Procedure', options: [] },
  { key: 'revision', label: 'Revision', kind: 'text', group: 'Procedure', options: [] },
  { key: 'effectiveDate', label: 'Effective Date', kind: 'date', group: 'Procedure', options: [] },
  { key: 'title', label: 'Title', kind: 'text', group: 'Procedure', options: [] },
  { key: 'status', label: 'Status', kind: 'list', group: 'Procedure', options: PROCEDURE_STATUS_OPTIONS.map(o => ({ ...o })) },
  { key: 'weldProcess', label: 'Weld Process', kind: 'list', group: 'Procedure', options: asOptions(WELD_PROCESSES) },
  { key: 'processType', label: 'Process Type', kind: 'list', group: 'Procedure', options: asOptions(PROCESS_TYPES) },
  { key: 'application', label: 'Application', kind: 'list', group: 'Procedure', options: [] },
];
const HEADER_KEYS = HEADER_FIELDS.map(f => f.key);

/* how a section field searches; null = it can't */
function kindOf(field: ExtraField): FieldKind | null {
  switch (field.type) {
    case 'number':
    case 'limit': return 'number';
    case 'range': return 'range';
    case 'list':
    case 'multi':
    case 'table': return 'list';
    case 'quals': return 'quals';
    case 'text':
    case 'grid': return 'text';
    default: return null;
  }
}

/* every searchable field, header first, then each section's in order */
export function searchFields(sections: ProcedureSection[]): ProcedureSearchField[] {
  return [
    ...HEADER_FIELDS.map(f => ({ ...f, options: [...f.options] })),
    ...sections.flatMap(s => s.fields.flatMap(f => {
      const kind = kindOf(f);
      if (!kind) return [];
      const options = kind === 'list' ? fieldChoices(f) : [];
      return [{ key: f.key, label: f.label, kind, group: s.name, options }];
    })),
  ];
}

/* the value a field's conditions match against */
export function fieldCell(p: Procedure, field: ProcedureSearchField, sections: ProcedureSection[]): unknown {
  if (HEADER_KEYS.includes(field.key)) return p[field.key as keyof Procedure];
  const v = sectionValue(p, field.key, sections);
  if (v === undefined || v === null) return field.kind === 'list' || field.kind === 'quals' ? [] : '';
  if (field.kind === 'range') return isRange(v) ? v : null;
  if (field.kind === 'quals') return isQuals(v) ? qualsIn(v) : [];
  if (isGrid(v)) return extraValueText(sections.flatMap(s => s.fields).find(f => f.key === field.key), v);
  return v;
}

/* the value as a results cell shows it */
export function fieldText(p: Procedure, field: ProcedureSearchField, sections: ProcedureSection[]): string {
  if (field.key === 'effectiveDate') return p.effectiveDate ? formatDate(p.effectiveDate) : '';
  if (field.key === 'status') return PROCEDURE_STATUS_OPTIONS.find(o => o.value === p.status)?.label ?? p.status;
  if (HEADER_KEYS.includes(field.key)) return String(p[field.key as keyof Procedure] ?? '');
  return extraValueText(sections.flatMap(s => s.fields).find(f => f.key === field.key), sectionValue(p, field.key, sections));
}

/* why the conditions can't be used, or '' */
export function conditionsProblem(conditions: unknown, fields: ProcedureSearchField[]): string {
  if (conditions === undefined) return '';
  if (typeof conditions !== 'object' || conditions === null || Array.isArray(conditions)) return 'conditions must be an object of field key: list of conditions.';
  for (const [key, list] of Object.entries(conditions)) {
    const field = fields.find(f => f.key === key);
    if (!field) return `${key} can't be searched. Fields: ${fields.map(f => f.key).join(', ')}.`;
    if (!Array.isArray(list)) return `${key}: conditions must be a list.`;
    for (const c of list as Partial<Condition>[]) {
      if (!c || !OPS_BY_KIND[field.kind].includes(c.op as never)) {
        return `${key}: op must be one of ${OPS_BY_KIND[field.kind].join(', ')}.`;
      }
    }
  }
  return '';
}

/* the procedures every field's conditions hold for */
export function matchConditions(list: Procedure[], conditions: FilterValues | undefined, fields: ProcedureSearchField[], sections: ProcedureSection[]): Procedure[] {
  const full = (c: Partial<Condition>): Condition => ({ op: c.op!, value: c.value ?? '', to: c.to ?? '', values: c.values ?? [] });
  const used = fields.filter(f => activeConditions(f, (conditions?.[f.key] ?? []).map(full)).length);
  if (!used.length) return list;
  const values: FilterValues = Object.fromEntries(used.map(f => [f.key, conditions![f.key].map(full)]));
  const cells = list.map(p => ({ p, ...Object.fromEntries(used.map(f => [f.key, fieldCell(p, f, sections)])) }));
  return applyFilters(cells, used, values).map(c => c.p);
}
