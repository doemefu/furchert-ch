import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// Security response headers (#42). Applied via `next.config.js` `headers()`,
// not `src/proxy.ts`, because the intl proxy's matcher
// (`'/((?!api|_next|_vercel|.*\\..*).*)'`) deliberately excludes `/api/*` —
// exactly the routes that need this too (the OIDC callback, federated
// logout, health check). `next.config.js` headers apply at the framework
// level to every matched route (`source: '/:path*'`, including `/api/*`
// and `/_next/static/*`) and, per Next.js's documented execution order
// (`headers` runs in step 1, before Proxy in step 3), even to
// proxy-issued redirects such as the bare `/` → `/de` locale redirect.
//
// Full rationale for each directive — why `'unsafe-inline'` appears twice, the
// HSTS rollout, and the CSP browser check and rollback — lives in
// `CHANGELOG.md` and `DEPLOYMENT.md` § Security headers, not duplicated here,
// so there is one place to update when any of it changes.
// `src/securityHeaders.test.ts` pins the exact values.
//
// `form-action` lists the IdP origin as a literal: SignOutButton POSTs to
// /api/federated-logout, which redirects to the IdP's end-session endpoint,
// and Auth.js's built-in /api/auth/signin page POSTs a form that redirects to
// the IdP's authorize endpoint; browsers apply `form-action` to redirects. `headers()` is evaluated
// at `next build` (baked into the routes manifest), so the runtime
// `OIDC_ISSUER` cannot be used here.
async function headers() {
  // React uses `eval` for debugging information in development only (Next.js
  // CSP guide); `next build` runs with NODE_ENV=production.
  const devEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';
  return [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        {
          key: 'Content-Security-Policy',
          value: [
            "frame-ancestors 'none'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self' https://auth.furchert.ch",
            "default-src 'self'",
            `script-src 'self' 'unsafe-inline'${devEval}`,
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data:",
            "font-src 'self'",
            "connect-src 'self'",
          ].join('; '),
        },
      ],
    },
  ];
}

// Redirects run before the next-intl proxy and the filesystem, pass the query
// through and match case-insensitively (`src/redirects.test.ts` pins them).
async function redirects() {
  return [
    // Vanity URLs for print and talks. Temporary: the target moves after
    // Gate 0 (#145).
    // UTM per Q6 (spec 100, WA-2b #154): print material links the short URLs.
    // Next appends an incoming query; the tracker keeps the first value of a
    // duplicated key, so these values win.
    { source: '/ki', destination: '/de/automation?utm_source=print&utm_medium=shortlink&utm_campaign=ki', permanent: false },
    { source: '/bau', destination: '/de/automation?utm_source=print&utm_medium=shortlink&utm_campaign=bau', permanent: false },
    // The scan demo is retired (#143, #145).
    { source: '/:locale(de|en)/automation/scan', destination: '/:locale/automation', permanent: true },
    { source: '/automation/scan', destination: '/de/automation', permanent: true },
    // Removed project page (#160, #163): the project will not return.
    { source: '/:locale(de|en)/projects/aemtlifyer', destination: '/:locale/projects', permanent: true },
    { source: '/projects/aemtlifyer', destination: '/de/projects', permanent: true },
  ];
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone output for the container image (Phase 7 / Dockerfile).
  output: 'standalone',
  reactStrictMode: true,
  // No `X-Powered-By: Next.js` on responses (#42).
  poweredByHeader: false,
  // nodemailer is the first real runtime dependency; it is not in Next's
  // built-in server-external-packages allowlist, so without this it would
  // be bundled into the server build instead of traced into
  // .next/standalone/node_modules (#46).
  serverExternalPackages: ['nodemailer'],
  headers,
  redirects,
};

export default withNextIntl(nextConfig);
