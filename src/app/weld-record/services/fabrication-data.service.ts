/* cross-stage fabrication fields, not tied to any one stage; a change recalculates the routing, since
   Routing Settings and Attribute Code Exceptions rules can read Fabrication */
import { Injectable, inject } from '@angular/core';
import { Job } from '../../data/jobs';
import { show } from '../signoff-forms-logic/stage-display';
import { SHIP_LOCATION_DEPENDENTS, shipLocationOptions } from '../fabrication-logic/ship-location-options';
import { calculateRouting } from '../routing-logic/calculate-routing';
import { WorkflowStore } from './workflow-store.service';

@Injectable({ providedIn: 'root' })
export class FabricationDataService {
  private store = inject(WorkflowStore);

  setFabricationData(job: Job, key: string, value: string) {
    this.store.update(job, wf => {
      const prev = wf.fabricationData[key] ?? '';
      let fabricationData = { ...wf.fabricationData, [key]: value };
      let next = this.store.withHistory(wf, { ...wf, fabricationData }, {
        section: 'Fabrication',
        who: wf.technician,
        action: key,
        from: show(prev),
        to: show(value)
      });
      /* a Frame/P-S-CL/Usage no longer offered for the new Deck/Frame/P-S-CL is blanked, each with its own entry */
      for (const dep of SHIP_LOCATION_DEPENDENTS[key] ?? []) {
        const old = fabricationData[dep] ?? '';
        if (!old || shipLocationOptions(dep, job.hull, fabricationData).some(o => o.value === old)) continue;
        fabricationData = { ...fabricationData, [dep]: '' };
        next = this.store.withHistory(next, { ...next, fabricationData }, {
          section: 'Fabrication', who: wf.technician, action: dep, from: show(old), to: show('')
        });
      }
      return { ...next, stages: calculateRouting(job, { stages: next.stages, fabricationData }) };
    });
  }
}
