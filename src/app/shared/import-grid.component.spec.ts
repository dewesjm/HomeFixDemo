import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { BulkImport } from './bulk-import';
import { ImportGridComponent } from './import-grid.component';
import { ToastService } from './toast.service';

interface Row { _errors: string[]; _saved: boolean; name: string }

class TestImport extends BulkImport<Row> {
  protected readonly noun = 'items';
  templates = 0;
  refuse = new Set<string>();
  protected parseFile() { return Promise.resolve([]); }
  protected fromRaw(raw: Record<string, string>): Row { return { _errors: [], _saved: false, name: raw['name'] ?? '' }; }
  validateRow(row: Row) { row._errors = row.name ? [] : ['Name required', 'Check the file']; }
  protected override saveRow(row: Row) { if (this.refuse.has(row.name)) throw new Error('refused'); }
  protected sampleRows(): Row[] {
    return ['A', '', 'C'].map(name => ({ _errors: [], _saved: false, name }));
  }
  downloadTemplate() { this.templates++; }
  load(names: string[]) { this.setRows(names.map(name => this.fromRaw({ name }))); }
}

@Component({
  standalone: true,
  imports: [ImportGridComponent],
  template: `
    <app-import-grid [importer]="importer" noun="items" doneLink="/done" [fileActions]="fileActions">
      <ng-template #headerCells><th>Name</th></ng-template>
      <ng-template #rowCells let-row><td class="name">{{ row.name }}</td></ng-template>
      <div importEmpty class="paste-box">Paste here</div>
    </app-import-grid>
  `,
})
class Harness {
  importer!: TestImport;
  fileActions = true;
}

describe('Import grid', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  let importer: TestImport;

  const render = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const buttons = (within: string) => Array.from(host.querySelectorAll(`${within} button, ${within} a.btn`)).map(text);
  const button = (within: string, name: string) =>
    Array.from(host.querySelectorAll<HTMLElement>(`${within} button`)).find(b => text(b).startsWith(name))!;
  const counts = () => Array.from(host.querySelectorAll('.import-actions > span:not(.spacer)')).map(text);
  const statusCells = () => Array.from(host.querySelectorAll('tbody tr')).map(tr => {
    const cell = tr.querySelector('.import-status-cell')!;
    return { row: tr.className, status: text(cell), title: cell.querySelector('[title]')?.getAttribute('title') ?? '' };
  });

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Harness], providers: [provideRouter([])] });
    spyOn(TestBed.inject(ToastService), 'add');
    fixture = TestBed.createComponent(Harness);
    importer = TestBed.runInInjectionContext(() => new TestImport());
    fixture.componentInstance.importer = importer;
    host = fixture.nativeElement;
    await render();
  });

  it('empty: offers a file, the template and the sample, and names what it loads', async () => {
    expect(text(host.querySelector('.import-empty p'))).toBe('Import a .xlsx or .csv file to bulk-load items.');
    expect(buttons('.import-empty')).toEqual(['Choose File', 'Download Template', 'Use Sample']);
    expect(buttons('.import-actions')).toEqual(['Download Template', 'Choose File', 'Use Sample']);
    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelector('.paste-box')).toBeNull();

    button('.import-empty', 'Download Template').click();
    button('.import-actions', 'Download Template').click();
    expect(importer.templates).toBe(2);
  });

  it('Choose File opens the hidden .xlsx/.csv picker', () => {
    const picker = host.querySelector<HTMLInputElement>('input[type=file]')!;
    expect(picker.hidden).toBeTrue();
    expect(picker.accept).toBe('.xlsx,.csv');
    const opened = spyOn(picker, 'click');
    button('.import-empty', 'Choose File').click();
    button('.import-actions', 'Choose File').click();
    expect(opened).toHaveBeenCalledTimes(2);
  });

  it('Use Sample fills the grid: counts, the valid count on Save All, row numbers and error reasons', async () => {
    button('.import-empty', 'Use Sample').click();
    await render();
    expect(counts()).toEqual(['3 rows', '1 errors', '0 saved']);
    expect(buttons('.import-actions')).toEqual(['Save All (2 valid)']);
    expect(host.querySelector('.import-empty')).toBeNull();
    expect(Array.from(host.querySelectorAll('td.name')).map(text)).toEqual(['A', '', 'C']);
    expect(statusCells()).toEqual([
      { row: '', status: '1', title: '' },
      { row: 'table-error', status: '', title: 'Name required, Check the file' },
      { row: '', status: '3', title: '' },
    ]);
  });

  it('Processing shows while a file is read, without the file buttons', async () => {
    importer.loading.set(true);
    await render();
    expect(text(host.querySelector('.import-actions'))).toBe('Processing...');
    expect(host.querySelector('.import-empty')).toBeNull();
  });

  it('Save All is disabled while saving', async () => {
    importer.load(['A']);
    importer.saving.set(true);
    await render();
    expect(button('.import-actions', 'Save All').hasAttribute('disabled')).toBeTrue();
  });

  it('when every row saves, Save All gives way to Done, which goes to the page given', async () => {
    importer.load(['A', 'B']);
    await render();
    button('.import-actions', 'Save All').click();
    await render();
    expect(counts()).toEqual(['2 rows', '0 errors', '2 saved']);
    expect(buttons('.import-actions')).toEqual(['Done']);
    expect(host.querySelector('.import-actions a')!.getAttribute('href')).toBe('/done');
    expect(statusCells().map(c => c.row)).toEqual(['table-success', 'table-success']);
  });

  it('after a save that leaves rows, Save All counts what is left and Done shows; a fixed row saves', async () => {
    importer.refuse.add('B');
    importer.load(['A', 'B', '']);
    await render();
    button('.import-actions', 'Save All').click();
    await render();
    expect(counts()).toEqual(['3 rows', '1 errors', '1 saved']);
    expect(buttons('.import-actions')).toEqual(['Save All (1 valid)', 'Done']);

    /* the refused row is tried again */
    importer.refuse.clear();
    button('.import-actions', 'Save All').click();
    await render();
    expect(buttons('.import-actions')).toEqual(['Save All (0 valid)', 'Done']);
    expect(button('.import-actions', 'Save All').hasAttribute('disabled')).toBeTrue();

    /* the invalid row, fixed */
    const fixed = importer.rows()[2];
    fixed.name = 'C';
    importer.validateRow(fixed);
    await render();
    expect(button('.import-actions', 'Save All').hasAttribute('disabled')).toBeFalse();
    button('.import-actions', 'Save All').click();
    await render();
    expect(counts()).toEqual(['3 rows', '0 errors', '3 saved']);
    expect(buttons('.import-actions')).toEqual(['Done']);
  });

  it('Save All is disabled when no row is valid', async () => {
    importer.load(['', '']);
    await render();
    expect(buttons('.import-actions')).toEqual(['Save All (0 valid)']);
    expect(button('.import-actions', 'Save All').hasAttribute('disabled')).toBeTrue();
  });

  it('without file actions, the page supplies its own empty state and no file buttons show', async () => {
    fixture.componentInstance.fileActions = false;
    await render();
    expect(text(host.querySelector('.paste-box'))).toBe('Paste here');
    expect(host.querySelector('.import-empty')).toBeNull();
    expect(buttons('.import-actions')).toEqual([]);

    importer.load(['A']);
    await render();
    expect(host.querySelector('.paste-box')).toBeNull();
    expect(buttons('.import-actions')).toEqual(['Save All (1 valid)']);
  });
});
