// Firewall events of /dashboard/network (NM-1, #61). The table is also used by
// the IP panel.
import { Link } from '@/i18n/navigation';
import { Tag } from '@/components/ui/Tag';
import type { FirewallEvent, FirewallEventsPage, LoginOutcome, NetmonResult, TimeWindow } from '@/lib/netmon/client';
import {
  pageHref,
  noteStyle,
  chipBase,
  thStyle,
  tdStyle,
  flagStyle,
  Failure,
  Section,
  TableWrap,
  IpLink,
  type NetworkRange,
  type Translate,
  type Formatters,
} from './shared';

export function FirewallTable({
  items,
  range,
  fmt,
  t,
}: {
  items: FirewallEvent[];
  range: NetworkRange;
  fmt: Formatters;
  t: Translate;
}) {
  if (items.length === 0) return <p style={noteStyle}>{t('empty')}</p>;
  return (
    <TableWrap>
      <thead>
        <tr>
          <th style={thStyle}>{t('inbound.firewall.time')}</th>
          <th style={thStyle}>{t('inbound.firewall.ip')}</th>
          <th style={thStyle}>{t('inbound.country')}</th>
          <th style={thStyle}>{t('inbound.firewall.action')}</th>
          <th style={thStyle}>{t('inbound.firewall.source')}</th>
          <th style={thStyle}>{t('inbound.firewall.rule')}</th>
          <th style={thStyle}>{t('inbound.firewall.request')}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((e, i) => (
          <tr key={e.rayName ?? `${e.occurredAt}-${i}`}>
            <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{fmt.time(e.occurredAt)}</td>
            <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
              <IpLink ip={e.clientIp} range={range} />{' '}
              {e.blocklisted && <span style={flagStyle}>{t('inbound.blocklisted')}</span>}
            </td>
            <td style={tdStyle} title={fmt.country(e.country)}>
              {e.country ?? '—'}
            </td>
            <td style={tdStyle}>
              <Tag blue={e.action !== 'block'}>{e.action}</Tag>
            </td>
            <td style={tdStyle}>{e.securitySource ?? '—'}</td>
            <td style={{ ...tdStyle, maxWidth: '10rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.ruleId ?? undefined}>
              {e.ruleId ?? '—'}
            </td>
            <td style={{ ...tdStyle, maxWidth: '22rem', overflowWrap: 'anywhere' }}>
              {[e.method, e.host, e.path].filter(Boolean).join(' ') || '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

export function FirewallSection({
  firewall,
  firewallWindow,
  range,
  ip,
  fwCursor,
  lgOutcome,
  lgCursor,
  lgWindow,
  fmt,
  t,
}: {
  firewall: NetmonResult<FirewallEventsPage>;
  firewallWindow: TimeWindow;
  range: NetworkRange;
  ip?: string;
  fwCursor?: string;
  lgOutcome?: LoginOutcome;
  lgCursor?: string;
  lgWindow?: TimeWindow;
  fmt: Formatters;
  t: Translate;
}) {
  return (
    <Section id="netmon-firewall" title={t('inbound.firewall.title')}>
      {!firewall.ok ? (
        <Failure result={firewall} t={t} />
      ) : (
        <div style={{ display: 'grid', gap: '.75rem' }}>
          <FirewallTable items={firewall.data.items} range={range} fmt={fmt} t={t} />
          {(fwCursor || firewall.data.nextCursor) && (
            <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end' }}>
              {fwCursor && (
                <Link href={pageHref({ range, ip, lgOutcome, lgCursor, lgWindow })} style={chipBase}>
                  {t('inbound.firewall.newest')}
                </Link>
              )}
              {firewall.data.nextCursor && (
                <Link
                  href={pageHref({
                    range,
                    ip,
                    fwCursor: firewall.data.nextCursor,
                    fwWindow: firewallWindow,
                    lgOutcome,
                    lgCursor,
                    lgWindow,
                  })}
                  style={chipBase}
                >
                  {t('inbound.firewall.older')}
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
