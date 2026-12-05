/* Helpers the Admin page specs share: the toast, table rows by name and the Delete confirmation. */
import { expect, type Locator, type Page } from '@playwright/test';

export const toast = (page: Page) => page.locator('.app-toast-host');

/* a button by its accessible name (icon-only buttons have an aria-label) */
export const button = (scope: Locator, name: string) => scope.getByRole('button', { name, exact: true });

/* a table row by the exact text of its first cell */
export const rowNamed = (page: Page, name: string) =>
  page.locator('tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) });

/* answers Delete in the confirmation window */
export async function confirmDelete(page: Page) {
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Delete' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

/* types a condition clause's value; the editor stores it when the box changes */
export async function typeValue(box: Locator, value: string) {
  await box.fill(value);
  await box.press('Tab');
}
