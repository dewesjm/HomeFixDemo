import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { ProcedureLookupComponent } from './procedure-lookup.component';
import { procedures } from '../../../data/procedures';
import { addField, renameField } from '../procedure-service/section-service';
import { ConfirmService } from '../../../shared/confirm.service';
import { STORAGE } from '../../../data/storage-keys';
import type { Condition } from '../../../shared/filter-engine';
import { keepProcedureStores, testProcedure, fakeRouter } from '../testing/procedure-test-state';

const steel = testProcedure('LK-1', {
  title: 'Steel pipe', status: 'active', wtn: '01.1-1', effectiveDate: '2026-01-15',
  extraFields: {
    baseMetal1Type: '02-CS', baseMetal2Type: '02-CS', fillerMetalTypes: ['mil-70s-3', 'mil-70s-6'],
    grooveAngle: 45, amperageRange: { min: 90, max: 180 }, requiredQuals: { op: 'all', items: ['WELD412'] },
    travelSpeeds: { rows: [{ pass: 'Root', speed: { min: 3, max: 6 } }] },
  },
});
const alloy = testProcedure('LK-2', {
  title: 'Alloy plate', status: 'draft', wtn: '02.2-1', weldProcess: 'FCAW', effectiveDate: '2026-03-01',
  extraFields: {
    baseMetal1Type: '04-AS', baseMetal2Type: '04-AS', fillerMetalTypes: ['mil-80s-50'],
    grooveAngle: 70, amperageRange: { min: 200, max: 260 }, requiredQuals: { op: 'any', items: ['WELD427', 'WELD403'] },
  },
});
/* has base metal values saved but its Base Metal section unticked */
const hidden = testProcedure('LK-3', {
  title: 'No base metal section', wtn: '03.3-1',
  extraFields: { baseMetal1Type: '02-CS' },
  sectionIds: [],
});

