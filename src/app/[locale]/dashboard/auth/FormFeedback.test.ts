// What the admin sees when auth-service refuses a username that belongs to a
// registered client (doemefu/homelab-auth-service#103), with the real messages.
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import de from '@/i18n/messages/de.json';
import en from '@/i18n/messages/en.json';
import { USERNAME_RESERVED, type ActionState } from '@/lib/authadmin/forms';

vi.mock('next-auth/react', () => ({ signIn: vi.fn() }));

import { FieldError, FormError, inputAria } from './FormFeedback';

// createElement takes the children as arguments; the provider's props type wants them in the props.
const Provider = NextIntlClientProvider as ComponentType<{ locale: string; timeZone: string; messages: object }>;

const texts = (locale: 'de' | 'en', state: ActionState) => {
  const html = renderToStaticMarkup(
    createElement(
      Provider,
      { locale, timeZone: 'Europe/Zurich', messages: locale === 'de' ? de : en },
      createElement(FieldError, { state, field: 'username' }),
      createElement(FormError, { state }),
    ),
  );
  return [...html.matchAll(/>([^<>]+)</g)].map((m) => m[1]);
};

const reserved: ActionState = { status: 'error', code: 'validation', fieldErrors: { username: USERNAME_RESERVED } };
const tooShort: ActionState = { status: 'error', code: 'validation', fieldErrors: { username: 'username' } };

describe('reserved username', () => {
  it('names the reason at the field, in both languages', () => {
    expect(texts('de', reserved)).toEqual([
      'Dieser Name ist für einen Client reserviert. Bitte einen anderen wählen.',
      'Bitte die markierten Felder prüfen.',
    ]);
    expect(texts('en', reserved)).toEqual(['This name is reserved for a client. Choose another one.', 'Please check the highlighted fields.']);
  });

  it('marks the input', () => {
    expect(inputAria(reserved, 'username')).toEqual({ 'aria-invalid': true, 'aria-describedby': 'err-username' });
  });

  it('keeps the length rule for every other username error', () => {
    expect(texts('en', tooShort)[0]).toBe('3–50 characters.');
  });
});
