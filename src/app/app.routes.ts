/* route table */
import { AdminRepairCodesComponent } from './weld-record/admin/repair-codes/repair-codes.component';
import { AdminWeldColorsComponent } from './weld-record/admin/weld-colors/weld-colors.component';
import { AdminServicesComponent } from './weld-record/admin/services/services.component';
import { ViewerService } from './weld-record/access-logic/viewer.service';
import { DetailsJointType } from './weld-record/joint-link-logic/joint-route';
import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { canDeactivateGuard } from './shared/can-deactivate.guard';
import { featureToggles } from './data/feature-toggles';
import { PipeWeldingClassicPageComponent } from './future/weld-record/pipe-welding-classic-page/pipe-welding-classic-page.component';
import { HistoryPageComponent } from './weld-record/history-page/history-page.component';
import { PipeWeldingPageComponent } from './weld-record/pipe-welding-page/pipe-welding-page.component';
import { NonNumberedJointsPageComponent } from './weld-record/non-numbered-joints-page/non-numbered-joints-page.component';
import { StructuralWeldingPageComponent } from './weld-record/structural-welding-page/structural-welding-page.component';
import { JointPageComponent } from './weld-record/joint-page/joint-page.component';
import { JointTypeSettingsPageComponent } from './weld-record/admin/joint-type-settings/joint-type-settings-page.component';
import { AdminRoutingSettingsComponent } from './weld-record/admin/routing-settings/routing-settings.component';
import { AdminAttributeCodesComponent } from './weld-record/admin/attribute-codes/attribute-codes.component';
import { AdminAttributeCodeExceptionsComponent } from './weld-record/admin/attribute-code-exceptions/attribute-code-exceptions.component';
import { AdminRoutingOverrideComponent } from './weld-record/admin/routing-override/routing-override.component';
import { AdminPenetrantTypesComponent } from './weld-record/admin/penetrant-types/penetrant-types.component';
import { AdminDefectCodesComponent } from './weld-record/admin/defect-codes/defect-codes.component';
import { AdminInspectionProceduresComponent } from './weld-record/admin/inspection-procedures/inspection-procedures.component';
import { AdminLocationsComponent } from './weld-record/admin/locations/locations.component';
import { AdminShipLocationsComponent } from './weld-record/admin/ship-locations/ship-locations.component';
import { ImportShipLocationsComponent } from './weld-record/admin/ship-locations/import-ship-locations.component';
import { AdminSignoffTypesComponent } from './weld-record/admin/signoff-types/signoff-types.component';
import { AdminSignoffTypeRoutingComponent } from './weld-record/admin/signoff-type-routing/signoff-type-routing.component';
import { AdminSignoffFormFieldsComponent } from './weld-record/admin/signoff-form-fields/signoff-form-fields.component';
import { AdminSignoffTypeFormsComponent } from './weld-record/admin/signoff-type-forms/signoff-type-forms.component';
import { AdminBannerComponent } from './weld-record/admin/banner/banner.component';
import { AdminJointDesignsComponent } from './weld-record/admin/joint-designs/joint-designs.component';
import { AdminGroupsComponent } from './weld-record/admin/groups/groups.component';
import { AdminMaterialTraceabilityComponent } from './weld-record/admin/material-traceability/material-traceability.component';
import { AdminMaterialClassificationComponent } from './weld-record/admin/material-classification/material-classification.component';
import { AdminQuickLinksComponent } from './weld-record/admin/quick-links/quick-links.component';
import { AdminFeatureTogglesComponent } from './weld-record/admin/feature-toggles/feature-toggles.component';
import { ChangelogComponent } from './changelog/changelog.component';
import { SystemMapComponent } from './system-map/system-map.component';
import { AdminQualificationsComponent } from './weld-record/admin/qualifications/qualifications.component';
import { MakeupPageComponent } from './weld-record/makeup-page/makeup-page.component';
import { MyAssignmentsPageComponent } from './future/weld-record/my-assignments-page/my-assignments-page.component';
import { WeldPlanningListComponent } from './future/weld-planning/weld-planning-list.component';
import { WeldPlanningFormComponent } from './future/weld-planning/weld-planning-form.component';
import { WeldPlanningDetailComponent } from './future/weld-planning/weld-planning-detail.component';
import { WeldPlanningAdminComponent } from './future/weld-planning/weld-planning-admin.component';
import { WeldPlanningMassEditComponent } from './future/weld-planning/weld-planning-mass-edit.component';
import { WeldPlanningSearchComponent } from './future/weld-planning/weld-planning-search.component';
import { ExternalLoadsComponent } from './future/weld-planning/external-loads/external-loads.component';
import { ProcedureLookupComponent } from './future/weld-engineering/procedure-lookup/procedure-lookup.component';
import { ProcedureDetailComponent } from './future/weld-engineering/procedure-detail/procedure-detail.component';
import { ManageProceduresComponent } from './future/weld-engineering/admin/manage-procedures/manage-procedures.component';
import { ProcedureFormComponent } from './future/weld-engineering/admin/manage-procedures/procedure-form.component';
import { LoadProceduresComponent } from './future/weld-engineering/admin/load-procedures/load-procedures.component';
import { ProcedureSectionsComponent } from './future/weld-engineering/admin/procedure-sections/procedure-sections.component';
import { ServicesComponent } from './future/weld-engineering/admin/services/services.component';


