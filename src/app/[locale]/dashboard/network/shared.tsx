// Shared building blocks of the /dashboard/network sections: page window and
// link state, formatters, styles, small components and IP helpers.
import { isIP } from 'node:net';
import { cache, type CSSProperties, type ReactNode } from 'react';
import type { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import type { CollectorStatus, LoginOutcome, NetmonFailure, NetmonResult, TimeWindow } from '@/lib/netmon/client';
import { LOCALE_TAG } from '../datetime';

export const NETWORK_RANGES = ['24h', '7d', '30d'] as const;

export type NetworkRange = (typeof NETWORK_RANGES)[number];

const RANGE_HOURS: Record<NetworkRange, number> = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 };

export type Translate = Awaited<ReturnType<typeof getTranslations>>;

// Maps the selected range to the API's `from`/`to` (§7.1), second precision.
export function toWindow(range: NetworkRange, now: Date): TimeWindow {
  const to = new Date(Math.floor(now.getTime() / 1000) * 1000);
  const from = new Date(to.getTime() - RANGE_HOURS[range] * 3600 * 1000);
  const iso = (d: Date) => d.toISOString().replace('.000Z', 'Z');
  return { from: iso(from), to: iso(to) };
}

export interface Formatters {
  num: (n: number) => string;
  /** Byte counts in SI units (kB, MB, GB). */
  bytes: (n: number) => string;
  time: (iso: string | null | undefined) => string;
  /** Date only, in UTC (for 1-day buckets that start at UTC midnight). */
  utcDate: (iso: string) => string;
  country: (code: string | null | undefined) => string;
}

export function makeFormatters(locale: Locale): Formatters {
  const tag = LOCALE_TAG[locale];
  const numFmt = new Intl.NumberFormat(tag);
  // Pinned to Europe/Zurich like the dashboard header (pod TZ ≈ UTC).
  const timeFmt = new Intl.DateTimeFormat(tag, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Zurich' });
  const utcDateFmt = new Intl.DateTimeFormat(tag, { dateStyle: 'short', timeZone: 'UTC' });
  const byteUnits = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;
  const byteFmts = byteUnits.map(
    (unit) => new Intl.NumberFormat(tag, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: 1 }),
  );
  let regions: Intl.DisplayNames | null = null;
  try {
    regions = new Intl.DisplayNames([tag], { type: 'region' });
  } catch {
    regions = null;
  }
  return {
    num: (n) => (Number.isFinite(n) ? numFmt.format(n) : '—'),
    bytes: (n) => {
      if (!Number.isFinite(n)) return '—';
      let i = 0;
      while (i < byteUnits.length - 1 && Math.abs(n) >= 1000 ** (i + 1)) i++;
      // 999 950 B would round to "1,000 kB": step up when rounding reaches 1000.
      if (i < byteUnits.length - 1 && Math.abs(Math.round((n / 1000 ** i) * 10) / 10) >= 1000) i++;
      return byteFmts[i].format(n / 1000 ** i);
    },
    time: (iso) => {
      if (!iso) return '—';
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? '—' : timeFmt.format(d);
    },
    utcDate: (iso) => {
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? '—' : utcDateFmt.format(d);
    },
    country: (code) => {
      if (!code) return '—';
      try {
        const name = regions?.of(code.toUpperCase());
        return name && name !== code ? `${code} · ${name}` : code;
      } catch {
        return code;
      }
    },
  };
}

export function asnLabel(asn: number | null | undefined, org: string | null | undefined): string {
  if (asn === null || asn === undefined) return org ?? '—';
  return org ? `AS${asn} · ${org}` : `AS${asn}`;
}

export interface LinkState {
  range: NetworkRange;
  ip?: string;
  fwCursor?: string;
  fwWindow?: TimeWindow;
  lgOutcome?: LoginOutcome;
  lgCursor?: string;
  lgWindow?: TimeWindow;
  hash?: string;
}

export function pageHref({ range, ip, fwCursor, fwWindow, lgOutcome, lgCursor, lgWindow, hash }: LinkState) {
  const query: Record<string, string> = {};
  if (range !== '24h') query.window = range;
  if (ip) query.ip = ip;
  if (fwCursor) {
    query.fwCursor = fwCursor;
    if (fwWindow) {
      query.fwFrom = fwWindow.from;
      query.fwTo = fwWindow.to;
    }
  }
  if (lgOutcome) query.lgOutcome = lgOutcome;
  if (lgCursor) {
    query.lgCursor = lgCursor;
    if (lgWindow) {
      query.lgFrom = lgWindow.from;
      query.lgTo = lgWindow.to;
    }
  }
  return hash ? { pathname: '/dashboard/network', query, hash } : { pathname: '/dashboard/network', query };
}

