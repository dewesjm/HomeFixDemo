/* A step's fields on the joint page: which show, and the options each offers */
import { repairCodeOptions } from '../signoff-forms-logic/repair-code-options';
import { weldPositionOptions } from '../signoff-forms-logic/weld-position-options';
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { FormField } from '../catalogs/field-catalog';
import { ewaccSourceField, optionSource } from '../catalogs/option-sources';
import { Job } from '../../data/jobs';
import { WorkflowStage } from '../model/workflow-types';
import { SHOW_WELD_OVERRIDES } from '../signoff-forms-logic/weld-fields';
import { ewaccChoices, hasEwaccRule, isCopiedByRule, isFilledByRule } from '../signoff-forms-logic/field-fill';
import { DEGREE_RT_KEY, rtDegreeRequired } from '../signoff-forms-logic/rt-degree-minimum';
import { formConditionMatches, readsSelfOnly } from '../conditions-logic/form-conditions';
import { NEEDS_OTHER_ROUTINGS } from '../signoff-forms-logic/stage-property-keys';
import { formReader } from '../signoff-forms-logic/condition-context';
import { fieldActivation } from '../signoff-forms-logic/signoff-type-form-rules';
import { effectiveShowIf } from '../signoff-forms-logic/field-rules';
import { definedFields } from '../signoff-forms-logic/defined-fields';
import { askedForAdditionalSignoffs } from '../signoff-forms-logic/asked-for-additional';
import { filteredOptions } from '../signoff-forms-logic/filtered-by';
import { procedurePair } from '../signoff-forms-logic/procedure-fields';
import { inspectionProcedureOptions } from '../../data/inspection-procedures';
import { procedureTypes } from '../signoff-forms-logic/additional-signoffs';
import {
  getGwpOptions, getAllGwpOptions, getGwpDescription, getWtnDescription, getProcedureOverride,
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

/* Fields listed by the selected Type form, then the ones asked for its Additional Signoffs
   (asked-for-additional.ts), with evaluated rules and runtime option lists. */
export function visibleStageFields(stage: WorkflowStage, ctx: StageFormContext): FormField[] {
  const condCtx = formReader(stage, ctx.job, ctx.stages, ctx.fab);
  const asked = askedForAdditionalSignoffs(stage, ctx.job, ctx.stages, ctx.fab ?? {}).map(a => a.field);
  return [...definedFields(stage, condCtx), ...asked].map(f => stageFieldOptions(f, stage, ctx)).filter(f => {
    if (!f.key.startsWith('override')) return true;
    const { gwp, wtn } = procedurePair(stage);
    return SHOW_WELD_OVERRIDES && !!getProcedureOverride(gwp, wtn);
  });
}

type Option = { label: string; value: string };

/* Lists that can stop offering a value already saved on a routing (made inactive, removed, or not
   offered for this Type): some sources, and a typed list (a choice removed on Admin > Signoff Form
   Fields shows as its stored value). `all` includes inactive entries, for the saved value's label. */
function adminLists(f: FormField, stage: WorkflowStage, ctx: StageFormContext): { offered: Option[]; all?: Option[] } | undefined {
  switch (f.optionsFrom) {
    case 'Navwald > Weld Positions': return { offered: weldPositionOptions() };
    case 'Admin > Repair Codes': return { offered: repairCodeOptions(), all: repairCodeOptions(true) };
    /* Admin > Inspection Procedures for the routing's Type, or for the Type its Additional Signoffs record */
    case 'Admin > Inspection Procedures': return { offered: inspectionProcedureOptions(procedureTypes(stage, ctx.job, ctx.stages, ctx.fab)) };
    case undefined: return (f.type === 'select' || f.type === 'radio') && f.options ? { offered: f.options } : undefined;
    default: return undefined;
  }
}

/* The offered list, plus the saved value when it's no longer on it, so the droplist doesn't show blank */
function withSavedValue(offered: Option[], saved: string, all: Option[] = []): Option[] {
  if (!saved || offered.some(o => o.value === saved)) return offered;
  return [...offered, all.find(o => o.value === saved) ?? { label: saved, value: saved }];
}

/* A field with its runtime options and label. A field with a Filtered by offers only the options
   paired with its filtering field's value (filtered-by.ts); one whose source has no list of its own
   (WTN) offers the paired options themselves. A droplist whose Options from is an EWACC field then
   offers only what EWACC sent for it (one value or several), unless a Foreman Override opens the full
   list; so does one a Prepopulated from EWACC rule fills. */
export function stageFieldOptions(f: FormField, stage: WorkflowStage, ctx: StageFormContext): FormField {
  let field = baseFieldOptions(f, stage, ctx);
  if (field.type !== 'select' && field.type !== 'radio') return field;
  const known = field.options ?? [];
  const paired = filterOpen(f, stage, ctx) ? undefined : filteredOptions(f, stage.inputs, ctx.job);
  if (paired) {
    const offered = hasOwnList(f) ? known.filter(o => paired.some(p => p.value === o.value)) : paired;
    field = { ...field, options: withSavedValue(offered, stage.inputs[f.key] ?? '', [...known, ...paired]) };
  }
  const choices = ctx.offListUnlocked ? undefined : ewaccChoices(stage, f);
  if (!choices) return field;
  const labels = [...known, ...(field.options ?? [])];
  return { ...field, options: withSavedValue(choices.map(v => labels.find(o => o.value === v) ?? { label: v, value: v }), stage.inputs[f.key] ?? '', labels) };
}

/* the source has a full list of its own (`all`, or `routingAll` for Filler Metal Type/Size), which
   Filtered by narrows; without one (WTN) the paired options are the list */
const hasOwnList = (f: FormField) => !!(optionSource(f.optionsFrom)?.all ?? optionSource(f.optionsFrom)?.routingAll) || !f.optionsFrom;

/* a field with a full list of its own offers it unfiltered while a Prepopulated from rule fills it (so
   a copied value always has a matching option) or a Foreman Override opens it */
const filterOpen = (f: FormField, stage: WorkflowStage, ctx: StageFormContext) =>
  !!f.optionsFrom && hasOwnList(f) && (ctx.offListUnlocked || isFilledByRule(stage, f.key));

/* a Filtered by field the change of a filtering field doesn't clear: one a rule copies a value into
   right now, or one whose full list a Foreman Override opened */
export const keepsFilteredValue = (stage: WorkflowStage, offListUnlocked: boolean) =>
  (f: FormField) => (offListUnlocked && !!f.optionsFrom && hasOwnList(f)) || isCopiedByRule(stage, f.key);

/* The source's list for this routing. The EWACC GWP is filtered to the GWPs qualified for this job's
   base metal pair (Material Type 1/2) and EWACC Filler Metal Type/Size is the full list (Filtered by
   narrows it in stageFieldOptions): the lists EWACC's values are picked out of, and what a Foreman
   Override opens. The WTN's description reads the GWP its Filtered by names. */
function baseFieldOptions(f: FormField, stage: WorkflowStage, ctx: StageFormContext): FormField {
  const job = ctx.job;
  if (f.key === DEGREE_RT_KEY) {
    const required = rtDegreeRequired(stage, formReader(stage, job, ctx.stages, ctx.fab));
    if (required) f = { ...f, label: `${f.label} (Required: ${required})` };
  }
  const lists = adminLists(f, stage, ctx);
  if (lists) return { ...f, options: withSavedValue(lists.offered, stage.inputs[f.key] ?? '', lists.all) };
  /* engineering override: a field EWACC would fill is typed by hand, no list (a filler prepopulated
     from Consumable Insert keeps its droplist below) */
  if (stage.engineeringEntry && hasEwaccRule(stage, f.key) && !isFilledByRule(stage, f.key)) {
    return { ...f, type: 'text', options: undefined, description: '' };
  }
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
    const { gwp } = procedurePair(stage);
    f = { ...f, description: own ? getWtnDescription(gwp, own) : '' };
  }
  const routingAll = optionSource(f.optionsFrom)?.routingAll;
  if (routingAll) return { ...f, options: routingAll() };
  /* any other EWACC field with no wider list: what EWACC sent or the Filtered by options (added by
     stageFieldOptions) and the saved value */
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
