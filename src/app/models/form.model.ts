export const FIELD_TYPES = [
  'text',
  'email',
  'number',
  'checkbox',
  'radio',
  'dropdown',
  'date',
  'file',
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

/** Field types whose `options` column holds a comma-separated list of choices. */
export const CHOICE_FIELD_TYPES: readonly FieldType[] = ['checkbox', 'radio', 'dropdown'];

export interface Form {
  id?: string;
  name: string;
  description: string;
  created_at?: string;
  user_id?: string;
  /** Number of submissions; only sent by GET /forms. */
  response_count?: number;
  /** Time of the newest submission, or null when there is none; only sent by GET /forms. */
  last_response_at?: string | null;
}

export interface FormField {
  id?: string;
  form_id: string;
  label: string;
  field_type: FieldType;
  required: boolean;
  options?: string | null;
  order_number: number;
  created_at?: string;
  placeholder?: string;
}

export interface FormWithFields extends Form {
  fields: FormField[];
}

/** Raw shape of GET /forms/:id/with-fields, GET /forms/:id/public and POST /forms. */
export interface FormWithFieldsResponse {
  form: Form;
  fields: FormField[];
}

export interface FormSubmission {
  id: string;
  form_id: string;
  submitted_at: string;
}

export interface SubmissionResponse {
  id?: string;
  submission_id: string;
  field_id: string;
  response: string;
  form_fields?: FormField;
}

/** Raw shape of GET /forms/submissions/:id. */
export interface SubmissionWithResponses {
  submission: FormSubmission;
  responses: SubmissionResponse[];
}

export interface SubmitFormDto {
  form_id: string;
  responses: {
    field_id: string;
    response: string;
  }[];
}

export interface CreateFieldDto {
  label: string;
  field_type: FieldType;
  required: boolean;
  options?: string | null;
  order_number: number;
  placeholder?: string;
}

export interface CreateFormDto {
  name: string;
  description: string;
  fields: CreateFieldDto[];
}

export interface UpdateFormDto {
  name?: string;
  description?: string;
}

/** Splits a field's comma-separated `options` value into trimmed, non-empty choices. */
export function parseOptions(options: string | null | undefined): string[] {
  return (options ?? '')
    .split(',')
    .map((option) => option.trim())
    .filter((option) => option.length > 0);
}

export function isChoiceField(type: FieldType): boolean {
  return CHOICE_FIELD_TYPES.includes(type);
}
