import { TestBed } from '@angular/core/testing';

import { BulkImport } from './bulk-import';
import { parseCsvRows } from './spreadsheet-import';
import { ToastService } from './toast.service';

interface Row { _errors: string[]; _saved: boolean; name: string; size: string }

/* a minimal page: Name required, Size a number; saveRow refuses names in `refuse` */
class TestImport extends BulkImport<Row> {
  protected readonly noun = 'items';
  saved: string[] = [];
  refuse = new Set<string>();
  parse: (file: File) => Promise<Record<string, string>[]> = f => f.text().then(parseCsvRows);

  protected parseFile(file: File) { return this.parse(file); }
  protected fromRaw(raw: Record<string, string>): Row {
    return { _errors: [], _saved: false, name: raw['name'] ?? '', size: raw['size'] ?? '' };
  }
  validateRow(row: Row) {
    row._errors = [];
    if (!row.name) row._errors.push('Name required');
    if (row.size && isNaN(Number(row.size))) row._errors.push('Size must be a number');
  }
  protected override saveRow(row: Row) {
    if (this.refuse.has(row.name)) throw new Error('refused');
    this.saved.push(row.name);
  }
  protected sampleRows(): Row[] {
    return [{ _errors: [], _saved: false, name: 'S1', size: '1' }, { _errors: [], _saved: false, name: '', size: '' }];
  }
  downloadTemplate() {}
}

/* a page with no saveRow and no saveRows */
class NoSaveImport extends TestImport {
  protected override saveRow(row: Row) { BulkImport.prototype['saveRow'].call(this, row); }
}

