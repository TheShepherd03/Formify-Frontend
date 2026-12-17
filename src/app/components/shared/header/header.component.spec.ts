import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HeaderComponent } from './header.component';
import { provideTestEnvironment, signIn } from '../../../../testing/test-helpers';

describe('HeaderComponent', () => {
  async function setup() {
    signIn('ada@example.com');
    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    const fixture = TestBed.createComponent(HeaderComponent);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => localStorage.clear());

  it('shows the main navigation and a "New form" action', async () => {
    const { el } = await setup();
    const links = [...el.querySelectorAll('nav[aria-label="Main"] a')].map((a) => a.textContent!.trim());
    expect(links).toEqual(['Forms', 'Analytics']);
    expect(el.querySelector('a[href="/create-form"]')!.textContent).toContain('New form');
  });

  it('opens the account menu, closes it with Escape and logs out from it', async () => {
    const { fixture, el } = await setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const button = el.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    expect(button.getAttribute('aria-label')).toBe('Account menu for ada@example.com');

    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('.account-email')!.textContent).toContain('ada@example.com');
    const items = [...el.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    expect(items.map((i) => i.textContent!.trim())).toEqual(['Profile', 'Log out']);

    items[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(button);

    button.click();
    await fixture.whenStable();
    el.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[1].click();
    expect(localStorage.getItem('token')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/']);
  });
});
