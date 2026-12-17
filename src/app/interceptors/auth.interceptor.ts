import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API_URL } from '../core/api-url.token';
import { AuthService } from '../services/auth.service';

/**
 * Adds the bearer token to requests aimed at the Formify API. When the API
 * answers 401 for an authenticated request the session is cleared and the user
 * is sent to the login page.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const apiUrl = inject(API_URL);

  const token = auth.getToken();
  if (!token || !req.url.startsWith(apiUrl)) {
    return next(req);
  }

  const authReq = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        auth.clearSession();
        void router.navigate(['/auth/login']);
      }
      return throwError(() => error);
    }),
  );
};
