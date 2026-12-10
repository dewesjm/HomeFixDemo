import { getProcedureFillerMetalTypes } from '../../future/weld-engineering/procedure-service/procedure-catalog-service';
import { isRoutingLockedField } from '../signoff-forms-logic/stage-rules';
import { snapshotInputs } from '../signoff-forms-logic/stage-display';
import { formInputFields, formSignoffFields } from '../signoff-forms-logic/form-fields';
import { JOBS, Job } from '../../data/jobs';
import { buildStages } from '../routing-logic/build-stages';
import { stageFromTemplate, nextRepairStage, excavationNdtStage } from '../routing-logic/inserted-routing/added-routings';
import { WorkflowStage } from '../model/workflow-types';
import { setStepFieldConfig, resetStepFieldConfig, DEFAULT_TYPE_DEFINITIONS } from '../../data/signoff-type-forms';
import { procedures } from '../../data/procedures';
import { getFillerMetalTypeOptions } from '../../future/weld-engineering/procedure-service/procedure-usage';
import { getGwpOptions, getWtnOptions } from '../../future/weld-engineering/procedure-service/procedure-usage';
import {
  visibleStageFields, stageFieldOptions, hiddenFieldsWithValues,
  StageFormContext,
} from './stage-form';
import { typeChange, typeValues } from '../signoff-forms-logic/stage-rules';
import { testJob } from '../../testing/test-job';
import { filteredFieldsToClear } from '../signoff-forms-logic/filtered-by';
import { SignoffFormField } from '../../data/signoff-form-fields';
import { askedForAdditionalSignoffs, withAskedFields } from '../signoff-forms-logic/asked-for-additional';
import { layoutSections } from '../signoff-forms-logic/definition-layout';
import { getActivationForStep } from '../signoff-forms-logic/signoff-type-form-rules';

const job = (over: Partial<Job> = {}): Job => ({ ...JOBS[0], mcl1: 'STD', mcl2: 'STD', nInd: '3', ...over });
const ctxFor = (j: Job, offListUnlocked = false): StageFormContext => ({ job: j, stages: buildStages(j), offListUnlocked });
const stageOf = (j: Job, id: string, change: Partial<WorkflowStage> = {}): WorkflowStage => ({ ...buildStages(j).find(s => s.id === id)!, ...change });
const field = (s: WorkflowStage, key: string) => formInputFields(s).find(f => f.key === key)!;

