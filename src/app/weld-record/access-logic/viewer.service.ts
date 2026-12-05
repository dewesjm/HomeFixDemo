import { DestroyRef, Injectable, NgZone, computed, effect, inject, signal } from '@angular/core';
import { API_ACCESS_PERMISSION, CLASSIC_PIPE_WELDING_PERMISSION, EDIT_REFERENCES_PERMISSION, FOREMAN_OVERRIDE_PERMISSION, MY_ASSIGNMENTS_PERMISSION, ROUTING_OVERRIDE_PERMISSION, DEPROGRESS_PERMISSION, DEPROGRESS_SOLD_PERMISSION, DEVELOPER_GROUP_ID, EDIT_FABRICATION_PERMISSION, ENGINEERING_GROUP_ID, ENGINEERING_OVERRIDE_PERMISSION, RELEASE_ENGINEERING_HOLD_PERMISSION, FOREMAN_GROUP_ID, HISTORY_PAGE_PERMISSION, INSPECTOR_GROUP_ID, isPrivilegedGroup, JOINT_DETAILS_PERMISSION, JOINT_HISTORY_PERMISSION, MAINTAIN_ADMIN_TABLES_PERMISSION, MANAGE_GROUPS_PERMISSION, MANAGE_MAKEUP_PERMISSION, VIEW_MAKEUP_PERMISSION, NQC_INSPECTOR_GROUP_ID, O04_RECORDS_GROUP_ID, O63_RECORDS_GROUP_ID, SIGN_EXCAVATION_NDT_PERMISSION, VIEW_PERMISSION, VIEW_GROUP_ID, WELDING_GROUP_ID, jointPermission, signoffPermission } from '../../data/admin-groups';
import { DEFAULT_DEMO_PERSON, DEMO_PEOPLE, demoPersonName } from '../../data/demo-people';
import { ROLES, type Role } from '../../data/roles';
import { findSignoffType } from '../../data/signoff-types';
import { JOINT_TYPES, type JointType } from '../../data/jobs';
import { isExcavationNdtStageId } from '../../data/welding-step-ids';
import type { WorkflowStage } from '../model/workflow-types';
import { STORAGE } from '../../data/storage-keys';
import { closesJoint } from '../routing-logic/current-routing';
import { makeupStatuses, refreshMakeupStatuses } from '../../data/makeup-statuses';
import { makeupState, makeupDate } from '../makeup-logic/makeup-rules';
import type { SignoffAttribution } from '../model/history';
import { GroupsStore } from './groups.store';

const GROUPS_WITH_RESTRICTION_MESSAGES = [
  WELDING_GROUP_ID, FOREMAN_GROUP_ID, INSPECTOR_GROUP_ID, NQC_INSPECTOR_GROUP_ID,
  O04_RECORDS_GROUP_ID, O63_RECORDS_GROUP_ID, ENGINEERING_GROUP_ID,
];

@Injectable({ providedIn: 'root' })
export class ViewerService {
  private readonly groups = inject(GroupsStore).groups;
  private readonly currentId = signal(localStorage.getItem(STORAGE.viewer));

  readonly people = DEMO_PEOPLE;
  readonly person = computed(() => this.people.find(person => person.id === this.currentId()) ?? DEFAULT_DEMO_PERSON);
  readonly memberships = computed(() => this.groups().filter(group => this.person().groupIds.includes(group.id)));
  private readonly selectedStatusId = signal('');
  private readonly today = signal(makeupDate());
  readonly activeMakeupStatuses = computed(() => makeupStatuses().filter(entry =>
    entry.personId === this.person().id && makeupState(entry, this.today()) === 'Active' &&
    this.isMakeupForeman(entry.foremanId)));
  readonly actingStatus = computed(() => this.activeMakeupStatuses().find(entry => entry.id === this.selectedStatusId()));
  readonly actingLabel = computed(() => {
    const entry = this.actingStatus();
    return entry ? 'Foreman for ' + this.personName(entry.foremanId) : '';
  });
  private readonly signoffGroups = computed(() => this.actingStatus()
    ? this.groups().filter(group => group.id === FOREMAN_GROUP_ID)
    : this.memberships());

