import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { authGuard, guestGuard } from './auth.guard';
import { provideTestEnvironment, signIn } from '../../testing/test-helpers';

describe('route guards', () => {
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;

  function run(guard: typeof authGuard) {
    TestBed.configureTestingModule({ providers: provideTestEnvironment() });
    return TestBed.runInInjectionContext(() => guard(route, state));
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('authGuard redirects anonymous users to the launch page', () => {
    const result = run(authGuard);
    const router = TestBed.inject(Router);
    expect(result instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(result as UrlTree)).toBe('/');
  });

  it('authGuard lets signed-in users through', () => {
    signIn();
    expect(run(authGuard)).toBeTrue();
  });

  it('guestGuard sends signed-in users to their dashboard', () => {
    signIn();
    const result = run(guestGuard);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/home');
  });

  it('guestGuard lets anonymous users through', () => {
    expect(run(guestGuard)).toBeTrue();
  });
});
