import type { ServiceOperation } from '../../../../shared/service-tester-panel/service-operation';
import {
  getDefectCodes, getLocations, getQualifications, getRepairCodes, getRoutingSettings,
  getSignoffFormFields, getSignoffForms, getSignoffTypes, saveSignoffFormField,
} from '../../../reference-data-service/reference-data-service';
import { JOINT_TYPES, JointType } from '../../../../data/jobs';

function read(name: string, description: string, fn: () => unknown): ServiceOperation {
  return { name, signature: name + '()', description, writes: false, params: [], call: () => [], fn };
}

/* a read of a per-joint-type settings table (Routing Settings, Signoff Types, Signoff Type Forms) */
function readForJointType(name: string, description: string, fn: (jointType: JointType) => unknown): ServiceOperation {
  return {
    name, signature: name + '(jointType)', description, writes: false,
    params: [{ name: 'jointType', label: 'Joint type', type: 'select', required: true, options: [...JOINT_TYPES], example: 'pipe' }],
    call: a => [a['jointType']], fn,
  };
}

export const referenceDataServiceOperations: ServiceOperation[] = [
  read('getDefectCodes', 'Saved defect codes and their inspection types.', getDefectCodes),
  read('getRepairCodes', 'Saved Repair choices and their active status.', getRepairCodes),
  read('getLocations', 'Fabrication locations and their Shipboard flags.', getLocations),
  readForJointType('getRoutingSettings', 'One joint type\'s configured routing definitions and destination rules.', getRoutingSettings),
  readForJointType('getSignoffTypes', 'One joint type\'s configured Signoff Types and their settings.', getSignoffTypes),
  readForJointType('getSignoffForms', 'One joint type\'s configured Signoff Type form fields, conditions, and layout.', getSignoffForms),
  read('getSignoffFormFields', 'Every field a signoff form can show (Admin > Signoff Form Fields), Pipe and Structural, Inactive ones included.', getSignoffFormFields),
  {
    name: 'saveSignoffFormField', signature: 'saveSignoffFormField(field)',
    description: 'Saves one Signoff Form Field, sent whole as getSignoffFormFields answers it. With a key it changes that field (label, format, Options from and Narrowed by (narrowedBy: the key of another field), typed choices, Read-only, Active); without one it adds a field.',
    writes: true,
    params: [{
      name: 'field', label: 'Field', type: 'json', required: true,
      help: 'Leave out key to add a field. type: text, number, select, radio or checkbox.',
      example: JSON.stringify({ label: 'Heat Number', type: 'text', maxLength: 20 }, null, 2),
    }],
    call: a => [a['field']], fn: saveSignoffFormField,
  },
  read('getQualifications', 'Qualification codes available for procedure requirements.', getQualifications),
];
