import { TestBed } from '@angular/core/testing';
import { StructuralWeldingPageComponent } from './structural-welding-page.component';
import { STRUCTURAL_JOINTS } from '../../data/structural-joints';
import { JOBS } from '../../data/jobs';
import { WorkflowStore } from '../services/workflow-store.service';
import { currentRoutingLabel } from '../routing-logic/current-routing';

describe('Structural Welding page', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [StructuralWeldingPageComponent] });
  });

  it('seeds its own joints: unique hull + drawing + joint, internal ids not shared with pipe joints', () => {
    const keys = STRUCTURAL_JOINTS.map(j => `${j.hull}|${j.drawing}|${j.joint}`);
    expect(new Set(keys).size).toBe(keys.length);
    const pipeIds = new Set(JOBS.map(j => j.id));
    expect(STRUCTURAL_JOINTS.some(j => pipeIds.has(j.id))).toBeFalse();
  });

  it('opens on Standard (with each joint\'s routing) with every structural joint and searches like Pipe Welding', () => {
    const fixture = TestBed.createComponent(StructuralWeldingPageComponent);
    const page = fixture.componentInstance;
    fixture.detectChanges();
    expect(page.search.selectedView()).toBe('Standard');
    expect(page.search.visibleColumns().map(c => c.key)).toEqual(['xrefid', 'hull', 'drawing', 'joint', 'order', 'sequenceNumber', 'currentRouting']);
    const store = TestBed.inject(WorkflowStore);
    expect(page.table.paged().every(r => r.currentRouting === currentRoutingLabel(store.workflowFor(r)().stages))).toBeTrue();
    expect(page.table.paged().some(r => r.currentRouting !== '')).toBeTrue();
    expect(page.table.total()).toBe(STRUCTURAL_JOINTS.length);
    page.table.setGlobalFilter(STRUCTURAL_JOINTS[3].order);
    fixture.detectChanges();
    expect(page.table.total()).toBe(STRUCTURAL_JOINTS.filter(j => j.order.includes(STRUCTURAL_JOINTS[3].order)).length);
  });
});
