import { formInputFields } from '../signoff-forms-logic/form-fields';
import { TestBed } from '@angular/core/testing';
import { JOBS } from '../../data/jobs';
import { getProcedure } from '../../data/procedures';
import {
  getGwpOptions, getWtnFillValue, getFillerMetalTypeOptions, getFillerMetalSizeOptions
} from '../../future/weld-engineering/procedure-service/procedure-usage';
import { isFilledByRule } from '../signoff-forms-logic/field-fill';
import { isEngineeringEntryJoint } from '../ewacc-service/ewacc-service';
import { stageFieldOptions } from '../signoff-validation-logic/stage-form';
import { lookupCatalogField } from '../catalogs/field-catalog';
import { detectDeviations } from '../deviation-logic/deviations';
import { WeldAssignmentService } from './weld-assignment.service';
import { WorkflowStore } from './workflow-store.service';

describe('WeldAssignmentService', () => {
  let service: WeldAssignmentService;
  let store: WorkflowStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(WeldAssignmentService);
    store = TestBed.inject(WorkflowStore);
  });

  /* a joint EWACC sends one WTN for on the first unsigned welding step */
  function oneWtnJoint() {
    for (const job of JOBS.filter(j => !isEngineeringEntryJoint(j))) {
      service.applyAll(job);
      const stage = store.workflowFor(job)().stages.find(s => !s.signed && formInputFields(s).some(f => f.key === 'weldProcedure'));
      if (stage?.ewacc?.values['wtn'].length === 1) return { job, stage };
    }
    throw new Error('no joint with one WTN');
  }

  it("fills unsigned welding steps with EWACC's GWP, WTN and filler by their rules, the same every time", () => {
    const { job, stage } = oneWtnJoint();
    const sent = stage.ewacc!.values;
    expect(stage.inputs['weldProcedure']).toBe(sent['weldProcedure'][0]);
    expect(stage.inputs['wtn']).toBe(sent['wtn'][0]);
    const proc = getProcedure(stage.inputs['weldProcedure'], stage.inputs['wtn'])!;
    expect(proc).toBeTruthy();
    expect(getGwpOptions(job.materialType1!, job.materialType2!).some(o => o.value === proc.gwp)).toBeTrue();
    /* Weld Process and PH/IP come in by their fill rules, an NC requirement makes its actual NC */
    expect(stage.inputs['weldProcess']).toBe(proc.weldProcess.toLowerCase());
    expect(stage.inputs['phMax']).toBe(getWtnFillValue(proc.gwp, proc.wtn, 'phMax'));
    if (getWtnFillValue(proc.gwp, proc.wtn, 'phMin') === 'NC') expect(stage.inputs['actualPhMin']).toBe('NC');
    /* EWACC's filler is valid for its WTN; one value is filled in, several wait for a pick */
    expect(getFillerMetalTypeOptions(proc.gwp, proc.wtn).map(o => o.value)).toEqual(jasmine.arrayContaining(sent['fillerMetalType']));
    expect(getFillerMetalSizeOptions(proc.gwp, proc.wtn).map(o => o.value)).toEqual(jasmine.arrayContaining(sent['fillerMetalSize']));
    expect(stage.inputs['fillerMetalType']).toBe(sent['fillerMetalType'].length === 1 ? sent['fillerMetalType'][0] : '');
    expect(isFilledByRule(stage, 'fillerMetalType')).toBeTrue();
    const before = { ...stage.inputs };
    service.applyAll(job);
    expect(store.workflowFor(job)().stages.find(s => s.id === stage.id)!.inputs).toEqual(before);
  });

  it('leaves an engineering override joint blank and keeps what is typed, with nothing off-list', () => {
    const job = JOBS.find(j => isEngineeringEntryJoint(j) && store.workflowFor(j)().stages.some(s => !s.signed && formInputFields(s).some(f => f.key === 'weldProcedure')))!;
    service.applyAll(job);
    const stage = store.workflowFor(job)().stages.find(s => !s.signed && formInputFields(s).some(f => f.key === 'weldProcedure'))!;
    expect(stage.engineeringEntry).toBeTrue();
    expect(stage.inputs['weldProcedure']).toBe('');
    expect(stage.inputs['phMin']).toBe('');
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === stage.id
      ? { ...s, inputs: { ...s.inputs, weldProcedure: 'TYPED-1', wtn: 'TYPED-WTN', fillerMetalType: 'ANY' } } : s) }));
    service.applyAll(job);
    const after = store.workflowFor(job)().stages.find(s => s.id === stage.id)!;
    expect(after.inputs['weldProcedure']).toBe('TYPED-1');
    const keys = new Set(formInputFields(after).map(f => f.key));
    expect(detectDeviations(after, keys, [], { type1: job.materialType1 ?? '', type2: job.materialType2 ?? '' })
      .filter(d => d.kind === 'off-list')).toEqual([]);
  });

  it("offers only EWACC's values in the droplist, and keeps a pick from several", () => {
    const { job, stage } = oneWtnJoint();
    const gwp = stage.inputs['weldProcedure'];
    const wtns = stageFieldOptions(lookupCatalogField('wtn')!, stage, { job, stages: [stage], offListUnlocked: false }).options!.map(o => o.value);
    expect(wtns).toEqual(stage.ewacc!.values['wtn']);
    const full = stageFieldOptions(lookupCatalogField('weldProcedure')!, stage, { job, stages: [stage], offListUnlocked: true }).options!;
    expect(full.length).toBeGreaterThan(1);
    expect(stageFieldOptions(lookupCatalogField('weldProcedure')!, stage, { job, stages: [stage], offListUnlocked: false }).options!.map(o => o.value)).toEqual([gwp]);
    /* EWACC sends two sizes: the field waits for a pick, then keeps it */
    const sizes = getFillerMetalSizeOptions(gwp, stage.inputs['wtn']).map(o => o.value).slice(0, 2);
    if (sizes.length < 2) return;
    const two = { ...stage, ewacc: { ...stage.ewacc!, values: { ...stage.ewacc!.values, fillerMetalSize: sizes } }, inputs: { ...stage.inputs, fillerMetalSize: '' } };
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === stage.id ? two : s) }));
    expect(stageFieldOptions(lookupCatalogField('fillerMetalSize')!, two, { job, stages: [two], offListUnlocked: false }).options!.map(o => o.value)).toEqual(sizes);
  });

  it('a droplist whose Options from is an EWACC field offers what EWACC sent for it, with no fill rule', () => {
    const { job, stage } = oneWtnJoint();
    const sent = ['first-size', 'second-size'];
    const two = { ...stage, ewacc: { ...stage.ewacc!, values: { ...stage.ewacc!.values, fillerMetalSize: sent } } };
    const own = { key: 'customSizePick', label: 'Size Pick', type: 'select' as const, optionsFrom: 'EWACC > Filler Metal Size' };
    expect(stageFieldOptions(own, two, { job, stages: [two], offListUnlocked: false }).options!.map(o => o.value)).toEqual(sent);
    expect(stageFieldOptions({ ...own, optionsFrom: 'EWACC > Weld Process' }, two, { job, stages: [two], offListUnlocked: false }).options!.map(o => o.value))
      .toEqual(stage.ewacc!.values['weldProcess']);
  });
});
