import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AlertComponent } from '../alert/alert.component';

let nextId = 0;

/**
 * "Try the demo" call to action: signs in to the shared demo account and
 * opens the dashboard. While the request runs the button stays focusable but
 * inert (aria-disabled + aria-busy) so keyboard users keep their place.
 */
@Component({
  selector: 'app-demo-button',
  imports: [AlertComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="btn demo-button"
      [attr.aria-busy]="isLoading()"
      [attr.aria-disabled]="isLoading() || null"
      [attr.aria-describedby]="hint() ? hintId : null"
      (click)="start()"
    >
      {{ isLoading() ? 'Opening the demo…' : 'Try the demo' }}
    </button>
    @if (hint()) {
      <p class="demo-hint" [id]="hintId">{{ hint() }}</p>
    }
    @if (errorMessage()) {
      <app-alert class="demo-error" [message]="errorMessage()" />
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .demo-button {
      width: 100%;
      min-height: var(--option-height);
      border: 1.5px dashed var(--color-primary-border);
      border-radius: var(--radius-md);
      background: var(--color-primary-subtle);
      color: var(--color-primary-text);
      font-size: 16px;
    }
    .demo-button:hover:not([aria-disabled]) {
      border-color: var(--color-primary);
      color: var(--color-primary-text);
    }
    .demo-button[aria-disabled] {
      cursor: progress;
      opacity: 0.75;
    }
    .demo-hint {
      margin: 6px 0 0;
      font-size: var(--fs-caption);
      line-height: var(--lh-caption);
      color: var(--color-text-muted);
      text-align: center;
    }
    .demo-error {
      margin-top: 12px;
      text-align: left;
    }
  `,
})
export class DemoButtonComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Optional one-line explanation shown under the button. */
  readonly hint = input('');

  protected readonly hintId = `demo-hint-${nextId++}`;
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal('');

  protected start(): void {
    if (this.isLoading()) {
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.auth.demoLogin().subscribe({
      next: () => {
        this.isLoading.set(false);
        void this.router.navigate(['/home']);
      },
      error: (error: Error) => {
        this.isLoading.set(false);
        this.errorMessage.set(error.message || 'Could not open the demo. Please try again.');
      },
    });
  }
}
