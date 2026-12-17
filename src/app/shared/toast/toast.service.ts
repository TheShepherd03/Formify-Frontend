import { Injectable, signal } from '@angular/core';

/** One short-lived confirmation message at a time ("Link copied", ...). */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly current = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly message = this.current.asReadonly();

  show(message: string, durationMs = 4000): void {
    clearTimeout(this.timer);
    this.current.set(message);
    this.timer = setTimeout(() => this.current.set(''), durationMs);
  }

  dismiss(): void {
    clearTimeout(this.timer);
    this.current.set('');
  }
}