// Request-scoped (React `cache`) link state for the IP links, which are
// rendered deep inside every section: set once by NetworkShell before its
// children render, so an IP link keeps the login outcome filter without
// threading it through every section's props.
export const requestLinkState = cache((): { lgOutcome?: LoginOutcome } => ({}));

export const monoKicker: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-13)',
  letterSpacing: '.04em',
  textTransform: 'uppercase',
  color: 'var(--n-60)',
};

export const monoLabel: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-12)',
  letterSpacing: '.05em',
  textTransform: 'uppercase',
  color: 'var(--n-60)',
};

export const privatePillStyle: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-12)',
  letterSpacing: '.05em',
  textTransform: 'uppercase',
  padding: '.15rem .5rem',
  background: 'var(--blue-wash)',
  border: '1px solid rgba(14,60,166,.2)',
  borderRadius: '2px',
  color: 'var(--blue-base)',
};

export const cardStyle: CSSProperties = {
  padding: '1rem',
  background: 'var(--white)',
  border: '1px solid rgba(162,167,176,.22)',
  borderRadius: '2px',
  minWidth: 0,
};

export const noteStyle: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-12)',
  letterSpacing: 0,
  color: 'var(--n-60)',
};

const sectionStyle: CSSProperties = { borderBottom: '1px solid rgba(162,167,176,.22)', padding: '1.5rem 0' };

export const chipBase: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-12)',
  letterSpacing: '.05em',
  textTransform: 'uppercase',
  textDecoration: 'none',
  border: '1px solid rgba(162,167,176,.3)',
  borderRadius: '2px',
  padding: '.35rem .75rem',
  color: 'var(--n-60)',
  background: 'var(--white)',
};

export const chipActive: CSSProperties = {
  color: 'var(--blue-base)',
  borderColor: 'rgba(14,60,166,.35)',
  background: 'var(--blue-wash)',
};

export const thStyle: CSSProperties = {
  ...monoLabel,
  fontSize: 'var(--fs-12)',
  textAlign: 'left',
  fontWeight: 400,
  padding: '.5rem .75rem',
  borderBottom: '1px solid rgba(162,167,176,.3)',
  whiteSpace: 'nowrap',
};

export const tdStyle: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-12)',
  color: 'var(--n-80)',
  padding: '.45rem .75rem',
  borderBottom: '1px solid rgba(162,167,176,.15)',
  verticalAlign: 'top',
};

const ipLinkStyle: CSSProperties = { color: 'var(--blue-base)', textDecoration: 'none' };

export const flagStyle: CSSProperties = {
  fontFamily: 'var(--mono)',
  fontSize: 'var(--fs-12)',
  letterSpacing: '.05em',
  textTransform: 'uppercase',
  padding: '.05rem .35rem',
  borderRadius: '2px',
  border: '1px solid var(--status-offline)',
  color: 'var(--status-offline-ink)',
  whiteSpace: 'nowrap',
};

export function Failure({ result, t }: { result: NetmonFailure; t: Translate }) {
  let text: string;
  switch (result.kind) {
    case 'disabled':
      text = t('disabled');
      break;
    case 'problem':
      text = t('problem', { status: result.status, code: result.code });
      break;
    case 'malformed':
      text = t('malformed');
      break;
    default:
      text = t('unavailable');
  }
  return (
    <p role="status" style={noteStyle}>
      {text}
    </p>
  );
}

