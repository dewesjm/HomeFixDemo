import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { WeldPlanningMassEditComponent } from './weld-planning-mass-edit.component';
import { weldJoints, weldJointKey } from '../../data/weld-planning';
import { ToastService } from '../../shared/toast.service';
import { keepLocalStorage } from '../../testing/test-job';

describe('Import Joints', () => {
  keepLocalStorage();
  let page: WeldPlanningMassEditComponent;
  let toasts: jasmine.Spy;

  /* rows the way a parsed file would arrive, by heading */
  const load = (raws: Record<string, string>[]) => (page as any).setRows(raws.map(r => (page as any).fromRaw(r)));
  const withId = () => weldJoints().find(j => j.id)!;
  const withoutId = () => weldJoints().find(j => !j.id)!;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } }],
    });
    toasts = spyOn(TestBed.inject(ToastService), 'add');
    page = TestBed.runInInjectionContext(() => new WeldPlanningMassEditComponent());
  });

  it('reads the export headings and the older template keys', () => {
    load([
      { Hull: 'H1', Joint: 'J-1', Type: 'structural', 'Pipe Size': '4"', 'Material 1': '02-CS', Notes: 'a' },
      { hull: 'H1', joint: 'J-2', jointType: 'pipe', pipe_size: '3"', materialType1: '04-AS', notes: 'b' },
    ]);
    expect(page.rows().map(r => [r._id, r.joint, r.jointType, r.pipeSize, r.materialType1, r.notes])).toEqual([
      ['', 'J-1', 'structural', '4"', '02-CS', 'a'],
      ['', 'J-2', 'pipe', '3"', '04-AS', 'b'],
    ]);
    expect(page.errorCount()).toBe(0);
  });

  it('updates the joint a row names by XREFID, and one without an XREFID by Hull, Drawing and Joint', async () => {
    const a = withId();
    const b = withoutId();
    const count = weldJoints().length;
    load([
      { XREFID: a.id, Hull: a.hull, Drawing: a.drawing, Joint: a.joint, Type: a.jointType, Notes: 'edited a' },
      { XREFID: '', Hull: b.hull, Drawing: b.drawing, Joint: b.joint, Type: b.jointType, Notes: 'edited b' },
    ]);
    expect(page.rows().map(r => r._id)).toEqual([a.id, weldJointKey(b)]);
    await page.saveAll();
    expect(weldJoints().length).toBe(count);
    expect(weldJoints().find(j => j.id === a.id)!.notes).toBe('edited a');
    expect(weldJoints().filter(j => weldJointKey(j) === weldJointKey(b)).map(j => j.notes)).toEqual(['edited b']);
    expect(toasts).toHaveBeenCalledWith(jasmine.objectContaining({ detail: '2 joints updated' }));
  });

  it('adds a row with no XREFID and no matching joint; one Save All that adds and updates says saved', async () => {
    const a = withId();
    const count = weldJoints().length;
    load([
      { XREFID: a.id, Hull: a.hull, Joint: a.joint, Type: a.jointType },
      { Hull: 'H9', Drawing: 'D9', Joint: 'NEW-1', Type: 'pipe' },
    ]);
    await page.saveAll();
    expect(weldJoints().length).toBe(count + 1);
    expect(toasts).toHaveBeenCalledWith(jasmine.objectContaining({ detail: '2 joints saved' }));
  });

  it('marks an XREFID that names no joint', () => {
    load([{ XREFID: 'NOPE1', Hull: 'H1', Joint: 'J-1', Type: 'pipe' }]);
    expect(page.rows()[0]._errors).toEqual(['No joint with this XREFID']);
  });
});
