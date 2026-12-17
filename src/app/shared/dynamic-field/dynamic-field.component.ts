import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { FormField, parseOptions } from '../../models/form.model';
import { IconComponent } from '../icon/icon.component';
import {
  BooleanControl,
  CheckboxGroupControl,
  FieldControl,
  ScalarControl,
  fieldErrorMessage,
  fieldKind,
} from './field-controls';

/**
 * Renders one dynamic form field (a numbered question) bound to a reactive
 * control. Used by the public form and by the read-only preview on the dashboard.
 */
@Component({
  selector: 'app-dynamic-field',
  imports: [NgTemplateOutlet, ReactiveFormsModule, IconComponent],
  templateUrl: './dynamic-field.component.html',
  styleUrl: './dynamic-field.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicFieldComponent {
  readonly field = input.required<FormField>();
  readonly control = input.required<FieldControl>();
  /** Question number shown before the label; omitted when null. */
  readonly number = input<number | null>(null);
  /** Show validation messages even for untouched controls (after a submit attempt). */
  readonly showErrors = input(false);
  /** Prefix that keeps element ids unique when the same form is rendered twice. */
  readonly idPrefix = input('field');

  protected readonly kind = computed(() => fieldKind(this.field()));
  protected readonly options = computed(() => parseOptions(this.field().options));
  protected readonly inputId = computed(() => `${this.idPrefix()}-${this.field().id}`);
  protected readonly errorId = computed(() => `${this.inputId()}-error`);
  protected readonly hintId = computed(() => `${this.inputId()}-hint`);
  protected readonly inputType = computed(() => {
    const type = this.field().field_type;
    return type === 'email' || type === 'number' || type === 'date' ? type : 'text';
  });
  protected readonly hint = computed(() => {
    switch (this.kind()) {
      case 'radio':
        return 'Choose one';
      case 'checkbox-group':
        return 'Select all that apply';
      case 'file':
        return 'Only the file name is recorded with your response.';
      default:
        return '';
    }
  });

  protected readonly scalar = computed(() => this.control() as ScalarControl);
  protected readonly checkbox = computed(() => this.control() as BooleanControl);
  protected readonly checkboxGroup = computed(() => this.control() as CheckboxGroupControl);

  protected get invalid(): boolean {
    const control = this.control();
    return control.invalid && (control.touched || this.showErrors());
  }

  protected get errorText(): string {
    return fieldErrorMessage(this.field(), this.control());
  }

  /** ids for aria-describedby: the hint, then the error when shown. */
  protected describedBy(): string | null {
    const ids = [this.hint() ? this.hintId() : '', this.invalid ? this.errorId() : ''].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  }

  protected onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    const control = this.scalar();
    control.setValue(file ? file.name : '');
    control.markAsTouched();
  }
}
