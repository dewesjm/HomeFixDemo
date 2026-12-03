/* EWACC's call (weld-record/ewacc-service/) as a service tester operation. EWACC is another system,
   so it's marked External; Weld Record makes this call, it doesn't answer it. */
import type { ServiceOperation } from '../../../../shared/service-tester-panel/service-operation';
import type { JointKey } from '../../../joint-link-logic/joint-lookup';
import { getWeldAssignment } from '../../../ewacc-service/ewacc-service';
import { EWACC_FIELDS } from '../../../ewacc-service/ewacc-fields';

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function ewaccServiceOperations(example: JointKey): ServiceOperation[] {
  return [{
    name: 'getWeldAssignment',
    signature: 'getWeldAssignment({ hull, drawing, joint }, stepId, welderQuals?)',
    description: `EWACC's weld assignment for one welding step: its number and each field's values (${EWACC_FIELDS.map(f => f.label).join(', ')}). `
      + 'WTN and Filler Metal Type/Size can have several values to pick from. Null when EWACC sends nothing, so engineering types the values in.',
    writes: false,
    external: true,
    params: [
      { name: 'hull', label: 'Hull', type: 'text', required: true, example: example.hull },
      { name: 'drawing', label: 'Drawing', type: 'text', required: true, example: example.drawing },
      { name: 'joint', label: 'Joint', type: 'text', required: true, example: example.joint },
      { name: 'stepId', label: 'Routing ID', type: 'text', required: true, example: 'root-weld', help: 'A welding routing, e.g. root-weld, root-layer, final-weld.' },
      { name: 'welderQuals', label: 'Welder qualifications', type: 'list', help: 'Comma separated. WTNs the welder is qualified for come first.' },
    ],
    call: a => [{ hull: str(a['hull']), drawing: str(a['drawing']), joint: str(a['joint']) }, str(a['stepId']), a['welderQuals']],
    fn: (key, stepId, quals) => getWeldAssignment(key, stepId, quals ?? []),
  }];
}