export function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} style={sectionStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        <h2 id={id} style={{ ...monoLabel, fontWeight: 400 }}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

interface BarRow {
  key: string;
  label: ReactNode;
  value: number;
}

// Horizontal div bars, scaled to the largest value in the list.
export function BarList({ title, rows, fmt, emptyText }: { title: string; rows: BarRow[]; fmt: Formatters; emptyText: string }) {
  const max = rows.reduce((m, r) => Math.max(m, Number.isFinite(r.value) ? r.value : 0), 0);
  return (
    <div style={cardStyle}>
      <p style={{ ...monoLabel, fontSize: 'var(--fs-12)', marginBottom: '.75rem' }}>{title}</p>
      {rows.length === 0 ? (
        <p style={noteStyle}>{emptyText}</p>
      ) : (
        <ul style={{ listStyle: 'none', display: 'grid', gap: '.5rem' }}>
          {rows.map((r) => {
            const pct = max > 0 && Number.isFinite(r.value) ? (r.value / max) * 100 : 0;
            return (
              <li key={r.key}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '.5rem',
                    fontFamily: 'var(--mono)',
                    fontSize: 'var(--fs-12)',
                    color: 'var(--n-70)',
                    marginBottom: '.2rem',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
                  <span style={{ color: 'var(--n-60)', flexShrink: 0 }}>{fmt.num(r.value)}</span>
                </div>
                <div style={{ height: 4, background: 'var(--n-20)', borderRadius: '2px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${pct}%`, background: 'var(--n-40)', borderRadius: '2px' }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div style={cardStyle}>
      <p style={{ ...monoLabel, fontSize: 'var(--fs-12)', marginBottom: '.35rem' }}>{label}</p>
      <p style={{ fontFamily: 'var(--sans)', fontSize: 'var(--fs-24)', fontWeight: 500, letterSpacing: '-.01em', color: 'var(--n-100)', fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </p>
    </div>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div style={{ ...cardStyle, padding: 0, overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>{children}</table>
    </div>
  );
}

export function IpLink({ ip, range }: { ip: string; range: NetworkRange }) {
  return (
    <Link href={pageHref({ range, ip, lgOutcome: requestLinkState().lgOutcome })} style={ipLinkStyle}>
      {ip}
    </Link>
  );
}

const subheadStyle: CSSProperties = { ...monoLabel, fontSize: 'var(--fs-12)', fontWeight: 400 };

export function SubBlock({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} style={{ display: 'grid', gap: '.75rem', marginTop: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
        <h3 id={id} style={subheadStyle}>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </div>
  );
}

export const isNotDeployed = (r: NetmonResult<unknown>) => !r.ok && r.kind === 'problem' && r.status === 404;

// True while a snapshot collector provably has no source data yet: it is not
// reported, it is enabled but has never succeeded, or its last run succeeded
// with an `upstream` warning (data-service records "no nodes" / "no series"
// as a success with lastErrorCode 'upstream' and 0 consecutive failures).
// Real outages (consecutiveFailures > 0) and disabled collectors do not
// count: the status strip shows those, and the blocks fall back to their
// plain empty notes.
export function hasNoSourceData(status: NetmonResult<{ collectors: CollectorStatus[] }>, name: string): boolean {
  if (!status.ok) return false;
  const c = status.data.collectors.find((x) => x.name === name);
  if (!c) return true;
  if (!c.enabled) return false;
  return !c.lastSuccessAt || (c.lastErrorCode === 'upstream' && c.consecutiveFailures === 0);
}

function isPublicIpv4(ip: string): boolean {
  const [a, b, c] = ip.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false; // this-net, RFC 1918, loopback, multicast/reserved
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false; // link-local
  if (a === 172 && b >= 16 && b <= 31) return false; // RFC 1918
  if (a === 192 && b === 168) return false; // RFC 1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // IETF protocol assignments, TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if ((a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) return false; // TEST-NET-2/3
  return true;
}

// Expands an `isIP`-validated IPv6 literal (incl. `::` and an embedded IPv4
// tail) to its eight 16-bit groups.
function ipv6Groups(ip: string): number[] {
  let s = ip.toLowerCase().split('%')[0];
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number);
    s = `${s.slice(0, v4.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const fill = s.includes('::') ? 8 - h.length - t.length : 0;
  return [...h, ...Array<string>(fill).fill('0'), ...t].map((x) => parseInt(x, 16));
}

// Only public addresses are linked to the IP panel: `scope=external` is
// decided by data-service's configured CIDRs (§3.3), so a CGNAT or ULA
// destination could still appear and would only open an empty panel.
export function isPublicIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPublicIpv4(ip);
  if (version !== 6) return false;
  const g = ipv6Groups(ip);
  // ::ffff:a.b.c.d (IPv4-mapped) → the IPv4 rule
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPublicIpv4(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
  if (g[0] === 0) return false; // ::, ::1, IPv4-compatible
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return false; // NAT64 64:ff9b::/96
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation 2001:db8::/32
  // fc00::/7 unique-local, fe80::/10 link-local, ff00::/8 multicast
  return (g[0] & 0xfe00) !== 0xfc00 && (g[0] & 0xffc0) !== 0xfe80 && (g[0] & 0xff00) !== 0xff00;
}

// data-service's login-events collector cannot authenticate at auth-service
// (AUTH_CLIENT_SECRET blank or rejected, data-service INTERFACES.md).
export function isLoginCredentialsFailure(c: CollectorStatus): boolean {
  return c.name === 'login-events' && c.consecutiveFailures > 0 && c.lastErrorCode === 'credentials';
}
