import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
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
  FieldType,
  FormField,
  isChoiceField,
  parseOptions,
} from '../../models/form.model';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { DemoNoticeComponent } from '../../shared/demo-notice/demo-notice.component';
import { IconComponent, IconName } from '../../shared/icon/icon.component';

export type FieldForm = FormGroup<{
  label: FormControl<string>;
  field_type: FormControl<FieldType>;
  required: FormControl<boolean>;
  options: FormControl<string | null>;
  placeholder: FormControl<string>;
}>;

export interface PaletteItem {
  type: FieldType;
  label: string;
  hint: string;
  icon: IconName;
}

/** Every field type the API supports, with a one-line hint, in palette order. */
export const FIELD_PALETTE: readonly PaletteItem[] = [
  { type: 'text', label: 'Text field', hint: 'Short written answer', icon: 'text' },
  { type: 'email', label: 'Email', hint: 'Checks for a valid address', icon: 'email' },
  { type: 'number', label: 'Number', hint: 'Numbers only', icon: 'number' },
  { type: 'checkbox', label: 'Checkbox', hint: 'Pick any number of options', icon: 'checkbox' },
  { type: 'radio', label: 'Radio', hint: 'Pick exactly one option', icon: 'radio' },
  { type: 'dropdown', label: 'Dropdown', hint: 'Pick one from a long list', icon: 'dropdown' },
  { type: 'date', label: 'Date', hint: 'Calendar date picker', icon: 'date' },
  { type: 'file', label: 'File upload', hint: 'Respondent attaches a file', icon: 'file' },
];

const TYPE_LABELS = Object.fromEntries(FIELD_PALETTE.map((item) => [item.type, item.label])) as Record<
  FieldType,
  string
>;

/** Placeholder-style text for the non-interactive preview of each field on the canvas. */
const PREVIEW_TEXT: Partial<Record<FieldType, string>> = {
  text: 'Your answer',
  email: 'name@example.com',
  number: '0',
  date: 'dd/mm/yyyy',
  file: 'Choose a file',
  dropdown: 'Choose an option',
};

const DEFAULT_OPTIONS: Partial<Record<FieldType, string>> = {
  dropdown: 'Option 1,Option 2,Option 3',
  radio: 'Option 1,Option 2,Option 3',
  checkbox: 'Checkbox option',
};

@Component({
  selector: 'app-create-form',
  imports: [NgTemplateOutlet, ReactiveFormsModule, AlertComponent, DemoNoticeComponent, IconComponent],
  templateUrl: './create-form.component.html',
  styleUrl: './create-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateFormComponent implements OnInit, OnDestroy, HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Form id from the route (`/create-form/:id`); absent when creating a new form. */
  readonly id = input<string>();

  protected readonly palette = FIELD_PALETTE;
  protected readonly typeLabels = TYPE_LABELS;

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
    this.selectField(this.fields.length - 1);
  }

  /** Opens a field's editor and moves focus to its label. */
  protected selectField(index: number): void {
    this.selectedIndex.set(index);
    afterNextRender(
      () => {
        const label = this.host.nativeElement.querySelector<HTMLInputElement>('#fieldLabel');
        label?.focus();
        label?.select();
      },
      { injector: this.injector },
    );
  }

  /** Closes the editor and returns focus to that field on the canvas. */
  protected closeEditor(): void {
    const index = this.selectedIndex();
    this.selectedIndex.set(-1);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(`[data-field-index="${index}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  protected previewText(group: FieldForm): string {
    const { field_type, placeholder } = group.getRawValue();
    return placeholder || PREVIEW_TEXT[field_type] || '';
  }

  protected previewOptions(group: FieldForm): string[] {
    return parseOptions(group.controls.options.value);
  }

  protected usesPlaceholder(group: FieldForm): boolean {
    return ['text', 'email', 'number'].includes(group.controls.field_type.value);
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
    // Keep keyboard users in place: the field that moved up, the one before, or the name.
    const next = Math.min(index, this.fields.length - 1);
    afterNextRender(
      () =>
        (
          this.host.nativeElement.querySelector<HTMLElement>(`[data-field-index="${next}"]`) ??
          this.host.nativeElement.querySelector<HTMLElement>('#formName')
        )?.focus(),
      { injector: this.injector },
    );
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
