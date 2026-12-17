import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';

/** Small note shown only while signed in to the shared demo account. */
@Component({
  selector: 'app-demo-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isDemoUser()) {
      <p class="demo-notice" role="note">
        You're using a shared demo account. Other visitors can see what you create here.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .demo-notice {
      margin: 0;
      padding: 6px 12px;
      border-radius: var(--radius);
      background-color: var(--color-primary-tint);
      color: var(--color-primary-dark);
      font-size: 13px;
      text-align: center;
    }
  `,
})
export class DemoNoticeComponent {
  protected readonly isDemoUser = inject(AuthService).isDemoUser;
}
