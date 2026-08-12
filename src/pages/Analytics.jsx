import { useEffect, useMemo, useState } from 'react'
import { BarChart3, Waves as WavesIcon, Gauge, Droplets, Users, TrendingDown, Clock } from 'lucide-react'
import StatCard from '../components/StatCard'
import { Panel, SectionTitle, Segmented, LivePill, SkeletonCard } from '../components/ui/Primitives'
import { BlurText } from '../components/reactbits'
import {
  ChartFrame,
  FlowChart,
  PressureChart,
  ReservoirChart,
  ConsumptionChart,
  LossChart,
  networkSeries,
  sliceSeries,
  seriesColors,
  RANGES,
  rangeConfig,
} from '../components/Charts'
import { useSimulation } from '../store/SimulationContext'
import { nFmt, round, mean, shortTime, dateTime } from '../utils/format'

export default function Analytics() {
  const { state, zones, summary, paused } = useSimulation()
  const [range, setRange] = useState('6h')
  const [scope, setScope] = useState('NETWORK')
  const [loading, setLoading] = useState(false)

  const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  const colors = seriesColors(theme)
  const longTime = range === '7d' || range === '24h'

  // Brief loading state on range change so the transition reads deliberately.
  useEffect(() => {
    setLoading(true)
    const id = setTimeout(() => setLoading(false), 340)
    return () => clearTimeout(id)
  }, [range, scope])

  const data = useMemo(() => {
    if (!state) return []
    if (scope === 'NETWORK') return networkSeries(state, range)
    const zoneSeries = sliceSeries(state.history[scope] ?? [], range, state.now)
    return zoneSeries.map((p) => ({ ...p, minPressure: p.pressure }))
  }, [state, range, scope])

  const stats = useMemo(() => {
    if (!data.length) return null
    return {
      avgFlow: round(mean(data.map((d) => d.flow))),
      peakFlow: round(Math.max(...data.map((d) => d.flow))),
      avgPressure: round(mean(data.map((d) => d.pressure)), 2),
      minPressure: round(Math.min(...data.map((d) => d.pressure)), 2),
      avgLoss: round(mean(data.map((d) => d.loss))),
      totalLoss: round(
        // trapezoid over the window, in litres
        data.reduce((sum, d, i) => (i === 0 ? 0 : sum + ((d.loss + data[i - 1].loss) / 2) * ((d.t - data[i - 1].t) / 60000)), 0),
      ),
      avgTank: round(mean(data.map((d) => d.tankLevel)), 1),
    }
  }, [data])

  const scopeLabel = scope === 'NETWORK' ? 'Whole network' : zones.find((z) => z.id === scope)?.shortName

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="Analytics"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1 text-[13px]">
            {scopeLabel} · {rangeConfig(range).label.toLowerCase()} · charts update live
          </p>
        </div>
        <LivePill paused={paused} />
      </div>

      {/* Controls — one row above the charts */}
      <Panel padding="p-3" spotlight={false}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Clock size={14} className="muted" />
            <Segmented
              options={RANGES.map((r) => ({ value: r.value, label: r.label.replace('Last ', '') }))}
              value={range}
              onChange={setRange}
            />
          </div>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="ml-auto rounded-[10px] border-3 border-ink px-3 py-2 text-[12px] font-semibold outline-none focus:border-ink"
            style={{ background: 'rgb(var(--surface-2))' }}
            aria-label="Scope"
          >
            <option value="NETWORK">Whole network</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.shortName}
              </option>
            ))}
          </select>
        </div>
      </Panel>

      {/* Window summary */}
      {stats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Average flow"
            value={stats.avgFlow}
            unit="L/min"
            icon={WavesIcon}
            tone="#A90E02"
            footnote={`peak ${nFmt(stats.peakFlow)} L/min`}
          />
          <StatCard
            label="Average pressure"
            value={stats.avgPressure}
            decimals={2}
            unit="bar"
            icon={Gauge}
            tone="#7c3aed"
            footnote={`lowest ${stats.minPressure} bar`}
          />
          <StatCard
            label="Average tank level"
            value={stats.avgTank}
            decimals={1}
            unit="%"
            icon={Droplets}
            tone="#A90E02"
            footnote={`reservoir now ${round(summary?.reservoirLevel ?? 0)}%`}
          />
          <StatCard
            label="Water lost in window"
            value={Math.round(stats.totalLoss / 1000)}
            unit="kL"
            icon={TrendingDown}
            tone="#db2777"
            footnote={`averaging ${nFmt(stats.avgLoss)} L/min`}
          />
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} lines={5} />
          ))}
        </div>
      ) : data.length < 2 ? (
        <Panel>
          <p className="muted py-12 text-center text-[13px]">
            Not enough history in this window yet — let the simulation run for a few seconds.
          </p>
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartFrame
              title="Flow rate"
              subtitle="Supplied flow vs. metered consumption — the gap is water loss"
              height={250}
              tableData={data}
              tableCols={[
                { key: 't', label: 'Time', format: longTime ? dateTime : shortTime },
                { key: 'flow', label: 'Flow (L/min)', format: (v) => nFmt(v) },
                { key: 'consumption', label: 'Consumption (L/min)', format: (v) => nFmt(v) },
              ]}
            >
              <FlowChart data={data} colors={colors} longTime={longTime} />
            </ChartFrame>

            <ChartFrame
              title="Pipeline pressure"
              subtitle="Network average against the worst-performing zone"
              height={250}
              tableData={data}
              tableCols={[
                { key: 't', label: 'Time', format: longTime ? dateTime : shortTime },
                { key: 'pressure', label: 'Avg (bar)', format: (v) => nFmt(v, 2) },
                { key: 'minPressure', label: 'Worst (bar)', format: (v) => nFmt(v ?? 0, 2) },
              ]}
            >
              <PressureChart data={data} colors={colors} longTime={longTime} />
            </ChartFrame>

            <ChartFrame
              title="Reservoir / tank level"
              subtitle="Percentage of storage capacity, with the 30% critical floor"
              height={250}
              tableData={data}
              tableCols={[
                { key: 't', label: 'Time', format: longTime ? dateTime : shortTime },
                { key: 'tankLevel', label: 'Level (%)', format: (v) => nFmt(v, 1) },
              ]}
            >
              <ReservoirChart data={data} colors={colors} longTime={longTime} />
            </ChartFrame>

            <ChartFrame
              title="Estimated water loss"
              subtitle="Unaccounted-for water — supplied minus metered"
              height={250}
              tableData={data}
              tableCols={[
                { key: 't', label: 'Time', format: longTime ? dateTime : shortTime },
                { key: 'loss', label: 'Loss (L/min)', format: (v) => nFmt(v) },
              ]}
            >
              <LossChart data={data} colors={colors} longTime={longTime} />
            </ChartFrame>
          </div>

          <ChartFrame
            title="Water consumption by zone"
            subtitle="Current demand per zone · bar colour shows the zone's status"
            height={260}
            tableData={zones.map((z) => ({
              zone: z.shortName,
              consumption: round(z.consumption),
              average: round(z.avgConsumption),
              status: z.status,
            }))}
            tableCols={[
              { key: 'zone', label: 'Zone' },
              { key: 'consumption', label: 'Current (L/min)', format: (v) => nFmt(v) },
              { key: 'average', label: 'Average (L/min)', format: (v) => nFmt(v) },
              { key: 'status', label: 'Status' },
            ]}
          >
            <ConsumptionChart zones={zones} />
          </ChartFrame>
        </>
      )}

      {/* Zone leaderboard */}
      <div>
        <SectionTitle icon={BarChart3} title="Zone comparison" subtitle="Live readings ranked by unaccounted-for water" />
        <Panel padding="p-0" spotlight={false} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[12.5px]">
              <thead style={{ background: 'rgb(var(--surface-2))' }}>
                <tr className="border-b-3 border-ink">
                  {['Zone', 'Flow', 'Consumption', 'Loss', 'Pressure', 'Tank', 'Status'].map((h) => (
                    <th key={h} className="muted px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...zones]
                  .sort((a, b) => b.flow - b.consumption - (a.flow - a.consumption))
                  .map((z) => {
                    const loss = Math.max(0, z.flow - z.consumption)
                    return (
                      <tr key={z.id} className="border-t-2 border-ink/25">
                        <td className="px-3 py-2 font-bold">{z.shortName}</td>
                        <td className="num px-3 py-2">{nFmt(z.flow)}</td>
                        <td className="num px-3 py-2">{nFmt(z.consumption)}</td>
                        <td
                          className="num px-3 py-2 font-bold"
                          style={{ color: loss > 60 ? '#A90E02' : undefined }}
                        >
                          {nFmt(loss)}
                        </td>
                        <td className="num px-3 py-2">{round(z.pressure, 1)}</td>
                        <td className="num px-3 py-2">{round(z.tankLevel)}%</td>
                        <td className="px-3 py-2">
                          <span className="chip !text-[9.5px]" style={{ background: `${z.status === 'CRITICAL' ? '#A90E02' : z.status === 'WARNING' ? '#E8A200' : '#0B8A3D'}1a`, color: z.status === 'CRITICAL' ? '#A90E02' : z.status === 'WARNING' ? '#E8A200' : '#0B8A3D' }}>
                            {z.status}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  )
}
