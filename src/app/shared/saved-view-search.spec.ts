import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { SavedViewSearch, SavedView, SearchLayout, STANDARD_VIEW } from './saved-view-search';
import { TableState } from './table-state';
import { ConfirmService } from './confirm.service';
import { MatchField, newCondition } from './filter-engine';

const FIELDS: MatchField[] = [
  { key: 'hull', label: 'Hull', kind: 'list' },
  { key: 'drawing', label: 'Drawing', kind: 'text' },
  { key: 'joint', label: 'Joint', kind: 'text' },
];

const standard = (): SearchLayout => ({
  filterKeys: [], values: {}, columnKeys: ['hull', 'drawing'], columnFilters: {}, globalFilter: '', sortField: null, sortOrder: 1,
});

describe('SavedViewSearch', () => {
  let stored: SavedView<SearchLayout>[];
  let storedDefault: string;
  let confirmAccept: () => void;
  let applied: { layout: SearchLayout; standard: boolean }[];
  let table: TableState<Record<string, unknown>>;
  let fields: MatchField[];

  const make = () => TestBed.runInInjectionContext(() => new SavedViewSearch<MatchField>({
    table, fields: () => fields, standardLayout: standard,
    loadViews: () => stored, saveViews: v => { stored = v; },
    loadDefault: () => storedDefault, saveDefault: n => { storedDefault = n; },
    confirm: { confirm: (o: { accept: () => void }) => { confirmAccept = o.accept; } } as unknown as ConfirmService,
    adaptDialog: signal(undefined),
    onApply: (layout, isStandard) => applied.push({ layout, standard: isStandard }),
  }));

  beforeEach(() => {
    stored = [];
    storedDefault = '';
    applied = [];
    fields = FIELDS;
    table = new TableState<Record<string, unknown>>();
    TestBed.configureTestingModule({});
  });

  it('opens on Standard with no default, and tells the page it applied Standard', () => {
    const s = make();
    s.openDefault();
    expect(s.selectedView()).toBe(STANDARD_VIEW);
    expect(s.columnKeys()).toEqual(['hull', 'drawing']);
    expect(applied.at(-1)?.standard).toBeTrue();
    expect(s.isDefault(STANDARD_VIEW)).toBeTrue();
    expect(s.defaultMenuLabel()).toBe('');
  });

  it('saves a view with the table\'s search and sort, and picking it brings them back', () => {
    const s = make();
    s.openDefault();
    s.columnKeys.set(['joint', 'hull']);
    table.setGlobalFilter('abc');
    table.sortField.set('joint');
    s.viewName.set('Mine');
    s.saveCurrentView();
    expect(stored.map(v => v.name)).toEqual(['Mine']);
    expect(s.selectedView()).toBe('Mine');

    s.pickView(STANDARD_VIEW);
    expect(table.globalFilter()).toBe('');
    s.pickView('Mine');
    expect(s.columnKeys()).toEqual(['joint', 'hull']);
    expect(table.globalFilter()).toBe('abc');
    expect(table.sortField()).toBe('joint');
    expect(applied.at(-1)?.standard).toBeFalse();
  });

  it('will not save over Standard', () => {
    const s = make();
    s.viewName.set(' standard ');
    expect(s.canSaveView()).toBeFalse();
  });

  it('a new visit opens on the browser\'s default view; deleting it goes back to Standard', () => {
    stored = [{ ...standard(), name: 'Mine', columnKeys: ['joint'] }];
    storedDefault = 'Mine';
    const s = make();
    s.openDefault();
    expect(s.selectedView()).toBe('Mine');
    expect(s.columnKeys()).toEqual(['joint']);
    expect(s.defaultMenuLabel()).toBe('Stop using as my default');

    s.deleteView('Mine');
    confirmAccept();
    expect(stored).toEqual([]);
    expect(storedDefault).toBe('');
    expect(s.selectedView()).toBe(STANDARD_VIEW);
  });

  it('ignores a stored default that is no longer a saved view', () => {
    storedDefault = 'Gone';
    const s = make();
    expect(s.defaultView()).toBe('');
  });

  it('drops fields that are no longer defined, with their values, header filters and sort', () => {
    stored = [{
      name: 'Old', filterKeys: ['hull', 'gone'], values: { hull: [newCondition('list')], gone: [newCondition('text')] },
      columnKeys: ['gone', 'drawing'], columnFilters: { gone: 'x', drawing: 'D' }, globalFilter: '', sortField: 'gone', sortOrder: 1,
    }];
    const s = make();
    s.pickView('Old');
    expect(s.filterKeys()).toEqual(['hull']);
    expect(Object.keys(s.values())).toEqual(['hull']);
    expect(s.columnKeys()).toEqual(['drawing']);
    expect(table.columnFilters()).toEqual({ drawing: 'D' });
    expect(table.sortField()).toBeNull();
  });

  it('taking a field out of the bar stops it filtering, and adding fields shows the bar', () => {
    const s = make();
    s.filterKeys.set(['hull', 'drawing']);
    s.setValues({ hull: [{ ...newCondition('list'), values: ['A'] }], drawing: [{ ...newCondition('text'), value: 'x' }] });
    expect(s.activeChips().map(c => c.key)).toEqual(['hull', 'drawing']);
    expect(s.isFiltering()).toBeTrue();

    s.openAdapt();
    s.draftKeys.set(['hull']);
    s.applyAdapt();
    expect(Object.keys(s.values())).toEqual(['hull']);
    expect(s.filtersHidden()).toBeFalse();

    s.removeFilterField('hull');
    expect(s.values()).toEqual({});
    expect(s.isFiltering()).toBeFalse();
  });

  it('hiding a column drops its header filter and sort', () => {
    const s = make();
    s.openDefault();
    table.setColumnFilter('drawing', 'D');
    table.sortField.set('drawing');
    s.openColPicker();
    s.draftColKeys.set(['hull']);
    s.applyColPicker();
    expect(s.columnKeys()).toEqual(['hull']);
    expect(table.columnFilters()).toEqual({});
    expect(table.sortField()).toBeNull();
  });

  it('restore keeps the tab\'s view name and filter bar state', () => {
    const s = make();
    s.restore({ ...standard(), columnKeys: ['joint'] }, 'Mine', false);
    expect(s.selectedView()).toBe('Mine');
    expect(s.filtersHidden()).toBeFalse();
    expect(s.columnKeys()).toEqual(['joint']);
  });
});
