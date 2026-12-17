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
    await page.getByRole('link', { name: 'New form' }).click();
    await expect(page).toHaveURL(/\/create-form$/);

    await page.getByLabel('Form name').fill('Conference RSVP');
    await page.getByLabel('Description').fill('Let us know if you can make it');

    const addField = async (type: string, label: string, options?: string, required = false) => {
      await page.locator(`.element-item[data-type="${type}"]`).click();
      // The new field opens in its editor with the label focused.
      await expect(page.getByLabel('Question label')).toHaveValue(`New ${type} field`);
      await expect(page.getByLabel('Question label')).toBeFocused();
      await page.getByLabel('Question label').fill(label);
      if (options !== undefined) {
        await page.getByLabel('Options').fill(options);
      }
      if (required) {
        await page.getByRole('switch', { name: 'Required' }).check();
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
    await page.getByRole('button', { name: 'Publish form' }).click();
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

    await expect(page.getByText('About 2 minutes')).toBeVisible();
    await expect(page.getByText('7 questions')).toBeVisible();
    await expect(page.locator('.q-optional')).toHaveCount(4);
    await page.getByRole('button', { name: 'Review answers' }).click();
    await expect(page.locator('app-dynamic-field .error-text')).toHaveText([
      'Type your answer in the box',
      'Enter your email address, like name@example.com',
      'Choose one of the options',
    ]);
    await expect(page.getByRole('alert')).toContainText('3 questions need an answer');
    await expect(page.getByLabel('Full name')).toBeFocused();

    await page.getByLabel('Full name').fill('Grace Hopper');
    await page.getByLabel('Email').fill('grace@example.com');
    await page.getByLabel('Guests').fill('2');
    await page.getByLabel('Yes').check();
    await page.getByLabel('Keynote').check();
    await page.getByLabel('Workshops').check();
    await page.getByLabel('T-shirt size').selectOption('M');
    await page.getByLabel('Arrival date').fill('2026-05-14');
    await expect(page.getByTestId('answered')).toHaveText('7 of 7 answered');
    await page.getByRole('button', { name: 'Review answers' }).click();

    await expect(page.getByRole('heading', { name: 'Review your answers' })).toBeVisible();
    await expect(page.locator('.summary-content')).toContainText('Keynote, Workshops');

    // "Edit" goes back to that question, then the review step comes back.
    await page.getByRole('button', { name: 'Edit Guests' }).click();
    const guests = page.getByRole('spinbutton', { name: /Guests/ });
    await expect(guests).toBeFocused();
    await guests.fill('4');
    await page.getByRole('button', { name: 'Review answers' }).click();
    await expect(page.locator('.summary-row', { hasText: 'Guests' }).locator('dd')).toHaveText('4');
    await page.getByRole('button', { name: 'Confirm & Submit' }).click();

    await expect(page).toHaveURL(/\/confirmation\//);
    await expect(page.getByRole('heading', { name: 'Form Submitted Successfully!' })).toBeVisible();
    await expect(page.getByText('"Conference RSVP"')).toBeVisible();

    const submitted = api.calls.find((c) => c.method === 'POST' && c.path.endsWith('/submit'))!;
    expect((submitted.body as { responses: unknown[] }).responses).toContainEqual(
      expect.objectContaining({ response: 'Keynote,Workshops' }),
    );
    expect((submitted.body as { responses: unknown[] }).responses).toContainEqual(
      expect.objectContaining({ response: '4' }),
    );

    // Owner looks at the analytics
    await page.goto(`/analytics/${form.id}`);
    await expect(page.getByRole('heading', { name: 'Conference RSVP analytics' })).toBeVisible();
    await expect(page.getByTestId('metric-total')).toHaveText('1');
    await expect(page.getByRole('cell', { name: 'Grace Hopper' })).toBeVisible();
    // A daily column chart plus one donut per single-choice question (radio, dropdown).
    await expect(page.locator('canvas')).toHaveCount(3);
    await expect(page.locator('[data-choice-kind="single"]')).toHaveCount(2);
    // Multi-select answers are bars with the share of respondents.
    const sessions = page.locator('[data-choice-kind="multi"]');
    await expect(sessions).toContainText('Multiple choice · 1 respondent');
    await expect(sessions.locator('.bar').first()).toContainText('100%');
  });

  test('editing a form replaces its fields and keeps the order', async ({ page, api }) => {
    const owner = api.addUser('owner@example.com', 'secret123');
    const form = api.addForm(owner, 'Feedback', [
      { label: 'Name', field_type: 'text', required: false, options: null },
      { label: 'Rating', field_type: 'radio', required: true, options: '1,2,3' },
    ]);
    await signInAs(page, owner);

    await page.goto('/home');
    await page.getByRole('link', { name: 'Edit Feedback' }).click();
    await expect(page.getByLabel('Form name')).toHaveValue('Feedback');
    await expect(page.locator('.field-item')).toHaveCount(2);

    await page.locator('.element-item[data-type="email"]').click();
    await expect(page.getByLabel('Question label')).toHaveValue('New email field');
    await page.getByLabel('Question label').fill('Contact email');
    await page.getByRole('button', { name: 'Save changes' }).click();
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
    const dialog = page.getByRole('dialog', { name: 'Form preview' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Email')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: 'Share Newsletter' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Link to “Newsletter” copied to clipboard' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/form/${form.id}`);
  });

  test('the dashboard shows response counts and deletes a form after confirming in a dialog', async ({
    page,
    api,
  }) => {
    const owner = api.addUser('owner@example.com', 'secret123');
    const quiet = api.addForm(owner, 'Quiet form', [
      { label: 'Name', field_type: 'text', required: true, options: null },
    ]);
    const busy = api.addForm(owner, 'Busy form', [
      { label: 'Name', field_type: 'text', required: true, options: null },
    ]);
    const [nameField] = api.fieldsOf(busy.id);
    api.addSubmission(busy, { [nameField.id]: 'Ada' }, new Date('2026-12-14T10:00:00Z'));
    api.addSubmission(busy, { [nameField.id]: 'Grace' }, new Date('2026-12-16T10:00:00Z'));
    await signInAs(page, owner);

    await page.goto('/home');
    await expect(page.getByTestId('forms-summary')).toHaveText('2 forms · 2 responses in total');
    const busyRow = page.locator('.form-row', { hasText: 'Busy form' });
    await expect(busyRow).toContainText('2');
    await expect(busyRow).toContainText('Last on 16 Dec 2026');
    await expect(page.locator('.form-row', { hasText: 'Quiet form' })).toContainText('No responses yet');

    // Delete lives in the "More actions" menu and asks first.
    const more = page.getByRole('button', { name: 'More actions for Quiet form' });
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('menuitem', { name: 'Delete form…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete “Quiet form”?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(more).toBeFocused();
    expect(api.forms.some((f) => f.id === quiet.id)).toBe(true);

    await more.click();
    await page.getByRole('menuitem', { name: 'Delete form…' }).click();
    await dialog.getByRole('button', { name: 'Delete form' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.form-row')).toHaveCount(1);
    await expect(page.getByRole('status').filter({ hasText: '“Quiet form” was deleted' })).toBeVisible();
    await expect(page.getByTestId('forms-summary')).toHaveText('1 form · 2 responses in total');
    expect(api.forms.some((f) => f.id === quiet.id)).toBe(false);
  });

  test('a missing public form shows a friendly error', async ({ page, api }) => {
    void api;
    await page.goto('/form/does-not-exist');
    await expect(page.getByRole('alert')).toContainText("doesn't exist");
  });
});
