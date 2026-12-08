/* Where a droplist or radio's choices can come from: the "Options from" picked for it on Admin >
   Signoff Form Fields. A field stores the source's id in `optionsFrom` (unset = the choices typed into
   the field). The catalog attaches a source's full list (`all`); the joint page narrows it for the
   routing in signoff-validation-logic/stage-form.ts (a routing's Type, a Filtered by field, what EWACC
   sent). Code supplies the sources; the seeded fields and admins pick among them. */
import { getProcedureFillerMetalSizes, getProcedureFillerMetalTypes } from '../../future/weld-engineering/procedure-service/procedure-catalog-service';
import { getFillerMetalSizeOptions, getFillerMetalTypeOptions, getWtnOptions } from '../../future/weld-engineering/procedure-service/procedure-usage';
import type { Job } from '../../data/jobs';
import { inspectionProcedureOptions } from '../../data/inspection-procedures';
import { penetrantManufacturerOptions, penetrantPairs, penetrantTypeOptions } from '../../data/penetrants';
import { FieldOption } from '../../data/signoff-form-fields';
import { repairCodeOptions } from '../signoff-forms-logic/repair-code-options';
import { weldPositionOptions } from '../signoff-forms-logic/weld-position-options';
import { EWACC_FIELDS } from '../ewacc-service/ewacc-fields';

export interface OptionSource {
  /* stored in the field's optionsFrom and shown in admin, e.g. "Admin > Repair Codes" */
  id: string;
  group: 'Admin' | 'Navwald' | 'EWACC';
  /* every choice, for admin, Correct and History labels; none when the list is only known on a
     routing (GWP, WTN and the EWACC fields with no wider list) */
  all?: () => FieldOption[];
  /* an EWACC source: the field on the EWACC service whose values the droplist offers */
  ewaccField?: string;
  /* the full list a routing offers when it isn't `all` (Filler Metal Type/Size: kept out of `all`, so
     Correct and History show their stored values as before); a Foreman Override opens it */
  routingAll?: () => FieldOption[];
  /* paired with another source: a field with this source can be "Filtered by" a field whose Options
     from is `source`, and then offers only the options paired with that field's value */
  pairedWith?: PairedWith;
}

export interface PairedWith {
  source: string;
  /* the options paired with the filtering field's value `other` */
  options: (other: string, ctx: PairContext) => FieldOption[];
  /* offer nothing while the filtering field is blank (default: every value) */
  noneWhileBlank?: boolean;
}

/* what a pairing may read besides the filtering field's value: `chained` is the value of the field the
   filtering field is itself Filtered by (a filler's GWP, through its WTN), `job` the joint's job */
export interface PairContext { chained: string; job?: Pick<Job, 'materialType1' | 'materialType2'> }

const asOptions = (values: string[]): FieldOption[] => values.map(v => ({ label: v, value: v }));

/* the wider list an EWACC field falls back to when EWACC isn't asked or a Foreman Override opens
   the list (GWP is worked out per routing in stage-form.ts; WTN and Filler Metal Type/Size follow
   their Filtered by) */
const EWACC_FULL_LISTS: Record<string, () => FieldOption[]> = {
  weldPosition: () => weldPositionOptions(),
  consumableInsertType: () => getProcedureFillerMetalTypes(),
  consumableInsertSize: () => getProcedureFillerMetalSizes(),
};
const EWACC_ROUTING_LISTS: Record<string, () => FieldOption[]> = {
  fillerMetalType: () => getProcedureFillerMetalTypes(),
  fillerMetalSize: () => getProcedureFillerMetalSizes(),
};

/* EWACC's procedure chain: a WTN belongs to a GWP (only the WTNs for the joint's base metals, or every
   WTN of the GWP when none has them), a filler to the GWP+WTN's procedure. Nothing while blank. */
const EWACC_PAIRS: Record<string, PairedWith> = {
  wtn: { source: 'EWACC > GWP', noneWhileBlank: true,
    options: (gwp, c) => getWtnOptions(gwp, c.job?.materialType1 ?? '', c.job?.materialType2 ?? '') },
  fillerMetalType: { source: 'EWACC > WTN', noneWhileBlank: true, options: (wtn, c) => getFillerMetalTypeOptions(c.chained, wtn) },
  fillerMetalSize: { source: 'EWACC > WTN', noneWhileBlank: true, options: (wtn, c) => getFillerMetalSizeOptions(c.chained, wtn) },
};

let sources: OptionSource[] | undefined;

/* every source, in the order admin lists them; built on first use */
export function optionSources(): OptionSource[] {
  return sources ??= [
    { id: 'Admin > Inspection Procedures', group: 'Admin', all: () => inspectionProcedureOptions() },
    { id: 'Admin > Penetrant Types: Manufacturer', group: 'Admin', all: () => penetrantManufacturerOptions(),
      pairedWith: { source: 'Admin > Penetrant Types: Type', options: type => asOptions(penetrantPairs('type', type, 'manufacturer')) } },
    { id: 'Admin > Penetrant Types: Type', group: 'Admin', all: () => penetrantTypeOptions(),
      pairedWith: { source: 'Admin > Penetrant Types: Manufacturer', options: maker => asOptions(penetrantPairs('manufacturer', maker, 'type')) } },
    { id: 'Admin > Repair Codes', group: 'Admin', all: () => repairCodeOptions(true) },
    { id: 'Navwald > Weld Positions', group: 'Navwald', all: () => weldPositionOptions() },
    { id: 'Navwald > Filler Metal Types', group: 'Navwald', all: () => getProcedureFillerMetalTypes() },
    { id: 'Navwald > Filler Metal Sizes', group: 'Navwald', all: () => getProcedureFillerMetalSizes() },
    ...EWACC_FIELDS.map((f): OptionSource => ({
      id: `EWACC > ${f.label}`, group: 'EWACC', ewaccField: f.key, all: EWACC_FULL_LISTS[f.key],
      routingAll: EWACC_ROUTING_LISTS[f.key], pairedWith: EWACC_PAIRS[f.key],
    })),
  ];
}

export function optionSource(id: string | undefined): OptionSource | undefined {
  return id ? optionSources().find(s => s.id === id) : undefined;
}

/* the EWACC field a source offers the values of (undefined for any other source) */
export const ewaccSourceField = (id: string | undefined) => optionSource(id)?.ewaccField;
