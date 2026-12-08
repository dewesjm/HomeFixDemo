/* Readable insertion sources link back to the routing rule that owns each condition. */
import { StageTemplate } from '../../../model/stage-template';
import { describeConditions } from '../../../conditions-logic/condition-text';
import { stageConditionFields } from '../../../catalogs/field-choices';
import { insertionDefinitionId } from '../../../routing-logic/inserted-routing/instance-identity';
import type { JointType } from '../../../../data/jobs';
import { deviationsOn } from '../../../deviation-logic/deviations-switch';
import { hasClauses } from '../../../conditions-logic/condition-group';

export interface InsertionTrigger {
  sourceId?: string;
  mode?: 'then' | 'reject';
  label: string;
}

/* `templates` is one joint type's Routing Settings rows */
export function insertionTriggers(jointType: JointType, templates: StageTemplate[], definitionId: string): InsertionTrigger[] {
  const matches = (to: string) => insertionDefinitionId(to) === definitionId
    || to === ({ repair: 'repair', 'excavation-ndt': 'add-excavation-ndt', 'nqc-excavation-ndt': 'add-excavation-ndt', 'engineering-hold': 'engineering-hold' } as Record<string, string>)[definitionId];
  const triggers: InsertionTrigger[] = [];
  for (const source of templates) {
    for (const mode of ['then', 'reject'] as const) {
      const rules = mode === 'then' ? source.thenRules : source.rejectRules;
      for (const rule of rules ?? []) {
        if (matches(rule.to)) triggers.push({ sourceId: source.id, mode,
          label: `${source.label}: ${mode === 'then' ? 'Accepted signoff' : 'Rejected'} — ${describeConditions(rule.when, jointType, stageConditionFields(jointType, source))}` });
        if (!hasClauses(rule.when)) break;
      }
    }
    if (source.rejectToStage && matches(source.rejectToStage) && !source.rejectRules?.some(r => !hasClauses(r.when))) {
      triggers.push({ sourceId: source.id, mode: 'reject', label: `${source.label}: Rejected${source.rejectRules?.length ? ' — otherwise' : ''}` });
    }
  }
  if (deviationsOn() && definitionId === 'engineering-hold') triggers.push({ label: 'Accepted deviation at signoff (automatic)' });
  return triggers;
}
