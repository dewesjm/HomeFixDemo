/* Admin > Groups: adding, canceling, saving and deleting groups across reloads, per joint type permissions,
   Change History, the built-in groups, and the Groups and admin-table grants checked in both menu layouts, by
   direct navigation and after a viewer change. Persona queues, Fit signing and History access through Groups
   are in viewer.spec.ts; a Signoff Type's grant in admin-signoff-types.spec.ts. Each test starts from the seed
   (fresh browser context). */
import { test, expect, type Page } from '@playwright/test';
import { STORAGE } from '../src/app/data/storage-keys';
import { toast, confirmDelete, rowNamed } from './support/admin-page';

const groupRows = (page: Page) => page.locator('table').first().locator('tbody tr');
const historyRows = (page: Page) => page.locator('table').nth(1).locator('tbody tr');
/* the group row open for editing */
const openRow = (page: Page) => groupRows(page).filter({ has: page.locator('input[type=text]') });
const checkbox = (page: Page, name: string) => openRow(page).getByRole('checkbox', { name, exact: true });
const historyRow = (page: Page, group: string, action: string) =>
  historyRows(page).filter({ has: page.getByRole('cell', { name: group, exact: true }) })
    .filter({ has: page.getByRole('cell', { name: action, exact: true }) });

async function viewAs(page: Page, label: string) {
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByLabel('View as').selectOption({ label });
  await page.getByRole('button', { name: 'User menu' }).click();
}

/* checks which Admin links the top bar has, in the flattened layout and then in the all-systems one */
async function expectAdminLinks(page: Page, links: { groups: boolean; tables: boolean }) {
  const nav = page.locator('nav.topnav');
  for (const layout of ['Show all systems', /^Flatten /]) {
    await expect(nav.locator('a[href="/admin/groups"]')).toHaveCount(links.groups ? 1 : 0);
    await expect(nav.locator('a[href="/admin/locations"]')).toHaveCount(links.tables ? 1 : 0);
    await nav.getByRole('button', { name: layout }).click();
  }
}

test('a new group: Cancel leaves nothing, a name is required, Save keeps personas and permissions per joint type, Delete removes it', async ({ page }) => {
  await page.goto('/admin/groups');
  const before = await groupRows(page).count();
  await page.getByRole('button', { name: 'Add group' }).click();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(groupRows(page)).toHaveCount(before);

  await page.getByRole('button', { name: 'Add group' }).click();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page)).toContainText('Enter a group name.');
  /* a name another group has, in any case, is refused */
  await openRow(page).getByPlaceholder('e.g. NDT-Inspectors').fill(' fitting ');
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('Group already exists');
  await openRow(page).getByPlaceholder('e.g. NDT-Inspectors').fill(' QA Leads ');
  await openRow(page).getByPlaceholder('e.g. Level II NDT technicians').fill('Quality leads.');
  await checkbox(page, 'Inspector').check();
  await checkbox(page, 'Search records').check();
  await checkbox(page, 'Deprogress').check();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expect(toast(page).last()).toContainText('SavedQA Leads');

  await page.reload();
  await expect(groupRows(page)).toHaveCount(before + 1);
  const qa = rowNamed(page, 'QA Leads');
  await expect(qa).toContainText('Quality leads.');
  await expect(qa).toContainText('Inspector');
  await expect(qa).toContainText('Search records');
  await expect(qa).toContainText('Routing (Pipe)');
  await expect(qa).toContainText('Deprogress');
  const added = historyRow(page, 'QA Leads', 'Added');
  await expect(added).toContainText('Added persona Inspector');
  await expect(added).toContainText('Granted Search records');
  await expect(added).toContainText('Granted Pipe: Deprogress');

  /* Search records is shared; Deprogress was granted for Pipe only */
  await page.getByRole('combobox', { name: 'Joint type' }).selectOption({ label: 'Structural' });
  await expect(page).toHaveURL(/type=structural/);
  await expect(qa).toContainText('Search records');
  await expect(qa).not.toContainText('Deprogress');
  await page.goBack();
  await expect(qa).toContainText('Deprogress');

  await page.getByRole('button', { name: 'Delete QA Leads' }).click();
  await confirmDelete(page);
  await page.reload();
  await expect(groupRows(page)).toHaveCount(before);
  await expect(historyRow(page, 'QA Leads', 'Deleted')).toContainText('Had Pipe: Deprogress');
});

