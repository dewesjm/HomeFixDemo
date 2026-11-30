/* Weld Engineering's GWP/WTN reads used by Weld Record and Weld Planning. These calls preserve
   the workflow's lookup behavior across procedure statuses. Section values read as blank when the
   procedure has not selected that section. */
import { getProcedureFillerMetalTypes, getProcedureFillerMetalSizes } from './procedure-catalog-service';
import { Procedure, procedures, getProcedure } from '../../../data/procedures';
import { procedureSections } from '../procedure-sections';
import { sectionValue, textValue, listValue, isOverride, isQuals, isBlank } from '../procedure-field-values';

export { allWtns } from '../../../data/procedures';

const text = (p: Procedure, key: string) => textValue(p, key, procedureSections());
const list = (p: Procedure, key: string) => listValue(p, key, procedureSections());

function overrideOf(p: Procedure) {
  const v = sectionValue(p, 'override', procedureSections());
  return isOverride(v) && !isBlank(v) ? v : undefined;
}

/* true when a GWP+WTN pair matches a procedure */
export function hasProcedure(gwp: string, wtn: string): boolean {
  return !!getProcedure(gwp, wtn);
}

/* a WTN's preheat/interpass override values, keyed by Weld Record's override field keys;
   null when the pair matches no procedure or that WTN has no override */
export interface OverrideValues {
  overridePhMin: string; overridePhMax: string; overrideIpMin: string; overrideIpMax: string; overrideNote: string;
}
export function getProcedureOverride(gwp: string, wtn: string): OverrideValues | null {
  const p = getProcedure(gwp, wtn);
  const o = p && overrideOf(p);
  if (!o) return null;
  return { overridePhMin: o.phMin, overridePhMax: o.phMax, overrideIpMin: o.ipMin, overrideIpMax: o.ipMax, overrideNote: o.note };
}

/* ── GWP/WTN cascade, the source of Weld Record's GWP/WTN step fields (weld-record/
   signoff-validation-logic/stage-form.ts). A GWP groups several Procedure rows, one per WTN. ── */
/* Plain-text description, e.g. "Semiautomatic GTAW of 02-CS and 13-SS316 using MIL-70S-6 for Surface
   Structure". Blank parts are left out. The GWP version drops the base metals and filler, which vary per WTN. */
function procedureDescription(p: Procedure | undefined, perWtn = true): string {
  if (!p) return '';
  const metals = [text(p, 'baseMetal1Type'), text(p, 'baseMetal2Type')].filter(Boolean).join(' and ');
  const filler = text(p, 'fillerMetalClassification');
  return [
    [p.processType, p.weldProcess].filter(Boolean).join(' '),
    perWtn && metals && `of ${metals}`,
    perWtn && filler && `using ${filler}`,
    p.application && `for ${p.application}`,
  ].filter(Boolean).join(' ');
}

/* a GWP's description comes from its first WTN (seeded rows share process and application) */
export function getGwpDescription(gwp: string): string {
  return procedureDescription(procedures().find(p => p.gwp === gwp), false);
}

export function getWtnDescription(gwp: string, wtn: string): string {
  return procedureDescription(getProcedure(gwp, wtn));
}

/* GWP droplist filtered to whichever GWPs are qualified for a job's base metal pair: a GWP qualifies
   when one of its WTNs has the job's Material Type 1/2 as its base metal 1/2 (base metals are per WTN,
   see materialCombos() in data/procedures.ts; Job.materialType1/materialType2, jobs.ts). */
export function getGwpOptions(materialType1: string, materialType2: string): { label: string; value: string; detail: string }[] {
  if (!materialType1 || !materialType2) return [];
  const distinct = Array.from(new Set(
    procedures()
      .filter(p => text(p, 'baseMetal1Type') === materialType1 && text(p, 'baseMetal2Type') === materialType2)
      .map(p => p.gwp)
  )).sort();
  return distinct.map(g => ({ label: g, value: g, detail: getGwpDescription(g) }));
}

/* What a GWP stands for, for Weld Planning's search. Process and process type are the same across a
   GWP's WTNs (first one); base metals and filler vary per WTN, so they're every value any WTN has.
   null when no procedure has this GWP. */
