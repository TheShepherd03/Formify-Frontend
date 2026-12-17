import { expect, test } from './fixtures';
import { DEMO_EMAIL } from './support/mock-api';

test.describe('try the demo', () => {
  test('a visitor opens the demo from the launch page and explores it', async ({ page, api }) => {
    await page.goto('/');
    const demo = page.getByRole('button', { name: 'Try the demo' });
    await expect(demo).toBeVisible();
    await demo.click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('button', { name: 'Customer Feedback', exact: true })).toBeVisible();
    await expect(page.getByRole('note')).toContainText("You're using a shared demo account");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('user') ?? '{}'))).toEqual({
      email: DEMO_EMAIL,
    });
    expect(api.calls.filter((c) => c.path === '/auth/demo')).toHaveLength(1);

    const form = api.forms.find((f) => f.name === 'Customer Feedback')!;
    await page.goto(`/analytics/${form.id}`);
    await expect(page.getByTestId('metric-total')).toHaveText('3');
    await expect(page.getByRole('cell', { name: 'Amara Okafor' })).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByText(DEMO_EMAIL)).toBeVisible();
    await expect(page.getByText('Email and password changes are turned off')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Profile' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Change Password' })).toHaveCount(0);
  });

  test('the demo is also offered on the login page and does not duplicate data', async ({ page, api }) => {
    await page.goto('/auth/login');
    await page.getByRole('button', { name: 'Try the demo' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.getByRole('button', { name: /Account menu/ }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/auth/signup');
    await page.getByRole('button', { name: 'Try the demo' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.locator('.form-item')).toHaveCount(1);
    expect(api.users.filter((u) => u.email === DEMO_EMAIL)).toHaveLength(1);
  });

  test('a failed demo login shows an error and stays on the page', async ({ page }) => {
    await page.route('**/api/auth/demo', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"Unavailable"}' }),
    );
    await page.goto('/');
    const demo = page.getByRole('button', { name: 'Try the demo' });
    await demo.click();

    await expect(page.getByRole('alert')).toContainText('ran into a problem');
    await expect(page).toHaveURL(/\/$/);
    await expect(demo).toBeFocused();
    await expect(demo).not.toHaveAttribute('aria-disabled');
  });
});
