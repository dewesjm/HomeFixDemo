import { isRoutingLockedField, isDefinitionLockedField, definitionFieldNote, showsType, inspectionTypeRequired, typeChange } from './stage-rules';
import { resetStepFieldConfig, setStepFieldConfig, DEFAULT_TYPE_DEFINITIONS } from '../../data/signoff-type-forms';
import { formInputFields } from './form-fields';
import { stageFromTemplate, nextRepairStage, excavationNdtStage } from '../routing-logic/inserted-routing/added-routings';
import { testJob } from '../../testing/test-job';

describe('stage rules', () => {
  it('only Repair keeps fields routing reads by key, and they stay on its definition', () => {
    expect(isRoutingLockedField('fitup-insp', 'releaseToWelding')).toBe(false);
    expect(isRoutingLockedField('fit', 'deferTack')).toBe(false);
    expect(isDefinitionLockedField('repair', 'repairType')).toBe(true);
  });

  it('notes where the fields drawn by their own code go', () => {
    expect(definitionFieldNote('signoffHistory')).toContain('History table');
    expect(definitionFieldNote('deferTack')).toBe('');
  });
});

describe('signoff section rules', () => {
  const ndtTypes = [{ label: 'UT', value: 'ut' }, { label: 'RT', value: 'rt' }];
  afterEach(() => resetStepFieldConfig('pipe'));

  it("Type shows while the picked Type's definition lists it, and always before one is picked", () => {
    const rt = { jointType: 'pipe' as const, id: 'root-ndt-utrt', typeOptions: ndtTypes, signoffType: 'rt' };
    const unpicked = { ...rt, signoffType: 'standard' };
    expect(showsType(rt)).toBe(true);
    expect(inspectionTypeRequired(rt)).toBe(true);
    setStepFieldConfig('pipe', DEFAULT_TYPE_DEFINITIONS.map(a => a.typeId === 'rt' ? { ...a, fields: a.fields.filter(f => f.key !== 'type') } : a));
    expect(showsType(rt)).toBe(false);
    expect(showsType({ ...rt, signoffType: 'ut' })).toBe(true);
    expect(showsType(unpicked)).toBe(true);
  });
});

describe('Repair round Type changes', () => {
  it('clears entered Repair values but retains the round’s rejecting inspection', () => {
    const repair = stageFromTemplate('pipe', nextRepairStage([{ id: 'repair' }], testJob()), {
      originPhase: 'final', originStageId: 'nqc-final-ndt-mtpt', originInspectionType: 'pt', repairType: 'cut',
    });
    const change = typeChange(repair, 'repair');
    expect(change.inputs).toEqual({ originPhase: 'final', originStageId: 'nqc-final-ndt-mtpt', originInspectionType: 'pt' });
  });
  it('keeps original inspection context while loading the selected shared form', () => {
    const excavation = stageFromTemplate('pipe', excavationNdtStage('5x', 'repair-2', testJob()), { originInspectionType: 'pt', procedureUsed: 'old' });
    const change = typeChange(excavation, '5x');
    expect(change.inputs).toEqual({ originInspectionType: 'pt' });
    expect(change.signoffType).toBe('5x');
    expect(formInputFields({ ...excavation, ...change }).map(f => f.key)).toContain('procedureUsed');
    expect(formInputFields({ ...excavation, ...change }).map(f => f.key)).not.toContain('originInspectionType');
  });
});

describe('ID accessible on a Type change', () => {
  const ndt = (keepAccessible: boolean) => ({
    ...stageFromTemplate('pipe', excavationNdtStage('5x', 'repair-2', testJob()), {}),
    id: 'root-ndt-mtpt', inputs: { idAccessible: 'yes', procedureUsed: 'old' },
    attributeRules: { codes: ['IA'], accessible: [], askAccessible: true, ...(keepAccessible ? { keepAccessible } : {}) },
  });
  it('keeps the answer when an Attribute Code Exceptions row says to', () => {
    expect(typeChange(ndt(true), 'mt').inputs).toEqual({ idAccessible: 'yes' });
  });
  it('clears it with the rest of the form when no row says to', () => {
    expect(typeChange(ndt(false), 'mt').inputs).toEqual({});
  });
});
