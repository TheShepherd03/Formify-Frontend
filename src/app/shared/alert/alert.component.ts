import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Inline status message. Errors are announced immediately (role="alert"),
 * success messages politely (role="status"). Optionally offers a retry button.
 */
@Component({
  selector: 'app-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="alert"
      [class.alert--error]="type() === 'error'"
      [class.alert--success]="type() === 'success'"
      [attr.role]="type() === 'error' ? 'alert' : 'status'"
    >
      <p class="alert__message">{{ message() }}</p>
      @if (retryable()) {
        <button type="button" class="alert__action" (click)="retry.emit()">Try again</button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .alert {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 16px;
      padding: 12px 16px;
      border: 1px solid currentColor;
      border-radius: var(--radius);
      font-size: var(--fs-small);
      line-height: var(--lh-small);
    }
    .alert--error {
      border-color: var(--color-danger-border);
      background: var(--color-danger-subtle);
      color: var(--color-danger);
    }
    .alert--success {
      border-color: var(--color-primary-border);
      background: var(--color-success-subtle);
      color: var(--color-primary-text);
    }
    .alert__message {
      flex: 1 1 200px;
      margin: 0;
      font-weight: 500;
    }
    .alert__action {
      min-height: var(--control-height);
      padding: 0 14px;
      border: 1px solid currentColor;
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: inherit;
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class AlertComponent {
  readonly message = input.required<string>();
  readonly type = input<'error' | 'success'>('error');
  readonly retryable = input(false);
  readonly retry = output<void>();
}
