import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { UsersService } from './users.service';
import { TEST_API, provideTestEnvironment } from '../../testing/test-helpers';

describe('UsersService', () => {
  let service: UsersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestEnvironment() });
    service = TestBed.inject(UsersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads and updates the profile', () => {
    service.getProfile().subscribe();
    expect(http.expectOne(`${TEST_API}/users/profile`).request.method).toBe('GET');

    service.updateProfile({ name: 'Ada', email: 'ada@example.com' }).subscribe();
    const put = http.expectOne(`${TEST_API}/users/profile`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ name: 'Ada', email: 'ada@example.com' });
  });

  it('changes the password', () => {
    service.changePassword({ currentPassword: 'old', newPassword: 'newpassword' }).subscribe();
    const req = http.expectOne(`${TEST_API}/users/change-password`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ currentPassword: 'old', newPassword: 'newpassword' });
  });
});
