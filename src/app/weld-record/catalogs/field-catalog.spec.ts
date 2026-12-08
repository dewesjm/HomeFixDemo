import { all, is } from '../conditions-logic/condition-builders';
import { JOBS, Job } from '../../data/jobs';
import { conditionField, conditionFields, conditionRequirements, qualConditions, setQualConditions } from '../qualifications-logic/qual-conditions';
import { formReader } from '../signoff-forms-logic/condition-context';
import { formConditionMatches } from '../conditions-logic/form-conditions';
import { conditionText } from '../signoff-forms-logic/field-rules';
import { newWorkflow } from '../routing-logic/build-stages';
import { fieldCatalog, formFields, lookupCatalogField } from './field-catalog';
import { JOINT_AND_FABRICATION_FIELDS, JOINT_DETAIL_FIELDS, ROUTING_CONDITION_FIELDS, allStepAnswerFields, catalogField, formFieldValues, fieldChoiceLabel, jointOrFabricationField, readsFabrication, stageConditionFields, stepAnswerFieldsBefore } from './field-choices';
import { exceptionConditionFields } from '../attribute-codes-logic/exception-text';
import { formConditionSections, formEditorField } from './form-condition-sections';
import { catalogSections } from './editor-sections';
import { calculateRouting } from '../routing-logic/calculate-routing';
import { WorkflowStage } from '../model/workflow-types';
import { getTemplates, updateStageTemplate } from '../routing-logic/routing-settings-rules';
import { conditionsMatch, usesFabrication, usesStepAnswers } from '../conditions-logic/joint-conditions';

/* the stages recalculated with these signed answers and Fabrication values */
const recalculate = (stages: WorkflowStage[], job: Job, fab: Record<string, string> = {}) => calculateRouting(job, { stages, fabricationData: fab });

const job = (more: Partial<Job> = {}): Job => ({ ...JOBS[0], ...more });
const stage = { id: 'tack', signed: false, inputs: {}, signoffInputs: {}, inspectionType: '', outcome: null } as unknown as WorkflowStage;

const keysOf = (fields: { key: string }[]) => fields.map(f => f.key);

describe('field catalog', () => {
  it('has each key once across all four Sources', () => {
    const keys = keysOf(fieldCatalog());
    expect(new Set(keys).size).toBe(keys.length);
    expect([...new Set(fieldCatalog().map(f => f.source))]).toEqual(['Joint Details', 'Calculated', 'Fabrication', 'Signoff Form']);
  });

  it('gives each Source\'s rows what that Source needs', () => {
    for (const f of fieldCatalog()) {
      if (f.source === 'Signoff Form') expect(f.type).withContext(f.key).toBeTruthy();
      else {
        expect(typeof f.get).withContext(f.key).toBe('function');
        expect(Array.isArray(f.values)).withContext(f.key).toBeTrue();
      }
      if (f.source === 'Joint Details') expect(f.stepAnswer).withContext(f.key).toBeFalsy();
      if (f.source === 'Fabrication') {
        expect(f.key.startsWith('fab.')).withContext(f.key).toBeTrue();
        expect(f.label.startsWith('Fabrication: ')).withContext(f.key).toBeTrue();
        expect(f.stepAnswer).withContext(f.key).toBeTrue();
      }
    }
  });

  it('keeps form lookups to Signoff Form rows, with the two Drawing Rev fields apart', () => {
    expect(lookupCatalogField('ss')).toBeUndefined();
    expect(lookupCatalogField('deferTack')?.source).toBe('Signoff Form');
    expect(formFields().every(f => f.source === 'Signoff Form')).toBeTrue();
    expect(catalogField('drawingRev', 'pipe')?.label).toBe('Drawing Rev');
    expect(catalogField('fab.drawingRev', 'pipe')?.label).toBe('Fabrication: Drawing Rev Execution');
  });

  it('keeps admin-edited option lists live and values imported at load', () => {
    expect(Object.getOwnPropertyDescriptor(lookupCatalogField('weldPosition'), 'options')?.get).toBeDefined();
    expect(lookupCatalogField('degreeRt')?.options?.length).toBeGreaterThan(0);
  });

  it('reads Defer Tack and Release to welding as ordinary routing answers, blank until signed', () => {
    const signed = (id: string, signoffInputs: Record<string, string>, inputs: Record<string, string> = {}) => [{ id, signed: true, inputs, signoffInputs }];
    expect(catalogField('step.fit.deferTack', 'pipe')?.get(job(), signed('fit', { deferTack: 'yes' }))).toBe('Yes');
    expect(catalogField('step.nqc-fitup-insp.releaseToWelding', 'pipe')?.get(job(), signed('nqc-fitup-insp', {}, { releaseToWelding: 'yes' }))).toBe('Yes');
    expect(catalogField('step.fitup-insp.releaseToWelding', 'pipe')?.get(job(), [])).toBe('');
    expect(keysOf(allStepAnswerFields('pipe')).filter(k => /deferTack|releaseToWelding/i.test(k)))
      .toEqual(['step.fit.deferTack', 'step.fitup-insp.releaseToWelding', 'step.nqc-fitup-insp.releaseToWelding']);
  });

  it('treats only Fabrication-dependent rows as reading Fabrication', () => {
    expect(readsFabrication(catalogField('fab.id1', 'pipe'))).toBeTrue();
    expect(readsFabrication(catalogField('consumableInsertRequired', 'pipe'))).toBeTrue();
    expect(readsFabrication(catalogField('controlledMaterial', 'pipe'))).toBeFalse();
    expect(usesFabrication(all(is('fabricationShipboard', 'Yes')), 'pipe')).toBeTrue();
    expect(usesFabrication(all(is('controlledMaterial', 'Yes')), 'pipe')).toBeFalse();
  });
});

