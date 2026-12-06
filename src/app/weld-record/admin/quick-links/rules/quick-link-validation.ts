/* Admin > Quick Links row check: the message for a missing Label or URL, a URL that isn't a web address, or a
   Label or URL already listed (case ignored); '' when the link can be saved. */
import { QuickLink } from '../../../../data/quick-links';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function quickLinkError(link: QuickLink, others: QuickLink[]): string {
  const label = link.label.trim();
  const url = link.url.trim();
  if (!label || !url) return 'Enter a Label and a URL';
  if (!isWebAddress(url)) return 'Enter a URL starting with http:// or https://';
  if (others.some(o => same(o.label, label))) return 'Quick link label already exists';
  if (others.some(o => same(o.url, url))) return 'Quick link URL already exists';
  return '';
}

function isWebAddress(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  try { return !!new URL(url).host; } catch { return false; }
}
