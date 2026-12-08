/* A step's fields on the joint page: which show, and the options each offers */
import { getProcedureFillerMetalTypes, getProcedureFillerMetalSizes } from '../../future/weld-engineering/procedure-service/procedure-catalog-service';
import { repairCodeOptions } from '../signoff-forms-logic/repair-code-options';
import { weldPositionOptions } from '../signoff-forms-logic/weld-position-options';
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { FormField } from '../catalogs/field-catalog';
import { ewaccSourceField } from '../catalogs/option-sources';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { ACTUAL_REQUIREMENT, SHOW_WELD_OVERRIDES } from '../signoff-forms-logic/weld-fields';
import { ewaccChoices, hasEwaccRule, isFilledByRule } from '../signoff-forms-logic/field-fill';
import { DEGREE_RT_KEY, rtDegreeRequired } from '../signoff-forms-logic/rt-degree-minimum';
import { formConditionMatches, readsSelfOnly } from '../conditions-logic/form-conditions';
import { NEEDS_OTHER_ROUTINGS } from '../signoff-forms-logic/stage-property-keys';
import { formReader } from '../signoff-forms-logic/condition-context';
import { fieldActivation } from '../signoff-forms-logic/signoff-type-form-rules';
import { effectiveShowIf } from '../signoff-forms-logic/field-rules';
import { definedFields } from '../signoff-forms-logic/shown-fields';
import { filteredValues } from '../signoff-forms-logic/filtered-by';
import { inspectionProcedureOptions } from '../../data/inspection-procedures';
import { defectCodeOptions } from '../../data/defect-codes';
import {
  getGwpOptions, getAllGwpOptions, getWtnOptions, getGwpDescription,
  getWtnDescription, getProcedureOverride, getFillerMetalTypeOptions, getFillerMetalSizeOptions,
} from '../../future/weld-engineering/procedure-service/procedure-usage';

/* what the field rules need besides the step itself */
export interface StageFormContext {
  job: Job | undefined;
  stages: WorkflowStage[];
  /* a Foreman Override on this step opens the fields EWACC fills (GWP, WTN, Filler Metal Type/Size)
     to their full lists */
  offListUnlocked: boolean;
  /* the joint's Fabrication values (Revised Joint Design decides whether an insert is needed) */
  fab?: Record<string, string>;
}

/* PH/IP requirements: the keys the actuals follow */
export const REQUIREMENT_KEYS = new Set(Object.values(ACTUAL_REQUIREMENT));

/* Fields listed by the selected Type form, with evaluated rules and runtime option lists. */
export function visibleStageFields(stage: WorkflowStage, ctx: StageFormContext): FormField[] {
  const condCtx = formReader(stage, ctx.job, ctx.stages, ctx.fab);
  return definedFields(stage, condCtx).map(f => stageFieldOptions(f, stage, ctx)).filter(f => {
    if (!f.key.startsWith('override')) return true;
    return SHOW_WELD_OVERRIDES && !!getProcedureOverride(stage.inputs['weldProcedure'] ?? '', stage.inputs['wtn'] ?? '');
  });
}

type Option = { label: string; value: string };

/* Sources whose list can stop offering a value already saved on a routing (made inactive, removed, or
   not offered for this Type). `all` includes inactive entries, for the saved value's label. */
function adminLists(f: FormField, stage: WorkflowStage): { offered: Option[]; all?: Option[] } | undefined {
  switch (f.optionsFrom) {
    case 'Navwald > Weld Positions': return { offered: weldPositionOptions() };
    case 'Admin > Repair Codes': return { offered: repairCodeOptions(), all: repairCodeOptions(true) };
    case 'Admin > Weld Colors': return { offered: f.options ?? [] };
    /* Admin > Inspection Procedures and Admin > Defect Codes for the routing's Type */
    case 'Admin > Inspection Procedures': return { offered: inspectionProcedureOptions(stage.inspectionType) };
    case 'Admin > Defect Codes': return { offered: defectCodeOptions(stage.inspectionType), all: defectCodeOptions(stage.inspectionType, true) };
    default: return undefined;
  }
}

/* The offered list, plus the saved value when it's no longer on it, so the droplist doesn't show blank */
function withSavedValue(offered: Option[], saved: string, all: Option[] = []): Option[] {
  if (!saved || offered.some(o => o.value === saved)) return offered;
  return [...offered, all.find(o => o.value === saved) ?? { label: saved, value: saved }];
}

/* A field with its runtime options and label. A droplist whose Options from is an EWACC field offers
   only what EWACC sent for it (one value or several), unless a Foreman Override opens the full list;
   so does one a Prepopulated from EWACC rule fills. A field with a Filtered by offers only the values
   paired with its filtering field's value (filtered-by.ts). */
