// Root component — the app shell: collapsible sidebar (menu + sync status + theme button)
// and the routed content area where each screen renders. Also watches the service worker
// for a new deploy and surfaces a "new version available" reload prompt.
import { AdminTableScopeDirective } from './shared/admin-table-scope.directive';
import { Component, effect, signal, inject, ViewChild, ElementRef } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { CompactNavDirective } from './shared/compact-nav.directive';
import { AvatarMenuComponent } from './shared/avatar-menu/avatar-menu.component';
import { ToastHostComponent } from './shared/toast-host.component';
import { ConfirmDialogComponent } from './shared/confirm-dialog.component';
import { SecurityKeyPromptComponent } from './shared/security-key-prompt.component';
import { SyncStatusComponent } from './shared/sync-status/sync-status.component';
import {
  LucideTable, LucideHistory, LucideSlidersHorizontal, LucideTextCursorInput, LucideSettings, LucideWorkflow, LucideTag,
  LucideStepForward, LucideCircleArrowUp, LucideRefreshCw,
  LucideMapPin, LucideTarget, LucideMegaphone, LucideClipboardList, LucideLayers,
    LucideShield, LucideLink, LucideUpload, LucideSearch, LucideExternalLink, LucideUserCog, LucideUserCheck,
    LucideList, LucideListTree, LucideToggleRight, LucideDatabase, LucideLayoutList,
    LucideBug, LucideClipboardCheck, LucideDroplet, LucideMap, LucideListChecks, LucidePlug
} from '@lucide/angular';
import { getQuickLinks, QuickLink } from './data/quick-links';
import { ViewerService } from './weld-record/access-logic/viewer.service';
import { featureToggles } from './data/feature-toggles';

// check for version updates periodically, only full refresh will check
const UPDATE_POLL_MS = 5 * 60 * 1000;

/* which top-level system a page belongs to; anything not claimed by another system is Weld Record
   (My Assignments, Pipe Welding, History, Makeup, Admin) */
