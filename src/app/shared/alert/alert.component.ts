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
      border-radius: var(--radius);
      border-left: 4px solid currentColor;
      font-size: 14px;
    }
    .alert--error {
      color: #b71c1c;
      background-color: #ffebee;
    }
    .alert--success {
      color: #1b5e20;
      background-color: #e8f5e9;
    }
    .alert__message {
      margin: 0;
      flex: 1 1 200px;
    }
    .alert__action {
      padding: 6px 14px;
      border: 1px solid currentColor;
      border-radius: var(--radius);
      background: transparent;
      color: inherit;
      font-weight: 500;
      cursor: pointer;
    }
    .alert__action:hover {
      background-color: rgba(0, 0, 0, 0.05);
    }
  `,
})
export class AlertComponent {
  readonly message = input.required<string>();
  readonly type = input<'error' | 'success'>('error');
  readonly retryable = input(false);
  readonly retry = output<void>();
}
