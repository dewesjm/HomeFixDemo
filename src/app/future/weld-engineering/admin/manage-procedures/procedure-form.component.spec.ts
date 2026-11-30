import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';

import { ProcedureFormComponent } from './procedure-form.component';
import { procedures, getProcedure } from '../../../../data/procedures';
import { STORAGE } from '../../../../data/storage-keys';
import { ToastService } from '../../../../shared/toast.service';
import { procedureSections, SEEDED_SECTION_IDS } from '../../procedure-sections';
import { addSection, addField } from '../../procedure-service/section-service';
import { keepProcedureStores, testProcedure, fakeRouter, fakeRoute } from '../../testing/procedure-test-state';

describe('Procedure form', () => {
  keepProcedureStores();
  let router: jasmine.SpyObj<Router>;
  let toast: ToastService;

  const open = (gwp?: string, wtn?: string, query: Record<string, string> = {}) => {
    router = fakeRouter();
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: router }, { provide: ActivatedRoute, useValue: fakeRoute(gwp, wtn, query) }],
    });
    toast = TestBed.inject(ToastService);
    const form = TestBed.runInInjectionContext(() => new ProcedureFormComponent());
    form.ngOnInit();
    return form;
  };

  const lastToast = () => toast.messages().at(-1)!;
  const saved = (gwp: string, wtn: string) =>
    (JSON.parse(localStorage.getItem(STORAGE.procedures)!) as { gwp: string; wtn: string }[]).find(p => p.gwp === gwp && p.wtn === wtn);

  beforeEach(() => procedures.set([
    testProcedure('GWP-A', { wtn: '01.1-1', extraFields: { baseMetal1Type: '02-CS', baseMetal2Type: '02-CS', phMin: '100' } }),
    testProcedure('GWP-B', { status: 'active', wtn: '02.2-1', revision: '3' }),
  ]));

  describe('copy of a WTN', () => {
    it('starts as a new Draft at revision 0, with the WTN blank and no revision record', () => {
      const form = open(undefined, undefined, { copyGwp: 'GWP-B', copyWtn: '02.2-1' });
      expect(form.isEdit()).toBeFalse();
      expect(form.copiedFrom()).toBe('GWP GWP-B / WTN 02.2-1');
      expect(form.form).toEqual(jasmine.objectContaining({ gwp: 'GWP-B', wtn: '', status: 'draft', revision: '0', revisionHistory: [] }));
    });

    it('saves the copied values under the new WTN and leaves the original', () => {
      const fromA = open(undefined, undefined, { copyGwp: 'GWP-A', copyWtn: '01.1-1' });
      expect(fromA.form.extraFields['phMin']).toBe('100');
      fromA.form.wtn = '01.1-2';
      fromA.save();
      expect(getProcedure('GWP-A', '01.1-2')!.extraFields['phMin']).toBe('100');
      expect(getProcedure('GWP-A', '01.1-1')).toBeDefined();
    });
  });

  describe('new procedure', () => {
    it('starts with every section ticked and an entry for every field', () => {
      const form = open();
      expect(form.isEdit()).toBeFalse();
      expect(form.form.sectionIds).toEqual(procedureSections().map(s => s.id));
      expect(form.form.extraFields['fillerMetalTypes']).toEqual([]);
      expect(form.form.extraFields['override']).toEqual({ phMin: '', phMax: '', ipMin: '', ipMax: '', note: '' });
    });

    it('creates the procedure, keeping only filled-in values, and returns to the list', () => {
      const form = open();
      Object.assign(form.form, { title: 'New', gwp: 'GWP-NEW', wtn: '09.9-1' });
      form.form.extraFields['phMin'] = ' nc ';
      form.togglePick('fillerMetalTypes', 'mil-70s-3');
      form.save();

      const created = getProcedure('GWP-NEW', '09.9-1')!;
      expect(created.extraFields).toEqual({ phMin: 'NC', fillerMetalTypes: ['mil-70s-3'] });
      expect(saved('GWP-NEW', '09.9-1')).toBeDefined();
      expect(lastToast()).toEqual(jasmine.objectContaining({ summary: 'Created', detail: 'GWP GWP-NEW / WTN 09.9-1 created' }));
      expect(router.navigate).toHaveBeenCalledWith(['/weld-engineering/admin']);
    });

    it('blocks a missing GWP/WTN or a GWP/WTN pair already used', () => {
      const form = open();
      form.save();
      expect(lastToast().detail).toBe('GWP and WTN are required');

      Object.assign(form.form, { gwp: 'GWP-A', wtn: '01.1-1' });
      form.save();
      expect(lastToast().summary).toBe('Duplicate GWP/WTN');

      expect(procedures().length).toBe(2);
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('blocks a base metal pair that differs from another WTN under the same GWP', () => {
      const form = open();
      Object.assign(form.form, { gwp: 'GWP-A', wtn: '01.1-2' });
      form.form.extraFields['baseMetal1Type'] = '04-AS';
      form.form.extraFields['baseMetal2Type'] = '04-AS';
      form.save();
      expect(lastToast().summary).toBe('Base metal mismatch');
      expect(getProcedure('GWP-A', '01.1-2')).toBeUndefined();
    });

    it('requires required fields only in ticked sections, and checks limits are numbers or NC', () => {
      addSection('Cleaning');
      const cleaning = procedureSections().at(-1)!;
      addField(cleaning.id, { label: 'Solvent', type: 'text', required: true, options: [] });
      const form = open();
      Object.assign(form.form, { gwp: 'GWP-REQ', wtn: '05.5-1' });

      form.save();
      expect(lastToast().detail).toBe('Solvent is required.');

      form.toggleSection(cleaning.id);
      form.form.extraFields['phMin'] = 'warm';
      form.save();
      expect(lastToast().detail).toBe('PH Min must be a number or NC.');

      form.form.extraFields['phMin'] = '150';
      form.save();
      expect(getProcedure('GWP-REQ', '05.5-1')!.sectionIds).not.toContain(cleaning.id);
    });
  });

  describe('editing', () => {
    it('goes back to the list for an unknown GWP/WTN', () => {
      open('GWP-A', 'NOPE');
      expect(router.navigate).toHaveBeenCalledWith(['/weld-engineering/admin']);
    });

    it('edits a copy: nothing changes until Save, and Cancel leaves the procedure as it was', () => {
      const form = open('GWP-A', '01.1-1');
      expect(form.isEdit()).toBeTrue();
      form.form.title = 'Changed';
      form.addListItem('rules', '  Keep it clean  ');
      form.toggleSection('sec-base-metal');
      expect(getProcedure('GWP-A', '01.1-1')!.title).toBe('Test procedure');
      expect(getProcedure('GWP-A', '01.1-1')!.rules).toEqual([]);
      expect(getProcedure('GWP-A', '01.1-1')!.sectionIds).toEqual([...SEEDED_SECTION_IDS]);

      form.cancel();
      expect(router.navigate).toHaveBeenCalledWith(['/weld-engineering/admin']);
      expect(getProcedure('GWP-A', '01.1-1')!.title).toBe('Test procedure');
    });

    it('saves an edit; unticking a section hides its values but keeps them', () => {
      const form = open('GWP-A', '01.1-1');
      form.form.title = 'Changed';
      form.addListItem('rules', 'Rule A');
      form.addListItem('rules', '   ');
      form.addListItem('conditions', 'Cond A');
      form.removeListItem('conditions', 0);
      form.toggleSection('sec-preheat-interpass');
      form.save();

      const p = getProcedure('GWP-A', '01.1-1')!;
      expect(p.title).toBe('Changed');
      expect(p.rules).toEqual(['Rule A']);
      expect(p.conditions).toEqual([]);
      expect(p.sectionIds).not.toContain('sec-preheat-interpass');
      expect(p.extraFields['phMin']).toBe('100');
      expect(p.revisionHistory).toEqual([]);
      expect(lastToast().summary).toBe('Updated');
    });

    it('can change the GWP and WTN of the procedure being edited, but not onto another procedure', () => {
      const form = open('GWP-A', '01.1-1');
      Object.assign(form.form, { gwp: 'GWP-B', wtn: '02.2-1' });
      form.save();
      expect(lastToast().summary).toBe('Duplicate GWP/WTN');

      form.form.wtn = '01.1-9';
      form.form.gwp = 'GWP-A';
      form.save();
      expect(getProcedure('GWP-A', '01.1-1')).toBeUndefined();
      expect(getProcedure('GWP-A', '01.1-9')!.extraFields['phMin']).toBe('100');
      expect(procedures().length).toBe(2);
    });

    it('needs a revision note to change an Active procedure, and records it in the revision history', () => {
      const form = open('GWP-B', '02.2-1');
      form.form.title = 'Changed';
      form.save();
      expect(lastToast().summary).toBe('Revision note required');
      expect(getProcedure('GWP-B', '02.2-1')!.title).toBe('Test procedure');

      form.revisionNote = '  Raised preheat  ';
      form.save();
      const p = getProcedure('GWP-B', '02.2-1')!;
      expect(p.title).toBe('Changed');
      expect(p.revisionHistory.length).toBe(1);
      expect(p.revisionHistory[0]).toEqual(jasmine.objectContaining({ revision: '3', note: 'Raised preheat', by: 'User' }));
    });
  });
});
