/**
 * ---------------------------------------------------------------------------
 * Chart library (Recharts)
 * ---------------------------------------------------------------------------
 * Palette notes — the categorical series colours below were re-validated with
 * the dataviz six-checks validator against the NEOBRUTALIST surfaces:
 *
 *   light on Lemon Chiffon #FFFBD4 : #0891b2 · #7c3aed · #db2777  → all PASS
 *   dark  on #211D16               : #0891b2 · #8b5cf6 · #ec4899  → all PASS
 *
 * These deliberately are NOT the brand red. Milano Red is the UI's primary
 * chrome colour AND the CRITICAL status colour; reusing it as a data series
 * would make a chart line indistinguishable from a status signal. Status
 * colours (green / amber / Milano Red) stay reserved for zone state.
 *
 * Every multi-series chart carries a legend, so identity is never colour-alone.
 * One y-axis per chart — measures with different units get their own chart.
 * ---------------------------------------------------------------------------
 */

import { useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  Cell,
} from 'recharts'
import { Table2, LineChart as LineIcon } from 'lucide-react'
import { shortTime, dateTime, nFmt, round, statusStyle } from '../utils/format'

/** Fixed categorical order — assigned by entity, never cycled or re-ranked. */
export const SERIES = {
  light: ['#0891b2', '#7c3aed', '#db2777'],
  dark: ['#0891b2', '#8b5cf6', '#ec4899'],
}

export const seriesColors = (theme) => SERIES[theme === 'dark' ? 'dark' : 'light']

/*
 * Chart chrome. Recharts writes these as SVG presentation attributes, where
 * CSS `var()` does not resolve — so these must be literal colours chosen to
 * read on BOTH the Lemon Chiffon light surface and the dark brown one.
 */
const AXIS = '#8C8360'
const GRID = 'rgba(140, 131, 96, 0.45)'

/* -------------------------------------------------------------------------- */
/* Time-range helpers                                                         */
/* -------------------------------------------------------------------------- */

export const RANGES = [
  { value: '1h', label: 'Last 1 hour', ms: 3_600_000, points: 60 },
  { value: '6h', label: 'Last 6 hours', ms: 6 * 3_600_000, points: 72 },
  { value: '24h', label: 'Last 24 hours', ms: 24 * 3_600_000, points: 96 },
  { value: '7d', label: 'Last 7 days', ms: 7 * 24 * 3_600_000, points: 112 },
]

export const rangeConfig = (value) => RANGES.find((r) => r.value === value) ?? RANGES[1]

/** Slice history to a range and downsample it to a readable number of points. */
export function sliceSeries(points, rangeValue, now) {
  const cfg = rangeConfig(rangeValue)
  const from = now - cfg.ms
  const windowed = points.filter((p) => p.t >= from)
  if (windowed.length <= cfg.points) return windowed

  // Bucket-average so spikes survive downsampling instead of being skipped.
  const bucketMs = cfg.ms / cfg.points
  const buckets = new Map()
  windowed.forEach((p) => {
    const k = Math.floor((p.t - from) / bucketMs)
    if (!buckets.has(k)) buckets.set(k, [])
    buckets.get(k).push(p)
  })

  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, group]) => {
      const avg = (key) => group.reduce((s, g) => s + (g[key] ?? 0), 0) / group.length
      return {
        t: group[group.length - 1].t,
        flow: round(avg('flow'), 1),
        pressure: round(avg('pressure'), 2),
        tankLevel: round(avg('tankLevel'), 1),
        consumption: round(avg('consumption'), 1),
        loss: round(avg('loss'), 1),
        temperature: round(avg('temperature'), 1),
      }
    })
}

/** Merge every zone's history into one network-level series. */
export function networkSeries(state, rangeValue) {
  // Slice each zone once, then walk the shortest series index-wise.
  const sliced = state.zones.map((z) => sliceSeries(state.history[z.id] ?? [], rangeValue, state.now))
  if (!sliced.length || !sliced[0].length) return []
  const len = Math.min(...sliced.map((s) => s.length))

  const out = []
  for (let i = 0; i < len; i += 1) {
    let flow = 0
    let consumption = 0
    let loss = 0
    let tank = 0
    let pressure = 0
    let minPressure = Infinity

    for (let z = 0; z < sliced.length; z += 1) {
      const p = sliced[z][i]
      flow += p.flow
      consumption += p.consumption
      loss += p.loss
      tank += p.tankLevel
      pressure += p.pressure
      if (p.pressure < minPressure) minPressure = p.pressure
    }

    out.push({
      t: sliced[0][i].t,
      flow: round(flow),
      consumption: round(consumption),
      loss: round(loss),
      tankLevel: round(tank / sliced.length, 1),
      pressure: round(pressure / sliced.length, 2),
      minPressure: Number.isFinite(minPressure) ? round(minPressure, 2) : null,
    })
  }
  return out
}

