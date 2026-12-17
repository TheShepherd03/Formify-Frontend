import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  LOCALE_ID,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe, formatDate } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  LinearScale,
  Plugin,
  Tooltip,
} from 'chart.js';
import { EMPTY, catchError, combineLatest, filter, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { copyText, publicFormLink } from '../../core/clipboard';
import { toUserMessage } from '../../core/http-error';
import {
  Form,
  FormField,
  FormSubmission,
  SubmissionResponse,
  isChoiceField,
  parseOptions,
} from '../../models/form.model';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { ToastService } from '../../shared/toast/toast.service';

// Register only what the charts below use, to keep the bundle small.
Chart.register(BarController, BarElement, CategoryScale, LinearScale, DoughnutController, ArcElement, Tooltip);

const DAY_MS = 24 * 60 * 60 * 1000;
/** Fields answered less often than this are flagged in the completion list. */
export const LOW_COMPLETION = 60;
const CHART_COLOURS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6', '--chart-7', '--chart-8'];

interface AnalyticsData {
  fields: FormField[];
  submissions: FormSubmission[];
  responses: Record<string, SubmissionResponse[]>;
}

export interface DayCount {
  day: string;
  count: number;
}

interface FieldCompletion {
  field: FormField;
  rate: number;
  low: boolean;
}

interface ChoiceRow {
  label: string;
  count: number;
  percent: number;
  colour: string;
}

interface ChoiceCard {
  field: FormField;
  kind: 'single' | 'multi';
  caption: string;
  answered: number;
  rows: ChoiceRow[];
}

const EMPTY_DATA: AnalyticsData = { fields: [], submissions: [], responses: {} };

function toIsoDate(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function localDay(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function hasAnswer(response: SubmissionResponse | undefined): boolean {
  return !!response?.response && response.response.trim() !== '';
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Quotes a value for CSV when it contains a delimiter, quote or newline. */
export function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** One entry per calendar day from `start` to `end` (inclusive), zero days included. */
export function dailyCounts(submissions: FormSubmission[], start: string, end: string): DayCount[] {
  const perDay = new Map<string, number>();
  for (const submission of submissions) {
    const day = toIsoDate(new Date(submission.submitted_at));
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  const days: DayCount[] = [];
  const last = localDay(end);
  for (let day = localDay(start); day <= last; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const iso = toIsoDate(day);
    days.push({ day: iso, count: perDay.get(iso) ?? 0 });
  }
  return days;
}

/** Draws each non-zero bar's value above it (direct labels instead of a legend). */
const barValueLabels: Plugin<'bar'> = {
  id: 'barValueLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(0);
    const values = chart.data.datasets[0]?.data as number[];
    ctx.save();
    ctx.fillStyle = cssVar('--color-text');
    ctx.font = `600 12px ${cssVar('--font-sans')}`;
    ctx.textAlign = 'center';
    meta.data.forEach((bar, index) => {
      const value = values[index];
      const { width } = bar.getProps(['width'], true) as { width: number };
      if (value > 0 && width >= 8) {
        ctx.fillText(String(value), bar.x, bar.y - 6);
      }
    });
    ctx.restore();
  },
};

@Component({
  selector: 'app-analytics',
  imports: [DatePipe, DecimalPipe, RouterLink, AlertComponent, IconComponent],
  templateUrl: './analytics.component.html',
  styleUrl: './analytics.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsComponent {
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly locale = inject(LOCALE_ID);

  /** Form id from the route (`/analytics/:id`). */
  readonly id = input<string>();

  protected readonly lowCompletion = LOW_COMPLETION;
  protected readonly forms = signal<Form[]>([]);
  protected readonly formsLoaded = signal(false);
  protected readonly formsError = signal('');
  protected readonly selectedFormId = linkedSignal(() => this.id() ?? '');
  protected readonly selectedForm = computed(() => this.forms().find((form) => form.id === this.selectedFormId()));

  protected readonly data = signal<AnalyticsData>(EMPTY_DATA);
  protected readonly isLoading = signal(true);
  protected readonly error = signal('');
  private readonly reload = signal(0);

  protected readonly startDate = signal(toIsoDate(new Date(Date.now() - 30 * DAY_MS)));
  protected readonly endDate = signal(toIsoDate(new Date()));

  protected readonly fields = computed(() => this.data().fields);

  /** Submissions inside the selected date range (inclusive). */
  protected readonly submissions = computed(() => {
    const start = this.startDate() ? new Date(`${this.startDate()}T00:00:00`) : new Date(0);
    const end = this.endDate() ? new Date(`${this.endDate()}T23:59:59.999`) : new Date();
    return this.data().submissions.filter((submission) => {
      const submitted = new Date(submission.submitted_at);
      return submitted >= start && submitted <= end;
    });
  });

  protected readonly totalSubmissions = computed(() => this.submissions().length);

  private readonly answeredTotal = computed(() =>
    this.submissions().reduce((sum, submission) => sum + this.responsesFor(submission.id).filter(hasAnswer).length, 0),
  );

  protected readonly completionRate = computed(() => {
    const submissions = this.submissions().length;
    const fields = this.fields().length;
    return submissions === 0 || fields === 0 ? 0 : (this.answeredTotal() / (submissions * fields)) * 100;
  });

  protected readonly averageFieldsPerSubmission = computed(() => {
    const submissions = this.submissions().length;
    return submissions === 0 ? 0 : this.answeredTotal() / submissions;
  });

  /** Effective chart range: the picked dates, or the data's own extent when a date is cleared. */
  private readonly range = computed(() => {
    const days = this.submissions().map((s) => toIsoDate(new Date(s.submitted_at))).sort();
    const end = this.endDate() || toIsoDate(new Date());
    let start = this.startDate() || days[0] || end;
    // Very long ranges start at the first submission so the chart stays readable.
    if ((localDay(end).getTime() - localDay(start).getTime()) / DAY_MS > 400 && days[0]) {
      start = days[0] > start ? days[0] : start;
    }
    return { start, end };
  });

  protected readonly daily = computed(() => {
    const { start, end } = this.range();
    return start <= end ? dailyCounts(this.submissions(), start, end) : [];
  });

  protected readonly rangeLabel = computed(() => {
    const { start, end } = this.range();
    const from = localDay(start);
    const to = localDay(end);
    const sameYear = from.getFullYear() === to.getFullYear();
    return `${formatDate(from, sameYear ? 'd MMM' : 'd MMM y', this.locale)} – ${formatDate(to, 'd MMM y', this.locale)}`;
  });

  /** "Busiest day: 8 Dec, with 3." style context for the total. */
  protected readonly busiestContext = computed(() => {
    const days = this.daily();
    const max = Math.max(0, ...days.map((d) => d.count));
    if (max === 0) {
      return `${this.rangeLabel()}. No submissions in this range yet.`;
    }
    const busiest = days.filter((d) => d.count === max).map((d) => formatDate(localDay(d.day), 'd MMM', this.locale));
    const count = plural(max, 'submission');
    if (busiest.length === 1) {
      return `${this.rangeLabel()}. Busiest day: ${busiest[0]}, with ${count}.`;
    }
    if (busiest.length <= 3) {
      const list = `${busiest.slice(0, -1).join(', ')} and ${busiest[busiest.length - 1]}`;
      return `${this.rangeLabel()}. Busiest days: ${list}, with ${count} each.`;
    }
    return `${this.rangeLabel()}. At most ${count} on any one day (${busiest.length} days).`;
  });

  protected readonly fieldCompletion = computed<FieldCompletion[]>(() => {
    const submissions = this.submissions();
    if (submissions.length === 0) {
      return [];
    }
    return this.fields().map((field) => {
      const answered = submissions.filter((submission) =>
        hasAnswer(this.responsesFor(submission.id).find((r) => r.field_id === field.id)),
      ).length;
      const rate = (answered / submissions.length) * 100;
      return { field, rate, low: rate < LOW_COMPLETION };
    });
  });

  /** Context for the average: the question people skip most. */
  protected readonly skipContext = computed(() => {
    const completion = this.fieldCompletion();
    if (completion.length === 0) {
      return 'Answered fields per submission.';
    }
    const lowest = completion.reduce((min, item) => (item.rate < min.rate ? item : min));
    if (lowest.rate >= 100) {
      return 'Every field was answered in every submission.';
    }
    return `Most skipped: “${lowest.field.label}” (answered ${Math.round(lowest.rate)}% of the time).`;
  });

  protected readonly choiceCards = computed<ChoiceCard[]>(() => {
    const submissions = this.submissions();
    if (submissions.length === 0) {
      return [];
    }
    return this.fields()
      .filter((field) => isChoiceField(field.field_type) && parseOptions(field.options).length > 0)
      .map((field) => this.choiceCard(field, submissions));
  });

  protected readonly singleChoiceCards = computed(() => this.choiceCards().filter((card) => card.kind === 'single'));

  protected readonly timelineLabel = computed(() => {
    const busy = this.daily().filter((d) => d.count > 0);
    const parts = busy.map((d) => `${d.count} on ${formatDate(localDay(d.day), 'd MMM', this.locale)}`);
    return `Daily submissions, ${this.rangeLabel()}. ${parts.join(', ')}${parts.length ? '. ' : ''}No submissions on other days.`;
  });

  private readonly timelineCanvas = viewChild<ElementRef<HTMLCanvasElement>>('timelineCanvas');
  private readonly donutCanvases = viewChildren<ElementRef<HTMLCanvasElement>>('donutCanvas');
  private charts: Chart[] = [];

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.formsService
      .getForms()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (forms) => {
          this.forms.set(forms);
          this.formsLoaded.set(true);
          if (!this.selectedFormId() && forms[0]?.id) {
            this.selectedFormId.set(forms[0].id);
          } else if (!this.selectedFormId()) {
            this.isLoading.set(false);
          }
        },
        error: (error) => {
          this.formsError.set(toUserMessage(error, 'Failed to load forms. Please try again.'));
          this.isLoading.set(false);
        },
      });

    combineLatest([toObservable(this.selectedFormId), toObservable(this.reload)])
      .pipe(
        map(([formId]) => formId),
        filter((formId) => !!formId),
        tap(() => {
          this.isLoading.set(true);
          this.error.set('');
        }),
        switchMap((formId) =>
          this.loadAnalytics(formId).pipe(
            catchError((error) => {
              this.error.set(toUserMessage(error, 'Failed to load analytics. Please try again.'));
              this.data.set(EMPTY_DATA);
              this.isLoading.set(false);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((data) => {
        this.data.set(data);
        this.isLoading.set(false);
      });

    // Redraw the charts whenever the data, the date range or the canvases change.
    afterRenderEffect(() => {
      const timeline = this.timelineCanvas()?.nativeElement;
      const donuts = this.donutCanvases().map((ref) => ref.nativeElement);
      this.renderCharts(timeline, donuts, this.daily(), this.singleChoiceCards());
    });

    destroyRef.onDestroy(() => this.destroyCharts());
  }

  protected retry(): void {
    this.reload.update((value) => value + 1);
  }

  protected onFormChange(event: Event): void {
    const formId = (event.target as HTMLSelectElement).value;
    if (formId) {
      void this.router.navigate(['/analytics', formId]);
    }
  }

  protected onDateChange(which: 'start' | 'end', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    (which === 'start' ? this.startDate : this.endDate).set(value);
  }

  /** Answer for the responses table; multi-select answers get a space after each comma. */
  protected responseFor(submissionId: string, field: FormField): string {
    const answer = this.responsesFor(submissionId).find((r) => r.field_id === field.id)?.response;
    if (!answer) {
      return '-';
    }
    return field.field_type === 'checkbox' ? answer.split(',').join(', ') : answer;
  }

  protected async shareForm(): Promise<void> {
    const form = this.selectedForm();
    if (!form?.id) {
      return;
    }
    const link = publicFormLink(form.id);
    if (await copyText(link)) {
      this.toast.show(`Link to “${form.name}” copied to clipboard`);
    } else {
      this.toast.show(`Copy this link to share the form: ${link}`, 10000);
    }
  }

  protected exportToCsv(): void {
    const submissions = this.submissions();
    if (!this.selectedFormId() || submissions.length === 0) {
      return;
    }
    const fields = this.fields();
    const header = ['Submission ID', 'Submission Date', ...fields.map((field) => field.label)];
    const rows = submissions.map((submission) => {
      const responses = this.responsesFor(submission.id);
      return [
        submission.id,
        new Date(submission.submitted_at).toLocaleString(),
        ...fields.map((field) => responses.find((r) => r.field_id === field.id)?.response ?? ''),
      ];
    });
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');

    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `form-responses-${this.selectedFormId()}.csv`;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  private responsesFor(submissionId: string): SubmissionResponse[] {
    return this.data().responses[submissionId] ?? [];
  }

  private choiceCard(field: FormField, submissions: FormSubmission[]): ChoiceCard {
    const options = parseOptions(field.options);
    const counts = new Map(options.map((option) => [option, 0]));
    let other = 0;
    let answered = 0;
    const multi = field.field_type === 'checkbox';
    for (const submission of submissions) {
      const answer = this.responsesFor(submission.id).find((r) => r.field_id === field.id)?.response?.trim();
      if (!answer) {
        continue;
      }
      answered++;
      for (const option of multi ? answer.split(',').map((a) => a.trim()) : [answer]) {
        if (counts.has(option)) {
          counts.set(option, counts.get(option)! + 1);
        } else if (option) {
          other++;
        }
      }
    }
    const entries = [...counts.entries()];
    if (other > 0) {
      entries.push(['Other answers', other]);
    }
    // Multi-select: share of all respondents, most picked first. Single choice:
    // share of answers, in the form's own option order (often an ordinal scale).
    const base = multi ? submissions.length : answered;
    const rows = entries.map(([label, count], index) => ({
      label,
      count,
      percent: base ? (count / base) * 100 : 0,
      colour: `var(${CHART_COLOURS[index % CHART_COLOURS.length]})`,
    }));
    if (multi) {
      rows.sort((a, b) => b.count - a.count);
    }
    const skipped = submissions.length - answered;
    const caption = multi
      ? `Multiple choice · ${plural(submissions.length, 'respondent')} · totals can exceed 100%`
      : `${field.field_type === 'dropdown' ? 'Dropdown' : 'Single choice'} · ${plural(answered, 'answer')}` +
        (skipped > 0 ? ` · ${skipped} skipped` : '');
    return { field, kind: multi ? 'multi' : 'single', caption, answered, rows };
  }

  private loadAnalytics(formId: string) {
    return forkJoin({
      form: this.formsService.getFormWithFields(formId),
      submissions: this.formsService.getFormSubmissions(formId),
    }).pipe(
      switchMap(({ form, submissions }) => {
        const details = submissions.map((submission) =>
          this.formsService.getSubmission(submission.id).pipe(
            map((detail) => [submission.id, detail.responses ?? []] as const),
            // One unreadable submission should not hide the others.
            catchError(() => of([submission.id, []] as const)),
          ),
        );
        return (details.length ? forkJoin(details) : of([])).pipe(
          map(
            (entries): AnalyticsData => ({
              fields: form.fields,
              submissions,
              responses: Object.fromEntries(entries.map(([id, responses]) => [id, [...responses]])),
            }),
          ),
        );
      }),
    );
  }

  private destroyCharts(): void {
    this.charts.forEach((chart) => chart.destroy());
    this.charts = [];
  }

  private renderCharts(
    timeline: HTMLCanvasElement | undefined,
    donuts: HTMLCanvasElement[],
    daily: DayCount[],
    singleChoice: ChoiceCard[],
  ): void {
    this.destroyCharts();
    const text = cssVar('--color-text-muted');
    const font = { family: cssVar('--font-sans'), size: 12 };

    if (timeline && daily.length > 0) {
      const max = Math.max(1, ...daily.map((d) => d.count));
      this.charts.push(
        new Chart(timeline, {
          type: 'bar',
          data: {
            labels: daily.map((d) => formatDate(localDay(d.day), 'd MMM', this.locale)),
            datasets: [
              {
                label: 'Submissions',
                data: daily.map((d) => d.count),
                backgroundColor: cssVar('--chart-bar'),
                borderRadius: 4,
                maxBarThickness: 18,
              },
            ],
          },
          plugins: [barValueLabels],
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            layout: { padding: { top: 20 } },
            plugins: { tooltip: { displayColors: false } },
            scales: {
              x: {
                grid: { display: false },
                border: { color: cssVar('--chart-axis') },
                ticks: { color: text, font, maxRotation: 0, autoSkip: true, autoSkipPadding: 16 },
              },
              y: {
                beginAtZero: true,
                suggestedMax: max,
                border: { display: false },
                grid: { color: cssVar('--chart-grid') },
                ticks: { color: text, font, precision: 0, maxTicksLimit: 5 },
              },
            },
          },
        }),
      );
    }

    singleChoice.forEach((card, index) => {
      const canvas = donuts[index];
      if (!canvas) {
        return;
      }
      this.charts.push(
        new Chart(canvas, {
          type: 'doughnut',
          data: {
            labels: card.rows.map((row) => row.label),
            datasets: [
              {
                data: card.rows.map((row) => row.count),
                backgroundColor: card.rows.map((row) => cssVar(row.colour.slice(4, -1))),
                borderColor: cssVar('--color-surface'),
                borderWidth: 2,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            animation: false,
            cutout: '68%',
            plugins: { tooltip: { displayColors: false } },
          },
        }),
      );
    });
  }
}
