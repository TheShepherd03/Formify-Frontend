import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { copyText, publicFormLink } from '../../core/clipboard';
import { toUserMessage } from '../../core/http-error';
import { PHONE_QUERY, mediaQuerySignal } from '../../core/viewport';
import { Form, FormWithFields } from '../../models/form.model';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { DynamicFieldComponent } from '../../shared/dynamic-field/dynamic-field.component';
import { ResponseForm, createResponseForm } from '../../shared/dynamic-field/field-controls';
import { IconComponent } from '../../shared/icon/icon.component';
import { ToastService } from '../../shared/toast/toast.service';

interface PreviewState {
  form: FormWithFields;
  controls: ResponseForm;
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Dashboard: the signed-in user's forms with their response counts and actions. */
@Component({
  selector: 'app-home',
  imports: [DatePipe, NgTemplateOutlet, RouterLink, AlertComponent, DynamicFieldComponent, IconComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class HomeComponent {
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly toast = inject(ToastService);

  /** Phones get cards, wider screens a table. */
  protected readonly isPhone = mediaQuerySignal(PHONE_QUERY);

  protected readonly forms = signal<Form[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal('');
  protected readonly searchQuery = signal('');

  protected readonly filteredForms = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const forms = this.forms();
    if (!query) {
      return forms;
    }
    return forms.filter(
      (form) =>
        form.name.toLowerCase().includes(query) ||
        (form.description ?? '').toLowerCase().includes(query),
    );
  });

  /** "3 forms · 34 responses in total" (the total only when the API sends counts). */
  protected readonly summary = computed(() => {
    const forms = this.forms();
    const counted = forms.filter((form) => typeof form.response_count === 'number');
    const parts = [plural(forms.length, 'form')];
    if (forms.length > 0 && counted.length === forms.length) {
      const total = counted.reduce((sum, form) => sum + (form.response_count ?? 0), 0);
      parts.push(`${plural(total, 'response')} in total`);
    }
    return parts.join(' · ');
  });

  /** Id of the form whose "More actions" menu is open. */
  protected readonly menuFor = signal<string | null>(null);

  protected readonly deleteTarget = signal<Form | null>(null);
  protected readonly isDeleting = signal(false);
  protected readonly deleteError = signal('');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');
  private menuTrigger: HTMLElement | null = null;

  protected readonly previewOpen = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal('');
  protected readonly preview = signal<PreviewState | null>(null);
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private lastFocused: HTMLElement | null = null;

  constructor() {
    this.loadForms();
  }

  protected loadForms(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.formsService.getForms().subscribe({
      next: (forms) => {
        this.forms.set(forms);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(toUserMessage(error, 'We could not load your forms.'));
        this.isLoading.set(false);
      },
    });
  }

  protected onSearch(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected clearSearch(): void {
    this.searchQuery.set('');
  }

  protected responsesLabel(form: Form): string {
    return plural(form.response_count ?? 0, 'response');
  }

  // ---- Share ---------------------------------------------------------------

  protected async shareForm(form: Form): Promise<void> {
    const link = publicFormLink(form.id!);
    if (await copyText(link)) {
      this.toast.show(`Link to “${form.name}” copied to clipboard`);
    } else {
      this.toast.show(`Copy this link to share the form: ${link}`, 10000);
    }
  }

  // ---- "More actions" menu -------------------------------------------------

  protected toggleMenu(formId: string, event: MouseEvent): void {
    if (this.menuFor() === formId) {
      this.menuFor.set(null);
      return;
    }
    this.menuTrigger = event.currentTarget as HTMLElement;
    this.menuFor.set(formId);
    afterNextRender(
      () => document.querySelector<HTMLElement>(`#menu-${formId} [role="menuitem"]`)?.focus(),
      { injector: this.injector },
    );
  }

  protected onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      this.menuFor.set(null);
    }
  }

  protected onEscape(): void {
    if (this.menuFor()) {
      this.menuFor.set(null);
      this.menuTrigger?.focus();
    } else {
      this.closePreview();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (this.menuFor() && !target.closest('.row-menu')) {
      this.menuFor.set(null);
    }
  }

  // ---- Delete --------------------------------------------------------------

  protected askDelete(form: Form): void {
    this.menuFor.set(null);
    this.deleteError.set('');
    this.deleteTarget.set(form);
    afterNextRender(() => this.deleteDialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  protected cancelDelete(): void {
    this.deleteDialog()?.nativeElement.close();
  }

  /** Runs for every way the dialog closes (buttons, Escape). */
  protected onDeleteDialogClose(): void {
    this.deleteTarget.set(null);
    this.isDeleting.set(false);
    if (this.menuTrigger?.isConnected) {
      this.menuTrigger.focus();
    }
  }

  protected confirmDelete(): void {
    const form = this.deleteTarget();
    if (!form?.id || this.isDeleting()) {
      return;
    }
    this.isDeleting.set(true);
    this.deleteError.set('');
    this.formsService.deleteForm(form.id).subscribe({
      next: () => {
        this.forms.update((forms) => forms.filter((f) => f.id !== form.id));
        this.deleteDialog()?.nativeElement.close();
        this.toast.show(`“${form.name}” was deleted`);
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.deleteError.set(toUserMessage(error, 'The form could not be deleted. Please try again.'));
      },
    });
  }

  // ---- Preview -------------------------------------------------------------

  protected openPreview(formId: string): void {
    this.lastFocused = document.activeElement as HTMLElement | null;
    this.previewOpen.set(true);
    this.previewLoading.set(true);
    this.previewError.set('');
    this.preview.set(null);
    afterNextRender(() => this.closeButton()?.nativeElement.focus(), { injector: this.injector });

    this.formsService.getFormWithFields(formId).subscribe({
      next: (form) => {
        const controls = createResponseForm(form.fields);
        controls.disable();
        this.preview.set({ form, controls });
        this.previewLoading.set(false);
      },
      error: (error) => {
        this.previewError.set(toUserMessage(error, 'Failed to load form preview. Please try again.'));
        this.previewLoading.set(false);
      },
    });
  }

  protected closePreview(): void {
    if (!this.previewOpen()) {
      return;
    }
    this.previewOpen.set(false);
    this.preview.set(null);
    this.lastFocused?.focus();
  }

  protected editForm(formId: string): void {
    this.closePreview();
    void this.router.navigate(['/create-form', formId]);
  }
}
