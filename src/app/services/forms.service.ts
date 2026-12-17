import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { API_URL } from '../core/api-url.token';
import {
  CreateFieldDto,
  CreateFormDto,
  Form,
  FormField,
  FormSubmission,
  FormWithFields,
  FormWithFieldsResponse,
  SubmissionWithResponses,
  SubmitFormDto,
  UpdateFormDto,
} from '../models/form.model';

function toFormWithFields(response: FormWithFieldsResponse): FormWithFields {
  if (!response?.form) {
    throw new Error('Invalid response format from the server');
  }
  const fields = [...(response.fields ?? [])].sort((a, b) => a.order_number - b.order_number);
  return { ...response.form, fields };
}

/** Thin typed wrapper around the Formify forms and submissions endpoints. */
@Injectable({ providedIn: 'root' })
export class FormsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  getForms(): Observable<Form[]> {
    return this.http.get<Form[]>(`${this.apiUrl}/forms`);
  }

  getFormWithFields(id: string): Observable<FormWithFields> {
    return this.http
      .get<FormWithFieldsResponse>(`${this.apiUrl}/forms/${id}/with-fields`)
      .pipe(map(toFormWithFields));
  }

  getPublicForm(id: string): Observable<FormWithFields> {
    return this.http
      .get<FormWithFieldsResponse>(`${this.apiUrl}/forms/${id}/public`)
      .pipe(map(toFormWithFields));
  }

  createForm(formData: CreateFormDto): Observable<FormWithFields> {
    return this.http
      .post<FormWithFieldsResponse>(`${this.apiUrl}/forms`, formData)
      .pipe(map(toFormWithFields));
  }

  updateForm(id: string, formData: UpdateFormDto): Observable<Form> {
    return this.http.patch<Form>(`${this.apiUrl}/forms/${id}`, formData);
  }

  deleteForm(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/forms/${id}`);
  }

  getFormFields(formId: string): Observable<FormField[]> {
    return this.http.get<FormField[]>(`${this.apiUrl}/forms/${formId}/fields`);
  }

  addFieldToForm(formId: string, field: CreateFieldDto): Observable<FormField> {
    return this.http.post<FormField>(`${this.apiUrl}/forms/${formId}/fields`, field);
  }

  deleteField(formId: string, fieldId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/forms/${formId}/fields/${fieldId}`);
  }

  submitForm(formId: string, data: SubmitFormDto): Observable<FormSubmission> {
    return this.http.post<FormSubmission>(`${this.apiUrl}/forms/${formId}/submit`, data);
  }

  getFormSubmissions(formId: string): Observable<FormSubmission[]> {
    return this.http.get<FormSubmission[]>(`${this.apiUrl}/forms/${formId}/submissions`);
  }

  getSubmission(id: string): Observable<SubmissionWithResponses> {
    return this.http.get<SubmissionWithResponses>(`${this.apiUrl}/forms/submissions/${id}`);
  }
}
