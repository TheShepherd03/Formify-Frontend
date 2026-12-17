import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const circle = (cx: number, cy: number, r: number): string =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const rect = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
  `h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;

/** Stroke icons (24px grid, 1.75 stroke), drawn as path data so no icon font or sprite is needed. */
const ICONS = {
  plus: ['M5 12h14M12 5v14'],
  forms: ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8'],
  'file-plus': ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4M12 11v6M9 14h6'],
  analytics: ['M3 3v18h18', 'M18 17V9M13 17V5M8 17v-3'],
  'chevron-down': ['m6 9 6 6 6-6'],
  search: [circle(11, 11, 8), 'm21 21-4.3-4.3'],
  edit: ['M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'],
  link: [
    'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
    'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  ],
  more: [circle(12, 12, 1), circle(19, 12, 1), circle(5, 12, 1)],
  trash: ['M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
  check: ['M20 6 9 17l-5-5'],
  info: [circle(12, 12, 10), 'M12 16v-4M12 8h.01'],
  alert: [circle(12, 12, 10), 'M12 8v4M12 16h.01'],
  'arrow-left': ['m12 19-7-7 7-7M19 12H5'],
  'arrow-right': ['M5 12h14M12 5l7 7-7 7'],
  download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5M12 15V3'],
  clock: [circle(12, 12, 10), 'M12 6v6l4 2'],
  user: [circle(12, 8, 5), 'M20 21a8 8 0 0 0-16 0'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5M21 12H9'],
  close: ['M18 6 6 18M6 6l12 12'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z', circle(12, 12, 3)],
  text: ['M4 7V4h16v3M9 20h6M12 4v16'],
  email: [rect(2, 4, 20, 16, 2), 'm22 7-10 5L2 7'],
  number: ['M4 9h16M4 15h16M10 3 8 21M16 3l-2 18'],
  checkbox: [rect(3, 3, 18, 18, 2), 'm9 12 2 2 4-4'],
  radio: [circle(12, 12, 9), circle(12, 12, 3.5), circle(12, 12, 1.5)],
  dropdown: [rect(3, 5, 18, 14, 2), 'm9 11 3 3 3-3'],
  date: [rect(3, 4, 18, 18, 2), 'M16 2v4M8 2v4M3 10h18'],
  file: [
    'm21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48',
  ],
} satisfies Record<string, string[]>;

export type IconName = keyof typeof ICONS;

/**
 * Decorative inline SVG icon: `<svg appIcon="plus"></svg>`. The host is the svg itself,
 * so the using component's styles (e.g. `.search .icon`) apply to it. Give the
 * surrounding control an accessible name.
 */
@Component({
  selector: 'svg[appIcon]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'icon',
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    focusable: 'false',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
  template: `
    @for (d of paths(); track $index) {
      <svg:path [attr.d]="d" />
    }
  `,
})
export class IconComponent {
  readonly appIcon = input.required<IconName>();
  /** Optional size in px; defaults to the .icon class size (18px). */
  readonly size = input<number | null>(null);

  protected readonly paths = computed(() => ICONS[this.appIcon()]);
}