describe('what each screen offers', () => {
  const steps = () => getTemplates('pipe');

  it('leaves Fabrication-dependent rows out of personas and Signoff Type to Routing', () => {
    const keys = keysOf(JOINT_DETAIL_FIELDS);
    expect(keys).toContain('controlledMaterial');
    expect(keys).not.toContain('consumableInsertRequired');
    expect(keys.some(k => k.startsWith('fab.'))).toBeFalse();
  });

  it('heads Routing Settings droplists with the Source, in order', () => {
    const t = steps().find(s => s.id === 'fit')!;
    const groups = catalogSections([...stageConditionFields('pipe', t), ...ROUTING_CONDITION_FIELDS, ...stepAnswerFieldsBefore('pipe', 'fit')]);
    expect(groups.map(g => g.name)).toEqual(['This routing', 'Joint Details', 'Calculated', 'Fabrication', 'Routing answers (once signed)']);
    expect(keysOf(groups.find(g => g.name === 'Calculated')!.fields)).toEqual(keysOf(fieldCatalog().filter(f => f.source === 'Calculated')));
  });

  it('names a droplist field with its Source once, leaving rule text to the plain label', () => {
    expect(fieldChoiceLabel(catalogField('nInd', 'pipe')!)).toBe('Joint Details: N Ind.');
    expect(fieldChoiceLabel(catalogField('controlledMaterial', 'pipe')!)).toBe('Calculated: Controlled Material');
    expect(fieldChoiceLabel(catalogField('fab.id1', 'pipe')!)).toBe('Fabrication: Joining Item MIC');
    expect(fieldChoiceLabel(catalogField('step.fit.deferTack', 'pipe')!)).toBe('Fit: Defer Tack');
    expect(fieldChoiceLabel({ label: 'Returning inspection Type' })).toBe('Returning inspection Type');
    expect(catalogField('nInd', 'pipe')!.label).toBe('N Ind.');
  });

  it('form conditions offer this form, the routing, the joint sections and routing answers, without doubling Fabrication', () => {
    const sections = formConditionSections([formEditorField({ key: 'x', label: 'X', type: 'checkbox' })], false, 'pipe');
    expect(sections.map(s => s.name)).toEqual(['This form', 'This routing', 'Joint Details', 'Calculated', 'Fabrication', 'Routing answers (once signed)']);
    expect(keysOf(sections[5].fields)).toEqual([...new Set(keysOf(allStepAnswerFields('pipe')))]);
    expect(sections[0].fields).toEqual([{ key: 'self.x', label: 'X', options: [{ value: 'yes', label: 'Yes' }] }]);
    expect(sections[1].fields.map(f => f.label)).toEqual(['Routing ID', 'Engineering override', 'Inspecting', 'Rejected phase has RT/UT', 'Rejected phase has NQC RT/UT']);
    expect(sections.flatMap(s => s.fields).some(f => f.label.startsWith('Fabrication: Fabrication'))).toBeFalse();
  });

  it("a Prepopulated from rule offers only this form and the routing's id and engineering override", () => {
    const sections = formConditionSections([formEditorField({ key: 'x', label: 'X', type: 'text' })], true, 'pipe');
    expect(sections.map(s => s.name)).toEqual(['This form', 'This routing']);
    expect(sections[1].fields.map(f => f.label)).toEqual(['Routing ID', 'Engineering override']);
  });

  it("Attribute Code Exceptions offer every routing's answers, as their check reads them", () => {
    const keys = keysOf(exceptionConditionFields());
    for (const f of allStepAnswerFields('pipe')) expect(keys).toContain(f.key);
  });
});

