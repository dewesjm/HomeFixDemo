import { all, is } from '../conditions-logic/condition-builders';
import { ADMINISTRATORS_GROUP_ID, FITTING_GROUP_ID, MAINTAIN_ADMIN_TABLES_PERMISSION, MANAGE_GROUPS_PERMISSION, permissionsIn, jointPermission, signoffPermission, WELDING_GROUP_ID } from '../../data/admin-groups';
import { GroupsStore } from '../access-logic/groups.store';
import { ViewerService } from '../access-logic/viewer.service';
import { TestBed } from '@angular/core/testing';
import { Job, JOBS } from '../../data/jobs';
import { SignoffService } from './signoff.service';
import { MakeupService } from './makeup.service';
import { saveMakeupStatuses } from '../../data/makeup-statuses';
import { makeupDate } from '../makeup-logic/makeup-rules';
import { RoutingService } from './routing.service';
import { WorkflowStore } from './workflow-store.service';
import { HistoryEntry } from '../model/history';
import { JobWorkflow, WorkflowStage } from '../model/workflow-types';
import { activeStageId } from '../routing-logic/current-routing';
import { discardUnsignedEdits } from '../routing-logic/route-changes';
import { routingPanelSteps } from '../routing-panel/rules/routing-panel-steps';
import { seededWorkflow } from '../../data/seeded-workflow';
import { getAddedTemplate, getTemplates, updateStageTemplate } from '../routing-logic/routing-settings-rules';
import { getSignoffTypes, setSignoffTypes } from '../../data/signoff-types';
import { typeValues } from '../signoff-forms-logic/stage-rules';
import { replayRouting } from '../routing-logic/replay-routing';

/* a routing with its starting persona (Admin > Routing Settings), as canSignRouting reads it on a joint */
function routing(id: string) {
  const template = getTemplates('pipe').find(t => t.id === id) ?? getAddedTemplate('pipe', id);
  return { jointType: 'pipe' as const, id, role: template.persona ?? '' };
}

/* a fresh copy of a seeded joint with these overrides yields a minimal, deterministic Welding pipeline:
   N Ind. 3 (regular rows, not the NQC ones) with a consumable insert joint design: pre-fit, fit, tack, fitup-insp, fitup-release (not required), deferred-tack (not required),
   root-weld, root-layer, final-weld, review-o04, sold — plus a VT step per phase (NDT Root/Each/Final blank counts as VT only) unless noted.
   SS is SS (O04 Records Review); no attribute codes, so none of their exceptions apply. */
function weldingJob(overrides: Partial<Job> = {}): Job {
  const job = { ...JOBS[0], id: 'signoff-test', _fresh: true, nInd: '1', refitNumber: '', repairNumber: '' };
  Object.assign(job, { nInd: '3', ndt: '', ndtRoot: '', ndtEach: '', ndtFinal: '', rtRoot: '', rtFinal: '', ut: '', jointDesign: 'C-18', sfff: '', dssAaa: '', ss: 'S', attributeCode1: '', attributeCode2: '', attributeCode3: '', attributeCode4: '', ...overrides });
  return job;
}

/* a stage's Sign-off History entries, oldest first */
function signoffEntries(wf: JobWorkflow, stageId: string): HistoryEntry[] {
  return wf.history.filter(h => h.section === 'Sign-off' && h.stageId === stageId);
}

