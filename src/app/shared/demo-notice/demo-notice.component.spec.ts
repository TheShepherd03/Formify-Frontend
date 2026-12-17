import { TestBed } from '@angular/core/testing';
import { DemoNoticeComponent } from './demo-notice.component';
import { provideTestEnvironment, signIn } from '../../../testing/test-helpers';

describe('DemoNoticeComponent', () => {
  async function render(email: string): Promise<HTMLElement> {
    signIn(email);
    await TestBed.configureTestingModule({
      imports: [DemoNoticeComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    const fixture = TestBed.createComponent(DemoNoticeComponent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => localStorage.clear());

  it('tells demo visitors they share the account', async () => {
    const el = await render('demo@formify.app');
    expect(el.querySelector('[role="note"]')?.textContent).toContain("You're using a shared demo account");
  });

  it('renders nothing for a regular user', async () => {
    const el = await render('ada@example.com');
    expect(el.textContent?.trim()).toBe('');
  });
});
