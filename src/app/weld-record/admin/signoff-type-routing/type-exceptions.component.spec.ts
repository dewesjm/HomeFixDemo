import { groupClauses } from '../../conditions-logic/condition-group';
import { TestBed } from '@angular/core/testing';
import { TypeExceptionsComponent } from './type-exceptions.component';
import { getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../../data/signoff-type-routing';

describe('Type exceptions grid', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { localStorage.clear(); setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe')); });
  const create = () => { const f = TestBed.createComponent(TypeExceptionsComponent); f.detectChanges(); return f; };
  it('shows both seeded routings and only makes the grip draggable', () => {
    const f = create(); const host: HTMLElement = f.nativeElement;
    expect(host.querySelectorAll('tbody tr').length).toBe(2);
    expect(host.textContent).toContain('NQC Excavation NDT');
    expect(host.textContent).toContain('Excavation NDT');
    expect(host.querySelector('tr[draggable]')).toBeNull();
    expect(host.querySelectorAll('button[draggable="true"]').length).toBe(2);
  });
  it('shows each routing\'s Type source read-only and follows the saved setting', async () => {
    const f = create(); const host: HTMLElement = f.nativeElement;
    const sources = () => Array.from(host.querySelectorAll('tbody tr')).map(tr => tr.querySelectorAll('td')[2].textContent!.trim());
    expect(Array.from(host.querySelectorAll('th')).map(th => th.textContent)).toContain('Type source');
    expect(sources()).toEqual(['Rejecting inspection', 'Rejecting inspection']);
    const routing = f.componentInstance.rows[0].routing;
    setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe').map(r => r.stepId === routing ? { ...r, typeSource: undefined } : r));
    f.detectChanges();
    expect(sources()).toEqual(['Signoff Type Selection', 'Rejecting inspection']);
    f.componentInstance.edit(f.componentInstance.rows[0]); f.detectChanges(); await f.whenStable();
    expect(host.querySelector('[aria-label="Type source"]')).toBeNull();
  });
  it('edits separate material conditions as explicit OR groups and reloads them', async () => {
    const f = create(); const c = f.componentInstance;
    c.edit(c.rows[0]); f.detectChanges(); await f.whenStable();
    const host: HTMLElement = f.nativeElement;
    const fields = host.querySelectorAll<HTMLSelectElement>('[aria-label="Field"]');
    expect(groupClauses(c.rows[0].rule.when!).map(x => x.field)).toEqual(['material.nonFerrous', 'material.austenitic']);
    fields[0].value = Array.from(fields[0].options).find(o => o.value.endsWith(': material.titanium'))!.value; fields[0].dispatchEvent(new Event('change')); f.detectChanges();
    /* a new field starts with no value */
    const value = host.querySelector<HTMLSelectElement>('[aria-label="Value"]')!;
    value.value = 'Yes'; value.dispatchEvent(new Event('change')); f.detectChanges();
    host.querySelector<HTMLButtonElement>('[aria-label="Save exception"]')!.click(); f.detectChanges();
    const reopened = create().componentInstance;
    expect(groupClauses(reopened.rows[0].rule.when!).map(c => c.field)).toEqual(['material.titanium', 'material.austenitic']);
  });
  it('cancels drafts and saves changes without changing another routing or its source', () => {
    const f = create(); const c = f.componentInstance; const row = c.rows[0];
    const before = structuredClone(getSignoffTypeRoutingRows('pipe'));
    c.edit(row); row.rule.to = 'mt'; c.cancel(row);
    expect(c.rows[0].rule.to).toBe('5x');
    c.edit(c.rows[0]); c.rows[0].rule.to = 'ut'; c.save(c.rows[0]);
    const after = getSignoffTypeRoutingRows('pipe');
    expect(after.find(r => r.stepId === row.routing)!.typeExceptions![0].to).toBe('ut');
    expect(after.find(r => r.stepId === row.routing)!.typeSource).toBe('rejecting-inspection');
    for (const r of before.filter(r => r.stepId !== row.routing)) {
      expect(after.find(a => a.stepId === r.stepId)?.typeExceptions ?? []).toEqual(r.typeExceptions ?? []);
    }
    c.add(); c.cancel(c.rows[0]); expect(c.rows.length).toBe(2);
  });
  it('reorders only within the same routing and retains order on reload', () => {
    const f = create(); const c = f.componentInstance;
    c.add(); const added = c.rows[0]; added.routing = 'excavation-ndt'; added.rule.to = 'mt'; c.save(added);
    c.move(added, 1);
    expect(getSignoffTypeRoutingRows('pipe').find(r => r.stepId === added.routing)!.typeExceptions!.map(r => r.to)).toEqual(['5x', 'mt']);
    c.dragId = added.id;
    const other = c.rows.find(r => r.routing !== added.routing)!;
    c.drop(new Event('drop') as DragEvent, other);
    expect(getSignoffTypeRoutingRows('pipe').find(r => r.stepId === added.routing)!.typeExceptions!.map(r => r.to)).toEqual(['5x', 'mt']);
    expect(create().componentInstance.rows.filter(r => r.routing === added.routing).map(r => r.rule.to)).toEqual(['5x', 'mt']);
  });
});
