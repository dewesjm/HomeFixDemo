import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { canDeactivateGuard } from './can-deactivate.guard';
import { ConfirmService } from './confirm.service';

/* stands in for the joint page: canDeactivate is false while it has unsigned edits */
@Component({ standalone: true, template: 'joint' })
class EditPage {
  static dirty = false;
  static asked = 0;
  canDeactivate() { EditPage.asked++; return !EditPage.dirty; }
}

@Component({ standalone: true, template: 'elsewhere' })
class OtherPage {}

describe('canDeactivateGuard', () => {
  let harness: RouterTestingHarness;
  let router: Router;
  let confirm: ConfirmService;

  const settle = () => new Promise(r => setTimeout(r));

  beforeEach(async () => {
    EditPage.dirty = false;
    EditPage.asked = 0;
    TestBed.configureTestingModule({
      providers: [provideRouter([
        { path: 'joint', component: EditPage, canDeactivate: [canDeactivateGuard] },
        { path: 'other', component: OtherPage },
      ])],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/joint');
    router = TestBed.inject(Router);
    confirm = TestBed.inject(ConfirmService);
  });

  it('without edits, leaving goes straight through and asks nothing', async () => {
    const done = await router.navigateByUrl('/other');
    expect(done).toBeTrue();
    expect(router.url).toBe('/other');
    expect(confirm.request()).toBeNull();
  });

  describe('with unsigned edits', () => {
    beforeEach(() => { EditPage.dirty = true; });

    it('asks "Unsaved changes" with Stay and Leave', async () => {
      router.navigateByUrl('/other');
      await settle();
      expect(confirm.request()).toEqual(jasmine.objectContaining({
        header: 'Unsaved changes',
        message: 'You have unsaved signoff data. Are you sure you want to leave?',
        acceptLabel: 'Leave',
        rejectLabel: 'Stay',
      }));
      expect(router.url).toBe('/joint');
    });

    it('Stay keeps the page', async () => {
      const nav = router.navigateByUrl('/other');
      await settle();
      confirm.resolve(false);
      expect(await nav).toBeFalse();
      expect(router.url).toBe('/joint');
      expect(harness.routeNativeElement!.textContent).toContain('joint');
    });

    it('Leave goes on to the new page', async () => {
      const nav = router.navigateByUrl('/other');
      await settle();
      confirm.resolve(true);
      expect(await nav).toBeTrue();
      expect(router.url).toBe('/other');
      expect(harness.routeNativeElement!.textContent).toContain('elsewhere');
    });

    it('after Stay, the next try asks again (one question per try, nothing left pending)', async () => {
      const first = router.navigateByUrl('/other');
      await settle();
      confirm.resolve(false);
      await first;
      expect(confirm.request()).toBeNull();

      const second = router.navigateByUrl('/other');
      await settle();
      expect(confirm.request()?.header).toBe('Unsaved changes');
      expect(EditPage.asked).toBe(2);
      confirm.resolve(true);
      expect(await second).toBeTrue();
    });

    it('a second navigation while the question is open (e.g. Back) replaces the first; the answer applies to it', async () => {
      const first = router.navigateByUrl('/other');
      await settle();
      const second = router.navigateByUrl('/other?again=1');
      await settle();
      expect(await first).toBeFalse();
      expect(EditPage.asked).toBe(2);
      confirm.resolve(true);
      expect(await second).toBeTrue();
      expect(router.url).toBe('/other?again=1');
      expect(confirm.request()).toBeNull();
    });
  });
});
