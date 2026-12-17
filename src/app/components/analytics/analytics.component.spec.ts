import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { AnalyticsComponent, csvCell } from './analytics.component';
import { SAMPLE_FORM, TEST_API, provideTestEnvironment, signIn } from '../../../testing/test-helpers';

describe('AnalyticsComponent', () => {
  afterEach(() => localStorage.clear());

  it('escapes CSV cells', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it('loads submissions and computes the metrics', async () => {
    signIn();
    await TestBed.configureTestingModule({
      imports: [AnalyticsComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AnalyticsComponent);
    fixture.componentRef.setInput('id', 'f1');
    await fixture.whenStable();

    const now = new Date().toISOString();
    http.expectOne(`${TEST_API}/forms`).flush([SAMPLE_FORM.form]);
    http.expectOne(`${TEST_API}/forms/f1/with-fields`).flush(SAMPLE_FORM);
    http.expectOne(`${TEST_API}/forms/f1/submissions`).flush([
      { id: 's1', form_id: 'f1', submitted_at: now },
      { id: 's2', form_id: 'f1', submitted_at: now },
    ]);
    http.expectOne(`${TEST_API}/forms/submissions/s1`).flush({
      submission: { id: 's1', form_id: 'f1', submitted_at: now },
      responses: [
        { submission_id: 's1', field_id: 'name', response: 'Ada' },
        { submission_id: 's1', field_id: 'email', response: 'ada@example.com' },
        { submission_id: 's1', field_id: 'colour', response: 'Red' },
        { submission_id: 's1', field_id: 'langs', response: 'Java' },
      ],
    });
    http.expectOne(`${TEST_API}/forms/submissions/s2`).flush({
      submission: { id: 's2', form_id: 'f1', submitted_at: now },
      responses: [
        { submission_id: 's2', field_id: 'name', response: 'Grace' },
        { submission_id: 's2', field_id: 'email', response: 'grace@example.com' },
      ],
    });
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const metrics = [...el.querySelectorAll('.metric-value')].map((m) => m.textContent!.trim());
    expect(metrics).toEqual(['2', '75%', '3']);
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
    expect(el.querySelectorAll('canvas').length).toBe(4);
    http.verify();
  });
});
