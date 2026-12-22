# homelab-furchert-ch — Interfaces

> This frontend only **consumes** interfaces; it exposes none for other services.
> §1 (OIDC client) is **implemented** as of Phase 4. §2's Prometheus metrics
> source is **implemented** as of issue #17; the auth-service admin proxy as
> of issue #44; the device-service proxy as of issue #45 (slice 1). §3 (outbound SMTP for the contact form) is
> implemented as of issue #46. §2's data-service netmon read API (NM-1) is
> implemented as of issue #61; its LAN endpoints (NM-3) as of issue #62; its egress endpoint (NM-2) as of
> issue #63; its logins endpoints (NM-4) as of issue #64. §2's Prometheus
> service-health queries (`/dashboard/services`) are implemented as of issue #47.
> §4 (browser consent contract for first-party web analytics) is implemented
> as of issue #153 (WA-2a); the tracker, `/api/v`, `/api/v/forget`
> and §2's data-service web analytics write API as of issue #154 (WA-2b); §2's data-service web
> analytics read API and the never-track switch as of issue #155 (WA-4a), its
> funnels, paths, audience, coverage and page-flow endpoints as of issue #156
> (WA-4b); the abuse limits, durable forget erasure and GPC/DNT handling as of
> issue #157 (WA-5). All of it is live since the WA-6 go-live on 2026-11-09
> (#158).

## 1. OIDC client (auth.furchert.ch) — implemented (Phase 4)

`furchert-ch` is an OIDC **client** of `homelab-auth-service` (see
`../auth-service/INTERFACES.md`), wired with **Auth.js v5** (`next-auth`).

| Parameter | Value |
|-----------|-------|
| Issuer / discovery | `https://auth.furchert.ch/.well-known/openid-configuration` |
| Flow | Authorization Code + PKCE (PKCE/nonce derived from discovery) |
| Client ID | `furchert-ch` |
| Scopes | `openid profile email` |
| Redirect URI | `https://furchert.ch/api/auth/callback/furchert-ch` (+ `http://localhost:3000/...` for dev) |
| End session | `https://auth.furchert.ch/connect/logout` (RP-initiated, with `id_token_hint`) |
| Post-logout redirect | `https://furchert.ch` (+ `http://localhost:3000` for dev) |
| Claims used | `sub`, `name`, `email`, `role` (`USER`/`ADMIN`) |
| Server-side grant (#61) | The same client also runs `client_credentials` with scope `netmon:read` (auth-service V6) for the data-service read API — see §2 "data-service" |
| Refresh grant (#44) | `refresh_token` (registered for the client; auth-service reuses refresh tokens for `furchert-ch`) — renews the admin's access token server-side for §2 "auth-service" |

- Session strategy = JWT. The `role` claim is exposed to the browser session
  (fail-closed to `USER`). **Access/refresh/ID tokens are kept server-side
  only** and never reach the client: they live on the encrypted, httpOnly
  session JWT (`id_token` for logout since Phase 4; `access_token`,
  `refresh_token` and its expiry since #44 for the admin proxy). Sessions
  signed in before #44 carry no access token; `/dashboard/auth` asks those
  admins to sign in again once.
- Session `maxAge` is **7 days** (#30), matching auth-service's
  `app.jwt.refresh-token-expiry: 604800000` (ms; `auth-service/src/main/
  resources/application.yaml`) — the refresh-token TTL / `oauth2_authorization`
  purge window (`../auth-service/INTERFACES.md` §1 "RP-Initiated Logout" and
  "Important Notes" #2). **Keep these two values in sync** — changing one
  without the other reintroduces the #30 mismatch. `updateAge` is left at
  the Auth.js default — a continuously-active session still slides its `exp`
  forward, which is a documented limitation, not fixed here: the resulting
  stale-but-present `id_token_hint` is still sent to the IdP at logout and is
  handled by auth-service's own graceful degradation (ends the IdP session,
  redirects to `/login?logout` instead of erroring — see that doc's "Important
  Notes" #7).
- Sign-out is a server route (`/api/federated-logout`) that ends the IdP session
  with `id_token_hint` and clears the local session cookie. If the session's
  JWT carries no `id_token` at all (`id_token_hint` is unconditionally required
  by auth-service), the route skips the IdP round-trip entirely — it only
  clears the local cookie and redirects to `/`, instead of sending a request
  that would only get a generic `400 invalid_token` page from the IdP (#30).
  In that case auth-service's own browser session cannot be ended from this
  RP either way (same outcome as before this change, since a missing hint
  got a `400` there too, not a session end) — a later sign-in may SSO
  silently against the IdP until that session times out on its own.
- The matching client must be registered in `../auth-service` (see
  `DEPLOYMENT.md` for the ready-to-apply diff + the JDBC `psql` seed note);
  secret env `FURCHERT_CH_CLIENT_SECRET`.

## 2. Backend REST APIs consumed (server-side proxy)

Calls are made server-side (Server Components and Server Actions) using the
user's OIDC access token; the token never reaches the browser. Cluster-internal
base URLs.

### auth-service — `http://auth-service.apps.svc.cluster.local:8080` (#44)

Consumed by `/[locale]/dashboard/auth` (ADMIN only). Contract:
`../auth-service/INTERFACES.md` §4 (users) and §8 (device clients).

| Setting | Value |
|---------|-------|
| Env | `AUTH_SERVICE_URL` (default `http://auth-service.apps.svc.cluster.local:8080`); `src/authadmin.env.ts`. Outside production every call is skipped unless it is set ("not configured" state) |
| Auth | `Authorization: Bearer <admin's access token>` (user token carrying `role=ADMIN`). Read from the session JWT by `src/lib/authadmin/accessToken.ts`; when it is within 60 s of expiry it is refreshed with `grant_type=refresh_token` at `${AUTH_SERVICE_URL}/oauth2/token` (HTTP Basic with `OIDC_CLIENT_ID`/`OIDC_CLIENT_SECRET`) and cached in memory (RSC renders cannot rewrite the cookie). A failed refresh renders "sign in again" |
| Gating | Page: session → `role === 'ADMIN'` → usable access token. Every Server Action (`dashboard/auth/actions.ts`) repeats the session + ADMIN + token checks before calling auth-service; auth-service enforces ADMIN again |
| Self-protection | The signed-in admin (JWT `sub` = auth-service username) cannot delete, deactivate or demote their own account: the UI disables it and `updateUserAction`/`deleteUserAction` refuse it after a `GET /api/v1/users/{id}` lookup (fail closed if `sub` is unknown) — auth-service itself does not prevent it |
| Known gap | auth-service does not revoke authorizations on a role-only change, and refresh-grant tokens keep the role from sign-in: a demoted admin keeps admin tokens (and this session's `role`) until the refresh token expires (≤ 7 d). Deactivate the account (revokes immediately) when access must end now; follow-up in auth-service |
| Timeout | 5 s per request, `cache: 'no-store'` |
| Logging | `[authadmin]` + endpoint name + HTTP status only — never tokens, bodies, passwords or client secrets |

| Method | Path | Used for | Shape consumed |
|--------|------|----------|----------------|
| GET | `/api/v1/users/{id}` | Self-protection lookup before delete/demote/deactivate | `UserResponse` |
| GET | `/api/v1/users?page&size` | Users tab (50/page), overview count (first 100) — needs doemefu/homelab-auth-service#115 | `{ users: UserResponse[], page, size, totalElements }` |
| POST | `/api/v1/users` | Create user | body `{ username, email, password, role }` → `UserResponse` |
| PUT | `/api/v1/users/{id}` | Edit username, email, role, status | body `{ username, email, role, status }` → `UserResponse` |
| DELETE | `/api/v1/users/{id}` | Delete user (revokes their sessions) | `204` |
| POST | `/api/v1/users/{id}/reset-password` | Admin password reset (no current password) | body `{ newPassword }` → `204` |
| GET | `/api/v1/clients` | Device clients tab, overview count | `DeviceClientResponse[]` (`clientId`, `description`, `createdAt`, `scopes`) |
| POST | `/api/v1/clients` | Register device client | body `{ clientId, description? }` → `{ clientId, clientSecret, scopes, createdAt }`; the secret is shown once in the browser, never stored or logged |
| DELETE | `/api/v1/clients/{clientId}` | Revoke device client | `204` |
| GET | `/oauth2/jwks` | JWKS tab, overview tile (public, no token) | `{ keys: [{ kid, kty, alg, use, n }] }` |
| GET | `/actuator/health` | UP/DOWN pill (public, no token) | `{ status }` |

`UserResponse` = `{ id, username, email, role: USER|ADMIN, status: ACTIVE|INACTIVE, createdAt, updatedAt }`.

Error handling — nothing is ever fabricated: `401` → "sign in again";
`403` → "ADMIN role required"; `404` on the user list → "not available yet"
(auth-service without #115), on a mutation → "not found"; `400` shows
auth-service's `error` message and per-field `details`; `409` (duplicate
device client) → "already exists"; a username that belongs to a registered
client (`details.username` = `not available`; `409`, or `400` from an older
auth-service) → the username field is marked with its own message;
network/`5xx` → "auth-service unavailable"; a body that does not match the shapes above → "unexpected
response". Sessions & tokens and the audit log have no auth-service API and
render labelled "not available" placeholders. SSO/OIDC clients are defined in
auth-service's `application.yaml` and are not manageable here.

### device-service — `http://device-service.apps.svc.cluster.local:8081` (#45)

Consumed by `/[locale]/dashboard/devices` (ADMIN only), slice 1: device state,
manual control and schedules. Producer contract: `../device-service/README.md`
sections "REST Endpoints" and "Schedules" (device-service has no `INTERFACES.md`).

| Setting | Value |
|---------|-------|
| Env | `DEVICE_SERVICE_URL` (default `http://device-service.apps.svc.cluster.local:8081`); `src/deviceadmin.env.ts`. Outside production every call is skipped unless it is set ("not configured" state) |
| Auth | `Authorization: Bearer <admin's access token>` — the same user token as §2 "auth-service" (`src/lib/authadmin/accessToken.ts`, refreshed in memory). device-service requires the auth-service issuer, no `azp` (ID tokens are rejected), a token audience (`aud`) that includes `furchert-ch`, and `role=ADMIN` for every `/devices/**` and `/schedules/**` call, reads and writes alike, and for STOMP CONNECT (doemefu/homelab-device-service#124). furchert-ch's user access token already carries `aud=["furchert-ch"]`, so it passes as is; furchert-ch's own `client_credentials` token has no role and is refused (`403`) |
| Gating | Page: session → `role === 'ADMIN'` → usable access token. Every Server Action (`dashboard/devices/actions.ts`) repeats the session + ADMIN + token checks, validates ids and fields before any URL is built, then calls device-service; device-service enforces `role=ADMIN` again on every call, reads included |
| Control | Enabled only for devices whose last message is under 10 minutes old (`src/lib/deviceadmin/fields.ts`): commands are published with QoS 1 but not retained, so an offline device would never get them while the API still answers `200`. Success is shown as "sent", not "done" |
| Schedules | A schedule publishes to `terraGeneral/{field}/schedule`, which every terrarium receives; `deviceName` is a grouping label only (the UI says so). Cron runs in **UTC** in device-service: the "daily at hh:mm" preset converts Zurich time to UTC with the offset of the next run and shows when daylight saving moves it; the raw field rejects per-second expressions (seconds field must be one number 0–59, or a macro) before device-service sees them. The toggle re-reads the schedule (`GET /schedules/{id}`) and PUTs it with only `active` changed; schedules with a non-standard payload (`state: null`) or missing fields are not toggled |
| Timeout | 5 s per request, `cache: 'no-store'` |
| Logging | `[deviceadmin]` + endpoint name + HTTP status only — never tokens, request bodies or error bodies |
| Known gaps | (1) The audience check is interim: auth-service sets `aud` to the client id, so device-service checks which client the token was issued to (`furchert-ch`), not a resource audience. Resource-scoped audiences are tracked in doemefu/homelab-auth-service#101 (and doemefu/homelab-device-service#81); when they land, furchert-ch's token must carry the device-service audience before device-service switches its check, or every call answers `401` and the page asks to sign in again, which signing in cannot fix. (2) As for auth-service: a demoted admin keeps admin tokens until the refresh token expires (≤ 7 d) |

| Method | Path | Used for | Shape consumed |
|--------|------|----------|----------------|
| GET | `/devices` | Devices tab, overview tiles, schedule form device list | `DeviceStateDto[]` |
| POST | `/devices/{id}/control` | Switch light / night light / rain | body `{ field: light\|nightLight\|rain, state: 0\|1 }` → `200` empty; `404` unknown id |
| GET | `/schedules` | Schedules tab, overview tiles and next runs | `ScheduleDto[]` (ordered by id, unpaginated) |
| GET | `/schedules/{id}` | Re-read before the active toggle | `ScheduleDto` |
| POST | `/schedules` | Create schedule | body `{ deviceName, field, state, cronExpression, active }` → `201` `ScheduleDto` |
| PUT | `/schedules/{id}` | Edit schedule, active toggle (full replace) | same body → `200` `ScheduleDto` |
| DELETE | `/schedules/{id}` | Delete schedule (after a confirm dialog) | `204` |
| GET | `/actuator/health` | UP/DOWN pill (public, no token) | `{ status }` |

`DeviceStateDto` = `{ id, name, mqttOnline, temperature, humidity, light, nightLight, rain, lastSeen }` — every field
but `id`/`name` may be null; switch states are `"0"`/`"1"` (`"off"`/`"on"` in older rows); `lastSeen` is a
`LocalDateTime` without offset, written in UTC. `ScheduleDto` = `{ id, deviceName, field, state, payload,
cronExpression, active, nextRun }` — `state` is null for a non-standard payload, `nextRun` (ISO-8601 with offset) is
null for an inactive or unevaluable schedule, and `deviceName`/`field`/`payload`/`cronExpression` may be null in
hand-edited rows; such rows still render.

Error handling — nothing is ever fabricated: `401` → "sign in again"; `403` →
"ADMIN role required"; `400 {"error", "details": ["<field>: <message>", …]}` →
device-service's messages under the field they name (the rest in the form
error); `404` → "not found"; network/`5xx` → "device-service unavailable"; a
body that does not match the shapes above → "unexpected response". Device
registration and deletion (`POST /devices`, `DELETE /devices/{name}`) are not
used yet (later slice of #45); the live STOMP stream stays deferred.

### Prometheus — `http://kube-prometheus-stack-prometheus.monitoring.svc.cluster.local:9090` (issue #17)

Read-only, unauthenticated (plain HTTP, no NetworkPolicy restricting `apps` →
`monitoring`), consumed from two Server Components — `DashboardShell` via
`src/lib/metrics/cluster.ts` (#17) and `ServicesShell` via
`src/lib/metrics/services.ts` (#47) — and, in reduced form, by the public
`GET /api/homelab-status` route handler (see "Public homelab status" below).
Prometheus itself is never reachable from the browser. All use the same `PROMETHEUS_URL`. Four instant queries (`POST /api/v1/query`,
2.5 s timeout each, run in parallel) power the `/dashboard` cluster strip and
the workload-backed app tiles:

- Per-node CPU %: `(100 * (1 - avg by(instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])))) * on(instance) group_left(nodename) node_uname_info`
- Per-node MEM %: `(100 * (1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * on(instance) group_left(nodename) node_uname_info`
- Node ready state: `kube_node_status_condition{condition="Ready",status="true"}`
- Deployment availability: `kube_deployment_status_replicas_available{namespace=~"apps|monitoring|flux-system"}`

Any failure (unreachable, timeout, malformed response, empty result) degrades
the dashboard to an honest "unavailable" fallback instead of fabricating
data — see `OVERVIEW.md`.

**Public homelab status** — `GET /api/homelab-status`, unauthenticated, feeds
the live block on `/[locale]/projects/homelab` (a client island fetches it on
mount and about once a minute). `src/lib/metrics/labStatus.ts` asks Prometheus
about a fixed allowlist of six public-facing workloads (constants only, no
input reaches PromQL; `max by (namespace, deployment)` over the kube-state-metrics
series): current ready/desired replicas, plus `avg_over_time` and
`count_over_time` of "at least one replica ready while desired > 0" over
`[14d:5m]` (coverage below 90 % of the 4032 samples hides the figure; the window must not
exceed the Prometheus retention, currently 14 d). The
response is the whole contract:

```json
{ "windowDays": 14,
  "services": [ { "id": "website", "status": "up", "uptime": 99.9 } ] }
```

`id` is an opaque public id (`website`, `identity`, `iot`, `automation`,
`assistant`, `monitoring`), `status` is `up`, `down` or `unknown`, `uptime` is
a percentage floored to one decimal or `null` (absent when `SHOW_UPTIME` in
`src/data/homelab-lab.ts` is false, in which case it is not queried). No
workload names, namespaces, hosts, versions or error texts leave the server.
Always HTTP 200; any failure reads as `unknown` (kube-state-metrics down looks
like an empty result and is `unknown`, never `down`). The request is ignored
(query strings included). Caching is in-process: status 60 s, uptime 15 min,
one load at a time, a failed refresh keeps serving the last good value (5 min
for status, 1 h for uptime), retries no sooner than 15 s (status) / 5 min
(uptime); response header `Cache-Control: public, max-age=30`. At most one
evaluation of the four queries per window and per pod reaches Prometheus (the
14-day queries use a 4 s timeout, also sent to Prometheus as the `timeout`
parameter). The figure is a cluster-level view, not an external probe: restarts
and updates count as downtime, time when a workload is deliberately scaled to
zero does not. Rollback: revert the PR, or set `SHOW_UPTIME = false`.

**Service health (#47)** — `/[locale]/dashboard/services`, ADMIN only (the page
checks the role before `ServicesShell` renders, so nothing is queried for
anyone else). `getServiceHealth()` runs five queries in parallel
(`Promise.allSettled`): inventory, CPU and MEM as instant queries
(`POST /api/v1/query`, 2.5 s) and availability and restarts as range queries
(`POST /api/v1/query_range`, 5 s) — the first use of `query_range` here,
via `queryRange()` in `src/lib/metrics/prometheus.ts`. Scope:
`src/data/service-health.ts` — namespace `apps`
(`NSM` below = `namespace=~"apps"`), minus the exact-match
exclude list (`apps/mosquitto-exporter`), applied in TypeScript. The queries
as built in `src/lib/metrics/services.ts` (`${NSM}` expanded, `POD_RE` =
`^(.+?)(?:-[a-z0-9]{8,10}-[a-z0-9]{5}|-[0-9]+)$`, which maps a pod name to its
workload):

- Inventory (instant): `max by (namespace, deployment) (kube_deployment_spec_replicas{NSM})` and `max by (namespace, statefulset) (kube_statefulset_replicas{NSM})`, each `label_replace`d to `workload` + `kind`, joined with `or`. Desired replicas decide which rows exist (desired 0 is kept, shown as "scaled to zero").
- Availability (range, hourly): `clamp_max(sum by (namespace, deployment) (sum_over_time(kube_deployment_status_replicas_available{NSM}[1h])) / (sum by (namespace, deployment) (sum_over_time(kube_deployment_spec_replicas{NSM}[1h])) > 0), 1)`, and the StatefulSet twin with `kube_statefulset_status_replicas_ready` / `kube_statefulset_replicas`, joined with `or`. The `> 0` drops hours with desired 0 all hour (no data, not "down").
- Restarts (range, hourly): `sum by (namespace, workload) (label_replace(increase(kube_pod_container_status_restarts_total{NSM}[1h]), "workload", "$1", "pod", POD_RE))`
- CPU (instant): `topk by (namespace, workload) (1, label_replace(<ratio>, "workload", "$1", "pod", POD_RE))`, where `<ratio>` = usage / limit per container, with usage `max by (namespace, pod, container) (rate(container_cpu_usage_seconds_total{NSM, container!="", container!="POD"}[5m]))` and limit `max by (namespace, pod, container) (kube_pod_container_resource_limits{NSM, resource="cpu", unit="core"}) > 0`, joined `on (namespace, pod, container)`; for containers without a limit the same ratio against `kube_pod_container_resource_requests` is used (`or on (namespace, pod, container)`). Each ratio carries a `basis` label (`limit`/`request`); the UI marks request-based values.
- MEM (instant): as CPU, with usage `max by (namespace, pod, container) (container_memory_working_set_bytes{NSM, container!="", container!="POD"})` and `resource="memory", unit="byte"`.

Window and bucketing: `DAYS_SHOWN` = 14 Europe/Zurich days (13 full days plus
today; 23/24/25-hour days on DST changes, built hour by hour in
`src/lib/metrics/serviceHealth.ts`) — chosen to stay inside the 14 d
Prometheus retention (a longer window is tracked in doemefu/homelab#247). The
range runs hourly (`step=3600`); a point at T covers (T-1h, T], so it is
mapped to the hour starting at T-1h, and `end` lies in the future while the
last hour is ongoing. Hourly colours: red below 99.0 %, amber below 100 % or
with at least one restart, green otherwise, grey = no data. Percentages are
floored (99.96 % shows as 99.9 %; only exactly 1 is 100 %). Daily values are
the mean of the hours with data, 14 d availability is hour-weighted; restarts
are rounded per hour and then summed.

Label assumptions: workloads come from `kube-state-metrics` (`deployment`,
`statefulset` labels) and `container_*` series from cAdvisor; restarts, CPU and
MEM are matched to the inventory by (namespace, name) only, from pod names via
`POD_RE`.

Fallbacks — nothing is fabricated:
- Inventory rejected, or empty (kube-state-metrics down looks the same): the page shows the "unavailable" notice and logs `[metrics] Prometheus unavailable: <reason>`; the same if all five queries fail, or if `ServicesShell` catches an unexpected error (logged as `[metrics] Prometheus unavailable: service health failed (<ErrorName>)`).
- Any other group (availability, restarts, cpu, mem) rejected, or fulfilled but empty while workloads exist (CPU/MEM: only while at least one workload has desired > 0) (a scrape gap), counts as failed: one "partial" notice names the groups, the matching values show "—" / grey bars, and the warning `[metrics] Prometheus queries failed: <group> (<Name>: <message>|empty result), …` is logged (URLs in the message redacted to `<url>`, no PromQL, no stack).
- A workload with no restarts series (or a failed restarts group) shows restarts as unknown ("—"), never 0; colours then reflect availability only, with an extra notice when the restarts group failed or any row with data has no restarts series.

Known limitations: availability is desired vs. available/ready replicas, so
there is no OOMKilled or crash-reason signal; restarts use `increase(...[1h])`
over non-overlapping hourly windows, so a counter jump between two windows can
be missed (about 1 % per restart at a 30 s scrape interval) and very
short-lived pods can be over-counted by extrapolation; availability is clamped
per hour, not per sample, so a rolling-update surge can hide a one-scrape dip
within the same hour; the usage figure is the single
highest container, not a pod average; a Deployment and a StatefulSet with the
same name in one namespace share one restarts/CPU/MEM series (matched by name
only); past-day details (availability, restarts, hours covered) are available
only as bar tooltips; CPU against a request can exceed 100 % (not clamped; the
meter fill is capped).

### data-service — `http://data-service.apps.svc.cluster.local:8082` (NM-1, #61; NM-3, #62; NM-2, #63; NM-4, #64)

Network-monitoring read API, consumed only by `/[locale]/dashboard/network`
(`NetworkShell`, a Server Component) through `src/lib/netmon/client.ts` —
never from a route handler, never from the browser. The contract is
`infrastructure/docs/060-network-monitoring.md` (§7 read API, §8 UI contract);
this section lists only what this app uses.

| Item | Value |
|------|-------|
| Env | `DATA_SERVICE_URL` (default `http://data-service.apps.svc.cluster.local:8082`), `DATA_SERVICE_TOKEN_URL` (default `http://auth-service.apps.svc.cluster.local:8080/oauth2/token`); `src/netmon.env.ts` |
| Auth | `Authorization: Bearer <token>` from a client-credentials grant: `POST DATA_SERVICE_TOKEN_URL` with HTTP Basic `OIDC_CLIENT_ID:OIDC_CLIENT_SECRET` (form-urlencoded per RFC 6749 §2.3.1), body `grant_type=client_credentials&scope=netmon:read`. Cached in process until `exp − 60 s` (`src/lib/netmon/token.ts`); one retry with a fresh token after a 401. No new secret |
| Endpoints | `GET /api/netmon/status`; `GET /api/netmon/inbound/summary?from&to&limit=10`; `GET /api/netmon/inbound/firewall-events?from&to&limit=50&cursor`; `GET /api/netmon/ips/{ip}?from&to` (only for a server-side `node:net isIP`-validated `?ip=`); LAN (NM-3): `GET /api/netmon/lan/connections?from&to`, `GET /api/netmon/lan/ufw-blocks?from&to&limit=50`, `GET /api/netmon/lan/ssh-auth?from&to` (page window; no `node`/`dport` filter used); egress (NM-2): `GET /api/netmon/egress/top?from&to&scope=external&limit=50` (page window; no `namespace` filter, no `scope=all`); logins (NM-4): `GET /api/netmon/logins/summary?from&to&limit=50` (page window), `GET /api/netmon/logins/events?from&to&outcome&limit=50&cursor` (`outcome` only from the server-validated `?lgOutcome=success\|failure\|locked`; paging with `?lgCursor=` and the pinned `?lgFrom=`/`?lgTo=` window; no `ip` filter) |
| Window | `?window=24h\|7d\|30d` (default `24h`) mapped server-side to `from`/`to`; the IP detail never looks back less than 7 d |
| Timeouts | `cache: 'no-store'`, `AbortSignal.timeout(5000)` per call (token and data); all data calls (four NM-1 + three LAN + one egress + two logins) run in parallel |
| Errors | RFC 9457 `problem+json`: the `code` field is shown (`invalid_window`, `not_found`, …); 404 on the IP detail renders "not seen"; 404 on all three LAN endpoints (data-service without NM-3) renders "not yet available", and empty LAN results while the `lan` collector in `/status` has never succeeded, or last succeeded with an `upstream` warning and 0 consecutive failures, render "no LAN data yet" (node role not rolled out); 404 on `/egress/top` (data-service without NM-2) renders "not yet available", and an empty egress result while the `egress` collector has never succeeded (or only with the same `upstream` warning) renders "no egress data yet" (coroot node agent not rolled out) — an empty result after a success renders "no data in this window" with a hint to check the agent; 404 on both `/logins/*` endpoints (data-service without NM-4) renders "not yet available", and nothing recorded while the `login-events` collector has no source data (never succeeded, or `upstream` with 0 failures = auth-service's outbox disabled) renders "no login data yet" — a failing collector never counts as "no data yet" and renders a "collector failing, logins may be missing" note instead; a rejected events cursor (400) renders "invalid page" with a link to the newest events; a `credentials` failure of `login-events` shows a configuration hint (`AUTH_CLIENT_SECRET` of data-service). `/status` warning codes on a successful run (`upstream`, `truncated`, `partial`, any unknown code) render as a warning badge; `partial` (skipped malformed outbox rows) also tags the logins section. Private or null client IPs are never linked to `?ip=` (`/ips/{ip}` 404s for them), and only the 8-character username-hash prefix the API serves is shown. Unreachable or a token failure renders "data-service unavailable"; a body that does not match §7.2 (for egress, any row without a string `destinationIp`, a numeric `destinationPort`, or string-or-null `fqdn`/`node`/`namespace`/`workload`/`container`) renders "unexpected response" for that section — never fabricated data |
| Logging | `[netmon] <endpoint> …` with the HTTP status or a short reason only — never tokens, URLs with query strings, or IP addresses |
| Gating | The page renders `NetworkShell` (and therefore makes any call) only after `auth()` + `asRole(session.user?.role) === 'ADMIN'`; USER sessions get `NoAccess` |

Firewall paging: the "older" link carries the cursor plus the window that
produced it (`?fwCursor=&fwFrom=&fwTo=`), so later pages query the same window.
Login-events paging works the same way with `?lgCursor=&lgFrom=&lgTo=`;
`?lgOutcome=` persists across window chips and IP links; outcome chips and the
"newest" link drop the cursor.

Local dev: unless both `DATA_SERVICE_URL` and `DATA_SERVICE_TOKEN_URL` are set,
every call is skipped (`shouldAttemptNetmon()`),
see `.env.local.example` for the port-forward alternative.

#### Web analytics write API — `POST /api/webanalytics/events` (#154, WA-2b)

Producer contract: data-service `INTERFACES.md` §1b and spec `../docs/100-web-analytics.md` §6. Only the server-side forward queue calls it (`src/lib/analytics/server/queue.ts`); the browser never does.

| Item | furchert-ch behaviour |
|------|-----------------------|
| Token | `client_credentials`, scope `analytics:write` only (never combined with `netmon:read`), same `furchert-ch` client; own cache via `createClientCredentialsToken` (`src/lib/auth/clientCredentialsToken.ts`), refreshed at `exp − 60 s` |
| Body | `{"events": [...], "edgeDrops": {...}}`: every event carries exactly the 28 §6.2 fields (explicit `null`s), `edgeDrops` always the nine reason keys (each 0 to 1 000 000) |
| Batching | ≤ 200 events **and** ≤ 48 KiB of the serialised body (a full event is ~550 bytes, so about 85 per batch); flush every 5 s, one request in flight, 10 s timeout. Two lanes (WA-5 #157): priority (goal, enquiry; always taken) and analytics (2 000, overflow counted); a batch takes the priority lane first. Batches hold their own item references; a failed batch is retried with the same composition |
| Statuses | 200 = done; 413 = split in halves and retry (a lone event still 413 is dropped and counted `invalid`); 400 = batch dropped (logged); 401 = token dropped, one retry, a second 401 drops the batch; 403 = dropped, logged as a configuration hint; network/timeout/5xx = kept and retried, circuit open 60 s after 3 failures; events older than 60 min are dropped (`expired`). **Capped 429** (data-service WA-5 caps, `{capped, capScope, retryAt}`): until `retryAt` (clamped to now + 1 s … now + 25 h) only the priority lane is sent, analytics events wait and age out; drops are put back; a 429 on a priority-only batch or without a valid body counts as a failure |
| `edgeDrops` units | `signed_in`, `consent`, `bot`, `rate_limited`: requests; `invalid`, `path`, `overflow`, `expired`: events; `mint_limited`: events that would have minted (WA-5). Sent on a batch's first attempt only (a retry sends zeros); with no events a drops-only batch at most once a minute |
| Contract test | `src/lib/analytics/server/fixtures/c13-fixtures.json` is a verbatim, sha256-pinned copy of data-service's C13 fixtures (commit named in `forwardModel.test.ts`); a mirror of the producer's per-event rules classifies all cases and accepts every event furchert-ch builds |
| Logging | at most one `[analytics] forward summary` line a minute, counts only (plus `capped=<scope> pausedFor=<s>` while capped) |

#### Web analytics erasure — `DELETE /api/webanalytics/visitors/{id}` (#157, WA-5)

Producer contract: data-service `INTERFACES.md` and spec §6.5 (204 also when nothing matched, 400 for a bad id, 2 h tombstone). Only the forget route calls it (`src/lib/analytics/server/erase.ts`).

| Item | furchert-ch behaviour |
|------|-----------------------|
| Token | the same `analytics:write` cache as the forward queue, fetched once per forget inside the deadline; one 401 refreshes it |
| Forget erase | all ids of one forget in parallel under one shared 12 s deadline; per id 3 attempts, 1 s apart, 3 s each; 204 and 400 count as done. At most 4 forgets erase at once |
| Queue side | before the DELETE the forward queue drops the ids' queued events and waits (≤ 10.5 s) for the batch in flight; the ids stay in an erased set for 2 h (cap 10 000, oldest evicted), so their events are never enqueued or resent. After a timed-out wait one re-DELETE runs once that attempt settled |
| Background retry | failed ids wait in an in-memory set (max 1 000, oldest dropped) and are retried every 5 min for 24 h, ≤ 20 ids per sweep, one at a time, stopping at the first failure (that id moves to the end); an id a user forget erases leaves the set; background work never takes one of the 4 user slots. **Lost on a pod restart**; the browser's `fa_forget` retry remains |
| Residuals (not in the public text) | under sustained abuse the erased set can evict ids (the data-service tombstone remains); the privacy text's "wird nachgeholt" relies on this bounded server retry and on a later visit's `fa_forget` retry |
| Logging | at most one `[analytics] forget summary` line a minute (`erased`, `failed`, `forbidden`, `limited`, `concurrency`, `bad_id`, `unknownKey`, `retryQueued`, `retryDone`, `retryExpired`, `reDelete`), never an id; `forbidden` counts DELETE attempts answered 403 and adds `hint=check-analytics-write-scope-for-visitor-delete`; pending counts are also written by the 5-min sweep timer |

#### Web analytics read API — `GET /api/webanalytics/*` (#155 WA-4a, #156 WA-4b)

Producer contract: data-service `INTERFACES.md` §1c and spec `../docs/100-web-analytics.md` §8. Only `/dashboard/analytics` calls it, server-side after the ADMIN check (`src/lib/analytics/read.ts`).

| Item | furchert-ch behaviour |
|------|-----------------------|
| Token | `client_credentials`, scope `analytics:read` only, same `furchert-ch` client, own cache (`createClientCredentialsToken`) |
| Endpoints | `/status`, `/overview`, `/pages` (`limit=100`), `/pages/detail?path=` (registry paths only, `limit=5` for previous/next), `/clicks?kind=` (`limit=100`), `/sources` (`limit=100`); WA-4b: `/funnels`, `/paths`, `/audience`, `/coverage` (`limit=100` on the last three). All get the same range, compare, `locale` and `device`; endpoints that ignore a filter echo it under `filters.ignored`, shown as "ignored here" |
| Definition date | `/funnels`, `/paths`, `/audience` and previous/next count from `definitionFrom` (definition 2, spec §8.5). The page resolves one date (from `/paths`, else `/funnels`) and marks a clamped range, a date after the range, or no date yet; `/coverage` counts from `baselineFrom` (the go-live date, null before WA-6), its data-quality table always covers the full range |
| Parameters | `from`/`to` (Zurich dates; 7d/90d/12m end at `/status.lastCompleteDay`, 28d and custom ranges use the API default or the given dates), `compare=previous\|none`, `locale` (entry locale, URL param `entry`), `device`; all validated before they leave the server |
| Failure | `no-store`, 5 s timeout, one retry after 401; a result union per section (`disabled`, `unreachable`, `problem`, `malformed`) rendered as a fixed text; `/status` failing falls back to the API default range with a note |
| Numbers | the API returns counts only; rates, Wilson intervals, deltas, medians, funnel step rates, the coverage band and the small-number rules come from `src/lib/analytics/stats.ts` (spec §8.3, §8.6). Open lists fold rows below 3 into "other (n)", fixed categories show "< 3"; coverage by page lists registry paths only |
| Rendering | every API value as text; known values (funnel steps, page groups, seen-before values, devices, locales) through allowlisted labels, anything else raw; drilldown links only for registry paths; "Data through" = the echoed `range.lastCompleteDay` (never a provisional day) |

## 3. Outbound: iCloud SMTP (contact form; #46, callback and attribution #145)

`furchert-ch` is an SMTP **client** of iCloud Mail (moved from Infomaniak in #115, whose mail failed furchert.ch's DMARC `p=reject`) — the only
outbound mail path in the homelab (issue #46).

| Parameter | Value |
|-----------|-------|
| Endpoint | `smtp.mail.me.com:587` (STARTTLS, `requireTLS: true`) |
| Auth identity | `SMTP_USER` — the full primary iCloud Mail address (from the Secret key `smtp-user`) with an iCloud app-specific password. `From` = `CONTACT_FROM`, a custom-domain address of the same account (`info@furchert.ch`), so SPF/DKIM/DMARC align |
| Env vars | `SMTP_HOST`, `SMTP_PORT` (default `587`), `SMTP_USER`, `SMTP_PASSWORD` (secret), `CONTACT_FROM` (defaults to `SMTP_USER`), `CONTACT_TO` (defaults to `SMTP_USER`) |
| Timeouts | `dnsTimeout` 5 s, `connectionTimeout` 5 s, `greetingTimeout` 5 s, `socketTimeout` 7 s — worst case before a visible error ≈ 22 s |
| Input (server action) | `submitContact({name, email, message, form_check, topic?, phone?, callback?, heardVia?, from?})` from `src/app/[locale]/contact/actions.ts` → `{ok:true}` or `{ok:false, error}` with `error` ∈ `'invalid' \| 'phone' \| 'server' \| 'rate_limited'`. Name required (≤ 200 chars); e-mail required and valid unless `callback` is the boolean `true` (a string such as `'true'` does not count), and always valid when given; names and e-mail addresses with control characters (incl. U+0085, U+2028, U+2029) or bidi and invisible format characters (U+00AD, U+061C, U+200B, U+200E, U+200F, U+202A to U+202E, U+2060 to U+2064, U+2066 to U+2069, U+FEFF; U+200C and U+200D stay allowed) are rejected. Phone optional, required with `callback`: at most 40 characters, only digits, spaces (no-break spaces U+00A0 and U+202F count as spaces) and `( ) / . -` with an optional leading `+`, 9 to 15 digits (`src/lib/contact/phone.ts`); a non-empty invalid phone returns `'phone'` even without `callback`. Message optional, ≤ 5000 chars. `topic` other than `'demo'` counts as `'other'`; `from` must be on `FROM_IDS` and `heardVia` on `HEARD_VIA_IDS` (`src/data/contact-sources.ts`), else both are dropped silently |
| Message shape | Plain text only (no HTML part, by design); `from` = `CONTACT_FROM`; `to` = `CONTACT_TO`; `replyTo` = the submitter's name/email, set only when an e-mail is given; subject `Contact form: <name>`, prefixed `Rückruf: ` when a call back is requested, else `Live-Demo: ` for the demo topic. The 80-char cap (control characters stripped) applies to the sanitised `name` inside the subject, so the full subject is ≈ up to 105 chars |
| Body lines | In this order: `Name:`; `Email:`, `Telefon:` (plus `Telefon-Hinweis:` for a 090x or a not recognisably Swiss number, which are accepted, not rejected) and `Rückruf gewünscht: ja`, each only when set and checked; `Anliegen: Live-Demo` / `Anliegen: Etwas anderes`, always written (an unchosen topic counts as `Etwas anderes`); `Quelle: <FROM_IDS id>` and `Aufmerksam geworden: <label>` (German label from `HEARD_VIA_MAIL_LABELS`, never the submitted text), each only when on its allowlist; then `Message:` and the text if there is one. Every line above `Message:` is a single line; the message is free text, so count `Quelle:` and `Aufmerksam geworden:` (the weekly Gate-0 count) only above `Message:` |
| What is logged | Success: `{messageLength, topic, callback, from, heardVia}` only, where `from` and `heardVia` are the allowlisted ids or `undefined` (an unknown submitted value is never logged). Failure: `{code, responseCode, command}` destructured from the nodemailer error only — never the raw error, its `message`, `response`, or `rejected`/`rejectedErrors` fields, and never the submitter's name, email, phone or message body. The honeypot check, validation errors and rate-limit denials log nothing |
| Rate limits | In-process (per pod) sliding window: 3 submissions / 10 min per client key (`cf-connecting-ip` → `x-forwarded-for` → `'unknown'`), 20 / hour globally; resets on pod restart (`replicas: 1`); a failed or unconfigured delivery gives the slot back (`undoContactRateLimit`) |

A missing/invalid SMTP configuration makes the action return
`{ok:false, error:'server'}` and log exactly one line
(`[contact] delivery not configured (SMTP_HOST/SMTP_USER/SMTP_PASSWORD
missing or SMTP_PORT invalid)`) — never a silent success. The client only
renders "sent" when the action returns `{ok:true}`, which happens only after
`sendMail()` resolves with at least one accepted recipient and none
rejected.

## 4. Browser: usage-statistics consent (WA-2a #153; live since 2026-11-09, #158)

Spec: `../docs/100-web-analytics.md` (canonical `../infrastructure/docs/100-web-analytics.md`) §4 and §10.1. Rendered only while `ANALYTICS_UI_ENABLED` (`src/lib/analytics/flags.ts`) is `true`, which it is since the WA-6 go-live (#158, 2026-11-09).

| Item | Contract |
|------|----------|
| `fa_consent` (`localStorage`) | `{"v": 1, "choice": "granted" \| "denied", "by": "user" \| "signal", "at": "YYYY-MM-DD"}` (UTC day). Valid while `consentExpired(at, today)` is false: from `at` + 365 days on, for a malformed date or a date more than one day ahead it counts as no choice. Another `v` (`ANALYTICS_CONSENT_VERSION`) asks again. Never written or removed before a choice; a valid record is not rewritten when the same choice is made again (fixed expiry) |
| Bar timing (#158) | With no valid choice and no opt-out, the bar first appears on the visitor's first interaction: `pointerdown`, `keydown` (covers Tab), `wheel`, `touchstart`, `scroll` or `focusin` (screen readers in browse mode) (passive capture listeners on `window`, removed after the first one; no timer). A bfcache restore with the bar pending counts as interaction. The footer link opens it at once. Owner decision 2026-11-09: a bar painted at hydration became the mobile LCP element on `/de/automation`. Nothing is tracked before Allow either way. The tap that opens the bar cannot choose: a click on Allow/Decline counts only if its pointerdown started inside the bar (keyboard and assistive-tech activation, `detail` 0, always counts). Accepted: the first Tab moves focus past the bar (it is no longer first in focus order on that pass); scroll restoration or an anchor jump can open the bar without a deliberate gesture |
| GPC/DNT (#157) | With no valid stored choice and no `fa_optout`, `navigator.globalPrivacyControl === true` or `navigator.doNotTrack === '1'` is a refusal: `denied` with `by: "signal"` and `fa_forget_pending` are stored at once, and the first public page load sends the one forget. The bar stays closed; reopened from the footer it shows `analytics.consent.signalNotice`. An explicit Allow stores `by: "user"` and overrides the signal (also for the contact goal flag); an explicit Decline rewrites the record to `by: "user"` with a new `at` |
| `fa_forget_pending` (`localStorage`) | `"1"` from just before a forget until it answers 204. Retried once per page load while tracking is not allowed (choice not `granted`, or `fa_optout` on), never on `/dashboard/**`; a 429 with `Retry-After` (1 to 600 s) schedules one more attempt (fires only under the same conditions), cancelled by an Allow. With neither a stored choice nor `fa_optout` nothing is sent; the next choice sends it. When tracking is allowed at load (granted, switch off) the pending forget is sent once, the marker is dropped whatever the answer, then the tracker may start; an Allow does the same before starting |
| `fa_optout` (`localStorage`) | `"1"` while the never-track switch (WA-4a #155) is on; hides the bar and keeps the tracker off. The controller's `optOut()` is the seam |
| Forget request | `POST /api/v/forget`, body `{}`, `Content-Type: application/json`, `credentials: 'same-origin'`, `keepalive: true`; success = 204 only |
| `POST /api/v/forget` (route, #154, durable erasure #157) | Steps 1–4 of `/api/v` (method, JSON media type, same-origin, 8 KiB body); never mints; not affected by the kill switches or a session cookie. Then: at most 4 forgets erasing at once, a global window of 120/min and a per-key window of 30/min (`CF-Connecting-IP`, IPv6 /64); over any of them **429 + `Retry-After`, no `Set-Cookie`** (`fa_vid` kept; the browser retries). Ids: the UUID of `fa_vid` (any consent version) plus `fa_forget` (up to four UUIDs joined by `.`). Their queued events are purged, then they are erased in data-service (see the erasure section). All erased → **204** with `fa_vid` and `fa_forget` cleared; some failed → **503** with `fa_vid` cleared and `fa_forget=<failed ids>` (newest four; `Path=/api/v/forget; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict`). Guard errors clear `fa_vid`; 408 and 413 also set `fa_forget` with the request's ids; an unexpected error after the checks answers 503 with `fa_forget` and queues the ids for the background retry. Residual R13: an id minted by a second concurrent first collect (no Web Locks) that the browser no longer holds is not erased (unlinkable, expires with raw retention) |
| `POST /api/v` (route, #154) | Spec 100 §5.3 steps 1–6, 9–15: 405 (other methods, `Allow: POST`), 415 (media type not exactly `application/json`), 403 (`Sec-Fetch-Site` not `same-origin`, or without it an `Origin` other than `https://furchert.ch` / `ANALYTICS_DEV_ORIGIN`), 413/408 (8 KiB streamed cap, 5 s), 204 for kill switches, a session cookie, a wrong `cv` or a `consentDate` outside `consentExpired()`, 400 for the strict §5.2 schema (unknown or missing key, > 20 events, depth, string length). Value rules drop single events. `fa_vid=<uuid>.<cv>` is minted only after the consent check, only if at least one event survives, with `Path=/; Expires=<consentDate + 365 d, 00:00 UTC>; HttpOnly; SameSite=Lax` (+ `Secure`). Every answer has `Cache-Control: no-store` and an empty body. WA-5 (#157): step 7 drops bots (empty or short UA, the §5.7 list) and prefetch requests (204); step 8 limits per `CF-Connecting-IP` key (IPv6 /64, `unknown` without it) to 20 requests/min and 200 events/10 min, globally to 300 requests/min and 2 000 events/min (429 + `Retry-After`, two-bucket sliding counters, a rejection charges nothing); a mint is limited to 5/hour per key (over it the request is dropped, `mint_limited`) |
| Collect envelope | `{ v: 1, cv, consentDate, sentAt, viewport, events }`, events per spec 100 §5.2 with every key present (`null` where empty); nav click targets are the raw pathname, the server canonicalises; referrer/UTM only on the landing pageview |
| Order on Decline / withdrawal | store `denied` → `fa:consent` event → tracker `stop()` → tracker `abortInFlight()` → set `fa_forget_pending` → forget (one at a time, `controller.forget()`) |
| Tracker port | `TrackerPort { start(); stop(); abortInFlight(); setPath(path); onPageShow(); awaitFirstFlush(ms) }` from `src/lib/analytics/trackerPort.ts`. The tracker (`src/lib/analytics/tracker/`) is its own async chunk, loaded by `loadTracker(hooks)` with a dynamic import after Allow; `hooks.allowed()` (granted, not opted out, no forget pending, not signed in) is asked before every request, `hooks.consentDate()` supplies `consentDate`. `start()` only while allowed, not on `/dashboard/**` and with an unauthenticated session (`controller.setSession`); a restart in the same document is not a landing. `stop()` clears every timer and lock waiter; `stop()` and `abortInFlight()` are synchronous. Stop and abort run only through the port; the controller owns `pageshow` and calls `onPageShow()` only after a re-check |
| Never-track switch (#155) | `/dashboard/analytics` section 9: `src/components/analytics/NeverTrackSwitch.tsx`, loaded by its own module `lazySwitch.tsx` (`ssr: false`, that page only). On: `fa_optout` stored first, then stop + abort, then forget (`controller.optOut`); off: `fa_optout` removed; `fa_consent` untouched. Works while the analytics UI is dark (says so); reports when the browser cannot store it. The controller is one instance per page (`globalThis[Symbol.for('furchert.analytics.consentController')]`), also when the switch chunk carries its own copy of the module |
| Contact form hooks | `globalThis[Symbol.for('furchert.analytics.form')]` = `{ analyticsFlag(), awaitFirstFlush(ms) }`, registered by the controller; read through `src/lib/analytics/formHooks.ts` (false / resolved when absent), so the contact page imports no consent code. The form sends `analytics` (tracking allowed) and waits at most 1 s for the first flush |
| `fa:consent` (window `CustomEvent`, same tab) | `detail: { choice }` after every change of the choice the controller knows of (own action, other tab, bfcache restore). For observers (UI) only; nobody may stop or start tracking from it |
| `fa:consent-ui` / `fa:consent-ui-request` / `fa:consent-reopen` (window events) | Internal between `Analytics.tsx` and the footer button (`PrivacySettingsLink.tsx`): state `{ choice, barOpen }` out (on every change and on request), state request and reopen request in. The footer button holds no consent logic; both load client-only |
| Other tabs | `storage` events re-read the choice: a withdrawal stops and aborts the tracker there without a second forget; an Allow starts it there only after `fa_forget_pending` is gone |
| Bundle | Consent code lives only in async, client-only chunks (`src/components/analytics/lazy.tsx`, both loaders `ssr: false`), never referenced by a prerendered page; gzip budgets in `src/lib/analytics/bundle.test.ts` (CI step after `pnpm build`, `ANALYTICS_BUNDLE_CHECK=1`) |
