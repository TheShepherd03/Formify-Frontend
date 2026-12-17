import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The F(O)RMIFY wordmark: text plus the form-in-a-circle mark standing in for the "O". */
@Component({
  selector: 'app-wordmark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="wordmark"
      role="img"
      aria-label="Formify"
      [style.font-size.px]="size()"
      [style.font-weight]="size() < 20 ? 400 : 300"
    >
      <span aria-hidden="true">F</span>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="10.5" />
        <rect x="8.5" y="6.5" width="7" height="11" rx="1" />
        <path d="M10.5 10h3M10.5 12.5h3M10.5 15h2" />
      </svg>
      <span aria-hidden="true">RMIFY</span>
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .wordmark {
      display: inline-flex;
      align-items: center;
      font-weight: 300;
      line-height: 1;
      letter-spacing: 0.24em;
      color: var(--color-primary);
      white-space: nowrap;
    }
    svg {
      width: 1em;
      height: 1em;
      margin-right: 0.24em;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.4;
    }
  `,
})
export class WordmarkComponent {
  /** Font size in px; the mark scales with it. */
  readonly size = input(22);
}
