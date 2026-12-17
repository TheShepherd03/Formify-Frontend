import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { toUserMessage } from '../../core/http-error';
import { FormSubmission } from '../../models/form.model';
import { AuthService } from '../../services/auth.service';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { IconComponent } from '../../shared/icon/icon.component';
import { WordmarkComponent } from '../../shared/wordmark/wordmark.component';

/** Thank-you page shown after a response has been submitted. */
@Component({
  selector: 'app-confirmation',
  imports: [DatePipe, AlertComponent, IconComponent, WordmarkComponent],
  templateUrl: './confirmation.component.html',
  styleUrl: './confirmation.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmationComponent implements OnInit {
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  /** Submission id from the route (`/confirmation/:id`). */
  readonly id = input.required<string>();

  protected readonly submission = signal<FormSubmission | null>(null);
  protected readonly formName = signal('');
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadSubmission();
  }

  protected loadSubmission(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.formsService
      .getSubmission(this.id())
      .pipe(
        map((details) => details.submission),
        tap((submission) => this.submission.set(submission)),
        // The form name is a nice-to-have: if it cannot be loaded the
        // confirmation is still shown.
        switchMap((submission) =>
          this.formsService.getPublicForm(submission.form_id).pipe(
            map((form) => form.name),
            catchError(() => of('')),
          ),
        ),
      )
      .subscribe({
        next: (name) => {
          this.formName.set(name);
          this.isLoading.set(false);
        },
        error: (error) => {
          this.errorMessage.set(toUserMessage(error, 'Failed to load submission details.'));
          this.isLoading.set(false);
        },
      });
  }

  protected goToHome(): void {
    void this.router.navigate([this.auth.isAuthenticated() ? '/home' : '/']);
  }

  protected createNewForm(): void {
    void this.router.navigate([this.auth.isAuthenticated() ? '/create-form' : '/auth/login']);
  }
}