describe('condition catalog', () => {
  it('lists each field once, under one name', () => {
    const keys = ROUTING_CONDITION_FIELDS.map(f => f.key);
    const labels = JOINT_AND_FABRICATION_FIELDS.map(f => f.label);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(labels).size).toBe(labels.length);
    expect(catalogField('titanium', 'pipe')).toBeUndefined();
    expect(catalogField('materialTraceability', 'pipe')).toBeUndefined();
    expect(catalogField('material.titanium', 'pipe')?.label).toBe('Either material is titanium');
    expect(catalogField('controlledMaterial', 'pipe')?.label).toBe('Controlled Material');
  });

  it('has every Fabrication value, read from the joint\'s Fabrication data', () => {
    const mic = catalogField('fab.id1', 'pipe')!;
    expect(mic.label).toBe('Fabrication: Joining Item MIC');
    expect(mic.get(job(), [], { id1: 'MIC-1' })).toBe('MIC-1');
    expect(mic.get(job(), [])).toBe('');
    expect(conditionsMatch(all(is('fab.id1', 'mic-1')), job(), [], undefined, { id1: 'MIC-1' })).toBeTrue();
  });

  it('keeps the original and the current Joint Design apart', () => {
    const design = (key: string) => jointOrFabricationField(key)!;
    const j = job({ jointDesign: 'C-18' });
    expect(design('jdInsert').get(j, [], { revisedJointDesign: 'c-31' })).toBe('Yes');
    expect(design('consumableInsertRequired').get(j, [], { revisedJointDesign: 'c-31' })).toBe('No');
    expect(design('consumableInsertRequired').label).toBe('Current Joint Design needs Consumable Insert');
  });

  it('shows checkboxes as Yes and No', () => {
    expect(formFieldValues({ type: 'checkbox' }).map(o => o.label)).toEqual(['Yes', 'No']);
    expect(stageConditionFields('pipe', { id: 'fit' }).find(f => f.key === 'self.deferTack')?.valueLabel?.('yes') ?? 'Yes').toBe('Yes');
  });

  it('form conditions read the catalog and keep their sentences', () => {
    const titanium = job({ materialType1: 'nothing', materialType2: 'nothing' });
    const cond = all(is('material.titanium', 'No'));
    expect(formConditionMatches(cond, formReader(stage, titanium, []))).toBeTrue();
    expect(conditionText(cond)).toBe('the joint is not titanium');
    const fab = all(is('fab.location', 'SHOP-1'));
    expect(formConditionMatches(fab, formReader(stage, job(), [], { location: 'SHOP-1' }))).toBeTrue();
  });
});

