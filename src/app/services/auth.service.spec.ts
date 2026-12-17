import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { TEST_API, provideTestEnvironment, signIn } from '../../testing/test-helpers';

describe('AuthService', () => {
  let http: HttpTestingController;

  function setup(): AuthService {
    TestBed.configureTestingModule({ providers: provideTestEnvironment() });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('starts signed out when nothing is stored', () => {
    const auth = setup();
    expect(auth.isAuthenticated()).toBeFalse();
    expect(auth.currentUser()).toBeNull();
  });

  it('restores a stored session', () => {
    signIn('ada@example.com', 'abc');
    const auth = setup();
    expect(auth.isAuthenticated()).toBeTrue();
    expect(auth.currentUser()?.email).toBe('ada@example.com');
    expect(auth.getToken()).toBe('abc');
  });

  it('discards a corrupt stored user', () => {
    localStorage.setItem('token', 'abc');
    localStorage.setItem('user', '{not json');
    const auth = setup();
    expect(auth.isAuthenticated()).toBeFalse();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('logs in and stores the session', () => {
    const auth = setup();
    auth.login('ada@example.com', 'secret').subscribe();

    const req = http.expectOne(`${TEST_API}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'ada@example.com', password: 'secret' });
    req.flush({ token: 't1', user: { email: 'ada@example.com' }, message: 'Login successful' });

    expect(auth.isAuthenticated()).toBeTrue();
    expect(localStorage.getItem('token')).toBe('t1');
    expect(JSON.parse(localStorage.getItem('user')!)).toEqual({ email: 'ada@example.com' });
  });

  it('signs up with email and password', () => {
    const auth = setup();
    auth.signup({ email: 'new@example.com', password: 'secret1' }).subscribe();

    const req = http.expectOne(`${TEST_API}/auth/signup`);
    expect(req.request.body).toEqual({ email: 'new@example.com', password: 'secret1' });
    req.flush({ token: 't2', user: { email: 'new@example.com' } });
    expect(auth.currentUser()?.email).toBe('new@example.com');
  });

  it('maps login failures to a readable error', () => {
    const auth = setup();
    let message = '';
    auth.login('ada@example.com', 'wrong').subscribe({ error: (e: Error) => (message = e.message) });

    http
      .expectOne(`${TEST_API}/auth/login`)
      .flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });

    expect(message).toBe('Invalid credentials');
    expect(auth.isAuthenticated()).toBeFalse();
  });

  it('reports an unreachable server in plain words', () => {
    const auth = setup();
    let message = '';
    auth.login('ada@example.com', 'pw').subscribe({ error: (e: Error) => (message = e.message) });
    http.expectOne(`${TEST_API}/auth/login`).error(new ProgressEvent('error'), { status: 0 });
    expect(message).toContain("can't reach the Formify server");
  });

  it('opens the demo and stores the session like a normal login', () => {
    const auth = setup();
    let response: unknown;
    auth.demoLogin().subscribe((r) => (response = r));

    const req = http.expectOne(`${TEST_API}/auth/demo`);
    expect(req.request.method).toBe('POST');
    req.flush({ token: 'demo-jwt', user: { email: 'demo@formify.app' }, message: 'Demo login successful' });

    expect(response).toEqual(jasmine.objectContaining({ token: 'demo-jwt' }));
    expect(auth.isAuthenticated()).toBeTrue();
    expect(auth.getToken()).toBe('demo-jwt');
    expect(localStorage.getItem('token')).toBe('demo-jwt');
    expect(JSON.parse(localStorage.getItem('user')!)).toEqual({ email: 'demo@formify.app' });
    expect(auth.isDemoUser()).toBeTrue();
  });

  it('maps demo failures to a readable error', () => {
    const auth = setup();
    let message = '';
    auth.demoLogin().subscribe({ error: (e: Error) => (message = e.message) });
    http.expectOne(`${TEST_API}/auth/demo`).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(message).toContain('ran into a problem');
    expect(auth.isAuthenticated()).toBeFalse();
  });

  it('only flags the demo email as the demo user', () => {
    signIn('ada@example.com');
    expect(setup().isDemoUser()).toBeFalse();
    TestBed.resetTestingModule();
    signIn('Demo@Formify.app');
    expect(setup().isDemoUser()).toBeTrue();
  });

  it('logs out, clears storage and goes to the launch page', () => {
    signIn();
    const auth = setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    auth.logout();

    expect(auth.isAuthenticated()).toBeFalse();
    expect(localStorage.getItem('token')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/']);
  });
});
