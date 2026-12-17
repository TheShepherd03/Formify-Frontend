import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { ToastService } from './toast.service';

/**
 * Renders the current toast. The live region is always in the DOM so screen
 * readers announce each new message.
 */
@Component({
  selector: 'app-toast',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toast-region" role="status" aria-live="polite">
      @if (toast.message(); as message) {
        <div class="toast">
          <svg appIcon="check"></svg>
          <span>{{ message }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    .toast-region {
      position: fixed;
      left: 50%;
      bottom: calc(24px + var(--toast-offset, 0px));
      z-index: 50;
      width: max-content;
      max-width: calc(100vw - 32px);
      transform: translateX(-50%);
    }
    .toast {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 16px;
      border-radius: var(--radius-md);
      background: var(--color-toast-bg);
      color: var(--color-toast-text);
      font-size: var(--fs-small);
      line-height: var(--lh-small);
      box-shadow: var(--shadow-lg);
      overflow-wrap: anywhere;
    }
    .toast .icon {
      color: var(--color-toast-icon);
    }
  `,
})
export class ToastComponent {
  protected readonly toast = inject(ToastService);
}