export function stageFieldOptions(f: FormField, stage: WorkflowStage, ctx: StageFormContext): FormField {
  let field = baseFieldOptions(f, stage, ctx);
  if (field.type !== 'select' && field.type !== 'radio') return field;
  const allowed = filteredValues(f, stage.inputs);
  if (allowed) field = { ...field, options: withSavedValue((field.options ?? []).filter(o => allowed.has(o.value)), stage.inputs[f.key] ?? '', field.options) };
  const choices = ctx.offListUnlocked ? undefined : ewaccChoices(stage, f);
  if (!choices) return field;
  const known = field.options ?? [];
  return { ...field, options: withSavedValue(choices.map(v => known.find(o => o.value === v) ?? { label: v, value: v }), stage.inputs[f.key] ?? '', known) };
}

/* The source's list for this routing. The EWACC GWP is filtered to the GWPs qualified for this job's
   base metal pair (Material Type 1/2), the EWACC WTN to the GWP picked, and the EWACC Filler Metal
   Type/Size to the WTN that GWP+WTN matches: the lists EWACC's values are picked out of, and what a
   Foreman Override opens. The GWP and WTN are read from the routing's GWP and WTN fields. */
function baseFieldOptions(f: FormField, stage: WorkflowStage, ctx: StageFormContext): FormField {
  const job = ctx.job;
  const lists = adminLists(f, stage);
  if (lists) return { ...f, options: withSavedValue(lists.offered, stage.inputs[f.key] ?? '', lists.all) };
  if (f.key === DEGREE_RT_KEY) {
    const required = rtDegreeRequired(stage, formReader(stage, job, ctx.stages, ctx.fab));
    return required ? { ...f, label: `${f.label} (Required: ${required})` } : f;
  }
  /* engineering override: a field EWACC would fill is typed by hand, no list (a filler prepopulated
     from Consumable Insert keeps its droplist below) */
  if (stage.engineeringEntry && hasEwaccRule(stage, f.key) && !isFilledByRule(stage, f.key)) {
    return { ...f, type: 'text', options: undefined, description: '' };
  }
  const gwp = stage.inputs?.['weldProcedure'] ?? '';
  const ewaccField = ewaccSourceField(f.optionsFrom);
  if (ewaccField === 'weldProcedure') {
    /* a Foreman Override opens every GWP; otherwise an off-list GWP left from one (e.g. in
       seeded data) is kept as an option so the droplist doesn't show blank */
    const own = stage.inputs?.[f.key] ?? '';
    const qualified = getGwpOptions(job?.materialType1 ?? '', job?.materialType2 ?? '');
    const options = ctx.offListUnlocked ? getAllGwpOptions()
      : own && !qualified.some(o => o.value === own) ? [...qualified, { label: own, value: own, detail: getGwpDescription(own) }]
      : qualified;
    return { ...f, options, description: own ? getGwpDescription(own) : '' };
  }
  if (ewaccField === 'wtn') {
    const own = stage.inputs?.[f.key] ?? '';
    return { ...f, options: getWtnOptions(gwp, job?.materialType1 ?? '', job?.materialType2 ?? ''), description: own ? getWtnDescription(gwp, own) : '' };
  }
  if (ewaccField === 'fillerMetalType' || ewaccField === 'fillerMetalSize') {
    /* Prepopulated (from Fit's Consumable Insert, or EWACC, whose values stageFieldOptions picks
       out of this list) or opened by a Foreman Override: the full option set, so a copied value
       always has a matching <option> */
    if (isFilledByRule(stage, f.key) || ctx.offListUnlocked) {
      return { ...f, options: ewaccField === 'fillerMetalType' ? getProcedureFillerMetalTypes() : getProcedureFillerMetalSizes() };
    }
    const wtn = stage.inputs?.['wtn'] ?? '';
    return { ...f, options: ewaccField === 'fillerMetalType' ? getFillerMetalTypeOptions(gwp, wtn) : getFillerMetalSizeOptions(gwp, wtn) };
  }
  /* any other EWACC field with no wider list: what EWACC sent (added by stageFieldOptions) and the saved value */
  if (ewaccField && !f.options) return { ...f, options: withSavedValue([], stage.inputs[f.key] ?? '') };
  return f;
}

/* dependent fields whose trigger no longer matches but still hold a value: blanked so hidden
   fields don't keep stale values */
export function hiddenFieldsWithValues(stage: WorkflowStage): FormField[] {
  return formInputFields(stage).filter(f => {
    const show = effectiveShowIf(fieldActivation(stage, f.key));
    return !!show && readsSelfOnly(show, NEEDS_OTHER_ROUTINGS) && !formConditionMatches(show, formReader(stage, undefined, [])) && !!stage.inputs[f.key];
  });
}