  readonly hasFullWorkflowAccess = computed(() => this.memberships().some(group => isPrivilegedGroup(group.id)));
  readonly permissions = computed(() => new Set(this.memberships().flatMap(group => group.allowed)));
  readonly isViewOnly = computed(() => this.memberships().every(group => group.id === VIEW_GROUP_ID));
  readonly showRestrictedWorkflowActions = computed(() => this.memberships().some(group => GROUPS_WITH_RESTRICTION_MESSAGES.includes(group.id)));
  /* each its own permission on Admin > Groups (user 2026-12-04, option b; no fallback for other groups) */
  readonly canUseMyAssignments = computed(() => this.permissions().has(MY_ASSIGNMENTS_PERMISSION));
  readonly canUseClassicPipeWelding = computed(() => this.permissions().has(CLASSIC_PIPE_WELDING_PERMISSION));
  canEditReferences(jointType: JointType): boolean { return this.hasFor(EDIT_REFERENCES_PERMISSION, jointType); }
  canUseForemanOverride(jointType: JointType): boolean { return this.hasFor(FOREMAN_OVERRIDE_PERMISSION, jointType); }
  readonly canManageMakeup = computed(() => this.isMakeupForeman(this.person().id));
  /* every makeup status and its Changes, read-only: Developer, or the View Makeup permission */
  readonly canReviewAllMakeup = computed(() => this.memberships().some(group => group.id === DEVELOPER_GROUP_ID) ||
    this.permissions().has(VIEW_MAKEUP_PERMISSION));
  readonly hasMakeupStatus = computed(() => makeupStatuses().some(entry => entry.personId === this.person().id));
  readonly canViewMakeup = computed(() => this.canReviewAllMakeup() || this.canManageMakeup() || this.hasMakeupStatus());
  canEditFabrication(jointType: JointType): boolean { return this.hasFor(EDIT_FABRICATION_PERMISSION, jointType); }
  canReleaseEngineeringHold(jointType: JointType): boolean { return this.hasFor(RELEASE_ENGINEERING_HOLD_PERMISSION, jointType); }
  /* type engineering values (GWP, WTN, process, preheat/interpass, filler) on welding routings the
     external system sent nothing for, kept without signing: only groups with the Engineering Override
     permission (Engineering, Developer; Administrators don't get it, admin-groups.ts) */
  canEnterEngineeringValues(jointType: JointType): boolean { return this.hasFor(ENGINEERING_OVERRIDE_PERMISSION, jointType); }
  /* Deprogress needs Deprogress, or Deprogress Sold when the joint's routing is Sold (Admin > Groups) */
  canDeprogress(jointType: JointType, sold: boolean): boolean {
    return this.hasFor(sold ? DEPROGRESS_SOLD_PERMISSION : DEPROGRESS_PERMISSION, jointType);
  }
  canDeprogressAny(jointType: JointType): boolean {
    return this.hasFor(DEPROGRESS_PERMISSION, jointType) || this.hasFor(DEPROGRESS_SOLD_PERMISSION, jointType);
  }
  readonly canManageGroups = computed(() => this.permissions().has(MANAGE_GROUPS_PERMISSION));
  readonly canMaintainAdminTables = computed(() =>
    this.permissions().has(MAINTAIN_ADMIN_TABLES_PERMISSION));
  /* Admin > Routing Override and the setRouting call (Routing Override permission); no joint type = any */
  canOverrideRouting(jointType?: JointType): boolean { return this.hasFor(ROUTING_OVERRIDE_PERMISSION, jointType); }
  readonly canAccessAdmin = computed(() =>
    this.canManageGroups() || this.canMaintainAdminTables() || this.canOverrideRouting() || this.canAccessApi());
  readonly canSearch = computed(() => this.permissions().has(VIEW_PERMISSION));
  /* no joint type = any joint type (a page listing joints without a joint type) */
  canViewJoint(jointType?: JointType): boolean { return this.hasFor(JOINT_DETAILS_PERMISSION, jointType); }
  canViewJointHistory(jointType?: JointType): boolean { return this.hasFor(JOINT_HISTORY_PERMISSION, jointType); }
  readonly canViewHistoryPage = computed(() => this.permissions().has(HISTORY_PAGE_PERMISSION));
  readonly canAccessApi = computed(() => this.permissions().has(API_ACCESS_PERMISSION));
  readonly canAccessWeldRecordServices = computed(() => this.canAccessApi() || this.canManageMakeup());
  readonly roles = computed(() => {
    const personas = new Set(this.signoffGroups().flatMap(group => group.personas));
    return ROLES.filter(role => role === 'View' ? this.permissions().has(VIEW_PERMISSION) : personas.has(role));
  });

