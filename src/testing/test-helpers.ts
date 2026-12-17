import { EnvironmentProviders, Provider } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../app/core/api-url.token';
import { authInterceptor } from '../app/interceptors/auth.interceptor';
import { FormField, FormWithFieldsResponse } from '../app/models/form.model';

export const TEST_API = 'http://api.test/api';

/** HttpClient (with the real auth interceptor) + testing backend + an empty router. */
export function provideTestEnvironment(): (Provider | EnvironmentProviders)[] {
  return [
    provideRouter([]),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideHttpClientTesting(),
    { provide: API_URL, useValue: TEST_API },
  ];
}

export function signIn(email = 'ada@example.com', token = 'jwt-token'): void {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify({ email }));
}

export function field(overrides: Partial<FormField> & Pick<FormField, 'id'>): FormField {
  return {
    form_id: 'f1',
    label: 'Field',
    field_type: 'text',
    required: false,
    options: null,
    order_number: 1,
    ...overrides,
  };
}

export const SAMPLE_FIELDS: FormField[] = [
  field({ id: 'name', label: 'Full name', field_type: 'text', required: true, order_number: 1 }),
  field({ id: 'email', label: 'Email', field_type: 'email', required: true, order_number: 2 }),
  field({ id: 'colour', label: 'Favourite colour', field_type: 'radio', options: 'Red,Green,Blue', order_number: 3 }),
  field({ id: 'langs', label: 'Languages', field_type: 'checkbox', options: 'TypeScript,Java', order_number: 4 }),
];

export const SAMPLE_FORM: FormWithFieldsResponse = {
  form: { id: 'f1', name: 'Customer feedback', description: 'Tell us what you think', created_at: '2026-01-05T10:00:00Z' },
  fields: SAMPLE_FIELDS,
};
