/* Deviations: out-of-spec values a person can accept at sign-off instead of being blocked.
   Accepted kinds: Actual PH/IP out of range, a failed Qualification
   Check, a value in a field Filtered by the WTN (Filler Metal Type/Size) that the WTN doesn't allow,
   and a GWP not qualified for the base metals (the last two pickable only after a Foreman Override).
   The GWP and WTN are the routing's procedure pair (procedure-fields.ts). Everything else stays a hard stop.
   Foreman Override text is typed in ('reported' items). DeviationService records them. Values typed
   on an engineering override step (engineeringEntry) are never off-list: there's no list to be off. */
import { formInputFields } from '../signoff-forms-logic/form-fields';
import { WorkflowStage } from '../model/workflow-types';
import { DeviationItem } from '../model/deviation';
import { ACTUAL_REQUIREMENT } from '../signoff-forms-logic/weld-fields';
import { isCopiedByRule } from '../signoff-forms-logic/field-fill';
import { labelFor } from '../signoff-forms-logic/stage-display';
import { QualGroup, missingText, requirementText } from '../qualifications-logic/qual-requirements';
import { getGwpOptions, hasProcedure } from '../../future/weld-engineering/procedure-service/procedure-usage';
import { procedurePair } from '../signoff-forms-logic/procedure-fields';
import { filteredOptions } from '../signoff-forms-logic/filtered-by';
import { optionSource } from '../catalogs/option-sources';

export interface BaseMetals { type1: string; type2: string }

function limit(raw: string | undefined): number {
  return raw && raw !== 'NC' ? Number(raw) : NaN;
}

/* true when an Actual PH/IP value falls outside its requirement pair (NC = no limit) */
export function isActualOutOfRange(stage: WorkflowStage, key: string): boolean {
  if (!(key in ACTUAL_REQUIREMENT)) return false;
  const f = formInputFields(stage).find(ff => ff.key === key);
  const raw = stage.inputs[key];
  if (!f || !raw || raw === 'NC') return false;
  const num = Number(raw);
  const lo = limit(f.minField ? stage.inputs[f.minField] : undefined);
  const hi = limit(f.maxField ? stage.inputs[f.maxField] : undefined);
  return (!isNaN(lo) && num < lo) || (!isNaN(hi) && num > hi);
}

function rangeText(stage: WorkflowStage, key: string): string {
  const f = formInputFields(stage).find(ff => ff.key === key);
  const lo = limit(f?.minField ? stage.inputs[f.minField] : undefined);
  const hi = limit(f?.maxField ? stage.inputs[f.maxField] : undefined);
  if (!isNaN(lo) && !isNaN(hi)) return `${lo} to ${hi}`;
  if (!isNaN(lo)) return `at least ${lo}`;
  return `at most ${hi}`;
}

/* every acceptable deviation on this stage right now; visibleKeys = the fields the person can see.
   baseMetals is the joint's Material Type 1/2; without it the GWP check is skipped. requiredQuals =
   the requirements of the conditions the joint and the step match (conditionRequirements(),
   qual-conditions.ts), checked even with no WTN picked. */
export function detectDeviations(stage: WorkflowStage, visibleKeys: ReadonlySet<string>, heldQuals: string[], baseMetals?: BaseMetals, requiredQuals: QualGroup[] = []): DeviationItem[] {
  const items: DeviationItem[] = [];
  for (const key of Object.keys(ACTUAL_REQUIREMENT)) {
    if (visibleKeys.has(key) && isActualOutOfRange(stage, key)) {
      items.push({ kind: 'out-of-range', label: labelFor(stage, key), entered: stage.inputs[key], required: rangeText(stage, key) });
    }
  }
  const { gwp, wtn, gwpField, wtnField } = procedurePair(stage);
  if (gwp && gwpField && baseMetals && visibleKeys.has(gwpField.key) && !stage.engineeringEntry) {
    const allowed = getGwpOptions(baseMetals.type1, baseMetals.type2);
    if (!allowed.some(o => o.value === gwp)) {
      items.push({
        kind: 'off-list', label: gwpField.label, entered: gwp,
        required: allowed.map(o => o.value).join(', ') || 'None qualified for these base metals',
      });
    }
  }
  /* the check runs when the step shows it */
  if (visibleKeys.has('qualificationCheck')) {
    const missing = requiredQuals.map(g => missingText(g, heldQuals)).filter(Boolean);
    if (missing.length) {
      const required = requiredQuals.map(g => requirementText(g, requiredQuals.length > 1)).filter(Boolean);
      items.push({ kind: 'qual', label: 'Qualification Check', entered: `Missing ${missing.join(', ')}`, required: required.join(', ') });
    }
  }
  if (!hasProcedure(gwp, wtn) || stage.engineeringEntry) return items;
  for (const f of formInputFields(stage).filter(ff => !!wtnField && ff.filteredBy === wtnField.key)) {
    const value = stage.inputs[f.key] ?? '';
    if (!value || !visibleKeys.has(f.key) || isCopiedByRule(stage, f.key)) continue;
    const allowed = filteredOptions(f, stage.inputs);
    if (!allowed || allowed.some(o => o.value === value)) continue;
    const source = optionSource(f.optionsFrom);
    const all = source?.routingAll?.() ?? source?.all?.() ?? [];
    items.push({
      kind: 'off-list', label: f.label,
      entered: all.find(o => o.value === value)?.label ?? value,
      required: allowed.map(o => o.label).join(', ') || 'None listed on the WTN',
    });
  }
  return items;
}
