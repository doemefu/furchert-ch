// IP detail panel of /dashboard/network (`?ip=`).
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import type { IpDetail, NetmonResult } from '@/lib/netmon/client';
import { FirewallTable } from './FirewallSection';
import {
  asnLabel,
  pageHref,
  requestLinkState,
  monoLabel,
  cardStyle,
  noteStyle,
  chipBase,
  flagStyle,
  Failure,
  Section,
  BarList,
  type NetworkRange,
  type Translate,
  type Formatters,
} from './shared';

export function IpPanel({
  ip,
  invalidIp,
  result,
  range,
  detailRange,
  fmt,
  t,
}: {
  ip?: string;
  invalidIp: boolean;
  result: NetmonResult<IpDetail> | null;
  range: NetworkRange;
  detailRange: NetworkRange;
  fmt: Formatters;
  t: Translate;
}) {
  const close = (
    <Link href={pageHref({ range, lgOutcome: requestLinkState().lgOutcome })} style={{ ...chipBase, padding: '.2rem .6rem', marginLeft: 'auto' }}>
      {t('ip.close')}
    </Link>
  );
  let body: ReactNode;
  if (invalidIp) {
    body = <p style={noteStyle}>{t('ip.invalid')}</p>;
  } else if (!result) {
    body = null;
  } else if (!result.ok) {
    body =
      result.kind === 'problem' && result.status === 404 ? (
        <p style={noteStyle}>{t('ip.notFound')}</p>
      ) : result.kind === 'problem' && result.status === 400 ? (
        <p style={noteStyle}>{t('ip.invalid')}</p>
      ) : (
        <Failure result={result} t={t} />
      );
  } else {
    const d = result.data;
    const facts: Array<[string, ReactNode]> = [
      [t('ip.firstSeen'), fmt.time(d.firstSeen)],
      [t('ip.lastSeen'), fmt.time(d.lastSeen)],
      [t('ip.seenIn'), d.seenIn.length > 0 ? d.seenIn.join(', ') : '—'],
      [t('inbound.country'), fmt.country(d.country)],
      [t('inbound.asn'), asnLabel(d.asn, d.asnOrg)],
      [
        t('ip.abuseScore'),
        d.abuseIpDb
          ? `${fmt.num(d.abuseIpDb.score)} · ${t('ip.abuseReports', { count: d.abuseIpDb.reports })} · ${fmt.time(d.abuseIpDb.checkedAt)}`
          : t('ip.notChecked'),
      ],
      [t('inbound.requests'), d.inbound ? fmt.num(d.inbound.requests) : '—'],
    ];
    if (d.logins) {
      facts.push([t('ip.logins'), t('ip.loginsValue', { success: d.logins.success, failure: d.logins.failure, locked: d.logins.locked })]);
    }
    if (d.lan) {
      facts.push([t('ip.lan'), t('ip.lanValue', { ufwBlocks: d.lan.ufwBlocks, sshFailed: d.lan.sshFailed })]);
    }
    body = (
      <div style={{ display: 'grid', gap: '.75rem' }}>
        <p style={noteStyle}>{t('ip.window', { window: t(`window.${detailRange}`) })}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '.75rem' }}>
          <div style={cardStyle}>
            <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '.35rem .75rem' }}>
              {facts.map(([k, v]) => (
                <div key={k} style={{ display: 'contents' }}>
                  <dt style={{ ...monoLabel, fontSize: 'var(--fs-12)' }}>{k}</dt>
                  <dd style={{ fontFamily: 'var(--mono)', fontSize: 'var(--fs-12)', color: 'var(--n-80)', overflowWrap: 'anywhere' }}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div style={cardStyle}>
            <p style={{ ...monoLabel, fontSize: 'var(--fs-12)', marginBottom: '.5rem' }}>{t('ip.blocklists')}</p>
            {d.blocklists.length === 0 ? (
              <p style={noteStyle}>{t('ip.noBlocklists')}</p>
            ) : (
              <ul style={{ listStyle: 'none', display: 'grid', gap: '.35rem' }}>
                {d.blocklists.map((b) => (
                  <li key={`${b.list}-${b.cidr}`} style={{ fontFamily: 'var(--mono)', fontSize: 'var(--fs-12)', color: 'var(--n-80)' }}>
                    <span style={{ ...flagStyle, textTransform: 'none', letterSpacing: 0 }}>{b.list}</span> {b.cidr}
                    <span style={{ ...noteStyle, marginLeft: '.5rem' }}>{fmt.time(b.fetchedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {d.inbound && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '.75rem' }}>
            <BarList
              title={t('inbound.hosts')}
              rows={d.inbound.topHosts.map((h) => ({ key: h.host, label: h.host, value: h.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
            <BarList
              title={t('inbound.paths')}
              rows={d.inbound.topPaths.map((p) => ({ key: `${p.host}${p.path}`, label: `${p.host}${p.path}`, value: p.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
            <BarList
              title={t('inbound.statuses')}
              rows={d.inbound.statuses.map((s) => ({ key: String(s.status), label: String(s.status), value: s.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
          </div>
        )}
        <p style={{ ...monoLabel, fontSize: 'var(--fs-12)' }}>{t('inbound.firewall.title')}</p>
        <FirewallTable items={d.firewallEvents} range={range} fmt={fmt} t={t} />
      </div>
    );
  }

  return (
    <Section
      id="netmon-ip"
      title={t('ip.title')}
      aside={
        <>
          {ip && <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--fs-13)', color: 'var(--n-100)' }}>{ip}</span>}
          {close}
        </>
      }
    >
      {body}
    </Section>
  );
}
