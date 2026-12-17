import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Location } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, combineLatest, filter, finalize, map, switchMap, tap } from 'rxjs';
import { toUserMessage } from '../../core/http-error';
import { FormField, FormWithFields, SubmitFormDto, isChoiceField } from '../../models/form.model';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { DynamicFieldComponent } from '../../shared/dynamic-field/dynamic-field.component';
import {
  ResponseForm,
  createResponseForm,
  hasAnswer,
  toDisplayValue,
  toResponseValue,
} from '../../shared/dynamic-field/field-controls';
import { IconComponent } from '../../shared/icon/icon.component';
import { WordmarkComponent } from '../../shared/wordmark/wordmark.component';

interface SummaryItem {
  number: number;
  fieldId: string;
  label: string;
  value: string;
  answered: boolean;
}

/** Rough seconds a respondent needs per question, for the "About N minutes" estimate. */
function secondsFor(field: FormField): number {
  if (isChoiceField(field.field_type)) {
    return field.field_type === 'checkbox' ? 12 : 8;
  }
  return field.field_type === 'text' || field.field_type === 'file' ? 20 : 10;
}

/** Public page where respondents fill in a shared form. */
@Component({
  selector: 'app-form-submission',
  imports: [ReactiveFormsModule, RouterLink, AlertComponent, DynamicFieldComponent, IconComponent, WordmarkComponent],
  templateUrl: './form-submission.component.html',
  styleUrl: './form-submission.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormSubmissionComponent {
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Form id from the route (`/form/:id`). */
  readonly id = input.required<string>();

  protected readonly form = signal<FormWithFields | null>(null);
  protected readonly responseForm = signal<ResponseForm>(createResponseForm([]));
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal('');
  protected readonly isSubmitting = signal(false);
  protected readonly submitError = signal('');
  protected readonly submitted = signal(false);
  protected readonly showSummary = signal(false);
  protected readonly summary = signal<SummaryItem[]>([]);
  /** Questions still needing a valid answer after a "Review answers" attempt. */
  protected readonly invalidCount = signal(0);

  /** Bumped on every answer change so the computed progress below stays current. */
  private readonly answersChanged = signal(0);
  private readonly reload = signal(0);

  protected readonly questionCount = computed(() => this.form()?.fields.length ?? 0);

  protected readonly answeredCount = computed(() => {
    this.answersChanged();
    const controls = this.responseForm().controls;
    return (this.form()?.fields ?? []).filter(
      (field) => !!field.id && !!controls[field.id] && hasAnswer(field, controls[field.id]),
    ).length;
  });

  protected readonly estimatedMinutes = computed(() => {
    const seconds = (this.form()?.fields ?? []).reduce((sum, field) => sum + secondsFor(field), 0);
    return Math.max(1, Math.ceil(seconds / 60));
  });

  protected readonly requiredNote = computed(() => {
    const fields = this.form()?.fields ?? [];
    const required = fields.filter((field) => field.required).length;
    if (required === 0) {
      return 'Every question is optional.';
    }
    return required === fields.length
      ? 'All questions are required.'
      : 'All questions are required unless marked (optional).';
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    combineLatest([toObservable(this.id), toObservable(this.reload)])
      .pipe(
        map(([id]) => id),
        filter((id) => !!id),
        tap(() => {
          this.isLoading.set(true);
          this.loadError.set('');
        }),
        switchMap((id) =>
          this.formsService.getPublicForm(id).pipe(
            catchError((error) => {
              this.loadError.set(
                error instanceof HttpErrorResponse && error.status === 404
                  ? "This form doesn't exist or is no longer available."
                  : toUserMessage(error, 'Failed to load form. Please try again.'),
              );
              this.form.set(null);
              return EMPTY;
            }),
            finalize(() => this.isLoading.set(false)),
          ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((form) => {
        const controls = createResponseForm(form.fields);
        controls.valueChanges
          .pipe(takeUntilDestroyed(destroyRef))
          .subscribe(() => this.answersChanged.update((n) => n + 1));
        this.form.set(form);
        this.responseForm.set(controls);
        this.showSummary.set(false);
        this.submitted.set(false);
        this.invalidCount.set(0);
      });
  }

  protected retryLoad(): void {
    this.reload.update((value) => value + 1);
  }

  /** First step: validate, then show the review screen. */
  protected continueToSummary(): void {
    const controls = this.responseForm();
    this.submitted.set(true);
    if (controls.invalid) {
      controls.markAllAsTouched();
      this.invalidCount.set(Object.values(controls.controls).filter((control) => control.invalid).length);
      // Take the respondent straight to the first question that needs fixing.
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector<HTMLElement>('.question--invalid input, .question--invalid select')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.invalidCount.set(0);
    const form = this.form();
    if (!form) {
      return;
    }
    this.summary.set(
      form.fields
        .filter((field) => !!field.id)
        .map((field, index) => {
          const control = controls.controls[field.id!];
          return {
            number: index + 1,
            fieldId: field.id!,
            label: field.label,
            value: toDisplayValue(field, control),
            answered: hasAnswer(field, control),
          };
        }),
    );
    this.showSummary.set(true);
    window.scrollTo?.({ top: 0 });
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('#summary-title')?.focus(), {
      injector: this.injector,
    });
  }

  /** Back to the answers; with a field id, focuses that question. */
  protected editAnswers(fieldId?: string): void {
    this.showSummary.set(false);
    afterNextRender(
      () => {
        const target = fieldId
          ? this.host.nativeElement.querySelector<HTMLElement>(
              `[data-question="${fieldId}"] input, [data-question="${fieldId}"] select`,
            )
          : null;
        target?.focus();
        target?.scrollIntoView?.({ block: 'center' });
      },
      { injector: this.injector },
    );
  }

  protected submitForm(): void {
    const form = this.form();
    const controls = this.responseForm();
    if (!form || controls.invalid || this.isSubmitting()) {
      return;
    }

    const payload: SubmitFormDto = {
      form_id: this.id(),
      responses: form.fields
        .filter((field) => !!field.id)
        .map((field) => ({
          field_id: field.id!,
          response: toResponseValue(field, controls.controls[field.id!]),
        })),
    };

    this.isSubmitting.set(true);
    this.submitError.set('');
    this.formsService.submitForm(this.id(), payload).subscribe({
      next: (submission) => {
        this.isSubmitting.set(false);
        void this.router.navigate(['/confirmation', submission.id], {
          state: { formName: form.name },
        });
      },
      error: (error) => {
        this.isSubmitting.set(false);
        this.submitError.set(toUserMessage(error, 'Failed to submit form. Please try again.'));
      },
    });
  }

  protected goBack(): void {
    this.location.back();
  }
}
