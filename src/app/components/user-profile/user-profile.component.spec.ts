import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { UserProfileComponent } from './user-profile.component';
import { TEST_API, provideTestEnvironment, signIn } from '../../../testing/test-helpers';

describe('UserProfileComponent', () => {
  let http: HttpTestingController;

  async function setup(email: string) {
    signIn(email);
    await TestBed.configureTestingModule({
      imports: [UserProfileComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(UserProfileComponent);
    await fixture.whenStable();
    http
      .expectOne(`${TEST_API}/users/profile`)
      .flush({ id: 'u1', email, created_at: '2026-01-02T09:00:00Z' });
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const buttonLabels = (el: HTMLElement) =>
    [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('lets a regular user edit the profile and change the password', async () => {
    const { el } = await setup('ada@example.com');
    expect(el.textContent).toContain('ada@example.com');
    expect(buttonLabels(el)).toContain('Edit Profile');
    expect(buttonLabels(el)).toContain('Change Password');
    expect(el.querySelector('[role="note"]')).toBeNull();
  });

  it('hides email and password changes for the shared demo account', async () => {
    const { el } = await setup('demo@formify.app');
    expect(buttonLabels(el)).not.toContain('Edit Profile');
    expect(buttonLabels(el)).not.toContain('Change Password');
    expect(el.querySelector('.demo-locked')?.textContent).toContain(
      'Email and password changes are turned off for the shared demo account',
    );
    expect(el.querySelector('[role="note"]')?.textContent).toContain("You're using a shared demo account");
  });
});
