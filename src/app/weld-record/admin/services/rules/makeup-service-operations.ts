import type { OperationParam, ServiceOperation } from '../../../../shared/service-tester-panel/service-operation';
import type { MakeupService } from '../../../services/makeup.service';
import { makeupDate } from '../../../makeup-logic/makeup-rules';

export function makeupServiceOperations(service: MakeupService): ServiceOperation[] {
  const id: OperationParam = { name: 'id', label: 'Makeup status ID', type: 'text', required: true, example: 'mk-demo' };
  const personId: OperationParam = { name: 'personId', label: 'Person ID', type: 'text', required: true, example: 'E10238' };
  const today = makeupDate();
  const dates: OperationParam[] = [
    { name: 'startDate', label: 'Start date', type: 'text', required: true, example: today },
    { name: 'endDate', label: 'End date', type: 'text', required: true, example: today },
  ];
  return [
    {
      name: 'getMakeupStatuses', signature: 'getMakeupStatuses()',
      description: 'Lists the Makeup status records visible to the signed-in viewer.',
      writes: false, params: [], call: () => [], fn: () => service.getMakeupStatuses(),
    },
    {
      name: 'getMakeupHistory', signature: 'getMakeupHistory()',
      description: 'Lists the Makeup changes visible to the signed-in viewer: each added makeup status, date change and removal, with who made it, when, and the dates before and after.',
      writes: false, params: [], call: () => [], fn: () => service.getMakeupHistory(),
    },
    {
      name: 'addMakeupStatus', signature: 'addMakeupStatus(personId, startDate, endDate)',
      description: 'Sets Makeup status for a fitter or welder to sign for the signed-in foreman.',
      writes: true, params: [personId, ...dates],
      call: args => [args['personId'], args['startDate'], args['endDate']],
      fn: (personId, startDate, endDate) => service.addMakeupStatus(personId, startDate, endDate),
    },
    {
      name: 'updateMakeupStatus', signature: 'updateMakeupStatus(id, startDate, endDate)',
      description: 'Changes the dates of Makeup status set by the signed-in foreman.',
      writes: true, params: [id, ...dates],
      call: args => [args['id'], args['startDate'], args['endDate']],
      fn: (id, startDate, endDate) => service.updateMakeupStatus(id, startDate, endDate),
    },
    {
      name: 'removeMakeupStatus', signature: 'removeMakeupStatus(id)',
      description: 'Removes Makeup status set by the signed-in foreman.',
      writes: true, params: [id], call: args => [args['id']], fn: id => service.removeMakeupStatus(id),
    },
  ];
}
