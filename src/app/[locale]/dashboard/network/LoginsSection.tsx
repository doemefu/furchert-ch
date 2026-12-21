// Logins section of /dashboard/network (NM-4, #64).
import type { CSSProperties, ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { Tag } from '@/components/ui/Tag';
import {
  LOGIN_OUTCOMES,
  type CollectorStatus,
  type LoginEvent,
  type LoginEventsPage,
  type LoginOutcome,
  type LoginSummary,
  type LoginTimelineBucket,
  type NetmonResult,
  type TimeWindow,
} from '@/lib/netmon/client';
import { fillLoginTimeline } from './chartScale';
import {
  pageHref,
  monoLabel,
  cardStyle,
  noteStyle,
  chipBase,
  chipActive,
  thStyle,
  tdStyle,
  flagStyle,
  Failure,
  Section,
  StatTile,
  TableWrap,
  IpLink,
  SubBlock,
  isNotDeployed,
  hasNoSourceData,
  isPublicIp,
  isLoginCredentialsFailure,
  type NetworkRange,
  type Translate,
  type Formatters,
  type LinkState,
} from './shared';

const LOGIN_COLORS: Record<LoginOutcome, string> = {
  success: 'var(--n-50)',
  failure: 'var(--status-offline)',
  locked: 'var(--status-wip)',
};

const count = (n: number) => (Number.isFinite(n) ? n : 0);

function loginCollector(status: NetmonResult<{ collectors: CollectorStatus[] }>): CollectorStatus | undefined {
  return status.ok ? status.data.collectors.find((c) => c.name === 'login-events') : undefined;
}

// Stacked inline-SVG columns (success, failure, locked from the bottom), the
// inbound chart idiom with one <title> tooltip per bucket.
function LoginTimeline({ points, daily, fmt, t }: { points: LoginTimelineBucket[]; daily: boolean; fmt: Formatters; t: Translate }) {
  // 1-day buckets start at UTC midnight (02:00 in Zurich): label the date only.
  const at = (iso: string) => (daily ? fmt.utcDate(iso) : fmt.time(iso));
  const total = (p: LoginTimelineBucket) => count(p.success) + count(p.failure) + count(p.locked);
  const max = points.reduce((m, p) => Math.max(m, total(p)), 0);
  const barW = 10;
  const height = 64;
  const label = t('logins.timeline');
  return (
    <div style={cardStyle}>
      <p style={{ ...monoLabel, fontSize: 'var(--fs-12)', marginBottom: '.75rem' }}>{label}</p>
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${Math.max(points.length, 1) * barW} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', width: '100%', height, background: 'var(--n-10)' }}
      >
        {points.map((p, i) => {
          let y = height;
          return (
            <g key={p.bucketStart}>
              <title>
                {`${at(p.bucketStart)} · ${t('logins.success')} ${fmt.num(count(p.success))} · ${t('logins.failure')} ${fmt.num(count(p.failure))} · ${t('logins.locked')} ${fmt.num(count(p.locked))}`}
              </title>
              {LOGIN_OUTCOMES.map((o) => {
                const v = count(p[o]);
                if (v === 0 || max === 0) return null;
                const h = Math.max((v / max) * height, 1);
                y -= h;
                return <rect key={o} x={i * barW + 1} y={y} width={barW - 2} height={h} fill={LOGIN_COLORS[o]} />;
              })}
            </g>
          );
        })}
      </svg>
      {points.length > 0 && (
        <div style={{ ...noteStyle, display: 'flex', justifyContent: 'space-between', marginTop: '.35rem' }}>
          <span>{at(points[0].bucketStart)}</span>
          <span>{at(points[points.length - 1].bucketStart)}</span>
        </div>
      )}
      <div style={{ ...noteStyle, display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '.35rem' }}>
        {LOGIN_OUTCOMES.map((o) => (
          <span key={o} style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem' }}>
            <span aria-hidden style={{ width: 12, height: 2, background: LOGIN_COLORS[o], display: 'inline-block' }} />
            {t(`logins.${o}`)}
          </span>
        ))}
      </div>
    </div>
  );
}

function LoginOutcomeBadge({ outcome, t }: { outcome: string; t: Translate }) {
  if (outcome === 'success') return <Tag blue>{t('logins.success')}</Tag>;
  if (outcome === 'failure') return <span style={flagStyle}>{t('logins.failure')}</span>;
  if (outcome === 'locked') return <span style={{ ...flagStyle, borderColor: 'var(--status-wip)', color: 'var(--status-wip-ink)' }}>{t('logins.locked')}</span>;
  return <Tag>{outcome}</Tag>;
}

// Private or missing client IPs are never enriched, so `/ips/{ip}` 404s for
// them: they stay plain text.
function LoginIp({ ip, range }: { ip: string | null; range: NetworkRange }) {
  if (!ip) return <>—</>;
  return isPublicIp(ip) ? <IpLink ip={ip} range={range} /> : <>{ip}</>;
}

function Reputation({ blocklisted, abuseScore, t }: { blocklisted: boolean; abuseScore: number | null; t: Translate }) {
  if (!blocklisted && typeof abuseScore !== 'number') return <>—</>;
  return (
    <>
      {blocklisted && <span style={flagStyle}>{t('inbound.blocklisted')}</span>}{' '}
      {typeof abuseScore === 'number' && t('inbound.abuseScoreValue', { score: abuseScore })}
    </>
  );
}

function LoginSummaryBlock({
  summary,
  pageWindow,
  range,
  fmt,
  t,
}: {
  summary: LoginSummary;
  pageWindow: TimeWindow;
  range: NetworkRange;
  fmt: Formatters;
  t: Translate;
}) {
  const { totals, byIp, bySubject } = summary;
  // The summary is asked for the top 50 (§7.1 max): a full list may be cut off.
  const full = (n: number) => (n >= 50 ? t('logins.atLeast', { count: fmt.num(n) }) : fmt.num(n));
  const right: CSSProperties = { ...tdStyle, textAlign: 'right' };
  return (
    <div style={{ display: 'grid', gap: '.75rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '.75rem' }}>
        <StatTile label={t('logins.success')} value={fmt.num(totals.success)} />
        <StatTile label={t('logins.failure')} value={fmt.num(totals.failure)} />
        <StatTile label={t('logins.locked')} value={fmt.num(totals.locked)} />
        <StatTile label={t('logins.sourceIps')} value={full(byIp.length)} />
        <StatTile label={t('logins.accounts')} value={full(bySubject.length)} />
      </div>
      <p style={noteStyle}>{t('logins.listedNote')}</p>
      <LoginTimeline {...fillLoginTimeline(summary.timeline, pageWindow)} fmt={fmt} t={t} />

      <SubBlock id="netmon-logins-ips" title={t('logins.byIp')}>
        {byIp.length === 0 ? (
          <p style={noteStyle}>{t('empty')}</p>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th style={thStyle}>{t('inbound.ip')}</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>{t('logins.failure')}</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>{t('logins.locked')}</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>{t('logins.success')}</th>
                <th style={thStyle}>{t('inbound.country')}</th>
                <th style={thStyle}>{t('inbound.reputation')}</th>
              </tr>
            </thead>
            <tbody>
              {byIp.map((r) => (
                <tr key={r.ip}>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                    <LoginIp ip={r.ip} range={range} />
                  </td>
                  <td style={right}>{fmt.num(r.failure)}</td>
                  <td style={right}>{fmt.num(r.locked)}</td>
                  <td style={right}>{fmt.num(r.success)}</td>
                  <td style={tdStyle} title={fmt.country(r.country)}>
                    {r.country ?? '—'}
                  </td>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                    <Reputation blocklisted={r.blocklisted === true} abuseScore={r.abuseScore} t={t} />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </SubBlock>

      <SubBlock id="netmon-logins-accounts" title={t('logins.bySubject')}>
        {bySubject.length === 0 ? (
          <p style={noteStyle}>{t('empty')}</p>
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <th style={thStyle}>{t('logins.account')}</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>{t('logins.success')}</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>{t('logins.failureSameHmac')}</th>
                </tr>
              </thead>
              <tbody>
                {bySubject.map((r) => (
                  <tr key={r.subject}>
                    <td style={tdStyle}>{r.subject}</td>
                    <td style={right}>{fmt.num(r.success)}</td>
                    <td style={right}>{fmt.num(r.failureSameHmac)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <p style={noteStyle}>{t('logins.bySubjectNote')}</p>
          </>
        )}
      </SubBlock>
    </div>
  );
}

function LoginEventsBlock({
  result,
  range,
  ip,
  lgOutcome,
  lgCursor,
  eventsWindow,
  fw,
  fmt,
  t,
}: {
  result: NetmonResult<LoginEventsPage>;
  range: NetworkRange;
  ip?: string;
  lgOutcome?: LoginOutcome;
  lgCursor?: string;
  eventsWindow: TimeWindow;
  /** The firewall section's paging state, kept by every logins link. */
  fw: Pick<LinkState, 'fwCursor' | 'fwWindow'>;
  fmt: Formatters;
  t: Translate;
}) {
  const hash = 'netmon-logins';
  const newest = (
    <Link href={pageHref({ range, ip, ...fw, lgOutcome, hash })} style={chipBase}>
      {t('inbound.firewall.newest')}
    </Link>
  );
  const filters = (
    <nav aria-label={t('logins.filter')} style={{ display: 'flex', gap: '.35rem', flexWrap: 'wrap' }}>
      {([undefined, ...LOGIN_OUTCOMES] as const).map((o) => (
        <Link
          key={o ?? 'all'}
          href={pageHref({ range, ip, ...fw, lgOutcome: o, hash })}
          aria-current={o === lgOutcome ? 'page' : undefined}
          style={{ ...chipBase, padding: '.2rem .6rem', ...(o === lgOutcome ? chipActive : {}) }}
        >
          {o ? t(`logins.${o}`) : t('logins.all')}
        </Link>
      ))}
    </nav>
  );
  let body: ReactNode;
  if (!result.ok && lgCursor && result.kind === 'problem' && result.status === 400) {
    // A stale or foreign cursor: offer the way back instead of a bare error.
    body = (
      <>
        <p role="status" style={noteStyle}>
          {t('logins.invalidPage')}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{newest}</div>
      </>
    );
  } else if (!result.ok) {
    body = <Failure result={result} t={t} />;
  } else {
    const items: LoginEvent[] = result.data.items;
    body = (
      <>
        {items.length === 0 ? (
          <p style={noteStyle}>{t('empty')}</p>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th style={thStyle}>{t('inbound.firewall.time')}</th>
                <th style={thStyle}>{t('logins.outcome')}</th>
                <th style={thStyle}>{t('inbound.ip')}</th>
                <th style={thStyle}>{t('logins.ipSource')}</th>
                <th style={thStyle}>{t('inbound.country')}</th>
                <th style={thStyle}>{t('logins.account')}</th>
                <th style={thStyle} title={t('logins.usernameTagHint')}>
                  {t('logins.usernameTag')}
                </th>
                <th style={thStyle}>{t('logins.userAgent')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e, i) => (
                <tr key={`${e.occurredAt}-${i}`}>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{fmt.time(e.occurredAt)}</td>
                  <td style={tdStyle}>
                    <LoginOutcomeBadge outcome={e.outcome} t={t} />
                  </td>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                    <LoginIp ip={e.clientIp} range={range} />{' '}
                    {e.blocklisted === true && <span style={flagStyle}>{t('inbound.blocklisted')}</span>}
                  </td>
                  <td style={tdStyle}>{e.ipSource ?? '—'}</td>
                  <td style={tdStyle} title={fmt.country(e.country)}>
                    {e.country ?? '—'}
                  </td>
                  <td style={tdStyle}>{e.subject ?? '—'}</td>
                  <td style={tdStyle}>{e.usernameHmacPrefix?.slice(0, 8) || '—'}</td>
                  <td
                    style={{ ...tdStyle, maxWidth: '18rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    title={e.userAgent ?? undefined}
                  >
                    {e.userAgent ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <p style={noteStyle}>{t('logins.eventsNote')}</p>
        {(lgCursor || result.data.nextCursor) && (
          <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end' }}>
            {lgCursor && newest}
            {result.data.nextCursor && (
              <Link
                href={pageHref({ range, ip, ...fw, lgOutcome, lgCursor: result.data.nextCursor, lgWindow: eventsWindow, hash })}
                style={chipBase}
              >
                {t('inbound.firewall.older')}
              </Link>
            )}
          </div>
        )}
      </>
    );
  }
  return (
    <SubBlock id="netmon-logins-events" title={t('logins.events')} aside={filters}>
      {body}
    </SubBlock>
  );
}

export function LoginsSection({
  summary,
  events,
  status,
  pageWindow,
  eventsWindow,
  range,
  ip,
  lgOutcome,
  lgCursor,
  fw,
  fmt,
  t,
}: {
  summary: NetmonResult<LoginSummary>;
  events: NetmonResult<LoginEventsPage>;
  status: NetmonResult<{ collectors: CollectorStatus[] }>;
  pageWindow: TimeWindow;
  eventsWindow: TimeWindow;
  range: NetworkRange;
  ip?: string;
  lgOutcome?: LoginOutcome;
  lgCursor?: string;
  fw: Pick<LinkState, 'fwCursor' | 'fwWindow'>;
  fmt: Formatters;
  t: Translate;
}) {
  const collector = loginCollector(status);
  // `partial` (homelab#134 amendment): the run stored what it could and
  // skipped malformed outbox rows. A warning, not "no data yet".
  const partial = collector?.consecutiveFailures === 0 && collector.lastErrorCode === 'partial';
  const credentials = collector ? isLoginCredentialsFailure(collector) : false;

  let body: ReactNode;
  if (isNotDeployed(summary) && isNotDeployed(events)) {
    // data-service without the NM-4 read API (homelab-data-service#17).
    body = <p style={noteStyle}>{t('notYetAvailable', { subproject: 'NM-4' })}</p>;
  } else {
    // "No data yet" only when provable: nothing recorded in the window, no
    // filter/paging in play, and the collector has no source data
    // (`upstream` with 0 failures = auth-service's outbox is disabled).
    const nothing =
      summary.ok &&
      count(summary.data.totals.success) + count(summary.data.totals.failure) + count(summary.data.totals.locked) === 0 &&
      events.ok &&
      events.data.items.length === 0 &&
      !lgOutcome &&
      !lgCursor;
    const disabled = collector !== undefined && !collector.enabled;
    // A failing collector (e.g. `credentials` before its first success) is an
    // outage shown in the status strip, not "no data yet".
    const failing = collector !== undefined && collector.consecutiveFailures > 0;
    if (nothing && !failing && hasNoSourceData(status, 'login-events')) {
      body = (
        <p role="status" style={noteStyle}>
          {t('logins.noDataYet')}
        </p>
      );
    } else if (nothing && failing) {
      // The collector cannot back up "no logins": say so instead. The
      // credentials case already shows its configuration hint above.
      body = credentials ? null : (
        <p role="status" style={noteStyle}>
          {t('logins.failingHint')}
        </p>
      );
    } else if (nothing) {
      body = (
        <>
          <p style={noteStyle}>{t('logins.empty')}</p>
          {disabled && <p style={noteStyle}>{t('logins.disabledHint')}</p>}
        </>
      );
    } else {
      body = (
        <>
          {!summary.ok ? (
            <Failure result={summary} t={t} />
          ) : (
            <LoginSummaryBlock summary={summary.data} pageWindow={pageWindow} range={range} fmt={fmt} t={t} />
          )}
          <LoginEventsBlock
            result={events}
            range={range}
            ip={ip}
            lgOutcome={lgOutcome}
            lgCursor={lgCursor}
            eventsWindow={eventsWindow}
            fw={fw}
            fmt={fmt}
            t={t}
          />
        </>
      );
    }
  }
  return (
    <Section id="netmon-logins" title={t('logins.title')} aside={partial ? <Tag>{t('status.warning.partial')}</Tag> : undefined}>
      <p style={{ fontSize: 'var(--fs-14)', color: 'var(--n-60)', lineHeight: 1.5, maxWidth: '44rem' }}>{t('logins.subtitle')}</p>
      {partial && <p style={noteStyle}>{t('status.warningHint.partial')}</p>}
      {credentials && <p style={noteStyle}>{t('logins.credentialsHint')}</p>}
      {body}
    </Section>
  );
}