test('Cancel undoes persona and permission edits; a Structural grant is saved for Structural only', async ({ page }) => {
  await page.goto('/admin/groups');
  const fitting = rowNamed(page, 'Fitting');
  const text = (await fitting.textContent()) ?? '';
  const changes = await historyRows(page).count();
  await page.getByRole('button', { name: 'Edit Fitting' }).click();
  await checkbox(page, 'Fitting').uncheck();
  await checkbox(page, 'Welding').check();
  await checkbox(page, 'Release Engineering Hold').check();
  await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(fitting).toHaveText(text);
  await page.reload();
  await expect(fitting).toHaveText(text);
  await expect(historyRows(page)).toHaveCount(changes);

  await page.goto('/admin/groups?type=structural');
  await page.getByRole('button', { name: 'Edit Fitting' }).click();
  await checkbox(page, 'Release Engineering Hold').check();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(fitting).toContainText('Release Engineering Hold');
  await expect(historyRow(page, 'Fitting', 'Changed')).toHaveText(/Granted Structural: Release Engineering Hold/);
  await page.goto('/admin/groups');
  await expect(fitting).not.toContainText('Release Engineering Hold');
});

test('the built-in groups cannot be deleted, their grants are fixed, and Administrators keep Groups access', async ({ page }) => {
  await page.goto('/admin/groups');
  for (const name of ['Developer', 'Administrators']) {
    await expect(page.getByRole('button', { name: `Delete ${name}` })).toBeDisabled();
    await page.getByRole('button', { name: `Edit ${name}` }).click();
    await expect(openRow(page).getByRole('checkbox')).toHaveCount(0);
    await openRow(page).getByRole('button', { name: 'Cancel' }).click();
  }

  /* a stored copy without the grants still gives them */
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify([
    { id: 'developer', name: 'Developer', description: '', personas: [], allowed: [] },
    { id: 'g1', name: 'Administrators', description: '', personas: [], allowed: [] },
  ])), STORAGE.adminGroups);
  await page.reload();
  await expect(rowNamed(page, 'Administrators')).toContainText('Manage groups and permissions');
  await viewAs(page, 'Alex (Administrator)');
  await expectAdminLinks(page, { groups: true, tables: true });
  await page.goto('/admin/groups');
  await expect(page.getByRole('heading', { name: 'Groups' })).toBeVisible();
});

test('Manage groups and admin tables are separate grants, in both menu layouts, direct navigation and after a viewer change', async ({ page }) => {
  await page.goto('/admin/groups');
  await page.getByRole('button', { name: 'Edit View' }).click();
  await checkbox(page, 'Manage groups and permissions').check();
  await openRow(page).getByRole('button', { name: 'Save' }).click();

  await viewAs(page, 'Casey (View)');
  await expectAdminLinks(page, { groups: true, tables: false });
  await page.goto('/admin/locations');
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await page.goto('/admin/groups');
  await expect(page.getByRole('heading', { name: 'Groups' })).toBeVisible();

  /* the viewer swaps their own grant: the menu follows without a reload */
  await page.getByRole('button', { name: 'Edit View' }).click();
  await checkbox(page, 'Manage groups and permissions').uncheck();
  await checkbox(page, 'Maintain other admin tables').check();
  await openRow(page).getByRole('button', { name: 'Save' }).click();
  await expectAdminLinks(page, { groups: false, tables: true });
  await page.goto('/admin/groups');
  await expect(page).toHaveURL(/\/pipe-welding$/);
  await page.goto('/admin/locations');
  await expect(page.getByRole('heading', { name: 'Locations' })).toBeVisible();

  /* another viewer without either grant has no Admin links */
  await viewAs(page, 'Bob (Fitter)');
  await expectAdminLinks(page, { groups: false, tables: false });
});
