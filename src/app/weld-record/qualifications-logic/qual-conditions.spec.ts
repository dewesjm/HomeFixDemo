import { JOBS, Job } from '../../data/jobs';
import '../routing-logic/routing-settings-rules';
import { QualCondition, SELF } from '../../data/qualifications';
import {
  conditionFields, conditionTypeText, conditionWhenText, conditionRequirements, distinctRequirements, heldBy, heldQuals,
  notOnCheckForm, qualConditions, setQualConditions, signoffTypeChoices,
} from './qual-conditions';
import { ConditionGroup, GroupClause, groupComplete } from '../conditions-logic/condition-group';

const c = (field: string, value: string, op: GroupClause['op'] = 'is'): GroupClause => ({ field, op, value });
const w = (field: string, value: string, op: GroupClause['op'] = 'is'): ConditionGroup => ({ op: 'all', items: [c(field, value, op)] });
const any = (...items: GroupClause[]): ConditionGroup => ({ op: 'any', items });
const allOf = (...items: GroupClause[]): ConditionGroup => ({ op: 'all', items });
const noValue = (field: string): ConditionGroup => ({ op: 'all', items: [{ field, op: 'is' }] });
const REQ = { op: 'all' as const, items: ['TIWELD1'] };
const VT = { inspectionType: 'vt' };

/* a seeded joint with the fields these conditions read cleared */
const BLANK_JOINT: Job = { ...JOBS[0], nInd: '1', ss: '', materialType1: '', materialType2: '', attributeCode1: '', attributeCode2: '', attributeCode3: '', attributeCode4: '' };

