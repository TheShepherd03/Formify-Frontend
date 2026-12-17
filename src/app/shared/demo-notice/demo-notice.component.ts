import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { IconComponent } from '../icon/icon.component';

/** Thin amber bar shown only while signed in to the shared demo account. */
@Component({
  selector: 'app-demo-notice',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isDemoUser()) {
      <p class="demo-notice" role="note">
        <svg appIcon="info" [size]="16"></svg>
        <span>You're using a shared demo account. Other visitors can see what you create here.</span>
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .demo-notice {
      display: flex;
      align-items: flex-start;
      justify-content: center;
      gap: var(--space-2);
      margin: 0;
      padding: var(--space-2) var(--space-4);
      background: var(--color-notice-bg);
      color: var(--color-notice-text);
      font-size: var(--fs-caption);
      line-height: 20px;
    }
    .demo-notice .icon {
      margin-top: 2px;
    }
  `,
})
export class DemoNoticeComponent {
  protected readonly isDemoUser = inject(AuthService).isDemoUser;
}
