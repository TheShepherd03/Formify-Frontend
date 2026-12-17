import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { HomeComponent } from './home.component';
import { SAMPLE_FORM, TEST_API, provideTestEnvironment, signIn } from '../../../testing/test-helpers';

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

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('lists the user forms and filters them by search', async () => {
    const { fixture, el } = await setup();
    expect(el.textContent).toContain('Loading forms');

    http.expectOne(`${TEST_API}/forms`).flush([
      SAMPLE_FORM.form,
      { id: 'f2', name: 'Event signup', description: 'RSVP' },
    ]);
    await fixture.whenStable();
    expect(el.querySelectorAll('.form-card').length).toBe(2);

    const search = el.querySelector<HTMLInputElement>('#form-search')!;
    search.value = 'event';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const cards = el.querySelectorAll('.form-card');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Event signup');
  });

  it('shows an empty state', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms`).flush([]);
    await fixture.whenStable();
    expect(el.textContent).toContain('No forms found');
  });

  it('shows a friendly error with retry when the API is unreachable', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms`).error(new ProgressEvent('error'), { status: 0 });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain("can't reach the Formify server");

    el.querySelector<HTMLButtonElement>('.alert__action')!.click();
    http.expectOne(`${TEST_API}/forms`).flush([SAMPLE_FORM.form]);
    await fixture.whenStable();
    expect(el.querySelectorAll('.form-card').length).toBe(1);
  });

  it('opens a read-only preview of a form', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms`).flush([SAMPLE_FORM.form]);
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('.form-title')!.click();
    await fixture.whenStable();
    http.expectOne(`${TEST_API}/forms/f1/with-fields`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    const dialog = el.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Customer feedback');
    expect(dialog.querySelectorAll('app-dynamic-field').length).toBe(4);
    expect(dialog.querySelector<HTMLInputElement>('#preview-name')!.disabled).toBeTrue();
  });

  it('deletes a form after confirmation', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms`).flush([SAMPLE_FORM.form]);
    await fixture.whenStable();
    spyOn(window, 'confirm').and.returnValue(true);

    el.querySelector<HTMLButtonElement>('.delete-button')!.click();
    const req = http.expectOne(`${TEST_API}/forms/f1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(el.querySelectorAll('.form-card').length).toBe(0);
  });
});