describe('Procedure Lookup', () => {
  keepProcedureStores();
  let router: jasmine.SpyObj<Router>;
  let page: ProcedureLookupComponent;

  beforeEach(() => {
    procedures.set([steel, alloy, hidden]);
    sessionStorage.removeItem(STORAGE.procedureLookupState);
    router = fakeRouter();
    TestBed.configureTestingModule({ providers: [{ provide: ConfirmService, useValue: {} }] });
    page = TestBed.runInInjectionContext(() => new ProcedureLookupComponent(router));
    TestBed.flushEffects();
  });

  /* the rows searchProcedures answered for the table's current search, filters and sort */
  const ids = () => {
    TestBed.flushEffects();
    return page.table.sorted().map(r => r.gwp);
  };

  it('lists every procedure with its section values, blank when the section is not ticked', () => {
    expect(ids()).toEqual(['LK-1', 'LK-2', 'LK-3']);
    const row = (gwp: string) => page.table.rows().find(r => r.gwp === gwp)!;
    expect(row('LK-2').status).toBe('draft');
    expect(row('LK-1').baseMetal1Type).toBe('02-CS');
    expect(row('LK-1').fillerMetalTypes).toEqual(['mil-70s-3', 'mil-70s-6']);
    expect(row('LK-3').baseMetal1Type).toBe('');
    expect(row('LK-3').fillerMetalTypes).toEqual([]);
  });

  it('searches by title, WTN or GWP and shows nothing when none match', () => {
    page.table.setGlobalFilter('alloy');
    expect(ids()).toEqual(['LK-2']);
    page.table.setGlobalFilter('03.3-1');
    expect(ids()).toEqual(['LK-3']);
    page.table.setGlobalFilter('no such procedure');
    expect(ids()).toEqual([]);
  });

  it('filters status and process by the values picked', () => {
    page.table.setColumnFilter('status', ['active']);
    expect(ids()).toEqual(['LK-1']);
    page.table.clearFilters();
    page.table.setColumnFilter('weldProcess', ['FCAW']);
    expect(ids()).toEqual(['LK-2']);
  });

  it('matches a filler type filter when any of the procedure\'s filler types is picked', () => {
    page.table.setColumnFilter('fillerMetalTypes', ['mil-70s-6']);
    expect(ids()).toEqual(['LK-1']);
    page.table.setColumnFilter('fillerMetalTypes', ['mil-70s-6', 'mil-80s-50']);
    expect(ids()).toEqual(['LK-1', 'LK-2']);
  });

  it('filters Effective Date by the date as shown or as stored', () => {
    page.table.setColumnFilter('effectiveDate', '2026-03-01');
    expect(ids()).toEqual(['LK-2']);
    page.table.setColumnFilter('effectiveDate', '03/01/2026');
    expect(ids()).toEqual(['LK-2']);
    page.table.setColumnFilter('effectiveDate', '2026');
    expect(ids()).toEqual(['LK-1', 'LK-2', 'LK-3']);
  });

  it('sorts through the service, either way', () => {
    page.table.toggleSort('title');
    expect(ids()).toEqual(['LK-2', 'LK-3', 'LK-1']);
    page.table.toggleSort('title');
    expect(ids()).toEqual(['LK-1', 'LK-3', 'LK-2']);
  });

  it('shows a procedure added or changed elsewhere straight away', () => {
    procedures.update(list => list.map(p => p.gwp === 'LK-1' ? { ...p, title: 'Renamed' } : p));
    page.table.setGlobalFilter('renamed');
    expect(ids()).toEqual(['LK-1']);
  });

  it('shows filler types by their labels', () => {
    const row = page.table.rows().find(r => r.gwp === 'LK-1')!;
    expect(page.cellText(row, page.search.field('fillerMetalTypes')!)).toBe('MIL-70S-3, MIL-70S-6');
  });

  it('takes column headings from the field definitions, so a renamed field shows its new name', () => {
    expect(page.search.field('baseMetal1Type')!.label).toBe('Base Metal 1 Type');
    renameField('baseMetal1Type', 'Material A');
    expect(page.search.field('baseMetal1Type')!.label).toBe('Material A');
  });

  describe('filter bar conditions on any field', () => {
    const cond = (c: Partial<Condition>): Condition => ({ op: 'is', value: '', to: '', values: [], ...c });
    const filter = (key: string, ...conds: Partial<Condition>[]) => page.search.setValues({ [key]: conds.map(cond) });

    it('a number field: between and greater than', () => {
      filter('grooveAngle', { op: 'between', value: '40', to: '60' });
      expect(ids()).toEqual(['LK-1']);
      filter('grooveAngle', { op: 'gt', value: '60' });
      expect(ids()).toEqual(['LK-2']);
    });

    it('a Min / Max range: includes a number', () => {
      filter('amperageRange', { op: 'includes', value: '150' });
      expect(ids()).toEqual(['LK-1']);
      filter('amperageRange', { op: 'includes', value: '190' });
      expect(ids()).toEqual([]);
    });

    it('Welder Qualifications: requires a qual, nested in any / all', () => {
      filter('requiredQuals', { op: 'is', values: ['WELD403'] });
      expect(ids()).toEqual(['LK-2']);
      filter('requiredQuals', { op: 'blank' });
      expect(ids()).toEqual(['LK-3']);
    });

    it('a grid as text: any cell', () => {
      filter('travelSpeeds', { op: 'contains', value: 'root' });
      expect(ids()).toEqual(['LK-1']);
    });

    it('a field added in Admin > Procedure Sections can be searched and shown', () => {
      const added = addField('sec-gas', { label: 'Purge Time', type: 'number', required: false, options: [] });
      if (!added.ok) return fail(added.error);
      const key = added.data.field.key;
      procedures.update(list => list.map(p => p.gwp === 'LK-2' ? { ...p, extraFields: { ...p.extraFields, [key]: 12 } } : p));
      expect(page.search.field(key)!.kind).toBe('number');
      filter(key, { op: 'gt', value: '10' });
      expect(ids()).toEqual(['LK-2']);
      page.search.columnKeys.set(['gwp', key]);
      const row = (TestBed.flushEffects(), page.table.rows()[0]);
      expect(page.cellText(row, page.search.field(key)!)).toBe('12');
    });

    it('chips say what each field matches, and Clear all empties the bar', () => {
      page.search.filterKeys.set(['amperageRange', 'requiredQuals']);
      page.search.setValues({ amperageRange: [cond({ op: 'includes', value: '150' })], requiredQuals: [cond({ values: ['WELD412'] })] });
      expect(page.search.activeChips().map(c => c.label)).toEqual(['Amperage (A): includes 150', 'Welder Qualifications: requires WELD412']);
      page.search.clear();
      expect(ids()).toEqual(['LK-1', 'LK-2', 'LK-3']);
    });
  });

  it('opens a procedure\'s detail page', () => {
    page.openProcedure(page.table.rows().find(r => r.gwp === 'LK-2')!);
    expect(router.navigate).toHaveBeenCalledWith(['/weld-engineering/procedures', 'LK-2', '02.2-1']);
  });
});
