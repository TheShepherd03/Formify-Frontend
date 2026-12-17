import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { AnalyticsComponent, csvCell, dailyCounts } from './analytics.component';
import { SAMPLE_FORM, TEST_API, provideTestEnvironment, signIn } from '../../../testing/test-helpers';

describe('AnalyticsComponent', () => {
  afterEach(() => localStorage.clear());

  it('escapes CSV cells', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it('counts submissions per day, including days without any', () => {
    const at = (day: string) => ({ id: day, form_id: 'f1', submitted_at: new Date(`${day}T12:00:00`).toISOString() });
    const days = dailyCounts([at('2026-12-01'), at('2026-12-03'), at('2026-12-03')], '2026-11-30', '2026-12-04');
    expect(days).toEqual([
      { day: '2026-11-30', count: 0 },
      { day: '2026-12-01', count: 1 },
      { day: '2026-12-02', count: 0 },
      { day: '2026-12-03', count: 2 },
      { day: '2026-12-04', count: 0 },
    ]);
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
    const text = (node: Element | null) => node!.textContent!.replace(/\s+/g, ' ').trim();
    const metrics = [...el.querySelectorAll('.metric-value')].map(text);
    expect(metrics).toEqual(['2', '75%', '3 of 4']);
    expect(el.querySelector('h1')!.textContent).toContain('Customer feedback analytics');

    // Each metric carries a line of context computed from the data.
    const captions = [...el.querySelectorAll('.metric .caption')].map(text);
    expect(captions[0]).toMatch(/Busiest day: .+, with 2 submissions\.$/);
    expect(captions[2]).toBe('Most skipped: “Favourite colour” (answered 50% of the time).');

    // Field completion: labelled bars, fields under 60% flagged.
    const completion = [...el.querySelectorAll('.chart-card')].find((c) => c.textContent!.includes('Field completion'))!;
    expect(completion.querySelectorAll('.bar').length).toBe(4);
    expect(completion.querySelectorAll('.bar--low').length).toBe(2);

    // Radio: donut with counts. Checkbox: bars with % of respondents, most picked first.
    const single = el.querySelector('[data-choice-kind="single"]')!;
    expect(text(single.querySelector('.caption'))).toBe('Single choice · 1 answer · 1 skipped');
    expect(text(single.querySelector('.legend li'))).toBe('Red 1 100%');
    const multi = el.querySelector('[data-choice-kind="multi"]')!;
    expect(text(multi.querySelector('.caption'))).toBe('Multiple choice · 2 respondents · totals can exceed 100%');
    expect([...multi.querySelectorAll('.bar')].map(text)).toEqual(['Java 1 · 50%', 'TypeScript 0 · 0%']);

    // A daily column chart plus one donut; the table lists every submission.
    expect(el.querySelectorAll('canvas').length).toBe(2);
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
    http.verify();
  });
});
