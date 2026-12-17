import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { toUserMessage } from '../../core/http-error';
import { HasUnsavedChanges } from '../../guards/unsaved-changes.guard';
import {
  CreateFieldDto,
  CreateFormDto,
  FIELD_TYPES,
  FieldType,
  FormField,
  isChoiceField,
} from '../../models/form.model';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';

export type FieldForm = FormGroup<{
  label: FormControl<string>;
  field_type: FormControl<FieldType>;
  required: FormControl<boolean>;
  options: FormControl<string | null>;
  placeholder: FormControl<string>;
}>;

interface ElementGroup {
  title: string;
  items: { type: FieldType; label: string; icon: string }[];
}

const ICONS: Record<FieldType, string> = {
  text: 'M2.5 4v3h5v12h3V7h5V4h-13zm19 5h-9v3h3v7h3v-7h3V9z',
  email:
    'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z',
  number:
    'M13 7.5h5v2h-5zm0 7h5v2h-5zM19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zM11 6H6v5h5V6zm-1 4H7V7h3v3zm1 3H6v5h5v-5zm-1 4H7v-3h3v3z',
  checkbox:
    'M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.11 0 2-.9 2-2V5c0-1.1-.89-2-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  radio:
    'M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zm0-5C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z',
  dropdown: 'M7 10l5 5 5-5z',
  date: 'M9 11H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm2-7h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z',
  file: 'M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5z',
};

const DEFAULT_OPTIONS: Partial<Record<FieldType, string>> = {
  dropdown: 'Option 1,Option 2,Option 3',
  radio: 'Option 1,Option 2,Option 3',
  checkbox: 'Checkbox option',
};