describe('BulkImport', () => {
  let page: TestImport;
  let toasts: jasmine.Spy;

  const fileEvent = (file: File) => {
    const input = document.createElement('input');
    input.type = 'file';
    Object.defineProperty(input, 'files', { value: [file] });
    Object.defineProperty(input, 'value', { value: 'C:\\fakepath\\' + file.name, writable: true });
    return { target: input } as unknown as Event;
  };
  const csv = (text: string) => new File([text], 'items.csv', { type: 'text/csv' });
  const detail = () => toasts.calls.allArgs().map(([t]) => `${t.summary}: ${t.detail}`);

  beforeEach(() => {
    TestBed.configureTestingModule({});
    toasts = spyOn(TestBed.inject(ToastService), 'add');
    page = TestBed.runInInjectionContext(() => new TestImport());
  });

  it('loads a file, checks every row and counts the errors', async () => {
    const event = fileEvent(csv('name,size\nA,1\n,2\nC,big'));
    await page.onFileSelected(event);
    expect(page.rows().map(r => r.name)).toEqual(['A', '', 'C']);
    expect(page.rows().map(r => r._errors)).toEqual([[], ['Name required'], ['Size must be a number']]);
    expect(page.errorCount()).toBe(2);
    expect(page.savedCount()).toBe(0);
    expect(page.loading()).toBeFalse();
    expect(detail()).toEqual(['Loaded: 3 rows loaded from file']);
    /* the picker is cleared, so the same file can be picked again */
    expect((event.target as HTMLInputElement).value).toBe('');
  });

  it('does nothing when the picker is closed without a file', async () => {
    const input = document.createElement('input');
    input.type = 'file';
    await page.onFileSelected({ target: input } as unknown as Event);
    expect(page.rows()).toEqual([]);
    expect(toasts).not.toHaveBeenCalled();
  });

  it('a file with only a header loads no rows', async () => {
    await page.onFileSelected(fileEvent(csv('name,size\n')));
    expect(page.rows()).toEqual([]);
    expect(detail()).toEqual(['Loaded: 0 rows loaded from file']);
  });

  it('a file that cannot be read says why, keeps the rows already loaded and stops Processing', async () => {
    page.loadSample();
    toasts.calls.reset();
    page.parse = () => Promise.reject(new Error('Not a spreadsheet'));
    await page.onFileSelected(fileEvent(csv('x')));
    expect(detail()).toEqual(['Parse error: Not a spreadsheet']);
    expect(page.rows().map(r => r.name)).toEqual(['S1', '']);
    expect(page.loading()).toBeFalse();

    toasts.calls.reset();
    page.parse = () => Promise.reject('no message');
    await page.onFileSelected(fileEvent(csv('x')));
    expect(detail()).toEqual(['Parse error: Could not read file']);
  });

  it('a sample replaces the grid and resets the counts', async () => {
    await page.onFileSelected(fileEvent(csv('name\nA\nB\nC')));
    await page.saveAll();
    page.loadSample();
    expect(page.rows().map(r => r.name)).toEqual(['S1', '']);
    expect(page.errorCount()).toBe(1);
    expect(page.savedCount()).toBe(0);
    expect(detail()).toContain('Sample loaded: 2 sample rows ready to review and save');
  });

  it('Save All saves only the valid rows and leaves the invalid ones marked', async () => {
    await page.onFileSelected(fileEvent(csv('name,size\nA,1\n,2\nC,3')));
    toasts.calls.reset();
    await page.saveAll();
    expect(page.saved).toEqual(['A', 'C']);
    expect(page.rows().map(r => r._saved)).toEqual([true, false, true]);
    expect(page.savedCount()).toBe(2);
    expect(page.errorCount()).toBe(1);
    expect(page.saving()).toBeFalse();
    expect(detail()).toEqual(['Saved: 2 items saved']);
  });

  it('a row the save refuses stays unsaved and is counted as failed', async () => {
    page.refuse.add('B');
    await page.onFileSelected(fileEvent(csv('name\nA\nB\nC')));
    toasts.calls.reset();
    await page.saveAll();
    expect(page.saved).toEqual(['A', 'C']);
    expect(page.rows().map(r => r._saved)).toEqual([true, false, true]);
    expect(page.savedCount()).toBe(2);
    expect(detail()).toEqual(['Saved: 2 items saved', 'Failed: 1 row failed to save']);
  });

  it('saving again saves a fixed or retried row without saving the others twice', async () => {
    page.refuse.add('B');
    await page.onFileSelected(fileEvent(csv('name\nA\nB\n')));
    page.rows().push({ _errors: ['Name required'], _saved: false, name: '', size: '' });
    await page.saveAll();
    expect(page.saved).toEqual(['A']);

    page.refuse.clear();
    const fixed = page.rows()[2];
    fixed.name = 'D';
    page.validateRow(fixed);
    toasts.calls.reset();
    await page.saveAll();
    expect(page.saved).toEqual(['A', 'B', 'D']);
    expect(page.savedCount()).toBe(3);
    expect(page.errorCount()).toBe(0);
    expect(detail()).toEqual(['Saved: 2 items saved']);
  });

  it('counts the valid rows not saved yet, and says row or rows', async () => {
    page.refuse.add('B');
    await page.onFileSelected(fileEvent(csv('name\nA\nB\n')));
    expect(detail()).toEqual(['Loaded: 2 rows loaded from file']);
    expect(page.validUnsaved()).toBe(2);
    await page.saveAll();
    expect(page.validUnsaved()).toBe(1);

    toasts.calls.reset();
    await page.onFileSelected(fileEvent(csv('name\nA')));
    page.rows()[0]._saved = true;
    expect(page.validUnsaved()).toBe(0);
    expect(detail()).toEqual(['Loaded: 1 row loaded from file']);
  });

  it('with nothing valid to save, Save All says nothing', async () => {
    await page.onFileSelected(fileEvent(csv('name,size\n,1')));
    toasts.calls.reset();
    await page.saveAll();
    expect(page.saved).toEqual([]);
    expect(toasts).not.toHaveBeenCalled();
    expect(page.errorCount()).toBe(1);
  });

  it('a page that supplies no save counts every row as failed', async () => {
    const bare = TestBed.runInInjectionContext(() => new NoSaveImport());
    await bare.onFileSelected(fileEvent(csv('name\nA')));
    toasts.calls.reset();
    await bare.saveAll();
    expect(bare.rows()[0]._saved).toBeFalse();
    expect(detail()).toEqual(['Failed: 1 row failed to save']);
  });
});