function systemForUrl(url: string): string {
  if (url.startsWith('/weld-planning')) return 'Weld Planning';
  if (url.startsWith('/weld-assignment')) return 'Weld Dispatch';
  if (url.startsWith('/weld-engineering')) return 'Weld Engineering';
  return 'Weld Record';
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    AdminTableScopeDirective, RouterOutlet, RouterLink, RouterLinkActive,
    AvatarMenuComponent, ToastHostComponent, ConfirmDialogComponent, SecurityKeyPromptComponent, CompactNavDirective, SyncStatusComponent,
    LucideCircleArrowUp, LucideRefreshCw, LucideMapPin, LucideTarget,
    LucideTable, LucideHistory, LucideSlidersHorizontal, LucideTextCursorInput, LucideSettings, LucideWorkflow, LucideTag,
  LucideStepForward, LucideMegaphone, LucideClipboardList, LucideLayers,
  LucideShield, LucideLink, LucideUpload, LucideSearch, LucideExternalLink, LucideUserCog, LucideUserCheck,
  LucideList, LucideListTree, LucideToggleRight, LucideDatabase, LucideLayoutList,
  LucideBug, LucideClipboardCheck, LucideDroplet, LucideMap, LucideListChecks, LucidePlug
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  readonly viewer = inject(ViewerService);
  readonly canAccessWeldRecordApi = this.viewer.canAccessApi;
  title = 'welding-inspection';

  private swUpdate = inject(SwUpdate);
  private router = inject(Router);
  private readonly currentUrl = signal(this.router.url);
  /* true once a new deploy is ready to activate */
  updateReady = signal(false);

  @ViewChild('pipeWeldingDetails') pipeWeldingDetails?: ElementRef<HTMLDetailsElement>;
  @ViewChild('wpDetails') wpDetails?: ElementRef<HTMLDetailsElement>;
  @ViewChild('waDetails') waDetails?: ElementRef<HTMLDetailsElement>;
  @ViewChild('weDetails') weDetails?: ElementRef<HTMLDetailsElement>;
  @ViewChild('qlDetails') qlDetails?: ElementRef<HTMLDetailsElement>;
  @ViewChild('flatAdminDetails') flatAdminDetails?: ElementRef<HTMLDetailsElement>;

  /* demo only: admin-configurable shortcut links, shown in the top nav */
  quickLinks = signal<QuickLink[]>(getQuickLinks());

  private suppressToggle = false;

  activeSystem = signal('Weld Record');

  /* demo only: pulls the active system's own items up into the top-level horizontal bar (in place of
     the 4 system dropdowns), its Admin still as its own dropdown -- one click fewer per page. One switch
     for all systems: it always flattens whichever system the current page belongs to. On by default, so the
     app opens on Weld Record's flat bar with Pipe Welding (the '' route) selected. */
  toggles = featureToggles;
  flatNav = signal(true);
  toggleFlatNav() { this.flatNav.update(v => !v); }

  private closeAll(except?: ElementRef<HTMLDetailsElement>) {
    this.suppressToggle = true;
    [this.pipeWeldingDetails, this.wpDetails, this.waDetails, this.weDetails, this.qlDetails, this.flatAdminDetails].forEach(ref => {
      if (ref && ref !== except) {
        ref.nativeElement.open = false;
        /* also collapse nested Admin submenus so they are closed next time */
        ref.nativeElement.querySelectorAll('details').forEach(d => d.open = false);
      }
    });
    setTimeout(() => this.suppressToggle = false, 0);
  }

  onPipeWeldingToggle() { if (!this.suppressToggle) setTimeout(() => this.closeAll(this.pipeWeldingDetails)); }
  onWpToggle()  { if (!this.suppressToggle) setTimeout(() => this.closeAll(this.wpDetails)); }
  onWaToggle()  { if (!this.suppressToggle) setTimeout(() => this.closeAll(this.waDetails)); }
  onWeToggle()  { if (!this.suppressToggle) setTimeout(() => this.closeAll(this.weDetails)); }
  onQlToggle()  { if (!this.suppressToggle) setTimeout(() => this.closeAll(this.qlDetails)); }
  onFlatAdminToggle() { if (!this.suppressToggle) setTimeout(() => this.closeAll(this.flatAdminDetails)); }

  /* Cap a flyout submenu to the space below where it opens, so it scrolls instead of running off-screen. */
  fitSubmenu(e: Event) {
    const details = e.target as HTMLDetailsElement;
    if (!details.open) return;
    const menu = details.querySelector<HTMLElement>(':scope > .submenu');
    if (!menu) return;
    const bottomGap = 8;
    menu.style.maxHeight = `${window.innerHeight - menu.getBoundingClientRect().top - bottomGap}px`;
  }

  constructor() {
    effect(() => {
      const url = this.currentUrl();
      const adminPage = url.split(/[?#]/, 1)[0];
      const adminAccess = adminPage === '/admin/groups' ? this.viewer.canManageGroups()
        : adminPage === '/admin/services' ? this.viewer.canAccessWeldRecordServices()
        : adminPage === '/admin/routing-override' ? this.viewer.canOverrideRouting()
        : this.viewer.canMaintainAdminTables();
      if ((!adminAccess && adminPage.startsWith('/admin/')) ||
          (!this.viewer.canViewMakeup() && /^\/makeup(?:[/?#]|$)/.test(url)) ||
          (!this.viewer.canUseMyAssignments() && /^\/assignments(?:[/?#]|$)/.test(url)) ||
          (!this.viewer.canUseClassicPipeWelding() && /^\/pipe-welding-classic(?:[/?#]|$)/.test(url))) {
        void this.router.navigateByUrl('/pipe-welding');
      }
    });
    document.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      /* close on outside click, or when a real (non-disabled) menu link is chosen */
      const link = target.closest('.dropdown-wrapper a');
      if (!target.closest('.dropdown-wrapper') || (link && !link.classList.contains('menu-disabled'))) {
        this.closeAll();
      }
    });

    /* derive active system from current route */
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd)
    ).subscribe(e => {
      const url = e.urlAfterRedirects || e.url;
      this.currentUrl.set(url);
      this.activeSystem.set(systemForUrl(url));
    });

    /* also set on initial load */
    this.activeSystem.set(systemForUrl(this.router.url));

    if (this.swUpdate.isEnabled) {
      // check for updates + button to update now, PWA/offline important
      this.swUpdate.versionUpdates
        .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'))
        .subscribe(() => this.updateReady.set(true));
      /* a corrupted worker cache (e.g. mid-deploy) falls back to the network silently; offer the same reload */
      this.swUpdate.unrecoverable.subscribe(() => this.updateReady.set(true));

      // On an interval and whenever the tab regains focus (the worker also checks by itself on page load).
      const check = () => this.swUpdate.checkForUpdate().catch(() => { /* offline / transient */ });
      setInterval(check, UPDATE_POLL_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    }
  }

  /* activate the waiting worker and reload. Saved data is left alone: outdated caches are cleared on the
     next load only when CURRENT_VERSION changed (data/app-version.ts), not on every deploy. */
  reloadForUpdate() {
    this.swUpdate.activateUpdate().catch(() => false).then(() => document.location.reload());
  }
}
