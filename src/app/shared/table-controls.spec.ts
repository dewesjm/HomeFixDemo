import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SortHeaderComponent } from './sort-header.component';
import { TablePagerComponent } from './table-pager.component';
import { TableState, inArray } from './table-state';
import { TableToolbarComponent } from './table-toolbar.component';

interface Row { id: number; name: string; group: string }

@Component({
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent, TablePagerComponent],
  template: `
    <app-table-toolbar [table]="table" searchPlaceholder="Search rows…" [addLabel]="addLabel" [showExport]="showExport"
                       (exportCsv)="exports = exports + 1" (add)="adds = adds + 1" />
    <table><thead><tr>
      <th appSortHeader [table]="table" field="id" label="Id"></th>
      <th appSortHeader [table]="table" field="name" label="Name" filter="text"></th>
      <th appSortHeader [table]="table" field="group" label="Group" filter="text" [clickToFilter]="true"></th>
    </tr></thead></table>
    <app-table-pager [state]="table" />
  `,
})
class Harness {
  table = new TableState<Row>(['name'], { group: inArray as never });
  addLabel = '';
  showExport = true;
  exports = 0;
  adds = 0;
}

describe('Table toolbar, sort header and pager', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  let table: TableState<Row>;

  const render = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const buttonNamed = (name: string) =>
    Array.from(host.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === name) as HTMLButtonElement | undefined;
  const type = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await render();
  };
  const pagerText = () => host.querySelector('app-table-pager span')!.textContent!.replace(/\s+/g, ' ').trim();

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    table = fixture.componentInstance.table;
    table.setRows(Array.from({ length: 23 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}`, group: i % 2 ? 'Odd' : 'Even' })));
    await render();
  });

  afterEach(() => fixture.destroy());

  describe('toolbar', () => {
    it('search box filters the table and its clear button empties it', async () => {
      const search = host.querySelector<HTMLInputElement>('app-table-toolbar input')!;
      expect(search.placeholder).toBe('Search rows…');
      expect(buttonNamed('Clear search')).toBeUndefined();
      table.goToPage(1);
      await type(search, 'Row 2');
      expect(table.globalFilter()).toBe('Row 2');
      expect(table.page()).toBe(0);
      expect(pagerText()).toBe('Showing 1 to 5 of 5');
      buttonNamed('Clear search')!.click();
      await render();
      expect(table.globalFilter()).toBe('');
      expect(search.value).toBe('');
    });

    it('shows Export unless switched off, and Add only with a label', async () => {
      buttonNamed('Export')!.click();
      expect(fixture.componentInstance.exports).toBe(1);
      expect(buttonNamed('Add row')).toBeUndefined();
      fixture.componentInstance.addLabel = 'Add row';
      fixture.componentInstance.showExport = false;
      await render();
      expect(buttonNamed('Export')).toBeUndefined();
      buttonNamed('Add row')!.click();
      expect(fixture.componentInstance.adds).toBe(1);
    });
  });

  describe('sort header', () => {
    const heading = (label: string) =>
      Array.from(host.querySelectorAll<HTMLAnchorElement>('th a')).find(a => a.textContent!.trim().startsWith(label))!;

    it('clicking a heading sorts, flips, and shows the arrow on that column only', async () => {
      heading('Id').click();
      await render();
      expect(heading('Id').textContent!.trim()).toBe('Id ▲');
      heading('Id').click();
      await render();
      expect(heading('Id').textContent!.trim()).toBe('Id ▼');
      expect(table.paged()[0].id).toBe(23);
      heading('Name').click();
      await render();
      expect(heading('Id').textContent!.trim()).toBe('Id');
      expect(heading('Name').textContent!.trim()).toBe('Name ▲');
    });

    it('typing in a column filter filters, and its clear button removes it', async () => {
      const box = host.querySelectorAll('th')[1].querySelector<HTMLInputElement>('input')!;
      await type(box, 'row 1');
      expect(table.columnFilters()['name']).toBe('row 1');
      expect(table.total()).toBe(11);
      buttonNamed('Clear Name filter')!.click();
      await render();
      expect(table.columnFilters()['name']).toBe('');
      expect(table.total()).toBe(23);
    });

    it('a click-to-filter column hides its box until the funnel opens it, and marks the funnel while filtering', async () => {
      const groupTh = host.querySelectorAll('th')[2];
      const funnel = buttonNamed('Filter Group')!;
      expect(funnel.getAttribute('aria-expanded')).toBe('false');
      expect(groupTh.querySelector('input')).toBeNull();
      funnel.click();
      await render();
      expect(funnel.getAttribute('aria-expanded')).toBe('true');
      table.setColumnFilter('group', ['Odd']);
      funnel.click();
      await render();
      expect(groupTh.querySelector('input')).toBeNull();
      expect(funnel.classList.contains('text-primary')).toBeTrue();
      expect(table.total()).toBe(11);
    });
  });

  describe('pager', () => {
    it('Previous and Next move a page and are disabled at the ends', async () => {
      const prev = buttonNamed('Previous page')!;
      const next = buttonNamed('Next page')!;
      expect(prev.disabled).toBeTrue();
      expect(pagerText()).toBe('Showing 1 to 10 of 23');
      next.click(); await render();
      next.click(); await render();
      expect(next.disabled).toBeTrue();
      expect(prev.disabled).toBeFalse();
      expect(pagerText()).toBe('Showing 21 to 23 of 23');
      expect(host.querySelector('app-table-pager .join')!.textContent).toContain('3 / 3');
      prev.click(); await render();
      expect(table.page()).toBe(1);
    });

    it('rows per page changes the page size and returns to the first page', async () => {
      buttonNamed('Next page')!.click();
      await render();
      const select = host.querySelector<HTMLSelectElement>('app-table-pager select')!;
      expect(select.getAttribute('aria-label')).toBe('Rows per page');
      expect(Array.from(select.options).map(o => o.textContent!.trim())).toEqual(['10 / page', '25 / page', '50 / page', '100 / page']);
      select.selectedIndex = 1;
      select.dispatchEvent(new Event('change'));
      await render();
      expect(table.pageSize()).toBe(25);
      expect(table.page()).toBe(0);
      expect(pagerText()).toBe('Showing 1 to 23 of 23');
      expect(buttonNamed('Next page')!.disabled).toBeTrue();
    });

    it('shows 0 to 0 of 0 with both buttons disabled when nothing matches', async () => {
      table.setGlobalFilter('nothing');
      await render();
      expect(pagerText()).toBe('Showing 0 to 0 of 0');
      expect(buttonNamed('Previous page')!.disabled).toBeTrue();
      expect(buttonNamed('Next page')!.disabled).toBeTrue();
    });
  });
});
