import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { TEST_API, provideTestEnvironment, signIn } from '../../testing/test-helpers';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  function setup(): void {
    TestBed.configureTestingModule({ providers: provideTestEnvironment() });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  it('adds the bearer token to API requests', () => {
    signIn('ada@example.com', 'secret-token');
    setup();
    http.get(`${TEST_API}/forms`).subscribe();
    const req = backend.expectOne(`${TEST_API}/forms`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer secret-token');
    req.flush([]);
  });

  it('does not add a header when signed out', () => {
    setup();
    http.get(`${TEST_API}/forms/f1/public`).subscribe();
    const req = backend.expectOne(`${TEST_API}/forms/f1/public`);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('never sends the token to other hosts', () => {
    signIn();
    setup();
    http.get('https://example.org/data.json').subscribe();
    const req = backend.expectOne('https://example.org/data.json');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('clears the session and goes to login on 401', () => {
    signIn();
    setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    let status = 0;
    http.get(`${TEST_API}/forms`).subscribe({ error: (e) => (status = e.status) });

    backend.expectOne(`${TEST_API}/forms`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe(401);
    expect(TestBed.inject(AuthService).isAuthenticated()).toBeFalse();
    expect(localStorage.getItem('token')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/auth/login']);
  });

  it('leaves the session alone for other errors', () => {
    signIn();
    setup();
    http.get(`${TEST_API}/forms`).subscribe({ error: () => undefined });
    backend.expectOne(`${TEST_API}/forms`).flush({}, { status: 500, statusText: 'Server Error' });
    expect(TestBed.inject(AuthService).isAuthenticated()).toBeTrue();
  });
});
