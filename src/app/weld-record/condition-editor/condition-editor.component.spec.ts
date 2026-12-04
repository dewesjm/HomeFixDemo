import { TestBed } from '@angular/core/testing';
import '../routing-logic/routing-settings-rules';
import { ConditionEditorComponent } from './condition-editor.component';
import { ConditionGroup, GroupClause } from '../conditions-logic/condition-group';
import { EditorSection } from '../conditions-logic/condition-fields';
import { conditionSections } from '../qualifications-logic/qual-conditions';

describe('Condition editor', () => {
  const SECTIONS: EditorSection[] = [
    { name: 'Joint Details', fields: [
      { key: 'ss', label: 'SS', options: [{ value: 'NS', label: 'NS' }, { value: 'SS', label: 'SS' }, { value: 'HI', label: 'HI' }] },
      { key: 'drawing', label: 'Drawing' },
      { key: 'old', label: 'Old field', hidden: true },
    ] },
    { name: 'User', fields: [{ key: 'user', label: 'User', options: [{ value: 'SELF', label: 'SELF' }, { value: 'Ann', label: 'Ann' }], alone: true }] },
  ];

  async function create(group: ConditionGroup, sections = SECTIONS, emptyText = '') {
    const f = TestBed.createComponent(ConditionEditorComponent);
    f.componentRef.setInput('group', group);
    f.componentRef.setInput('sections', sections);
    f.componentRef.setInput('emptyText', emptyText);
    let emitted: ConditionGroup | undefined;
    f.componentInstance.changed.subscribe(g => emitted = g);
    f.detectChanges(); await f.whenStable(); f.detectChanges();
    return { f, host: f.nativeElement as HTMLElement, emitted: () => emitted };
  }
  const one = (c: GroupClause): ConditionGroup => ({ op: 'all', items: [c] });
  const options = (host: HTMLElement, label: string) =>
    Array.from(host.querySelector<HTMLSelectElement>(`[aria-label="${label}"]`)!.options).map(o => o.textContent?.trim());

  it('offers every comparison, and one value from a droplist for a field with a set list', async () => {
    const { host, emitted } = await create(one({ field: 'ss', op: 'is', value: 'SS' }));
    expect(options(host, 'Comparison')).toEqual(['is', 'is not', 'contains', 'does not contain', 'is blank', 'is not blank']);
    expect(options(host, 'Value')).toEqual(['Select a value…', 'NS', 'SS', 'HI']);
    const value = host.querySelector<HTMLSelectElement>('select[aria-label="Value"]')!;
    value.value = 'HI'; value.dispatchEvent(new Event('change'));
    expect(emitted()!.items[0]).toEqual({ field: 'ss', op: 'is', value: 'HI' });
  });

  it('takes typed text for contains and for a field with no set list; none for is blank', async () => {
    const { f, host, emitted } = await create(one({ field: 'drawing', op: 'is', value: 'A' }));
    expect(host.querySelector('input[aria-label="Value"]')).not.toBeNull();
    f.componentInstance.setComparison(0, 'contains');
    expect(emitted()!.items[0]).toEqual({ field: 'drawing', op: 'contains', value: 'A' });
    f.componentInstance.setComparison(0, 'blank');
    expect(emitted()!.items[0]).toEqual({ field: 'drawing', op: 'blank' });
    const blank = await create(one({ field: 'drawing', op: 'blank' }));
    expect(blank.host.querySelector('[aria-label="Value"]')).toBeNull();
    expect(blank.host.textContent).not.toContain('Enter or select a value.');
  });

  it('asks for a value until one is set', async () => {
    const { host } = await create(one({ field: 'ss', op: 'is' }));
    expect(host.textContent).toContain('Enter or select a value.');
  });

  it('adds clauses and nested groups of the opposite kind, and removes them', async () => {
    const { f, emitted } = await create(one({ field: 'ss', op: 'is', value: 'SS' }));
    f.componentInstance.addGroup();
    expect(emitted()!.items[1]).toEqual({ op: 'any', items: [{ field: 'ss', op: 'is' }] });
    f.componentInstance.addClause();
    expect(emitted()!.items.length).toBe(2);
    f.componentInstance.removeItem(0);
    expect(emitted()!.items).toEqual([]);
  });

  it('shows the empty text while the condition has no clauses', async () => {
    const { host } = await create({ op: 'all', items: [] }, SECTIONS, 'Always');
    expect(host.textContent).toContain('Always');
  });

  it('hides a hidden field unless the clause already uses it', async () => {
    expect(options((await create(one({ field: 'ss', op: 'is', value: 'SS' }))).host, 'Field')).not.toContain('Old field');
    expect(options((await create(one({ field: 'old', op: 'is', value: 'x' }))).host, 'Field')).toContain('Old field');
  });

  it('keeps an alone field to the only clause, with no comparison', async () => {
    const { host } = await create(one({ field: 'user', op: 'is', value: 'SELF' }));
    expect(host.querySelector('[aria-label="Comparison"]')).toBeNull();
    expect(options(host, 'Value')).toEqual(['SELF', 'Ann']);
    const two = await create({ op: 'all', items: [{ field: 'ss', op: 'is', value: 'SS' }, { field: 'drawing', op: 'is', value: 'A' }] });
    expect(options(two.host, 'Field')).not.toContain('User');
  });

  it('Qualifications offers fields on the Qualification Check forms only', async () => {
    const offered = options((await create(one({ field: 'ss', op: 'is', value: 'SS' }), conditionSections())).host, 'Field');
    expect(offered).toContain('Weld Color');
    expect(offered).not.toContain('Filler Metal MIC');
    expect(offered).not.toContain('Joining Item MIC verified');
  });
});