describe('SignoffService', () => {
  let service: SignoffService;
  let store: WorkflowStore;

  beforeEach(() => {
    localStorage.clear();
    setSignoffTypes('pipe', getSignoffTypes('pipe'));
    TestBed.configureTestingModule({});
    service = TestBed.inject(SignoffService);
    store = TestBed.inject(WorkflowStore);
  });

  afterEach(() => { localStorage.clear(); setSignoffTypes('pipe', getSignoffTypes('pipe')); });

  for (const method of ['VT', '5X']) for (const nInd of ['1', '3']) {
    it(`also signs ${method} on Root for N Ind ${nInd}, with one undo action`, () => {
      const job = weldingJob({ ndtRoot: method, nInd });
      const procedure = method === '5X' ? '5X Magnified Visual' : 'AWS D1.1 Visual';
      store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === 'root-weld'
        ? { ...s, inputs: { ...s.inputs, performed5x: 'yes', procedureUsed: procedure } } : s) }));
      const before = store.workflowFor(job)().record?.length ?? 0;
      service.signStage(job, 'root-weld');
      const wf = store.workflowFor(job)();
      const target = wf.stages.find(s => s.id === (nInd === '1' ? 'nqc-' : '') + 'root-ndt-vt5x')!;
      expect(target.signed).toBeTrue();
      expect(target.signoffType).toBe(method.toLowerCase());
      expect(target.outcome).toBe('accepted');
      /* Root's Procedure Used for Inspection is saved on the inspection, in its History entry and after replay */
      expect(target.inputs['procedureUsed']).toBe(procedure);
      expect(target.inputs['result']).toBe('sat');
      expect(signoffEntries(wf, target.id)[0].inputs?.some(i => i.value === procedure)).toBeTrue();
      expect(replayRouting(job, wf.record!, wf.fabricationData).stages.find(s => s.id === target.id)!.inputs['procedureUsed']).toBe(procedure);
      expect(signoffEntries(wf, target.id).length).toBe(1);
      expect(wf.record!.length).toBe(before + 1);
      TestBed.inject(RoutingService).deprogress(job, 'Undo Root and its inspection');
      expect(store.workflowFor(job)().stages.find(s => s.id === target.id)!.signed).toBeFalse();
    });
  }

  it('blocks Root when the signer cannot sign its additional signoff', () => {
    const viewer = TestBed.inject(ViewerService);
    const groups = TestBed.inject(GroupsStore);
    const job = weldingJob({ ndtRoot: 'VT' });
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === 'root-weld'
      ? { ...s, inputs: { ...s.inputs, performed5x: 'yes' } } : s) }));
    viewer.select('welder');
    expect(service.previewSignoff(store.workflowFor(job)(), job, 'root-weld').blocked).toContain('do not have permission');
    expect(service.signStage(job, 'root-weld')).toBeFalse();
    expect(store.workflowFor(job)().stages.find(s => s.id === 'root-weld')!.signed).toBeFalse();

    const welding = groups.groups().find(group => group.id === WELDING_GROUP_ID)!;
    groups.save({ ...welding, personas: [...welding.personas, 'Inspector'], allowed: [...welding.allowed, jointPermission('pipe', signoffPermission('vt'))] });
    expect(service.signStage(job, 'root-weld')).toBeTrue();
    expect(store.workflowFor(job)().stages.find(s => s.id === 'root-ndt-vt5x')!.signed).toBeTrue();
  });

  it('a rule names one routing exactly: the regular row\'s rule does not sign the NQC row', () => {
    const job = weldingJob({ ndtRoot: 'VT', nInd: '1' });
    setSignoffTypes('pipe', getSignoffTypes('pipe').map(t => t.value === 'root' ? {
      ...t, alsoSigns: [{ stepId: 'root-ndt-vt5x', type: 'vt', when: { op: 'all' as const, items: [] } }],
    } : t));
    service.signStage(job, 'root-weld');
    expect(store.workflowFor(job)().stages.find(s => s.id === 'nqc-root-ndt-vt5x')!.signed).toBeFalse();
  });

  it('does not also sign when the answer is no or the configured rule is removed', () => {
    const job = weldingJob({ ndtRoot: '5X' });
    service.signStage(job, 'root-weld');
    expect(store.workflowFor(job)().stages.find(s => s.id === 'root-ndt-vt5x')!.signed).toBeFalse();
    setSignoffTypes('pipe', getSignoffTypes('pipe').map(t => t.value === 'root' ? { ...t, alsoSigns: [] } : t));
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === 'root-weld' ? { ...s, inputs: { performed5x: 'yes' } } : s) }));
    service.signStage(job, 'root-weld');
    expect(store.workflowFor(job)().stages.find(s => s.id === 'root-ndt-vt5x')!.signed).toBeFalse();
  });

  it('does not sign an unavailable Type or apply additional signoffs on Engineering Hold', () => {
    const job = weldingJob({ ndtRoot: 'VT' });
    setSignoffTypes('pipe', getSignoffTypes('pipe').map(t => t.value === 'root' ? {
      ...t, alsoSigns: [{ stepId: 'root-ndt-vt5x', type: '5x', when: { op: 'all' as const, items: [] } }],
    } : t));
    service.signStage(job, 'root-weld');
    expect(store.workflowFor(job)().stages.find(s => s.id === 'root-ndt-vt5x')!.signed).toBeFalse();
    setSignoffTypes('pipe', getSignoffTypes('pipe').map(t => t.value === 'root' ? {
      ...t, alsoSigns: [{ stepId: 'root-ndt-vt5x', type: 'vt', when: { op: 'all' as const, items: [] } }],
    } : t));
    service.signStage(job, 'root-weld', undefined, true);
    expect(store.workflowFor(job)().stages.find(s => s.id === 'root-ndt-vt5x')!.signed).toBeFalse();
  });

  it('locks the stage, timestamps it, and records a signoff entry', () => {
    const job = weldingJob();
    service.signStage(job, 'tack');
    const wf = store.workflowFor(job)();
    const tack = wf.stages.find(s => s.id === 'tack')!;
    expect(tack.signed).toBeTrue();
    expect(tack.signedAt).toBeTruthy();
    expect(signoffEntries(wf, 'tack').at(-1)?.action).toBe('Tack - Signed off');
    expect(wf.history.some(h => h.section === 'Sign-off' && h.action.includes('Signed off'))).toBeTrue();
  });

  it('defers tack: signing Fit with deferTack=yes skips regular Tack and activates Deferred Tack', () => {
    const job = weldingJob();
    service.signStage(job, 'pre-fit');
    store.update(job, wf => ({
      ...wf,
      stages: wf.stages.map(s => s.id === 'fit' ? { ...s, signoffInputs: { ...s.signoffInputs, deferTack: 'yes' } } : s),
    }));

    service.signStage(job, 'fit');

    const wf = store.workflowFor(job)();
    expect(wf.stages.find(s => s.id === 'tack')?.required).toBeFalse();
    expect(wf.stages.find(s => s.id === 'deferred-tack')?.required).toBeTrue();
    expect(activeStageId(wf.stages)).toBe('fitup-insp');
  });

  it('defers tack through the joint page: checkbox, sign, then leaving the page keeps it deferred', () => {
    const job = weldingJob();
    service.signStage(job, 'pre-fit');
    /* the joint page snapshots the workflow when it opens and discards unsigned edits when it's left */
    const opened = store.workflowFor(job)();
    const snapshot = { fabricationData: { ...opened.fabricationData }, stages: Object.fromEntries(opened.stages.map(s => [s.id, s])) };
    const fit = opened.stages.find(s => s.id === 'fit')!;
    service.updateStageSignoff(job, 'fit', { signoffInputs: { ...fit.signoffInputs, deferTack: 'yes' } }, { action: 'Fit - Defer Tack' });
    service.signStage(job, 'fit');
    store.update(job, wf => discardUnsignedEdits(wf, snapshot));

    const wf = store.workflowFor(job)();
    expect(wf.stages.find(s => s.id === 'tack')?.required).toBeFalse();
    expect(wf.stages.find(s => s.id === 'deferred-tack')?.required).toBeTrue();
    expect(activeStageId(wf.stages)).toBe('fitup-insp');
  });

  it('leaving the page after a route-back keeps the route-back (does not restore signed stages)', () => {
    const job = weldingJob();
    ['pre-fit', 'fit', 'tack'].forEach(id => service.signStage(job, id));
    const opened = store.workflowFor(job)();
    const snapshot = { fabricationData: { ...opened.fabricationData }, stages: Object.fromEntries(opened.stages.map(s => [s.id, s])) };
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === 'fitup-insp' ? { ...s, inputs: { ...s.inputs, result: 'unsat' } } : s) }));
    service.signStage(job, 'fitup-insp');
    store.update(job, wf => discardUnsignedEdits(wf, snapshot));

    expect(activeStageId(store.workflowFor(job)().stages)).toBe('fit');
  });

  it('seeded joints never sign a skipped step (Tack, Deferred Tack, Fit-Up Release); a few defer their Tack and some wait at Deferred Tack', () => {
    const deferring: string[] = [], waiting: string[] = [];
    for (const job of JOBS.filter(j => !j._fresh)) {
      const stages = seededWorkflow(job).stages;
      expect(stages.filter(s => s.signed && !s.required).map(s => s.id)).withContext(job.id).toEqual([]);
      if (stages.find(s => s.id === 'fit')?.signoffInputs['deferTack'] !== 'yes') continue;
      deferring.push(job.id);
      if (activeStageId(stages) === 'deferred-tack') waiting.push(job.id);
    }
    expect(deferring.length).toBeGreaterThan(waiting.length);
    expect(waiting.length).toBeGreaterThan(0);
  });

  it('leaving the page discards what was typed on an unsigned stage', () => {
    const job = weldingJob();
    const opened = store.workflowFor(job)();
    const snapshot = { fabricationData: { ...opened.fabricationData }, stages: Object.fromEntries(opened.stages.map(s => [s.id, s])) };
    service.updateStageSignoff(job, 'pre-fit', { signoffInputs: { comments: 'typed, never signed' } }, { action: 'x' });
    store.update(job, wf => discardUnsignedEdits(wf, snapshot));

    expect(store.workflowFor(job)().stages.find(s => s.id === 'pre-fit')?.signoffInputs['comments']).toBeUndefined();
  });

  it('activates Fit-Up Release when Fit-Up Insp signs without releasing to Welding', () => {
    const job = weldingJob();
    store.update(job, wf => ({
      ...wf,
      stages: wf.stages.map(s => s.id === 'fitup-insp' ? { ...s, inputs: { releaseToWelding: '' } } : s),
    }));

    service.signStage(job, 'fitup-insp');

    expect(store.workflowFor(job)().stages.find(s => s.id === 'fitup-release')?.required).toBeTrue();
  });

  it('NQC Fit-Up Insp UNSAT routes back to Fit: Fit onward comes up blank, records and Pre-Fit kept, fit-up data blanked', () => {
    const job = weldingJob({ nInd: '1' });   // N Ind 1: the NQC Fit-Up Insp row, shown as Fit-Up Insp
    const insp = 'nqc-fitup-insp';
    store.update(job, wf => ({ ...wf, fabricationData: { ...wf.fabricationData, specificLocation: 'Bay 3' } }));
    for (const id of ['pre-fit', 'fit', 'tack']) service.signStage(job, id);
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === insp ? { ...s, inputs: { ...s.inputs, result: 'unsat' } } : s) }));

    service.signStage(job, insp);

    const wf = store.workflowFor(job)();
    const stage = (id: string) => wf.stages.find(s => s.id === id)!;
    expect(stage('pre-fit').signed).toBeTrue();
    for (const id of ['fit', 'tack', insp]) {
      expect(stage(id).signed).withContext(id).toBeFalse();
      expect(signoffEntries(wf, id).at(-1)?.action).withContext(id).toMatch(/Signed off$/);
    }
    expect(stage(insp).outcome).toBeNull();
    expect(stage(insp).inputs['releaseToWelding']).toBe('yes');
    expect(wf.fabricationData['specificLocation']).toBe('');
    const entry = wf.history.find(h => h.section === 'Routing')!;
    expect(entry.action).toBe('Fit-Up Insp - Routed back to Fit');
    expect(entry.fabInputs?.some(i => i.value === 'Bay 3')).toBeTrue();
  });

  it('on an NDT reject, inserts a Repair stage right after the rejected NDT stage', () => {
    const job = weldingJob({ ndtRoot: 'UT' });   // NDT Root = UT pulls in the root-ndt-utrt stage
    store.update(job, wf => ({
      ...wf,
      stages: wf.stages.map(s => s.id === 'root-ndt-utrt' ? { ...s, inputs: { ...s.inputs, result: 'unsat' } } : s),
    }));

    service.signStage(job, 'root-ndt-utrt');

    const stages = store.workflowFor(job)().stages;
    const ndtIdx = stages.findIndex(s => s.id === 'root-ndt-utrt');
    expect(stages[ndtIdx + 1]?.id).toBe('repair');
  });

  describe('reject rules (Admin > Routing Settings)', () => {
    const straw = [{ when: all(is('self.weldColor', 'straw')), to: 'root-weld' }];
    afterEach(() => updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectRules: [] }));
    const failVt = (job: Job, weldColor: string) => {
      store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === 'root-ndt-vt5x'
        ? { ...s, inspectionType: 'vt', inputs: { ...s.inputs, result: 'unsat', weldColor } } : s) }));
      service.signStage(job, 'root-ndt-vt5x');
      return store.workflowFor(job)().stages;
    };

    it('a matching rule sends the UNSAT to its step instead of adding a Repair', () => {
      updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectRules: straw });
      const stages = failVt(weldingJob(), 'straw');
      expect(stages.some(s => s.id === 'repair')).toBeFalse();
      expect(activeStageId(stages)).toBe('root-weld');
    });

    it('no matching rule keeps the normal reject (Repair)', () => {
      updateStageTemplate('pipe', 'root-ndt-vt5x', { rejectRules: straw });
      const stages = failVt(weldingJob(), 'shiny-silver');
      expect(activeStageId(stages)).toBe('repair');
    });
  });

  describe('repeated repairs', () => {
    const patch = (job: Job, id: string, p: Partial<WorkflowStage>) =>
      store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === id ? { ...s, ...p, inputs: { ...s.inputs, ...p.inputs } } : s) }));
    const failNdt = (job: Job, id: string) => {
      const type = store.workflowFor(job)().stages.find(s => s.id === id)!.typeOptions?.[0]?.value ?? '';
      patch(job, id, { inputs: { result: 'unsat' }, inspectionType: type, signoffType: type }); service.signStage(job, id);
    };
    const signRepair = (job: Job, id: string, repairType: string) => {
      const st = store.workflowFor(job)().stages.find(s => s.id === id)!;
      patch(job, id, { inputs: { ...st.inputs, repairType } });
      service.signStage(job, id);
    };
    const ids = (job: Job) => store.workflowFor(job)().stages.map(s => s.id);
    const stage = (job: Job, id: string) => store.workflowFor(job)().stages.find(s => s.id === id)!;

    it('every NDT reject adds a new Repair, and earlier rounds stay signed', () => {
      const job = weldingJob({ ndtRoot: 'UT' });
      failNdt(job, 'root-ndt-utrt');
      signRepair(job, 'repair', 'grind');
      failNdt(job, 'root-ndt-utrt');

      expect(ids(job).filter(id => id.startsWith('repair'))).toEqual(['repair-2', 'repair']);
      expect(stage(job, 'repair-2').label).toBe('Repair 2');
      expect(stage(job, 'repair-2').signed).toBeFalse();
      expect(stage(job, 'repair').signed).toBeTrue();
    });

    describe('Routing panel', () => {
      /* the bar's labels from Root NDT up to Layer */
      const bar = (job: Job) => {
        const labels = routingPanelSteps(store.workflowFor(job)().stages).map(s => s.label);
        return labels.slice(labels.indexOf('Root NDT RT/UT'), labels.indexOf('Layer'));
      };

      it('shows one plain Repair while it is open, and none once Grind Only resolves it', () => {
        const job = weldingJob({ ndtRoot: 'UT' });
        failNdt(job, 'root-ndt-utrt');
        expect(bar(job)).toEqual(['Root NDT RT/UT', 'Repair']);
        signRepair(job, 'repair', 'grind');
        expect(bar(job)).toEqual(['Root NDT RT/UT']);
        failNdt(job, 'root-ndt-utrt');
        expect(bar(job)).toEqual(['Root NDT RT/UT', 'Repair']);
      });

      it('after a Weld Repair, Repair and Excavation NDT stay until Excavation NDT passes', () => {
        const job = weldingJob({ ndtRoot: 'UT' });
        failNdt(job, 'root-ndt-utrt');
        signRepair(job, 'repair', 'weld-repair');
        expect(bar(job)).toEqual(['Root NDT RT/UT', 'Repair', 'Excavation NDT']);
        failNdt(job, 'excavation-ndt');
        expect(bar(job)).toEqual(['Root NDT RT/UT', 'Repair']);
        signRepair(job, 'repair', 'weld-repair');
        patch(job, 'excavation-ndt', { inputs: { result: 'sat' } });
        service.signStage(job, 'excavation-ndt');
        expect(bar(job)).toEqual(['Root NDT RT/UT']);
      });
    });

    it("a later round's Weld Repair adds its own Excavation NDT, whose UNSAT goes back to that round's Repair", () => {
      const job = weldingJob({ ndtRoot: 'UT' });
      failNdt(job, 'root-ndt-utrt');
      signRepair(job, 'repair', 'grind');
      failNdt(job, 'root-ndt-utrt');
      signRepair(job, 'repair-2', 'weld-repair');

      const exc = stage(job, 'excavation-ndt-2');
      expect(exc.rejectToStage).toBe('own-repair');
      expect(ids(job).indexOf('excavation-ndt-2')).toBe(ids(job).indexOf('repair-2') + 1);

      failNdt(job, 'excavation-ndt-2');
      expect(stage(job, 'repair-2').signed).toBeFalse();
      expect(stage(job, 'repair-2').inputs['repairType']).toBeUndefined();
      expect(stage(job, 'repair-2').inputs['originStageId']).toBe('root-ndt-utrt');
      expect(stage(job, 'excavation-ndt-2').signed).toBeFalse();
      expect(ids(job).some(id => id === 'repair-3')).toBeFalse();

      /* Weld Repair again: the same Excavation NDT is required again */
      signRepair(job, 'repair-2', 'weld-repair');
      expect(stage(job, 'excavation-ndt-2').required).toBeTrue();
      expect(ids(job).filter(id => id.startsWith('excavation-ndt')).length).toBe(1);
    });

    it('Cut starts the joint over from Fit: nothing re-opened, records kept, Refit # up by one', () => {
      const job = weldingJob({ ndtRoot: 'UT' });
      for (const id of ['pre-fit', 'fit', 'tack', 'fitup-insp', 'root-weld']) service.signStage(job, id);
      failNdt(job, 'root-ndt-utrt');
      signRepair(job, 'repair', 'grind');
      failNdt(job, 'root-ndt-utrt');
      signRepair(job, 'repair-2', 'cut');

      for (const id of ['fit', 'tack', 'fitup-insp', 'root-weld', 'root-ndt-utrt']) {
        expect(stage(job, id).signed).withContext(id).toBeFalse();
      }
      for (const id of ['fit', 'tack', 'fitup-insp', 'root-weld', 'root-ndt-utrt']) {
        expect(signoffEntries(store.workflowFor(job)(), id).every(h => h.action.endsWith('Signed off'))).withContext(id).toBeTrue();
      }
      expect(signoffEntries(store.workflowFor(job)(), 'fit').length).toBe(1);   /* the first fit's sign-off stays in History */
      expect(stage(job, 'pre-fit').signed).toBeTrue();
      expect(stage(job, 'repair').signed).toBeTrue();
      expect(stage(job, 'repair-2').signed).toBeTrue();

      const wf = store.workflowFor(job)();
      expect(wf.refitNumber).toBe('01');
      expect(job.refitNumber).toBe('01');
      expect(wf.history.some(h => h.section === 'Refit' && h.to === 'Refit 01')).toBeTrue();
    });

    it('Cut resets fit-up data and keeps what it was on the Refit History entry', () => {
      const job = weldingJob({ ndtRoot: 'UT' });
      store.update(job, wf => ({ ...wf, fabricationData: { ...wf.fabricationData, specificLocation: 'Bay 3' } }));
      failNdt(job, 'root-ndt-utrt');
      signRepair(job, 'repair', 'cut');

      const wf = store.workflowFor(job)();
      expect(wf.fabricationData['specificLocation']).toBe('');
      const refit = wf.history.find(h => h.section === 'Refit')!;
      expect(refit.fabInputs?.some(i => i.value === 'Bay 3')).toBeTrue();
    });

    it('Repair # goes up with each repair', () => {
      const job = weldingJob({ ndtRoot: 'UT' });
      failNdt(job, 'root-ndt-utrt');
      expect(job.repairNumber).toBe('01');
      signRepair(job, 'repair', 'grind');
      failNdt(job, 'root-ndt-utrt');
      expect(job.repairNumber).toBe('02');
      expect(store.workflowFor(job)().repairNumber).toBe('02');
    });

    it('PT on austenitic material: Excavation NDT SAT goes back to that phase 5X/VT with 5X allowed', () => {
      const job = weldingJob({ ndtRoot: 'PT', materialType1: '12-SS304' });
      patch(job, 'root-ndt-mtpt', { inspectionType: 'pt' });
      failNdt(job, 'root-ndt-mtpt');
      signRepair(job, 'repair', 'weld-repair');
      patch(job, 'excavation-ndt', { inspectionType: '5x', signoffType: '5x', inputs: { result: 'sat' } });
      service.signStage(job, 'excavation-ndt');

      const vt = stage(job, 'root-ndt-vt5x');
      expect(vt.signed).toBeFalse();
      expect(vt.typeOptions?.map(o => o.value)).toEqual(['vt', '5x']);
      expect(vt.inspectionType).toBe('');
    });

    it('Grind Only on Layer goes back to the Layer NDT that failed', () => {
      const job = weldingJob({ ndtEach: 'MT' });
      failNdt(job, 'layer-ndt-mtpt');
      signRepair(job, 'repair', 'grind');
      const ndt = stage(job, 'layer-ndt-mtpt');
      expect(ndt.signed).toBeFalse();
      expect(ndt.outcome).toBeNull();
      expect(signoffEntries(store.workflowFor(job)(), 'layer-ndt-mtpt').at(-1)?.action).toMatch(/Signed off$/);
      expect(stage(job, 'repair').signed).toBeTrue();
      expect(store.workflowFor(job)().history.some(h => h.section === 'Routing' && h.to === ndt.label)).toBeTrue();
    });

    it('Deprogress undoes what the signoff triggered: an NDT UNSAT loses its Repair and Repair #', () => {
      const job = weldingJob({ ndtRoot: 'UT' });
      failNdt(job, 'root-ndt-utrt');
      expect(ids(job)).toContain('repair');
      TestBed.inject(RoutingService).deprogress(job, 'wrong result');
      expect(ids(job)).not.toContain('repair');
      expect(job.repairNumber).toBe('00');
      const ndt = stage(job, 'root-ndt-utrt');
      expect(ndt.signed).toBeFalse();
      expect(ndt.outcome).toBeNull();
      expect(signoffEntries(store.workflowFor(job)(), 'root-ndt-utrt').map(h => /Deprogressed/.test(h.action) ? 'deprogressed' : 'signed')).toEqual(['signed', 'deprogressed']);
    });

    it('Deprogress of a Cut brings back the earlier signoffs, fit-up data and Refit #; the Repair comes up blank', () => {
      const job = weldingJob({ ndtRoot: 'UT' });
      store.update(job, wf => ({ ...wf, fabricationData: { ...wf.fabricationData, specificLocation: 'Bay 3' } }));
      for (const id of ['fit', 'tack', 'fitup-insp', 'root-weld']) service.signStage(job, id);
      failNdt(job, 'root-ndt-utrt');
      signRepair(job, 'repair', 'cut');
      TestBed.inject(RoutingService).deprogress(job, 'not a cut');

      for (const id of ['fit', 'tack', 'fitup-insp', 'root-weld', 'root-ndt-utrt']) {
        expect(stage(job, id).signed).withContext(id).toBeTrue();
      }
      expect(stage(job, 'repair').signed).toBeFalse();
      expect(stage(job, 'repair').inputs['repairType']).toBeUndefined();
      expect(store.workflowFor(job)().fabricationData['specificLocation']).toBe('Bay 3');
      expect(job.refitNumber).toBe('00');
    });
  });

  describe('NDT steps follow the Joint Details NDT and RT values', () => {
    const ndtStages = (job: Job, phase: string) =>
      store.workflowFor(job)().stages.filter(s => s.id.startsWith(`${phase}-ndt-`));
    const summary = (job: Job, phase: string) =>
      ndtStages(job, phase).map(s => `${s.id}:${(s.typeOptions ?? []).map(o => o.value).join('/')}`);

    it('VT is always required: a VT value gives only the VT step, offering only VT', () => {
      expect(summary(weldingJob({ ndtEach: 'VT' }), 'layer')).toEqual(['layer-ndt-vt5x:vt']);
    });

    it('5X replaces VT', () => {
      const [st] = ndtStages(weldingJob({ ndtRoot: '5X' }), 'root');
      expect(st.typeOptions?.map(o => o.value)).toEqual(['5x']);
      expect(st.inspectionType).toBe('');
    });

    it('Layer MT requires only the MT/PT routing offering MT', () => {
      const job = weldingJob({ ndtEach: 'MT' });
      expect(summary(job, 'layer')).toEqual(['layer-ndt-mtpt:mt']);
      expect(ndtStages(job, 'layer')[0].inspectionType).toBe('');
    });

    it('MT/PT leaves the inspector to choose', () => {
      const job = weldingJob({ ndtFinal: 'MT/PT' });
      expect(summary(job, 'final')).toEqual(['final-ndt-vt5x:vt', 'final-ndt-mtpt:mt/pt']);
      expect(ndtStages(job, 'final')[1].inspectionType).toBe('');
    });

    it('UT adds the RT/UT step locked to UT', () => {
      expect(summary(weldingJob({ ndtRoot: 'UT' }), 'root')).toEqual(['root-ndt-vt5x:vt', 'root-ndt-utrt:ut']);
    });

    it('an RT degree adds the RT/UT step locked to RT; NA does not', () => {
      expect(summary(weldingJob({ ndtRoot: 'MT', rtRoot: '100' }), 'root'))
        .toEqual(['root-ndt-vt5x:vt', 'root-ndt-mtpt:mt', 'root-ndt-utrt:rt']);
      expect(summary(weldingJob({ ndtFinal: 'VT', rtFinal: 'NA' }), 'final')).toEqual(['final-ndt-vt5x:vt']);
    });

    it('the general NDT field no longer changes anything', () => {
      expect(summary(weldingJob({ ndt: 'VT + UT + MT', ndtRoot: 'VT' }), 'root')).toEqual(['root-ndt-vt5x:vt']);
    });
  });

  it('Records Review UNSAT is recorded but the joint stays in Records Review (its Reject routes to is itself)', () => {
    const job = weldingJob();
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === 'review-o04' ? { ...s, inputs: { ...s.inputs, result: 'unsat' } } : s) }));
    service.signStage(job, 'review-o04');
    const review = store.workflowFor(job)().stages.find(s => s.id === 'review-o04')!;
    expect(review.signed).toBeFalse();
    expect(signoffEntries(store.workflowFor(job)(), 'review-o04').at(-1)?.to).toBe('Rejected');
    expect(store.workflowFor(job)().stages.find(s => s.id === 'final-ndt-vt5x')?.signed).toBeFalse();
  });

  it('Records Review UNSAT follows its Reject routes to when that is another step', () => {
    const job = weldingJob();
    store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === 'review-o04'
      ? { ...s, inputs: { ...s.inputs, result: 'unsat' }, rejectToStage: 'final-ndt-vt5x' } : { ...s, signed: s.required, signedAt: s.required ? '2026-01-01T00:00:00Z' : null }) }));
    service.signStage(job, 'review-o04');
    const stages = store.workflowFor(job)().stages;
    expect(activeStageId(stages)).toBe('final-ndt-vt5x');
    expect(stages.find(s => s.id === 'review-o04')?.signed).toBeFalse();
  });

  describe('Then go to rules', () => {
    const setStage = (job: Job, id: string, patch: Partial<WorkflowStage>) =>
      store.update(job, wf => ({ ...wf, stages: wf.stages.map(s => s.id === id ? { ...s, ...patch, inputs: { ...s.inputs, ...patch.inputs } } : s) }));
    const stage = (job: Job, id: string) => store.workflowFor(job)().stages.find(s => s.id === id)!;
    /* a joint on Layer: every step before it signed */
    const layerJob = () => {
      const job = weldingJob({ ndtEach: 'VT' });
      store.update(job, wf => {
        const at = wf.stages.findIndex(s => s.id === 'root-layer');
        return { ...wf, stages: wf.stages.map((s, i) => i < at && s.required ? { ...s, signed: true, signedAt: '2026-01-01T00:00:00Z' } : s) };
      });
      return job;
    };

    it('Interim Layer is recorded, Layer stays unsigned and starts blank', () => {
      const job = weldingJob();
      setStage(job, 'root-layer', { ...typeValues('interim'), inputs: { actualPhMin: '50' } });
      service.signStage(job, 'root-layer');
      expect(stage(job, 'root-layer').signed).toBeFalse();
      expect(stage(job, 'root-layer').inputs['actualPhMin']).toBeUndefined();
      expect(signoffEntries(store.workflowFor(job)(), 'root-layer').at(-1)?.action).toBe('Interim Layer - Signed off');
    });

    it('Interim Layer with NDT Each set brings up Layer NDT, then the joint comes back to Layer blank', () => {
      const job = layerJob();
      setStage(job, 'root-layer', { ...typeValues('interim'), inputs: { actualPhMin: '50' } });
      service.signStage(job, 'root-layer');
      expect(stage(job, 'root-layer').signed).toBeTrue();
      expect(activeStageId(store.workflowFor(job)().stages)).toBe('layer-ndt-vt5x');
      setStage(job, 'layer-ndt-vt5x', { inputs: { result: 'sat' }, inspectionType: 'vt' });
      service.signStage(job, 'layer-ndt-vt5x');
      const wf = store.workflowFor(job)();
      expect(activeStageId(wf.stages)).toBe('root-layer');
      expect(stage(job, 'root-layer').inputs['actualPhMin']).toBeUndefined();
      expect(stage(job, 'root-layer').repeats ?? 0).toBe(0);
      expect(stage(job, 'layer-ndt-vt5x').signed).toBeFalse();
      expect(signoffEntries(wf, 'root-layer').at(-1)?.action).toBe('Interim Layer - Signed off');
    });

    it('Final Weld on Layer is the Final Weld signoff; with no Interim Layer before it the Layer dot goes away', () => {
      const job = layerJob();
      setStage(job, 'root-layer', { ...typeValues('final-weld'), inputs: { actualPhMin: '50' } });
      service.signStage(job, 'root-layer');
      const wf = store.workflowFor(job)();
      expect(stage(job, 'final-weld').signed).toBeTrue();
      expect(stage(job, 'final-weld').inputs['actualPhMin']).toBe('50');
      expect(stage(job, 'root-layer').required).toBeFalse();
      expect(stage(job, 'layer-ndt-vt5x').required).toBeFalse();
      expect(activeStageId(wf.stages)).toBe('final-ndt-vt5x');
      expect(signoffEntries(wf, 'final-weld').at(-1)?.action).toBe('Final Weld - Signed off');
      const bar = routingPanelSteps(wf.stages).map(b => wf.stages[b.stageIndex].id);
      expect(bar).not.toContain('root-layer');
      expect(bar).toContain('final-weld');
    });

    it('Final Weld on Layer after an Interim Layer shows Layer signed', () => {
      const job = layerJob();
      setStage(job, 'root-layer', { ...typeValues('interim') });
      service.signStage(job, 'root-layer');
      setStage(job, 'layer-ndt-vt5x', { inputs: { result: 'sat' }, inspectionType: 'vt' });
      service.signStage(job, 'layer-ndt-vt5x');
      setStage(job, 'root-layer', { ...typeValues('final-weld') });
      service.signStage(job, 'root-layer');
      const wf = store.workflowFor(job)();
      expect(stage(job, 'root-layer').signed).toBeTrue();
      expect(stage(job, 'final-weld').signed).toBeTrue();
      expect(stage(job, 'layer-ndt-vt5x').required).toBeFalse();
      expect(activeStageId(wf.stages)).toBe('final-ndt-vt5x');
      expect(routingPanelSteps(wf.stages).map(b => wf.stages[b.stageIndex].id)).toContain('root-layer');
    });

    it('Weld Build-Up is recorded, Fit stays the current routing and starts blank; signing as Fit moves on', () => {
      const job = weldingJob();
      service.signStage(job, 'pre-fit');
      setStage(job, 'fit', { ...typeValues('weld-buildup'), inputs: { joiningItemAffected: 'yes' } });
      service.signStage(job, 'fit');
      const wf = store.workflowFor(job)();
      expect(stage(job, 'fit').signed).toBeFalse();
      expect(stage(job, 'fit').inputs['joiningItemAffected']).toBeUndefined();
      expect(stage(job, 'fit').signoffType).toBe('fit');
      expect(activeStageId(wf.stages)).toBe('fit');
      expect(wf.stages.filter(s => s.id === 'fit').length).toBe(1);
      expect(signoffEntries(wf, 'fit').at(-1)?.action).toBe('Weld Build-Up - Signed off');

      setStage(job, 'fit', { ...typeValues('fit') });
      service.signStage(job, 'fit');
      expect(stage(job, 'fit').signed).toBeTrue();
      expect(activeStageId(store.workflowFor(job)().stages)).toBe('tack');
    });

    it('Deprogress undoes a self return and restores its count while Fit stays fresh', () => {
      const job = weldingJob();
      service.signStage(job, 'pre-fit');
      setStage(job, 'fit', { ...typeValues('weld-buildup') });
      store.update(job, wf => ({ ...wf, fabricationData: { ...wf.fabricationData, specificLocation: 'Bay 3' } }));
      service.signStage(job, 'fit');
      expect(stage(job, 'fit').repeats).toBe(1);
      expect(store.workflowFor(job)().history.some(h => h.section === 'Routing' && h.to === 'Fit')).toBeTrue();
      TestBed.inject(RoutingService).deprogress(job, 'wrong signoff');
      expect(stage(job, 'fit').repeats ?? 0).toBe(0);
      expect(stage(job, 'fit').signed).toBeFalse();
      expect(store.workflowFor(job)().fabricationData['specificLocation']).toBe('');
    });

    it('the preview names the matching Then go to rule and saves nothing', () => {
      const job = weldingJob();
      service.signStage(job, 'pre-fit');
      setStage(job, 'fit', { ...typeValues('weld-buildup') });
      const wf = store.workflowFor(job)();
      const before = JSON.stringify(wf);
      const preview = service.previewSignoff(wf, job, 'fit');
      expect(preview.target?.id).toBe('fit');
      expect(preview.reasons.join(' ')).toContain('Then go to rule');
      expect(preview.reasons.join(' ')).toContain('Weld Build-Up');
      expect(JSON.stringify(store.workflowFor(job)())).toBe(before);
    });

    it('removing the self-return rule completes the routing', () => {
      updateStageTemplate('pipe', 'fit', { thenRules: [] });
      const job = weldingJob();
      setStage(job, 'fit', { ...typeValues('weld-buildup') });
      service.signStage(job, 'fit');
      expect(stage(job, 'fit').signed).toBeTrue();
    });
  });

  it('signs a routing by Type permission and the routing persona: welders Weld Build-Up on Fit, fitters Fit', () => {
    const viewer = TestBed.inject(ViewerService);
    viewer.select('welder');
    expect(viewer.canSignRouting(routing('fit'), 'weld-buildup')).toBeTrue();
    expect(viewer.canSignRouting(routing('fit'), 'fit')).toBeFalse();
    viewer.select('fitter');
    expect(viewer.canSignRouting(routing('fit'), 'fit')).toBeTrue();
    expect(viewer.canSignRouting(routing('fit'), 'weld-buildup')).toBeFalse();
    /* the persona comes from the routing on the joint: without Welding there, welders can't sign it */
    viewer.select('welder');
    expect(viewer.canSignRouting({ jointType: 'pipe', id: 'fit', role: 'Fitting' }, 'weld-buildup')).toBeFalse();
  });

  it('lists Excavation NDT separately and leaves Sold unsigned', () => {
    const viewer = TestBed.inject(ViewerService);
    const labels = permissionsIn('Signoff Types').map(permission => permission.label);
    expect(labels).toContain('Sign Excavation NDT');
    expect(labels).not.toContain('Sign Sold');
    expect(service.signStage(weldingJob(), 'sold')).toBeFalse();

    viewer.select('inspector');
    expect(viewer.canSignRouting(routing('excavation-ndt'), 'pt')).toBeTrue();
    expect(viewer.canSignRouting(routing('nqc-excavation-ndt-2'), '5x')).toBeFalse();
    viewer.select('foreman');
    expect(viewer.canSignRouting(routing('excavation-ndt'), 'pt')).toBeFalse();
  });

  it('keeps group administration separate from other admin tables', () => {
    const viewer = TestBed.inject(ViewerService);
    const groups = TestBed.inject(GroupsStore);
    const fitting = groups.groups().find(group => group.id === FITTING_GROUP_ID)!;
    viewer.select('fitter');

    groups.save({ ...fitting, allowed: [MAINTAIN_ADMIN_TABLES_PERMISSION] });
    expect(viewer.canMaintainAdminTables()).toBeTrue();
    expect(viewer.canManageGroups()).toBeFalse();

    groups.save({ ...fitting, allowed: [MANAGE_GROUPS_PERMISSION] });
    expect(viewer.canManageGroups()).toBeTrue();
    expect(viewer.canMaintainAdminTables()).toBeFalse();
  });

  it('protects the built-in Administrators group and its Groups grant', () => {
    const groups = TestBed.inject(GroupsStore);
    const administrators = groups.groups().find(group => group.id === ADMINISTRATORS_GROUP_ID)!;
    groups.save({ ...administrators, allowed: [] });
    groups.remove(ADMINISTRATORS_GROUP_ID);
    expect(groups.groups().find(group => group.id === ADMINISTRATORS_GROUP_ID)?.allowed)
      .toContain(MANAGE_GROUPS_PERMISSION);
  });

  it('grants each inspector their inspection routings and shared record access', () => {
    const viewer = TestBed.inject(ViewerService);
    for (const [person, ownPrefix, otherPrefix] of [
      ['inspector', '', 'nqc-'], ['nqc-inspector', 'nqc-', ''],
    ]) {
      viewer.select(person);
      expect(viewer.canSearch()).toBeTrue();
      expect(viewer.canViewJoint()).toBeTrue();
      expect(viewer.canViewJointHistory()).toBeTrue();
      expect(viewer.canViewHistoryPage()).toBeTrue();
      expect(viewer.canEditFabrication('pipe')).toBeTrue();
      expect(viewer.canAccessAdmin()).toBeFalse();
      expect(viewer.canEditReferences('pipe')).toBeFalse();
      expect(viewer.canSignRouting(routing('repair'), 'repair')).toBeFalse();
      expect(viewer.canSignRouting(routing('pre-fit'), 'pre-fit')).toBe(person === 'nqc-inspector');

      for (const [id, type] of [
        ['fitup-insp', 'fitup-insp'], ['root-ndt-vt5x', 'vt'], ['layer-ndt-mtpt', 'mt'],
        ['final-ndt-utrt', 'rt'], ['excavation-ndt-2', '5x'],
      ]) {
        expect(viewer.canSignRouting(routing(ownPrefix + id), type)).toBeTrue();
        expect(viewer.canSignRouting(routing(otherPrefix + id), type)).toBeFalse();
      }
    }
  });

  it('grants Records reviewers their own review and read access', () => {
    const viewer = TestBed.inject(ViewerService);
    for (const [person, ownReview, otherReview] of [
      ['o63', 'review-o63', 'review-o04'], ['o04', 'review-o04', 'review-o63'],
    ]) {
      viewer.select(person);
      expect(viewer.canSearch()).toBeTrue();
      expect(viewer.canViewJoint()).toBeTrue();
      expect(viewer.canViewJointHistory()).toBeTrue();
      expect(viewer.canViewHistoryPage()).toBeTrue();
      expect(viewer.canEditFabrication('pipe')).toBeFalse();
      expect(viewer.canAccessAdmin()).toBeFalse();
      expect(viewer.canEditReferences('pipe')).toBeFalse();
      expect(viewer.canSignRouting(routing(otherReview), otherReview)).toBeFalse();
      expect(viewer.canSignRouting(routing('repair'), 'repair')).toBeFalse();
      expect(viewer.canSignRouting(routing(ownReview), ownReview)).toBeTrue();
    }
  });

  it('limits Foreman signoffs to regular Fit-Up Insp, Fit-Up Release and Repair', () => {
    const viewer = TestBed.inject(ViewerService);
    viewer.select('foreman');
    expect(viewer.canManageMakeup()).toBeTrue();
    expect(viewer.canSearch()).toBeTrue();
    expect(viewer.canViewJoint()).toBeTrue();
    expect(viewer.canViewJointHistory()).toBeTrue();
    expect(viewer.canViewHistoryPage()).toBeTrue();
    expect(viewer.canAccessAdmin()).toBeFalse();
    expect(viewer.canEditReferences('pipe')).toBeFalse();
    expect(viewer.canSignRouting(routing('repair-2'), 'repair')).toBeTrue();
    expect(viewer.canSignRouting(routing('root-weld'), 'root')).toBeFalse();

    const regular = weldingJob();
    const nqc = weldingJob({ id: 'foreman-nqc', nInd: '1' });
    expect(service.signStage(regular, 'fitup-insp')).toBeTrue();
    expect(service.signStage(nqc, 'nqc-fitup-insp')).toBeFalse();
    expect(store.workflowFor(nqc)().stages.find(s => s.id === 'nqc-fitup-insp')?.signed).toBeFalse();
    service.releaseFitUp(regular);
    expect(store.workflowFor(regular)().stages.find(s => s.id === 'fitup-release')?.signed).toBeTrue();
  });

  it('attributes Makeup signoffs and release to the delegate and preserves them after revocation', () => {
    const viewer = TestBed.inject(ViewerService);
    const makeup = TestBed.inject(MakeupService);
    const job = weldingJob();
    const today = makeupDate();
    saveMakeupStatuses([]);
    try {
      viewer.select('fitter');
      expect(makeup.addMakeupStatus('E10238', today, today).ok).toBeFalse();
      viewer.select('foreman');
      expect(makeup.addMakeupStatus('E20411', today, today).ok).toBeFalse();
      expect(makeup.addMakeupStatus('E10238', today, '2026-02-31').ok).toBeFalse();
      const added = makeup.addMakeupStatus('E10238', today, today);
      if (!added.ok) throw new Error(added.error);
      const id = added.data.id;

      viewer.select('E10238');
      expect(service.signStage(job, 'fitup-insp')).toBeFalse();
      viewer.selectActingStatus(id);
      expect(viewer.canManageMakeup()).toBeFalse();
      expect(viewer.canSignRouting(routing('fit'), 'fit')).toBeFalse();
      expect(viewer.canSignRouting(routing('nqc-fitup-insp'), 'fitup-insp')).toBeFalse();
      expect(viewer.roles()).toContain('Foreman');
      expect(service.signStage(job, 'fitup-insp')).toBeTrue();
      expect(service.releaseFitUp(job)).toBeTrue();
      const attribution = {
        signerId: 'E10238', signerName: 'Riley Chen', foremanId: 'foreman', foremanName: 'Morgan', makeupStatusId: id,
      };
      expect(store.workflowFor(job)().stages.find(stage => stage.id === 'fitup-release')?.attribution).toEqual(attribution);

      viewer.select('foreman');
      expect(makeup.removeMakeupStatus(id).ok).toBeTrue();
      viewer.select('E10238');
      viewer.selectActingStatus(id);
      expect(viewer.actingStatus()).toBeUndefined();
      expect(service.releaseFitUp(job)).toBeFalse();
      expect(signoffEntries(store.workflowFor(job)(), 'fitup-insp').at(-1)?.attribution).toEqual(attribution);
      expect(store.workflowFor(job)().history.find(entry => entry.section === 'Release')?.attribution).toEqual(attribution);
    } finally {
      saveMakeupStatuses([]);
    }
  });

  it('releaseFitUp follows the Fit-Up Release Persona on Admin > Routing Settings, not the Foreman name', () => {
    const viewer = TestBed.inject(ViewerService);
    const groups = TestBed.inject(GroupsStore);
    const fitting = groups.groups().find(group => group.id === FITTING_GROUP_ID)!;
    groups.save({ ...fitting, allowed: [...fitting.allowed, jointPermission('pipe', signoffPermission('fitup-release'))] });
    updateStageTemplate('pipe', 'fitup-release', { persona: 'Fitting' });
    try {
      const job = weldingJob();
      viewer.select('foreman');
      expect(service.releaseFitUp(job)).toBeFalse();
      viewer.select('fitter');
      expect(service.releaseFitUp(job)).toBeTrue();
      expect(store.workflowFor(job)().stages.find(s => s.id === 'fitup-release')?.signed).toBeTrue();
    } finally {
      updateStageTemplate('pipe', 'fitup-release', { persona: 'Foreman' });
    }
  });

  it('releaseFitUp signs the Fit-Up Release stage and logs a Release entry', () => {
    const job = weldingJob();
    service.releaseFitUp(job);
    const wf = store.workflowFor(job)();
    const release = wf.stages.find(s => s.id === 'fitup-release')!;
    expect(release.signed).toBeTrue();
    expect(wf.history.some(h => h.section === 'Release')).toBeTrue();
  });
});
