// Egress section of /dashboard/network (NM-2, #63).
import type { ReactNode } from 'react';
import { Tag } from '@/components/ui/Tag';
import type { CollectorStatus, EgressFlow, EgressTopResponse, NetmonResult } from '@/lib/netmon/client';
import {
  noteStyle,
  thStyle,
  tdStyle,
  Failure,
  Section,
  BarList,
  StatTile,
  TableWrap,
  IpLink,
  SubBlock,
  isNotDeployed,
  hasNoSourceData,
  isPublicIp,
  type NetworkRange,
  type Translate,
  type Formatters,
} from './shared';

const flowBytes = (f: EgressFlow) =>
  (Number.isFinite(f.bytesSent) ? f.bytesSent : 0) + (Number.isFinite(f.bytesReceived) ? f.bytesReceived : 0);

// Host processes have no namespace/workload (§3.3). A pod whose workload
// could not be derived falls back to its container, still namespaced.
function workloadLabel(f: EgressFlow, t: Translate): string {
  const name = f.workload ?? f.container;
  if (!name) return f.namespace ? `${f.namespace}/${t('egress.hostProcess')}` : t('egress.hostProcess');
  return f.namespace ? `${f.namespace}/${name}` : name;
}

// Group identity is the (namespace, workload) pair — or (namespace,
// container) without a workload — never the display label, so groups from
// different namespaces cannot merge.
const workloadKey = (f: EgressFlow) => JSON.stringify([f.namespace, f.workload, f.workload === null ? f.container : null]);

const flowKey = (f: EgressFlow) => JSON.stringify([f.namespace, f.workload, f.container, f.destinationIp, f.destinationPort]);

function EgressDestination({ flow, range }: { flow: EgressFlow; range: NetworkRange }) {
  const ip = flow.destinationIp;
  const ipNode = isPublicIp(ip) ? <IpLink ip={ip} range={range} /> : <>{ip}</>;
  const address = ip.includes(':') ? (
    <>
      [{ipNode}]:{flow.destinationPort}
    </>
  ) : (
    <>
      {ipNode}:{flow.destinationPort}
    </>
  );
  if (!flow.fqdn) return address;
  return (
    <>
      <span style={{ color: 'var(--n-100)', overflowWrap: 'anywhere' }}>{flow.fqdn}</span>
      <br />
      <span style={noteStyle}>{address}</span>
    </>
  );
}

