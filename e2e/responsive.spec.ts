import { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { signInAs } from './support/mock-api';

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('small screens (320px)', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('key pages fit without horizontal scrolling', async ({ page, api }) => {
    const owner = api.addUser('a.really.long.email.address@example.com', 'secret123');
    const form = api.addForm(owner, 'A form with a fairly long name to test wrapping', [
      { label: 'Name', field_type: 'text', required: true, options: null },
      { label: 'Choice', field_type: 'radio', required: false, options: 'One,Two' },
    ]);

    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sign Up' })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.goto('/auth/signup');
    await expect(page.getByRole('button', { name: 'Sign Up' })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.goto(`/form/${form.id}`);
    await expect(page.getByRole('button', { name: 'Review answers' })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await signInAs(page, owner);
    await page.goto('/home');
    await expect(page.locator('.form-card')).toHaveCount(1);
    await expect(page.locator('.forms-table')).toHaveCount(0);
    // Phones get a bottom tab bar instead of the header navigation.
    const tabs = page.getByRole('navigation', { name: 'Main' });
    await expect(tabs).toHaveCount(1);
    await expect(tabs.getByRole('link', { name: 'New form' })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.goto('/create-form');
    await expect(page.getByLabel('Form name')).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.goto(`/analytics/${form.id}`);
    await expect(page.getByRole('heading', { name: `${form.name} analytics` })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await signInAs(page, api.ensureDemoAccount());
    await page.goto('/home');
    await expect(page.getByRole('note')).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});