  readonly defaultRole = computed<Role | null>(() => {
    const roles = this.roles();
    if (this.actingStatus() && roles.includes('Foreman')) return 'Foreman';
    if (this.hasFullWorkflowAccess() && roles.includes('View')) return 'View';
    return roles[0] ?? null;
  });

  canSignType(jointType: JointType, type: string): boolean {
    return this.hasFullWorkflowAccess() || (!!findSignoffType(jointType, type) &&
      this.signoffGroups().some(group => group.allowed.includes(jointPermission(jointType, signoffPermission(type)))));
  }

  /* a group signs a routing as a Type when it has that Type's permission (Admin > Groups; Excavation NDT
     has its own) and one of its personas is the routing's persona on this joint (Admin > Routing
     Settings Persona and persona rules; "A|B" names several) */
  canSignRouting(stage: Pick<WorkflowStage, 'jointType' | 'id' | 'role'>, type: string): boolean {
    if (closesJoint(stage.id)) return false;
    if (this.hasFullWorkflowAccess()) return true;
    if (!findSignoffType(stage.jointType, type)) return false;

    const permission = jointPermission(stage.jointType, isExcavationNdtStageId(stage.id) ? SIGN_EXCAVATION_NDT_PERMISSION : signoffPermission(type));
    const personas = (stage.role ?? '').split('|').filter(Boolean);
    return this.signoffGroups().some(group =>
      group.allowed.includes(permission) && group.personas.some(persona => personas.includes(persona)));
  }

  /* Correct a signed routing: whoever could sign that routing as the Type it was signed as (user
     2026-12-04: edit users correct only what they can otherwise edit, so a fitter can't correct NDT) */
  canCorrect(stage: Pick<WorkflowStage, 'jointType' | 'id' | 'role' | 'signoffType'>): boolean {
    return this.canSignRouting(stage, stage.signoffType);
  }

  constructor() {
    const zone = inject(NgZone);
    const timer = zone.runOutsideAngular(() => setInterval(() => {
      const date = makeupDate();
      if (date !== this.today()) zone.run(() => this.today.set(date));
    }, 30_000));
    window.addEventListener('storage', refreshMakeupStatuses);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      window.removeEventListener('storage', refreshMakeupStatuses);
    });
    effect(() => {
      if (this.selectedStatusId() && !this.actingStatus()) this.selectedStatusId.set('');
    });
  }

  /* a joint-type permission (Admin > Groups) for this joint type, or for any joint type when none is given */
  private hasFor(key: string, jointType?: JointType): boolean {
    const allowed = this.permissions();
    return (jointType ? [jointType] : JOINT_TYPES).some(type => allowed.has(jointPermission(type, key)));
  }

  private isMakeupForeman(id: string): boolean {
    return !!this.people.find(person => person.id === id)?.groupIds.includes(FOREMAN_GROUP_ID) &&
      this.groups().some(group => group.id === FOREMAN_GROUP_ID && group.allowed.includes(MANAGE_MAKEUP_PERMISSION));
  }

  personName(id: string): string {
    const person = this.people.find(candidate => candidate.id === id);
    return person ? demoPersonName(person) : id;
  }

  selectActingStatus(id: string): void {
    this.today.set(makeupDate());
    this.selectedStatusId.set(this.activeMakeupStatuses().some(entry => entry.id === id) ? id : '');
  }

  signoffAttribution(): SignoffAttribution | null {
    const selected = this.selectedStatusId();
    this.today.set(makeupDate());
    const acting = this.actingStatus();
    if (selected && !acting) return null;
    return {
      signerId: this.person().id,
      signerName: demoPersonName(this.person()),
      ...(acting ? { foremanId: acting.foremanId, foremanName: this.personName(acting.foremanId), makeupStatusId: acting.id } : {}),
    };
  }

  select(id: string) {
    if (!this.people.some(person => person.id === id)) return;
    localStorage.setItem(STORAGE.viewer, id);
    this.selectedStatusId.set('');
    this.currentId.set(id);
  }
}
