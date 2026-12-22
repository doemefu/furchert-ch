# homelab-furchert-ch — Deployment

> Mirrors the `auth-service` deployment model.

## Model

- Container: multi-stage `Dockerfile`, Next.js standalone output, pinned base image.
- Registry: `ghcr.io/doemefu/furchert-ch:main-<UTC timestamp>` (built by GitHub Actions).
- Cluster: k3s, namespace `apps`, `replicas: 1` (do not raise — see "Replicas" below), resource requests+limits, liveness+readiness probes.
- Pod hardening (#78): runs as UID 1001 (`nextjs`) / GID 1001 (`nodejs`), `runAsNonRoot`, `seccompProfile: RuntimeDefault`, no privilege escalation, all capabilities dropped, read-only root filesystem — see "Pod hardening" below.
- GitOps: Flux CD via `../infrastructure/cluster/apps/furchert-ch/` (source, imagerepo, imagepolicy, imageupdate, sync, kustomization — copied from the auth-service set). Image tag is a Flux-managed setter.
- Ingress: Cloudflare Tunnel → `furchert.ch` → `furchert-ch.apps.svc.cluster.local` (see `../infrastructure/APPS.md` ingress pattern).

### Pod hardening (#78)

The only writable paths are two 64 Mi `emptyDir`s:

- `/app/.next/server/route-cache`: Next 16's on-disk route cache. `strace` on the standalone server showed it is the only path written at runtime. The build does not ship anything there; prerendered pages live in `.next/server/app`. The cache is bounded to known routes (≈ 3 MB after visiting every page). The `[locale]` layout and `projects/[slug]` set `dynamicParams = false`. Without it, every made-up slug (~180 KB; 200 requests → 37 MB) and every dotted first path segment such as `/a1.x/about` (which skips the intl proxy) was rendered on demand and cached, enough to hit the `sizeLimit` and get the pod evicted. 350 junk URLs across both patterns now add nothing. If the cache is unwritable, pages still render but each cache miss logs an `EACCES` stack.
- `/tmp`: for libraries that use `os.tmpdir()`.

If a future Next upgrade or a new dependency logs `EROFS`/`EACCES`, add an `emptyDir` for that path rather than dropping `readOnlyRootFilesystem`. Any new dynamic route must not cache unbounded params: set `dynamicParams = false` or keep it `force-dynamic`.

### Replicas (#83)

**Keep `replicas: 1`.** The contact-form rate limiter (`src/lib/contact/rateLimit.ts`) holds its state in process memory. With more than one replica each pod enforces its own independent limits, so a sender could get N× the intended quota (traffic is not sticky). Before raising `replicas`, move the limiter to a shared store (e.g. Redis) — tracked as a precondition, not a config change. The authadmin token-refresh cache (`src/lib/authadmin/accessToken.ts`) is also per-process, but that is only an optimisation and stays correct at any replica count. The same holds for the public homelab status cache (`src/lib/metrics/labStatus.ts`): with N replicas each pod refreshes on its own, so Prometheus sees N evaluations per window instead of one.

## Security headers (#42)

`next.config.mjs`'s `headers()` applies these to every route (`source: '/:path*'`, including `/api/*` and `/_next/static/*` — see the inline comment there for why `next.config.js`, not `src/proxy.ts`):

| Header | Value |
|--------|-------|
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Frame-Options` | `DENY` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (1 year, apex and every subdomain, no `preload` — see "HSTS rollout" below) |
| `Content-Security-Policy` | `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://auth.furchert.ch; default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'` |

`poweredByHeader: false` removes `X-Powered-By: Next.js`. `src/securityHeaders.test.ts`
pins these exact values; change the config, the test and this table together.

**Why `form-action` lists the IdP.** The sign-out button POSTs a form to
`/api/federated-logout`, which redirects to `https://auth.furchert.ch/connect/logout`
(then back to `https://furchert.ch`); browsers check `form-action` on the redirects
of a form submission, so `'self'` alone would block sign-out. The origin is a literal
because `headers()` is evaluated at `next build`, not at runtime — if the IdP origin
(`OIDC_ISSUER`) ever changes, change it here too (`src/securityHeaders.test.ts`
checks it against `k8s/deployment.yaml`). The dashboard's sign-in buttons use
`signIn()` (`fetch` + `window.location`), which `form-action` does not govern, but
Auth.js's built-in `/api/auth/signin` page (the fallback `signIn()` can land on)
POSTs a form that is redirected to the IdP — it needs the IdP origin too. Admin
forms whose action is a client closure are intercepted by React before hydration
and replayed afterwards, so `form-action` never sees them.

**HSTS rollout.** This domain never sent `Strict-Transport-Security` before #51 (neither app nor Cloudflare edge). It started at `max-age=86400` (1 day, 2026-09-04) and was raised to `max-age=31536000` (1 year) on 2026-11-03 after two months without HTTPS-access problems (#42), apex only. Since #200 the value adds `includeSubDomains` (still no `preload`): a browser that has visited the apex refuses plain HTTP for every `*.furchert.ch` name for a year, whether or not it has visited that name.

- **Pre-check (owner, before this change is deployed).** List every DNS record of the zone in the Cloudflare dashboard and confirm that each name is proxied and served over HTTPS only: no DNS-only record pointing at a home or LAN address, no mail or autoconfig host serving HTTP, and no router or split-horizon override that maps a `*.furchert.ch` name to a LAN `http://` service (Home Assistant, for example, is reached by node IP, not by a `furchert.ch` name). The apex header alone pins every subdomain for apex visitors, so this check comes before the app change, not only before the zone setting below. Two-level names such as `x.club.furchert.ch` already fail TLS under Universal SSL, so HSTS breaks nothing new there.
- **Order.** (A) this app header first; (B) the Cloudflare zone setting (SSL/TLS → Edge Certificates → HSTS: 12 months, include subdomains, no preload) only after A is live.
- **More than one STS line is fine if the values agree.** Once B is on, the edge may emit its own header next to the app's on the apex (whether Cloudflare replaces or appends an origin header is not documented), and auth-service very likely already sends Spring Security's default `max-age=31536000 ; includeSubDomains` on `auth.furchert.ch`. Browsers use the first header, so accept one line or several semantically identical lines (one year, `includeSubDomains`, no `preload`), and record which layer emits on which host. Two lines with different values are a defect.
- **Rollback.** Every STS header a returning browser receives replaces its stored policy, including the `includeSubDomains` flag. So the lever is the apex header, not the zone setting: first revert the app header to `max-age=31536000` without `includeSubDomains` (or serve `max-age=0` to drop the policy entirely), then turn B off. Turning B off alone stops the edge header but leaves the subdomain pin cached in every browser that already received it, for up to a year; only visitors who never return keep the old window either way.

**CSP enforcement (#42).** Since 2026-12-22 the whole policy is enforced as one header; `frame-ancestors`, `object-src`, `base-uri` and `form-action` already were since 2026-11-03. Scripts, styles, images, fonts and connections are limited to the site's own origin (plus `data:` for images).
- **`'unsafe-inline'` stays** in `script-src` and `style-src` (owner decision, 2026-12-22): Next.js puts inline scripts into every page and the components use inline `style` attributes. Nonces would force every page into dynamic rendering, so they are planned as a separate step for `/dashboard` only.
- **`'unsafe-eval'` is added by `next dev` only**, because React uses `eval` there for debugging information (Next.js guide "Content Security Policy"). `headers()` is evaluated at `next build` with `NODE_ENV=production`; the CI job `image` checks the header of the built container.
- **No Report-Only policy next to it.** There is no report collector, and a stricter one would log one console error per inline script on every page.
- **What the pages load** (source and live HTML, JS and CSS checked 2026-12-22): Next.js chunks, self-hosted fonts, the site's own `/api/*` and Server Action requests, and one `data:` SVG background on the sign-in gate. No browser code opens a WebSocket or calls another `furchert.ch` service. Cloudflare injects no analytics beacon; its same-origin `/cdn-cgi/` scripts are covered by `'self'`. Turning on Cloudflare Web Analytics needs `*.cloudflareinsights.com` here first.
- **One known message:** Auth.js's built-in `/api/auth/signin` page asks for a provider logo on `authjs.dev` that does not exist (404). The policy blocks that request; the sign-in button works without it.

*Browser check after a change to the policy.* There are no browser tests in CI, so use Chrome with the DevTools console open ("Preserve log" on) and look for `violates the following Content Security Policy directive`:
1. Public pages in DE and EN with a hard reload, one client-side navigation, the live status on `/projects/homelab`, the contact form, a page that does not exist (styled 404), and the consent bar: after Allow, a request to `/api/v` goes out at once.
2. Signed out: `/dashboard` (dotted background visible), then sign in through `auth.furchert.ch`.
3. Signed in as ADMIN: overview, network, services, auth, devices, analytics, and one edit dialog (user or schedule; close it without saving); user names and e-mail addresses are readable.
4. Sign out: the browser goes through `auth.furchert.ch` and lands on the home page.

*Rollback.* The header is baked in at build time, so there is no runtime switch. Fastest, without a deployment: a Cloudflare Response Header Transform Rule for hostname `furchert.ch`, "Set static", header `Content-Security-Policy`, value `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://auth.furchert.ch` (the policy before this change). Then revert the PR, wait for the rollout and delete the rule.

Cloudflare **Email Address Obfuscation** is on for this zone (#125): it rewrites addresses in the HTML and injects the same-origin `/cdn-cgi/scripts/…/email-decode.min.js`, which restores them. It never reached the RSC payload, which carried the plain address, so since #147 the public pages render the owner's contact address only in the browser (`ContactEmail`, `src/data/contact-email.ts`; without JavaScript a neutral "E-Mail" link to the contact page, which spells no address); `src/contactEmailGuard.test.ts` keeps the literal out of `src/` and `public/` and the helpers out of server components, and a CI step after `pnpm build` fails if the address appears in `.next/server` or `.next/static`. The dashboard still server-renders user addresses (admin user list, signed-in name); those leaf elements tolerate the rewrite during hydration (`suppressHydrationWarning`). If `script-src` moves to nonces or `'strict-dynamic'`, that injected script carries no nonce and would be blocked, leaving dashboard visitors with "[email protected]" — turn the obfuscation off first (it protects nothing there: the RSC payload carries those addresses in plain text).

## Federated logout — id_token exposure (#79)

`POST /api/federated-logout` redirects the browser to auth-service's `/connect/logout?id_token_hint=<id_token>&post_logout_redirect_uri=…`. The id_token is never in a response body, a cookie or the client bundle, but it **is** in that redirect URL, so for one hop it is visible in the address bar, the browser history and auth-service's (and Cloudflare's) request logs.

**Accepted window: at most 30 minutes after sign-in.**
- The hint is the id_token stored on the session JWT at sign-in (`auth.config.ts`). Token refreshes do not replace it.
- Spring Authorization Server (7.1.1, used by auth-service) issues id_tokens with `exp = iat + 30 min`. This is hard-coded in its `JwtGenerator`, `TokenSettings` has no id-token TTL, and auth-service's token customizer does not override `exp`. If it ever does, update this section.
- A logout more than 30 minutes after sign-in, the normal case for a 7-day session, therefore exposes an **expired** token. Resource servers reject it, but auth-service still accepts it as a logout hint:
  - SAS's logout provider finds the authorization by token value and does not check expiry.
  - Once that row is purged, auth-service's fallback handler accepts any hint carrying a valid signature.

**Invariant & prerequisites (#199).** The accepted window above is only safe because of one fleet-wide invariant: **an ID token is a valid bearer token nowhere in the fleet; its only sanctioned use is `id_token_hint` at `/connect/logout`.** An unexpired id_token is a JWT signed by auth-service's key and carries the `role` claim, so any resource server (RS) that validated bearers by signature and expiry alone would accept it like an access token. Each RS that trusts auth-service's JWKS enforces the invariant itself:
- **auth-service** `/api/v1/**`: rejects tokens carrying an `azp` claim (ID tokens) with 401 (`IdTokenRejectingValidator`, doemefu/homelab-auth-service#117).
- **device-service**: validates `iss` and rejects tokens carrying an `azp` claim with 401, on REST and on WebSocket CONNECT (doemefu/homelab-device-service#115; guard test `DeviceAuthorizationTest.idToken_isUnauthorized`). It also requires its own audience `https://device.furchert.ch` (doemefu/homelab-device-service#157), which no ID token carries.
- **data-service**: its JWT decoder rejects tokens carrying an `azp` claim with 401 (doemefu/homelab-data-service#77) and requires its own audience `https://data.furchert.ch` (doemefu/homelab-data-service#92), which no ID token carries; access then needs the `SCOPE_*` authority and no role.
- **mcp-hub**: accepts only `typ: at+jwt` tokens with its own audience and its own `client_id`; an ID token fails the type check with 401.
- **club-mcp** (club assistant, deployed by the platform repo; source in the club assistant repo, `club_mcp/auth.py`): the same `typ`, audience and `client_id` gates as mcp-hub.

A new or changed RS decoder must keep this invariant (and ship a test for it) before its API is exposed; if one ever cannot, this logout path is the reason to escalate. Which access token is valid at which service is defined in homelab `docs/054-access-token-audiences.md`. With the invariant in place, a leaked id_token is only ever good as a logout hint. The long-term direction remains Back-Channel Logout (`sid`-based), which keeps tokens out of logout URLs entirely; revisit it once Spring Authorization Server ships it.

**Rejected alternative.** POST the hint to `/connect/logout` from an auto-submitting form. This keeps the token out of URLs and logs, but it still ships the token to the browser in the page body. It also needs an inline script and would require `form-action` to allow `auth.furchert.ch` once the CSP is enforced. Revisit it if the invariant above ever stops holding.

## Required secrets / env (provisioned by the user via SOPS — never in git)

k8s secret `furchert-ch-secrets` in the `apps` namespace (values user-provisioned
via SOPS; created by `infrastructure/infra/playbooks/59_app_services.yml`). The
deployment maps each secret key to an env var via `secretKeyRef`:

| Secret key | Env var | Purpose |
|-----------|---------|---------|
| `auth-secret` | `AUTH_SECRET` | Auth.js v5 session encryption (`openssl rand -base64 33`; SOPS var `furchert_ch_auth_secret`) |
| `oidc-client-secret` | `OIDC_CLIENT_SECRET` | `furchert-ch` OIDC client secret, **plaintext** (no `{noop}` prefix). The playbook sets it from the same SOPS var (`auth_service_furchert_ch_client_secret`) that auth-service stores `{noop}`-prefixed, so the two match by construction. |
| `smtp-user` | `SMTP_USER` | iCloud SMTP login (SOPS var `furchert_ch_smtp_user`, #115): the **full primary iCloud Mail address** (name@icloud.com / @me.com / @mac.com), **not the short mail name mcp-hub uses** for its `icloud-username`, and **not a non-iCloud Apple Account address** (e.g. a Gmail or university address — iCloud answers `550 5.1.1 Mailbox does not exist`) |
| `smtp-password` | `SMTP_PASSWORD` | Dedicated iCloud app-specific password labelled "furchert-ch contact SMTP" (contact-form SMTP; SOPS var `furchert_ch_smtp_password`; created at account.apple.com → Sign-In and Security → App-Specific Passwords; never shared with mcp-hub, so it can be revoked alone) |

Plain env (non-secret): `OIDC_CLIENT_ID=furchert-ch`; `OIDC_ISSUER`
(bare issuer base URL, **no trailing slash**; defaults to
`https://auth.furchert.ch`); cluster-internal upstream URLs for auth-service (`AUTH_SERVICE_URL`, #44, see
below) / device-service (`DEVICE_SERVICE_URL`, #45, see below); `PROMETHEUS_URL` — base URL of
`kube-prometheus-stack-prometheus` (issue #17), read server-side only for the
`/dashboard` live cluster/app metrics and the ADMIN-only
`/dashboard/services` page (#47; no additional env, secret or manifest change). Defaults to
`http://kube-prometheus-stack-prometheus.monitoring.svc.cluster.local:9090`
if unset — set explicitly in `k8s/deployment.yaml` anyway (explicit over
implicit). Optional by design: an unreachable/unset Prometheus degrades the
dashboard to an honest fallback instead of failing the build or the request.
For local dev, port-forward it first:
`kubectl -n monitoring port-forward svc/kube-prometheus-stack-prometheus 19090:9090`,
then set `PROMETHEUS_URL=http://localhost:19090` in `.env.local`. Left unset
in dev, the dashboard skips the fetch immediately (no 2.5 s stall on an
unreachable cluster-internal FQDN). `SMTP_HOST` (`smtp.mail.me.com`),
`SMTP_PORT` (`587`), `CONTACT_FROM` and `CONTACT_TO` (both default to
`SMTP_USER`, set explicitly to `info@furchert.ch` so the private login never
shows as From/To; `SMTP_USER` itself comes from the Secret) — the contact
form's outbound SMTP delivery (#46, iCloud since #115), see `INTERFACES.md` §3. `DATA_SERVICE_URL`
(`http://data-service.apps.svc.cluster.local:8082`) and `DATA_SERVICE_TOKEN_URL`
(`http://auth-service.apps.svc.cluster.local:8080/oauth2/token`) — the
`/dashboard/network` read API and the token endpoint for its client-credentials
grant (NM-1, #61; `INTERFACES.md` §2 "data-service"). Both default to these
values if unset and are set explicitly in `k8s/deployment.yaml`. The grant
reuses `OIDC_CLIENT_ID`/`OIDC_CLIENT_SECRET` — **no new secret**. Left unset in
dev, the page skips every call and shows a "not configured" state.
`AUTH_SERVICE_URL` (`http://auth-service.apps.svc.cluster.local:8080`) — the
auth-service admin REST API behind `/dashboard/auth` (#44; `INTERFACES.md` §2
"auth-service"). Defaults to this value if unset and is set explicitly in
`k8s/deployment.yaml`. Calls carry the signed-in admin's own access token; the
refresh grant reuses `OIDC_CLIENT_ID`/`OIDC_CLIENT_SECRET` — **no new secret**.
Left unset in dev, the page shows a "not configured" state.
`DEVICE_SERVICE_URL` (`http://device-service.apps.svc.cluster.local:8081`) — the
device-service REST API behind `/dashboard/devices` (#45; `INTERFACES.md` §2
"device-service"). Defaults to this value if unset and is set explicitly in
`k8s/deployment.yaml`. Calls carry the same admin access token as
`/dashboard/auth` — **no new secret**. Left unset in dev, the page shows a
"not configured" state.

**`/dashboard/auth` rollout (#44):** the user list needs
doemefu/homelab-auth-service#115 (`GET /api/v1/users`); until it is live the
Users tab shows "not available yet" (everything else works). After the first
deploy, each admin signs in again once — sessions from before #44 carry no
access token, and the page says so instead of failing.

**`/dashboard/network` rollout order (NM-1):** homelab#116 (data-service
secret keys via `59_app_services.yml`) → homelab-data-service#14 (collectors +
inbound read API) → this repo's #61. Merging this repo earlier is safe but
shows only the collector status strip and "unavailable"/HTTP-error states for
the inbound sections until data-service#14 is live. The logins section (NM-4,
#64) needs data-service's NM-4 read API (homelab-data-service#17) plus
auth-service's login-event outbox; until then it shows "not yet available" or
"no login data yet".

**Set `AUTH_URL=https://furchert.ch` in production:**
Auth.js infers it for callbacks behind the tunnel when `trustHost` is set, but
the federated-logout route uses it to build `post_logout_redirect_uri`. If
unset, it falls back to the request origin, which behind Cloudflare Tunnel →
Traefik can resolve to an internal origin that the IdP rejects (it must match a
registered `post-logout-redirect-uris` value, i.e. `https://furchert.ch`).

> **Auth.js v5 env names** — use `AUTH_SECRET` (not the v4 `NEXTAUTH_SECRET`)
> and `AUTH_URL` (not `NEXTAUTH_URL`). Local dev: copy `.env.local.example` →
> `.env.local` (gitignored).

**Session `maxAge` must stay in sync with auth-service (#30):**
`src/auth.config.ts`'s `session.maxAge` (7 days, hardcoded) is hand-synced
with auth-service's `app.jwt.refresh-token-expiry`
(`auth-service/src/main/resources/application.yaml`, `604800000` ms). If you
change one when deploying a release, change the other in the same release —
see `INTERFACES.md` §1.

### Cross-repo prerequisite — register the `furchert-ch` client in `../auth-service`

Apply in the **auth-service** repo (its own workflow; you commit it there) and
provision the secret via SOPS. furchert-ch never edits secret/age/`.sops.*` files.

1. `src/main/resources/application.yaml` → the `furchert-ch` entry in `app.oidc.clients`
   (current state since auth-service V6, PR #95, 2026-09-23):
   ```yaml
         - client-id: furchert-ch
           client-secret: "${FURCHERT_CH_CLIENT_SECRET}"
           grant-types: [ authorization_code, refresh_token, client_credentials ]
           redirect-uris:
             - https://furchert.ch/api/auth/callback/furchert-ch
             - http://localhost:3000/api/auth/callback/furchert-ch
           post-logout-redirect-uris:
             - https://furchert.ch
             - http://localhost:3000
           scopes: [ openid, profile, email, "netmon:read" ]
   ```
   The browser login still requests only `openid profile email` (Authorization
   Code + PKCE). `client_credentials` with `netmon:read` is used **server-side
   only**, for the data-service read API behind `/dashboard/network`
   (`infrastructure/docs/060-network-monitoring.md` §7.5; `INTERFACES.md` §2).
   Do **not** add device-service's `clients:admin` scope. On an existing
   database the YAML is bootstrap-only — auth-service's Flyway migration V6
   applied the grant and scope in production (see step 3).
2. `k8s/deployment.yaml` → env from `secretKeyRef`:
   ```yaml
         - name: FURCHERT_CH_CLIENT_SECRET
           valueFrom:
             secretKeyRef:
               name: homelab-auth-secrets
               key: furchert-ch-client-secret   # value = {noop}<plaintext> via SOPS
   ```
3. **Seed the client (auth-service INTERFACES §6).** Registered clients are
   JDBC-backed and `application.yaml` is bootstrap-only — `StaticClientSeeder`
   **skips clients that already exist**, so on an already-running auth-service the
   YAML alone will NOT seed `furchert-ch`. Insert it via `psql` (or re-seed a fresh
   DB) per `../auth-service/INTERFACES.md §6`. The plaintext `OIDC_CLIENT_SECRET`
   used by this app must match the `{noop}`-prefixed value stored for the client.

### Contact-form SMTP secret — rollout order (#46, #115)

The infrastructure PR that adds `smtp-password` (#46) and `smtp-user` (#115,
doemefu/homelab#256 for issue homelab#255) to `furchert-ch-secrets` (via
`59_app_services.yml`) must be **merged and the playbook run before** this
repo's `k8s/deployment.yaml` change (which references that secret key) is
applied. Applying this repo's manifest first makes the pod enter
`CreateContainerConfigError`, referencing the missing key (`smtp-user` for #115).

**Do not merge the #115 PR before doemefu/homelab#256 is merged and
`59_app_services.yml` has been run; verify with the key check first.**

**Pre-merge check** (operator, after running the playbook):
```bash
kubectl -n apps describe secret furchert-ch-secrets
```
Expect the key `smtp-user` listed under Data with a non-zero byte count. This
only proves the key exists — it never prints the value.

**Post-merge check:**
```bash
kubectl -n apps rollout status deploy/furchert-ch
```
Expect it to complete. Flux's `Kustomization` (`prune: true`, no `wait`/
`healthChecks` configured) reports `Ready` as soon as it successfully
*applies* the manifest — even if the resulting pod is stuck in
`CreateContainerConfigError`. So `flux get kustomizations` showing `Ready` is
**not** sufficient evidence of a healthy rollout; always also check
`kubectl -n apps get pods -l app=furchert-ch` and the rollout-status command
above.

**Harmless intermediate state:** Flux may apply the new manifest before the
new image (with `CONTACT_FROM` support) has rolled out via image automation.
The old image ignores `CONTACT_FROM` and sends with `From` = `SMTP_USER` (the
primary iCloud address) until the new image arrives — delivery works, only the
From address differs briefly; this is expected and not an error. Since
`replicas: 1` with the default `RollingUpdate` strategy (`maxUnavailable: 0`),
the old pod keeps serving traffic throughout.

## Web analytics: collect route, forward queue, kill switch (#154)

Spec `../docs/100-web-analytics.md` (canonical in `../infrastructure/docs/`), Epic doemefu/homelab#348. The browser side is live since the WA-6 go-live (#158, 2026-11-09; `ANALYTICS_UI_ENABLED = true` in code), and the **enquiry count** has been live since #154: every successful contact submission without a session cookie forwards one id-free `enquiry` event. **Rollback (#158 plan):** set `ANALYTICS_COLLECT_ENABLED: "false"` in `k8s/deployment.yaml` first (stops collecting and the enquiry count, withdrawal keeps working, the privacy text stays true); set the flag back to `false` only when the consent bar itself is broken, with an owner purge-or-fix decision on #158; never revert the privacy text.

- **Rollout order:** data-service WA-1 (`POST /api/webanalytics/events`, doemefu/homelab-data-service#53) must be live first, and auth-service must grant the `furchert-ch` client the scope `analytics:write` (WA-0). Otherwise forwarding fails: events are retried, then dropped after 60 min, and one `[analytics] forward summary` line a minute shows the failures.
- **Env:** `ANALYTICS_COLLECT_ENABLED` (plain, `"true"` in `k8s/deployment.yaml`). Forwarding reuses `DATA_SERVICE_URL`, `DATA_SERVICE_TOKEN_URL` and `OIDC_CLIENT_ID`/`OIDC_CLIENT_SECRET`; no new secret.
- **Kill switch:** set `ANALYTICS_COLLECT_ENABLED` to `"false"` in `k8s/deployment.yaml` (a PR the owner merges; Flux applies it), or, with the owner's go, suspend the Flux kustomization and edit the Deployment. It stops `/api/v`, the goal and the enquiry count; `POST /api/v/forget` keeps working. Restart: `kubectl -n apps delete pod -l app=furchert-ch` (never `rollout restart`).
- **Delivery is at-most-once:** the forward queue lives in memory (2 000 events). A pod restart or a data-service outage longer than 60 min loses queued events; on SIGTERM one last flush is started but may not finish. Accepted by the spec (§1.4).
- **Logs:** at most one `[analytics] forward summary: …` line a minute with counts only (sent, accepted, duplicates, rejected, dropped400/401/403, failures, circuit). A `dropped403` count means the token lacks `analytics:write`. A token without data-service's audience is answered 401 and shows as `dropped401`; check that auth-service is not behind doemefu/homelab-auth-service#199.
- **Rollback:** revert the PR, or use the kill switch.

## Search engines and AI crawlers (#134)

- **robots.txt is two layers.** Cloudflare's managed robots.txt (Bot
  Preference Sync, set in the Cloudflare dashboard) is prepended to the app's
  `/robots.txt`. It disallows known AI-training crawlers and states its own
  Content-Signal line (for example `search=yes,ai-train=no,use=reference`; Cloudflare
  maintains it). The app adds its own rules and
  `Content-Signal: search=yes, ai-input=yes, ai-train=no`, because the managed
  block never sets `ai-input`. Keep the managed robots.txt on: without it the
  training-crawler disallows are gone.
- **HTTP → HTTPS** is a Cloudflare zone setting (SSL/TLS → Edge Certificates →
  Always Use HTTPS), not an app setting. Verify: `curl -sI http://furchert.ch/de`
  answers with a 301 to `https://`.
- **After a deploy that changes SEO metadata:**

```bash
curl -s https://furchert.ch/robots.txt | grep -i '^content-signal:'   # managed line + the app's ai-input line
curl -s https://furchert.ch/sitemap.xml | grep -c '<lastmod>'      # one per public page
curl -sI https://furchert.ch/llms.txt | head -1                    # 200
curl -sI https://furchert.ch/de/about | grep -i '^link:' | grep -ci hreflang   # 0
```

### Redirects (#145)

- `/ki` and `/bau` redirect to `/de/automation?utm_source=print&utm_medium=shortlink&utm_campaign=ki` (or `…=bau`) with 307 (UTM since #154, spec 100 Q6). An incoming query is appended by Next; the tracker keeps the first value of a duplicated UTM key, so these win. Temporary: the target moves after Gate 0, and these URLs are printed on flyers. The Cloudflare "Always Use HTTPS" owner step above must be done before `/ki` or `/bau` are printed.
- `/automation/scan` redirects to `/de/automation` with 308.
- `/{de,en}/automation/scan` redirects to the same locale's `/automation` with 308.
- `/projects/aemtlifyer` redirects to `/de/projects`, and `/{de,en}/projects/aemtlifyer` to the same locale's `/projects`, with 308 (project removed, #160, #163).
- Redirects run before the next-intl proxy, match case-insensitively and pass the query string through.
- A 308 is cached by browsers, so never reuse `/automation/scan` or `/projects/aemtlifyer`. Change `next.config.mjs` and `src/redirects.test.ts` together.
- Verify after deploy:

```bash
curl -sI https://furchert.ch/ki | grep -iE '^(HTTP|location)'                  # 307, /de/automation?utm_source=print&utm_medium=shortlink&utm_campaign=ki
curl -sI https://furchert.ch/bau | grep -iE '^(HTTP|location)'                 # 307, …&utm_campaign=bau
curl -sI https://furchert.ch/automation/scan | grep -iE '^(HTTP|location)'     # 308, /de/automation
curl -sI https://furchert.ch/en/automation/scan | grep -iE '^(HTTP|location)'  # 308, /en/automation
curl -sI https://furchert.ch/de/projects/aemtlifyer | grep -iE '^(HTTP|location)'  # 308, /de/projects
curl -sI https://furchert.ch/en/projects/aemtlifyer | grep -iE '^(HTTP|location)'  # 308, /en/projects
curl -sI https://furchert.ch/projects/aemtlifyer | grep -iE '^(HTTP|location)'     # 308, /de/projects
```

## Validation

```bash
pnpm test
docker build -t furchert-ch .
kubectl apply --dry-run=client -k k8s/
```

## Deploy procedure (GitOps — Flux)

The image is built by CI and rolled out by Flux; there is no manual `kubectl apply`.

1. **Build (automatic).** Push to `main` → `.github/workflows/build.yml` runs
   `verify` (lint/typecheck/test/build; also fixes the `main-<UTC ts>` timestamp for
   the run), then builds each platform natively in parallel — `linux/amd64` on
   `ubuntu-24.04`, `linux/arm64` on `ubuntu-24.04-arm` (no QEMU) — pushing each
   image by digest only. A final `merge` job creates the multi-arch manifest
   list and pushes `ghcr.io/doemefu/furchert-ch:main-<UTC ts>` (+ a `sha` tag)
   only after both platform builds succeeded, then asserts the list contains
   both `linux/amd64` and `linux/arm64` (#48).
   The node base image is `node:<tag>@sha256:<digest>` from Docker Hub (tag and
   digest bumped by Dependabot's `docker` ecosystem; bump `node-version` in
   `ci.yml`/`build.yml` and `.nvmrc` with it). The build job's BuildKit builder pulls
   docker.io content through Google's Docker Hub mirror `mirror.gcr.io` and
   falls back to docker.io (`buildkitd-config-inline` in `build.yml`; #118) —
   anonymous ECR Public and Docker Hub pulls from shared runners hit `429`.
   PRs build and smoke-test the amd64 image with the same mirror (`ci.yml`
   job `image`, never pushed).
   A push whose commits since the last successful push run change only root `*.md`
   files, `docs/`, `.claude/`, `k8s/`, `LICENSE`, issue templates, `dependabot.yml`
   or the CI and CodeQL workflows runs `verify` but builds no image, so nothing
   restarts (job `changes`, `.github/scripts/image_build_needed.py`, #245). To
   force a build, start a new run on `main`: `gh workflow run build.yml --ref main`.
   Do not re-run an old run: it ships its old code under the newest tag, and a
   later docs-only push does not repair that.
   The `build` and `merge` jobs push only for a `push` event or a manual run on
   `refs/heads/main` (job-level guard). Every action is pinned by full commit SHA
   (`ci.yml` job `pin-check` fails on anything else; Dependabot bumps actions
   only after a 7-day cooldown), and every `setup-buildx-action` step runs a
   BuildKit image pinned by tag + digest (`driver-opts`), which Dependabot does
   not track — bump tag and digest together by hand in `build.yml` and `ci.yml`.
2. **Image automation (automatic).** Flux `ImageRepository`/`ImagePolicy`
   (`infrastructure/cluster/apps/furchert-ch/`) pick the newest `main-<ts>` tag and
   `ImageUpdateAutomation` writes it back into `k8s/deployment.yaml` on `main`.
3. **Sync (automatic).** The Flux `Kustomization` applies `./k8s` to the `apps`
   namespace; the rollout becomes Ready once `/api/health` passes the probes.

### One-time bring-up (user actions — outside this repo)

1. **auth-service OIDC client** — already registered (`application.yaml`); no change.
2. **Secrets (SOPS → cluster):** add `furchert_ch_auth_secret`
   (`openssl rand -base64 33`) to `all.sops.yml`
   (`auth_service_furchert_ch_client_secret` already exists), then
   `ansible-playbook infra/playbooks/59_app_services.yml` to create
   `furchert-ch-secrets`.
3. **Flux deploy key:** provision the `furchert-ch-flux-auth` secret (read access to
   `doemefu/furchert-ch`) in `flux-system`.
4. **GHCR package:** after the first `main` push, make the `furchert-ch` package
   public (or uncomment `secretRef: ghcr-auth` in the infra `imagerepo.yaml`),
   otherwise Flux cannot scan tags.
5. **Tunnel + DNS:** `ansible-playbook infra/playbooks/40_platform.yml` to publish
   the `furchert.ch` apex tunnel route; create the proxied `furchert` (+ `www`)
   CNAMEs and a Cloudflare Redirect Rule `www.furchert.ch → 301 https://furchert.ch`.

### Verify

```bash
flux get image repository furchert-ch        # newest main-<ts> detected
kubectl -n apps get deploy furchert-ch        # READY 1/1
kubectl -n apps logs deploy/furchert-ch       # no startup errors
curl -fsS https://furchert.ch/api/health      # {"status":"ok"}
curl -I https://www.furchert.ch               # 301 → https://furchert.ch
```

Then smoke `/dashboard`: OIDC login at auth.furchert.ch round-trips; logout
redirects to the apex, and reloading `/dashboard` immediately afterward
prompts for sign-in again — confirming the session cookie was actually
cleared, not just that the redirect fired (a redirect-only check would have
passed the pre-#30 `__Secure-` cookie bug below while leaving the user
signed in).

Then smoke `/dashboard/auth` as an ADMIN: the health pill shows UP; the Device
clients and JWKS tabs load; the Users tab loads (or shows "not available yet"
until doemefu/homelab-auth-service#115 is live); a USER account sees "no
access".

Then smoke `/dashboard/devices` as an ADMIN: the health pill shows UP; the
Devices tab lists the devices with their last known state (control stays locked
while no device reports); on the Schedules tab create a test schedule with a
far-future custom expression such as `0 0 3 1 1 *` (every schedule is sent to
all terrariums when it fires), check that the saved message shows device-service's
next run (1 January, 04:00 Zurich time), switch it inactive and back, then
delete it. A USER account sees "no access".

**Security headers (#42) — verify after this milestone's first deploy:**

```bash
curl -sI https://furchert.ch                  # bare `/` — proxy locale redirect; should carry the headers too
curl -sI https://furchert.ch/de               # rendered page — all 6 headers from "Security headers" above
curl -sI https://furchert.ch/api/health       # API route — all 6 headers (the case that justified next.config.js over proxy.ts)
curl -sI https://furchert.ch/de | grep -i strict-transport-security    # every line: max-age=31536000; includeSubDomains (an identical second line from the edge is fine)
curl -sI https://auth.furchert.ch/.well-known/openid-configuration | grep -i strict-transport-security   # informational, not a gate: auth-service's own header, if any (record it)
curl -sI https://furchert.ch/de | grep -ci x-powered-by                # 0
```

If any of the three is missing headers, see Troubleshooting below.

### Troubleshooting

- **`/dashboard/auth` always says "sign in again"** — the session predates #44
  (sign out and in once), or the server-side refresh fails: check
  `kubectl -n apps logs deploy/furchert-ch | grep '\[authadmin\]'` for
  `token refresh failed: HTTP <status>|unreachable`. Typical causes: the
  `refresh_token` grant missing on the `furchert-ch` client, a mismatched
  `oidc-client-secret`, or a purged authorization (7-day TTL, `INTERFACES.md` §1).
- **`/dashboard/auth` Users tab "not available yet"** — auth-service lacks
  `GET /api/v1/users` (doemefu/homelab-auth-service#115).
- **`/dashboard/auth` "auth-service unavailable"** — `AUTH_SERVICE_URL` is wrong
  or auth-service is down; check the `[authadmin] <endpoint>: unreachable|HTTP 5xx`
  log lines and `kubectl -n apps get svc auth-service`.
- **`/dashboard/devices` says "sign in again" right after signing in** —
  device-service rejects the furchert-ch access token. Check
  `kubectl -n apps logs deploy/furchert-ch | grep '\[deviceadmin\]'` for
  `HTTP 401`. device-service requires its own audience
  (doemefu/homelab-device-service#157), which auth-service issues since
  doemefu/homelab-auth-service#199. While device-service#157 and
  doemefu/homelab-data-service#92 are live, auth-service must not go back behind
  #199; doemefu/homelab-auth-service#203 can be reverted at any time (homelab
  `docs/054-access-token-audiences.md` §4).
- **`/dashboard/devices` "device-service unavailable"** — `DEVICE_SERVICE_URL`
  is wrong or device-service is down; check the
  `[deviceadmin] <endpoint>: unreachable|HTTP 5xx` log lines and
  `kubectl -n apps get svc device-service`.
- **Pod CrashLoopBackOff on boot, `[auth] required env var … missing`** — a
  `furchert-ch-secrets` key is absent; re-run `59_app_services.yml`.
- **Login fails with `invalid_client` / redirect mismatch** — `oidc-client-secret`
  plaintext ≠ the auth-service `{noop}` value, or the redirect URI is not the apex.
  Both derive from the same SOPS var, so re-check the secret was applied on both sides.
- **New image never rolls out** — GHCR package is private (Flux can't scan) or the
  CI tag doesn't match `^main-[0-9]{8}T[0-9]{6}$`; check `flux get image policy furchert-ch`.
- **`www` not redirecting** — the tunnel routes the apex only; `www` needs the
  Cloudflare Redirect Rule (step 5).
- **Logout redirects to `/` but the user is still signed in (production
  only)** — historical bug, fixed in #30: the session-cookie deletion in
  `/api/federated-logout` was missing the `secure` attribute on the
  `__Secure-`-prefixed cookie name. Per the cookie-prefix rule (RFC 6265bis
  §4.1.3), browsers silently reject a `Set-Cookie` deletion without it, so
  the original cookie stayed valid. Fixed via the shared
  `clearSessionCookies()` helper (`src/app/api/federated-logout/route.ts`),
  which derives `secure` from `secureCookie`/`NODE_ENV`. If this regresses,
  check that both call sites still pass the correct `secure` value to that
  helper.
- **`EAUTH` / `535` in the `[contact] delivery failed` log line** — the
  app-specific password is wrong or revoked, or `smtp-user` is not the full
  primary iCloud Mail address (the short mail name does not work; a non-iCloud
  Apple Account address fails with `550 5.1.1 Mailbox does not exist`). Fix the
  matching variable (`furchert_ch_smtp_password` with a new app-specific
  password, or `furchert_ch_smtp_user`), run playbook 59, then
  `kubectl -n apps delete pod -l app=furchert-ch` (env is read at start; a
  Secret change does not restart the pod). Note: changing the Apple Account
  password revokes **all** app-specific passwords, which also breaks mcp-hub
  (`auth_expired`) and the contact form (EAUTH).
- **Sender rejection (5xx) on send** — `CONTACT_FROM` (`info@furchert.ch`) must
  be an address of the same iCloud account (Settings → Custom Email Domain).
  Rollback: delete the `CONTACT_FROM` env entry in `k8s/deployment.yaml`
  (manifest only, no image build); `From` then falls back to the primary
  iCloud address.
- **`ETIMEDOUT` / `ECONNECTION`** — outbound TCP 587 from the cluster is
  blocked (confirmed open as of 2026-09-13's egress probe, but re-verify if
  the ISP or ingress changes); check egress to `smtp.mail.me.com:587` before
  assuming a code regression. Apple documents only port 587 (STARTTLS) for
  iCloud SMTP, so do not rely on `SMTP_PORT=465`.
- **Contact form rejects everything with `errorRateLimited`** — either
  genuine abuse tripped the 20/hour global cap (`INTERFACES.md` §3), or
  (less likely) iCloud's own sending quota (about 1000 messages/day, versus
  the in-app 20/hour) was hit upstream; check
  `kubectl -n apps logs deploy/furchert-ch --since=1h | grep '\[contact\]'`
  for the actual failure reason before assuming the limiter is misconfigured.
  Rate-limit denials are silent by design — no per-denial log line, to avoid
  log floods under abuse — so a denial never shows up in that grep; the only
  way to recognise one is the visitor seeing the "too many requests" text
  (limits: 3 submissions / 10 min per client IP, 20 / hour global) and the
  fact that the state resets on the next pod restart.
- **Dashboard cluster strip shows "—" / "status unavailable"** — the Prometheus
  fetch failed or was skipped; this degrades by design and never surfaces as a
  500. Check `PROMETHEUS_URL` on the deployment, confirm
  `kubectl -n monitoring get svc kube-prometheus-stack-prometheus` resolves,
  and check pod logs for `[metrics] Prometheus unavailable: <reason>` /
  `[metrics] Prometheus queries failed: <cpu|mem|ready|workloads>` (terse
  message-only lines by design, no stack traces).
- **`/dashboard/services` shows "unavailable" or a "partial" notice** (#47) —
  "unavailable" means no workload inventory: Prometheus unreachable, or
  kube-state-metrics down (an empty inventory looks the same). "Partial" names
  the query groups (availability, restarts, CPU, MEM) that failed or came back
  empty (CPU/MEM: only while at least one workload has desired > 0); their values show "—" / grey bars. Check `PROMETHEUS_URL` and the
  `kube-state-metrics` / cAdvisor scrape targets, and the pod logs for
  `[metrics] Prometheus unavailable: <reason>` and
  `[metrics] Prometheus queries failed: <group> (<Name>: <message>|empty result), …`
  (terse, URLs redacted, no PromQL). Rows missing entirely: the workload is
  outside `apps` or on the exclude list in
  `src/data/service-health.ts`.
- **"Build and Push" run hangs** — historical (QEMU removed by #48). Root-caused
  2026-09-04 (issue #41): the confirmed multi-hour hangs (run 33155146183,
  2026-08-28, ~4 h 06 m; run 33333359400, 2026-08-30, ~6 h 00 m, ended by
  GitHub's default 360-minute job timeout; run 33213817751, 28 min, cancelled
  manually) stalled in the old single `build-and-push` job right after
  `qemu: uncaught target signal 4 (Illegal instruction) - core dumped` while
  QEMU emulated the `linux/arm64` build stage (see
  https://github.com/orgs/community/discussions/182217 for the same fault
  signature elsewhere). #41 bounded it with `timeout-minutes` guards; #48
  removed the cause by building `linux/arm64` natively on `ubuntu-24.04-arm`.
  The guards stay as defense-in-depth: each `build (<platform>)` job 25 min
  with its build step 20 min, `merge` 10 min, `verify` 15 min. Normal
  runtime is ~2–2.5 min per native build job and ~20 s for `merge` (branch
  validation run 35859109129 and first `main` run 35911226982: ~3.5 min end
  to end, vs. 8–14 min under QEMU).
  `timeout-minutes` bounds job runtime only, not GitHub's runner-queue wait
  before a job starts (run 33482971910 once queued `verify` ~46 min — normal
  queueing, not a hang). `concurrency: cancel-in-progress: false` is
  unchanged, so a stuck run still blocks later `main` builds. If a run is
  still `in_progress` well past those guards after it actually started
  running (not merely queued), cancel it manually:
  `gh run list --workflow "Build and Push" --limit 3`, then
  `gh run cancel <id>` — the next `main` push (or a manual run, see "Deploy
  procedure") rebuilds cleanly and Flux image automation picks up the new `main-<ts>` tag.
- **A platform build (`build (linux/arm64)` or `build (linux/amd64)`) is
  queued for long or fails** — no tag is published (`merge` needs both legs),
  so Flux keeps running the previous `main-<ts>` image. Any leg that pushed
  leaves only an untagged digest in GHCR (harmless); a failed leg usually
  leaves none. Check `gh run view <id> --json jobs`; `ubuntu-24.04-arm`
  capacity for public repos can add queue time, which is not counted against
  `timeout-minutes`. Only re-run a run whose commit is still the newest on
  `main`; otherwise push a new commit (or revert) instead. Re-run with
  `gh run rerun <id> --failed` within 24 h (the digest artifacts of the
  successful leg are kept for 1 day); after that, re-run all jobs
  (`gh run rerun <id>`). A full re-run re-runs `verify`, which mints a fresh
  `main-<now>` tag for that run's commit: if a newer `main` build has
  published since, that tag sorts newest and Flux rolls production back to
  the older code — re-running an older run is not a no-op. The per-platform
  build cache from before #48 (default scope) is no longer written and
  expires on its own.
- **A build leg fails pulling the node base image (`429 Too Many Requests`,
  `not found`)** — BuildKit tries `mirror.gcr.io` first and docker.io second
  (#118). The mirror only caches frequently pulled content, so a digest that
  Dependabot just proposed may not be on it yet; the docker.io fallback is
  anonymous and best-effort. The digest pin guarantees identical bytes from
  either host. Re-run per the rules in the previous bullet; if the PR's
  `image` job already failed the same way, wait and re-run it before merging.
- **A security header (#42) is missing from a live response** — `next.config.mjs`'s
  `headers()` matches `source: '/:path*'`, which covers pages, `/api/*`, and
  `/_next/static/*` alike, and (per Next.js's documented execution order —
  `headers` runs before Proxy) even a proxy-issued redirect
  like the bare `/` → `/de` locale redirect. If a response is missing them
  anyway, check whether a Route Handler under `src/app/api/` is constructing
  its own `Response` with an explicit header set that happens to omit them,
  and confirm the deployed image actually includes this milestone's
  `next.config.mjs` (`flux get image repository furchert-ch`).
