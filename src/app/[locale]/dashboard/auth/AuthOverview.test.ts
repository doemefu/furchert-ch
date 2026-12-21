// The auth overview must not link to paths that the Cloudflare Tunnel answers
// with 404 on the public issuer host (#127, doemefu/homelab#306).
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => createElement('a', { href }, children),
}));

import { AuthOverview } from './AuthOverview';

const ISSUER = 'https://auth.example.test';

describe('AuthOverview', () => {
  it('links only to the public discovery document on the issuer host', async () => {
    const out = renderToStaticMarkup(
      await AuthOverview({
        issuer: ISSUER,
        healthStatus: 'UP',
        users: { ok: true, data: { users: [], page: 0, size: 100, totalElements: 0 } },
        clients: { ok: true, data: [] },
        jwks: { ok: true, data: [] },
      }),
    );
    const issuerLinks = [...out.matchAll(/href="([^"]*)"/g)].map((m) => m[1]).filter((href) => href.startsWith(ISSUER));
    expect(issuerLinks).toEqual([`${ISSUER}/.well-known/openid-configuration`]);
  });
});
