import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Location } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, catchError, combineLatest, filter, finalize, map, switchMap, tap } from 'rxjs';
import { toUserMessage } from '../../core/http-error';
import { FormWithFields, SubmitFormDto } from '../../models/form.model';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { DynamicFieldComponent } from '../../shared/dynamic-field/dynamic-field.component';
import {
  ResponseForm,
  createResponseForm,
  toDisplayValue,
  toResponseValue,
} from '../../shared/dynamic-field/field-controls';

interface SummaryItem {
  fieldId: string;
  label: string;
  value: string;
}

/** Public page where respondents fill in a shared form. */
@Component({
  selector: 'app-form-submission',
  imports: [ReactiveFormsModule, AlertComponent, DynamicFieldComponent],
  templateUrl: './form-submission.component.html',
  styleUrl: './form-submission.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormSubmissionComponent {
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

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

  private readonly reload = signal(0);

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
        this.form.set(form);
        this.responseForm.set(createResponseForm(form.fields));
        this.showSummary.set(false);
        this.submitted.set(false);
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
      return;
    }
    const form = this.form();
    if (!form) {
      return;
    }
    this.summary.set(
      form.fields
        .filter((field) => !!field.id)
        .map((field) => ({
          fieldId: field.id!,
          label: field.label,
          value: toDisplayValue(field, controls.controls[field.id!]),
        })),
    );
    this.showSummary.set(true);
    window.scrollTo?.({ top: 0 });
  }

  protected editAnswers(): void {
    this.showSummary.set(false);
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
