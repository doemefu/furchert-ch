// Network monitoring shell (NM-1, #61; contract:
// infrastructure/docs/060-network-monitoring.md §8). Async Server Component:
// rendered only after page.tsx's ADMIN check, fetches data-service's read API
// server-side at request time, renders plain HTML. No client JS, no chart
// library — bars are <div>s and the timeline is inline SVG, reusing the
// DashboardShell idioms and ETHON tokens (no prototype exists for this page).
//
// Every section renders its own honest failure state; nothing is fabricated.
// Window (`?window=`), IP detail (`?ip=`) and firewall paging (`?fwCursor=`
// plus the pinned `?fwFrom=`/`?fwTo=` window) are search params, so every interaction is a server-rendered link.
// The LAN section (NM-3, #62), the egress section (NM-2, #63) and the logins
// section (NM-4, #64) use the same page window; login events page and filter
// with `?lgCursor=` (pinned `?lgFrom=`/`?lgTo=`) and `?lgOutcome=`.
//
// Link-state rules (`pageHref`): window chips keep `ip` + `lgOutcome` and drop
// both cursors; IP links and the IP-panel close keep `lgOutcome`; each
// section's paging keeps the other section's cursor (independent paging) and
// `lgOutcome`; outcome chips and the logins "newest" link drop `lgCursor`.
// Logins links jump back to `#netmon-logins`.
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import {
  getEgressTop,
  getFirewallEvents,
  getInboundSummary,
  getIpDetail,
  getLanConnections,
  getLoginEvents,
  getLoginSummary,
  getSshAuth,
  getStatus,
  getUfwBlocks,
  type LoginOutcome,
  type NetmonFailure,
  type TimeWindow,
} from '@/lib/netmon/client';
import { EgressSection } from './EgressSection';
import { FirewallSection } from './FirewallSection';
import { InboundSection } from './InboundSection';
import { IpPanel } from './IpPanel';
import { LanSection } from './LanSection';
import { LoginsSection } from './LoginsSection';
import { StatusStrip } from './StatusStrip';
import {
  NETWORK_RANGES,
  toWindow,
  makeFormatters,
  pageHref,
  requestLinkState,
  monoKicker,
  monoLabel,
  privatePillStyle,
  chipBase,
  chipActive,
  type NetworkRange,
} from './shared';

export { NETWORK_RANGES, type NetworkRange };

