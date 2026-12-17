import { TestBed } from '@angular/core/testing';
import { LaunchComponent } from './launch.component';
import { provideTestEnvironment } from '../../../testing/test-helpers';

describe('LaunchComponent', () => {
  it('offers sign up, log in and the demo', async () => {
    await TestBed.configureTestingModule({
      imports: [LaunchComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    const fixture = TestBed.createComponent(LaunchComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const links = [...el.querySelectorAll('a')].map((a) => a.textContent?.trim());
    expect(links).toEqual(['Sign Up', 'Log In']);
    const demo = el.querySelector<HTMLButtonElement>('app-demo-button button');
    expect(demo?.textContent).toContain('Try the demo');
  });
});
