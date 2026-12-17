import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { CreateFormComponent } from './create-form.component';
import { SAMPLE_FORM, TEST_API, provideTestEnvironment, signIn } from '../../../testing/test-helpers';

describe('CreateFormComponent', () => {
  let http: HttpTestingController;

  async function setup(id?: string) {
    jasmine.clock().install();
    signIn();
    await TestBed.configureTestingModule({
      imports: [CreateFormComponent],
      providers: provideTestEnvironment(),
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CreateFormComponent);
    if (id) {
      fixture.componentRef.setInput('id', id);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, component: fixture.componentInstance };
  }

  function addElement(el: HTMLElement, type: string): void {
    el.querySelector<HTMLButtonElement>(`.element-item[data-type="${type}"]`)!.click();
  }

  afterEach(() => {
    jasmine.clock().uninstall();
    http.verify();
    localStorage.clear();
  });

  it('adds fields from the palette with sensible defaults', async () => {
    const { fixture, el, component } = await setup();
    addElement(el, 'text');
    addElement(el, 'radio');
    await fixture.whenStable();

    expect(el.querySelectorAll('.field-item').length).toBe(2);
    expect(el.querySelector<HTMLTextAreaElement>('#fieldOptions')!.value).toBe('Option 1,Option 2,Option 3');
    expect(component.hasUnsavedChanges()).toBeTrue();
  });

  it('offers every field type in one palette list, each with a hint', async () => {
    const { el } = await setup();
    const items = [...el.querySelectorAll('.palette-list .element-item')];
    expect(items.map((i) => i.getAttribute('data-type'))).toEqual([
      'text',
      'email',
      'number',
      'checkbox',
      'radio',
      'dropdown',
      'date',
      'file',
    ]);
    expect(items.every((i) => !!i.querySelector('.element-hint')?.textContent?.trim())).toBeTrue();
    expect(el.textContent).toContain('Add your first field');
  });

  it('edits only the selected field and shows the others as a preview', async () => {
    const { fixture, el } = await setup('f1');
    http.expectOne(`${TEST_API}/forms/f1/with-fields`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    expect(el.querySelector('.field-editor')).toBeNull();
    const fieldButtons = el.querySelectorAll<HTMLButtonElement>('.field-select');
    expect(fieldButtons.length).toBe(4);
    expect(fieldButtons[2].textContent).toContain('Radio · Optional');
    expect(fieldButtons[2].textContent).toContain('Green');

    fieldButtons[1].click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.field-editor').length).toBe(1);
    expect(el.querySelector('.field-item--selected')).not.toBeNull();
    expect(el.querySelector<HTMLInputElement>('#fieldLabel')!.value).toBe('Email');
    expect(el.querySelector<HTMLInputElement>('#requiredField')!.checked).toBeTrue();

    el.querySelector<HTMLButtonElement>('.delete-field')!.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.field-item').length).toBe(3);
  });

  it('publishes a new form with ordered fields', async () => {
    const { fixture, el } = await setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    const name = el.querySelector<HTMLInputElement>('#formName')!;
    name.value = 'Team lunch';
    name.dispatchEvent(new Event('input'));
    addElement(el, 'email');
    addElement(el, 'dropdown');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('.publish-button')!.click();
    const req = http.expectOne(`${TEST_API}/forms`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.name).toBe('Team lunch');
    expect(req.request.body.description).toBe('Form created using Formify');
    expect(req.request.body.fields.map((f: { field_type: string; order_number: number }) => [f.field_type, f.order_number])).toEqual([
      ['email', 1],
      ['dropdown', 2],
    ]);
    req.flush({ form: { id: 'new', name: 'Team lunch', description: '' }, fields: [] });
    await fixture.whenStable();

    expect(el.textContent).toContain('Form published successfully!');
    jasmine.clock().tick(1500);
    expect(navigate).toHaveBeenCalledWith(['/home']);
  });

  it('refuses to save an empty form name', async () => {
    const { fixture, el } = await setup();
    addElement(el, 'text');
    const name = el.querySelector<HTMLInputElement>('#formName')!;
    name.value = '   ';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('.publish-button')!.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Please enter a form name');
  });

  it('loads an existing form and replaces its fields on save', async () => {
    const { fixture, el } = await setup('f1');
    http.expectOne(`${TEST_API}/forms/f1/with-fields`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    expect(el.querySelector<HTMLInputElement>('#formName')!.value).toBe('Customer feedback');
    expect(el.querySelectorAll('.field-item').length).toBe(4);
    expect(el.querySelector('.publish-button')!.textContent).toContain('Save changes');

    el.querySelector<HTMLButtonElement>('.publish-button')!.click();
    const patch = http.expectOne(`${TEST_API}/forms/f1`);
    expect(patch.request.method).toBe('PATCH');
    patch.flush({});
    http.expectOne(`${TEST_API}/forms/f1/fields`).flush(SAMPLE_FORM.fields);
    for (const f of SAMPLE_FORM.fields) {
      http.expectOne(`${TEST_API}/forms/f1/fields/${f.id}`).flush(null);
    }
    const adds = http.match(`${TEST_API}/forms/f1/fields`);
    expect(adds.length).toBe(4);
    expect(adds.map((r) => r.request.body.order_number)).toEqual([1, 2, 3, 4]);
    adds.forEach((r) => r.flush({}));
    await fixture.whenStable();

    expect(el.textContent).toContain('Form updated successfully!');
  });

  it('reports a failed update instead of claiming success', async () => {
    const { fixture, el } = await setup('f1');
    http.expectOne(`${TEST_API}/forms/f1/with-fields`).flush(SAMPLE_FORM);
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('.publish-button')!.click();
    http.expectOne(`${TEST_API}/forms/f1`).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')!.textContent).toContain('ran into a problem');
    expect(el.textContent).not.toContain('updated successfully');
  });
});
