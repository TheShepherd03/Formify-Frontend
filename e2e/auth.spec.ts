import { expect, test } from './fixtures';

test.describe('launch and authentication', () => {
  test('launch page shows the brand and both entry points', async ({ page, api }) => {
    void api;
    await page.goto('/');
    await expect(page).toHaveTitle('Formify');
    await expect(page.getByRole('img', { name: 'Formify' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign Up' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log In' })).toBeVisible();

    await page.getByRole('link', { name: 'Log In' }).click();
    await expect(page).toHaveURL(/\/auth\/login$/);
  });

  test('a new user can sign up and lands on an empty dashboard', async ({ page, api }) => {
    await page.goto('/auth/signup');
    await page.getByLabel('Email address').fill('new.user@example.com');
    await page.getByLabel('Password', { exact: true }).fill('secret123');
    await page.getByLabel('Confirm password').fill('secret123');
    await page.getByText('I agree with Terms & Conditions').click();
    await page.getByRole('button', { name: 'Sign Up' }).click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('heading', { name: 'No forms yet' })).toBeVisible();
    await expect(page.getByTestId('forms-summary')).toHaveText('0 forms');
    expect(api.users.map((u) => u.email)).toContain('new.user@example.com');
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeTruthy();
  });

  test('an existing user can log in, and a wrong password shows an error', async ({ page, api }) => {
    const user = api.addUser('ada@example.com', 'correct-horse');
    api.addForm(user, 'Team survey', [
      { label: 'Name', field_type: 'text', required: true, options: null },
    ]);

    await page.goto('/auth/login');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByLabel('Password').fill('wrong');
    await page.getByRole('button', { name: 'Log In' }).click();
    await expect(page.getByRole('alert')).toContainText('Invalid credentials');
    await expect(page.getByRole('alert')).not.toContainText('test@example.com');

    await page.getByLabel('Password').fill('correct-horse');
    await page.getByRole('button', { name: 'Log In' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('button', { name: 'Team survey', exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Account menu/ }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/home');
    await expect(page).toHaveURL(/\/$/);
  });

  test('a friendly message is shown when the API cannot be reached', async ({ page }) => {
    await page.route('**/api/**', (route) => route.abort('connectionrefused'));
    await page.goto('/auth/login');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByLabel('Password').fill('whatever');
    await page.getByRole('button', { name: 'Log In' }).click();
    await expect(page.getByRole('alert')).toContainText("can't reach the Formify server");
  });
});
