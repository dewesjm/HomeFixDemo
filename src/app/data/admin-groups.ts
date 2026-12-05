/* Admin → Groups: the permission list and the sample groups. A group either allows a permission
   (its key is in allowed) or doesn't. Permissions that act on a joint (the Joint, Routing, Data Entry and
   Signoff Types categories) are kept per joint type: the key in allowed is `<jointType>:<permission>`.
   Access and Administration permissions apply to every joint type. */

import { ROUTING_PERSONAS, type Role } from './roles';
import { getSignoffTypes, WELD_BUILDUP_TYPE } from './signoff-types';
import { JOINT_TYPES, JOINT_TYPE_LABELS, type JointType } from './jobs';
import { STORAGE } from './storage-keys';

interface Permission {
  key: string;
  label: string;
  category: string;
}

export interface AdminGroup {
  id: string;
  name: string;
  description: string;
  personas: Exclude<Role, 'View'>[];
  allowed: string[];
}

export const VIEW_PERMISSION = 'view';
export const JOINT_DETAILS_PERMISSION = 'joint-details';
export const JOINT_HISTORY_PERMISSION = 'joint-history';
export const HISTORY_PAGE_PERMISSION = 'history-page';

/* a joint-type permission as stored in a group's allowed */
export const jointPermission = (jointType: JointType, key: string) => `${jointType}:${key}`;

export const EDIT_FABRICATION_PERMISSION = 'edit-fabrication';
export const signoffPermission = (type: string) => `signoff:${type}`;
export const SIGN_EXCAVATION_NDT_PERMISSION = 'sign-excavation-ndt';
const NON_SIGNABLE_TYPE = 'sold';
const SIGNOFF_CATEGORY = 'Signoff Types';
const JOINT_CATEGORY = 'Joint';
export const RELEASE_ENGINEERING_HOLD_PERMISSION = 'release-engineering-hold';
export const ENGINEERING_OVERRIDE_PERMISSION = 'engineering-override';
/* Deprogress on a joint that isn't Sold, and on one that is (its routing is Sold) */
/* Admin > Routing Override: Engineering, Administrators and Developer (user 2026-12-04) */
export const ROUTING_OVERRIDE_PERMISSION = 'force-routing';
export const DEPROGRESS_PERMISSION = 'deprogress';
export const DEPROGRESS_SOLD_PERMISSION = 'deprogress-sold';

export const MANAGE_MAKEUP_PERMISSION = 'manage-makeup';
/* read-only: every makeup status and its Changes, for audit (user 2026-12-05) */
export const VIEW_MAKEUP_PERMISSION = 'view-makeup';
export const API_ACCESS_PERMISSION = 'api-access';
export const MANAGE_GROUPS_PERMISSION = 'admin-groups';
export const MAINTAIN_ADMIN_TABLES_PERMISSION = 'admin-tables';
export const MY_ASSIGNMENTS_PERMISSION = 'my-assignments';
export const CLASSIC_PIPE_WELDING_PERMISSION = 'classic-pipe-welding';
export const EDIT_REFERENCES_PERMISSION = 'edit-references';
export const FOREMAN_OVERRIDE_PERMISSION = 'foreman-override';

const PERMISSIONS: Permission[] = [
  { key: API_ACCESS_PERMISSION, label: 'API access', category: 'Access' },
  { key: VIEW_PERMISSION, label: 'Search records', category: 'Access' },
  { key: HISTORY_PAGE_PERMISSION, label: 'View History page', category: 'Access' },
  { key: MANAGE_MAKEUP_PERMISSION, label: 'Manage Makeup', category: 'Access' },
  { key: VIEW_MAKEUP_PERMISSION, label: 'View Makeup', category: 'Access' },
  { key: MY_ASSIGNMENTS_PERMISSION, label: 'My Assignments', category: 'Access' },
  { key: CLASSIC_PIPE_WELDING_PERMISSION, label: 'Classic Pipe Welding', category: 'Access' },
  { key: JOINT_DETAILS_PERMISSION, label: 'View Joint Details', category: JOINT_CATEGORY },
  { key: JOINT_HISTORY_PERMISSION, label: 'Joint History button', category: JOINT_CATEGORY },
  { key: ROUTING_OVERRIDE_PERMISSION, label: 'Routing Override', category: 'Routing' },
  { key: DEPROGRESS_PERMISSION, label: 'Deprogress', category: 'Routing' },
  { key: DEPROGRESS_SOLD_PERMISSION, label: 'Deprogress Sold', category: 'Routing' },
  { key: RELEASE_ENGINEERING_HOLD_PERMISSION, label: 'Release Engineering Hold', category: 'Routing' },
  { key: EDIT_FABRICATION_PERMISSION, label: 'Edit fabrication fields', category: 'Data Entry' },
  { key: ENGINEERING_OVERRIDE_PERMISSION, label: 'Engineering Override', category: 'Data Entry' },
  { key: EDIT_REFERENCES_PERMISSION, label: 'Edit References', category: 'Data Entry' },
  { key: FOREMAN_OVERRIDE_PERMISSION, label: 'Foreman Override', category: 'Data Entry' },
  { key: MANAGE_GROUPS_PERMISSION, label: 'Manage groups and permissions', category: 'Administration' },
  { key: MAINTAIN_ADMIN_TABLES_PERMISSION, label: 'Maintain other admin tables', category: 'Administration' },
];