describe('rules on Fabrication', () => {
  const rule = all(is('fab.weldMemo', 'M1'));
  const before = getTemplates('pipe').find(t => t.id === 'tack')!.includeWhen;
  afterEach(() => { updateStageTemplate('pipe', 'tack', { includeWhen: before }); localStorage.clear(); });

  it('count as later answers and are re-checked when a value changes', () => {
    expect(usesStepAnswers(rule, 'pipe')).toBeTrue();
    expect(usesFabrication(rule, 'pipe')).toBeTrue();
    updateStageTemplate('pipe', 'tack', { includeWhen: rule });
    const j = job();
    const stages = newWorkflow(j).stages;
    const tack = (s: WorkflowStage[]) => s.find(x => x.id === 'tack')!;
    expect(tack(stages).required).toBeFalse();
    expect(tack(recalculate(stages, j, { weldMemo: 'M1' })).required).toBeTrue();
    expect(tack(recalculate(stages, j, { weldMemo: 'other' })).required).toBeFalse();
  });

  it('leave joints alone when no rule reads Fabrication', () => {
    const j = job({ attributeCode1: '', attributeCode2: '', attributeCode3: '', attributeCode4: '' }), stages = newWorkflow(j).stages;
    expect(recalculate(stages, j, { weldMemo: 'M1' })).toBe(stages);
  });
});

describe('Qualifications', () => {
  let saved: ReturnType<typeof qualConditions>;
  beforeEach(() => { saved = qualConditions(); });
  afterEach(() => setQualConditions(saved));

  it('offers Fabrication and matches only once it is filled in', () => {
    expect(conditionField('fab.id1')?.group).toBe('Fabrication');
    const require = { op: 'all' as const, items: ['Q1'] };
    setQualConditions([{ when: { op: 'all', items: [{ field: 'fab.id1', op: 'isNot', value: 'X' }] }, require, type: 'vt' }]);
    expect(conditionRequirements(job(), { inspectionType: 'vt' }, {}).length).toBe(0);
    expect(conditionRequirements(job(), { inspectionType: 'vt' }, { id1: 'MIC-1' }).length).toBe(1);
  });

  it('offers the same catalog as Routing Settings, each field once', () => {
    const keys = conditionFields().map(f => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const f of [...ROUTING_CONDITION_FIELDS, ...allStepAnswerFields('pipe')]) expect(keys).toContain(f.key);
    expect(conditionField('step.root-weld.weldProcess')?.group).toBe('Routing answers');
  });

  it('matches a routing answer once that routing is signed', () => {
    const require = { op: 'all' as const, items: ['Q1'] };
    setQualConditions([{ when: { op: 'all', items: [{ field: 'step.root-weld.weldProcess', op: 'isNot', value: 'smaw' }] }, require, type: 'vt' }]);
    const root = (signed: boolean, weldProcess: string) => [{ id: 'root-weld', signed, inputs: { weldProcess }, signoffInputs: {} }];
    expect(conditionRequirements(job(), { inspectionType: 'vt' }, {}, root(false, 'gtaw')).length).toBe(0);
    expect(conditionRequirements(job(), { inspectionType: 'vt' }, {}, root(true, 'gtaw')).length).toBe(1);
    expect(conditionRequirements(job(), { inspectionType: 'vt' }, {}, root(true, 'smaw')).length).toBe(0);
  });

  it('still answers a blank joint-only Calculated row, unlike a blank Fabrication-dependent one', () => {
    const require = { op: 'all' as const, items: ['Q1'] };
    const none = job({ attributeCode1: '', attributeCode2: '', attributeCode3: '', attributeCode4: '' });
    setQualConditions([{ when: { op: 'all', items: [{ field: 'attributeCodes', op: 'isNot', value: 'X' }] }, require, type: 'vt' }]);
    expect(conditionRequirements(none, { inspectionType: 'vt' }, {}, []).length).toBe(1);
    expect(conditionField('attributeCodes')?.group).toBe('Calculated');
  });

  it('reads the shipboard entry once Fit is signed', () => {
    const require = { op: 'all' as const, items: ['Q1'] };
    setQualConditions([{ when: { op: 'all', items: [{ field: 'fabricationShipboard', op: 'isNot', value: 'Yes' }] }, require, type: 'vt' }]);
    expect(conditionRequirements(job(), { inspectionType: 'vt' }, {}, []).length).toBe(0);
    expect(conditionRequirements(job(), { inspectionType: 'vt' }, {}, [{ id: 'fit', signed: true, inputs: {}, signoffInputs: {} }]).length).toBe(1);
  });
});
