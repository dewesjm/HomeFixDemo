import { ALL_QUALS } from '../qualifications-logic/qualifications';
import { getDefectCodes as loadDefectCodes } from '../../data/defect-codes';
import { getRepairCodes as loadRepairCodes } from '../../data/repair-codes';
import { getLocations as loadLocations } from '../../data/locations';
import { loadRoutingSettings } from '../../data/routing-settings';
import { getSignoffTypes as loadSignoffTypes } from '../../data/signoff-types';
import { getStepFieldConfig } from '../../data/signoff-type-forms';
import type { JointType } from '../../data/jobs';
import { getSignoffFormFields as loadSignoffFormFields, setSignoffFormFields } from '../../data/signoff-form-fields';
import { savedFormFields } from '../signoff-forms-logic/form-field-edits';

export function getQualifications() {
  return { ok: true as const, data: { qualifications: [...ALL_QUALS] } };
}

export function getDefectCodes() {
  return { ok: true as const, data: { defectCodes: loadDefectCodes() } };
}

export function getRepairCodes() {
  return { ok: true as const, data: { repairCodes: loadRepairCodes() } };
}

export function getLocations() {
  return { ok: true as const, data: { locations: loadLocations() } };
}

/* the per-joint-type settings tables: one joint type's rows */
export function getRoutingSettings(jointType: JointType) {
  return { ok: true as const, data: { routings: loadRoutingSettings(jointType) } };
}

export function getSignoffTypes(jointType: JointType) {
  return { ok: true as const, data: { types: loadSignoffTypes(jointType) } };
}

export function getSignoffForms(jointType: JointType) {
  return { ok: true as const, data: { forms: getStepFieldConfig(jointType) } };
}

/* Admin > Signoff Form Fields: every field a signoff form can show, one table for Pipe and Structural,
   Inactive ones included (marked inactive: true) */
export function getSignoffFormFields() {
  return { ok: true as const, data: { fields: structuredClone(loadSignoffFormFields()) } };
}

/* saves one field, sent whole as getSignoffFormFields answers it: with its key it changes that field
   (only what the field allows: label, format, typed choices, default rules, Active for added fields),
   without a key it adds a field whose key is made from its label. The Admin page saves through this. */
export function saveSignoffFormField(field: unknown) {
  const result = savedFormFields(loadSignoffFormFields(), field);
  if ('problem' in result) return { ok: false as const, error: result.problem, title: 'Field not saved' };
  setSignoffFormFields(result.rows);
  return { ok: true as const, data: { field: structuredClone(result.field), added: result.added } };
}