function allPermissions(): string[] {
  return PERMISSION_CATEGORIES.flatMap(category => isJointTypeCategory(category)
    ? JOINT_TYPES.flatMap(jointType => permissionsIn(category, jointType).map(permission => permission.key))
    : permissionsIn(category).map(permission => permission.key));
}

/* Developer gets every permission; Administrators every one except these */
const DEVELOPER_ONLY_PERMISSIONS = [API_ACCESS_PERMISSION, ...JOINT_TYPES.map(t => jointPermission(t, ENGINEERING_OVERRIDE_PERMISSION))];

function privilegedPermissions(id: string): string[] {
  return allPermissions().filter(key => id === DEVELOPER_GROUP_ID || !DEVELOPER_ONLY_PERMISSIONS.includes(key));
}

const SHARED_CATEGORIES = ['Access', 'Administration'];
export const PERMISSION_CATEGORIES = ['Access', JOINT_CATEGORY, 'Routing', 'Data Entry', SIGNOFF_CATEGORY, 'Administration'];

/* the categories kept per joint type */
export function isJointTypeCategory(category: string): boolean {
  return !SHARED_CATEGORIES.includes(category);
}

/* a category's permissions; a joint-type category needs the joint type, and its keys are that type's */
export function permissionsIn(category: string, jointType: JointType = 'pipe'): Permission[] {
  const listed = category === SIGNOFF_CATEGORY
    ? [
      ...getSignoffTypes(jointType).filter(type => type.value !== NON_SIGNABLE_TYPE)
        .map(type => ({ key: signoffPermission(type.value), label: `Sign ${type.label}`, category })),
      { key: SIGN_EXCAVATION_NDT_PERMISSION, label: 'Sign Excavation NDT', category },
    ]
    : PERMISSIONS.filter(p => p.category === category);
  return isJointTypeCategory(category) ? listed.map(p => ({ ...p, key: jointPermission(jointType, p.key) })) : listed;
}

/* a permission's name for Change History: joint-type ones start with their joint type ("Structural: Deprogress") */
export function permissionLabel(key: string): string {
  for (const category of PERMISSION_CATEGORIES) {
    for (const jointType of isJointTypeCategory(category) ? JOINT_TYPES : ['pipe' as const]) {
      const found = permissionsIn(category, jointType).find(permission => permission.key === key);
      if (found) return isJointTypeCategory(category) ? `${JOINT_TYPE_LABELS[jointType]}: ${found.label}` : found.label;
    }
  }
  return key;
}

/* the categories the group has anything in for this joint type (plus the shared ones), each with its
   allowed permission labels, in permission-list order */
export function permissionSummary(allowed: readonly string[], jointType: JointType): { category: string; labels: string[] }[] {
  return PERMISSION_CATEGORIES
    .map(category => ({
      category,
      labels: permissionsIn(category, jointType).filter(p => allowed.includes(p.key)).map(p => p.label),
    }))
    .filter(line => line.labels.length);
}

/* a sample group's allowed: its shared permissions, plus its joint permissions for every joint type that has
   them (the same list for each type; a Sign permission only where the joint type has that Type) */
function sampleAllowed(shared: string[], perJointType: string[]): string[] {
  return [...shared, ...JOINT_TYPES.flatMap(jointType => {
    const offered = new Set(PERMISSION_CATEGORIES.filter(isJointTypeCategory)
      .flatMap(category => permissionsIn(category, jointType).map(p => p.key)));
    return perJointType.map(key => jointPermission(jointType, key)).filter(key => offered.has(key));
  })];
}

export const DEVELOPER_GROUP_ID = 'developer';
export const ADMINISTRATORS_GROUP_ID = 'g1';
export const VIEW_GROUP_ID = 'g10';
export const FITTING_GROUP_ID = 'g2';
export const WELDING_GROUP_ID = 'g3';
export const FOREMAN_GROUP_ID = 'g4';
export const INSPECTOR_GROUP_ID = 'g5';
export const NQC_INSPECTOR_GROUP_ID = 'g6';
export const O63_RECORDS_GROUP_ID = 'g7';
export const O04_RECORDS_GROUP_ID = 'g8';
export const ENGINEERING_GROUP_ID = 'g9';

const VIEW_PERMISSIONS = [VIEW_PERMISSION, HISTORY_PAGE_PERMISSION];
const JOINT_READ_PERMISSIONS = [JOINT_DETAILS_PERMISSION, JOINT_HISTORY_PERMISSION];
const INSPECTOR_JOINT_PERMISSIONS = [
  ...JOINT_READ_PERMISSIONS, EDIT_FABRICATION_PERMISSION, DEPROGRESS_PERMISSION, SIGN_EXCAVATION_NDT_PERMISSION,
  ...['fitup-insp', 'vt', '5x', 'mt', 'pt', 'ut', 'rt'].map(signoffPermission),
];