describe('joint-form stage-form', () => {
  it('Penetrant Type offers only the types paired with the Penetrant Manufacturer picked, every type while it is blank', () => {
    const j = job();
    const pt = (inputs: Record<string, string>) => stageOf(j, 'root-weld', { inspectionType: 'pt', inputs });
    const typeField: SignoffFormField = { key: 'penetrantType', label: 'Penetrant Type', type: 'select', optionsFrom: 'Admin > Penetrant Types: Type', filteredBy: 'penetrantManufacturer',
      options: [{ label: 'Type I - Fluorescent', value: 'Type I - Fluorescent' }, { label: 'Type II - Visible', value: 'Type II - Visible' }, { label: 'Type III - Water Washable', value: 'Type III - Water Washable' }] };
    const offered = (inputs: Record<string, string>) => stageFieldOptions(typeField, pt(inputs), ctxFor(j)).options!.map(o => o.value);
    expect(offered({})).toEqual(['Type I - Fluorescent', 'Type II - Visible', 'Type III - Water Washable']);
    expect(offered({ penetrantManufacturer: 'Magnaflux' })).toEqual(['Type I - Fluorescent', 'Type II - Visible']);
    /* a saved type the manufacturer doesn't make stays on the list so the droplist isn't blank */
    expect(offered({ penetrantManufacturer: 'Magnaflux', penetrantType: 'Type III - Water Washable' }))
      .toEqual(['Type I - Fluorescent', 'Type II - Visible', 'Type III - Water Washable']);
    const fields = [typeField];
    expect(filteredFieldsToClear(fields, { penetrantManufacturer: 'Magnaflux', penetrantType: 'Type III - Water Washable' }, 'penetrantManufacturer')).toEqual(fields);
    expect(filteredFieldsToClear(fields, { penetrantManufacturer: 'NDT Systems', penetrantType: 'Type III - Water Washable' }, 'penetrantManufacturer')).toEqual([]);
    expect(filteredFieldsToClear(fields, { penetrantManufacturer: '', penetrantType: 'Type III - Water Washable' }, 'penetrantManufacturer')).toEqual([]);
  });

  it('Weld Position offers Navwald’s list plus a saved code no longer on it', () => {
    const j = job();
    const stage = stageOf(j, 'root-weld', { inputs: { weldPosition: 'x' } });
    expect(stageFieldOptions({ key: 'weldPosition', label: 'Weld Position', type: 'select', optionsFrom: 'Navwald > Weld Positions' }, stage, ctxFor(j)).options)
      .toEqual([{ value: 'o', label: 'O - Overhead' }, { value: 'v', label: 'V - Vertical' }, { value: 'f', label: 'F - Flat' }, { value: 'x', label: 'x' }]);
  });
  for (const method of ['VT', '5X']) {
    it(`uses ${method} in both the Root question and answer choices`, () => {
      const j = job({ ndtRoot: method });
      const root = stageOf(j, 'root-weld');
      const question = visibleStageFields(root, ctxFor(j)).find(f => f.key === 'performed5x')!;
      expect(question.label).toBe(`Did you perform ${method} inspection and was it successful?`);
      expect(question.options!.every(o => o.label.includes(method))).toBeTrue();
    });
    it(`asks Root for the ${method} form's required fields once it was performed, under the question`, () => {
      const j = job({ ndtRoot: method });
      const procedure = (answer: string) => visibleStageFields(stageOf(j, 'root-weld', { inputs: { performed5x: answer } }), ctxFor(j))
        .find(f => f.key === 'procedureUsed');
      expect(procedure('no')).toBeUndefined();
      const asked = procedure('yes')!;
      expect(asked.required).toBeTrue();
      expect(asked.options!.map(o => o.value)).toEqual(method === '5X'
        ? ['5X Magnified Visual', 'ASME Sec V Art. 9'] : ['AWS D1.1 Visual', 'ASME Sec V Art. 9']);
      /* Inspection Results is recorded by the rule (SAT), so it isn't asked */
      const root = stageOf(j, 'root-weld', { inputs: { performed5x: 'yes' } });
      expect(visibleStageFields(root, ctxFor(j)).some(f => f.key === 'result')).toBeFalse();
      /* drawn in line order: on its own line right under the question */
      const lines = layoutSections(withAskedFields(getActivationForStep(root).fields, askedForAdditionalSignoffs(root, j, ctxFor(j).stages, {})), () => true)
        .flatMap(s => s.parts).flatMap(p => p.kind === 'line' ? [p.keys] : []);
      const question = lines.findIndex(keys => keys.includes('performed5x'));
      expect(lines[question + 1]).toEqual(['procedureUsed']);
    });
    it(`asks Root for a field made required on the ${method} form, with nothing set on Root`, () => {
      const j = job({ ndtRoot: method });
      const typeId = method.toLowerCase();
      setStepFieldConfig('pipe', DEFAULT_TYPE_DEFINITIONS.map(d => d.typeId === typeId
        ? { ...d, fields: d.fields.map(f => f.key === 'partial' ? { ...f, required: true } : f) } : d));
      const keys = visibleStageFields(stageOf(j, 'root-weld', { inputs: { performed5x: 'yes' } }), ctxFor(j)).map(f => f.key);
      resetStepFieldConfig('pipe');
      expect(keys).toContain('partial');
    });
  }
  it('Degree of RT Performed, a typed list, still names its required degree', () => {
    const j = job({ ndtRoot: 'UT', rtRoot: '360' });
    const stage = stageOf(j, 'root-ndt-utrt', { inspectionType: 'rt', signoffType: 'rt', inputs: {} });
    const result = stageFieldOptions({ key: 'degreeRt', label: 'Degree of RT Performed', type: 'select', options: [{ label: '60', value: '60' }] }, stage, ctxFor(j));
    expect(result.label).toBe('Degree of RT Performed (Required: 360)');
  });

  it('keeps a recorded typed choice (Weld Color, Defect Code) selectable after it is removed from the field', () => {
    const j = job();
    const stage = stageOf(j, 'root-ndt-vt5x', { inputs: { weldColor: 'retired-color' } });
    const result = stageFieldOptions({ key: 'weldColor', label: 'Weld Color', type: 'select', options: [{ label: 'Straw', value: 'straw' }] }, stage, ctxFor(j));
    expect(result.options).toEqual([{ label: 'Straw', value: 'straw' }, { label: 'retired-color', value: 'retired-color' }]);
  });

  it('another Type carries its definition\'s fields; switching back restores the step\'s own', () => {
    const fit = stageOf(job(), 'fit');
    const buildup = typeChange(fit, 'weld-buildup');
    expect(buildup).toEqual(jasmine.objectContaining({ inspectionType: 'weld-buildup', signoffType: 'weld-buildup' }));
    const keys = formInputFields({ ...fit, ...buildup }).map(f => f.key);
    expect(keys).toContain('weldProcedure');
    expect(keys).toContain('fillerMetalMic');
    expect(keys).toContain('joiningItemAffected');
    const back = typeChange({ ...fit, ...buildup }, 'fit');
    expect(formInputFields({ ...fit, ...back })).toEqual([]);
    expect(formSignoffFields({ ...fit, ...back }).map(f => f.key)).toContain('deferTack');
  });

  it('picking a Type clears the form: Layer\'s Final Weld and an NDT Type both blank what was typed', () => {
    const j = job();
    const layer = typeChange(stageOf(j, 'root-layer', { inputs: { wtn: 'x' }, signoffInputs: { comments: 'c' } }), 'final-weld');
    expect(layer).toEqual(jasmine.objectContaining({ signoffType: 'final-weld', inputs: {}, signoffInputs: {} }));
    const ndt = buildStages(j).find(s => /-ndt-/.test(s.id) && !!s.typeOptions?.length)!;
    const v = ndt.typeOptions![0].value;
    const change = typeChange({ ...ndt, inputs: { procedureUsed: 'p' } }, v);
    expect(change).toEqual(jasmine.objectContaining({ inspectionType: v, signoffType: v, inputs: {} }));
    expect(formInputFields({ ...ndt, ...change }).map(f => f.key)).toContain('procedureUsed');
  });

  it('Fit as Weld Build-Up shows the fields its own Signoff Type Form lists', () => {
    const j = job({ nInd: '1' });
    const fit = { ...stageOf(j, 'fit'), ...typeChange(stageOf(j, 'fit'), 'weld-buildup') };
    expect(visibleStageFields(fit, ctxFor(j)).map(f => f.key)).toContain('weldPosition');
    const def = DEFAULT_TYPE_DEFINITIONS.find(a => a.typeId === 'weld-buildup')!;
    setStepFieldConfig('pipe', [{ ...def, fields: def.fields.filter(f => f.key !== 'weldPosition') }]);
    try {
      expect(visibleStageFields(fit, ctxFor(j)).map(f => f.key)).not.toContain('weldPosition');
    } finally {
      resetStepFieldConfig('pipe');
    }
  });

  for (const nInd of ['1', '2', '3']) {
    it(`shows and records the distinct repair limit for indicator ${nInd}, with editable form conditions`, () => {
      const j = job({ nInd, rtRoot: '360' });
      const ctx = ctxFor(j);
      const repair = stageFromTemplate('pipe', nextRepairStage([], j), { originPhase: 'root' });
      const key = nInd === '1' ? 'allowableThicknessExceededN1' : 'allowableThicknessExceededN23';
      const fields = visibleStageFields(repair, ctx);
      expect(fields.map(f => f.key)).toEqual(['repairType', key]);
      expect(fields.find(f => f.key === key)!.label).toContain(nInd === '1' ? '3/8 inch' : '3/16 inch');
      expect(isRoutingLockedField('repair-2', key)).toBeTrue();
      const snapshot = snapshotInputs({ ...repair, inputs: { ...repair.inputs, [key]: 'yes' } }, fields, []);
      expect(snapshot.find(input => input.label.includes(nInd === '1' ? '3/8 inch' : '3/16 inch'))?.value).toBe('Yes');
      try {
        const def = DEFAULT_TYPE_DEFINITIONS.find(d => d.typeId === 'repair')!;
        setStepFieldConfig('pipe', [{ ...def, fields: def.fields.map(f => f.key === key
          ? { ...f, showIf: { op: 'all' as const, items: [{ field: 'nInd', op: 'is' as const, value: 'unknown' }] } } : f) }]);
        expect(visibleStageFields(repair, ctx).map(f => f.key)).not.toContain(key);
      } finally { resetStepFieldConfig('pipe'); }
    });
  }

  it('Repair and Excavation NDT rounds read their Signoff Type Form', () => {
    const j = job({ rtRoot: '360', ndtEach: 'VT' });
    const stages = buildStages(j);
    const ctx: StageFormContext = { job: j, stages, offListUnlocked: false };
    const repair2 = stageFromTemplate('pipe', nextRepairStage([{ id: 'repair' }], testJob()), { originPhase: 'root' });
    expect(repair2.id).toBe('repair-2');
    expect(visibleStageFields(repair2, ctx).map(f => f.key)).toEqual(['repairType', 'allowableThicknessExceededN23']);
    /* "exceeded" only when the rejected phase has an RT/UT step */
    expect(visibleStageFields({ ...repair2, inputs: { originPhase: 'layer' } }, ctx).map(f => f.key)).toEqual(['repairType']);

    const exc = (type: string) => visibleStageFields({ ...stageFromTemplate('pipe', excavationNdtStage(type, 'repair', testJob())), inspectionType: type, signoffType: type }, ctx).map(f => f.key);
    expect(exc('rt')).toContain('degreeRt');
    expect(exc('rt')).not.toContain('idAccessible');
    expect(exc('mt')).toContain('idAccessible');
    expect(exc('mt')).not.toContain('penetrantType');
    expect(exc('pt')).toContain('penetrantType');

    /* a saved definition applies to every round */
    try {
      setStepFieldConfig('pipe', DEFAULT_TYPE_DEFINITIONS.map(a => a.typeId === 'repair' ? { ...a, fields: [{ key: 'repairType' }] } : a));
      expect(visibleStageFields(repair2, ctx).map(f => f.key)).toEqual(['repairType']);
    } finally { resetStepFieldConfig('pipe'); }
  });

  it('Weld Position shows only for N Ind. 1; override fields stay hidden while switched off', () => {
    const keys = (j: Job) => visibleStageFields(stageOf(j, 'tack'), ctxFor(j)).map(f => f.key);
    expect(keys(job({ nInd: '1' }))).toContain('weldPosition');
    expect(keys(job({ nInd: '3' }))).not.toContain('weldPosition');
    expect(keys(job()).some(k => k.startsWith('override'))).toBeFalse();
  });

  it('Tack hides filler when a consumable insert is used or neither part requires traceability; Root keeps it', () => {
    const FILLER = ['fillerMetalType', 'fillerMetalSize', 'fillerMetalMic'];
    const keys = (j: Job, id: string, fab: Record<string, string> = {}) =>
      visibleStageFields(stageOf(j, id), { ...ctxFor(j), fab }).map(f => f.key);
    const traced = job({ mcl1: 'MC-I', jointDesign: 'C-24' });
    expect(FILLER.every(k => keys(traced, 'tack').includes(k))).toBeTrue();
    expect(FILLER.every(k => keys(traced, 'deferred-tack').includes(k))).toBeTrue();
    expect(FILLER.some(k => keys(job({ jointDesign: 'C-24' }), 'tack').includes(k))).toBeFalse();
    expect(FILLER.some(k => keys(job({ mcl1: 'MC-I', jointDesign: 'C-18' }), 'tack').includes(k))).toBeFalse();
    expect(FILLER.some(k => keys(traced, 'tack', { revisedJointDesign: 'c-18' }).includes(k))).toBeFalse();
    expect(FILLER.every(k => keys(job({ jointDesign: 'C-18' }), 'root-weld').includes(k))).toBeTrue();
  });

  it('Weld Color shows on VT, required, only when either Material Type is titanium', () => {
    const keys = (j: Job, type: string) =>
      visibleStageFields(stageOf(j, 'root-ndt-vt5x', typeValues(type)), ctxFor(j)).map(f => f.key);
    expect(keys(job({ materialType1: '61-TI64', materialType2: '02-CS' }), 'vt')).toContain('weldColor');
    expect(keys(job({ materialType1: '02-CS', materialType2: '60-TICP' }), 'vt')).toContain('weldColor');
    expect(keys(job({ materialType1: '02-CS', materialType2: '12-SS304' }), 'vt')).not.toContain('weldColor');
    expect(keys(job({ materialType1: '61-TI64', materialType2: '61-TI64' }), '5x')).not.toContain('weldColor');
    expect(field(stageOf(job(), 'root-ndt-vt5x', typeValues('vt')), 'weldColor').required).toBeTrue();
  });

  it('Fit under Weld Build-Up shows Tack\'s fields even before its own fields are swapped', () => {
    const j = job();
    const fit = stageOf(j, 'fit', { signoffType: 'weld-buildup' });
    expect(visibleStageFields(fit, ctxFor(j)).map(f => f.key)).toContain('wtn');
  });

  it('GWP lists the GWPs for the job\'s materials, keeps an off-list value, and opens fully under a Foreman Override', () => {
    const j = job();
    const tack = stageOf(j, 'tack');
    const qualified = getGwpOptions(j.materialType1, j.materialType2).map(o => o.value);
    expect(stageFieldOptions(field(tack, 'weldProcedure'), tack, ctxFor(j)).options!.map(o => o.value)).toEqual(qualified);
    const offList = { ...tack, inputs: { weldProcedure: 'W-OFF' } };
    expect(stageFieldOptions(field(tack, 'weldProcedure'), offList, ctxFor(j)).options!.map(o => o.value)).toEqual([...qualified, 'W-OFF']);
    const all = new Set(procedures().map(p => p.gwp));
    expect(stageFieldOptions(field(tack, 'weldProcedure'), tack, ctxFor(j, true)).options!.length).toBe(all.size);
  });

  it('WTN is Filtered by the GWP: only that GWP’s WTNs for the joint, nothing while the GWP is blank', () => {
    const j = job();
    const gwp = getGwpOptions(j.materialType1, j.materialType2)[0].value;
    const tack = (inputs: Record<string, string>) => stageOf(j, 'tack', { inputs });
    const offered = (inputs: Record<string, string>) => stageFieldOptions(field(tack(inputs), 'wtn'), tack(inputs), ctxFor(j)).options!.map(o => o.value);
    expect(field(tack({}), 'wtn').filteredBy).toBe('weldProcedure');
    expect(offered({ weldProcedure: gwp })).toEqual(getWtnOptions(gwp, j.materialType1, j.materialType2).map(o => o.value));
    expect(offered({})).toEqual([]);
    /* nothing while the WTN is blank either */
    expect(stageFieldOptions(field(tack({ weldProcedure: gwp }), 'fillerMetalType'), tack({ weldProcedure: gwp }), ctxFor(j)).options).toEqual([]);
  });

  it('Filler Metal Type narrows to the WTN the GWP+WTN resolves to', () => {
    const j = job();
    const proc = procedures()[0];
    const tack = stageOf(j, 'tack', { inputs: { weldProcedure: proc.gwp, wtn: proc.wtn } });
    expect(stageFieldOptions(field(tack, 'fillerMetalType'), tack, ctxFor(j)).options!.map(o => o.value)).toEqual(
      getFillerMetalTypeOptions(proc.gwp, proc.wtn).map(o => o.value));
    expect(stageFieldOptions(field(tack, 'fillerMetalType'), tack, ctxFor(j, true)).options).toEqual(getProcedureFillerMetalTypes());
  });

  it('engineering override turns the assigned fields and PH/IP requirements into text boxes', () => {
    const j = job();
    const tack = stageOf(j, 'tack', { engineeringEntry: true });
    expect(stageFieldOptions(field(tack, 'weldProcedure'), tack, ctxFor(j)).type).toBe('text');
    expect(stageFieldOptions(field(tack, 'phMin'), tack, ctxFor(j)).type).toBe('text');
  });

  it('finds dependent fields left holding a value after their trigger changed', () => {
    const stage = stageOf(job(), 'tack', { inputs: { phMin: 'NC', actualPhMin: 'NC' } });
    const def = DEFAULT_TYPE_DEFINITIONS.find(d => d.typeId === 'tack')!;
    setStepFieldConfig('pipe', [{ ...def, fields: [...def.fields, { key: 'portionInspected', showIf: { op: 'all' as const, items: [{ field: 'self.partial', op: 'is' as const, value: 'yes' }] } }] }]);
    try {
      const current = { ...stage, inputs: { partial: '', portionInspected: 'left over' } };
      expect(hiddenFieldsWithValues(current).map(f => f.key)).toContain('portionInspected');
      expect(hiddenFieldsWithValues({ ...current, inputs: { partial: 'yes', portionInspected: 'shown' } })).toEqual([]);
    } finally { resetStepFieldConfig('pipe'); }
  });
});
