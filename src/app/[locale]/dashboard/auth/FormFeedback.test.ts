// What the admin sees when auth-service refuses a name, e-mail or client id that
// is taken (#248) or reserved (doemefu/homelab-auth-service#103), with the real messages.
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import de from '@/i18n/messages/de.json';
import en from '@/i18n/messages/en.json';
import type { ActionState } from '@/lib/authadmin/forms';

vi.mock('next-auth/react', () => ({ signIn: vi.fn() }));

import { FieldError, FormError, inputAria } from './FormFeedback';

// createElement takes the children as arguments; the provider's props type wants them in the props.
const Provider = NextIntlClientProvider as ComponentType<{ locale: string; timeZone: string; messages: object }>;

const texts = (locale: 'de' | 'en', state: ActionState, field = 'username') => {
  const html = renderToStaticMarkup(
    createElement(
      Provider,
      { locale, timeZone: 'Europe/Zurich', messages: locale === 'de' ? de : en },
      createElement(FieldError, { state, field }),
      createElement(FormError, { state }),
    ),
  );
  return [...html.matchAll(/>([^<>]+)</g)].map((m) => m[1]);
};

const reserved: ActionState = { status: 'error', code: 'validation', fieldErrors: { username: 'usernameReserved' } };
const tooShort: ActionState = { status: 'error', code: 'validation', fieldErrors: { username: 'username' } };

describe('taken values (#248)', () => {
  it.each([
    ['username', 'usernameTaken', 'Dieser Benutzername ist vergeben. Bitte einen anderen wählen.', 'This username is taken. Choose another one.'],
    ['email', 'emailTaken', 'Diese E-Mail-Adresse gehört schon zu einem Konto.', 'This email address already belongs to an account.'],
    ['clientId', 'clientIdTaken', 'Diese Client-ID gibt es schon. Bitte eine andere wählen.', 'This client ID already exists. Choose another one.'],
    ['clientId', 'clientIdReserved', 'Diese Client-ID ist reserviert. Bitte eine andere wählen.', 'This client ID is reserved. Choose another one.'],
  ])('%s: %s shows its reason instead of the format rule', (field, key, textDe, textEn) => {
    const state: ActionState = { status: 'error', code: 'validation', fieldErrors: { [field]: key } };
    expect(texts('de', state, field)[0]).toBe(textDe);
    expect(texts('en', state, field)[0]).toBe(textEn);
    expect(inputAria(state, field)).toEqual({ 'aria-invalid': true, 'aria-describedby': `err-${field}` });
  });
});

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
