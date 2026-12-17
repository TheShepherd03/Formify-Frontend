import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { fullEmail } from '../../core/email';
import { AuthService } from '../../services/auth.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { DemoButtonComponent } from '../../shared/demo-button/demo-button.component';
import { WordmarkComponent } from '../../shared/wordmark/wordmark.component';

export const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null =>
  group.get('password')?.value === group.get('confirmPassword')?.value ? null : { mismatch: true };

@Component({
  selector: 'app-signup',
  imports: [ReactiveFormsModule, RouterLink, AlertComponent, DemoButtonComponent, WordmarkComponent],
  templateUrl: './signup.component.html',
  styleUrl: './auth.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignupComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly signupForm = inject(NonNullableFormBuilder).group(
    {
      email: ['', [Validators.required, Validators.email, fullEmail]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', Validators.required],
      agreeTerms: [false, Validators.requiredTrue],
    },
    { validators: passwordsMatch },
  );

  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal('');

  protected onSubmit(): void {
    if (this.signupForm.invalid || this.isLoading()) {
      this.signupForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    const { email, password } = this.signupForm.getRawValue();

    this.auth.signup({ email, password }).subscribe({
      next: () => {
        this.isLoading.set(false);
        void this.router.navigate(['/home']);
      },
      error: (error: Error) => {
        this.isLoading.set(false);
        this.errorMessage.set(error.message || 'An error occurred during signup');
      },
    });
  }

  protected isInvalid(name: 'email' | 'password' | 'confirmPassword'): boolean {
    const control = this.signupForm.controls[name];
    return control.invalid && control.touched;
  }

  protected get passwordMismatch(): boolean {
    return this.signupForm.hasError('mismatch') && this.signupForm.controls.confirmPassword.touched;
  }
}