/* -------------------------------------------------------------------------- */
/* Chart chrome                                                               */
/* -------------------------------------------------------------------------- */

function ChartTooltip({ active, payload, label, unit, longTime }) {
  if (!active || !payload?.length) return null
  return (
    <div className="glass px-3 py-2 text-[12px]">
      <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider">
        {longTime ? dateTime(label) : shortTime(label)}
      </p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 py-0.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-ink"
            style={{ background: p.color }}
          />
          <span className="muted font-bold">{p.name}</span>
          <span className="num ml-auto font-black">
            {nFmt(p.value, unit === 'bar' ? 2 : 0)}
            <span className="muted ml-0.5">{p.unit ?? unit}</span>
          </span>
        </p>
      ))}
    </div>
  )
}

/**
 * Frame every chart shares: title, legend, and a table view toggle so the data
 * is always available without relying on colour.
 */
export function ChartFrame({ title, subtitle, unit, children, tableData, tableCols, height = 240, action }) {
  const [view, setView] = useState('chart')

  return (
    <div className="glass p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="display-title text-[15px] leading-tight">{title}</h3>
          {subtitle && <p className="muted mt-1 text-[11.5px] font-semibold">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {action}
          {tableData && (
            <button
              onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
              className="btn-ghost !px-2 !py-1.5"
              title={view === 'chart' ? 'Show data table' : 'Show chart'}
              aria-label={view === 'chart' ? 'Show data table' : 'Show chart'}
            >
              {view === 'chart' ? <Table2 size={14} /> : <LineIcon size={14} />}
            </button>
          )}
        </div>
      </div>

      {view === 'chart' ? (
        <div style={{ height }}>{children}</div>
      ) : (
        <div className="max-h-[240px] overflow-auto rounded-[10px] border-3 border-ink">
          <table className="w-full text-left text-[11.5px]">
            <thead className="sticky top-0 border-b-3 border-ink" style={{ background: 'rgb(var(--surface-2))' }}>
              <tr>
                {tableCols.map((c) => (
                  <th key={c.key} className="px-3 py-2 text-[10px] font-black uppercase tracking-wider">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableData.slice(-40).reverse().map((row, i) => (
                <tr key={i} className="border-t-2 border-ink/20 font-semibold">
                  {tableCols.map((c) => (
                    <td key={c.key} className="num px-3 py-1.5">
                      {c.format ? c.format(row[c.key]) : row[c.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const axisProps = {
  stroke: AXIS,
  tick: { fontSize: 10.5, fill: AXIS },
  tickLine: false,
  axisLine: false,
}

const legendProps = {
  wrapperStyle: { fontSize: 11.5, paddingTop: 6 },
  iconType: 'plainline',
  iconSize: 14,
}

/* -------------------------------------------------------------------------- */
/* Charts                                                                     */
/* -------------------------------------------------------------------------- */

export function FlowChart({ data, colors, longTime }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="t" tickFormatter={longTime ? (t) => dateTime(t).split(',')[0] : shortTime} {...axisProps} minTickGap={28} />
        <YAxis {...axisProps} width={52} />
        <Tooltip content={<ChartTooltip unit=" L/min" longTime={longTime} />} cursor={{ stroke: AXIS, strokeDasharray: '4 4' }} />
        <Legend {...legendProps} />
        <Line
          type="monotone"
          dataKey="flow"
          name="Supplied flow"
          stroke={colors[0]}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 5, strokeWidth: 2.5, stroke: '#000' }}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="consumption"
          name="Metered consumption"
          stroke={colors[1]}
          strokeWidth={2}
          strokeDasharray="5 4"
          dot={false}
          activeDot={{ r: 5, strokeWidth: 2.5, stroke: '#000' }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function PressureChart({ data, colors, longTime }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="t" tickFormatter={longTime ? (t) => dateTime(t).split(',')[0] : shortTime} {...axisProps} minTickGap={28} />
        <YAxis {...axisProps} width={52} domain={[0, 6]} />
        <Tooltip content={<ChartTooltip unit=" bar" longTime={longTime} />} cursor={{ stroke: AXIS, strokeDasharray: '4 4' }} />
        <Legend {...legendProps} />
        {/* Status threshold — labelled, so it does not rely on colour alone. */}
        <ReferenceLine
          y={2.5}
          stroke="#E8A200"
          strokeDasharray="6 4"
          label={{ value: 'Low-pressure threshold 2.5 bar', position: 'insideTopLeft', fontSize: 10, fill: '#E8A200' }}
        />
        <Line
          type="monotone"
          dataKey="pressure"
          name="Network average"
          stroke={colors[0]}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 5, strokeWidth: 2.5, stroke: '#000' }}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="minPressure"
          name="Worst zone"
          stroke={colors[2]}
          strokeWidth={2}
          strokeDasharray="5 4"
          dot={false}
          activeDot={{ r: 5, strokeWidth: 2.5, stroke: '#000' }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function ReservoirChart({ data, colors, longTime, dataKey = 'tankLevel', name = 'Average tank level' }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="resFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colors[0]} stopOpacity={0.42} />
            <stop offset="100%" stopColor={colors[0]} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="t" tickFormatter={longTime ? (t) => dateTime(t).split(',')[0] : shortTime} {...axisProps} minTickGap={28} />
        <YAxis {...axisProps} width={44} domain={[0, 100]} />
        <Tooltip content={<ChartTooltip unit="%" longTime={longTime} />} cursor={{ stroke: AXIS, strokeDasharray: '4 4' }} />
        <ReferenceLine
          y={30}
          stroke="#A90E02"
          strokeDasharray="6 4"
          label={{ value: 'Critical 30%', position: 'insideBottomLeft', fontSize: 10, fill: '#A90E02' }}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          name={name}
          stroke={colors[0]}
          strokeWidth={2}
          fill="url(#resFill)"
          isAnimationActive={false}
          activeDot={{ r: 5, strokeWidth: 2.5, stroke: '#000' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** Consumption by zone. Bars carry zone STATUS colour (a reserved status use). */
export function ConsumptionChart({ zones }) {
  const data = useMemo(
    () =>
      zones.map((z) => ({
        zone: z.id,
        consumption: round(z.consumption),
        average: round(z.avgConsumption),
        status: z.status,
      })),
    [zones],
  )

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="zone" {...axisProps} />
        <YAxis {...axisProps} width={52} />
        <Tooltip
          cursor={{ fill: 'rgb(148 163 184 / .1)' }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null
            const d = payload[0].payload
            const st = statusStyle(d.status)
            return (
              <div className="glass px-3 py-2 text-[12px]">
                <p className="mb-1 text-[11px] font-black uppercase">Zone {d.zone}</p>
                <p className="num font-bold">Current {nFmt(d.consumption)} L/min</p>
                <p className="num muted font-bold">Average {nFmt(d.average)} L/min</p>
                <span className={`chip mt-1.5 !px-2 !text-[9px] ${st.chip}`}>{d.status}</span>
              </div>
            )
          }}
        />
        <ReferenceLine y={0} stroke={AXIS} />
        {/* Hard ink outline on every bar, matching the card language. */}
        <Bar dataKey="consumption" name="Current consumption" radius={[3, 3, 0, 0]} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.zone} fill={statusStyle(d.status).hex} stroke="#000" strokeWidth={2.5} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function LossChart({ data, colors, longTime }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="lossFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colors[2]} stopOpacity={0.45} />
            <stop offset="100%" stopColor={colors[2]} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="t" tickFormatter={longTime ? (t) => dateTime(t).split(',')[0] : shortTime} {...axisProps} minTickGap={28} />
        <YAxis {...axisProps} width={52} />
        <Tooltip content={<ChartTooltip unit=" L/min" longTime={longTime} />} cursor={{ stroke: AXIS, strokeDasharray: '4 4' }} />
        <Area
          type="monotone"
          dataKey="loss"
          name="Unaccounted-for water"
          stroke={colors[2]}
          strokeWidth={2}
          fill="url(#lossFill)"
          isAnimationActive={false}
          activeDot={{ r: 5, strokeWidth: 2.5, stroke: '#000' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** Forward projection used on the Predictions page. */
export function ProjectionChart({ data, colors }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="projFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colors[1]} stopOpacity={0.35} />
            <stop offset="100%" stopColor={colors[1]} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="hour" tickFormatter={(h) => `+${h}h`} {...axisProps} />
        <YAxis {...axisProps} width={44} domain={[0, 100]} />
        <Tooltip
          cursor={{ stroke: AXIS, strokeDasharray: '4 4' }}
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null
            return (
              <div className="glass px-3 py-2 text-[12px]">
                <p className="mb-1 text-[10px] font-black uppercase tracking-wider">
                  In {label} hour{label === 1 ? '' : 's'}
                </p>
                <p className="num font-black">{payload[0].value}% projected level</p>
              </div>
            )
          }}
        />
        <ReferenceLine
          y={30}
          stroke="#A90E02"
          strokeDasharray="6 4"
          label={{ value: 'Critical 30%', position: 'insideBottomLeft', fontSize: 10, fill: '#A90E02' }}
        />
        <Area
          type="monotone"
          dataKey="projected"
          name="Projected reservoir level"
          stroke={colors[1]}
          strokeWidth={2}
          strokeDasharray="6 4"
          fill="url(#projFill)"
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