/* built when first needed: the Sign permissions read each joint type's Signoff Types */
function sampleGroups(): AdminGroup[] {
  const signs = (...types: string[]) => types.map(signoffPermission);
  return [
    { id: DEVELOPER_GROUP_ID, name: 'Developer', description: 'Full access to the demo.',
      personas: ROUTING_PERSONAS, allowed: [] },
    { id: ADMINISTRATORS_GROUP_ID, name: 'Administrators', description: 'Full Weld Record workflow and administration access.',
      personas: ROUTING_PERSONAS, allowed: [] },
    { id: FITTING_GROUP_ID, name: 'Fitting', description: 'Fitters who handle Fit.',
      personas: ['Fitting'], allowed: sampleAllowed([VIEW_PERMISSION],
        [...JOINT_READ_PERMISSIONS, EDIT_FABRICATION_PERMISSION, DEPROGRESS_PERMISSION, ...signs('fit')]) },
    { id: WELDING_GROUP_ID, name: 'Welding', description: 'Welders who handle welding routings.',
      personas: ['Welding'], allowed: sampleAllowed(VIEW_PERMISSIONS, [
        ...JOINT_READ_PERMISSIONS, EDIT_FABRICATION_PERMISSION, DEPROGRESS_PERMISSION,
        ...signs(WELD_BUILDUP_TYPE, 'tack', 'deferred-tack', 'root', 'interim', 'final-weld'),
      ]) },
    { id: FOREMAN_GROUP_ID, name: 'Foreman', description: 'Foremen who handle fit-up and repair routings.',
      personas: ['Foreman'], allowed: sampleAllowed([...VIEW_PERMISSIONS, MANAGE_MAKEUP_PERMISSION],
        [...JOINT_READ_PERMISSIONS, DEPROGRESS_PERMISSION, ...signs('fitup-insp', 'fitup-release', 'repair')]) },
    { id: INSPECTOR_GROUP_ID, name: 'Inspector', description: 'Inspectors who handle inspection routings.',
      personas: ['Inspector'], allowed: sampleAllowed(VIEW_PERMISSIONS, INSPECTOR_JOINT_PERMISSIONS) },
    { id: NQC_INSPECTOR_GROUP_ID, name: 'NQC Inspector', description: 'Inspectors who handle NQC inspection routings.',
      personas: ['NQC Inspector'], allowed: sampleAllowed(VIEW_PERMISSIONS, [...INSPECTOR_JOINT_PERMISSIONS, ...signs('pre-fit')]) },
    { id: O63_RECORDS_GROUP_ID, name: 'O63 Records', description: 'O63 records reviewers.',
      personas: ['O63 Records'], allowed: sampleAllowed(VIEW_PERMISSIONS,
        [...JOINT_READ_PERMISSIONS, DEPROGRESS_PERMISSION, DEPROGRESS_SOLD_PERMISSION, ...signs('review-o63')]) },
    { id: O04_RECORDS_GROUP_ID, name: 'O04 Records', description: 'O04 records reviewers.',
      personas: ['O04 Records'], allowed: sampleAllowed(VIEW_PERMISSIONS,
        [...JOINT_READ_PERMISSIONS, DEPROGRESS_PERMISSION, DEPROGRESS_SOLD_PERMISSION, ...signs('review-o04')]) },
    { id: ENGINEERING_GROUP_ID, name: 'Engineering', description: 'Engineers who release Engineering Holds and enter engineering values on welding routings.',
      personas: ['Engineering'], allowed: sampleAllowed(VIEW_PERMISSIONS, [
        ...JOINT_READ_PERMISSIONS, ROUTING_OVERRIDE_PERMISSION, DEPROGRESS_PERMISSION, DEPROGRESS_SOLD_PERMISSION,
        RELEASE_ENGINEERING_HOLD_PERMISSION, ENGINEERING_OVERRIDE_PERMISSION,
      ]) },
    { id: VIEW_GROUP_ID, name: 'View', description: 'Search Weld Record and review Makeup.',
      personas: [], allowed: sampleAllowed([...VIEW_PERMISSIONS, VIEW_MAKEUP_PERMISSION], JOINT_READ_PERMISSIONS) },
  ];
}

export function isPrivilegedGroup(id: string): boolean {
  return id === DEVELOPER_GROUP_ID || id === ADMINISTRATORS_GROUP_ID;
}

export function loadGroups(): AdminGroup[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE.adminGroups) ?? 'null');
    if (Array.isArray(saved)) return withPrivilegedPermissions(saved);
  } catch { /* use the sample groups */ }
  return withPrivilegedPermissions(sampleGroups());
}

export function withPrivilegedPermissions(groups: AdminGroup[]): AdminGroup[] {
  return groups.map(group => isPrivilegedGroup(group.id)
    ? { ...group, personas: ROUTING_PERSONAS, allowed: privilegedPermissions(group.id) }
    : group);
}

export function saveGroups(groups: AdminGroup[]) {
  localStorage.setItem(STORAGE.adminGroups, JSON.stringify(groups));
}
