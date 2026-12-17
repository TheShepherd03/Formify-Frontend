import { InjectionToken } from '@angular/core';
import { environment } from '../../environments/environment';

/**
 * Base URL of the Formify REST API (for example `http://localhost:3000/api`).
 * Defaults to the active environment's `apiUrl`; tests can override it.
 */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => environment.apiUrl,
});
