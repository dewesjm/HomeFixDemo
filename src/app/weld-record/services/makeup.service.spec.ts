import { TestBed } from '@angular/core/testing';
import { MakeupService } from './makeup.service';
import { ViewerService } from '../access-logic/viewer.service';
import { makeupStatuses, saveMakeupStatuses } from '../../data/makeup-statuses';
import { makeupDate } from '../makeup-logic/makeup-rules';
import { makeupHistory } from '../../data/makeup-history';

/* a date `days` from today, as Makeup stores it */
const inDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return makeupDate(d);
};

describe('MakeupService', () => {
  let svc: MakeupService;
  let viewer: ViewerService;
  const refused = (title: string) => jasmine.objectContaining({ ok: false, title });
  const today = makeupDate();

  beforeEach(() => {
    localStorage.clear();
    saveMakeupStatuses([]);
    TestBed.configureTestingModule({});
    svc = TestBed.inject(MakeupService);
    viewer = TestBed.inject(ViewerService);
  });

  afterEach(() => { saveMakeupStatuses([]); localStorage.clear(); });

  it('lets a foreman add, change and remove their own makeup statuses', () => {
    viewer.select('foreman');
    const added = svc.addMakeupStatus('E10238', today, today);
    if (!added.ok) throw new Error(added.error);
    const id = added.data.id;
    expect(makeupStatuses().find(g => g.id === id)).toEqual(jasmine.objectContaining({ personId: 'E10238', foremanId: 'foreman' }));

    expect(svc.updateMakeupStatus(id, today, inDays(1))).toEqual({ ok: true, data: { id } });
    expect(makeupStatuses().find(g => g.id === id)?.endDate).toBe(inDays(1));
    expect(svc.removeMakeupStatus(id)).toEqual({ ok: true, data: { id } });
    expect(makeupStatuses().length).toBe(0);
    expect(svc.removeMakeupStatus(id)).toEqual(refused('Not found'));
    expect(svc.updateMakeupStatus('no-such-status', today, today)).toEqual(refused('Not found'));
  });

  it('logs each add, date change and removal, and keeps the log after the removal', () => {
    viewer.select('foreman');
    const added = svc.addMakeupStatus('E10238', today, today);
    if (!added.ok) throw new Error(added.error);
    const id = added.data.id;
    svc.updateMakeupStatus(id, today, today);
    svc.updateMakeupStatus(id, today, inDays(2));
    svc.updateMakeupStatus(id, today, inDays(70));
    svc.removeMakeupStatus(id);
    const log = makeupHistory().filter(change => change.makeupId === id);
    expect(log.map(change => change.action)).toEqual(['Added', 'Dates changed', 'Removed']);
    expect(log[0]).toEqual(jasmine.objectContaining({ who: 'Morgan', person: 'Riley Chen', foreman: 'Morgan', newStart: today, newEnd: today }));
    expect(log[1]).toEqual(jasmine.objectContaining({ oldEnd: today, newEnd: inDays(2) }));
    expect(log[2]).toEqual(jasmine.objectContaining({ oldStart: today, oldEnd: inDays(2) }));
    expect(log[2].newStart).toBeUndefined();
    const listed = svc.getMakeupHistory();
    expect(listed.ok && listed.data.filter(change => change.makeupId === id).length).toBe(3);
  });

  it('lets View Makeup review every makeup status and change, but not change them', () => {
    viewer.select('view');
    expect(viewer.canViewMakeup()).toBeTrue();
    expect(viewer.canManageMakeup()).toBeFalse();
    const history = svc.getMakeupHistory();
    expect(history.ok && history.data.length).toBe(makeupHistory().length);
    expect(svc.addMakeupStatus('E10238', today, today)).toEqual(refused('Access denied'));
  });

  it('refuses people who are not fitters or welders, bad dates and end dates more than 60 days out', () => {
    viewer.select('foreman');
    expect(svc.addMakeupStatus('foreman', today, today)).toEqual(refused('Wrong value'));
    expect(svc.addMakeupStatus('E10238', today, inDays(-1))).toEqual(refused('Wrong value'));
    expect(svc.addMakeupStatus('E10238', inDays(-1), today)).toEqual(refused('Wrong value'));
    expect(svc.addMakeupStatus('E10238', today, '2026-02-31')).toEqual(refused('Wrong value'));
    expect(svc.addMakeupStatus('E10238', today, inDays(60)).ok).toBeTrue();
    const tooFar = svc.addMakeupStatus('E10238', today, inDays(61));
    expect(tooFar).toEqual(refused('Wrong value'));
    expect(!tooFar.ok && tooFar.error).toBe("End date can't be more than 60 days out.");
  });

  it('needs Manage Makeup to change makeup statuses and Makeup access to list them', () => {
    viewer.select('fitter');
    expect(svc.addMakeupStatus('E10238', today, today)).toEqual(refused('Access denied'));
    expect(svc.getMakeupHistory()).toEqual(refused('Access denied'));
  });

  it('shows a foreman their own makeup statuses and Developer every one', () => {
    saveMakeupStatuses([
      { id: 'mine', personId: 'E10238', foremanId: 'foreman', startDate: today, endDate: today, changedBy: 'Morgan' },
      { id: 'theirs', personId: 'E10238', foremanId: 'other-foreman', startDate: today, endDate: today, changedBy: 'Someone' },
    ]);
    viewer.select('foreman');
    const own = svc.getMakeupStatuses();
    expect(own.ok && own.data.map(g => g.id)).toEqual(['mine']);
    viewer.select('developer');
    const all = svc.getMakeupStatuses();
    expect(all.ok && all.data.map(g => g.id)).toEqual(['mine', 'theirs']);
  });
});
