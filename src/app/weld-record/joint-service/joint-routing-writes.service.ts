/* Weld Record's routing calls, named by joint key (joint-lookup.ts), each with a required reason:
     deprogress(key, reason)            = undoes the latest signoff that can be undone (Deprogress
                                          permission, or Deprogress Sold on a Sold joint);
     setRouting(key, routingId, reason) = Routing Override to a required routing (Routing Override permission).
   History, Joint Details, Admin > Routing Override and Admin > Services all use them. Each answers
   { ok: true, data } or { ok: false, error, title } (jointFailure), never throws. */
import { inject, Injectable } from '@angular/core';
import { ViewerService } from '../access-logic/viewer.service';
import { activeStageId, currentRoutingLabel, isSold } from '../routing-logic/current-routing';
import { RoutingService } from '../services/routing.service';
import { WorkflowStore } from '../services/workflow-store.service';
import { findJoint, jointFailure, type JointKey, type JointResult } from '../joint-link-logic/joint-lookup';

@Injectable({ providedIn: 'root' })
export class JointRoutingWritesService {
  private readonly viewer = inject(ViewerService);
  private readonly routing = inject(RoutingService);
  private readonly store = inject(WorkflowStore);

  deprogress(key: JointKey, reason: string): JointResult<{ routing: string }> {
    const found = findJoint(key);
    if (!found.ok) return found;
    const sold = isSold(this.store.workflowFor(found.data)().stages);
    if (!this.viewer.canDeprogress(found.data.jointType, sold)) {
      return jointFailure(sold ? 'You do not have permission to deprogress Sold joints.' : 'You do not have permission to deprogress joints.', 'Access denied');
    }
    if (!reason.trim()) return jointFailure('Enter a reason for Deprogress.', 'Reason required');
    if (!this.routing.deprogress(found.data, reason.trim())) {
      return jointFailure('This joint has no signoff that can be deprogressed.', 'No signoff to undo');
    }
    return { ok: true, data: { routing: currentRoutingLabel(this.store.workflowFor(found.data)().stages) } };
  }

  setRouting(key: JointKey, routingId: string, reason: string): JointResult<{ routing: string }> {
    const found = findJoint(key);
    if (!found.ok) return found;
    if (!this.viewer.canOverrideRouting(found.data.jointType)) {
      return jointFailure('You do not have permission to override routing.', 'Access denied');
    }
    if (!reason.trim()) return jointFailure('Enter a reason for the Routing Override.', 'Reason required');
    const workflow = this.store.workflowFor(found.data);
    const { stages } = workflow();
    if (activeStageId(stages) === routingId || !stages.some(stage => stage.id === routingId && stage.required)) {
      return jointFailure('Choose a required routing other than the current routing.', 'Invalid target');
    }
    this.routing.setRouting(found.data, routingId, reason.trim());
    return { ok: true, data: { routing: currentRoutingLabel(workflow().stages) } };
  }
}