function EgressTable({ rows, range, fmt, t }: { rows: EgressFlow[]; range: NetworkRange; fmt: Formatters; t: Translate }) {
  const bytesCell = (n: number) => (
    <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }} title={Number.isFinite(n) ? t('egress.bytesExact', { bytes: fmt.num(n) }) : undefined}>
      {fmt.bytes(n)}
    </td>
  );
  return (
    <TableWrap>
      <thead>
        <tr>
          <th style={thStyle}>{t('egress.destination')}</th>
          <th style={thStyle}>{t('egress.container')}</th>
          <th style={thStyle}>{t('egress.node')}</th>
          <th style={{ ...thStyle, textAlign: 'right' }}>{t('egress.bytesSent')}</th>
          <th style={{ ...thStyle, textAlign: 'right' }}>{t('egress.bytesReceived')}</th>
          <th style={{ ...thStyle, textAlign: 'right' }}>{t('egress.connects')}</th>
          <th style={{ ...thStyle, textAlign: 'right' }}>{t('egress.failedConnects')}</th>
          <th style={thStyle}>{t('egress.firstSeen')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((f) => (
          <tr key={flowKey(f)}>
            <td style={{ ...tdStyle, minWidth: '14rem' }}>
              <EgressDestination flow={f} range={range} />
              {f.isNew && (
                <>
                  {' '}
                  <span title={t('egress.newHint')}>
                    <Tag blue>{t('egress.new')}</Tag>
                  </span>
                </>
              )}
            </td>
            <td style={tdStyle}>{f.container ?? '—'}</td>
            <td style={tdStyle}>{f.node ?? '—'}</td>
            {bytesCell(f.bytesSent)}
            {bytesCell(f.bytesReceived)}
            <td style={{ ...tdStyle, textAlign: 'right' }}>{fmt.num(f.connects)}</td>
            <td style={{ ...tdStyle, textAlign: 'right' }}>{fmt.num(f.failedConnects)}</td>
            <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{fmt.time(f.firstSeenInWindow)}</td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

export function EgressSection({
  result,
  status,
  range,
  fmt,
  t,
}: {
  result: NetmonResult<EgressTopResponse>;
  status: NetmonResult<{ collectors: CollectorStatus[] }>;
  range: NetworkRange;
  fmt: Formatters;
  t: Translate;
}) {
  let body: ReactNode;
  if (isNotDeployed(result)) {
    // data-service without the NM-2 read API (homelab-data-service#16).
    body = <p style={noteStyle}>{t('notYetAvailable', { subproject: 'NM-2' })}</p>;
  } else if (!result.ok) {
    body = <Failure result={result} t={t} />;
  } else if (result.data.items.length === 0) {
    // A plain empty success does not prove the node agent is missing, so
    // "no data yet" is claimed only per `hasNoSourceData` (never succeeded,
    // or succeeded with the `upstream` "no series" warning).
    const neverCollected = hasNoSourceData(status, 'egress');
    // A disabled collector explains the empty result itself; do not point
    // at the node agent then.
    const disabled = status.ok && status.data.collectors.some((c) => c.name === 'egress' && !c.enabled);
    body = neverCollected ? (
      <p role="status" style={noteStyle}>
        {t('egress.noDataYet')}
      </p>
    ) : (
      <>
        <p style={noteStyle}>{t('empty')}</p>
        <p style={noteStyle}>{t(disabled ? 'egress.disabledHint' : 'egress.emptyHint')}</p>
      </>
    );
  } else {
    const items = result.data.items;
    // Group per workload, largest total first; rows keep bytes order.
    const groups = new Map<string, { key: string; label: string; total: number; rows: EgressFlow[] }>();
    for (const f of items) {
      const key = workloadKey(f);
      const g = groups.get(key) ?? { key, label: workloadLabel(f, t), total: 0, rows: [] };
      g.total += flowBytes(f);
      g.rows.push(f);
      groups.set(key, g);
    }
    const sorted = [...groups.values()].sort((a, b) => b.total - a.total);
    for (const g of sorted) g.rows.sort((a, b) => flowBytes(b) - flowBytes(a));
    const sum = (k: 'bytesSent' | 'bytesReceived') => items.reduce((acc, f) => acc + (Number.isFinite(f[k]) ? f[k] : 0), 0);
    body = (
      <div style={{ display: 'grid', gap: '.75rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '.75rem' }}>
          <StatTile label={t('egress.flows')} value={fmt.num(items.length)} />
          <StatTile label={t('egress.newFlows')} value={fmt.num(items.filter((f) => f.isNew).length)} />
          <StatTile label={t('egress.bytesSent')} value={fmt.bytes(sum('bytesSent'))} />
          <StatTile label={t('egress.bytesReceived')} value={fmt.bytes(sum('bytesReceived'))} />
        </div>
        <p style={noteStyle}>{t('egress.fromListedRows', { count: items.length })}</p>
        <BarList
          title={t('egress.topWorkloads')}
          rows={sorted.slice(0, 10).map((g) => ({ key: g.key, label: g.label, value: g.total }))}
          fmt={{ ...fmt, num: fmt.bytes }}
          emptyText={t('empty')}
        />
        <p style={noteStyle}>{t('egress.note')}</p>
        {sorted.map((g, i) => (
          <SubBlock
            key={g.key}
            id={`netmon-egress-${i}`}
            title={g.label}
            aside={<span style={noteStyle}>{fmt.bytes(g.total)}</span>}
          >
            <EgressTable rows={g.rows} range={range} fmt={fmt} t={t} />
          </SubBlock>
        ))}
      </div>
    );
  }
  return (
    <Section id="netmon-egress" title={t('egress.title')}>
      <p style={{ fontSize: 'var(--fs-14)', color: 'var(--n-60)', lineHeight: 1.5, maxWidth: '44rem' }}>{t('egress.subtitle')}</p>
      {body}
    </Section>
  );
}
