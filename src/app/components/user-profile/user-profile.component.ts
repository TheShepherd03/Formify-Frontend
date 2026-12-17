import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { isDemoEmail } from '../../core/demo';
import { toUserMessage } from '../../core/http-error';
import { UserProfile } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';
import { UsersService } from '../../services/users.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { DemoNoticeComponent } from '../../shared/demo-notice/demo-notice.component';

const newPasswordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null =>
  group.get('newPassword')?.value === group.get('confirmPassword')?.value
    ? null
    : { passwordMismatch: true };

@Component({
  selector: 'app-user-profile',
  imports: [DatePipe, ReactiveFormsModule, AlertComponent, DemoNoticeComponent],
  templateUrl: './user-profile.component.html',
  styleUrl: './user-profile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserProfileComponent {
  private readonly usersService = inject(UsersService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly user = signal<UserProfile | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal('');
  protected readonly isSaving = signal(false);
  protected readonly actionError = signal('');
  protected readonly successMessage = signal('');
  protected readonly isEditMode = signal(false);
  protected readonly isChangingPassword = signal(false);

  /** The shared demo account cannot change its email or password (the API answers 403). */
  protected readonly isDemoAccount = computed(
    () => this.auth.isDemoUser() || isDemoEmail(this.user()?.email),
  );

  protected readonly initial = computed(() => {
    const user = this.user();
    return (user?.name || user?.email || '?').charAt(0).toUpperCase();
  });

  protected readonly profileForm = this.fb.group({
    name: [''],
    email: ['', [Validators.required, Validators.email]],
  });

  protected readonly passwordForm = this.fb.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: newPasswordsMatch },
  );

  constructor() {
    this.loadUserProfile();
  }

  protected loadUserProfile(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.usersService.getProfile().subscribe({
      next: (user) => {
        this.user.set(user);
        this.resetProfileForm(user);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(toUserMessage(error, 'Failed to load user profile. Please try again.'));
        this.isLoading.set(false);
      },
    });
  }

  protected toggleEditMode(): void {
    if (this.isDemoAccount()) {
      return;
    }
    this.isEditMode.update((value) => !value);
    this.clearMessages();
    const user = this.user();
    if (!this.isEditMode() && user) {
      this.resetProfileForm(user);
    }
  }

  protected togglePasswordChange(): void {
    if (this.isDemoAccount()) {
      return;
    }
    this.isChangingPassword.update((value) => !value);
    this.clearMessages();
    if (!this.isChangingPassword()) {
      this.passwordForm.reset();
    }
  }

  protected updateProfile(): void {
    if (this.profileForm.invalid || this.isSaving()) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.clearMessages();
    this.isSaving.set(true);

    this.usersService.updateProfile(this.profileForm.getRawValue()).subscribe({
      next: (user) => {
        this.user.set(user);
        this.auth.updateStoredUser({ email: user.email });
        this.isSaving.set(false);
        this.isEditMode.set(false);
        this.successMessage.set('Profile updated successfully!');
      },
      error: (error) => {
        this.isSaving.set(false);
        this.actionError.set(toUserMessage(error, 'Failed to update profile. Please try again.'));
      },
    });
  }

  protected changePassword(): void {
    if (this.passwordForm.invalid || this.isSaving()) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.clearMessages();
    this.isSaving.set(true);
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();

    this.usersService.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.isChangingPassword.set(false);
        this.passwordForm.reset();
        this.successMessage.set('Password changed successfully!');
      },
      error: (error) => {
        this.isSaving.set(false);
        this.actionError.set(toUserMessage(error, 'Failed to change password. Please try again.'));
      },
    });
  }

  protected isInvalid(control: AbstractControl): boolean {
    return control.invalid && control.touched;
  }

  protected get passwordMismatch(): boolean {
    return (
      this.passwordForm.hasError('passwordMismatch') &&
      this.passwordForm.controls.confirmPassword.touched
    );
  }

  protected navigateToHome(): void {
    void this.router.navigate(['/home']);
  }

  private resetProfileForm(user: UserProfile): void {
    this.profileForm.reset({ name: user.name ?? '', email: user.email });
  }

  private clearMessages(): void {
    this.successMessage.set('');
    this.actionError.set('');
  }
}
