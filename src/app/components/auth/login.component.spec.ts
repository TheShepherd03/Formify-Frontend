import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { LoginComponent } from './login.component';
import { TEST_API, provideTestEnvironment } from '../../../testing/test-helpers';

describe('LoginComponent', () => {
  let http: HttpTestingController;

  async function setup() {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(LoginComponent);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function type(el: HTMLElement, selector: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('labels its inputs for assistive technology', async () => {
    const { el } = await setup();
    expect(el.querySelector('label[for="login-email"]')?.textContent).toContain('Email');
    expect(el.querySelector('label[for="login-password"]')?.textContent).toContain('Password');
  });

  it('keeps the submit button disabled until the form is valid', async () => {
    const { fixture, el } = await setup();
    const button = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(button.disabled).toBeTrue();

    type(el, '#login-email', 'ada@example.com');
    type(el, '#login-password', 'secret');
    await fixture.whenStable();
    expect(button.disabled).toBeFalse();
  });

  it('logs in and navigates to the dashboard', async () => {
    const { fixture, el } = await setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    type(el, '#login-email', 'ada@example.com');
    type(el, '#login-password', 'secret');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http
      .expectOne(`${TEST_API}/auth/login`)
      .flush({ token: 't', user: { email: 'ada@example.com' } });
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/home']);
  });

  it('shows the API error without leaking any demo credentials', async () => {
    const { fixture, el } = await setup();
    type(el, '#login-email', 'ada@example.com');
    type(el, '#login-password', 'wrong');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http
      .expectOne(`${TEST_API}/auth/login`)
      .flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('Invalid credentials');
    expect(alert.textContent).not.toContain('test@example.com');
  });

  it('offers a "Try the demo" button that opens the dashboard', async () => {
    const { fixture, el } = await setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const demo = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Try the demo'))!;
    expect(demo).toBeDefined();
    expect(demo.type).toBe('button');

    demo.click();
    http.expectOne(`${TEST_API}/auth/demo`).flush({ token: 't', user: { email: 'demo@formify.app' } });
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/home']);
  });

  it('shows a friendly message when the API is unreachable', async () => {
    const { fixture, el } = await setup();
    type(el, '#login-email', 'ada@example.com');
    type(el, '#login-password', 'pw');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http.expectOne(`${TEST_API}/auth/login`).error(new ProgressEvent('error'), { status: 0 });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')!.textContent).toContain("can't reach the Formify server");
  });
});
