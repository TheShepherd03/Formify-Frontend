import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { ConfirmationComponent } from './confirmation.component';
import { SAMPLE_FORM, TEST_API, provideTestEnvironment } from '../../../testing/test-helpers';

describe('ConfirmationComponent', () => {
  it('reads the nested submission and shows the form name', async () => {
    await TestBed.configureTestingModule({
      imports: [ConfirmationComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ConfirmationComponent);
    fixture.componentRef.setInput('id', 's1');
    await fixture.whenStable();

    http.expectOne(`${TEST_API}/forms/submissions/s1`).flush({
      submission: { id: 's1', form_id: 'f1', submitted_at: '2026-01-01T12:00:00Z' },
      responses: [],
    });
    http.expectOne(`${TEST_API}/forms/f1/public`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Form Submitted Successfully!');
    expect(el.textContent).toContain('Customer feedback');
    expect(el.textContent).toContain('s1');
    http.verify();
  });
});
