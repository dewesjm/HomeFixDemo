import { all, is } from '../../conditions-logic/condition-builders';
import { groupClauses, withoutItem } from '../../conditions-logic/condition-group';
import { getRepairCodes, setRepairCodes } from '../../../data/repair-codes';
import { STORAGE } from '../../../data/storage-keys';
import { resetStepFieldConfig } from '../../../data/signoff-type-forms';
import { insertionTarget } from '../../routing-logic/inserted-routing/instance-identity';
import { provideRouter } from '@angular/router';
import { fakeAsync, tick, TestBed } from '@angular/core/testing';
import { AdminRoutingSettingsComponent } from './routing-settings.component';
import { RouteRulesDialogComponent } from './route-rules-dialog.component';
import { By } from '@angular/platform-browser';
import { ComponentFixture } from '@angular/core/testing';
import { addStageTemplate, updateStageTemplate, isAddedTemplateId, deleteStageTemplate, getTemplates } from '../../routing-logic/routing-settings-rules';
import { getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../../data/signoff-type-routing';
import { buildStages } from '../../routing-logic/build-stages';
import { JOBS } from '../../../data/jobs';
import { getSignoffTypes, setSignoffTypes } from '../../../data/signoff-types';

/* the Reject rules / Then go to dialog the page shows */
function renderedDialog(fixture: ComponentFixture<AdminRoutingSettingsComponent>): RouteRulesDialogComponent {
  return fixture.debugElement.query(By.directive(RouteRulesDialogComponent)).componentInstance;
}

/* the dialog the page opened, created on its own and saving back to the page */
function openedDialog(page: AdminRoutingSettingsComponent): RouteRulesDialogComponent {
  const open = page.ruleDialog()!;
  const fixture = TestBed.createComponent(RouteRulesDialogComponent);
  fixture.componentRef.setInput('state', open.state);
  fixture.detectChanges();
  fixture.componentInstance.saved.subscribe(target => page.rulesSaved(open.row, open.state.mode, target));
  return fixture.componentInstance;
}

describe('Routing Settings rules editor', () => {
  it('shows the seeded Pre-Fit description with older saved settings and preserves an explicitly cleared description', fakeAsync(() => {
    localStorage.setItem(STORAGE.stageTemplates, JSON.stringify([
      { id: 'pre-fit', label: 'Pre-Fit', required: true, role: 'NQC Inspector', rejectToStage: '' },
    ]));
    setSignoffTypeRoutingRows('pipe', getSignoffTypeRoutingRows('pipe'));
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    host.querySelector<HTMLButtonElement>('[aria-label="View or edit description for Pre-Fit"]')!.click();
    fixture.detectChanges(); tick(); fixture.detectChanges();
    expect(host.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe('Pre-Fit is a required step where NQC validates the consumable insert or backing ring being utilized prior to fitting. Only applies on Nuclear Joints, where a consumable insert or backing ring is required');
    updateStageTemplate('pipe', 'pre-fit', { description: '' });
    expect(getTemplates('pipe').find(t => t.id === 'pre-fit')!.description).toBe('');
    fixture.destroy();
  }));

  it('starts reordering only from the grip button and disables the handle while editing', () => {
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent);
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const handle = host.querySelector<HTMLButtonElement>('button[draggable="true"]')!;
    const row = handle.closest('tr')!;
    expect(row.hasAttribute('draggable')).toBeFalse();
    expect(handle.getAttribute('aria-label')).toContain('Drag to reorder');
    row.querySelectorAll('td')[1].dispatchEvent(new Event('dragstart', { bubbles: true }));
    expect(editor.dragId()).toBe('');
    handle.dispatchEvent(new Event('dragstart', { bubbles: true }));
    const draggedId = editor.dragId();
    expect(draggedId).toBeTruthy();
    row.dispatchEvent(new Event('dragend', { bubbles: true }));
    expect(editor.dragId()).toBe('');
    editor.editingId.set(draggedId);
    fixture.detectChanges();
    expect(handle.disabled).toBeTrue();
    expect(handle.getAttribute('draggable')).toBe('false');
    expect(host.querySelectorAll('tbody')[1].querySelector('[draggable="true"]')).toBeNull();
    fixture.destroy();
  });

  it('opens descriptions from routing names, saves multiline text, cancels edits and clears saved text', fakeAsync(() => {
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const open = () => {
      host.querySelector<HTMLButtonElement>('[aria-label="View or edit description for Repair"]')!.click();
      fixture.detectChanges(); tick(); fixture.detectChanges();
    };
    const save = () => {
      Array.from(host.querySelectorAll<HTMLButtonElement>('app-routing-description button')).find(b => b.textContent?.trim() === 'Save description')!.click();
      fixture.detectChanges();
    };
    const enter = (text: string) => {
      const area = host.querySelector<HTMLTextAreaElement>('textarea')!;
      area.value = text; area.dispatchEvent(new Event('input')); fixture.detectChanges();
    };
    open();
    expect(host.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe('Repair is inserted whenever an NDT is recorded as UNSAT. Repair codes are configurable and are utilized to route the joint further');
    enter('Explain the repair.\nRecord the result.'); save();
    expect(getTemplates('pipe').find(t => t.id === 'repair')!.description).toBe('Explain the repair.\nRecord the result.');
    expect(JSON.parse(localStorage.getItem(STORAGE.stageTemplates)!).find((t: { id: string }) => t.id === 'repair').description)
      .toBe('Explain the repair.\nRecord the result.');
    open(); expect(host.querySelector<HTMLTextAreaElement>('textarea')!.value).toContain('Record the result.');
    enter('Unsaved edit');
    Array.from(host.querySelectorAll<HTMLButtonElement>('app-routing-description button')).find(b => b.textContent?.trim() === 'Cancel')!.click();
    fixture.detectChanges(); open();
    expect(host.querySelector<HTMLTextAreaElement>('textarea')!.value).toContain('Explain the repair.');
    enter(''); save();
    expect(getTemplates('pipe').find(t => t.id === 'repair')!.description).toBe('');
    fixture.destroy();
  }));
  let component: AdminRoutingSettingsComponent;
  beforeEach(() => {
    localStorage.clear();
    setSignoffTypes('pipe', getSignoffTypes('pipe'));
    TestBed.configureTestingModule({ imports: [AdminRoutingSettingsComponent], providers: [provideRouter([])] });
    component = TestBed.runInInjectionContext(() => new AdminRoutingSettingsComponent());
  });
  afterEach(() => { resetStepFieldConfig('pipe'); localStorage.clear(); setSignoffTypes('pipe', getSignoffTypes('pipe')); });


  it('offers admin-defined Repair Codes in the rendered destination rule editor and preserves their stable value', fakeAsync(() => {
    setRepairCodes([...getRepairCodes(), { code: 'custom-recheck', name: 'Recheck', active: true }]);
    updateStageTemplate('pipe', 'repair', { thenRules: [{ when: all(is('self.repairType', 'custom-recheck')), to: 'rejecting-ndt' }] });
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent);
    const editor = fixture.componentInstance;
    editor.openThenRules(editor.rows().find(r => r.id === 'repair')!);
    fixture.detectChanges(); tick(); fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const value = host.querySelector<HTMLSelectElement>('dialog select[aria-label="Value"]')!;
    expect(value.selectedOptions[0].textContent!.trim()).toBe('Recheck');
    Array.from(host.querySelectorAll<HTMLButtonElement>('dialog button')).find(b => b.textContent!.trim() === 'Save Then go to rules')!.click();
    fixture.detectChanges();
    expect(getTemplates('pipe').find(t => t.id === 'repair')!.thenRules![0].when.items[0]).toEqual(is('self.repairType', 'custom-recheck'));
    fixture.destroy();
  }));

  it('edits variant applicability with save, cancel and reopened stored settings', fakeAsync(() => {
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent); fixture.detectChanges();
    const editor = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('Inserted routings are unplanned work');
    const open = () => { host.querySelector<HTMLButtonElement>('[aria-label="Edit applicability for NQC Excavation NDT"]')!.click(); fixture.detectChanges(); tick(); fixture.detectChanges(); };
    const button = (label: string) => Array.from(host.querySelectorAll('dialog button')).find(b => b.textContent!.trim() === label) as HTMLButtonElement;
    const values = () => groupClauses(editor.condWhen()).map(c => c.value);
    open(); editor.condWhen.set(withoutItem(editor.condWhen(), 1)); button('Cancel').click(); fixture.detectChanges();
    open(); expect(values()).toEqual(['1', '2']);
    editor.condWhen.set(withoutItem(editor.condWhen(), 1)); button('Save conditions').click(); fixture.detectChanges();
    expect(groupClauses(getTemplates('pipe').find(t => t.id === 'nqc-excavation-ndt')!.includeWhen!).map(c => c.value)).toEqual(['1']);
    open(); expect(values()).toEqual(['1']);
    fixture.destroy();
  }));

  it('shows insertion sources and opens their owning rule including its editable fallback', fakeAsync(() => {
    addStageTemplate('pipe', { id: 'test-inspection', label: 'Test inspection', persona: 'Inspector', rejectToStage: 'repair' });
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent); fixture.detectChanges();
    const editor = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const button = host.querySelector<HTMLButtonElement>('[aria-label="Edit Test inspection: Rejected"]')!;
    expect(button).toBeTruthy(); button.click(); fixture.detectChanges(); tick(); fixture.detectChanges();
    expect(editor.ruleDialog()?.row.id).toBe('test-inspection');
    const select = host.querySelector<HTMLSelectElement>('[aria-label="Otherwise reject destination"]')!;
    expect(select.selectedOptions[0].textContent).toContain('Repair');
    select.value = Array.from(select.options).find(option => option.textContent === 'Add Engineering Hold')!.value;
    select.dispatchEvent(new Event('change')); fixture.detectChanges();
    Array.from(host.querySelectorAll<HTMLButtonElement>('dialog button')).find(b => b.textContent!.trim() === 'Save reject rules')!.click();
    fixture.detectChanges();
    expect(getTemplates('pipe').find(t => t.id === 'test-inspection')!.rejectToStage).toBe('engineering-hold');
    expect(host.textContent).not.toContain('After an accepted signoff, the first matching rule');
    host.querySelector<HTMLButtonElement>('[aria-label="Edit persona for Excavation NDT"]')!.click(); fixture.detectChanges();
    expect(host.querySelector('[aria-label="Rule persona"]')).toBeNull();
    expect(host.querySelector('[aria-label="Otherwise persona"]')).not.toBeNull();
    fixture.destroy();
  }));

  it('renders stable insertion targets, saves their labels and rejects an unconditional cycle', fakeAsync(() => {
    addStageTemplate('pipe', { id: 'extra', label: 'Extra check', classification: 'added', persona: 'Inspector' });
    setSignoffTypeRoutingRows('pipe', [...getSignoffTypeRoutingRows('pipe'), { stepId: 'extra', types: [{ type: 'vt', default: true }] }]);
    updateStageTemplate('pipe', 'extra', { status: 'active' });
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent);
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    const row = editor.rows().find(r => r.id === 'fit')!;
    editor.openThenRules(row); fixture.detectChanges();
    let dialog = renderedDialog(fixture);
    dialog.rules.set([]); dialog.addRule(); dialog.setWhen(0, all());
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const select = Array.from(host.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.text === 'Insert Extra check'))!;
    expect(select).toBeTruthy();
    expect(select.getAttribute('aria-label')).toBe('Rule 1 destination');
    expect(select.tabIndex).toBe(0);
    expect(Array.from(select.options).find(o => o.text === 'Insert Extra check')!.text).toBe('Insert Extra check');
    select.value = Array.from(select.options).find(o => o.text === 'Insert Extra check')!.value; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(dialog.rules()[0].to).toBe(insertionTarget('extra'));
    dialog.save(); fixture.detectChanges();
    expect(getTemplates('pipe').find(t => t.id === 'fit')!.thenRules![0].to).toBe(insertionTarget('extra'));
    expect(editor.rows().find(r => r.id === row.id)!.thenRules[0]).toContain('Insert Extra check');
    editor.openThenRules(editor.rows().find(r => r.id === 'extra')!); fixture.detectChanges();
    dialog = renderedDialog(fixture);
    dialog.addRule(); dialog.setWhen(0, all()); dialog.setTo(0, insertionTarget('extra'));
    fixture.detectChanges();
    expect(dialog.valid()).toBeFalse();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('cycle');
    dialog.save();
    expect(getTemplates('pipe').find(t => t.id === 'extra')!.thenRules).toEqual([]);
    fixture.destroy(); tick(2000);
  }));

  it('renders inserted routing names without setup text or cross-links, saves a draft and cancels edits', fakeAsync(() => {
    const fixture = TestBed.createComponent(AdminRoutingSettingsComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const add = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Add inserted routing')!;
    add.click();
    fixture.detectChanges();
    const input = host.querySelector<HTMLInputElement>('input[aria-label="Routing name"]')!;
    input.value = 'Rendered inspection';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const draft = fixture.componentInstance.rows().find(r => r.id === fixture.componentInstance.editingId())!;
    fixture.componentInstance.saveEdit(draft);
    fixture.detectChanges();
    expect(host.textContent).toContain('Rendered inspection');
    expect(host.textContent).not.toContain('Status:');
    expect(host.textContent).not.toContain('Built-in lifecycle');
    const nameCell = Array.from(host.querySelectorAll('tbody tr')).find(row => row.children[1]?.textContent?.trim() === 'Rendered inspection')?.children[1];
    expect(nameCell).toBeTruthy();
    expect(nameCell?.querySelector('button')?.textContent?.trim()).toBe('Rendered inspection');
    expect(host.textContent).toContain('Inserted routings');
    expect(host.textContent).not.toContain('Added routings');
    expect(host.querySelector('a[href="/admin/signoff-type-forms"]')).toBeNull();
    expect(host.querySelector('a[href="/admin/signoff-type-routing"]')).toBeNull();
    expect(host.querySelector('a[href="/admin/signoff-types"]')).toBeNull();
    const saved = fixture.componentInstance.rows().find(r => r.routing === 'Rendered inspection')!;
    fixture.componentInstance.startEdit(saved);
    fixture.componentInstance.updateField(saved, 'routing', 'Discard me');
    fixture.componentInstance.cancelEdit(saved);
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Discard me');
    tick(2000);
    fixture.destroy();
  }));

  it('creates, reopens, renames and deactivates an inserted definition without numbering it', fakeAsync(() => {
    component.addRow(true);
    let row = component.rows().find(r => r.id === component.editingId())!;
    expect(component.isAdded(row)).toBeTrue();
    component.updateField(row, 'routing', 'Extra inspection');
    component.updateField(row, 'persona', 'Inspector');
    component.saveEdit(component.rows().find(r => r.id === row.id)!);
    row = component.rows().find(r => r.routing === 'Extra inspection')!;
    const id = row.id;
    expect(row.status).toBe('draft');
    expect(isAddedTemplateId('pipe', id)).toBeTrue();
    expect(buildStages(JOBS[0]).some(s => s.id === id)).toBeFalse();
    expect(component.rejectTargets(row).some(t => t.id === id)).toBeFalse();
    component.toggleStatus(row);
    expect(getTemplates('pipe').find(t => t.id === id)!.status).toBe('draft');
    setSignoffTypeRoutingRows('pipe', [...getSignoffTypeRoutingRows('pipe'), { stepId: id, types: [{ type: 'vt', default: true }] }]);
    component.toggleStatus(row);
    expect(getTemplates('pipe').find(t => t.id === id)!.status).toBe('active');
    component.startEdit(row);
    component.updateField(row, 'routing', 'Renamed inspection');
    component.saveEdit(component.rows().find(r => r.id === row.id)!);
    const reopened = TestBed.runInInjectionContext(() => new AdminRoutingSettingsComponent());
    row = reopened.rows().find(r => r.id === row.id)!;
    expect(row.routing).toBe('Renamed inspection');
    expect(row.sequence).toBe(0);
    expect(getSignoffTypeRoutingRows('pipe').some(t => t.stepId === id)).toBeTrue();
    reopened.toggleStatus(row);
    expect(getTemplates('pipe').find(t => t.id === id)!.status).toBe('inactive');
    expect(() => deleteStageTemplate('pipe', id)).toThrowError(/Deactivate/);
    tick(2000);
  }));

  it('cancels an added draft and rejects empty or duplicate names', fakeAsync(() => {
    const count = component.rows().length;
    component.addRow(true);
    let row = component.rows().find(r => r.id === component.editingId())!;
    component.saveEdit(row);
    expect(component.editingId()).toBe(row.id);
    component.updateField(row, 'routing', ' Fit ');
    row = component.rows().find(r => r.id === row.id)!;
    component.saveEdit(row);
    expect(component.editingId()).toBe(row.id);
    component.cancelEdit(row);
    expect(component.rows().length).toBe(count);
    tick(2000);
  }));

  it('enforces classification and activation validation in the configuration owner', () => {
    addStageTemplate('pipe', { id: 'custom-added', label: 'Extra', persona: 'Inspector', classification: 'added' });
    expect(() => updateStageTemplate('pipe', 'custom-added', { status: 'active' })).toThrowError(/Signoff Type/);
    updateStageTemplate('pipe', 'custom-added', { classification: 'numbered', lifecycle: 'repair' });
    const definition = getTemplates('pipe').find(t => t.id === 'custom-added')!;
    expect(definition.classification).toBe('added');
    expect(definition.lifecycle).toBe('ordinary');
  });

  it('pins a new draft at the top with the next numbered position and preserves its number after saving', fakeAsync(() => {
    const before = component.rows().filter(row => !component.isAdded(row));
    const next = Math.max(...before.map(row => row.sequence)) + 1;
    component.addRow();
    TestBed.flushEffects();
    const draft = component.rows().find(row => row.id === component.editingId())!;
    expect(draft.sequence).toBe(next);
    expect(component.sectionRows(false)[0].id).toBe(draft.id);
    tick(2000);
    expect(component.sectionRows(false)[0].id).toBe(draft.id);
    component.updateField(draft, 'routing', 'Extra review');
    component.saveEdit(component.rows().find(row => row.id === draft.id)!);
    TestBed.flushEffects();
    const saved = component.rows().find(row => row.routing === 'Extra review')!;
    expect(saved.sequence).toBe(next);
    expect(component.sectionRows(false).at(-1)!.id).toBe(saved.id);
    const reopened = TestBed.runInInjectionContext(() => new AdminRoutingSettingsComponent());
    expect(reopened.rows().find(row => row.routing === 'Extra review')!.sequence).toBe(next);
    expect(reopened.rows().filter(row => !reopened.isAdded(row)).map(row => row.sequence))
      .toEqual(Array.from({ length: next }, (_, index) => index + 1));
  }));

  it('cancels a pinned draft and reuses its available number', fakeAsync(() => {
    const count = component.rows().length;
    component.addRow();
    const draft = component.rows().find(row => row.id === component.editingId())!;
    component.cancelEdit(draft);
    expect(component.rows().length).toBe(count);
    expect(getTemplates('pipe').some(row => row.id.startsWith('new-'))).toBeFalse();
    component.addRow();
    expect(component.rows().find(row => row.id === component.editingId())!.sequence).toBe(draft.sequence);
    tick(2000);
  }));

  it('offers self, earlier and later routings for Then go to, with add targets', () => {
    const row = component.rows().find(r => r.id === 'fit')!;
    component.openThenRules(row);
    const ids = component.rejectTargets(row).map(t => t.id);
    expect(ids).toContain('fit');
    expect(ids).toContain('pre-fit');
    expect(ids).toContain('sold');
    expect(ids).toContain('repair');
    expect(ids).toContain('engineering-hold');
    const fields = component.ruleDialog()!.state.sections.flatMap(s => s.fields);
    expect(fields.some(f => f.key === 'self.inspectionType')).toBeTrue();
    /* blank is "is blank", not a value to pick */
    expect(fields.find(f => f.key === 'ndtEach')!.options!.map(o => o.value)).not.toContain('');
  });

  it('edits a copy, saves ordered rules and leaves reject settings untouched', () => {
    const row = component.rows().find(r => r.id === 'fit')!;
    component.openThenRules(row);
    let dialog = openedDialog(component);
    dialog.setTo(0, 'tack');
    expect(getTemplates('pipe').find(t => t.id === 'fit')!.thenRules![0].to).toBe('fit');
    dialog.addRule();
    expect(dialog.valid()).toBeFalse();
    dialog.setWhen(1, all(is('self.inspectionType', 'fit')));
    dialog.moveRule(1, -1);
    expect(dialog.valid()).toBeTrue();
    dialog.save();
    const template = getTemplates('pipe').find(t => t.id === 'fit')!;
    expect(template.thenRules!.map(r => r.to)).toEqual(['fit', 'tack']);
    expect(template.rejectToStage).toBeFalsy();
    expect(component.rows().find(r => r.id === row.id)!.thenRules.length).toBe(2);
    component.openThenRules(row);
    dialog = openedDialog(component);
    dialog.removeRule(1);
    dialog.removeRule(0);
    dialog.save();
    expect(getTemplates('pipe').find(t => t.id === 'fit')!.thenRules).toEqual([]);
  });

  it('separates inserted routings and edits the unconditional Excavation fallback', () => {
    expect(component.rows().filter(r => component.isAdded(r)).map(r => r.id)).toEqual([
      'repair', 'excavation-ndt', 'nqc-excavation-ndt', 'engineering-hold',
    ]);
    const row = component.rows().find(r => r.id === 'excavation-ndt')!;
    component.openThenRules(row);
    const dialog = openedDialog(component);
    expect(dialog.rules().at(-1)?.when).toEqual(all());
    expect(dialog.valid()).toBeTrue();
    dialog.setWhen(0, all());
    dialog.save();
    expect(getTemplates('pipe').find(t => t.id === 'excavation-ndt')!.thenRules![0].when).toEqual(all());
  });

  it('keeps the Reject editor on its existing rules and targets', () => {
    const row = component.rows().find(r => r.id === 'root-ndt-mtpt')!;
    component.openThenRules(row);
    component.openRejectRules(row);
    expect(component.ruleDialog()!.state.mode).toBe('reject');
    expect(component.rejectTargets(row).map(t => t.id)).toContain('repair');
    expect(component.rejectTargets(row).map(t => t.id)).toContain('engineering-hold');
    expect(component.ruleDialog()!.state.rules[0].to).toBe('engineering-hold');
  });
});
