/* EWACC, the external system that assigns a welding step's GWP, WTN and filler after doing its own
   validity checks. This file is a mock of its call; a real connection replaces it. EWACC_FIELDS is
   what it returns, and is what Admin > Signoff Type Forms offers as EWACC's fields in Prepopulated
   from. Each field comes back as a list: one value, or a few where EWACC allows a choice (e.g. two
   filler sizes), and the person picks one. Some joints get nothing (null): those need an engineering
   override, where the values are typed in by hand. Picks are fixed per joint and step, so they come
   back the same on every visit. */
import { Job } from '../../data/jobs';
import { EwaccAssignment } from '../model/workflow-types';
import { weldPositionOptions } from '../signoff-forms-logic/weld-position-options';
import { lookupCatalogField } from '../catalogs/field-catalog';
import { requirementsMet } from '../qualifications-logic/qualifications';
import { findJoint, type JointKey, type JointResult } from '../joint-link-logic/joint-lookup';
import {
  getGwpOptions, getWtnOptions, getFillerMetalTypeOptions, getFillerMetalSizeOptions, getRequiredQuals, getWtnFillValue,
} from '../../future/weld-engineering/procedure-service/procedure-usage';
import { getProcedureFillerMetalSizes, getProcedureFillerMetalTypes } from '../../future/weld-engineering/procedure-service/procedure-catalog-service';

/* every field EWACC returns. WTN and Filler Metal Type/Size can come back with several values. */
export const EWACC_FIELDS = [
  { key: 'weldProcedure', label: 'GWP' },
  { key: 'wtn', label: 'WTN' },
  { key: 'weldProcess', label: 'Weld Process' },
  { key: 'phMin', label: 'PH Min' }, { key: 'phMax', label: 'PH Max' },
  { key: 'ipMin', label: 'IP Min' }, { key: 'ipMax', label: 'IP Max' },
  { key: 'fillerMetalType', label: 'Filler Metal Type' },
  { key: 'fillerMetalSize', label: 'Filler Metal Size' },
  { key: 'weldPosition', label: 'Weld Position' },
  { key: 'consumableInsertType', label: 'Consumable Insert Type' },
  { key: 'consumableInsertSize', label: 'Consumable Insert Size' },
  { key: 'backingRingType', label: 'Backing Ring Type' },
] as const;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function pick<T>(list: T[], key: string): T | undefined {
  return list.length ? list[hash(key) % list.length] : undefined;
}

/* one value, or about one time in three two values, from the list */
function oneOrTwo(list: string[], key: string): string[] {
  const first = pick(list, key);
  if (!first) return [];
  const rest = list.filter(v => v !== first);
  const second = hash(`${key}:two`) % 3 === 0 ? pick(rest, `${key}:second`) : undefined;
  return second ? [first, second] : [first];
}

const distinct = (values: string[]) => [...new Set(values.filter(Boolean))];

/* joints EWACC sends no values for, so engineering types them in: about 1 in 5 (stand-in pick),
   plus any joint with no GWP qualified for its base metals */
export function isEngineeringEntryJoint(job: Job): boolean {
  return hash(`${job.id}:engineering`) % 5 === 0
    || !getGwpOptions(job.materialType1 ?? '', job.materialType2 ?? '').length;
}

/* the assignment number shown on the form, 4 digits, fixed per joint and step */
function ewaccNumber(job: Job, stepId: string): string {
  return String(1000 + hash(`${job.id}:${stepId}:ewacc`) % 9000);
}

/* One GWP per joint (qualified for its base metals); WTNs and filler per step, preferring WTNs
   whose Welder Qualifications the welder holds. Filler values are ones every returned WTN allows,
   so whichever WTN is picked, the filler is valid for it. null when EWACC sends nothing. */
export function getEwaccAssignment(job: Job, stepId: string, welderQuals: string[] = []): EwaccAssignment | null {
  if (isEngineeringEntryJoint(job)) return null;
  const m1 = job.materialType1 ?? '', m2 = job.materialType2 ?? '';
  const gwp = pick(getGwpOptions(m1, m2), job.id)?.value;
  if (!gwp) return null;
  const all = getWtnOptions(gwp, m1, m2).map(o => o.value);
  const qualified = all.filter(wtn => requirementsMet(welderQuals, [getRequiredQuals(gwp, wtn)]));
  const step = `${job.id}:${stepId}`;
  let wtns = oneOrTwo(qualified.length ? qualified : all, step);
  const allowed = (options: (wtn: string) => { value: string }[]) =>
    (options(wtns[0] ?? '').map(o => o.value)).filter(v => wtns.every(w => options(w).some(o => o.value === v)));
  /* two WTNs with no filler in common: just the first */
  if (wtns.length > 1 && (!allowed(w => getFillerMetalTypeOptions(gwp, w)).length || !allowed(w => getFillerMetalSizeOptions(gwp, w)).length)) {
    wtns = wtns.slice(0, 1);
  }
  if (!wtns.length) return null;
  const fromWtns = (key: string) => distinct(wtns.map(w => getWtnFillValue(gwp, w, key)));
  const values: Record<string, string[]> = {
    weldProcedure: [gwp],
    wtn: wtns,
    weldProcess: fromWtns('weldProcess'),
    phMin: fromWtns('phMin'), phMax: fromWtns('phMax'), ipMin: fromWtns('ipMin'), ipMax: fromWtns('ipMax'),
    fillerMetalType: oneOrTwo(allowed(w => getFillerMetalTypeOptions(gwp, w)), `${step}:type`),
    fillerMetalSize: oneOrTwo(allowed(w => getFillerMetalSizeOptions(gwp, w)), `${step}:size`),
    weldPosition: distinct([pick(weldPositionOptions().map(o => o.value), `${step}:position`) ?? '']),
    consumableInsertType: distinct([pick(getProcedureFillerMetalTypes().map(o => o.value), `${job.id}:insert-type`) ?? '']),
    consumableInsertSize: distinct([pick(getProcedureFillerMetalSizes().map(o => o.value), `${job.id}:insert-size`) ?? '']),
    backingRingType: distinct([pick((lookupCatalogField('backingRingType')?.options ?? []).map(o => o.value), `${job.id}:ring`) ?? '']),
  };
  return { ewaccNumber: ewaccNumber(job, stepId), values };
}

/* the call as another system makes it: the joint by its key, the routing step's id, and the
   welder's qualifications */
export function getWeldAssignment(key: JointKey, stepId: string, welderQuals: string[] = []): JointResult<EwaccAssignment | null> {
  const found = findJoint(key);
  if (!found.ok) return found;
  return { ok: true, data: getEwaccAssignment(found.data, stepId, welderQuals) };
}
