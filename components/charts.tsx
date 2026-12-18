'use client';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { CHANNEL_COLORS, channelName } from '@/lib/channels';
import { won } from '@/lib/format';
import type { ChannelId } from '@/lib/types';

const AXIS = { fontSize: 12, fill: '#64748b' };
const GRID = '#eef2f7';
const S1 = '#257de0';
const S2 = '#f47230';
const tilt = (n: number) => (n > 7 ? { angle: -35, textAnchor: 'end' as const, height: 56 } : {});
const k = (v: number) => (v >= 10000 ? `${(v / 10000).toFixed(v % 10000 ? 1 : 0)}만` : v.toLocaleString());

function Tip({ active, payload, label, fmt = won, labelFmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <div className="t">{labelFmt ? labelFmt(label) : label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey}><span className="swatch" style={{ background: p.color }} />{p.name}: <b>{fmt(p.value)}</b></div>
      ))}
    </div>
  );
}

/** 채널별 최저가 (단일 계열) + 기준선(공급가/평균가) */
export function ChannelPriceChart({ data, refPrice, refLabel, height = 280 }: { data: { name: string; min: number; avg?: number }[]; refPrice?: number | null; refLabel?: string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 16, right: 16, left: 0, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" tick={AXIS} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} interval={0} {...tilt(data.length)} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={k} width={48} />
        <Tooltip content={<Tip />} cursor={{ fill: 'rgba(37,125,224,.06)' }} />
        <Bar isAnimationActive={false} dataKey="min" name="최저 판매가" fill={S1} radius={[4, 4, 0, 0]} maxBarSize={36} />
        {refPrice != null && <ReferenceLine y={refPrice} stroke="#b91c1c" strokeDasharray="5 4" label={{ value: `${refLabel ?? '기준'} ${won(refPrice)}`, position: 'insideTopRight', fill: '#b91c1c', fontSize: 12 }} />}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** 두 지표 비교 (예: 시설별 최저가 vs 평균가) */
export function PairBarChart({ data, a, b, height = 280, fmt = won }: { data: any[]; a: { key: string; name: string }; b: { key: string; name: string }; height?: number; fmt?: (v: number) => string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} barGap={2} barCategoryGap="24%">
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" tick={AXIS} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} interval={0} {...tilt(data.length)} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={fmt === won ? k : (v) => `${v}`} width={48} />
        <Tooltip content={<Tip fmt={fmt} />} cursor={{ fill: 'rgba(37,125,224,.06)' }} />
        <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: '#475569' }} />
        <Bar isAnimationActive={false} dataKey={a.key} name={a.name} fill={S1} radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar isAnimationActive={false} dataKey={b.key} name={b.name} fill={S2} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** 단일 지표 막대 (예: 할인율) */
export function SingleBarChart({ data, dataKey, name, height = 240, fmt = won }: { data: any[]; dataKey: string; name: string; height?: number; fmt?: (v: number) => string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" tick={AXIS} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} interval={0} {...tilt(data.length)} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={48} tickFormatter={fmt === won ? k : (v) => `${v}`} />
        <Tooltip content={<Tip fmt={fmt} />} cursor={{ fill: 'rgba(37,125,224,.06)' }} />
        <Bar isAnimationActive={false} dataKey={dataKey} name={name} fill={S1} radius={[4, 4, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** 날짜별 채널 최저가 추이 */
export function HistoryChart({ data, channels, height = 320, refPrice }: { data: Record<string, any>[]; channels: ChannelId[]; height?: number; refPrice?: number | null }) {
  const md = (d: string) => { const [, m, dd] = d.split('-'); return `${Number(m)}/${Number(dd)}`; };
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tick={AXIS} tickFormatter={md} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={k} width={48} domain={['auto', 'auto']} />
        <Tooltip content={<Tip labelFmt={md} />} cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }} />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: '#475569' }} />
        {refPrice != null && <ReferenceLine y={refPrice} stroke="#b91c1c" strokeDasharray="5 4" label={{ value: `공급가 ${won(refPrice)}`, position: 'insideTopRight', fill: '#b91c1c', fontSize: 12 }} />}
        {channels.map((c, i) => (
          // 같은 색을 쓰는 채널이 함께 표시되면 두 번째부터 점선으로 구분 (색만으로 구분하지 않도록)
          <Line isAnimationActive={false} key={c} type="monotone" dataKey={c} name={channelName(c)} stroke={CHANNEL_COLORS[c]} strokeWidth={2} dot={false}
            strokeDasharray={channels.slice(0, i).some((p) => CHANNEL_COLORS[p] === CHANNEL_COLORS[c]) ? '6 4' : undefined} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} connectNulls />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