export interface GwpDetails {
  weldProcess: string;
  processType: string;
  baseMetal1Type: string[];
  baseMetal2Type: string[];
  fillerMetalTypes: string[];
}
export function getGwpDetails(gwp: string): GwpDetails | null {
  const rows = gwp ? procedures().filter(p => p.gwp === gwp) : [];
  if (!rows.length) return null;
  const { weldProcess, processType } = rows[0];
  const every = (values: string[]) => [...new Set(values.filter(Boolean))].sort();
  return {
    weldProcess, processType,
    baseMetal1Type: every(rows.map(p => text(p, 'baseMetal1Type'))),
    baseMetal2Type: every(rows.map(p => text(p, 'baseMetal2Type'))),
    fillerMetalTypes: every(rows.flatMap(p => list(p, 'fillerMetalTypes'))),
  };
}

/* every GWP regardless of base metals -- for a Foreman Override */
export function getAllGwpOptions(): { label: string; value: string; detail: string }[] {
  const distinct = Array.from(new Set(procedures().map(p => p.gwp))).sort();
  return distinct.map(g => ({ label: g, value: g, detail: getGwpDescription(g) }));
}

/* a GWP's WTNs; given the joint's base metals, only the WTNs for that pair, or every WTN of the GWP
   when none has it (a GWP opened by a Foreman Override) */
export function getWtnOptions(gwp: string, materialType1 = '', materialType2 = ''): { label: string; value: string; detail: string }[] {
  if (!gwp) return [];
  const all = procedures().filter(p => p.gwp === gwp);
  const forPair = all.filter(p => text(p, 'baseMetal1Type') === materialType1 && text(p, 'baseMetal2Type') === materialType2);
  return (forPair.length ? forPair : all).map(p => ({ label: p.wtn, value: p.wtn, detail: procedureDescription(p) }));
}


/* the WTN values a welding step's fields can be filled from (a "Filled from the WTN" rule) */
export const WTN_FILL_FIELDS = [
  { key: 'weldProcess', label: 'Weld Process' },
  { key: 'phMin', label: 'PH Min' }, { key: 'phMax', label: 'PH Max' },
  { key: 'ipMin', label: 'IP Min' }, { key: 'ipMax', label: 'IP Max' },
] as const;

/* one of those values for a GWP+WTN; '' when the pair matches no procedure */
export function getWtnFillValue(gwp: string, wtn: string, key: string): string {
  const proc = getProcedure(gwp, wtn);
  if (!proc || !WTN_FILL_FIELDS.some(f => f.key === key)) return '';
  return key === 'weldProcess' ? proc.weldProcess.toLowerCase() : text(proc, key);
}

/* Qualification requirement returned to procedure consumers. */
export interface ProcedureQualificationRequirement {
  op: 'all' | 'any';
  items: (string | ProcedureQualificationRequirement)[];
}

/* the quals a welder needs to weld to the WTN a GWP+WTN pair matches (5. Welder Qualifications);
   an empty group (requires nothing) when it matches none */
export function getRequiredQuals(gwp: string, wtn: string): ProcedureQualificationRequirement {
  const p = getProcedure(gwp, wtn);
  const v = p && sectionValue(p, 'requiredQuals', procedureSections());
  return isQuals(v) ? structuredClone(v) : { op: 'all', items: [] };
}

/* Filler Metal Type/Size cascade: the options the GWP+WTN pair's procedure allows, empty when it
   matches none. On the weld record the external-system mock (weld-record/weld-assignment-logic/
   weld-assignment-mock.ts) picks one of these; a Foreman Override opens the full lists. */
export function getFillerMetalTypeOptions(gwp: string, wtn: string): { label: string; value: string }[] {
  const p = getProcedure(gwp, wtn);
  return p ? getProcedureFillerMetalTypes().filter(o => list(p, 'fillerMetalTypes').includes(o.value)) : [];
}

export function getFillerMetalSizeOptions(gwp: string, wtn: string): { label: string; value: string }[] {
  const p = getProcedure(gwp, wtn);
  return p ? getProcedureFillerMetalSizes().filter(o => list(p, 'fillerMetalSizes').includes(o.value)) : [];
}
