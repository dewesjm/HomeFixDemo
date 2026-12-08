/* a job's References (file names on its workflow), shown on a step whose definition lists References.
   Each records where it was added (a routing's signoff or its correction); History logs it against that
   routing, with the kind in the action. */
import { Injectable, inject } from '@angular/core';
import { ToastService } from '../../shared/toast.service';
import { Job } from '../../data/jobs';
import { Reference, ReferenceSource } from '../model/workflow-types';
import { WorkflowStore } from './workflow-store.service';

@Injectable({ providedIn: 'root' })
export class ReferenceService {
  private store = inject(WorkflowStore);
  private messages = inject(ToastService);
  private seq = Date.now();

  addReference(job: Job, name: string, source?: ReferenceSource) {
    this.store.update(job, wf => {
      const att: Reference = { id: `a${++this.seq}`, name, addedBy: wf.technician, addedAt: new Date().toISOString(), ...(source ? { source } : {}) };
      return this.store.withHistory(wf, { ...wf, references: [...wf.references, att] }, {
        section: 'References',
        who: wf.technician,
        action: withKind('Reference added', source),
        to: name
      }, ...routingOf(source));
    });
    this.messages.add({ severity: 'success', summary: 'Reference added', detail: name });
  }

  removeReference(job: Job, id: string) {
    this.store.update(job, wf => {
      const att = wf.references.find(a => a.id === id);
      return this.store.withHistory(wf, { ...wf, references: wf.references.filter(a => a.id !== id) }, {
        section: 'References',
        who: wf.technician,
        action: withKind('Reference removed', att?.source),
        to: att?.name ?? id
      }, ...routingOf(att?.source));
    });
    this.messages.add({ severity: 'info', summary: 'Reference removed' });
  }
}

/* "Reference added (signoff)" / "(correction)"; plain when it has no source */
function withKind(action: string, source?: ReferenceSource): string {
  return source ? `${action} (${source.kind})` : action;
}

/* History's Routing: the routing it was added for, else the joint's current routing */
function routingOf(source?: ReferenceSource): [] | [string] {
  return source ? [source.routing] : [];
}
