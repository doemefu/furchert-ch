// Inbound section of /dashboard/network (NM-1, #61).
import { Tag } from '@/components/ui/Tag';
import type { InboundSummary, NetmonResult, TimeWindow } from '@/lib/netmon/client';
import { niceCeil, slotBuckets } from './chartScale';
import {
  asnLabel,
  monoLabel,
  cardStyle,
  noteStyle,
  thStyle,
  tdStyle,
  flagStyle,
  Failure,
  Section,
  BarList,
  TableWrap,
  IpLink,
  type NetworkRange,
  type Translate,
  type Formatters,
} from './shared';

// Main inbound chart (#179): requests per hour (≤ 7 d window) or UTC day, one
// slot per time step so the x axis is proportional to time. The only
// --blue-base series on the page. A slot without a bucket is a gap, not a zero
// (the API lists buckets with data only); the first (partial) and last
// (ongoing) slots are drawn lighter. Inline SVG, y/x labels are HTML so the
// stretched viewBox does not distort the text.
function InboundChart({
  summary,
  window,
  range,
  fmt,
  t,
}: {
  summary: InboundSummary;
  window: TimeWindow;
  range: NetworkRange;
  fmt: Formatters;
  t: Translate;
}) {
  const label = t('inbound.timeline');
  const req = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
  const r = slotBuckets(summary.timeline, window);
  const at = (ms: number) => (r.daily ? fmt.utcDate(new Date(ms).toISOString()) : fmt.time(new Date(ms).toISOString()));

  interface Bar {
    key: string;
    ms: number;
    value: number | null;
    partial: boolean;
    ongoing: boolean;
  }
  let bars: Bar[];
  if (r.aligned) {
    bars = r.slots.map((s) => ({
      key: String(s.start),
      ms: s.start,
      value: s.point ? req(s.point.requests) : null,
      partial: s.partial,
      ongoing: s.ongoing,
    }));
  } else {
    // Buckets that do not fit the window's slots: equal-width bars over the
    // sorted raw buckets.
    bars = r.points
      .map((p) => ({ key: p.bucketStart, ms: Date.parse(p.bucketStart), value: req(p.requests) as number | null, partial: false, ongoing: false }))
      .sort((x, y) => x.ms - y.ms);
  }

  const niceMax = niceCeil(bars.reduce((m, x) => Math.max(m, x.value ?? 0), 0));
  const n = bars.length;
  const hasGap = bars.some((x) => x.value === null);
  const title = (x: Bar) => {
    const when = Number.isFinite(x.ms) ? at(x.ms) : '—';
    const flag = x.ongoing ? ` · ${t('inbound.ongoing')}` : x.partial ? ` · ${t('inbound.partial')}` : '';
    return x.value === null ? `${when} · ${t('inbound.gapHint')}` : `${when} · ${fmt.num(x.value)}${flag}`;
  };
  const xLabels = n === 0 ? [] : Array.from(new Set([0, Math.floor((n - 1) / 2), n - 1]));
  const yLabels: Array<{ top: string; text: string }> = [{ top: '0%', text: fmt.num(niceMax) }];
  if (Number.isInteger(niceMax / 2)) yLabels.push({ top: '50%', text: fmt.num(niceMax / 2) });
  yLabels.push({ top: '100%', text: fmt.num(0) });

  return (
    <div style={cardStyle}>
      <p style={{ ...monoLabel, fontSize: 'var(--fs-12)', marginBottom: '.35rem' }}>{label}</p>
      <p style={{ fontFamily: 'var(--sans)', fontSize: 'var(--fs-24)', fontWeight: 500, letterSpacing: '-.01em', color: 'var(--n-100)', fontVariantNumeric: 'tabular-nums' }}>
        {summary.totals.sampled ? '≈ ' : ''}
        {fmt.num(summary.totals.requests)}
      </p>
      <p style={{ ...noteStyle, marginBottom: 0 }}>
        {`${fmt.num(summary.totals.uniqueClientIps)} ${t('inbound.uniqueIps')} · ${t(`window.${range}`)}`}
      </p>
      {n === 0 ? (
        <p style={{ ...noteStyle, marginTop: '1rem' }}>{t('empty')}</p>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '3rem 1fr', columnGap: '.5rem', paddingTop: '.5rem', marginTop: '.75rem' }}>
            <div className="netmon-chart-plot" aria-hidden style={{ position: 'relative' }}>
              {yLabels.map((y) => (
                <span
                  key={y.top}
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: y.top,
                    transform: 'translateY(-50%)',
                    fontFamily: 'var(--mono)',
                    fontSize: 'var(--fs-12)',
                    lineHeight: 1,
                    color: 'var(--n-40)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {y.text}
                </span>
              ))}
            </div>
            <svg
              className="netmon-chart-plot"
              role="img"
              aria-label={label}
              viewBox={`0 0 ${n * 10} 100`}
              preserveAspectRatio="none"
              style={{ display: 'block', width: '100%', overflow: 'visible' }}
            >
              {[0, 50, 100].map((y) => (
                <line key={y} x1={0} x2={n * 10} y1={y} y2={y} stroke="rgba(162,167,176,.3)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
              {bars.map((x, i) => {
                const h = x.value === null ? 0 : Math.max((x.value / niceMax) * 100, x.value > 0 ? 0.5 : 0);
                return (
                  <g key={x.key}>
                    {x.value !== null && h > 0 && (
                      <rect
                        x={i * 10 + 1.5}
                        y={100 - h}
                        width={7}
                        height={h}
                        fill="var(--blue-base)"
                        opacity={x.partial || x.ongoing ? 0.5 : 1}
                      />
                    )}
                    <rect x={i * 10} y={0} width={10} height={100} fill="transparent">
                      <title>{title(x)}</title>
                    </rect>
                  </g>
                );
              })}
            </svg>
            <span aria-hidden />
            <div style={{ ...noteStyle, display: 'flex', justifyContent: 'space-between', margin: '.35rem 0 0' }}>
              {xLabels.map((i) => (
                <span key={i}>{Number.isFinite(bars[i].ms) ? at(bars[i].ms) : '—'}</span>
              ))}
            </div>
          </div>
          {hasGap && <p style={{ ...noteStyle, margin: '.5rem 0 0' }}>{t('inbound.gapHint')}</p>}
        </>
      )}
    </div>
  );
}

export function InboundSection({
  summary,
  pageWindow,
  range,
  fmt,
  t,
}: {
  summary: NetmonResult<InboundSummary>;
  pageWindow: TimeWindow;
  range: NetworkRange;
  fmt: Formatters;
  t: Translate;
}) {
  return (
    <Section
      id="netmon-inbound"
      title={t('inbound.title')}
      aside={summary.ok && summary.data.totals.sampled ? <Tag>{t('sampled')}</Tag> : undefined}
    >
      {!summary.ok ? (
        <Failure result={summary} t={t} />
      ) : (
        <div style={{ display: 'grid', gap: '.75rem' }}>
          <InboundChart summary={summary.data} window={pageWindow} range={range} fmt={fmt} t={t} />

          <p style={{ ...monoLabel, fontSize: 'var(--fs-12)', marginTop: '.5rem' }}>{t('inbound.topIps')}</p>
          {summary.data.topClientIps.length === 0 ? (
            <p style={noteStyle}>{t('empty')}</p>
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <th style={thStyle}>{t('inbound.ip')}</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>{t('inbound.requests')}</th>
                  <th style={thStyle}>{t('inbound.country')}</th>
                  <th style={thStyle}>{t('inbound.asn')}</th>
                  <th style={thStyle}>{t('inbound.reputation')}</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>{t('inbound.firewallEvents')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.data.topClientIps.map((row) => (
                  <tr key={row.ip}>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      <IpLink ip={row.ip} range={range} />
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right' }}>{fmt.num(row.requests)}</td>
                    <td style={tdStyle} title={fmt.country(row.country)}>
                      {row.country ?? '—'}
                    </td>
                    <td style={tdStyle}>{asnLabel(row.asn, row.asnOrg)}</td>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      {row.blocklisted && <span style={flagStyle}>{t('inbound.blocklisted')}</span>}{' '}
                      {typeof row.abuseScore === 'number' && t('inbound.abuseScoreValue', { score: row.abuseScore })}
                      {!row.blocklisted && typeof row.abuseScore !== 'number' && '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right' }}>{fmt.num(row.firewallEvents)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '.75rem', marginTop: '.5rem' }}>
            <BarList
              title={t('inbound.countries')}
              rows={summary.data.topCountries.map((c, i) => ({ key: c.country ?? `unknown-${i}`, label: fmt.country(c.country), value: c.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
            <BarList
              title={t('inbound.asns')}
              rows={summary.data.topAsns.map((a, i) => ({ key: String(a.asn ?? `unknown-${i}`), label: asnLabel(a.asn, a.asnOrg), value: a.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
            <BarList
              title={t('inbound.hosts')}
              rows={summary.data.topHosts.map((h) => ({ key: h.host, label: h.host, value: h.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
            <BarList
              title={t('inbound.paths')}
              rows={summary.data.topPaths.map((p) => ({ key: `${p.host}${p.path}`, label: `${p.host}${p.path}`, value: p.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
            <BarList
              title={t('inbound.statuses')}
              rows={summary.data.statuses.map((s) => ({ key: String(s.status), label: String(s.status), value: s.requests }))}
              fmt={fmt}
              emptyText={t('empty')}
            />
          </div>
        </div>
      )}
    </Section>
  );
}
