// Collector status strip of /dashboard/network.
import { StatusDot, type DotStatus } from '@/components/ui/StatusDot';
import { Tag } from '@/components/ui/Tag';
import type { CollectorStatus, NetmonResult } from '@/lib/netmon/client';
import {
  cardStyle,
  noteStyle,
  Failure,
  Section,
  isLoginCredentialsFailure,
  type Translate,
  type Formatters,
} from './shared';

function collectorDot(c: CollectorStatus): { status: DotStatus; key: 'disabled' | 'stale' | 'failing' | 'ok' } {
  if (!c.enabled) return { status: 'unknown', key: 'disabled' };
  if (c.stale) return { status: 'offline', key: 'stale' };
  if (c.consecutiveFailures > 0) return { status: 'wip', key: 'failing' };
  return { status: 'online', key: 'ok' };
}

// Warning codes on a successful run (§7.2 + homelab#134 amendment): the run
// counted as a success, so the dot stays on freshness and a badge names the
// warning. Unknown codes get the generic badge.
const KNOWN_WARNINGS = new Set(['upstream', 'truncated', 'partial']);

function CollectorWarning({ code, t }: { code: string; t: Translate }) {
  const known = KNOWN_WARNINGS.has(code);
  return (
    <p style={{ ...noteStyle, display: 'flex', alignItems: 'center', gap: '.4rem', flexWrap: 'wrap', marginTop: '.3rem' }}>
      <Tag>{known ? t(`status.warning.${code}`) : t('status.warning.generic')}</Tag>
      <span>{known ? t(`status.warningHint.${code}`) : t('status.warningHint.generic', { code })}</span>
    </p>
  );
}

export function StatusStrip({ result, fmt, t }: { result: NetmonResult<{ collectors: CollectorStatus[] }>; fmt: Formatters; t: Translate }) {
  return (
    <Section id="netmon-status" title={t('status.title')}>
      {!result.ok ? (
        <Failure result={result} t={t} />
      ) : result.data.collectors.length === 0 ? (
        <p style={noteStyle}>{t('status.none')}</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '.75rem' }}>
          {result.data.collectors.map((c) => {
            const dot = collectorDot(c);
            return (
              <div key={c.name} style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '.4rem' }}>
                  <StatusDot status={dot.status} />
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--fs-12)', fontWeight: 500, color: 'var(--n-100)' }}>{c.name}</span>
                  <span style={{ ...noteStyle, marginLeft: 'auto' }}>{t(`status.${dot.key}`)}</span>
                </div>
                <p style={noteStyle}>
                  {c.lastSuccessAt ? t('status.lastSuccess', { time: fmt.time(c.lastSuccessAt) }) : t('status.neverSucceeded')}
                </p>
                {c.consecutiveFailures > 0 && (
                  <p style={noteStyle}>
                    {t('status.failures', { count: c.consecutiveFailures })}
                    {c.lastErrorCode ? ` · ${t('status.error', { code: c.lastErrorCode })}` : ''}
                  </p>
                )}
                {c.consecutiveFailures === 0 && c.lastErrorCode && <CollectorWarning code={c.lastErrorCode} t={t} />}
                {isLoginCredentialsFailure(c) && <p style={{ ...noteStyle, marginTop: '.3rem' }}>{t('logins.credentialsHint')}</p>}
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
