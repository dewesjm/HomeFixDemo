import { TableState, inArray } from './table-state';

interface Row { id: number; name: string | null; group: string; tags?: string[] }

const rows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}`, group: i % 2 ? 'Odd' : 'Even' }));

describe('TableState', () => {
  describe('sorting', () => {
    it('sorts ascending on first click, descending on second, and restarts ascending on a new field', () => {
      const t = new TableState<Row>();
      t.setRows([{ id: 2, name: 'b', group: 'X' }, { id: 1, name: 'c', group: 'Y' }, { id: 3, name: 'a', group: 'X' }]);
      t.toggleSort('id');
      expect(t.sorted().map(r => r.id)).toEqual([1, 2, 3]);
      t.toggleSort('id');
      expect(t.sortOrder()).toBe(-1);
      expect(t.sorted().map(r => r.id)).toEqual([3, 2, 1]);
      t.toggleSort('name');
      expect(t.sortOrder()).toBe(1);
      expect(t.sorted().map(r => r.name)).toEqual(['a', 'b', 'c']);
    });

    it('keeps the incoming order for ties in both directions', () => {
      const t = new TableState<Row>();
      t.setRows([{ id: 1, name: 'a', group: 'B' }, { id: 2, name: 'b', group: 'A' }, { id: 3, name: 'c', group: 'B' }, { id: 4, name: 'd', group: 'A' }]);
      t.toggleSort('group');
      expect(t.sorted().map(r => r.id)).toEqual([2, 4, 1, 3]);
      t.toggleSort('group');
      expect(t.sorted().map(r => r.id)).toEqual([1, 3, 2, 4]);
    });

    it('puts blank values first ascending and last descending', () => {
      const t = new TableState<Row>();
      t.setRows([{ id: 1, name: 'b', group: '' }, { id: 2, name: null, group: '' }, { id: 3, name: 'a', group: '' }]);
      t.toggleSort('name');
      expect(t.sorted().map(r => r.id)).toEqual([2, 3, 1]);
      t.toggleSort('name');
      expect(t.sorted().map(r => r.id)).toEqual([1, 3, 2]);
    });

    it('ignores case and puts numbers in number order, inside text too', () => {
      const t = new TableState<Row>();
      t.setRows([
        { id: 1, name: 'Zeta', group: '10' }, { id: 2, name: 'alpha', group: '9' },
        { id: 3, name: 'Row 10', group: '100' }, { id: 4, name: 'Row 9', group: '20' },
      ]);
      t.toggleSort('name');
      expect(t.sorted().map(r => r.name)).toEqual(['alpha', 'Row 9', 'Row 10', 'Zeta']);
      t.toggleSort('group');
      expect(t.sorted().map(r => r.group)).toEqual(['9', '10', '20', '100']);
    });

    it('treats names differing only in case as ties', () => {
      const t = new TableState<Row>();
      t.setRows([{ id: 1, name: 'beta', group: '' }, { id: 2, name: 'Alpha', group: '' }, { id: 3, name: 'alpha', group: '' }]);
      t.toggleSort('name');
      expect(t.sorted().map(r => r.id)).toEqual([2, 3, 1]);
    });

    it('does not reorder rows itself when the service sorts (remote)', () => {
      const t = new TableState<Row>(['name'], {}, true);
      t.setRows([{ id: 2, name: 'b', group: '' }, { id: 1, name: 'a', group: '' }]);
      t.toggleSort('id');
      t.setGlobalFilter('zzz');
      expect(t.sortField()).toBe('id');
      expect(t.sorted().map(r => r.id)).toEqual([2, 1]);
    });
  });

  describe('filtering', () => {
    const data: Row[] = [
      { id: 1, name: 'Alpha', group: 'Odd', tags: ['red', 'blue'] },
      { id: 2, name: 'Beta', group: 'Even', tags: ['green'] },
      { id: 3, name: 'Gamma', group: 'Odd' },
      { id: 4, name: null, group: 'Even' },
    ];

    it('searches the listed fields only, ignoring case and joining list values', () => {
      const t = new TableState<Row>(['name', 'tags']);
      t.setRows(data);
      t.setGlobalFilter('  ALP ');
      expect(t.filtered().map(r => r.id)).toEqual([1]);
      t.setGlobalFilter('green');
      expect(t.filtered().map(r => r.id)).toEqual([2]);
      t.setGlobalFilter('odd');
      expect(t.filtered()).toEqual([]);
      t.setGlobalFilter('');
      expect(t.filtered().length).toBe(4);
    });

    it('combines column filters with each other and with the search', () => {
      const t = new TableState<Row>(['name'], { group: inArray as never });
      t.setRows(data);
      t.setColumnFilter('group', ['Odd']);
      expect(t.filtered().map(r => r.id)).toEqual([1, 3]);
      t.setColumnFilter('name', 'MM');
      expect(t.filtered().map(r => r.id)).toEqual([3]);
      t.setGlobalFilter('alpha');
      expect(t.filtered()).toEqual([]);
    });

    it('ignores empty text and empty list filters, and treats a blank cell as no match', () => {
      const t = new TableState<Row>([], { group: inArray as never });
      t.setRows(data);
      t.setColumnFilter('group', []);
      t.setColumnFilter('name', '');
      expect(t.filtered().length).toBe(4);
      t.setColumnFilter('name', 'a');
      expect(t.filtered().map(r => r.id)).toEqual([1, 2, 3]);
    });

    it('Clear filters removes the search and every column filter', () => {
      const t = new TableState<Row>(['name']);
      t.setRows(data);
      t.setGlobalFilter('a');
      t.setColumnFilter('group', 'Odd');
      t.clearFilters();
      expect(t.globalFilter()).toBe('');
      expect(t.columnFilters()).toEqual({});
      expect(t.filtered().length).toBe(4);
    });

    it('tells "no rows yet" apart from "no rows match"', () => {
      const t = new TableState<Row>(['name']);
      expect(t.hasRows()).toBeFalse();
      t.setRows(data);
      t.setGlobalFilter('nothing matches');
      expect(t.hasRows()).toBeTrue();
      expect(t.total()).toBe(0);
    });

    it('leaves filtering to the service when remote', () => {
      const t = new TableState<Row>(['name'], {}, true);
      t.setRows(data);
      t.setGlobalFilter('alpha');
      t.setColumnFilter('group', 'Odd');
      expect(t.filtered().length).toBe(4);
    });
  });

  describe('paging', () => {
    it('reports the range, page count and the rows on each page', () => {
      const t = new TableState<Row>();
      t.setRows(rows(23));
      expect(t.pageCount()).toBe(3);
      expect([t.rangeStart(), t.rangeEnd()]).toEqual([1, 10]);
      t.goToPage(2);
      expect(t.paged().map(r => r.id)).toEqual([21, 22, 23]);
      expect([t.rangeStart(), t.rangeEnd()]).toEqual([21, 23]);
    });

    it('shows 0 to 0 of 0 and one page when empty', () => {
      const t = new TableState<Row>();
      expect([t.rangeStart(), t.rangeEnd(), t.total(), t.pageCount()]).toEqual([0, 0, 0, 1]);
      expect(t.paged()).toEqual([]);
    });

    it('refuses pages outside the first and last', () => {
      const t = new TableState<Row>();
      t.setRows(rows(20));
      t.goToPage(-1);
      expect(t.page()).toBe(0);
      t.goToPage(2);
      expect(t.page()).toBe(0);
      t.goToPage(1);
      expect(t.page()).toBe(1);
    });

    it('goes back to the first page when the page size, search or a column filter changes', () => {
      const t = new TableState<Row>(['name']);
      t.setRows(rows(60));
      for (const change of [() => t.setPageSize(25), () => t.setGlobalFilter('Row'), () => t.setColumnFilter('group', 'Even'), () => t.clearFilters()]) {
        t.goToPage(1);
        change();
        expect(t.page()).toBe(0);
      }
      expect(t.pageCount()).toBe(3);
    });

    it('keeps the page when rows are replaced and the page still has rows', () => {
      const t = new TableState<Row>();
      t.setRows(rows(30));
      t.goToPage(2);
      t.setRows(rows(25));
      expect(t.page()).toBe(2);
      expect(t.paged().length).toBe(5);
    });

    it('goes back to the first page when a deletion empties the last page', () => {
      const t = new TableState<Row>();
      t.setRows(rows(11));
      t.goToPage(1);
      t.setRows(rows(10));
      expect(t.page()).toBe(0);
      expect(t.paged().length).toBe(10);
    });

    it('goes back to the first page when a deletion empties the last filtered page', () => {
      const t = new TableState<Row>([], { group: inArray as never });
      t.setRows(rows(30));
      t.setColumnFilter('group', ['Even']);
      t.goToPage(1);
      expect(t.paged().map(r => r.id)).toEqual([21, 23, 25, 27, 29]);
      t.setRows(rows(30).filter(r => r.id < 21 || r.group === 'Odd'));
      expect(t.page()).toBe(0);
      expect(t.paged().length).toBe(10);
      expect(t.rangeStart()).toBe(1);
    });
  });
});
