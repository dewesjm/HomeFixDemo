import { TestBed } from '@angular/core/testing';

import { ImportShipLocationsComponent } from './import-ship-locations.component';
import { getShipLocations, setShipLocations } from '../../../data/ship-locations';
import { HULLS } from '../../../data/jobs';
import { hullHasUsage } from '../../fabrication-logic/ship-location-options';
import { ToastService } from '../../../shared/toast.service';
import { keepLocalStorage } from '../../../testing/test-job';

describe('Import Ship Locations', () => {
  keepLocalStorage();
  let page: ImportShipLocationsComponent;
  let toasts: jasmine.Spy;
  const usageHull = HULLS.find(h => hullHasUsage(h))!;
  const plainHull = HULLS.find(h => !hullHasUsage(h))!;

  /* rows the way a parsed file would arrive, by heading */
  const load = (raws: Record<string, string>[]) => (page as any).setRows(raws.map(r => (page as any).fromRaw(r)));

  beforeEach(() => {
    setShipLocations([{ hull: usageHull, deck: '1', frame: '10', pscl: '0', usage: 'L' }]);
    TestBed.configureTestingModule({});
    toasts = spyOn(TestBed.inject(ToastService), 'add');
    page = TestBed.runInInjectionContext(() => new ImportShipLocationsComponent());
  });

  it('reads template and older headings, trims cells and upper-cases the hull', () => {
    load([
      { Hull: ` ${usageHull.toLowerCase()} `, 'Level/Deck': ' 2 ', Frame: '20', 'P/S/CL': '1', Usage: 'L' },
      { hull: plainHull, Deck: '3', frame: '30', PSCL: '2' },
    ]);
    expect(page.rows().map(({ _errors, _saved, ...r }) => r)).toEqual([
      { hull: usageHull, deck: '2', frame: '20', pscl: '1', usage: 'L' },
      { hull: plainHull, deck: '3', frame: '30', pscl: '2', usage: '' },
    ]);
    expect(page.errorCount()).toBe(0);
  });

  it('marks unknown hulls, blanks, a bad P/S/CL, missing Usage and rows already on the list', () => {
    load([
      { Hull: 'NOPE', 'Level/Deck': '', Frame: '', 'P/S/CL': '12' },
      { Hull: usageHull, 'Level/Deck': '2', Frame: '20', 'P/S/CL': '1' },
      { Hull: usageHull, 'Level/Deck': '1', Frame: '10', 'P/S/CL': '0', Usage: 'L' },
    ]);
    expect(page.rows().map(r => r._errors)).toEqual([
      ['Hull not found', 'Level/Deck required', 'Frame required', 'P/S/CL must be a number from 0 to 9', 'Usage required'],
      ['Usage required'],
      ['Already on the list'],
    ]);
    expect(page.errorCount()).toBe(3);
  });

  it('an S or D hull needs no Usage and any Usage given is dropped on save', async () => {
    load([{ Hull: plainHull, 'Level/Deck': '4', Frame: '40', 'P/S/CL': '3', Usage: 'X' }]);
    expect(page.rows()[0]._errors).toEqual([]);
    await page.saveAll();
    expect(getShipLocations()).toContain({ hull: plainHull, deck: '4', frame: '40', pscl: '3', usage: '' });
  });

  it('editing a row in the grid checks it again and updates the error count', () => {
    load([{ Hull: usageHull, 'Level/Deck': '2', Frame: '20', 'P/S/CL': '1' }]);
    const row = page.rows()[0];
    row.usage = 'L';
    page.revalidate(row);
    expect(row._errors).toEqual([]);
    expect(page.errorCount()).toBe(0);
    row.frame = ' ';
    page.revalidate(row);
    expect(row._errors).toEqual(['Frame required']);
    expect(page.errorCount()).toBe(1);
  });

  it('saves the valid rows to the list, trimmed', async () => {
    load([
      { Hull: usageHull, 'Level/Deck': '2', Frame: '20', 'P/S/CL': '1', Usage: 'L' },
      { Hull: usageHull, 'Level/Deck': '', Frame: '21', 'P/S/CL': '1', Usage: 'L' },
    ]);
    page.rows()[0].frame = ' 22 ';
    await page.saveAll();
    expect(getShipLocations().length).toBe(2);
    expect(getShipLocations()[1]).toEqual({ hull: usageHull, deck: '2', frame: '22', pscl: '1', usage: 'L' });
    expect(page.savedCount()).toBe(1);
    expect(toasts).toHaveBeenCalledWith(jasmine.objectContaining({ detail: '1 ship locations saved' }));
  });

  it('marks a second copy of a location in the same file, and saves the first once', async () => {
    const same = { Hull: usageHull, 'Level/Deck': '2', Frame: '20', 'P/S/CL': '1', Usage: 'L' };
    load([same, { ...same, Frame: ' 20 ' }, { ...same, Frame: '21' }]);
    expect(page.rows().map(r => r._errors)).toEqual([[], ['Duplicate in this file'], []]);
    expect(page.errorCount()).toBe(1);
    await page.saveAll();
    expect(getShipLocations().length).toBe(3);
    expect(page.rows().map(r => r._saved)).toEqual([true, false, true]);
    expect(toasts).not.toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Failed' }));
  });

  it('editing one row can end or make a duplicate on another', () => {
    const same = { Hull: usageHull, 'Level/Deck': '2', Frame: '20', 'P/S/CL': '1', Usage: 'L' };
    load([same, { ...same }]);
    const [first, second] = page.rows();
    first.frame = '25';
    page.revalidate(first);
    expect(second._errors).toEqual([]);
    expect(page.errorCount()).toBe(0);
    second.frame = '25';
    page.revalidate(second);
    expect(second._errors).toEqual(['Duplicate in this file']);
    expect(first._errors).toEqual([]);
    expect(page.errorCount()).toBe(1);
  });
});