export async function NetworkShell({
  locale,
  range,
  ip,
  invalidIp,
  fwCursor,
  fwWindow,
  lgOutcome,
  lgCursor,
  lgWindow,
}: {
  locale: Locale;
  range: NetworkRange;
  ip?: string;
  invalidIp: boolean;
  fwCursor?: string;
  /** Window pinned by a paging link; used only together with `fwCursor`. */
  fwWindow?: TimeWindow;
  lgOutcome?: LoginOutcome;
  lgCursor?: string;
  /** Window pinned by a login-events paging link; used only together with `lgCursor`. */
  lgWindow?: TimeWindow;
}) {
  const t = await getTranslations('dashboard.network');
  const fmt = makeFormatters(locale);
  requestLinkState().lgOutcome = lgOutcome;
  const now = new Date();
  const pageWindow = toWindow(range, now);
  // The IP API defaults to 7 d (§7.2); a 24 h page window would hide most of
  // an IP's history, so the detail panel never looks back less than 7 d.
  const detailRange: NetworkRange = range === '24h' ? '7d' : range;

  // Older firewall pages keep the window of the page that issued the cursor,
  // so paging is deterministic instead of drifting with "now".
  const firewallWindow = fwCursor && fwWindow ? fwWindow : pageWindow;
  const loginEventsWindow = lgCursor && lgWindow ? lgWindow : pageWindow;

  // Fetchers are designed never to throw (they return NetmonResult);
  // allSettled enforces that, so an unexpected rejection still becomes an
  // honest per-section "unavailable" state (§8).
  const settled = await Promise.allSettled([
    getStatus(),
    getInboundSummary(pageWindow),
    getFirewallEvents(firewallWindow, fwCursor),
    ip ? getIpDetail(ip, toWindow(detailRange, now)) : Promise.resolve(null),
    getLanConnections(pageWindow),
    getUfwBlocks(pageWindow),
    getSshAuth(pageWindow),
    getEgressTop(pageWindow),
    getLoginSummary(pageWindow),
    getLoginEvents(loginEventsWindow, lgOutcome, lgCursor),
  ] as const);
  const unreachable: NetmonFailure = { ok: false, kind: 'unreachable' };
  const status = settled[0].status === 'fulfilled' ? settled[0].value : unreachable;
  const summary = settled[1].status === 'fulfilled' ? settled[1].value : unreachable;
  const firewall = settled[2].status === 'fulfilled' ? settled[2].value : unreachable;
  const ipDetail = settled[3].status === 'fulfilled' ? settled[3].value : unreachable;
  const lanConnections = settled[4].status === 'fulfilled' ? settled[4].value : unreachable;
  const ufwBlocks = settled[5].status === 'fulfilled' ? settled[5].value : unreachable;
  const sshAuth = settled[6].status === 'fulfilled' ? settled[6].value : unreachable;
  const egressTop = settled[7].status === 'fulfilled' ? settled[7].value : unreachable;
  const loginSummary = settled[8].status === 'fulfilled' ? settled[8].value : unreachable;
  const loginEvents = settled[9].status === 'fulfilled' ? settled[9].value : unreachable;
  if (settled.some((r) => r.status === 'rejected')) console.warn('[netmon] a section fetch rejected unexpectedly');

  return (
    <div style={{ background: 'var(--n-10)' }}>
      {/* Header bar */}
      <div style={{ borderBottom: '1px solid rgba(162,167,176,.22)', background: 'var(--white)' }}>
        <div
          className="container border-x"
          style={{ padding: '1.5rem 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', marginBottom: '.25rem' }}>
              <h1 style={{ ...monoKicker, fontWeight: 400 }}>{t('kicker')}</h1>
              <span style={privatePillStyle}>{t('adminOnly')}</span>
            </div>
            <p style={{ fontSize: 'var(--fs-14)', color: 'var(--n-60)', lineHeight: 1.5, maxWidth: '44rem' }}>{t('subtitle')}</p>
          </div>
          <nav aria-label={t('window.label')} style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}>
            <span style={{ ...monoLabel, fontSize: 'var(--fs-12)' }}>{t('window.label')}</span>
            {NETWORK_RANGES.map((r) => (
              <Link
                key={r}
                href={pageHref({ range: r, ip, lgOutcome })}
                aria-current={r === range ? 'page' : undefined}
                style={{ ...chipBase, ...(r === range ? chipActive : {}) }}
              >
                {t(`window.${r}`)}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <div className="container border-x">
        <StatusStrip result={status} fmt={fmt} t={t} />

        {(ip || invalidIp) && (
          <IpPanel ip={ip} invalidIp={invalidIp} result={ipDetail} range={range} detailRange={detailRange} fmt={fmt} t={t} />
        )}

        {/* Inbound (NM-1) */}
        <InboundSection summary={summary} pageWindow={pageWindow} range={range} fmt={fmt} t={t} />

        {/* Firewall events (NM-1) */}
        <FirewallSection
          firewall={firewall}
          firewallWindow={firewallWindow}
          range={range}
          ip={ip}
          fwCursor={fwCursor}
          lgOutcome={lgOutcome}
          lgCursor={lgCursor}
          lgWindow={lgWindow}
          fmt={fmt}
          t={t}
        />

        {/* LAN (NM-3) */}
        <LanSection connections={lanConnections} ufw={ufwBlocks} ssh={sshAuth} status={status} range={range} fmt={fmt} t={t} />

        {/* Egress (NM-2) */}
        <EgressSection result={egressTop} status={status} range={range} fmt={fmt} t={t} />

        {/* Logins (NM-4) */}
        <LoginsSection
          summary={loginSummary}
          events={loginEvents}
          status={status}
          pageWindow={pageWindow}
          eventsWindow={loginEventsWindow}
          range={range}
          ip={ip}
          lgOutcome={lgOutcome}
          lgCursor={lgCursor}
          fw={{ fwCursor, fwWindow: fwCursor ? firewallWindow : undefined }}
          fmt={fmt}
          t={t}
        />
      </div>
    </div>
  );
}
