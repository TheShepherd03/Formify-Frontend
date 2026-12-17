import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth.guard';
import { unsavedChangesGuard } from './guards/unsaved-changes.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Formify',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./components/launch/launch.component').then((m) => m.LaunchComponent),
  },
  {
    path: 'auth/signup',
    title: 'Sign up | Formify',
    canActivate: [guestGuard],
    loadComponent: () => import('./components/auth/signup.component').then((m) => m.SignupComponent),
  },
  {
    path: 'auth/login',
    title: 'Log in | Formify',
    canActivate: [guestGuard],
    loadComponent: () => import('./components/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'create-form',
    title: 'Create form | Formify',
    canActivate: [authGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./components/create-form/create-form.component').then((m) => m.CreateFormComponent),
  },
  {
    path: 'create-form/:id',
    title: 'Edit form | Formify',
    canActivate: [authGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./components/create-form/create-form.component').then((m) => m.CreateFormComponent),
  },
  { path: 'forms/:id', redirectTo: 'create-form/:id' },
  {
    path: 'form/:id',
    title: 'Fill in form | Formify',
    loadComponent: () =>
      import('./components/form-submission/form-submission.component').then(
        (m) => m.FormSubmissionComponent,
      ),
  },
  {
    path: 'confirmation/:id',
    title: 'Response received | Formify',
    loadComponent: () =>
      import('./components/confirmation/confirmation.component').then(
        (m) => m.ConfirmationComponent,
      ),
  },
  {
    // Signed-in pages share the header, demo notice and phone tab bar.
    path: '',
    loadComponent: () =>
      import('./components/shared/shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: 'home',
        title: 'My forms | Formify',
        canActivate: [authGuard],
        loadComponent: () => import('./components/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'analytics',
        title: 'Analytics | Formify',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./components/analytics/analytics.component').then((m) => m.AnalyticsComponent),
      },
      {
        path: 'analytics/:id',
        title: 'Analytics | Formify',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./components/analytics/analytics.component').then((m) => m.AnalyticsComponent),
      },
      {
        path: 'profile',
        title: 'Profile | Formify',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./components/user-profile/user-profile.component').then(
            (m) => m.UserProfileComponent,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
