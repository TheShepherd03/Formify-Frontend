import { expect, test } from './fixtures';
import { signInAs } from './support/mock-api';

test.describe('form builder, public form and analytics', () => {
  test('create a form with several field types, fill it in publicly and see the analytics', async ({
    page,
    api,
  }) => {
    const owner = api.addUser('owner@example.com', 'secret123');
    await signInAs(page, owner);

    // Build the form
    await page.goto('/home');
    await page.getByRole('link', { name: 'Create form' }).click();
    await expect(page).toHaveURL(/\/create-form$/);

    await page.getByLabel('Form Name').fill('Conference RSVP');
    await page.getByLabel('Description').fill('Let us know if you can make it');

    const addField = async (type: string, label: string, options?: string, required = false) => {
      await page.locator(`.element-item[data-type="${type}"]`).click();
      // The settings panel switches to the new field once it has rendered.
      await expect(page.getByLabel('Field Label')).toHaveValue(`New ${type} field`);
      await page.getByLabel('Field Label').fill(label);
      if (options !== undefined) {
        await page.getByLabel('Options').fill(options);
      }
      if (required) {
        await page.getByRole('switch', { name: 'Required Field' }).check();
      }
    };
    await addField('text', 'Full name', undefined, true);
    await addField('email', 'Email', undefined, true);
    await addField('number', 'Guests');
    await addField('radio', 'Attending', 'Yes,No,Maybe', true);
    await addField('checkbox', 'Sessions', 'Keynote,Workshops,Networking');
    await addField('dropdown', 'T-shirt size', 'S,M,L');
    await addField('date', 'Arrival date');

    await expect(page.locator('.field-item')).toHaveCount(7);
    await page.getByRole('button', { name: 'Publish Form' }).click();
    await expect(page.getByText('Form published successfully!')).toBeVisible();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('button', { name: 'Conference RSVP', exact: true })).toBeVisible();

    const form = api.forms.find((f) => f.name === 'Conference RSVP')!;
    expect(api.fieldsOf(form.id).map((f) => f.field_type)).toEqual([
      'text',
      'email',
      'number',
      'radio',
      'checkbox',
      'dropdown',
      'date',
    ]);

    // Respondent fills in the public form
    await page.goto(`/form/${form.id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Conference RSVP' })).toBeVisible();

    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('This field is required')).toHaveCount(3);

    await page.getByLabel('Full name').fill('Grace Hopper');
    await page.getByLabel('Email').fill('grace@example.com');
    await page.getByLabel('Guests').fill('2');
    await page.getByLabel('Yes').check();
    await page.getByLabel('Keynote').check();
    await page.getByLabel('Workshops').check();
    await page.getByLabel('T-shirt size').selectOption('M');
    await page.getByLabel('Arrival date').fill('2026-05-14');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Review Your Information' })).toBeVisible();
    await expect(page.locator('.summary-content')).toContainText('Keynote, Workshops');
    await page.getByRole('button', { name: 'Confirm & Submit' }).click();

    await expect(page).toHaveURL(/\/confirmation\//);
    await expect(page.getByRole('heading', { name: 'Form Submitted Successfully!' })).toBeVisible();
    await expect(page.getByText('"Conference RSVP"')).toBeVisible();

    const submitted = api.calls.find((c) => c.method === 'POST' && c.path.endsWith('/submit'))!;
    expect((submitted.body as { responses: unknown[] }).responses).toContainEqual(
      expect.objectContaining({ response: 'Keynote,Workshops' }),
    );

    // Owner looks at the analytics
    await page.goto(`/analytics/${form.id}`);
    await expect(page.getByRole('heading', { name: 'Form Analytics' })).toBeVisible();
    await expect(page.getByTestId('metric-total')).toHaveText('1');
    await expect(page.getByRole('cell', { name: 'Grace Hopper' })).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(5);
  });

  test('editing a form replaces its fields and keeps the order', async ({ page, api }) => {
    const owner = api.addUser('owner@example.com', 'secret123');
    const form = api.addForm(owner, 'Feedback', [
      { label: 'Name', field_type: 'text', required: false, options: null },
      { label: 'Rating', field_type: 'radio', required: true, options: '1,2,3' },
    ]);
    await signInAs(page, owner);

    await page.goto('/home');
    await page.getByRole('button', { name: 'Edit Feedback' }).click();
    await expect(page.getByLabel('Form Name')).toHaveValue('Feedback');
    await expect(page.locator('.field-item')).toHaveCount(2);

    await page.locator('.element-item[data-type="email"]').click();
    await expect(page.getByLabel('Field Label')).toHaveValue('New email field');
    await page.getByLabel('Field Label').fill('Contact email');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Form updated successfully!')).toBeVisible();

    expect(api.fieldsOf(form.id).map((f) => [f.label, f.order_number])).toEqual([
      ['Name', 1],
      ['Rating', 2],
      ['Contact email', 3],
    ]);
  });

  test('the dashboard preview and share link work', async ({ page, api, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const owner = api.addUser('owner@example.com', 'secret123');
    const form = api.addForm(owner, 'Newsletter', [
      { label: 'Email', field_type: 'email', required: true, options: null },
    ]);
    await signInAs(page, owner);

    await page.goto('/home');
    await page.getByRole('button', { name: 'Newsletter', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Form Preview' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Email')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: 'Copy share link for Newsletter' }).click();
    await expect(page.getByText('Form link copied to clipboard!')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/form/${form.id}`);
  });

  test('a missing public form shows a friendly error', async ({ page, api }) => {
    void api;
    await page.goto('/form/does-not-exist');
    await expect(page.getByRole('alert')).toContainText("doesn't exist");
  });
});
