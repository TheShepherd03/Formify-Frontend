import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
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
    validators.push(Validators.email);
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
