import { test, expect } from '@playwright/test';

/* Release to Welding follows Fit-Up Release's Persona on Admin > Routing Settings, not the Foreman name */
test('Release to Welding goes to whoever Fit-Up Release Persona and permission name', async ({ page }) => {
  await page.goto('/admin/groups');
  const inspector = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Inspectors who handle inspection routings.', exact: true }) });
  await inspector.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('checkbox', { name: 'Sign Fit-Up Release', exact: true }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await page.goto('/admin/routing-settings');
  await page.getByRole('button', { name: 'Edit persona for Fit-Up Release' }).click();
  await page.getByRole('combobox', { name: 'Otherwise persona' }).selectOption('Inspector');
  await page.getByRole('button', { name: 'Save persona' }).click();

  await page.goto('/pipe-welding');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Taylor (Inspector)' });
  await page.getByRole('button', { name: 'User menu' }).click();
  const role = page.getByRole('combobox', { name: 'Role', exact: true });
  await expect(role.locator('option:checked')).toHaveText('Inspector');

  const atRelease = page.getByRole('row').filter({ hasText: 'Fit-Up Release' }).first();
  await atRelease.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Release to Welding/ }).click();
  /* asks first, naming the number of joints; Cancel releases nothing */
  await expect(page.getByText('Release 1 joint to welding?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Released to Welding')).toHaveCount(0);
  await page.getByRole('button', { name: /Release to Welding/ }).click();
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByText('Released to Welding')).toBeVisible();

  /* the Foreman no longer sees Fit-Up Release joints in their queue */
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Morgan (Foreman)' });
  await page.getByRole('button', { name: 'User menu' }).click();
  await expect(role.locator('option:checked')).toHaveText('Foreman');
  await expect(page.getByRole('row').filter({ hasText: 'Fit-Up Release' })).toHaveCount(0);
});

/* the Foreman always sees the button; it is greyed out until every selected joint is at Fit-Up Release */
test('Release to Welding shows to the Foreman whatever is selected', async ({ page }) => {
  await page.goto('/pipe-welding');
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label: 'Morgan (Foreman)' });
  await page.getByRole('button', { name: 'User menu' }).click();
  const release = page.getByRole('button', { name: /Release to Welding/ });
  await expect(release).toBeDisabled();

  const notAtRelease = page.getByRole('row').filter({ has: page.getByRole('checkbox') })
    .filter({ hasNotText: 'Fit-Up Release' }).nth(1);
  await notAtRelease.getByRole('checkbox').check();
  await expect(release).toBeDisabled();
  await notAtRelease.getByRole('checkbox').uncheck();

  await page.getByRole('row').filter({ hasText: 'Fit-Up Release' }).first().getByRole('checkbox').check();
  await expect(release).toBeEnabled();
});

/* the Role picked only filters the list: Developer and Administrators release with View picked */
for (const person of ['Developer', 'Alex (Administrator)']) {
  test(`${person} can Release to Welding with the View role picked`, async ({ page }) => {
    await page.goto('/pipe-welding');
    await page.getByRole('button', { name: 'User menu' }).click();
    await page.getByLabel('View as').selectOption({ label: person });
    await page.getByRole('button', { name: 'User menu' }).click();
    const role = page.getByRole('combobox', { name: 'Role', exact: true });
    await expect(role.locator('option:checked')).toHaveText('View All');

    const atRelease = page.getByRole('row').filter({ hasText: 'Fit-Up Release' }).first();
    await atRelease.getByRole('checkbox').check();
    await page.getByRole('button', { name: /Release to Welding/ }).click();
    await expect(page.getByText('Release 1 joint to welding?')).toBeVisible();
    await page.getByRole('button', { name: 'Release', exact: true }).click();
    await expect(page.getByText('Released to Welding')).toBeVisible();
  });
}
