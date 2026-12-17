import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { FormSubmissionComponent } from './form-submission.component';
import { SAMPLE_FORM, TEST_API, field, provideTestEnvironment } from '../../../testing/test-helpers';

describe('FormSubmissionComponent', () => {
  let http: HttpTestingController;

  async function setup() {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [FormSubmissionComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(FormSubmissionComponent);
    fixture.componentRef.setInput('id', 'f1');
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function type(el: HTMLElement, selector: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  afterEach(() => http.verify());

  it('renders the public form fields in their saved order', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms/f1/public`).flush({
      form: SAMPLE_FORM.form,
      fields: [...SAMPLE_FORM.fields].reverse(),
    });
    await fixture.whenStable();

    const labels = [...el.querySelectorAll('.field-label')].map((l) => l.textContent!.trim());
    expect(labels[0]).toContain('Full name');
    expect(labels[3]).toContain('Languages');
  });

  it('shows validation errors instead of continuing with missing answers', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    expect(el.querySelectorAll('.field-error').length).toBe(2);
    expect(el.textContent).not.toContain('Review Your Information');
  });

  it('reviews and submits the answers in the API format', async () => {
    const { fixture, el } = await setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    type(el, '#response-name', 'Ada Lovelace');
    type(el, '#response-email', 'ada@example.com');
    el.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1].click();
    el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[0].click();
    el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1].click();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Review Your Information');
    expect(el.querySelector('.summary-content')!.textContent).toContain('TypeScript, Java');

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const req = http.expectOne(`${TEST_API}/forms/f1/submit`);
    expect(req.request.body).toEqual({
      form_id: 'f1',
      responses: [
        { field_id: 'name', response: 'Ada Lovelace' },
        { field_id: 'email', response: 'ada@example.com' },
        { field_id: 'colour', response: 'Green' },
        { field_id: 'langs', response: 'TypeScript,Java' },
      ],
    });
    req.flush({ id: 's1', form_id: 'f1', submitted_at: '2026-01-01T00:00:00Z' });
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/confirmation', 's1'], jasmine.anything());
  });

  it('records the chosen file name for a required file field', async () => {
    const { fixture, el } = await setup();
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    http.expectOne(`${TEST_API}/forms/f1/public`).flush({
      form: SAMPLE_FORM.form,
      fields: [field({ id: 'cv', label: 'CV', field_type: 'file', required: true })],
    });
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.field-error')?.textContent).toContain('This field is required');

    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    const files = new DataTransfer();
    files.items.add(new File(['hello'], 'cv.pdf', { type: 'application/pdf' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.summary-content')!.textContent).toContain('cv.pdf');

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const req = http.expectOne(`${TEST_API}/forms/f1/submit`);
    expect(req.request.body.responses).toEqual([{ field_id: 'cv', response: 'cv.pdf' }]);
    req.flush({ id: 's9', form_id: 'f1', submitted_at: '2026-01-01T00:00:00Z' });
  });

  it('offers a retry when the form cannot be loaded', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms/f1/public`).error(new ProgressEvent('error'), { status: 0 });
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("can't reach the Formify server");

    el.querySelector<HTMLButtonElement>('.alert__action')!.click();
    await fixture.whenStable();
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
    await fixture.whenStable();
    expect(el.querySelector('h1')!.textContent).toContain('Customer feedback');
  });
});