const requireWeldRecordAccess = (allowed: (viewer: ViewerService) => boolean): CanActivateFn =>
  () => allowed(inject(ViewerService)) || inject(Router).parseUrl('/pipe-welding');

const requireAdminTablesAccess = requireWeldRecordAccess(viewer => viewer.canMaintainAdminTables());

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'pipe-welding' },
  { path: 'offline/prepare', title: 'EWR - Prepare for offline use',
    loadComponent: () => import('./weld-record/offline-prepare-page/offline-prepare-page.component').then(m => m.OfflinePreparePageComponent) },
  { path: 'offline/joints/:hull/:drawing/:joint', title: 'EWR - Offline Joint Details',
    loadComponent: () => import('./weld-record/offline-joint-page/offline-joint-page.component').then(m => m.OfflineJointPageComponent),
    canActivate: [requireWeldRecordAccess(viewer => viewer.canViewJoint('pipe'))] },
  /* Pipe Welding is the Advanced Search page */
  { path: 'pipe-welding', component: PipeWeldingPageComponent, title: 'EWR - Pipe Welding' },
  { path: 'structural-welding', component: StructuralWeldingPageComponent, title: 'EWR - Structural Welding' },
  /* switched off unless Admin > Feature Toggles > Non-Numbered Joints page is on */
  { path: 'non-numbered-joints', component: NonNumberedJointsPageComponent, title: 'EWR - Non-Numbered Joints',
    canActivate: [() => featureToggles().nonNumberedJoints || inject(Router).parseUrl('/pipe-welding')] },
  /* the old Pipe Welding table, switched off unless Admin > Feature Toggles > Classic Pipe Welding page
     is on; kept so it can be turned back on without a rewrite */
  { path: 'pipe-welding-classic', component: PipeWeldingClassicPageComponent, title: 'EWR - Pipe Welding (Classic)',
    canActivate: [requireWeldRecordAccess(viewer => viewer.canUseClassicPipeWelding()), () => featureToggles().classicPipeWelding || inject(Router).parseUrl('/pipe-welding')] },
  /* switched off unless Admin > Feature Toggles > My Assignments page is on; kept so it can be turned
     back on without a rewrite */
  { path: 'assignments', component: MyAssignmentsPageComponent, title: 'EWR - My Assignments',
    canActivate: [requireWeldRecordAccess(viewer => viewer.canUseMyAssignments()), () => featureToggles().myAssignments || inject(Router).parseUrl('/pipe-welding')] },
  { path: 'history', component: HistoryPageComponent, title: 'EWR - History',
    canActivate: [requireWeldRecordAccess(viewer => viewer.canViewHistoryPage())] },
  /* one joint's History, by hull + drawing + joint like its Joint Details link; needs Joint History for that type */
  ...(['pipe', 'structural'] as DetailsJointType[]).map(jointType => ({
    path: `history/${jointType === 'pipe' ? 'jobs' : 'structural'}/:hull/:drawing/:joint`, component: HistoryPageComponent,
    title: 'EWR - History', data: { jointType },
    canActivate: [requireWeldRecordAccess(viewer => viewer.canViewJointHistory(jointType))],
  })),
  { path: 'makeup', component: MakeupPageComponent, title: 'EWR - Makeup', canActivate: [requireWeldRecordAccess(viewer => viewer.canViewMakeup())] },
  { path: 'admin/routing-settings', component: JointTypeSettingsPageComponent, data: { page: AdminRoutingSettingsComponent }, title: 'EWR - Routing Settings', canActivate: [requireAdminTablesAccess] },
  /* not in the menu: attribute codes are another system's; the table is kept for code -> description */
  { path: 'admin/attribute-codes', component: AdminAttributeCodesComponent, title: 'EWR - Attribute Codes', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/attribute-code-exceptions', component: AdminAttributeCodeExceptionsComponent, title: 'EWR - Attribute Code Exceptions', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/routing-override', component: AdminRoutingOverrideComponent, title: 'EWR - Routing Override', canActivate: [requireWeldRecordAccess(viewer => viewer.canOverrideRouting())] },
  { path: 'admin/penetrant-types', component: AdminPenetrantTypesComponent, title: 'EWR - Penetrant Types', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/inspection-procedures', component: AdminInspectionProceduresComponent, title: 'EWR - Inspection Procedures', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/defect-codes', component: AdminDefectCodesComponent, title: 'EWR - Defect Codes', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/locations',    component: AdminLocationsComponent,       title: 'EWR - Locations', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/ship-locations', component: AdminShipLocationsComponent, title: 'EWR - Ship Locations', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/ship-locations/import', component: ImportShipLocationsComponent, title: 'EWR - Import Ship Locations', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/signoff-types', component: JointTypeSettingsPageComponent, data: { page: AdminSignoffTypesComponent }, title: 'EWR - Signoff Types', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/signoff-type-routing', component: JointTypeSettingsPageComponent, data: { page: AdminSignoffTypeRoutingComponent }, title: 'EWR - Signoff Type to Routing', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/signoff-form-fields', component: AdminSignoffFormFieldsComponent, title: 'EWR - Signoff Form Fields', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/signoff-type-forms', component: JointTypeSettingsPageComponent, data: { page: AdminSignoffTypeFormsComponent }, title: 'EWR - Signoff Type Forms', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/repair-codes', component: AdminRepairCodesComponent, title: 'EWR - Repair Codes', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/weld-colors', component: AdminWeldColorsComponent, title: 'EWR - Weld Colors', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/services', component: AdminServicesComponent, title: 'EWR - Services',
    canActivate: [() => inject(ViewerService).canAccessWeldRecordServices() || inject(Router).parseUrl('/pipe-welding')] },
  { path: 'admin/banner', component: AdminBannerComponent, title: 'EWR - Banner', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/joint-designs', component: AdminJointDesignsComponent, title: 'EWR - Joint Designs', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/groups', component: JointTypeSettingsPageComponent, data: { page: AdminGroupsComponent }, title: 'EWR - Groups', canActivate: [requireWeldRecordAccess(viewer => viewer.canManageGroups())] },
  { path: 'admin/qualifications', component: AdminQualificationsComponent, title: 'EWR - Qualifications', canActivate: [requireAdminTablesAccess] },
  { path: 'changelog', component: ChangelogComponent, title: 'Change Log' },
  { path: 'system-map', component: SystemMapComponent, title: 'System Map' },
  { path: 'admin/material-traceability', component: AdminMaterialTraceabilityComponent, title: 'EWR - Material Traceability', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/material-classification', component: AdminMaterialClassificationComponent, title: 'EWR - Material Classification', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/quick-links', component: AdminQuickLinksComponent, title: 'EWR - Quick Links', canActivate: [requireAdminTablesAccess] },
  { path: 'admin/feature-toggles', component: AdminFeatureTogglesComponent, title: 'EWR - Feature Toggles', canActivate: [requireAdminTablesAccess] },

  { path: 'jobs/:hull/:drawing/:joint', component: JointPageComponent, title: 'EWR - Hull Details', canActivate: [requireWeldRecordAccess(viewer => viewer.canViewJoint('pipe'))], canDeactivate: [canDeactivateGuard] },
  { path: 'structural/:hull/:drawing/:joint', component: JointPageComponent, title: 'EWR - Hull Details', data: { jointType: 'structural' }, canActivate: [requireWeldRecordAccess(viewer => viewer.canViewJoint('structural'))], canDeactivate: [canDeactivateGuard] },

  /* ── Weld Planning routes (separate system) ── */
  { path: 'weld-planning', component: WeldPlanningListComponent, title: 'EWP - Joint Search' },
  { path: 'weld-planning/new', component: WeldPlanningFormComponent, title: 'EWP - Create Joint' },
  { path: 'weld-planning/search', component: WeldPlanningSearchComponent, title: 'EWP - Advanced Search' },
  { path: 'weld-planning/admin', component: WeldPlanningAdminComponent, title: 'EWP - Joint Designs & NDT' },
  { path: 'weld-planning/import', component: WeldPlanningMassEditComponent, title: 'EWP - Import Joints' },
  { path: 'weld-planning/external-loads', component: ExternalLoadsComponent, title: 'EWP - External Loads' },
  { path: 'weld-planning/:id', component: WeldPlanningDetailComponent, title: 'EWP - Joint Details' },
  { path: 'weld-planning/:id/edit', component: WeldPlanningFormComponent, title: 'EWP - Edit Joint' },

  /* ── Weld Engineering routes (separate system) ── */
  { path: 'weld-engineering', component: ProcedureLookupComponent, title: 'EWE - Procedure Lookup' },
  { path: 'weld-engineering/procedures/:gwp/:wtn', component: ProcedureDetailComponent, title: 'EWE - Procedure' },
  { path: 'weld-engineering/admin', component: ManageProceduresComponent, title: 'EWE - Manage Procedures' },
  { path: 'weld-engineering/admin/new', component: ProcedureFormComponent, title: 'EWE - New Procedure' },
  { path: 'weld-engineering/admin/import', component: LoadProceduresComponent, title: 'EWE - Load Procedures' },
  { path: 'weld-engineering/admin/sections', component: ProcedureSectionsComponent, title: 'EWE - Procedure Sections' },
  { path: 'weld-engineering/admin/services', component: ServicesComponent, title: 'EWE - Services' },
  { path: 'weld-engineering/admin/:gwp/:wtn/edit', component: ProcedureFormComponent, title: 'EWE - Edit Procedure' },

  { path: '**', redirectTo: 'pipe-welding' }
];
