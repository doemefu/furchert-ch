# Changelog — homelab-furchert-ch

All notable changes per milestone. Newest first.

## [Unreleased]

### Removed

- **«Latin & Cuban Music»** from the interests on `/about` (DE and EN, #231); the
  page's sitemap date moves to 2026-12-21.

### Changed

- **Service health no longer tracks the `homeassistant` namespace**: the in-cluster
  Home Assistant was removed on 2026-12-12, so `SERVICE_HEALTH_NAMESPACES` in
  `src/data/service-health.ts` is now `apps` only (subtitle text updated in de/en).
- **`DateTimeStrip` reads the browser time zone with `useSyncExternalStore`** (#66)
  instead of an effect that sets state; the `react-hooks/set-state-in-effect`
  exemption and the `key={locale}` remount are gone. Same output: Zurich time in
  the server HTML, the browser's zone after hydration.
- **Docs-only pushes to `main` build no image** (#245), so Flux no longer restarts the
  site for them; `gh workflow run build.yml --ref main` forces a build. `docs/` and
  `LICENSE` are now excluded from the Docker build context.

### Fixed

- **JSON-LD dates are ISO 8601 date-times** (Search Console warning «Ungültiger
  Datum/Uhrzeit-Wert für dateModified» on the ProfilePage). `jsonLd.ts` now
  converts the date-only page dates to `YYYY-MM-DDT00:00:00+01:00` / `+02:00`
  (Europe/Zurich, via `toIsoDateTime`) at serialization time. `PAGE_LAST_MODIFIED`
  and the sitemap `lastmod` stay date-only.
- **`/dashboard/auth` no longer links to a 404** (#127): the Swagger link is gone,
  because auth-service's Swagger UI, OpenAPI documents and admin API are not served
  on the public host since doemefu/homelab#306. They stay reachable through a
  port-forward to `svc/auth-service`.
- **Taken and reserved names on `/dashboard/auth`** (#248): a username, e-mail or
  client id that auth-service refuses because it is taken or reserved now marks its
  field and names the reason, instead of showing the format rule. For a username
  that belongs to a client, both `409` (doemefu/homelab-auth-service#103) and the
  older `400` work.

### Changed

- **`/dashboard/network` code split into one file per section** (#76): `NetworkShell.tsx`
  keeps the data fetching and the layout, the shared parts live in `shared.tsx`. No
  change to the rendered HTML or the API calls.
- **Redesign cleanup, last PR (PR 11c/11, no copy change):** DM Mono is gone
  from the public pages. It loads only in the dashboard
  (`src/lib/dashboardFont.ts`, applied on the `.ethon` layout wrapper and on the
  two portalled drawers), so public pages request one font file (Archivo)
  instead of three; the dashboard sign-in gate renders byte-identical in
  headless screenshots, and a source test (`fontScope.test.ts`) keeps DM Mono
  inside the dashboard. LegalPage `labelMono` is the plain sentence-case
  `label`; the contact page's «Or directly» block loses its mono upper-case
  labels. Visible changes on public pages: body text is `--text-1`; the blue
  input focus applies in the dashboard only (the contact form keeps its accent
  focus); the page scrollbar uses the redesign colours (the dashboard keeps its
  old one); e-mail, GitHub and LinkedIn links on the contact page and the
  e-mail on imprint and privacy are brick `.text-link`s (the contact page ones
  with a 44px tap height and an «opens in a new tab» hint); the consent bar sits
  on `--surface-raised` with a sentence-case current-choice label. Removed:
  `.hover-card`, `.stat-grid-4`, the unused `--tier-*`, `--blue-dark`,
  `--blue-light` and `--fs-lead/h2/title/hero` tokens and the dead `icon`
  fields of `it`, `rowing`, `homelab-lab` and `projects` data. The new-tab hint
  is one shared key (`common.newTab`). Footer lists carry `role="list"`;
  `PrivacySettingsLink` takes an optional `style`. The /automation tile list has
  no extra side padding (one left edge; opened tiles are shorter at 390px).
  Project pages without homelab sections no longer leave a double section gap
  above the buttons. Page heads no longer draw a hairline that stopped at the
  content edge; /about, /it and /rowing are now separated by whitespace (and
  their next section's 2px rule where there is one), the home «Woran ich
  arbeite» list loses its first hairline below the 2px head rule, and the
  contact page gets a full-width hairline above its columns.

- **/automation leftovers in the «Formular» system** (redesign PR 11b/11, visual
  only, no copy change): no mono, upper-case or tracked label left in `<main>`
  (labels are sentence case, 13-14px, `--text-2`/`--text-3`; `labelMono` is now
  `labelText`, `fieldLabel`/`cardTitle`/`bodyText`/`footnoteStyle` and `HAIRLINE`
  use the redesign tokens). The hero loses the ETHON dot pattern, the `--n-10`
  band and the blue heading accent (page-head `.ph-*` classes). The example
  draft is a FieldList with highlighter marks; panels are `.cell`s on
  `--surface-raised`, `--surface-card` and `--accent-wash`, so text sits on the one
  left edge, pricing steps included. Disclosures and the FAQ have 44px tap
  targets and a plain + / ×. «Wer ich bin» is a ruled list, the closing call to
  action is the forest `.band.on-dark`, `.sticky-cta-micro` is no longer mono.
  «2,5 Std.» in the example data uses a no-break space.
- **Inner pages in the «Formular» system** (redesign PR 11a/11): /about, /it,
  /rowing, /projects and /projects/[slug] (incl. the homelab sections and the
  live status) lose all mono, upper-case and tracked labels, `--n-*` body text,
  italics and `--n-10` fills. New `.sl`/`.tl`/`.xc`/`.ts`/`.pj-*`/`.lh-*`
  classes in `globals.css`: about timeline with tabular-nums years, `ExpCard` as a
  ruled row without icon box (one left edge), /it tech stack as FieldList,
  /projects as the PR 10 directory rows, project page with a text-link breadcrumb,
  homelab section heads in the `.dir-head` heading style. /rowing loses the photo
  placeholder (`pages.rowing.photoCaption` removed); the redundant labels
  «Was läuft» / «Live-Status» are dropped from the homelab page. Copy and page
  dates are unchanged. `labelMono` removed from about (automation keeps its own
  for PR 11b).

- **Home areas as a ruled directory, forest closing band, no Homelab band**
  (redesign PR 10/11): the start page is now hero, example sheet, «Woran ich
  arbeite», closing band, footer. The areas are ruled directory rows (the offer
  largest) with text links that name their destination and carry no arrow
  (`teasers.<key>.go`). `CTAStrip` is the flat forest band (`--band`, `.on-dark`)
  with «Live zeigen lassen» (inverse) and «E-Mail schreiben» (outline). Removed
  from the home page: `HomeStatusLine` (the live status stays on
  `/projects/homelab`), the experience/engagement grid and the stat row (their
  facts stay on /about, /rowing and /it and in `llms.txt`; the `experience`,
  `engagement` and `home-stats` data modules are deleted), the icons, «MEHR»
  and the mono/uppercase bits. Dead code from the status line is gone too:
  `countLab` (with its tests) and the `onDark` prop of `StatusLabel`.
  Messages removed: `teasers.more`, `cta.examples`, `pages.home.areas`,
  `pages.home.status.*`, and the unused `about.label`, `about.exp`,
  `about.eng`; added: `teasers.<key>.go`, `cta.email`. Each area is one row
  with the link on the title (stretched over the row, destination label as
  its description). At 390 px the page shrinks from
  4873 to 3075 px (DE).

- **Home hero as a form head with the name** (redesign PR 9/11): the hero opens
  with the `FieldHead` Wer / Was / Wo (plus Antwort from 64rem): «Dominic
  Furchert / Software Engineer», «KI für KMU», «Zürcher Oberland» (EN: Who /
  What / Where / Reply, «Zurich»). The name now stands once in the content; the
  subtitle starts with the offer. The H1 keeps its wording and is set in Archivo
  at `--stretch-display` and `--text-hero`; the eyebrow (`hero.label`) and
  the dot grid are gone. Below 64rem the hero is one column (head, H1, subtitle,
  two buttons side by side, example sheet) so the sheet head sits in the first
  phone screen; from 64rem the text is left and the sheet right under the
  full-width head. The photo slot renders only when `PORTRAIT_SRC`
  (`src/data/portrait.ts`, `null` for now) is set; `FieldRow` got an optional
  `photoSrc`. Keys: `hero.head.*` added, `hero.label` removed, `hero.sub` without
  the name.

- **Section heads, page header and page surface** (redesign PR 8/11): `PageHeader`
  and the shared section styles (`sectionStyles.ts`, the home head) use Archivo
  at `--stretch-heading` / `--stretch-display`, a sentence-case 14px label in
  `--text-3` instead of the mono uppercase eyebrow, a lead in `--text-2` and a
  2px ink rule over each section head; sections are spaced with `--section-y`.
  The legal and about section heads are labels only (sentence case, 2px rule).
  One left edge: the `.border-x` frame only shows from 64rem (the container then
  pads its content by `--gutter`), below 64rem there is none, so text gets the
  full width minus the gutter and the double margins (hero, consent bar, footer,
  contact columns) are gone. Plain grid cells (`.cell`) bleed by `--gutter` so
  hairlines run edge to edge while the text keeps the one left edge. The body is
  on `--surface-page`. All public focusable elements use a `--text-1` focus ring;
  the dashboard (`.ethon`, also its portalled drawers) keeps the blue ring, its
  own frame, background and padding. The shared header and footer pad by
  `--gutter` from 64rem, so they sit further in on /dashboard as well. The phone
  menu also marks elements appended to `<body>` after it opened (the consent-bar
  host) `inert` (`MutationObserver`, `inertize` in `lib/a11y/drawer.ts`,
  unit-tested). Content and section order are unchanged.

- **/automation example tiles restyled as «Formular» sheets** (redesign PR 7b/11):
  `WowTiles` uses FieldList/FieldRow rows, highlighter marks instead of coloured
  edges, a 1px ink border with `--radius`, sentence-case labels and no mono (36
  mono/uppercase labels fewer on /automation); the «own» tile is no longer ETHON
  blue. The last public arrow (tile CTA) is gone. The /automation text links
  (`textLink` removed) use `.text-link` / `.text-link-block`. Number and unit
  in the tile data (`120 m²`, `24 m`, `2,5 Std.`, `−4 °C`, `5.30 Uhr`) are
  joined by a no-break space. Below 24rem the offer position table stacks
  (item line, then quantity and price; the header row stays for screen readers,
  the table keeps explicit ARIA roles). `FieldRow` takes an optional `style`;
  the tile focus ring is now `--accent`; `Tag` loses its unused `contrast`
  prop. Content, order and open/close behaviour are unchanged; the dashboard
  keeps its look.

- **Home example sheet rebuilt as a «Formular» sheet** (redesign PR 7/11): the
  invented quote example in the home hero (`HomeOfferSheet`) is now a card with a
  1px ink border and radius 4 under a 2px ink rule, label line (Archivo 13px) plus the title in Archivo
  at 80 % stretch (the title only), one `FieldRow` per step (incoming mail with the from-line above
  the subject, found quote as a blue highlighter mark, position list, questions as
  amber highlighter marks) and a closing line in weight 500. The position list is a
  real `<table>` with column headers (Pos./Position/Menge), numbers and quantities
  in tabular-nums, «Preise: aus Ihrer Kalkulation» shown once; at 320 px the quantity
  column wraps instead of overflowing. All four positions now show on phones (the
  `home-sheet-extra` hiding is gone). `FieldRow` gains `variant="text"` (16px, weight
  400, may hold a table or list) and `meta` (14px `--text-2` line before the value).
  New keys `pages.home.sheetRowMail`, `sheetPosNo`, `sheetPrices` (DE/EN); the
  `/automation` data and WowTiles are unchanged.
- **Form fields, tag, status LED and icons** (redesign «Formular» PR 6/11):
  the /contact form uses 14px Archivo 500 sentence-case labels, 48px fields with
  16px text, the `--field-border` frame (4.1:1), radius 4 and a 2px `--accent`
  focus ring (`.cf-input` in `globals.css`). Errors use `--negative` with an alert
  icon; `role="alert"` is unchanged and the phone field now also gets the red
  frame. Form logic, validation, anti-spam, analytics and `from` are untouched.
  `Tag` is a quiet text tag (raised surface, `--text-2`, 14px, radius 4, no mono);
  `StatusDot`/`StatusLabel` use the LED tokens and a 14px Archivo label, still a
  static square. `Icon` draws everything at stroke 1.5 and gains `alert`; `spark`
  is gone (home «KI für KMU» teaser uses `flow`, «Weiteres Engagement» uses
  `users`) and `boat` is redrawn as a rowing shell (also visible on the dashboard). The dashboard keeps its ETHON
  look: a new `dashboard/layout.tsx` adds a `.ethon` wrapper (a plain wrapper `div`) and the
  legacy tag, LED and 1.2 stroke styles live under `.ethon` in `globals.css`.
- **Footer rebuilt** (redesign «Formular» PR 4/11): light footer under a 2px ink
  rule, Archivo throughout (no mono, no all-caps labels). Four groups:
  «Absender» (name, role and place on separate lines), «Kontakt» (e-mail link,
  «Antwort spätestens am nächsten Arbeitstag», LinkedIn, GitHub), «Seiten» and
  «Rechtliches» (Impressum, Datenschutz, Datenschutz-Einstellungen, language
  link). Phone: two columns with the first two groups spanning both; from 48rem
  four columns. Every link row is at least 44px high. The LinkedIn arrow is
  gone; external links carry the screen-reader cue «(öffnet in neuem Tab)». The
  bottom line shows «© 2026 Dominic Furchert», «Stand <date>» (the newest date
  in `PAGE_LAST_MODIFIED`) and the quiet «Homelab» link with a lock icon to
  `/dashboard`, the only place «Homelab» appears in the chrome. `footer.role`
  is now «KI-Werkzeuge für KMU» without the place (the place is its own line);
  `footer.navigation`/`social` are replaced by `sender`, `pages`, `legal`,
  `email`, `reply`, `updated`, `homelab`. The GitHub icon and the «Kontakt» page link are gone from the footer (the
  header carries «Kontakt»). Each footer list is labelled by its group title.
  The e-mail link still renders the
  address only in the browser.

- **Header and phone menu rebuilt** (redesign «Formular» PR 3/11): the header
  shows the wordmark «Dominic Furchert» in Archivo 500 on an opaque page-colour
  bar. Desktop nav (from 901px) is sentence-case Archivo with a brick underline
  on the active page, the language switch and «Kontakt» as the primary button;
  it does not wrap between 901 and 1024px in DE and EN. On phones «Kontakt» is
  an underlined text link next to a «Menü» / «Menu» button (hamburger icon,
  turns into «Schliessen» / «Close» with an X); both targets are 44px high.
  The new `MobileNav` is an opaque sheet under the header with a dim layer
  behind it, two groups («Für Betriebe», «Über mich»), rows of at least 64px
  with a title, a one-line explanation and a chevron, `aria-current` plus a
  brick underline on the active page, and a language button. Focus moves into
  the menu and is trapped (`nextTrapTarget`), Escape, the dim layer and any
  link close it, focus returns to the button, body scroll is locked, and it
  closes when the viewport grows past 900px. «Homelab» is gone from header
  and menu (footer only, PR 4); the old `.burger` CSS and the `common.*`
  messages are removed. The rest of the page is `inert` while the menu is open.
  The header «Kontakt» entries carry the new source ids `header-contact`,
  `header-contact-mobile` and `menu-contact`. From the #218 deploy, header
  «Kontakt» clicks are recorded as `kind: cta` instead of `kind: nav` in web
  analytics. New keys under `nav.*` (`menu`,
  `close`, `navLabel`, `groupBusiness`, `groupAbout`, `switchLang`, `desc.*`).

- **Buttons and text links restyled** (redesign «Formular» PR 2/11): `Btn` has
  three variants (`primary`, `secondary`, `inverse`), Archivo 500 in sentence
  case, 4px radius, 48px minimum height (40px small variant with a 44px tap
  area), a visible focus ring and a press scale. Arrows are removed from all
  button labels and from the public-page text links (messages and
  `automation-calc`); remaining are the `WowTiles` tile links (PR 7b) and the
  footer LinkedIn link (PR 4), and the dashboard is excluded. New `.text-link`
  / `.text-link-block` style (1px underline, brick ink, 44px standalone tap
  height). The CTA strip and the sticky CTA use
  `Btn`. The two home hero buttons now sit side by side at 390px.

- **Site-wide typeface is now Archivo** (redesign «Formular» PR 1, owner
  decision 2026-11-19): DM Sans is replaced by Archivo (variable, width axis,
  self-hosted via `next/font`, fallbacks: the generated Arial-based «Archivo Fallback»
  is metric-matched, then Helvetica Neue, Arial and system-ui). All non-mono
  text renders at 100% width; DM Mono stays until the
  last redesign PR. The new design tokens are defined next to the ETHON tokens
  and are not used by components yet.

### Added

- **Form row and form head components** (redesign «Formular», PR 5/11): `FieldRow`
  (field name above its value, optional second line; a `<div>` group of
  `<dt>`/`<dd>`), `FieldList` (the `<dl>` wrapper for rows on their own) and
  `FieldHead` (one `<dl>` with a 2px ink rule, hairlines, lead field, further
  fields, an optional desktop-only `aside` field and an optional empty 4:5
  photo slot). Not used on any page yet; the hero, example sheet and contact
  page adopt them in later PRs.
- **Usage statistics live** (#158, WA-6 of Epic doemefu/homelab#348,
  2026-11-09): the consent bar, the footer "Privacy settings" button and the
  consented tracker are turned on (`ANALYTICS_UI_ENABLED = true`), together
  with the privacy section "Nutzungsstatistik (nur mit Einwilligung)" /
  "Usage statistics (only with consent)" and the corrected cookie list. Data
  appears on `/dashboard/analytics` once a day is final (the next morning).
  The bar appears on the visitor's first interaction (tap, click, key, wheel,
  scroll or focus), not while the page loads, and its text is split into two
  paragraphs, so it never becomes the largest paint on phones.

- **Web analytics abuse limits, durable erasure and GPC/DNT, shipped dark**
  (#157, WA-5 of Epic doemefu/homelab#348). Everything below stays off
  until `ANALYTICS_UI_ENABLED` flips in WA-6, except the forward-queue
  change, which the live enquiry count already uses.
  - `POST /api/v` drops bots and prefetch requests and is rate-limited per
    client (IPv6 /64) and globally (429 with `Retry-After`); at most 5 new
    visitor ids per hour and client.
  - `POST /api/v/forget` has its own limits and now erases the visitor's
    events in data-service. If data-service is down, the answer is 503 and
    the `fa_forget` cookie keeps the ids for a later retry; failed ids are
    also retried in the background for 24 h.
  - The forward queue gives goal and enquiry their own lane, keeps sending
    them while data-service caps analytics events, and never resends an
    erased visitor's events.
  - Browsers with Global Privacy Control or Do Not Track are declined
    automatically, with one forget; an explicit Allow overrides the signal.
  - The tracker honours `Retry-After` on a rate-limited collect.

  Needs data-service #56 to be live. No new dependency.

- **Web analytics dashboard, remaining sections** (#156, WA-4b of Epic
  doemefu/homelab#348): `/dashboard/analytics` gains funnels (offer and
  contact form, step rates, "< 3" for small steps, rate comparison only on a
  previous period of the same length), paths (page-group paths, entry and
  exit pages, seen before contacting, page transitions), audience (new and
  returning visits, repeat offer viewers, device, entry language and
  dimension lists), coverage and data quality (consented page views next to
  Cloudflare page requests, an indicative 10-point band, enquiries by
  submission day, registry pages only, data-quality reasons), and previous
  and next pages in the page drilldown. The page explains when the current
  counting rules or the go-live date shorten a range. The pages table turns
  into cards on phones. Needs data-service #55; without it these sections
  show "data-service error". No new dependency.

- **Web analytics dashboard, core sections** (#155, WA-4a of Epic
  doemefu/homelab#348): ADMIN-only `/dashboard/analytics` with a new subnav
  tab. Range controls (7/28/90 days, rolling 12 months, custom), compare,
  entry-locale and device filters; a status strip; offer at a glance (six
  tiles with the small-number rules: "x of n" below 30, a 95 % range up to
  199, deltas only when clear; enquiries as two counts); pages with a
  drilldown (clicks, daily views, `/automation` section reach and FAQ
  opens); clicks with a kind filter; sources. Funnels, paths, audience and
  coverage follow in WA-4b. A "never track this browser" switch, also usable
  while the usage statistics are not live yet. Data comes from data-service's
  read API server-side (scope `analytics:read`); every value renders as text.
  The page stays empty ("no complete day yet") until the nightly rollup has
  a final day. No new dependency.

- **Web analytics tracker, collect route and enquiry count, shipped dark**
  (#154, WA-2b of Epic doemefu/homelab#348): the consented tracker (its own
  async chunk, loaded only after Allow), the same-origin collect route
  `POST /api/v` with the WA-2b safety steps, the cookie-only
  `POST /api/v/forget`, and an in-memory forward queue to data-service
  (`analytics:write`). Everything browser-side stays off while
  `ANALYTICS_UI_ENABLED` is false. **Live from this release:** every
  successful contact submission without a session cookie adds one id-free
  `enquiry` to data-service's daily count; a contact goal is recorded only
  once tracking is live and allowed. Click and section ids on the pages
  (`data-track`, `data-track-section`); the `/ki` and `/bau` short links now
  carry `utm_source=print&utm_medium=shortlink&utm_campaign=ki|bau`. The
  contact mail's «Quelle:» line can now also show `about-contact` and
  `rowing-contact` (the contact buttons on `/about` and `/rowing`). New env
  `ANALYTICS_COLLECT_ENABLED` (kill switch, plain value). The client-credentials
  token cache is shared by netmon and analytics. The bundle budget test also
  checks the tracker chunk. No new dependency.

- **Usage-statistics consent bar and privacy settings, shipped dark** (#153,
  WA-2a of Epic doemefu/homelab#348): a bottom consent bar (copy draft per
  spec 100 §10.1, de/en), a footer "Datenschutz-Einstellungen" / "Privacy
  settings" button that shows the current choice and reopens the bar, and the
  consent controller behind them (`src/lib/analytics/`). Nothing is visible
  or sent: `ANALYTICS_UI_ENABLED` is `false` until the WA-6 go-live (#158),
  and the dark build loads none of the consent code (layout and Footer import
  it only through `next/dynamic` loaders). With the flag on: no request,
  storage write or device-property read before a choice; Decline and
  Allow are equal buttons, Decline first; Esc hides the bar for the page load
  and stores nothing; Decline and withdrawal store `denied`, stop and abort
  the (WA-2b) tracker, then call `POST /api/v/forget` with a
  `fa_forget_pending` retry; `fa_consent` lasts 365 days fixed and a consent
  version bump asks again; other tabs follow a withdrawal; no bar or settings
  button on `/dashboard`. New CI step: consent bundle budget after the build.
  The privacy text (`legal.ts`) is unchanged until WA-6; GPC/DNT handling and
  the final copy follow in WA-5 (#157). No new dependency.

- **Device-service admin GUI, slice 1** (#45): ADMIN-only `/dashboard/devices`
  with the same gate, token handling and look as `/dashboard/auth`. Overview
  tiles (devices live, last message, active schedules, next run); one card per
  device with its last known state and age and switch on/off for light, night
  light and rain (`POST /devices/{id}/control`) — enabled only while the device
  reports, since commands are not stored by the broker; schedules list, create,
  edit, delete and activate/deactivate (`/schedules`) with cron presets in
  Zurich time (stored as UTC, the daylight-saving shift is shown) plus a raw
  field that rejects per-second expressions, device-service's validation
  messages under the field, and its `nextRun` shown after saving. Subnav tab
  and the IoT Platform tile's "Manage" link are live. New env
  `DEVICE_SERVICE_URL` (plain value, no new secret). Device registration and
  deletion follow in a later slice. No new dependency.

- **Site-wide SEO and GEO baseline** (#134): every public page builds its
  metadata with `buildPageMetadata` (`src/lib/seo/metadata.ts`): a
  self-referencing canonical, `de`/`en`/`x-default` alternates, OpenGraph
  (`de_CH`/`en_GB`) and Twitter tags. hreflang now comes only from the HTML
  and the sitemap: the next-intl middleware no longer sends a `Link` header
  (`alternateLinks: false`), whose `x-default` named the unprefixed URL and
  contradicted both. The sitemap's `<lastmod>` is each page's last significant
  change from `src/lib/seo/pages.ts` instead of the build time; the automation
  page's "Stand" date reads the same entry. JSON-LD: `WebSite`, `WebPage` and
  the owner's `Person` on the home page, a `ProfilePage` on `/about`, all
  sharing the ids `https://furchert.ch/#website` and
  `https://furchert.ch/#person`; the automation and homelab pages now point to
  the site with `isPartOf`. The homelab page's lastmod is the date the page
  shows (`LAB_CONTENT_UPDATED`). robots.txt adds `Content-Signal: search=yes,
  ai-input=yes, ai-train=no` (Cloudflare's managed block cannot set
  `ai-input`). New `/llms.txt`: a short Markdown summary with the key links,
  following the llmstxt.org proposal (an emerging convention, not a standard).
  Vitest inlines next-intl so tests run the real router. No new dependency.
- **Public homelab showcase and live status** on `/projects/homelab`: what runs
  in the homelab (public repos only) and the live status of six public services
  (up/down and 14-day availability) from the new unauthenticated
  `GET /api/homelab-status` (cached, allowlisted opaque ids, never an error
  text, `unknown` when Prometheus is unavailable). No new dependency, no
  manifest change.
- **Impressum and Datenschutz pages** (#16): `/[locale]/imprint` and
  `/[locale]/privacy` (DE + EN) replace the footer placeholders and are in the
  sitemap. The imprint names the owner and the e-mail address, which
  `ContactEmail` renders in the browser only (#147; no postal address, owner
  decision). The privacy notice is limited to what Swiss law requires
  (purposes, data categories, recipients with their countries, cookies) and
  promises nothing beyond what the system verifiably does: no retention
  periods, hosting-location, backup, Sentry or training statements. Its
  contact section names the contact form's fields and discloses that the
  owner may handle e-mails with Claude (Anthropic Ireland, Limited; possible
  US processing). Copy lives in `src/data/legal.ts`; `src/data/legal.test.ts`
  guards it (no e-mail in text, no postal address, no dashes, required
  recipients incl. Anthropic Ireland, removed topics stay out).

### Changed

- **Analytics dashboard type and details** (#191): `/dashboard/analytics` and
  the never-track switch use the `--fs-*` type tokens (small labels now 12 px);
  the status strip announces each collector status once; chart legends use the
  12×2 line key of `/dashboard/network`.
- **Frame-line doubles and touch targets** (#188): full-width boxes on
  `/automation` use the page frame as their sides, gapped card rows on
  `/automation` and `/dashboard` inset by their gap, the contact columns
  inset by the card padding, and the services day cells are 28px tall on
  phones.
- **Copy pass** (#160): new home hero, corrected project cards, German status
  labels, unified numbers; Aemtlifyer card removed.
- **Copy pass follow-ups** (#163): `/projects/aemtlifyer` redirects (308) to
  the projects list; the dashboard tile for Karaokee shows "Repo".
- **Spacing and grid pass** (#167): frame lines run unbroken through the
  automation hero, CTA strip and footer; the home hero fits the viewport below
  the header; buttons are 48 px high; the projects grid is 3+3 on wide screens
  with the GitHub link as its sixth cell; 16 px page gutters and 20 px card
  padding on phones; fractional rem spacing moved to the 4 px grid; the CTA
  strip has a filled primary button and a quiet GitHub text link.
- **Grid seams and contact on mobile** (#175): where a grid's last column met
  the vertical frame line, two hairlines sat side by side; the grid now
  reaches into the frame pixel and clips it (home, about, projects, homelab
  showcase, automation price steps), which also stops hover backgrounds from
  painting over the frame. Two horizontal double lines are gone (projects
  header, rowing photo). The contact page stacks below 640 px with equal
  20 px insets and one divider instead of uneven insets.
- **Type scale and uppercase on public pages** (#176): 11 type tokens (`--fs-12`
  to `--fs-hero`) in `globals.css` replace about 40 ad-hoc font sizes across
  the public pages, layout and shared components; nothing renders below a
  12 px floor any more. Uppercase now stays only on short structural labels
  (nav, buttons, section labels, table heads, status pills); sentences, meta
  lines, tech names and form labels use normal case, and tracking is never
  negative below 24 px. Dashboard tags (`Tag`, used on the network page) now
  show their raw lowercase values (block/allow, outcomes). The rowing photo
  caption got proper capitalisation, and the unused DM Sans weight 300 is no
  longer loaded. The dashboard and the consent bar follow in later steps.
- **Dashboard type scale** (#182): the signed-in dashboard (overview, network,
  services, auth, devices) and the sign-in and no-access screens use the same
  type tokens as the public pages. Nothing on these pages renders below the 12 px floor any
  more, so the former 9.6 to 11.5 px micro labels, pills and table heads are
  slightly larger. Tracking follows the final size (.05em at 12 px, .04em at
  13 px, never negative below 24 px, none on text that is not uppercase).
  Identifiers (HTTP paths, client ids, OAuth scopes, blocklist names, node
  roles) are shown in their real case instead of uppercase. The users table
  scroll floor grew from 720 to 780 px. The web analytics pages follow
  separately.
- **Status signature** (#177): a status is now an 8 px square LED plus plain
  text instead of a coloured pill. This covers project status on the
  projects pages, the live status of the homelab lab, the dashboard app tiles,
  device freshness and switch state, user status and the service health
  badges. The LED is hidden from screen readers where text names the status.
  Roles, scopes, failure kinds and other labels stay pills. The home page
  bullets are small round dots and the login legend keys are short lines, so
  nothing else looks like the LED.
- **Services day strip back to the original look**: healthy days are green
  again and no-data days light grey, drawn as slim 7×12 bars packed 3 px apart
  as before #186 (the grey, spread-out matrix read worse). The header names the
  date range, the day column is narrower so the other columns get the room, and
  the today toggle keeps a 24 px wide hit area.
- **Home headline in one tone**: both lines of the home hero headline are
  set in the primary text colour; the grey second line read as a template tell.
- **Home first screen** (#178): the hero is now a split with the headline,
  text and buttons on the left and one invented example quote on the right
  (an enquiry becomes a draft quote; prices come from the customer's own
  costing, none are shown). The endless ticker is replaced by a static status
  line with the live state of the public services, a short fallback text when
  no data is available, and a link to the live status.
- **Dashboard charts** (#179): `/dashboard/network` leads with one large
  inbound chart (requests per hour, or per UTC day above 7 d) on a time
  axis: an hour or day without data is a gap, and the first and last slots
  are drawn lighter. It replaces the stat tiles and the small timeline;
  the figure shows "≈" when the numbers are sampled. `/dashboard/services` is
  now an aligned matrix with a column header (workload, 14 days, availability,
  restarts, CPU / MEM) that stacks on narrow screens. Blue is kept for the
  inbound series and the "today" marker; healthy cells, bars, login successes
  and the node and workload meters are grey. No data and no new dependency.

### Fixed

- **CV claim residues after #211**: the /about stat "B.Sc. 2027" is now "UZH"
  with "Bachelor Software Systems, expected 2027"; "BSc" is gone from the home
  and /it cards; the 2026 timeline says "Aufbau" / "Building up" instead of
  "Freelancer" (not registered as self-employed); `llms.txt` and the
  /automation about text say "Software Systems", not "computer science" /
  "Informatik"; the English copy keeps "Zurich area" (owner rule 2026-11-03). Lastmod bumped for `/`, `/about`, `/it`, `/automation`.

- **Copilot data-boundary footnote and FAQ** (#165): /automation now names all
  three documented exceptions to the EU Data Boundary (Bing web search,
  Anthropic models if enabled, flex routing at peak load).

- **Web analytics dashboard follow-ups** (#156, review of #170): the coverage
  chart groups days into weeks or months for longer ranges like section 1
  (sampled and partial buckets marked); funnel comparisons skip steps that
  rest on a cell below 3; new and returning visit tiles show "< 3" at 1–2;
  every visitor-count basis (7 days, 28 days, month) gets its label.

- **Accessibility and tokens pass** (#151): small text on light surfaces is
  never lighter than `--n-60` (5.26:1; `--n-50`/`--n-40` labels were 3.47 and
  2.32:1), footer text on navy moves to `--n-40`. Status colours are split
  into dot tones (`--status-*`, 3:1) and text tones (`--status-*-ink`, 4.5:1),
  so project pills, dashboard status labels, pills, hints and flags are
  readable; status text hexes become ink tokens. Global
  `:focus-visible` ring (white on dark bands), visible input focus halo,
  buttons hover by a surface step instead of dimming, `tabular-nums` on
  figures, motion tokens, and the page entry animation honours
  `prefers-reduced-motion`. No layout or copy change.

### Security

- **HSTS covers subdomains** (#200): `Strict-Transport-Security` is now
  `max-age=31536000; includeSubDomains` (still no `preload`), so a browser
  that has visited the apex uses HTTPS for every `*.furchert.ch` name.
  Deploy only after the owner's zone DNS-record check (`DEPLOYMENT.md`
  "HSTS rollout"); the Cloudflare zone HSTS setting follows once this is
  live. Rollback: the app header without `includeSubDomains`.
- **Development dependencies: `vite` 8.3.4 → 8.3.7 and `cross-spawn` 7.0.6 → 7.1.1**
  (Dependabot alerts #117–#120), pinned via `pnpm.overrides` because both are
  transitive (`vitest`, `eslint`). Drop the entries once `vitest` and `eslint`
  resolve fixed versions on their own. Production dependencies are unchanged.
- **The whole Content-Security-Policy is enforced** (#42): `default-src`, `script-src`,
  `style-src`, `img-src`, `font-src` and `connect-src` move from Report-Only into the
  enforced header, values unchanged; the Report-Only header is gone. `script-src` and
  `style-src` keep `'unsafe-inline'`; nonces for `/dashboard` are a later step. `next dev`
  adds `'unsafe-eval'` to `script-src`. CI checks the header of the built image. Browser
  check and rollback: `DEPLOYMENT.md` § "Security headers".
- **CI supply-chain hardening** (security review follow-up,
  doemefu/homelab-device-service#126): a new `ci.yml` job `pin-check` fails
  unless every `uses:` is a local action, a full commit SHA or a
  digest-pinned `docker://` image (it parses the workflow YAML with
  `.github/scripts/check_action_pins.py`, the same check as the sibling
  repos, so quoted, flow-style and anchored keys count and comments are
  ignored); the `build` and `merge` jobs of
  `build.yml` push only on a push to `refs/heads/main`; every `setup-buildx-action`
  step runs a BuildKit image pinned by tag + digest; Dependabot waits 7 days
  before proposing a new action release.
- **Contact e-mail kept out of the server HTML and the RSC payload** (#147):
  Cloudflare's Email Obfuscation (#125) only rewrote the HTML; the RSC payload
  still carried the owner's address in plain text on every page. The footer,
  the home CTA strip, the contact page and the automation page's e-mail button
  now render it through the client component `ContactEmail`, which assembles
  it from reversed segments in the browser after hydration
  (`src/data/contact-email.ts`). Server HTML, no-JS visitors and the first
  client render get a neutral "E-Mail"/"E-mail" label (or the button label)
  as a link to the contact page; no "[at]" form, which harvesters decode.
  The contact form's server-error message gets the address interpolated in
  the browser. The `suppressHydrationWarning` workarounds on those elements
  are gone. `src/contactEmailGuard.test.ts` fails if the address appears in
  `src/` or `public/` or a non-client module imports the helpers; CI greps
  the build output (`.next/server`, `.next/static`) for it after
  `pnpm build`. No new dependency.
- **Security headers tightened** (#42): HSTS raised from 1 day to 1 year
  (`max-age=31536000`, still no `includeSubDomains`/`preload`); the CSP
  directives that do not depend on inline scripts or styles are now enforced
  (`frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action
  'self' https://auth.furchert.ch` — the IdP origin because sign-out POSTs a
  form that redirects there); `script-src`/`style-src` and the rest stay
  Report-Only pending the nonce/hash decision; `X-Powered-By` is no longer
  sent. `src/securityHeaders.test.ts` pins the values.
- **Sign-out without a session redirects to the public origin** (#42): the
  no-session branch of `/api/federated-logout` redirected to the internal
  request origin (`https://0.0.0.0:3000/` behind the tunnel); it now uses
  `AUTH_URL` like the other branches, which the enforced `form-action` also
  requires.
- **Node 22.23.1 → 22.23.4** (#100): Node's bundled root store moves to NSS
  3.131.1, which distrusts the emSign roots behind the compromised eMudhra
  intermediates (https://blog.cloudflare.com/emudhra-certificate-compromise);
  22.23.1 still accepted those chains. 22.23.4 is also a Node security release.
- **Pod hardening** (#78): the Deployment runs as non-root UID/GID 1001 with
  `seccompProfile: RuntimeDefault`, no privilege escalation, all capabilities
  dropped and a read-only root filesystem; `emptyDir`s for Next's route cache
  and `/tmp` are the only writable paths. Unknown locales and `/projects/[slug]`
  slugs now 404 without being rendered (`dynamicParams = false`), so made-up
  URLs can no longer fill the route cache.
- **`replicas: 1` documented as a hard constraint** (#83) while the
  contact-form rate limiter is in-process (DEPLOYMENT.md "Replicas").
- **Federated logout:** the route's header comment now states that the
  `id_token_hint` is visible in the redirect URL, and DEPLOYMENT.md documents
  the accepted exposure window: at most 30 min after sign-in, the fixed
  id_token lifetime (#79).
- **Unit tests for access-control logic** (#81): `asRole()`, the
  `/dashboard/network` search-param parsers (moved to `searchParams.ts`) and
  the logout CSRF check (`src/lib/auth/sameOrigin.ts`).

### Added

- **`/dashboard/services` — service utilization and availability** (#47):
  ADMIN-only page, new Services tab in the dev-area subnav. Per Deployment and
  StatefulSet in `apps` and `homeassistant` (exclude list in
  `src/data/service-health.ts`): CPU and MEM as a share of the highest
  container's limit (request as marked fallback), a 14-day availability strip
  (13 full Europe/Zurich days plus today) whose today bar expands a last-24-hours
  hourly strip, and 24 h / 14 d availability and restart totals. Live from
  Prometheus server-side (five queries; first `query_range` use, see
  `INTERFACES.md` §2); failed or empty query groups degrade to "—" / grey bars
  with a partial notice, never fabricated data. The 14-day window matches the
  Prometheus retention; a longer window is tracked in doemefu/homelab#247. No
  new dependency, env var or manifest change.
- **`/dashboard/auth` — auth-service admin GUI** (#44, Epic #43; contract
  `../auth-service/INTERFACES.md` §4/§8, ported from the prototype
  `auth-admin.jsx`): ADMIN-only page with Overview (live UP/DOWN, user and
  device-client counts, JWKS key), Users (list with search and status/role
  filters, create, edit username/email/role/status, delete, admin password
  reset), Device clients (list, register with the one-time secret shown once,
  revoke) and JWKS (public key set). Sessions & tokens and the audit log have
  no auth-service API and are labelled "not available". Calls run
  server-side with the admin's own access token; every mutation is a Server
  Action that re-checks the session and the ADMIN role. The user list needs
  doemefu/homelab-auth-service#115. The dev-area tab and the dashboard's
  "Manage" link for Auth Service are now live (Device Service stays
  disabled until #45). New optional env `AUTH_SERVICE_URL` (default: the
  cluster-internal auth-service; set in `k8s/deployment.yaml`).
- **First automated tests**: Vitest (`pnpm test`) for the auth-admin client,
  form validation, token refresh and the Server Actions' role gate; runs in
  CI (`ci.yml`, `build.yml`).
- **`/dashboard/network` — logins section** (NM-4, #64; contract
  `infrastructure/docs/060-network-monitoring.md` §7.2/§8 plus the
  doemefu/homelab#134 amendment): replaces the logins placeholder with data
  from data-service's `/api/netmon/logins/summary` and `/logins/events` for the
  page window: outcome tiles (successful, failed, locked, listed IPs and
  accounts), a stacked hourly/daily timeline (empty slots zero-filled), top
  source IPs by failed + locked attempts with country and reputation, accounts
  with failures on the same username hash, and a login-events table (outcome
  badge, IP and its source, country, account, username tag, user agent)
  filterable by outcome (`?lgOutcome=`) with pinned-window paging
  (`?lgCursor=`). Private or missing IPs are plain text, not `?ip=` links.
  Honest states: "not yet available" without the NM-4 API, "no login data
  yet" while the `login-events` collector has no source data, a configuration
  hint on a `credentials` failure, and per-block "unavailable" otherwise.
- **Collector status warnings**: a run that succeeded with a warning code
  (`upstream`, `truncated`, `partial` or an unknown code) now shows a warning
  badge in the status strip instead of looking plainly fresh.
- **`/dashboard/network` — egress section** (NM-2, #63; contract
  `infrastructure/docs/060-network-monitoring.md` §7.2/§8): replaces the
  egress placeholder with data from data-service's `/api/netmon/egress/top`
  (external destinations, top 50 flows) for the page window. Flows are grouped
  per workload (host processes labelled as such), ordered by traffic, with
  FQDN or IP:port, node, bytes sent/received (SI units), connects, failed
  connects, first seen and a "new" badge (not seen in the previous 30 days).
  Tiles (listed flows, new flows, bytes) and a top-workloads bar list summarise the listed flows; groups are keyed by namespace and workload. Public IPs
  (v4 and v6) link to the `?ip=` panel; private, CGNAT and ULA addresses do
  not. Honest states: "not yet available" when data-service has no egress
  API yet, "no egress data yet" while the `egress` collector has never
  succeeded, "no data in this window" plus an agent hint after a success,
  and a section "unavailable" / HTTP-error note otherwise.
- **`/dashboard/network` — LAN section** (NM-3, #62; contract
  `infrastructure/docs/060-network-monitoring.md` §7.2/§8): replaces the LAN
  placeholder with data from data-service's `/api/netmon/lan/connections`,
  `/lan/ufw-blocks` and `/lan/ssh-auth` for the page window. Connections are
  grouped per watched port (MQTT, SSH, Home Assistant, Kubernetes API,
  kubelet) by source, node and conntrack state; UFW blocks show the total,
  top sources/ports and a table, labelled as a lower bound; SSH shows
  accepted/failed/invalid-user totals and per-source rows with the
  "failed is a lower bound" caveat. Public and LAN IPs link to the `?ip=`
  panel; the pod CIDR and the `other` overflow bucket render as labels.
  Honest states: "not yet available" when data-service has no LAN API yet,
  "no LAN data yet" while the `lan` collector has never succeeded, and a
  per-block "unavailable" / HTTP-error note otherwise.
- **`/dashboard/network` — network monitoring, inbound section** (NM-1, #61;
  contract `infrastructure/docs/060-network-monitoring.md` §7/§8): a new
  ADMIN-only dashboard page with a "Network" subnav tab. Server-rendered from
  data-service's read API (`/api/netmon/status`, `/inbound/summary`,
  `/inbound/firewall-events`, `/ips/{ip}`) with a cached client-credentials
  token for the existing `furchert-ch` client (scope `netmon:read`, no new
  secret; `src/lib/netmon/{token,client}.ts`, `src/netmon.env.ts`, env
  `DATA_SERVICE_URL`/`DATA_SERVICE_TOKEN_URL`). Collector status strip,
  totals, inline-SVG timeline, top client IPs with `?ip=` detail, div-bar
  lists for countries/ASNs/hosts/paths/status codes, and a paged firewall
  events table; window `?window=24h|7d|30d`. No chart library, no client JS,
  no route handler. Each section fails independently to an honest
  "unavailable" / HTTP-error note; tokens and IPs are never logged. New
  shared `NoAccess` component for signed-in non-ADMIN users (to be reused by
  #44/#45); `SignInGate` gains an optional return path. LAN, egress and
  login sections are labelled placeholders until NM-3/NM-2/NM-4.
- **Contact form now delivers real mail** (#46): `submitContact()` sends the
  validated submission by authenticated SMTP to `info@furchert.ch` via
  Infomaniak (`mail.infomaniak.com:587`, `nodemailer` 10.0.9, plain text
  only), with the submitter as Reply-To. Adds a honeypot field, per-field
  size caps, and an in-process rate limiter (3/10min per client, 20/hour
  global) since the action is a public unauthenticated endpoint spending a
  real, quota-limited SMTP send per call. New `error: 'rate_limited'`
  result and matching UI copy. Only `{code, responseCode, command}` are
  logged on failure — never the submitter's name, email, or message body.
- **Live dashboard cluster/app metrics from Prometheus** (#17): `/dashboard`
  now fetches per-node CPU/MEM/ready-status and workload-availability from
  `kube-prometheus-stack-prometheus` server-side at request time
  (`src/lib/metrics/{prometheus,cluster}.ts`, new optional `metrics.env.ts`,
  `PROMETHEUS_URL`) — no new dependency, no new public API surface, the
  Prometheus URL never reaches the browser. Four instant queries run via
  `Promise.allSettled` with a 2.5 s timeout each; a single failed query
  degrades gracefully, an unreachable Prometheus or an empty result renders
  the known node hardware with honest "—" placeholders, `unknown` status
  dots, and a visible unavailable note instead of fabricating data. When any
  app tile's status is genuinely unknown (Prometheus down or the workloads
  query specifically failed), the apps kicker switches from the precise
  "x/9 online" count to an honest "status unavailable" line instead of
  claiming a fabricated count. New `--status-offline` / `--status-unknown`
  design tokens.

### Changed

- **Contact form with call back and attribution** (#145, part 2): `/contact`
  in the Sie form («Melden Sie sich», reply «spätestens am nächsten
  Arbeitstag») with a topic choice (live demo or something else), «Rückruf
  gewünscht» with a phone field (whenever it is ticked, the e-mail is optional
  and the phone required), an optional message and an optional «Wie sind Sie
  auf mich aufmerksam geworden?» select; name, e-mail and phone carry
  `autocomplete`. The call back starts unchecked; the new «Rückruf anfordern»
  link in the /automation hero and closing call to action
  (`?from=automation-callback`) pre-ticks it. The page stays static: the form
  reads `?from=<id>` after hydration, keeps only ids on `FROM_IDS`, removes
  the parameter from the address bar and sends it with the enquiry. Phone
  numbers need 9 to 15 digits (no-break spaces count as spaces); 090x and
  non-Swiss numbers are accepted and flagged in the mail. The mail sets
  Reply-To only with an e-mail, prefixes the subject with «Rückruf: » or
  «Live-Demo: », always adds «Anliegen:» (an unchosen topic counts as «Etwas
  anderes») and adds «Telefon:», «Rückruf gewünscht: ja», «Quelle:» and
  «Aufmerksam geworden:» lines only for checked values; names and e-mail
  addresses with control, bidi or invisible format characters are rejected, so
  no line above «Message:» can be forged. A phone error marks and focuses the
  field; the success text (demo or general, with the number for a call back)
  is announced and focused. A privacy note under the button says that the
  details arrive by e-mail together with the button that led to the form, and
  links to the privacy page `/privacy` (#128). No cookie, no storage, no new
  env var or dependency. Tests: `submitContact` cases, mailer lines and header
  safety, phone rules, the allowlists, the call-to-action ids in use and the
  unchecked call back.
- **`/automation` rebuilt for the Gate-0 offer, construction first** (#145,
  part 1): a light hero «Drei Dinge, die KI im Bau heute schon kann.» with three
  CSS-only example tiles (native `<details>`: a site report spoken into the
  phone, a quote draft from an enquiry, the 5:30 am overview as a later own
  automation), «So arbeite ich», a Regie example with a sample calculation,
  four steps with fixed prices (live demo free, assessment CHF 750, rollout
  CHF 3'900 under 20 people or from CHF 7'500, subscription CHF 200 a month or
  CHF 500 to 900) and the risk reversal, the own automation once as «Später
  möglich», «Ihre Daten», a short about section, ten FAQs and the closing call to
  action after the FAQ. A sticky call to action appears on phones once the
  hero has scrolled out. Every contact button links to `/contact?from=<id>`
  (new `src/data/contact-sources.ts`, `contactHref`/`FromId`); the closing
  section keeps a mailto link; the contact form changes followed in part 2 (#149).
  Labels and the new `Tag` `contrast` prop use `--n-60` instead of `--n-50` on
  /automation (AA contrast); new `mail` and `cloud` icons. The price FAQ is visible but left
  out of the FAQPage JSON-LD (`faqsForMarkup`): no CHF amount in structured
  data. The trade stories are gone. Home: «KI für KMU» first in the nav, hero
  and teaser name the construction focus, the bottom CTA strip addresses
  businesses (new optional `CTAStrip` props). `/automation/scan` is retired:
  `/automation/scan` and `/{de,en}/automation/scan` redirect (308) to the
  locale's `/automation`, and the vanity URLs `/ki` and `/bau` redirect (307)
  to `/de/automation`. The home ticker stops under reduced motion. `llms.txt`
  describes the new offer. Tests: copy guards rewritten (approved amounts,
  sample-calculation amounts, bans, tags, FAQ markup), redirects pinned, DE/EN
  key parity over the whole public tree and a used-keys check. No new
  dependency.
- **`/automation` made concrete, with prices** (#139): four invented trade
  stories (electrician, carpentry, bakery, hair salon) replace the six abstract
  use-case cards, each with estimated hours per week before and with AI, what
  the owner still decides, where the data goes and the fitting package. One
  labelled before/after example shows an electrician's voice memo and the report
  draft made from it. The process block became "Ablauf und Preise" with the
  owner-approved prices (initial consultation free, AI quick check CHF 600,
  first trial run from CHF 2'500 or from CHF 6'000 with a connection, AI care
  from CHF 190 a month, team workshop CHF 1'500, no VAT as not VAT-registered);
  the FAQ answers "Was kostet das?" with them and gains two entries. The
  FAQPage JSON-LD still mirrors the visible FAQ, so a price can now appear as
  answer text; Offer and price markup stay forbidden. The English page names
  Zurich instead of the Oberland. No em dashes in the automation and scan copy;
  the photo placeholder in the about box is gone. The hero shows a price line
  under the call to action, the about box no longer claims a finished degree
  in English, and `public/llms.txt` names the packages with their prices.
  `automationCopy.test.ts` now allows only the approved price phrases (page
  copy and llms.txt), and `seoCopy.test.ts` covers the `/automation` and scan
  copy as well. No new dependency.
- **No em dashes in the public copy; titles use "|"** (owner, 2026-11-03):
  visible text and page titles outside `/automation` (rewritten separately)
  and the private dashboard use a full stop, comma, colon or "·" instead of
  "—". Every title reads "X | Dominic Furchert" (the home page "Dominic
  Furchert | …"); titles built in code use `ownerTitle`
  (`src/lib/seo/metadata.ts`). The home hero drops the filler
  "wiederkehrende", and the about, rowing and home texts lose phrases that
  read like filler. English says "Zurich" ("around Zurich", "the Zurich area")
  and never names the Oberland; German keeps "Zürcher Oberland". Project names
  read "IoT Platform: Terra1" and "Karaokee (SoPra FS26)".
  `src/i18n/seoCopy.test.ts` rejects "—" in titles, descriptions, public
  messages and page data, and "Oberland" in English copy (the `/automation`
  copy joins with its rewrite), and `llmsTxt.test.ts` in llms.txt; page dates
  in `src/lib/seo/pages.ts` follow the changed pages, and the date test uses
  the Swiss calendar day.
- **Search-result copy and a clearer introduction** (#134): every public page
  has its own title and meta description in both languages (`metaTitle` /
  `metaDescription` in the messages); every title names Dominic Furchert and
  each description says what the page is about. The home hero now introduces
  him by name and leads with the AI offer for SMEs in the Zürcher Oberland;
  the about text and the 2026 timeline entry describe that offer instead of
  "Industrie-KMU". The site names one place for him, the Zürcher Oberland (EN
  "Zurich", see above), in the hero label, the footer and on `/contact`; the
  rowing club keeps its name. `src/i18n/seoCopy.test.ts` keeps titles at most
  60 and descriptions 70-160 characters, name-bearing and free of "ß".
- **Sign in again once after this release**: the session now also stores the
  OIDC access and refresh token (server-side, in the encrypted session
  cookie) for the admin GUI. Older sessions keep working everywhere else;
  `/dashboard/auth` asks for a fresh sign-in.
- **Base image digest-pinned and pulled via `mirror.gcr.io`** (#118): the
  `Dockerfile` uses `node:22.23.4-alpine@sha256:<index digest>` (Docker
  official image). Anonymous pulls from the shared GitHub runners failed
  Build-and-Push with `429 Too Many Requests`, first on Docker Hub
  (2026-10-09), then on the ECR Public mirror used in between (3 of the last
  10 `main` runs failed, most others needed re-runs). CI's BuildKit builder
  now pulls docker.io content through Google's Docker Hub mirror
  `mirror.gcr.io` with docker.io as fallback; Dependabot tracks the base
  image (`docker` ecosystem, majors ignored); PRs build and smoke-test the
  image (`ci.yml` job `image`).
- **ESLint 8.57.1 → 9.39.5, eslint-config-next 15.5.25 → 16.3.5** (#59):
  `.eslintrc.json` (`root: true`, `ignorePatterns`) is removed and replaced
  by a flat `eslint.config.mjs` (core-web-vitals + typescript presets;
  ignores `.next/`, `.claude/`, `out/`, `build/`, `next-env.d.ts`);
  `pnpm lint` is plain `eslint .`. Now enforced: the 14 React-Compiler rules
  of `eslint-plugin-react-hooks` 7,
  `@next/next/no-location-assign-relative-destination` and
  `@typescript-eslint/recommended`. The single intentional post-hydration
  effect in `DateTimeStrip.tsx` is exempted inline (follow-up #66).
- **Build and Push builds `linux/arm64` natively instead of under QEMU**
  (#48): `build.yml` now runs `verify` → a per-platform `build` matrix
  (`linux/amd64` on `ubuntu-24.04`, `linux/arm64` on `ubuntu-24.04-arm`)
  pushing by digest → a `merge` job that publishes the unchanged tag set
  (`main-<UTC ts>` + short sha) only after both legs succeed and asserts the
  manifest list contains both platforms. Removes the QEMU crash class behind
  the #41 hangs; a full run takes ~3.5 min instead of 8–14 min. Timeout
  guards recalibrated to 25/20 min (build job/step) and 10 min (merge);
  build cache scoped per platform. Both workflows pin `runs-on` to
  `ubuntu-24.04` (ahead of `ubuntu-latest` moving to Ubuntu 26) and use
  `pnpm/action-setup@v5` (Node 24 runtime; v4 ran on the deprecated Node 20).
- **Next.js 15.5.24 → 16.3.5** (#53, #58): completes the Dependabot bump that
  left `main` unbuildable. Because Next 16 removed `next lint`, `pnpm lint`
  ran the ESLint 8 CLI directly (`eslint . --ext .ts,.tsx,.js,.jsx,.mjs`)
  and `.eslintrc.json` gained `ignorePatterns` for `.next/`, `.claude/` and
  the generated `next-env.d.ts` — both superseded by the ESLint 9 flat
  config in #59 above. `src/middleware.ts` is
  renamed to `src/proxy.ts` (Next 16 file convention; same next-intl
  `createMiddleware(routing)` and matcher).
  `tsconfig.json` carries the changes `next build` now enforces
  (`jsx: react-jsx`, `.next/dev/types`). Production builds use Turbopack
  (Next 16 default). Ships alongside the #57 group bump already live:
  react/react-dom 19.3.0, next-intl 4.14.5, nodemailer 10.0.10.
  `eslint-config-next` was held at 15.5.25 until the ESLint 9 flat-config
  migration (#59) landed in the same release.
- **Club Assist tile is now workload-backed** (#17): was static `wip`, now
  reflects the live `open-webui` deployment status (it has been live at
  club.furchert.ch for a while).
- Fixed the dead IoT Platform tile URL (`iot.furchert.ch` →
  `device.furchert.ch`) and replaced the non-existent "ArgoCD" tile with the
  real Flux CD GitOps controller (#17).
- Demoted "Personal Agent" to a static repo link — no backing deployment
  (#17).
- The `dashboard.sampleData` badge is gone, superseded by the real telemetry
  above (#17).
- Document the code-review-bot situation (CONTRIBUTING.md).
- Mark `.eslintrc.json` as `root: true` so `pnpm lint` resolves the repo's own
  config instead of searching parent directories (needed for nested
  git-worktree checkouts; no behaviour change for normal checkouts).
  Superseded by the flat `eslint.config.mjs` in #59.

### Fixed

- **Admin drawers** (#140, follow-up of #138): the user and schedule drawers
  keep Tab inside while open (also when focus falls to the page after a save
  disables the button), and `/dashboard/auth` returns focus to the opener on
  close, like `/dashboard/devices` (also after a delete, falling back to the
  "new" button). A field error is now tied to its input (`aria-invalid` plus
  `aria-describedby`), so screen readers announce both together. A rejected
  save in the user drawer no longer snaps the role and status selects back to
  their first option on screen (submitted through `onSubmit`, as in the
  schedule drawer). The device-client form already kept what was typed (its
  fields are controlled text inputs), so it only gets the field-error
  attributes. The reset-password field still clears after a rejected reset, on
  purpose. No new dependency.

- **Hydration error #418 behind Cloudflare Email Obfuscation** (#125):
  Cloudflare rewrites the contact address in the SSR HTML until its decoder
  script runs, so React's hydration failed on every public page and re-rendered
  it on the client. The address elements (footer, CTA strip, contact page, plus
  the admin user list and the dashboard's signed-in name) now accept the
  rewrite via `suppressHydrationWarning` on leaf elements; markup and design
  are unchanged.
- **Contact form delivers again via iCloud SMTP** (#115, homelab#255): every
  submission bounced because Infomaniak is not in furchert.ch's SPF and has no
  aligned DKIM, so iCloud rejected it under DMARC `p=reject` (the form showed
  success, the bounce was asynchronous). The mailer now sends through
  `smtp.mail.me.com:587` as `CONTACT_FROM` (`info@furchert.ch`), authenticated
  with `SMTP_USER` (new Secret key `smtp-user`, the primary iCloud address) and
  an app-specific password. Apply homelab#255 and run playbook 59 before this
  manifest (DEPLOYMENT.md "rollout order").

- **Bound "Build and Push" CI runtime with `timeout-minutes` guards** (#41):
  root-caused the two known multi-hour hangs (2026-08-28 run 33155146183,
  ~4h06m; 2026-08-30 run 33333359400, ~6h00m — the latter ended only by
  GitHub's own 360-minute default job timeout) to an identical QEMU crash
  (`qemu: uncaught target signal 4 (Illegal instruction) - core dumped`)
  during `linux/arm64` emulation of `pnpm install`/`pnpm build` in the
  "Build and push multi-arch image" step. Added `timeout-minutes` to
  `.github/workflows/build.yml` and `ci.yml`'s `verify` job: `verify` job
  15 min (generous headroom over its ~1.1 min observed max — not a ratio to
  reuse for retuning it down), `build-and-push` job 45 min and "Build and
  push multi-arch image" step 40 min (~3.5x/~3.2x their ~9–13 min observed
  historical maximum) so normal builds are unaffected, while a recurrence
  now self-cancels within 45 min of the job starting instead of blocking
  every later `main` build behind `concurrency: cancel-in-progress: false`
  (left unchanged; flipping it was considered and rejected). `DEPLOYMENT.md`'s
  troubleshooting entry rewritten with the root-cause evidence and
  calibrated duration numbers, and now distinguishes bounded job runtime
  from unbounded GitHub runner-queue wait. Removing QEMU entirely (native
  ARM64 runner matrix + manifest merge) tracked as a follow-up in #48.

### Removed

- The `pnpm.overrides.postcss` pin (#34): `next` 16.3.5 now pins `postcss`
  8.5.23 itself, so the override is redundant; the resolved version is
  unchanged.
- Dropped two app tiles with no backing deployment: Aemtlifyer (repo
  archived) and Longhorn (UI not routed anywhere) (#17).

### Security

- **`brace-expansion` 1.1.18 → 1.1.21** (Dependabot alert #100): the
  transitive copy under `minimatch` 3.1.5 (ESLint tooling only, not in the
  runtime image) is refreshed in the lockfile within minimatch's existing `^1.1.7`
  range. Dependabot's own security update failed with
  `security_update_not_possible`.
- **Dashboard session lifetime aligned with the IdP's authorization retention**
  (#30): Auth.js session `maxAge` set to 7 days (was unset — the Auth.js
  default of 30 days), matching auth-service's `app.jwt.refresh-token-expiry`
  (604800000 ms) / the window after which its `TokenCleanupScheduler` purges
  the `oauth2_authorization` row an `id_token_hint` needs to resolve — the two
  values must be changed together. `updateAge` stays at the Auth.js default
  (sliding still applies for an active session — documented limitation, not
  fixed here). `/api/federated-logout` now skips the IdP round-trip entirely
  when the session JWT carries no `id_token` at all (it clears the local
  cookie and redirects to `/` instead of sending a request that
  `id_token_hint`-required `/connect/logout` would only answer with a generic
  `400 invalid_token` page); in that case auth-service's own browser session
  cannot be ended from this RP either way — same outcome as before this
  change, since a missing hint got a `400` there too, not a session end — so
  a later sign-in may SSO silently against the IdP until that session times
  out on its own. The chunk-aware cookie-clearing logic is now a shared
  `clearSessionCookies()` helper used by both logout paths — **this also
  fixes a pre-existing production bug**: the session-cookie deletion was
  missing the `secure` attribute on the `__Secure-`-prefixed cookie name;
  browsers require `Secure` on any `Set-Cookie` for a `__Secure-`-named
  cookie (RFC 6265bis §4.1.3 cookie-prefix rule), so without it the deletion
  was silently rejected and the user remained signed in after an apparently
  successful logout in production.
- **Hardening headers on every response** (#42, headers-only — the "first
  automated tests" half of the issue is unaddressed here and stays open):
  `next.config.mjs` now sets `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and
  `Strict-Transport-Security` (starting at `max-age=86400` — a conservative
  1-day rollout since this domain never sent HSTS before; raise it once
  burn-in confirms reliable HTTPS access) via `headers()`, applied to every
  route including `/api/*` (`src/middleware.ts`'s matcher excludes `/api/*`,
  so headers had to live in `next.config.js`, not middleware). Also adds
  `Content-Security-Policy-Report-Only` (**deliberately not enforcing** — no
  local runtime or live browser to validate it against the OIDC redirect
  flow / dashboard SSR first) with a baseline matching what the app actually
  needs (`'unsafe-inline'` for both `script-src` — Next.js's own hydration
  runtime — and `style-src` — this codebase's extensive React inline
  `style={{...}}` usage; `img-src self+data:`; `connect-src self` for
  Auth.js's own same-origin session/sign-in fetches). Graduating to an
  enforcing CSP and raising the HSTS `max-age` are both explicit, disclosed
  follow-ups, not silently deferred.
- **Refresh transitive dependencies for 9 Dependabot alerts** (refs #31,
  `doemefu/homelab`#47): `postcss` 8.4.31 → 8.5.23 (alerts #89/#71/#69/#40 —
  pinned via a `pnpm.overrides` entry since `next` 15.x hard-pins `postcss` at
  `8.4.31`; the override was dropped again in #34 once `next` 16.3.5 pinned
  `postcss` 8.5.23 itself),
  `sharp` 0.34.5 → 0.35.4 (alert #54 — via `next` 15.5.21 → 15.5.24, which
  widens the `sharp` optional-dependency range), `js-yaml` 4.1.1 → 4.3.2
  (alerts #91/#68/#52), `brace-expansion` 1.1.14 → 1.1.18 / 5.0.9 (alert
  #70). `eslint-config-next` bumped to `15.5.24` in lockstep with `next`.
  `pnpm audit` clears from 13 advisories to 0.

### Added

- **Phase 7 — containerize + deploy pipeline** (#14): multi-stage `Dockerfile`
  (Next standalone, non-root, pinned `node:22.23.1-alpine`), `/api/health` probe
  route, `k8s/` Deployment + Service (`apps` ns, probes, Flux image-setter marker),
  and GitHub Actions — `ci` (lint/typecheck/build), `build` (multi-arch image →
  `ghcr.io/doemefu/furchert-ch`), `codeql`. Cluster wiring (Flux bundle + Cloudflare
  Tunnel apex route + `furchert-ch-secrets`) lives in the `homelab` infra repo
  (#38). See `DEPLOYMENT.md`.

### Security

- **Federated logout hardened to a CSRF-safe POST** (PR #15 review):
  `/api/federated-logout` is now `POST`-only with a same-origin guard
  (`Sec-Fetch-Site` / `Origin`); `SignOutButton` submits a form instead of a
  GET navigation — prevents forced logout via `<img>` / prefetch. The
  `post_logout_redirect_uri` derives from `AUTH_URL` (set it to the public
  origin in prod — see `DEPLOYMENT.md`), `OIDC_ISSUER` is trailing-slash
  normalised, and the `auth.env` Proxy guards non-string property access.

### Changed

- Upgrade React 18.3.1 → 19.2.7 (react, react-dom, @types/react 19.2.17,
  @types/react-dom 19.2.4); type-only fix in Icon.tsx for React 19 element
  typing (supersedes #26).
- Upgrade TypeScript 5.7.3 → 6.0.3; add ambient `*.css` module declaration
  required by TS 6 (supersedes #25).
- **Dashboard cluster/app status labelled "Sample data / Beispieldaten"**
  (`dashboard.sampleData`) — static demo values are no longer presented as live
  telemetry (PR #15 review). Live metrics tracked in #17.
- **Footer Impressum / Datenschutz** render as non-interactive placeholders
  (were `href="#"`); real pages tracked in #16. All external `_blank` links use
  `rel="noopener noreferrer"`; `rel` dropped on `mailto:` / `tel:`.

### Fixed / a11y

- PR #15 review hardening: FAQ answer region + scan question groups gain
  accessible names; decorative icons `aria-hidden`; burger button
  `aria-expanded` / `aria-controls`; ticker marquee `aria-hidden`; `x-default`
  hreflang on every public page + sitemap; contact action logs only
  `messageLength` (no name/email PII); `request.ts` uses the `isLocale` type
  guard; `generateMetadata` locale guards across all public pages; dead `home`
  nav branch removed.

### Added

- Phase-5 dashboard review round (PR #13). **Identity:** the dashboard
  header now shows the signed-in user's name (`session.user.name ?? email`),
  with a visually-hidden `dashboard.signedInAs` label for assistive tech;
  no role badge (the overview is identity-light by design). **A11y:**
  filter chips expose `aria-pressed`, the per-tile repo link uses a
  descriptive `aria-label` (`dashboard.apps.repoAria`), the active Dev-Area
  subnav tab carries `aria-current="page"`, and the cluster status dot is
  now data-driven (`node.status`) with an `aria-label`. **Refactors:**
  `StatusDot` now owns the canonical `STATUS_COLOR` map (`AppGrid` imports
  it, replacing its local copy — supersedes the CI6 note below); a shared
  `formatDashboardDateTime()` (new `dashboard/datetime.ts`) is used by both
  `DashboardShell` (Zurich-pinned SSR) and `DateTimeStrip` (browser TZ);
  `ClusterNode.status` tightened to `'Ready' | 'NotReady'`. No new
  dependencies; no contract changes.
- Dashboard follow-ups (closes #10 + #11) — defence-in-depth +
  Phase-5 polish bundle. **#10:** `dashboard/page.tsx` now calls
  `assertAuthEnv()` (from `src/auth.env.ts`) before `auth()` so a
  missing `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` / `AUTH_SECRET`
  surfaces as a Next.js 500 with the actionable
  `[auth] required env var X is missing or empty.` message instead of
  silently rendering the shell (Auth.js v5 returns a truthy-empty
  session when `AUTH_SECRET` is absent — observed during Phase-5
  smoke). **#11 CI3:** new `DateTimeStrip` client island re-formats
  the dashboard header date with the browser's local time zone after
  hydration; SSR initial paint stays Zurich-pinned for SEO / no-JS;
  `key={locale}` on the parent forces remount on DE↔EN switch.
  **#11 CI4:** `AppGrid` Manage tile (Auth Service / IoT Platform) and
  offline external tiles now render as `<button type="button" disabled>`
  with `pointerEvents: 'none'` instead of misleading `<a>`/`<span>` —
  consistent a11y-discoverable disabled affordance. **#11 CI5:** dropped
  the unused `dashboard.cluster.controlPlane` / `dashboard.cluster.worker`
  translation indirections (both DE+EN resolved to identical lowercase
  tokens); `DashboardShell` renders `{node.role}` directly. **#11 CI6:**
  new `--status-online` / `--status-wip` / `--status-repo` design tokens
  in `globals.css` (semantically separate from `--tier-*` despite
  sharing today's hex values); `AppGrid` `STATUS_COLOR` and `StatusDot`
  now reference them. No new dependencies; no Phase-4/5 contract
  changes.
- Phase 5: Dashboard shell — port of `PageDashboard` from the design bundle.
  New `Subnav` with Overview active and Auth/Device tabs visibly disabled
  (`<button disabled>` with "soon" suffix) until Phase 6 wires the admin
  GUIs. New `DashboardShell` (server) renders the header bar with a
  locale-aware date/time strip pinned to `Europe/Zurich`, the k3s cluster
  overview strip (4 nodes, CPU/MEM mini-bars), the apps-section header,
  and the infra-shortcuts row. New `AppGrid` client island carries the
  single piece of UI state (category filter) and the tile grid; the
  "Manage" affordance on `Auth Service` / `IoT Platform` tiles renders
  disabled until Phase 6. Additive `compact?: boolean` prop on
  `SignOutButton` for the header-bar size; default-large variant
  preserved. Dashboard i18n namespace expanded into nested
  `subnav.*` / `cluster.*` / `apps.*` / `shortcuts.*` keys (DE+EN),
  unused `placeholder` + `back` removed. No new dependencies; no
  Phase-4 auth contract changes.
- Phase 4: Real OIDC dashboard auth (Auth.js v5, `next-auth@5.0.0-beta.31`) against
  `auth.furchert.ch` — Authorization Code + PKCE, `role` claim exposed to the
  session (fail-closed to `USER`), `/[locale]/dashboard` gated by a server-side
  `auth()` check rendering a real sign-in gate (replacing the prototype's
  fake email/Cloudflare mock). Access/ID tokens stay server-side only; sign-out
  is a server route (`/api/federated-logout`) that ends the IdP session with
  `id_token_hint`. Header reflects live session via a client `SessionProvider`,
  keeping all public pages statically rendered. `.env.local.example` added;
  cross-repo `furchert-ch` client registration documented in DEPLOYMENT.md
  (user applies + provisions the secret via SOPS). Middleware left intl-only;
  edge gating revisited in Phase 6.
- Phase 3: `/automation` landing (real product, verbatim port of the
  prototype) and `/automation/scan` (clearly-labelled **visual mockup
  only**). Wizard split into a `WizardShell` state machine + 4 step
  components (Website, Questions, Contact, Report). Persistent
  "Demo / Mockup" banner on every step; `robots:{index:false,follow:true}`
  on the `/scan` page metadata; sitemap includes `/automation` but
  excludes `/scan`. Step-4 carries a "Beispiel-Report / Sample report"
  badge and explicitly omits the PDF-download CTA. Bilingual DE+EN via
  per-record locale maps in `src/data/{automation-faqs,scan}.ts`; demo
  report prose route-private in `_demo-report.ts`. New ETHON tokens
  `--tier-high/mid/long` for status accents. CLAUDE.md "Automation =
  mockup" non-negotiable enforced both at UI controls (no `pattern`
  validation, no email-report checkbox, no fake loading state, no PDF
  download) AND at copy level (every step's text accurately describes
  what the preview does — no fake promises). Verified by 5 grep gates
  returning 0 matches (no `fetch`, no `/api/scan`, no Claude SDK,
  no `'use server'`, no external `<Script>`/`<img>`).
- Phase 2: Public pages ported pixel-faithfully from the prototype — Home,
  About, IT, Rowing, Projects (+ `/projects/[slug]` detail), Contact. Fully
  bilingual DE/EN via per-record locale-map typed `src/data/*` modules and
  next-intl `pages.*` labels. SEO: per-route `generateMetadata` with
  `alternates.languages`, `app/robots.ts` (disallows `/dashboard` +
  locale-prefixed variants), and `app/sitemap.ts` (next-intl
  `getPathname` + alternates). Contact form posts to a real server action
  (`'use server'`) that validates and server-logs — no silent fake success;
  real delivery wired in Phase 7 (superseded: real SMTP delivery shipped
  later via #46, see [Unreleased]). One CSS hover rule replaces a would-be
  client component; only `ContactForm` is `'use client'`. `Btn` gained
  additive `type`/`disabled` props for real form submission.
- Phase 1: Next.js (App Router, TS) skeleton + ETHON design system — pinned deps
  (Next 14.2.23/React 18.3.1/next-intl 3.26.4), DM Sans/Mono fonts, design
  tokens (`globals.css`), UI primitives, layout chrome (Header/Footer/Ticker),
  DE/EN i18n routing (`/`→`/de`), typed prototype data. Builds + lints clean.
  Tweaks panel intentionally excluded (design-tool artifact, not a product feature).
- Phase 0: Claude Code working conventions — `CLAUDE.md`, `.claude/rules/` (8),
  `.claude/agents/` (7), `.claude/skills/start-task`, worklog template, memory
  seed, settings; top-level documentation stubs (OVERVIEW, INTERFACES, DEPLOYMENT,
  CONTRIBUTING, this file, `docs/INDEX.md`). No application code yet.
