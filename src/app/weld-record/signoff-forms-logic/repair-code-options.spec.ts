import { getRepairCodes, setRepairCodes } from '../../data/repair-codes';
import { repairCodeOptions } from './repair-code-options';
import { lookupCatalogField } from '../catalogs/field-catalog';
import { stageConditionFields } from '../catalogs/field-choices';
import { stageFieldOptions } from '../signoff-validation-logic/stage-form';
import { stageFromTemplate, nextRepairStage } from '../routing-logic/inserted-routing/added-routings';
import { conditionText } from './field-rules';
import { testJob } from '../../testing/test-job';

describe('Repair Code form and condition options', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());
  it('resolves saved names and retired choices in form and routing condition editors', () => {
    const rows = [...getRepairCodes(), { code: 'extra', name: 'Extra inspection', active: true }];
    setRepairCodes(rows);
    const field = () => stageConditionFields('pipe', { id: 'repair-2' }).find(f => f.key === 'self.repairType')!;
    expect(field().values).toContain('extra');
    expect(field().valueLabel!('extra')).toBe('Extra inspection');
    setRepairCodes(rows.map(r => r.code === 'extra' ? { ...r, name: 'Recheck', active: false } : r));
    expect(repairCodeOptions().map(r => r.value)).not.toContain('extra');
    expect(field().valueLabel!('extra')).toBe('Recheck (inactive)');
    const stage = stageFromTemplate('pipe', nextRepairStage([], testJob()), { repairType: 'extra' });
    const catalog = lookupCatalogField('repairType')!;
    expect(catalog.options!.some(o => o.value === 'extra')).toBeTrue();
    expect(stageFieldOptions(catalog, stage, { job: undefined, stages: [stage], offListUnlocked: false }).options)
      .toContain({ value: 'extra', label: 'Recheck (inactive)' });
    stage.inputs = {};
    expect(stageFieldOptions(catalog, stage, { job: undefined, stages: [stage], offListUnlocked: false }).options!.map(o => o.value)).not.toContain('extra');
    expect(conditionText({ op: 'all' as const, items: [{ field: 'self.repairType', op: 'is' as const, value: 'extra' }] })).toContain('Repair Code');
  });
});
