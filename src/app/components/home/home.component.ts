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
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { toUserMessage } from '../../core/http-error';
import { Form, FormWithFields } from '../../models/form.model';
import { AuthService } from '../../services/auth.service';
import { FormsService } from '../../services/forms.service';
import { AlertComponent } from '../../shared/alert/alert.component';
import { DynamicFieldComponent } from '../../shared/dynamic-field/dynamic-field.component';
import { ResponseForm, createResponseForm } from '../../shared/dynamic-field/field-controls';
import { DemoNoticeComponent } from '../../shared/demo-notice/demo-notice.component';
import { HeaderComponent } from '../shared/header/header.component';

interface PreviewState {
  form: FormWithFields;
  controls: ResponseForm;
}

@Component({
  selector: 'app-home',
  imports: [DatePipe, RouterLink, HeaderComponent, AlertComponent, DynamicFieldComponent, DemoNoticeComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closePreview()',
  },
})
export class HomeComponent {
  private readonly formsService = inject(FormsService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly auth = inject(AuthService);

  protected readonly userEmail = computed(() => this.auth.currentUser()?.email ?? '');

  protected readonly forms = signal<Form[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal('');
  protected readonly searchQuery = signal('');
  protected readonly notice = signal('');
  protected readonly actionError = signal('');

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

  protected readonly previewOpen = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal('');
  protected readonly preview = signal<PreviewState | null>(null);

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private lastFocused: HTMLElement | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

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

  protected viewAnalytics(formId: string): void {
    void this.router.navigate(['/analytics', formId]);
  }

  protected async shareForm(formId: string): Promise<void> {
    const link = `${window.location.origin}/form/${formId}`;
    try {
      await navigator.clipboard.writeText(link);
      this.showNotice('Form link copied to clipboard!');
    } catch {
      this.showNotice(`Copy this link to share the form: ${link}`);
    }
  }

  protected deleteForm(formId: string): void {
    if (!confirm('Are you sure you want to delete this form? This action cannot be undone.')) {
      return;
    }
    this.actionError.set('');
    this.formsService.deleteForm(formId).subscribe({
      next: () => this.forms.update((forms) => forms.filter((form) => form.id !== formId)),
      error: (error) =>
        this.actionError.set(toUserMessage(error, 'Failed to delete form. Please try again.')),
    });
  }

  private showNotice(message: string): void {
    clearTimeout(this.noticeTimer);
    this.notice.set(message);
    this.noticeTimer = setTimeout(() => this.notice.set(''), 4000);
  }
}
