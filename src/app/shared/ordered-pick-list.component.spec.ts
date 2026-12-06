import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OrderedPickListComponent } from './ordered-pick-list.component';

interface Item { key: string; label: string; required?: boolean; group?: string }

@Component({
  standalone: true,
  imports: [OrderedPickListComponent],
  template: `<app-ordered-pick-list [items]="items" [(keys)]="keys" [filter]="filter" />`,
})
class Harness {
  items: Item[] = [
    { key: 'id', label: 'Id', required: true },
    { key: 'name', label: 'Name' },
    { key: 'hull', label: 'Hull' },
    { key: 'date', label: 'Date' },
  ];
  keys = ['id', 'name'];
  filter = '';
}

describe('OrderedPickListComponent', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  let h: Harness;

  const render = () => fixture.detectChanges();
  const sections = () => {
    const shown: string[] = [];
    const hidden: string[] = [];
    let into = shown;
    for (const el of Array.from(host.querySelectorAll('.pick-head, .pick-row label > span:not(.required-tag)'))) {
      if (el.classList.contains('pick-head')) into = el.textContent!.startsWith('Shown') ? shown : hidden;
      else into.push(el.textContent!.trim());
    }
    return { shown, hidden };
  };
  const row = (label: string) => Array.from(host.querySelectorAll('.pick-row'))
    .find(r => r.querySelector('label > span')!.textContent!.trim() === label) as HTMLElement;
  const box = (label: string) => row(label).querySelector('input') as HTMLInputElement;
  const button = (name: string) => host.querySelector(`[aria-label="${name}"]`) as HTMLButtonElement;
  const click = (el: HTMLElement) => { el.click(); render(); };
  const emptyText = () => Array.from(host.querySelectorAll('.empty')).map(e => e.textContent!.trim());

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    h = fixture.componentInstance;
    render();
  });

  afterEach(() => fixture.destroy());

  it('shows the picked keys in order, then the rest; required ones can not be unticked', () => {
    expect(sections()).toEqual({ shown: ['Id', 'Name'], hidden: ['Hull', 'Date'] });
    expect(box('Id').disabled).toBeTrue();
    expect(row('Id').textContent).toContain('required');
    expect(box('Name').disabled).toBeFalse();
  });

  it('ticking adds to the end; unticking moves it back to Not shown', () => {
    click(box('Date'));
    click(box('Hull'));
    expect(h.keys).toEqual(['id', 'name', 'date', 'hull']);
    click(box('Name'));
    expect(h.keys).toEqual(['id', 'date', 'hull']);
    expect(sections().hidden).toEqual(['Name']);
  });

  it('up/down arrows swap neighbours, and are off at the ends', () => {
    h.keys = ['id', 'name', 'hull'];
    render();
    expect(button('Move Id up').disabled).toBeTrue();
    expect(button('Move Hull down').disabled).toBeTrue();
    click(button('Move Hull up'));
    expect(h.keys).toEqual(['id', 'hull', 'name']);
    click(button('Move Id down'));
    expect(h.keys).toEqual(['hull', 'id', 'name']);
  });

  it('with a filter, arrows step past the visible rows only', () => {
    h.items = [...h.items, { key: 'hours', label: 'Hours' }];
    h.keys = ['hull', 'id', 'name', 'hours'];
    h.filter = 'h';
    render();
    expect(sections().shown).toEqual(['Hull', 'Hours']);
    click(button('Move Hours up'));
    expect(h.keys).toEqual(['hours', 'id', 'name', 'hull']);
  });

  it('a filter with no match says so in both sections', () => {
    h.filter = 'zzz';
    render();
    expect(emptyText()).toEqual(['Nothing shown matches "zzz".', 'Nothing else matches "zzz".']);
    h.filter = '';
    h.keys = ['id', 'name', 'hull', 'date'];
    render();
    expect(emptyText()).toEqual(['Everything is shown.']);
  });

  it('drag and drop: down lands below the target, up lands above it', () => {
    h.keys = ['id', 'name', 'hull', 'date'];
    render();
    const drag = (from: string, to: string) => {
      const data = new DataTransfer();
      row(from).dispatchEvent(new DragEvent('dragstart', { dataTransfer: data }));
      row(to).dispatchEvent(new DragEvent('dragover', { dataTransfer: data, cancelable: true }));
      render();
      const side = row(to).classList.contains('drop-below') ? 'below' : row(to).classList.contains('drop-above') ? 'above' : '';
      row(to).dispatchEvent(new DragEvent('drop', { dataTransfer: data, cancelable: true }));
      render();
      return side;
    };
    expect(drag('Id', 'Date')).toBe('below');
    expect(h.keys).toEqual(['name', 'hull', 'date', 'id']);
    expect(drag('Id', 'Name')).toBe('above');
    expect(h.keys).toEqual(['id', 'name', 'hull', 'date']);
    expect(host.querySelector('.dragging, .drop-above, .drop-below')).toBeNull();
  });

  describe('grouped', () => {
    beforeEach(() => {
      h.items = [
        { key: 'id', label: 'Id', required: true, group: 'Joint' },
        { key: 'hull', label: 'Hull', group: 'Joint' },
        { key: 'gwp', label: 'GWP', group: 'Procedure' },
        { key: 'wtn', label: 'WTN', group: 'Procedure' },
      ];
      h.keys = ['id', 'hull'];
      render();
    });

    const groupButton = (group: string, name: string) => Array.from(host.querySelectorAll('.pick-group'))
      .find(g => g.querySelector('.group-head span')!.textContent === group)!
      .querySelectorAll('button')[name === 'add all' ? 0 : 1] as HTMLButtonElement;

    it('Not shown is split by group; a fully shown group stays listed with "All shown."', () => {
      const heads = Array.from(host.querySelectorAll('.group-head > span:first-child')).map(s => s.textContent);
      expect(heads).toEqual(['Joint', 'Procedure']);
      expect(host.querySelector('.pick-group')!.textContent).toContain('All shown.');
    });

    it('add all appends the group; remove all keeps required items', () => {
      click(groupButton('Procedure', 'add all'));
      expect(h.keys).toEqual(['id', 'hull', 'gwp', 'wtn']);
      click(groupButton('Joint', 'remove all'));
      expect(h.keys).toEqual(['id', 'gwp', 'wtn']);
      click(groupButton('Procedure', 'add all'));
      expect(h.keys).toEqual(['id', 'gwp', 'wtn']);
    });
  });
});
