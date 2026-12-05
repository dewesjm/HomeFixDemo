import { TestBed } from '@angular/core/testing';
import { getSignoffTypes } from '../../data/signoff-types';
import { EDIT_REFERENCES_PERMISSION, VIEW_PERMISSION, WELDING_GROUP_ID, jointPermission, signoffPermission } from '../../data/admin-groups';
import { GroupsStore } from './groups.store';
import { ViewerService } from './viewer.service';

describe('ViewerService', () => {
  let viewer: ViewerService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    viewer = TestBed.inject(ViewerService);
  });

  afterEach(() => localStorage.clear());

  it('lets Engineering search, release holds and enter engineering values, but not sign', () => {
    viewer.select('engineering');
    expect(viewer.roles()).toEqual(['Engineering', 'View']);
    expect(viewer.canSearch()).toBeTrue();
    expect(viewer.canViewJoint()).toBeTrue();
    expect(viewer.canViewJointHistory()).toBeTrue();
    expect(viewer.canViewHistoryPage()).toBeTrue();
    expect(viewer.canReleaseEngineeringHold('pipe')).toBeTrue();
    expect(viewer.canEnterEngineeringValues('pipe')).toBeTrue();
    expect(getSignoffTypes('pipe').some(type => viewer.canSignType('pipe', type.value))).toBeFalse();
    expect(viewer.canEditFabrication('pipe')).toBeFalse();
    expect(viewer.canEditReferences('pipe')).toBeFalse();
    expect(viewer.showRestrictedWorkflowActions()).toBeTrue();
    expect(viewer.canAccessAdmin()).toBeTrue();
    expect(viewer.canMaintainAdminTables()).toBeFalse();
    expect(viewer.canOverrideRouting()).toBeTrue();
  });

  it('lets a group correct only routings it could sign as that Type', () => {
    const fit = { jointType: 'pipe' as const, id: 'fit', role: 'Fitting|Welding', signoffType: 'fit' };
    const ndt = { jointType: 'pipe' as const, id: 'root-ndt-mt', role: 'Inspector', signoffType: 'mt' };
    viewer.select('fitter');
    expect(viewer.canCorrect(fit)).toBeTrue();
    expect(viewer.canCorrect(ndt)).toBeFalse();
    viewer.select('inspector');
    expect(viewer.canCorrect(fit)).toBeFalse();
    expect(viewer.canCorrect(ndt)).toBeTrue();
    viewer.select('developer');
    expect(viewer.canCorrect(ndt)).toBeTrue();
  });

  it('allows Routing Override for Engineering, Administrators and Developer only', () => {
    for (const id of ['engineering', 'administrator', 'developer']) {
      viewer.select(id);
      expect(viewer.canOverrideRouting()).withContext(id).toBeTrue();
    }
    for (const id of ['view', 'fitter', 'welder', 'foreman', 'inspector', 'nqc-inspector', 'o63', 'o04']) {
      viewer.select(id);
      expect(viewer.canOverrideRouting()).withContext(id).toBeFalse();
    }
  });

  it('keeps hold release and engineering values from other reviewed roles', () => {
    for (const id of ['welder', 'foreman', 'inspector', 'view']) {
      viewer.select(id);
      expect(viewer.canReleaseEngineeringHold('pipe')).withContext(id).toBeFalse();
      expect(viewer.canEnterEngineeringValues('pipe')).withContext(id).toBeFalse();
    }
    viewer.select('developer');
    expect(viewer.canReleaseEngineeringHold('pipe')).toBeTrue();
    expect(viewer.canEnterEngineeringValues('pipe')).toBeTrue();
  });

  it('keeps engineering values from Administrators', () => {
    viewer.select('administrator');
    expect(viewer.canEditReferences('pipe')).toBeTrue();
    expect(viewer.canEnterEngineeringValues('pipe')).toBeFalse();
  });

  it('splits Deprogress: edit groups on open joints, Engineering and Records on Sold ones too', () => {
    for (const id of ['fitter', 'welder', 'foreman', 'inspector', 'nqc-inspector']) {
      viewer.select(id);
      expect(viewer.canDeprogress('pipe', false)).withContext(id).toBeTrue();
      expect(viewer.canDeprogress('pipe', true)).withContext(id).toBeFalse();
    }
    for (const id of ['engineering', 'o63', 'o04', 'developer', 'administrator']) {
      viewer.select(id);
      expect(viewer.canDeprogress('pipe', false)).withContext(id).toBeTrue();
      expect(viewer.canDeprogress('pipe', true)).withContext(id).toBeTrue();
    }
    viewer.select('view');
    expect(viewer.canDeprogressAny('pipe')).toBeFalse();
  });
  it('gives the former fallback actions to Developer and Administrators only, by permission', () => {
    const check = () => [viewer.canUseMyAssignments(), viewer.canUseClassicPipeWelding(), viewer.canEditReferences('pipe'),
      viewer.canUseForemanOverride('pipe'), viewer.canReleaseEngineeringHold('pipe'), viewer.canMaintainAdminTables()];
    for (const id of ['developer', 'administrator']) {
      viewer.select(id);
      expect(check()).withContext(id).toEqual([true, true, true, true, true, true]);
    }
    for (const id of ['view', 'fitter', 'welder', 'foreman', 'inspector', 'nqc-inspector', 'o63', 'o04']) {
      viewer.select(id);
      expect(check()).withContext(id).toEqual([false, false, false, false, false, false]);
    }
  });

  it('gives a group added on Admin > Groups only what is ticked', () => {
    const groups = TestBed.inject(GroupsStore);
    groups.save({ id: 'custom', name: 'Custom', description: '', personas: [], allowed: [VIEW_PERMISSION, jointPermission('pipe', EDIT_REFERENCES_PERMISSION)] });
    const person = viewer.people.find(p => p.id === 'view')!;
    const saved = person.groupIds;
    person.groupIds = ['custom'];
    try {
      viewer.select('fitter');
      viewer.select('view');
      expect(viewer.canEditReferences('pipe')).toBeTrue();
      expect(viewer.canEditReferences('structural')).toBeFalse();
      expect(viewer.canUseMyAssignments()).toBeFalse();
      expect(viewer.canUseForemanOverride('pipe')).toBeFalse();
      expect(viewer.canReleaseEngineeringHold('pipe')).toBeFalse();
      expect(viewer.canMaintainAdminTables()).toBeFalse();
    } finally {
      person.groupIds = saved;
    }
  });

  it("keeps each joint type's Sign permissions apart", () => {
    const groups = TestBed.inject(GroupsStore);
    const welding = groups.groups().find(group => group.id === WELDING_GROUP_ID)!;
    const pipeBuildUp = jointPermission('pipe', signoffPermission('weld-buildup'));
    groups.save({ ...welding, allowed: welding.allowed.filter(key => key !== pipeBuildUp) });
    viewer.select('welder');
    expect(viewer.canSignRouting({ jointType: 'pipe', id: 'root', role: 'Welding' }, 'weld-buildup')).toBeFalse();
    expect(viewer.canSignRouting({ jointType: 'structural', id: 'root', role: 'Welding' }, 'weld-buildup')).toBeTrue();
  });
});