@Component({
  selector: 'app-create-form',
  imports: [ReactiveFormsModule, TitleCasePipe, AlertComponent],
  templateUrl: './create-form.component.html',
  styleUrl: './create-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateFormComponent implements OnInit, OnDestroy, HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);

  /** Form id from the route (`/create-form/:id`); absent when creating a new form. */
  readonly id = input<string>();

  protected readonly fieldTypes = FIELD_TYPES;
  protected readonly icons = ICONS;
  protected readonly elementGroups: ElementGroup[] = [
    {
      title: 'Text Inputs',
      items: [
        { type: 'text', label: 'Text Field', icon: ICONS.text },
        { type: 'email', label: 'Email', icon: ICONS.email },
        { type: 'number', label: 'Number', icon: ICONS.number },
      ],
    },
    {
      title: 'Choice Inputs',
      items: [
        { type: 'checkbox', label: 'Checkbox', icon: ICONS.checkbox },
        { type: 'radio', label: 'Radio', icon: ICONS.radio },
        { type: 'dropdown', label: 'Dropdown', icon: ICONS.dropdown },
      ],
    },
    {
      title: 'Special Inputs',
      items: [
        { type: 'date', label: 'Date', icon: ICONS.date },
        { type: 'file', label: 'File Upload', icon: ICONS.file },
      ],
    },
  ];

  protected readonly builder = this.fb.group({
    name: ['Untitled Form', Validators.required],
    description: [''],
    fields: this.fb.array<FieldForm>([]),
  });

  protected readonly isLoading = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly loadError = signal('');
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly selectedIndex = signal(-1);

  private redirectTimer: ReturnType<typeof setTimeout> | undefined;

  get fields(): FormArray<FieldForm> {
    return this.builder.controls.fields;
  }

  get isEditMode(): boolean {
    return !!this.id();
  }

  ngOnInit(): void {
    if (this.id()) {
      this.loadForm();
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.redirectTimer);
  }

  hasUnsavedChanges(): boolean {
    return this.builder.dirty && !this.successMessage();
  }

  protected loadForm(): void {
    const formId = this.id();
    if (!formId) {
      return;
    }
    this.isLoading.set(true);
    this.loadError.set('');
    this.formsService.getFormWithFields(formId).subscribe({
      next: (form) => {
        this.fields.clear();
        form.fields.forEach((field) => this.fields.push(this.createFieldGroup(field)));
        this.builder.patchValue({
          name: form.name || 'Untitled Form',
          description: form.description || '',
        });
        this.builder.markAsPristine();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(toUserMessage(error, 'Failed to load form data. Please try again.'));
        this.isLoading.set(false);
      },
    });
  }

  protected addField(type: FieldType): void {
    this.fields.push(
      this.createFieldGroup({
        label: `New ${type} field`,
        field_type: type,
        required: false,
        options: DEFAULT_OPTIONS[type] ?? null,
      }),
    );
    this.builder.markAsDirty();
    this.selectedIndex.set(this.fields.length - 1);
  }

  protected selectField(index: number): void {
    this.selectedIndex.set(index);
  }

  protected deleteField(index: number): void {
    const selected = this.selectedIndex();
    if (selected === index) {
      this.selectedIndex.set(-1);
    } else if (selected > index) {
      this.selectedIndex.set(selected - 1);
    }
    this.fields.removeAt(index);
    this.builder.markAsDirty();
  }

  /** Gives choice fields some starting options when their type is switched. */
  protected onTypeChange(group: FieldForm): void {
    const { field_type, options } = group.getRawValue();
    if (isChoiceField(field_type) && !options?.trim()) {
      group.controls.options.setValue(DEFAULT_OPTIONS[field_type] ?? null);
    }
  }

  protected isChoice(group: FieldForm): boolean {
    return isChoiceField(group.controls.field_type.value);
  }

  protected saveForm(): void {
    if (this.isSaving()) {
      return;
    }
    this.errorMessage.set('');
    this.successMessage.set('');

    if (this.fields.length === 0) {
      this.errorMessage.set('Please add at least one field to your form');
      return;
    }
    const name = this.builder.controls.name.value.trim();
    if (!name) {
      this.errorMessage.set('Please enter a form name');
      return;
    }

    this.isSaving.set(true);
    const formId = this.id();
    const save$ = formId ? this.updateExistingForm(formId, name) : this.createNewForm(name);

    save$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.successMessage.set(formId ? 'Form updated successfully!' : 'Form published successfully!');
        this.builder.markAsPristine();
        this.redirectTimer = setTimeout(() => void this.router.navigate(['/home']), 1500);
      },
      error: (error) => {
        this.isSaving.set(false);
        this.errorMessage.set(
          toUserMessage(
            error,
            formId ? 'Failed to update form. Please try again.' : 'Failed to publish form. Please try again.',
          ),
        );
      },
    });
  }

  protected goBack(): void {
    void this.router.navigate(['/home']);
  }

  private createNewForm(name: string): Observable<unknown> {
    const { description } = this.builder.getRawValue();
    const payload: CreateFormDto = {
      name,
      description: description || 'Form created using Formify',
      fields: this.fields.getRawValue().map((field, index) => ({
        label: field.label,
        field_type: field.field_type,
        required: field.required,
        options: field.options,
        order_number: index + 1,
        placeholder: field.placeholder || undefined,
      })),
    };
    return this.formsService.createForm(payload);
  }

  /**
   * The API has no endpoint to edit a field in place, so an update replaces
   * the form's fields: delete the existing ones, then add the current ones.
   */
  private updateExistingForm(formId: string, name: string): Observable<unknown> {
    const { description } = this.builder.getRawValue();
    const newFields: CreateFieldDto[] = this.fields.getRawValue().map((field, index) => ({
      label: field.label,
      field_type: field.field_type,
      required: field.required,
      options: field.options || undefined,
      order_number: index + 1,
      placeholder: field.placeholder || '',
    }));

    return this.formsService.updateForm(formId, { name, description }).pipe(
      switchMap(() => this.formsService.getFormFields(formId)),
      switchMap((existing) => {
        const deletions = existing
          .filter((field) => !!field.id)
          .map((field) => this.formsService.deleteField(formId, field.id!));
        return deletions.length ? forkJoin(deletions) : of([]);
      }),
      switchMap(() =>
        forkJoin(newFields.map((field) => this.formsService.addFieldToForm(formId, field))),
      ),
      map(() => undefined),
    );
  }

  private createFieldGroup(
    field: Pick<FormField, 'label' | 'field_type' | 'required' | 'options' | 'placeholder'>,
  ): FieldForm {
    return this.fb.group({
      label: [field.label],
      field_type: [field.field_type],
      required: [field.required],
      options: this.fb.control<string | null>(field.options ?? null),
      placeholder: [field.placeholder ?? ''],
    });
  }
}
