import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { fullEmail } from '../../core/email';
import { FormField, parseOptions } from '../../models/form.model';

export type ScalarControl = FormControl<string | number | null>;
export type BooleanControl = FormControl<boolean>;
export type CheckboxGroupControl = FormArray<BooleanControl>;
export type FieldControl = ScalarControl | BooleanControl | CheckboxGroupControl;

/** A FormGroup keyed by field id. */
export type ResponseForm = FormGroup<Record<string, FieldControl>>;

export type FieldKind =
  | 'input'
  | 'dropdown'
  | 'radio'
  | 'checkbox-group'
  | 'single-checkbox'
  | 'file';

export function fieldKind(field: FormField): FieldKind {
  switch (field.field_type) {
    case 'dropdown':
      return 'dropdown';
    case 'radio':
      return 'radio';
    case 'file':
      return 'file';
    case 'checkbox':
      return parseOptions(field.options).length > 0 ? 'checkbox-group' : 'single-checkbox';
    default:
      return 'input';
  }
}

/** Required validator for a checkbox group: at least one option must be ticked. */
export const atLeastOneChecked: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  (control.value as boolean[]).some(Boolean) ? null : { required: true };

export function createFieldControl(field: FormField): FieldControl {
  const kind = fieldKind(field);

  if (kind === 'checkbox-group') {
    const options = parseOptions(field.options);
    return new FormArray(
      options.map(() => new FormControl(false, { nonNullable: true })),
      field.required ? [atLeastOneChecked] : [],
    );
  }

  if (kind === 'single-checkbox') {
    return new FormControl(false, {
      nonNullable: true,
      validators: field.required ? [Validators.requiredTrue] : [],
    });
  }

  const validators: ValidatorFn[] = [];
  if (field.required) {
    validators.push(Validators.required);
  }
  if (field.field_type === 'email') {
    validators.push(Validators.email, fullEmail);
  }
  return new FormControl<string | number | null>('', { validators });
}

/** Builds one control per field, keyed by field id. */
export function createResponseForm(fields: FormField[]): ResponseForm {
  const controls: Record<string, FieldControl> = {};
  for (const field of fields) {
    if (field.id) {
      controls[field.id] = createFieldControl(field);
    }
  }
  return new FormGroup(controls);
}

function selectedOptions(field: FormField, control: AbstractControl): string[] {
  const options = parseOptions(field.options);
  return (control.value as boolean[])
    .map((checked, index) => (checked ? options[index] : null))
    .filter((option): option is string => option !== null);
}

/** The string stored by the API for this field (same format the app has always sent). */
export function toResponseValue(field: FormField, control: AbstractControl): string {
  switch (fieldKind(field)) {
    case 'checkbox-group':
      return selectedOptions(field, control).join(',');
    case 'single-checkbox':
      return control.value ? 'true' : 'false';
    default:
      return control.value === null || control.value === undefined ? '' : String(control.value);
  }
}

/** Human-readable value for the review step. */
export function toDisplayValue(field: FormField, control: AbstractControl): string {
  switch (fieldKind(field)) {
    case 'checkbox-group':
      return selectedOptions(field, control).join(', ') || 'None selected';
    case 'single-checkbox':
      return control.value ? 'Yes' : 'No';
    case 'radio':
      return (control.value as string) || 'None selected';
    default:
      break;
  }
  const value = toResponseValue(field, control);
  if (field.field_type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    // Parse as a local date so the day does not shift in negative UTC offsets.
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString();
  }
  return value;
}

/** Validation message for a field that says how to fix the problem. */
export function fieldErrorMessage(field: FormField, control: AbstractControl): string {
  if (control.hasError('email') || control.hasError('pattern')) {
    return 'Enter a full email address, like name@example.com';
  }
  switch (fieldKind(field)) {
    case 'checkbox-group':
      return 'Select at least one option';
    case 'single-checkbox':
      return 'Tick the box to continue';
    case 'radio':
      return 'Choose one of the options';
    case 'dropdown':
      return 'Choose an option from the list';
    case 'file':
      return 'Choose a file to upload';
    default:
      break;
  }
  switch (field.field_type) {
    case 'email':
      return 'Enter your email address, like name@example.com';
    case 'number':
      return 'Enter a number, using digits only';
    case 'date':
      return 'Enter a date, or pick one from the calendar';
    default:
      return 'Type your answer in the box';
  }
}

/** True when the respondent has given some answer (used for "3 of 5 answered"). */
export function hasAnswer(field: FormField, control: AbstractControl): boolean {
  switch (fieldKind(field)) {
    case 'checkbox-group':
      return (control.value as boolean[]).some(Boolean);
    case 'single-checkbox':
      return control.value === true;
    default:
      return control.value !== null && control.value !== undefined && String(control.value).trim() !== '';
  }
}
