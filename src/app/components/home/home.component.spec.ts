import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { HomeComponent } from './home.component';
import { ToastService } from '../../shared/toast/toast.service';
import { SAMPLE_FORM, TEST_API, provideTestEnvironment, signIn } from '../../../testing/test-helpers';

const COUNTED_FORMS = [
  { ...SAMPLE_FORM.form, response_count: 14, last_response_at: '2026-12-16T10:00:00Z' },
  { id: 'f2', name: 'Event signup', description: 'RSVP', response_count: 0, last_response_at: null },
];

describe('HomeComponent', () => {
  let http: HttpTestingController;

  async function setup() {
    signIn();
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(HomeComponent);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  async function setupWithForms(forms: object[] = COUNTED_FORMS) {
    const ctx = await setup();
    http.expectOne(`${TEST_API}/forms`).flush(forms);
    await ctx.fixture.whenStable();
    return ctx;
  }

  const items = (el: HTMLElement) => el.querySelectorAll('.form-item');

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('lists the user forms and filters them by search', async () => {
    const { fixture, el } = await setup();
    expect(el.textContent).toContain('Loading forms');

    http.expectOne(`${TEST_API}/forms`).flush(COUNTED_FORMS);
    await fixture.whenStable();
    expect(items(el).length).toBe(2);

    const search = el.querySelector<HTMLInputElement>('#form-search')!;
    search.value = 'event';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(items(el).length).toBe(1);
    expect(items(el)[0].textContent).toContain('Event signup');
  });

  it('summarises the forms and shows each form’s responses', async () => {
    const { el } = await setupWithForms();
    expect(el.querySelector('[data-testid="forms-summary"]')!.textContent!.trim()).toBe(
      '2 forms · 14 responses in total',
    );
    const [busy, quiet] = [...items(el)].map((item) => item.textContent!.replace(/\s+/g, ' '));
    expect(busy).toContain('14');
    expect(busy).toContain('Last on 16 Dec');
    expect(quiet).toContain('No responses yet');
  });

  it('leaves the total out when the API does not send response counts', async () => {
    const { el } = await setupWithForms([SAMPLE_FORM.form]);
    expect(el.querySelector('[data-testid="forms-summary"]')!.textContent!.trim()).toBe('1 form');
  });

  it('shows an empty state with a way to create the first form', async () => {
    const { el } = await setupWithForms([]);
    expect(el.textContent).toContain('No forms yet');
    expect(el.querySelector('a[href="/create-form"]')?.textContent).toContain('Create your first form');
  });

  it('says when nothing matches the search and can clear it', async () => {
    const { fixture, el } = await setupWithForms();
    const search = el.querySelector<HTMLInputElement>('#form-search')!;
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.textContent).toContain('No forms match “zzz”');

    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Clear search'))!.click();
    await fixture.whenStable();
    expect(items(el).length).toBe(2);
  });

  it('shows a friendly error with retry when the API is unreachable', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms`).error(new ProgressEvent('error'), { status: 0 });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain("can't reach the Formify server");

    el.querySelector<HTMLButtonElement>('.alert__action')!.click();
    http.expectOne(`${TEST_API}/forms`).flush([SAMPLE_FORM.form]);
    await fixture.whenStable();
    expect(items(el).length).toBe(1);
  });

  it('opens a read-only preview of a form', async () => {
    const { fixture, el } = await setupWithForms([SAMPLE_FORM.form]);

    el.querySelector<HTMLButtonElement>('.form-name')!.click();
    await fixture.whenStable();
    http.expectOne(`${TEST_API}/forms/f1/with-fields`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    const dialog = el.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Customer feedback');
    expect(dialog.querySelectorAll('app-dynamic-field').length).toBe(4);
    expect(dialog.querySelector<HTMLInputElement>('#preview-name')!.disabled).toBeTrue();
  });

  it('copies the share link and confirms with a toast', async () => {
    const { fixture, el } = await setupWithForms([SAMPLE_FORM.form]);
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();

    el.querySelector<HTMLButtonElement>('[aria-label="Share Customer feedback"]')!.click();
    await fixture.whenStable();

    expect(write).toHaveBeenCalledWith(`${window.location.origin}/form/f1`);
    expect(TestBed.inject(ToastService).message()).toBe('Link to “Customer feedback” copied to clipboard');
  });

  it('deletes a form only after confirming in the dialog', async () => {
    const { fixture, el } = await setupWithForms();
    const more = el.querySelector<HTMLButtonElement>('[aria-label="More actions for Customer feedback"]')!;

    more.click();
    await fixture.whenStable();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    el.querySelector<HTMLButtonElement>('[role="menuitem"]')!.click();
    await fixture.whenStable();

    const dialog = el.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('Delete “Customer feedback”?');
    expect(dialog.textContent).toContain('its 14 responses');
    http.expectNone(`${TEST_API}/forms/f1`);

    [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Delete form'))!.click();
    const req = http.expectOne(`${TEST_API}/forms/f1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(dialog.open).toBeFalse();
    expect(items(el).length).toBe(1);
    expect(TestBed.inject(ToastService).message()).toBe('“Customer feedback” was deleted');
  });

  it('keeps the dialog open with an error when the delete fails', async () => {
    const { fixture, el } = await setupWithForms();
    el.querySelector<HTMLButtonElement>('[aria-label="More actions for Customer feedback"]')!.click();
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[role="menuitem"]')!.click();
    await fixture.whenStable();

    const dialog = el.querySelector<HTMLDialogElement>('dialog')!;
    [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Delete form'))!.click();
    http.expectOne(`${TEST_API}/forms/f1`).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(dialog.open).toBeTrue();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();
    expect(items(el).length).toBe(2);

    [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Cancel')!.click();
    await fixture.whenStable();
    expect(dialog.open).toBeFalse();
  });
});
