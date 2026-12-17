import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { SignupComponent, passwordsMatch } from './signup.component';
import { FormControl, FormGroup } from '@angular/forms';
import { TEST_API, provideTestEnvironment } from '../../../testing/test-helpers';

describe('SignupComponent', () => {
  afterEach(() => localStorage.clear());

  it('passwordsMatch flags different passwords', () => {
    const group = new FormGroup({
      password: new FormControl('abcdef'),
      confirmPassword: new FormControl('abcdeg'),
    });
    expect(passwordsMatch(group)).toEqual({ mismatch: true });
    group.controls.confirmPassword.setValue('abcdef');
    expect(passwordsMatch(group)).toBeNull();
  });

  it('signs up with only email and password and opens the dashboard', async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SignupComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(SignupComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const set = (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    set('#signup-email', 'new@example.com');
    set('#signup-password', 'secret1');
    set('#signup-confirm', 'secret1');
    el.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    await fixture.whenStable();

    const button = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(button.disabled).toBeFalse();
    button.click();

    const req = http.expectOne(`${TEST_API}/auth/signup`);
    expect(req.request.body).toEqual({ email: 'new@example.com', password: 'secret1' });
    req.flush({ token: 't', user: { email: 'new@example.com' } });
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/home']);
    http.verify();
  });
});
