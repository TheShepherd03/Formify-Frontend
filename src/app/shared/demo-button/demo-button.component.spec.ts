import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { DemoButtonComponent } from './demo-button.component';
import { TEST_API, provideTestEnvironment } from '../../../testing/test-helpers';

describe('DemoButtonComponent', () => {
  let http: HttpTestingController;

  async function setup(hint = '') {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [DemoButtonComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(DemoButtonComponent);
    fixture.componentRef.setInput('hint', hint);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, navigate, button: el.querySelector<HTMLButtonElement>('button')! };
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('is a labelled button, described by its hint', async () => {
    const { el, button } = await setup('No sign-up needed.');
    expect(button.type).toBe('button');
    expect(button.textContent).toContain('Try the demo');
    expect(button.getAttribute('aria-busy')).toBe('false');
    const hint = el.querySelector(`#${button.getAttribute('aria-describedby')}`);
    expect(hint?.textContent).toContain('No sign-up needed.');
  });

  it('shows a busy state, ignores repeat clicks and then opens the dashboard', async () => {
    const { fixture, button, navigate } = await setup();

    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.textContent).toContain('Opening the demo');

    button.click();
    const req = http.expectOne(`${TEST_API}/auth/demo`);
    expect(req.request.method).toBe('POST');
    req.flush({ token: 'demo-jwt', user: { email: 'demo@formify.app' }, message: 'Demo login successful' });
    await fixture.whenStable();

    expect(localStorage.getItem('token')).toBe('demo-jwt');
    expect(navigate).toHaveBeenCalledOnceWith(['/home']);
    expect(button.getAttribute('aria-busy')).toBe('false');
  });

  it('shows the error and lets the user try again', async () => {
    const { fixture, el, button, navigate } = await setup();

    button.click();
    http.expectOne(`${TEST_API}/auth/demo`).error(new ProgressEvent('error'), { status: 0 });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain("can't reach the Formify server");
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    button.click();
    http.expectOne(`${TEST_API}/auth/demo`).flush({ token: 't', user: { email: 'demo@formify.app' } });
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/home']);
  });
});
