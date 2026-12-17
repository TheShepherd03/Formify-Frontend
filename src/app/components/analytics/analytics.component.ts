import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
import { DatePipe, DecimalPipe } from '@angular/common';
import { Router } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import {
  EMPTY,
  catchError,
  combineLatest,
  filter,
  forkJoin,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';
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

Chart.register(...registerables);

const GREEN = 'rgba(76, 175, 80, 1)';
const PIE_COLORS = [
  'rgba(76, 175, 80, 0.8)',
  'rgba(46, 125, 50, 0.8)',
  'rgba(129, 199, 132, 0.8)',
  'rgba(27, 94, 32, 0.8)',
  'rgba(165, 214, 167, 0.8)',
  'rgba(102, 187, 106, 0.8)',
];

interface AnalyticsData {
  fields: FormField[];
  submissions: FormSubmission[];
  responses: Record<string, SubmissionResponse[]>;
}

const EMPTY_DATA: AnalyticsData = { fields: [], submissions: [], responses: {} };

function toIsoDate(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function hasAnswer(response: SubmissionResponse | undefined): boolean {
  return !!response?.response && response.response.trim() !== '';
}

/** Quotes a value for CSV when it contains a delimiter, quote or newline. */
export function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

@Component({
  selector: 'app-analytics',
  imports: [DatePipe, DecimalPipe, AlertComponent],
  templateUrl: './analytics.component.html',
  styleUrl: './analytics.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsComponent {
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);

  /** Form id from the route (`/analytics/:id`). */
  readonly id = input<string>();

  protected readonly forms = signal<Form[]>([]);
  protected readonly formsError = signal('');
  protected readonly selectedFormId = linkedSignal(() => this.id() ?? '');

  protected readonly data = signal<AnalyticsData>(EMPTY_DATA);
  protected readonly isLoading = signal(true);
  protected readonly error = signal('');
  private readonly reload = signal(0);

  protected readonly startDate = signal(toIsoDate(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)));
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

  protected readonly choiceFields = computed(() =>
    this.fields().filter((field) => isChoiceField(field.field_type) && parseOptions(field.options).length > 0),
  );

  protected readonly totalSubmissions = computed(() => this.submissions().length);

  protected readonly completionRate = computed(() => {
    const submissions = this.submissions();
    const fields = this.fields();
    if (submissions.length === 0 || fields.length === 0) {
      return 0;
    }
    const answered = submissions.reduce(
      (sum, submission) => sum + this.responsesFor(submission.id).filter(hasAnswer).length,
      0,
    );
    return (answered / (submissions.length * fields.length)) * 100;
  });

  protected readonly averageFieldsPerSubmission = computed(() => {
    const submissions = this.submissions();
    if (submissions.length === 0) {
      return 0;
    }
    const answered = submissions.reduce(
      (sum, submission) => sum + this.responsesFor(submission.id).filter(hasAnswer).length,
      0,
    );
    return answered / submissions.length;
  });

  private readonly timelineCanvas = viewChild<ElementRef<HTMLCanvasElement>>('timelineCanvas');
  private readonly completionCanvas = viewChild<ElementRef<HTMLCanvasElement>>('completionCanvas');
  private readonly distributionCanvases = viewChildren<ElementRef<HTMLCanvasElement>>('distributionCanvas');
  private charts: Chart[] = [];

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.formsService
      .getForms()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (forms) => {
          this.forms.set(forms);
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
      const canvases = {
        timeline: this.timelineCanvas()?.nativeElement,
        completion: this.completionCanvas()?.nativeElement,
        distribution: this.distributionCanvases().map((ref) => ref.nativeElement),
      };
      const submissions = this.submissions();
      const fields = this.fields();
      const choiceFields = this.choiceFields();
      this.renderCharts(canvases, submissions, fields, choiceFields);
    });

    destroyRef.onDestroy(() => this.destroyCharts());
  }

  protected retry(): void {
    this.reload.update((value) => value + 1);
  }

  protected goHome(): void {
    void this.router.navigate(['/home']);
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

  protected responseFor(submissionId: string, fieldId: string | undefined): string {
    return this.responsesFor(submissionId).find((r) => r.field_id === fieldId)?.response || '-';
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
    canvases: { timeline?: HTMLCanvasElement; completion?: HTMLCanvasElement; distribution: HTMLCanvasElement[] },
    submissions: FormSubmission[],
    fields: FormField[],
    choiceFields: FormField[],
  ): void {
    this.destroyCharts();
    if (submissions.length === 0) {
      return;
    }

    if (canvases.timeline) {
      const perDay = new Map<string, number>();
      for (const submission of submissions) {
        const day = toIsoDate(new Date(submission.submitted_at));
        perDay.set(day, (perDay.get(day) ?? 0) + 1);
      }
      const days = [...perDay.keys()].sort();
      this.charts.push(
        new Chart(canvases.timeline, {
          type: 'line',
          data: {
            labels: days.map((day) => new Date(`${day}T00:00:00`).toLocaleDateString()),
            datasets: [
              {
                label: 'Submissions',
                data: days.map((day) => perDay.get(day) ?? 0),
                backgroundColor: 'rgba(76, 175, 80, 0.2)',
                borderColor: GREEN,
                borderWidth: 2,
                tension: 0.3,
                fill: true,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
          },
        }),
      );
    }

    if (canvases.completion && fields.length > 0) {
      const rates = fields
        .map((field) => ({
          label: field.label,
          rate:
            (submissions.filter((submission) =>
              hasAnswer(this.responsesFor(submission.id).find((r) => r.field_id === field.id)),
            ).length /
              submissions.length) *
            100,
        }))
        .sort((a, b) => b.rate - a.rate);
      this.charts.push(
        new Chart(canvases.completion, {
          type: 'bar',
          data: {
            labels: rates.map((r) => r.label),
            datasets: [
              {
                label: 'Completion Rate (%)',
                data: rates.map((r) => r.rate),
                backgroundColor: 'rgba(76, 175, 80, 0.7)',
                borderColor: GREEN,
                borderWidth: 1,
              },
            ],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { beginAtZero: true, max: 100, title: { display: true, text: 'Completion Rate (%)' } } },
          },
        }),
      );
    }

    choiceFields.forEach((field, index) => {
      const canvas = canvases.distribution[index];
      if (!canvas) {
        return;
      }
      const options = parseOptions(field.options);
      const counts = new Map(options.map((option) => [option, 0]));
      for (const submission of submissions) {
        const answer = this.responsesFor(submission.id).find((r) => r.field_id === field.id)?.response;
        if (!answer) {
          continue;
        }
        const chosen = field.field_type === 'checkbox' ? answer.split(',').map((a) => a.trim()) : [answer];
        for (const option of chosen) {
          if (counts.has(option)) {
            counts.set(option, (counts.get(option) ?? 0) + 1);
          }
        }
      }
      this.charts.push(
        new Chart(canvas, {
          type: 'pie',
          data: {
            labels: [...counts.keys()],
            datasets: [{ data: [...counts.values()], backgroundColor: PIE_COLORS, borderWidth: 1 }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
          },
        }),
      );
    });
  }
}
