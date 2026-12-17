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

    const labels = [...el.querySelectorAll('.question-label')].map((l) => l.textContent!.trim());
    expect(labels[0]).toContain('Full name');
    expect(labels[3]).toContain('Languages');
  });

  it('shows validation errors instead of continuing with missing answers', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    const errors = [...el.querySelectorAll('app-dynamic-field .error-text')].map((e) => e.textContent!.trim());
    expect(errors).toEqual(['Type your answer in the box', 'Enter your email address, like name@example.com']);
    expect(el.querySelector('.footer-error')!.textContent).toContain('2 questions need an answer');
    expect(el.textContent).not.toContain('Review your answers');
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
    expect(el.textContent).toContain('Review your answers');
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
    expect(el.querySelector('.error-text')?.textContent).toContain('Choose a file to upload');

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

  it('shows the time estimate, numbered questions and which ones are optional', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    const meta = el.querySelector('.form-meta')!.textContent!.replace(/\s+/g, ' ');
    expect(meta).toContain('About 1 minute');
    expect(meta).toContain('4 questions');
    expect(meta).toContain('All questions are required unless marked (optional).');
    const labels = [...el.querySelectorAll('.question-label')].map((l) => l.textContent!.replace(/\s+/g, ' ').trim());
    expect(labels).toEqual(['1 Full name', '2 Email', '3 Favourite colour (optional)', '4 Languages (optional)']);
    expect(el.querySelectorAll('.option-card input[type="radio"]').length).toBe(3);
    expect(el.querySelector('[data-testid="answered"]')!.textContent!.trim()).toBe('0 of 4 answered');

    type(el, '#response-name', 'Ada');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="answered"]')!.textContent!.trim()).toBe('1 of 4 answered');
  });

  it('lists every answer on the review step with a way back to each question', async () => {
    const { fixture, el } = await setup();
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    type(el, '#response-name', 'Ada Lovelace');
    type(el, '#response-email', 'ada@example.com');
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    const rows = [...el.querySelectorAll('.summary-row')];
    expect(rows.length).toBe(4);
    expect(rows[2].textContent).toContain('Not answered');
    expect(rows[2].querySelector('button')!.textContent!.trim()).toBe('Add');
    expect(el.querySelector('[aria-current="step"]')!.textContent).toContain('Review & submit');

    rows[1].querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.summary-row')).toBeNull();
    expect(document.activeElement?.id).toBe('response-email');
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
