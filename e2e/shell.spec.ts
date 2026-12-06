/* App shell pieces every page shares: the top bar's fit to the window, the long banner strip and a toast's Dismiss. */
import { expect, test } from '@playwright/test';

import { toast } from './support/admin-page';

test('Top bar: full labels on a wide window, icons on a narrow one, and every link still named and working', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/pipe-welding');
  const nav = page.locator('nav.topnav');
  /* named by its label ("Pipe") while it shows, by its title ("Pipe Welding") when compact */
  const pipe = nav.locator('a[href="/pipe-welding"]');
  await expect(pipe).toHaveAccessibleName(/Pipe/);
  await expect(pipe.locator('.nav-label')).toBeVisible();

  await page.setViewportSize({ width: 640, height: 900 });
  /* the label goes, the link keeps its name (from its title) and stays on screen and clickable */
  await expect(pipe.locator('.nav-label')).toBeHidden();
  await expect(pipe).toBeVisible();
  await expect(pipe).toHaveAccessibleName('Pipe Welding');
  const right = await page.locator('.topnav-right').boundingBox();
  expect(right!.x + right!.width).toBeLessThanOrEqual(640);
  await nav.locator('a[href="/history"]').click();
  await expect(page).toHaveURL(/\/history$/);
  await pipe.click();
  await expect(page).toHaveURL(/\/pipe-welding$/);

  /* wide again: labels back */
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(pipe.locator('.nav-label')).toBeVisible();
});

test('Banner: a long message shows once, as a strip under the page header', async ({ page }) => {
  const message = 'Records are locked from 6 PM Friday to 6 AM Monday while the nightly load runs. Sign before then.';
  await page.goto('/admin/banner');
  await page.getByPlaceholder(/Scheduled maintenance/).fill(message);
  await page.getByRole('checkbox', { name: 'Enabled' }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Banner saved');

  await page.goto('/pipe-welding');
  await expect(page.getByText(message)).toHaveCount(1);
  await expect(page.getByText(message)).toBeVisible();
  /* under the header row, not beside the title */
  const title = await page.getByRole('heading').first().boundingBox();
  const strip = await page.getByText(message).boundingBox();
  expect(strip!.y).toBeGreaterThan(title!.y + title!.height - 1);
});

test('Toast: Dismiss closes it before its time is up', async ({ page }) => {
  await page.goto('/admin/banner');
  await page.getByPlaceholder(/Scheduled maintenance/).fill('Hello');
  await page.getByRole('button', { name: 'Save' }).click();
  const saved = toast(page).locator('.alert', { hasText: 'Banner saved' });
  await expect(saved).toBeVisible();
  await saved.getByRole('button', { name: 'Dismiss' }).click();
  await expect(saved).toHaveCount(0);
});