describe('qual conditions', () => {
  let saved: QualCondition[];
  beforeEach(() => { saved = qualConditions(); });
  afterEach(() => setQualConditions(saved));

  it('offers Joint Details fields, sign-off fields and User', () => {
    const groups = new Set(conditionFields().map(f => f.group));
    expect([...groups]).toEqual(['Joint Details', 'Calculated', 'Fabrication', 'Routing answers', 'Sign-off', 'User']);
    const keys = conditionFields().map(f => f.key);
    ['ss', 'controlledMaterial', 'material.titanium', 'drawing', 'materialType1', 'step:id', 'step:inspectionType', 'step:weldColor', 'user']
      .forEach(k => expect(keys).toContain(k));
  });

  it('matches joint fields always and sign-off fields once the step has them', () => {
    const job = BLANK_JOINT;
    setQualConditions([
      { when: w('ss', job.ss || 'NS'), type: 'vt', require: { op: 'all', items: ['WELD412'] } },
      { when: w('step:weldColor', 'blue'), type: 'vt', require: { op: 'any', items: ['WELD427', 'WELD403'] } },
      { when: w('step:id', 'root-weld'), type: 'vt', require: { op: 'all', items: ['WELD458'] } },
    ]);
    expect(conditionRequirements(job, VT).length).toBe(1);
    expect(conditionRequirements(job, { ...VT, inputs: { weldColor: 'blue' } }).length).toBe(2);
    expect(conditionRequirements(job, { ...VT, inputs: { weldColor: 'red' } }).length).toBe(1);
    expect(conditionRequirements(job, { ...VT, id: 'root-weld' }).length).toBe(2);
    expect(conditionRequirements(job, { inspectionType: 'mt' }).length).toBe(0);
    expect(conditionRequirements(job).length).toBe(0);
    expect(conditionRequirements(null, { inputs: { weldColor: 'blue' } })).toEqual([]);
  });

  it('matches Titanium from either Material Type', () => {
    setQualConditions([{ when: w('material.titanium', 'Yes'), type: 'vt', require: { op: 'all', items: ['TIWELD1'] } }]);
    const job = BLANK_JOINT;
    expect(conditionRequirements({ ...job, materialType1: '02-CS', materialType2: '61-TI64' }, VT).length).toBe(1);
    expect(conditionRequirements({ ...job, materialType1: '02-CS', materialType2: '02-CS' }, VT).length).toBe(0);
  });

  it('User rows give quals and are never requirements; the check runs as SELF', () => {
    setQualConditions([
      { when: w('user', SELF), require: { op: 'all', items: ['SSWELD1'] } },
      { when: w('user', SELF), require: { op: 'all', items: ['VTINSP1', 'SSWELD1'] } },
      { when: w('user', 'Mike Rourke'), require: { op: 'all', items: ['TIWELD1'] } },
    ]);
    expect(heldQuals()).toEqual(['SSWELD1', 'VTINSP1']);
    expect(heldBy('Mike Rourke')).toEqual(['TIWELD1']);
    expect(conditionRequirements(BLANK_JOINT, VT)).toEqual([]);
  });

  it('seeds SELF, one row per Signoff Type for controlled material, SS and titanium, and VT', () => {
    setQualConditions(saved);
    const typesFor = (text: string) => qualConditions().filter(r => conditionWhenText(r) === text).map(conditionTypeText);
    const every = signoffTypeChoices().map(o => o.label);
    expect(typesFor('User is SELF')).toEqual(['']);
    for (const text of ['Controlled Material is Yes', 'SS is SS OR SS is HI', 'Either material is titanium is Yes']) expect(typesFor(text)).toEqual(every);
    expect(typesFor('Always')).toEqual(['VT']);
  });

  it('applies a row to its one Signoff Type, and an empty When then matches every joint of it', () => {
    const job = BLANK_JOINT;
    setQualConditions([
      { when: w('material.titanium', 'Yes'), type: 'vt', require: { op: 'all', items: ['TIWELD1'] } },
      { when: { op: 'all', items: [] }, type: 'rt', require: { op: 'all', items: ['WELD412'] } },
    ]);
    const ti = { ...job, materialType1: '61-TI64' };
    expect(conditionRequirements(ti, { inspectionType: 'vt' }).length).toBe(1);
    expect(conditionRequirements(ti, { inspectionType: 'ut' }).length).toBe(0);
    expect(conditionRequirements(job, { inspectionType: 'rt' }).length).toBe(1);
    expect(conditionRequirements(job).length).toBe(0);
    expect(conditionTypeText(qualConditions()[0])).toBe('VT');
  });

  it('matches a When of AND and OR clauses, with nested groups', () => {
    const job = BLANK_JOINT;
    setQualConditions([{
      when: { op: 'all', items: [
        c('step:inspectionType', 'vt'),
        { op: 'any', items: [c('step:weldColor', 'straw'), c('step:weldColor', 'light-blue')] },
      ] },
      type: 'vt',
      require: { op: 'all', items: ['TIWELD1'] },
    }]);
    expect(conditionRequirements(job, { inspectionType: 'vt' }).length).toBe(0);
    expect(conditionRequirements(job, { inspectionType: 'vt', inputs: { weldColor: 'straw' } }).length).toBe(1);
    expect(conditionRequirements(job, { inspectionType: 'vt', inputs: { weldColor: 'light-blue' } }).length).toBe(1);
    expect(conditionRequirements(job, { inspectionType: 'mt', inputs: { weldColor: 'straw' } }).length).toBe(0);
    expect(conditionWhenText(qualConditions()[0])).toBe('Type is VT AND (Weld Color is Straw OR Weld Color is Light Blue)');
  });

  it('a row with no Signoff Type matches nothing', () => {
    setQualConditions([{ when: { op: 'all', items: [] }, require: { op: 'all', items: ['TIWELD1'] } }]);
    expect(conditionRequirements(BLANK_JOINT, { inspectionType: 'vt' })).toEqual([]);
  });

  it('offers only fields on a form with a Qualification Check', () => {
    const offered = conditionFields().filter(f => f.group === 'Sign-off' && !f.unavailable).map(f => f.key);
    expect(offered).toContain('step:weldColor');
    expect(offered).not.toContain('step:wtn');
    for (const key of ['step:verifyMic1', 'step:verifyMcl1', 'step:fillerMetalMic', 'step:qualificationCheck']) expect(offered).not.toContain(key);
    expect(conditionFields().some(f => f.key === 'titanium')).toBeFalse();
    const types = signoffTypeChoices().map(o => o.value);
    expect(types).toContain('vt');
    expect(types).not.toContain('fit');
  });

  it('never matches a field off the check forms, whichever comparison it saved', () => {
    const job = BLANK_JOINT;
    for (const when of [w('step:verifyMcl1', 'No'), w('step:verifyMcl1', 'Yes'), w('step:verifyMcl1', 'Yes', 'isNot')]) {
      setQualConditions([{ when, type: 'vt', require: REQ }]);
      expect(conditionRequirements(job, { inspectionType: 'vt' })).toEqual([]);
    }
    expect(notOnCheckForm({ when: w('step:verifyMcl1', 'No'), type: 'fit', require: REQ }).length).toBe(2);
    expect(notOnCheckForm({ when: w('ss', 'Yes'), type: 'vt', require: REQ })).toEqual([]);
  });

  it('compares every operator, any case, one value per clause', () => {
    const job = { ...BLANK_JOINT, nInd: '2', drawing: 'ABC-123' };
    const matches = (when: ConditionGroup) => { setQualConditions([{ when, type: 'vt', require: REQ }]); return conditionRequirements(job, VT).length === 1; };
    expect(matches(any(c('nInd', '1'), c('nInd', '2')))).toBeTrue();
    expect(matches(any(c('nInd', '1'), c('nInd', '3')))).toBeFalse();
    expect(matches(allOf(c('nInd', '1', 'isNot'), c('nInd', '3', 'isNot')))).toBeTrue();
    expect(matches(w('nInd', '2', 'isNot'))).toBeFalse();
    expect(matches(w('drawing', 'abc', 'contains'))).toBeTrue();
    expect(matches(w('drawing', 'xyz', 'contains'))).toBeFalse();
    expect(matches(w('drawing', 'xyz', 'notContains'))).toBeTrue();
    expect(matches({ op: 'all', items: [{ field: 'drawing', op: 'notBlank' }] })).toBeTrue();
    expect(matches({ op: 'all', items: [{ field: 'drawing', op: 'blank' }] })).toBeFalse();
    expect(matches(noValue('nInd'))).toBeFalse();
    setQualConditions([{ when: allOf(c('nInd', '1', 'isNot'), c('nInd', '3', 'isNot')), require: REQ }]);
    expect(conditionWhenText(qualConditions()[0])).toBe('N Ind. is not 1 AND N Ind. is not 3');
    setQualConditions([{ when: w('drawing', 'abc', 'contains'), require: REQ }]);
    expect(conditionWhenText(qualConditions()[0])).toBe('Drawing contains "abc"');
    setQualConditions([{ when: { op: 'all', items: [{ field: 'drawing', op: 'blank' }] }, require: REQ }]);
    expect(conditionWhenText(qualConditions()[0])).toBe('Drawing is blank');
  });

  it('a sign-off field not filled in yet matches nothing, is not included', () => {
    const job = BLANK_JOINT;
    setQualConditions([{ when: w('step:weldColor', 'straw', 'isNot'), type: 'vt', require: REQ }]);
    expect(conditionRequirements(job, { inspectionType: 'vt' })).toEqual([]);
    expect(conditionRequirements(job, { inspectionType: 'vt', inputs: { weldColor: 'light-blue' } }).length).toBe(1);
    expect(conditionRequirements(job, { inspectionType: 'vt', inputs: { weldColor: 'straw' } })).toEqual([]);
  });

  it('matches any attribute code slot', () => {
    const job = { ...BLANK_JOINT, attributeCode1: 'GV', attributeCode2: 'PR' };
    setQualConditions([{ when: w('attributeCodes', 'pr'), type: 'vt', require: REQ }]);
    expect(conditionRequirements(job, VT).length).toBe(1);
  });

  it('needs a value on every clause, including nested ones', () => {
    expect(groupComplete(w('ss', 'Yes'))).toBeTrue();
    expect(groupComplete({ op: 'all', items: [] })).toBeTrue();
    expect(groupComplete(noValue('ss'))).toBeFalse();
    expect(groupComplete({ op: 'all', items: [c('ss', 'Yes'), noValue('ss')] })).toBeFalse();
  });

  it('counts a requirement repeated across Signoff Types once, and leaves out User rows', () => {
    const rows: QualCondition[] = [
      { when: w('user', SELF), require: REQ },
      { when: w('ss', 'Yes'), type: 'vt', require: REQ },
      { when: w('ss', 'Yes'), type: 'mt', require: REQ },
      { when: w('ss', 'No'), type: 'vt', require: REQ },
      { when: w('ss', 'Yes'), type: 'rt', require: { op: 'all', items: ['SSWELD1'] } },
    ];
    expect(distinctRequirements(rows).length).toBe(3);
  });
});
