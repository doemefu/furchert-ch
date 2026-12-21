'use client';

// Client island for the dashboard header's date/time string.
//
// SSR initial paint comes from DashboardShell, pinned to Europe/Zurich
// (so no-JS users and SEO output see Zurich-correct values).
// useSyncExternalStore renders that string on the server and during
// hydration, then re-formats the *same server instant* (`initialEpoch`)
// with the browser's local time zone, using the active page locale's
// language tag — only the timeZone changes, never the instant or the
// language, so there is no time jump and the format stays consistent with
// the surrounding UI. There is no state, so new props (DE↔EN switch, a
// fresh server render) take effect in the same render.
import { useSyncExternalStore, type CSSProperties } from 'react';
import type { Locale } from '@/i18n/routing';
import { formatDashboardDateTime } from './datetime';

const style: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-12)',
  color: 'var(--n-60)',
  letterSpacing: 0,
};

// The browser's time zone is read once per render; there is nothing to watch.
const noopSubscribe = () => () => {};

export function DateTimeStrip({
  initial,
  initialEpoch,
  locale,
}: {
  initial: string;
  initialEpoch: number;
  locale: Locale;
}) {
  const text = useSyncExternalStore(
    noopSubscribe,
    // No timeZone arg → formats in the browser's local zone.
    () => formatDashboardDateTime(locale, new Date(initialEpoch)),
    () => initial,
  );

  return <p style={style}>{text}</p>;
}
