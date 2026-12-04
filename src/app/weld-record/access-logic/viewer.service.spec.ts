import { TestBed } from '@angular/core/testing';
import { getSignoffTypes } from '../../data/signoff-types';
import { EDIT_REFERENCES_PERMISSION, VIEW_PERMISSION } from '../../data/admin-groups';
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
    expect(viewer.canReleaseEngineeringHold()).toBeTrue();
    expect(viewer.canEnterEngineeringValues()).toBeTrue();
    expect(getSignoffTypes('pipe').some(type => viewer.canSignType('pipe', type.value))).toBeFalse();
    expect(viewer.canEditFabrication()).toBeFalse();
    expect(viewer.canEditReferences()).toBeFalse();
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
      expect(viewer.canReleaseEngineeringHold()).withContext(id).toBeFalse();
      expect(viewer.canEnterEngineeringValues()).withContext(id).toBeFalse();
    }
    viewer.select('developer');
    expect(viewer.canReleaseEngineeringHold()).toBeTrue();
    expect(viewer.canEnterEngineeringValues()).toBeTrue();
  });

  it('keeps engineering values from Administrators', () => {
    viewer.select('administrator');
    expect(viewer.canEditReferences()).toBeTrue();
    expect(viewer.canEnterEngineeringValues()).toBeFalse();
  });

  it('splits Deprogress: edit groups on open joints, Engineering and Records on Sold ones too', () => {
    for (const id of ['fitter', 'welder', 'foreman', 'inspector', 'nqc-inspector']) {
      viewer.select(id);
      expect(viewer.canDeprogress(false)).withContext(id).toBeTrue();
      expect(viewer.canDeprogress(true)).withContext(id).toBeFalse();
    }
    for (const id of ['engineering', 'o63', 'o04', 'developer', 'administrator']) {
      viewer.select(id);
      expect(viewer.canDeprogress(false)).withContext(id).toBeTrue();
      expect(viewer.canDeprogress(true)).withContext(id).toBeTrue();
    }
    viewer.select('view');
    expect(viewer.canDeprogressAny()).toBeFalse();
  });
  it('gives the former fallback actions to Developer and Administrators only, by permission', () => {
    const check = () => [viewer.canUseMyAssignments(), viewer.canUseClassicPipeWelding(), viewer.canEditReferences(),
      viewer.canUseForemanOverride(), viewer.canReleaseEngineeringHold(), viewer.canMaintainAdminTables()];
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
    groups.save({ id: 'custom', name: 'Custom', description: '', personas: [], allowed: [VIEW_PERMISSION, EDIT_REFERENCES_PERMISSION] });
    const person = viewer.people.find(p => p.id === 'view')!;
    const saved = person.groupIds;
    person.groupIds = ['custom'];
    try {
      viewer.select('fitter');
      viewer.select('view');
      expect(viewer.canEditReferences()).toBeTrue();
      expect(viewer.canUseMyAssignments()).toBeFalse();
      expect(viewer.canUseForemanOverride()).toBeFalse();
      expect(viewer.canReleaseEngineeringHold()).toBeFalse();
      expect(viewer.canMaintainAdminTables()).toBeFalse();
    } finally {
      person.groupIds = saved;
    }
  });
});
