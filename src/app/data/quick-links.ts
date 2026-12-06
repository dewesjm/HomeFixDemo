/* Admin-configurable shortcut links (localStorage-backed), shown in the top nav */
import { signal } from '@angular/core';
import { STORAGE } from './storage-keys';

export interface QuickLink {
  id: string;
  label: string;
  url: string;
}

const LS_KEY = STORAGE.quickLinks;
export function getQuickLinks(): QuickLink[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    const links: QuickLink[] = raw ? JSON.parse(raw) : [];
    // Hide the old sample shortcut if a browser saved it with its custom links.
    return links.filter(link =>
      !(link?.id === 'ql-1' && link.label === 'Google' && link.url === 'https://www.google.com'),
    );
  } catch { return []; }
}

/* the saved links, read by the Quick Links menu so a change on Admin > Quick Links shows there right away */
export const quickLinks = signal<QuickLink[]>(getQuickLinks());

export function setQuickLinks(links: QuickLink[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(links));
  quickLinks.set(getQuickLinks());
}
