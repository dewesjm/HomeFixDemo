import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BannerPillComponent } from './banner-pill.component';
import { BANNER_PILL_MAX } from '../data/banner';

type Banner = { message: string; type: 'info' | 'warning' | 'error' | 'success' } | null;

/* a page places the banner twice: beside the title and under the header */
@Component({
  standalone: true,
  imports: [BannerPillComponent],
  template: `
    <header class="inline"><app-banner-pill [banner]="banner" placement="inline" /></header>
    <section class="below"><app-banner-pill [banner]="banner" placement="below" /></section>
    <aside class="auto"><app-banner-pill [banner]="banner" placement="auto" /></aside>
  `,
})
class Harness {
  banner: Banner = null;
}

describe('BannerPillComponent', () => {
  let fixture: ComponentFixture<Harness>;
  let host: HTMLElement;
  const text = (place: string) => (host.querySelector('.' + place) as HTMLElement).textContent!.trim();
  const show = (banner: Banner) => { fixture.componentInstance.banner = banner; fixture.detectChanges(); };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Harness] });
    fixture = TestBed.createComponent(Harness);
    host = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('no banner: nothing anywhere', () => {
    expect(text('inline')).toBe('');
    expect(text('below')).toBe('');
    expect(text('auto')).toBe('');
  });

  it('a short message shows beside the title only (the Admin preview shows it too)', () => {
    show({ message: 'Records locked at 6 PM', type: 'warning' });
    expect(text('inline')).toBe('Records locked at 6 PM');
    expect(text('below')).toBe('');
    expect(text('auto')).toBe('Records locked at 6 PM');
  });

  it('a long message shows under the header only', () => {
    const long = 'x'.repeat(BANNER_PILL_MAX + 1);
    show({ message: long, type: 'info' });
    expect(text('inline')).toBe('');
    expect(text('below')).toBe(long);
    expect(text('auto')).toBe(long);
  });

  it('exactly the limit is still short; spaces around it do not count', () => {
    show({ message: '  ' + 'x'.repeat(BANNER_PILL_MAX) + '  ', type: 'info' });
    expect(text('inline')).toBe('x'.repeat(BANNER_PILL_MAX));
    expect(text('below')).toBe('');
  });

  it('a message that grows past the limit moves under the header', () => {
    show({ message: 'Short', type: 'success' });
    show({ message: 'y'.repeat(BANNER_PILL_MAX + 5), type: 'success' });
    expect(text('inline')).toBe('');
    expect(text('below')).toBe('y'.repeat(BANNER_PILL_MAX + 5));
  });
});
