import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Person } from '../data/people';
import { PersonSearchInputComponent } from './person-search-input.component';

@Component({
  standalone: true,
  imports: [PersonSearchInputComponent],
  template: `
    @if (mode === 'text') {
      <app-person-search-input [value]="value" [includeTitles]="titles" (commit)="commits.push($event); value = $event" />
    } @else {
      <app-person-search-input mode="picker" [selected]="person" [includeTitles]="titles" emptyHint="below foreman level"
                               (select)="person = $event" (clear)="person = null" />
    }
  `,
})
class Harness {
  mode: 'text' | 'picker' = 'text';
  value = '';
  commits: string[] = [];
  person: Person | null = null;
  titles: string[] = [];
}

describe('PersonSearchInputComponent', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  let h: Harness;

  const render = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const input = () => host.querySelector('input') as HTMLInputElement | null;
  const type = async (value: string) => {
    input()!.dispatchEvent(new Event('focus'));
    input()!.value = value;
    input()!.dispatchEvent(new Event('input'));
    await render();
  };
  const suggestions = () => Array.from(host.querySelectorAll('ul.menu li')).map(li => {
    const spans = li.querySelectorAll('a > span');
    return (spans.length ? Array.from(spans).map(s => s.textContent!.trim()).join(' ') : li.textContent!).replace(/\s+/g, ' ').trim();
  });
  const choose = async (i: number) => {
    const a = host.querySelectorAll('ul.menu li a')[i] as HTMLElement;
    const down = new MouseEvent('mousedown', { cancelable: true });
    a.dispatchEvent(down);
    expect(down.defaultPrevented).withContext('mousedown keeps focus in the box').toBeTrue();
    await render();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    h = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  describe('text mode', () => {
    beforeEach(async () => { await render(); });

    it('no list until something is typed; matches show last, first, title, PERNR and id', async () => {
      input()!.dispatchEvent(new Event('focus'));
      await render();
      expect(host.querySelector('ul.menu')).toBeNull();
      await type('rourke');
      expect(suggestions()).toEqual(['Rourke, Mike Welder · PERNR 10023101 · E10231']);
    });

    it('picking a suggestion fills "First Last · PERNR" and commits it', async () => {
      await type('10023101');
      await choose(0);
      expect(input()!.value).toBe('Mike Rourke · 10023101');
      expect(h.commits).toEqual(['Mike Rourke · 10023101']);
      expect(host.querySelector('ul.menu')).toBeNull();
    });

    it('a name not in the directory says No match and is kept as typed on blur', async () => {
      await type('Zed Outsider');
      expect(suggestions()).toEqual(['No match']);
      input()!.dispatchEvent(new Event('blur'));
      await render();
      expect(h.commits).toEqual(['Zed Outsider']);
      expect(host.querySelector('ul.menu')).toBeNull();
    });

    it('follows a value changed from outside', async () => {
      h.value = 'Kate Brown · 20041714';
      await render();
      expect(input()!.value).toBe('Kate Brown · 20041714');
    });

    it('includeTitles limits the suggestions', async () => {
      h.titles = ['Foreman'];
      await render();
      await type('johnson');
      expect(suggestions()).toEqual(['Johnson, John Foreman · PERNR 30050116 · E30501']);
    });
  });

  describe('picker mode', () => {
    beforeEach(async () => { h.mode = 'picker'; await render(); });

    it('picking shows a chip with name, title and id; Clear person goes back to an empty search', async () => {
      await type('kate br');
      expect(suggestions()).toEqual(['Brown, Kate O63 Records Specialist · PERNR 20041714 · E20417']);
      await choose(0);
      expect(h.person!.id).toBe('E20417');
      expect(input()).toBeNull();
      expect(host.textContent!.replace(/\s+/g, ' ')).toContain('Kate Brown · O63 Records Specialist · E20417');
      (host.querySelector('[title="Clear person"]') as HTMLButtonElement).click();
      await render();
      expect(h.person).toBeNull();
      expect(input()!.value).toBe('');
    });

    it('no match names the hint; the clear search button empties the box', async () => {
      await type('nobody');
      expect(suggestions()).toEqual(['No one below foreman level matches "nobody"']);
      (host.querySelector('[aria-label="Clear person search"]') as HTMLButtonElement).click();
      await render();
      expect(input()!.value).toBe('');
      expect(host.querySelector('ul.menu')).toBeNull();
    });

    it('blur closes the list without picking', async () => {
      await type('johnson');
      expect(suggestions().length).toBe(3);
      input()!.dispatchEvent(new Event('blur'));
      await render();
      expect(host.querySelector('ul.menu')).toBeNull();
      expect(h.person).toBeNull();
    });
  });
});
