import { FormArray } from '@angular/forms';
import {
  createFieldControl,
  createResponseForm,
  fieldErrorMessage,
  fieldKind,
  hasAnswer,
  toDisplayValue,
  toResponseValue,
} from './field-controls';
import { field } from '../../../testing/test-helpers';

describe('field controls', () => {
  it('picks a kind for each field type', () => {
    expect(fieldKind(field({ id: 'a', field_type: 'text' }))).toBe('input');
    expect(fieldKind(field({ id: 'a', field_type: 'checkbox', options: 'A,B' }))).toBe('checkbox-group');
    expect(fieldKind(field({ id: 'a', field_type: 'checkbox', options: '' }))).toBe('single-checkbox');
    expect(fieldKind(field({ id: 'a', field_type: 'file' }))).toBe('file');
  });

  it('validates required and email fields', () => {
    const control = createFieldControl(field({ id: 'e', field_type: 'email', required: true }));
    expect(control.hasError('required')).toBeTrue();
    control.setValue('not-an-email' as never);
    expect(control.hasError('email')).toBeTrue();
    control.setValue('ada@example.com' as never);
    expect(control.valid).toBeTrue();
  });

  it('requires at least one option in a required checkbox group', () => {
    const def = field({ id: 'c', field_type: 'checkbox', options: 'A, B ,C', required: true });
    const control = createFieldControl(def) as FormArray;
    expect(control.length).toBe(3);
    expect(control.valid).toBeFalse();
    control.at(1).setValue(true);
    control.at(2).setValue(true);
    expect(control.valid).toBeTrue();
    expect(toResponseValue(def, control)).toBe('B,C');
    expect(toDisplayValue(def, control)).toBe('B, C');
  });

  it('requires a required single checkbox to be ticked', () => {
    const def = field({ id: 's', field_type: 'checkbox', options: null, required: true });
    const control = createFieldControl(def);
    expect(control.valid).toBeFalse();
    control.setValue(true as never);
    expect(control.valid).toBeTrue();
    expect(toResponseValue(def, control)).toBe('true');
    expect(toDisplayValue(def, control)).toBe('Yes');
  });

  it('serialises numbers and formats dates without shifting the day', () => {
    const number = field({ id: 'n', field_type: 'number' });
    const numberControl = createFieldControl(number);
    numberControl.setValue(42 as never);
    expect(toResponseValue(number, numberControl)).toBe('42');

    const date = field({ id: 'd', field_type: 'date' });
    const dateControl = createFieldControl(date);
    dateControl.setValue('2026-03-09' as never);
    expect(toResponseValue(date, dateControl)).toBe('2026-03-09');
    expect(toDisplayValue(date, dateControl)).toBe(new Date(2026, 2, 9).toLocaleDateString());
  });

  it('builds one control per field keyed by id', () => {
    const group = createResponseForm([field({ id: 'a' }), field({ id: 'b' })]);
    expect(Object.keys(group.controls)).toEqual(['a', 'b']);
  });

  it('asks for a full email address, including the domain ending', () => {
    const email = field({ id: 'e', field_type: 'email', required: true });
    const control = createFieldControl(email);
    expect(fieldErrorMessage(email, control)).toBe('Enter your email address, like name@example.com');
    control.setValue('thandi@example' as never);
    expect(control.valid).toBeFalse();
    expect(fieldErrorMessage(email, control)).toBe('Enter a full email address, like name@example.com');
    control.setValue('thandi@example.com' as never);
    expect(control.valid).toBeTrue();
  });

  it('explains how to fix each kind of missing answer', () => {
    const message = (overrides: Parameters<typeof field>[0]) => {
      const def = field({ required: true, ...overrides });
      return fieldErrorMessage(def, createFieldControl(def));
    };
    expect(message({ id: 't' })).toBe('Type your answer in the box');
    expect(message({ id: 'n', field_type: 'number' })).toBe('Enter a number, using digits only');
    expect(message({ id: 'r', field_type: 'radio', options: 'A,B' })).toBe('Choose one of the options');
    expect(message({ id: 'd', field_type: 'dropdown', options: 'A,B' })).toBe('Choose an option from the list');
    expect(message({ id: 'c', field_type: 'checkbox', options: 'A,B' })).toBe('Select at least one option');
    expect(message({ id: 'f', field_type: 'file' })).toBe('Choose a file to upload');
  });

  it('knows whether a question has been answered', () => {
    const group = field({ id: 'g', field_type: 'checkbox', options: 'A,B' });
    const control = createFieldControl(group) as FormArray;
    expect(hasAnswer(group, control)).toBeFalse();
    control.at(1).setValue(true);
    expect(hasAnswer(group, control)).toBeTrue();

    const text = field({ id: 't' });
    const textControl = createFieldControl(text);
    textControl.setValue('   ' as never);
    expect(hasAnswer(text, textControl)).toBeFalse();
  });
});
