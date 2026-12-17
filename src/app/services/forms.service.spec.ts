import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { FormsService } from './forms.service';
import { FormWithFields, SubmissionWithResponses } from '../models/form.model';
import { SAMPLE_FORM, TEST_API, field, provideTestEnvironment } from '../../testing/test-helpers';

describe('FormsService', () => {
  let service: FormsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestEnvironment() });
    service = TestBed.inject(FormsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists forms', () => {
    service.getForms().subscribe((forms) => expect(forms.length).toBe(1));
    const req = http.expectOne(`${TEST_API}/forms`);
    expect(req.request.method).toBe('GET');
    req.flush([SAMPLE_FORM.form]);
  });

  it('flattens {form, fields} and sorts fields by order_number', () => {
    let result: FormWithFields | undefined;
    service.getFormWithFields('f1').subscribe((form) => (result = form));
    http.expectOne(`${TEST_API}/forms/f1/with-fields`).flush({
      form: SAMPLE_FORM.form,
      fields: [field({ id: 'b', order_number: 2 }), field({ id: 'a', order_number: 1 })],
    });
    expect(result?.name).toBe('Customer feedback');
    expect(result?.fields.map((f) => f.id)).toEqual(['a', 'b']);
  });

  it('loads the public form without auth-only endpoints', () => {
    service.getPublicForm('f1').subscribe((form) => expect(form.fields.length).toBe(4));
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
  });

  it('errors on a malformed form response', () => {
    let failed = false;
    service.getPublicForm('f1').subscribe({ error: () => (failed = true) });
    http.expectOne(`${TEST_API}/forms/f1/public`).flush({});
    expect(failed).toBeTrue();
  });

  it('creates, updates and deletes forms with the expected verbs', () => {
    service.createForm({ name: 'A', description: 'B', fields: [] }).subscribe();
    const create = http.expectOne(`${TEST_API}/forms`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'A', description: 'B', fields: [] });
    create.flush({ form: { id: 'x', name: 'A', description: 'B' }, fields: [] });

    service.updateForm('x', { name: 'A2' }).subscribe();
    const update = http.expectOne(`${TEST_API}/forms/x`);
    expect(update.request.method).toBe('PATCH');
    update.flush({});

    service.deleteForm('x').subscribe();
    const remove = http.expectOne(`${TEST_API}/forms/x`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('manages fields', () => {
    service.getFormFields('f1').subscribe();
    http.expectOne(`${TEST_API}/forms/f1/fields`).flush([]);

    service
      .addFieldToForm('f1', { label: 'L', field_type: 'text', required: false, order_number: 1 })
      .subscribe();
    expect(http.expectOne(`${TEST_API}/forms/f1/fields`).request.method).toBe('POST');

    service.deleteField('f1', 'fld').subscribe();
    expect(http.expectOne(`${TEST_API}/forms/f1/fields/fld`).request.method).toBe('DELETE');
  });

  it('submits responses and reads submissions', () => {
    const dto = { form_id: 'f1', responses: [{ field_id: 'name', response: 'Ada' }] };
    service.submitForm('f1', dto).subscribe((s) => expect(s.id).toBe('s1'));
    const submit = http.expectOne(`${TEST_API}/forms/f1/submit`);
    expect(submit.request.method).toBe('POST');
    expect(submit.request.body).toEqual(dto);
    submit.flush({ id: 's1', form_id: 'f1', submitted_at: '2026-01-01T00:00:00Z' });

    service.getFormSubmissions('f1').subscribe();
    http.expectOne(`${TEST_API}/forms/f1/submissions`).flush([]);

    let detail: SubmissionWithResponses | undefined;
    service.getSubmission('s1').subscribe((d) => (detail = d));
    http.expectOne(`${TEST_API}/forms/submissions/s1`).flush({
      submission: { id: 's1', form_id: 'f1', submitted_at: '2026-01-01T00:00:00Z' },
      responses: [],
    });
    expect(detail?.submission.form_id).toBe('f1');
  });
});
