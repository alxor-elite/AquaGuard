import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutGrid,
  CheckCircle2,
  AlertTriangle,
  Siren,
  Droplets,
  Waves as WavesIcon,
  TrendingDown,
  BellRing,
  ArrowRight,
  Home,
  Gauge,
  Activity,
  Info,
} from 'lucide-react'
import StatCard from '../components/StatCard'
import SensorCard from '../components/SensorCard'
import AIAgent from '../components/AIAgent'
import NetworkMap from '../components/NetworkMap'
import HowItWorks, { useIntro } from '../components/HowItWorks'
import { Panel, SectionTitle, RadialGauge, StatusChip, LivePill, EmptyState } from '../components/ui/Primitives'
import { AnimatedContent, BlurText } from '../components/reactbits'
import { networkSeries, seriesColors, LossChart, ChartFrame } from '../components/Charts'
import { useSimulation } from '../store/SimulationContext'
import { lossImpact } from '../services/aiAgent'
import { nFmt, round, litres, timeAgo, statusStyle } from '../utils/format'

export default function Dashboard() {
  const navigate = useNavigate()
  const { state, summary, zones, alerts, paused, setFocusedZoneId } = useSimulation()
  const intro = useIntro()

  const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  const colors = seriesColors(theme)

  const loss = useMemo(() => (state ? lossImpact(state) : null), [state])
  const lossSeries = useMemo(() => (state ? networkSeries(state, '1h') : []), [state])

  // Sparkline data for the stat cards.
  const sparks = useMemo(() => {
    if (!state) return {}
    const s = networkSeries(state, '1h').slice(-40)
    return {
      flow: s.map((p) => p.flow),
      loss: s.map((p) => p.loss),
      tank: s.map((p) => p.tankLevel),
    }
  }, [state])

  const attention = zones
    .filter((z) => z.status !== 'NORMAL')
    .sort((a, b) => (b.status === 'CRITICAL' ? 1 : 0) - (a.status === 'CRITICAL' ? 1 : 0))

  const recentAlerts = alerts.filter((a) => a.status === 'ACTIVE').slice(0, 4)

  if (!summary) return null

  return (
    <div className="space-y-5">
      {/* ---------- Page header ---------- */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="Network Overview"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1.5 text-[12.5px] font-bold uppercase tracking-wide">
            {summary.totalZones} zones · {nFmt(summary.households)} households ·{' '}
            {state && `updated ${timeAgo(state.now)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!intro.open && (
            <button onClick={intro.show} className="btn-ghost !py-2 !text-[11.5px]">
              <Info size={14} strokeWidth={3} /> How it works
            </button>
          )}
          <LivePill paused={paused} />
          <StatusChip status={summary.critical ? 'CRITICAL' : summary.warning ? 'WARNING' : 'NORMAL'} />
        </div>
      </div>

      {/* ---------- Intro: how the whole thing works ---------- */}
      {intro.open && <HowItWorks onDismiss={intro.dismiss} />}

      {/* ---------- Statistic cards ---------- */}
      <AnimatedContent distance={40} duration={0.6} threshold={0}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Total Zones"
            value={summary.totalZones}
            icon={LayoutGrid}
            tone="#A90E02"
            footnote={`${nFmt(summary.households)} households monitored`}
            onClick={() => navigate('/monitoring')}
          />
          <StatCard
            label="Normal"
            value={summary.normal}
            icon={CheckCircle2}
            tone="#0B8A3D"
            footnote={`${round((summary.normal / summary.totalZones) * 100)}% of the network`}
            onClick={() => navigate('/monitoring')}
          />
          <StatCard
            label="Warnings"
            value={summary.warning}
            icon={AlertTriangle}
            tone="#E8A200"
            footnote={summary.warning ? 'Needs review this shift' : 'Nothing pending'}
            onClick={() => navigate('/alerts')}
          />
          <StatCard
            label="Critical"
            value={summary.critical}
            icon={Siren}
            tone="#A90E02"
            footnote={summary.critical ? 'Immediate action required' : 'No critical zones'}
            onClick={() => navigate('/alerts')}
          />
        </div>
      </AnimatedContent>

      <AnimatedContent distance={40} duration={0.6} delay={0.08} threshold={0}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Reservoir Level"
            value={round(summary.reservoirLevel)}
            unit="%"
            icon={Droplets}
            tone="#A90E02"
            spark={sparks.tank}
            footnote={state ? `${nFmt(state.reservoir.inflowLpm)} L/min inflow` : ''}
          />
          <StatCard
            label="Total Water Flow"
            value={summary.totalFlowLpm}
            unit="L/min"
            icon={WavesIcon}
            tone="#0B8A3D"
            spark={sparks.flow}
            footnote={`${nFmt(summary.totalConsumptionLpm)} L/min metered`}
          />
          <StatCard
            label="Estimated Water Loss"
            value={summary.lossLph}
            unit="L/hr"
            icon={TrendingDown}
            tone="#A90E02"
            spark={sparks.loss}
            footnote={loss ? `${loss.perDayText}/day · ${summary.lossPct}% of supply` : ''}
            onClick={() => navigate('/analytics')}
          />
          <StatCard
            label="Active Alerts"
            value={summary.activeAlerts}
            icon={BellRing}
            tone={summary.criticalAlerts ? '#A90E02' : '#A90E02'}
            footnote={`${summary.criticalAlerts} critical · ${
              summary.activeAlerts - summary.criticalAlerts
            } warning`}
            onClick={() => navigate('/alerts')}
          />
        </div>
      </AnimatedContent>

      {/* ---------- AI Agent + health ---------- */}
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <AIAgent variant="compact" />

        <div className="space-y-4">
          <Panel className="text-center">
            <p className="muted mb-3 text-[10px] font-bold uppercase tracking-[0.14em]">Network Health</p>
            <RadialGauge
              value={summary.health}
              size={116}
              stroke={10}
              tone={summary.health > 80 ? '#0B8A3D' : summary.health > 55 ? '#E8A200' : '#A90E02'}
              label={`${summary.health}`}
              sublabel="/ 100"
            />
            <div className="mt-4 grid grid-cols-2 gap-2 text-left">
              <div className="rounded-[10px] border-3 border-ink p-2.5">
                <p className="muted text-[9.5px] font-bold uppercase tracking-wider">Avg pressure</p>
                <p className="num text-[15px] font-extrabold">{summary.avgPressure} bar</p>
              </div>
              <div className="rounded-[10px] border-3 border-ink p-2.5">
                <p className="muted text-[9.5px] font-bold uppercase tracking-wider">Loss share</p>
                <p className="num text-[15px] font-extrabold">{summary.lossPct}%</p>
              </div>
            </div>
          </Panel>

          <Panel padding="p-4">
            <SectionTitle
              icon={BellRing}
              title="Live alerts"
              className="!mb-3"
              right={
                <button onClick={() => navigate('/alerts')} className="muted text-[11.5px] font-bold hover:text-milano">
                  View all
                </button>
              }
            />
            {recentAlerts.length === 0 ? (
              <p className="muted py-6 text-center text-[12.5px]">No active alerts. 🟢</p>
            ) : (
              <div className="space-y-2">
                {recentAlerts.map((a) => {
                  const st = statusStyle(a.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING')
                  return (
                    <button
                      key={a.id}
                      onClick={() => navigate('/alerts')}
                      className="flex w-full items-start gap-2.5 rounded-[10px] border-3 border-ink px-3 py-2.5 text-left transition-all duration-200 hover:border-ink"
                    >
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: st.hex }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-bold">{a.title}</span>
                        <span className="muted block text-[11px]">
                          {a.zoneName} · {a.confidence}% · {timeAgo(a.ts)}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* ---------- Map + loss chart ---------- */}
      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Panel padding="p-4" spotlight={false}>
          <SectionTitle
            icon={Home}
            title="Distribution network"
            subtitle="Reservoir → pump station → zones → households"
            right={
              <button onClick={() => navigate('/map')} className="btn-ghost !py-1.5 !text-[12px]">
                Full map <ArrowRight size={13} />
              </button>
            }
          />
          <NetworkMap height="330px" />
        </Panel>

        <ChartFrame
          title="Estimated water loss"
          subtitle="Unaccounted-for water across the network · last hour"
          height={330}
          tableData={lossSeries}
          tableCols={[
            { key: 't', label: 'Time', format: (t) => new Date(t).toLocaleTimeString('en-GB') },
            { key: 'loss', label: 'Loss (L/min)', format: (v) => nFmt(v) },
            { key: 'flow', label: 'Flow (L/min)', format: (v) => nFmt(v) },
          ]}
        >
          <LossChart data={lossSeries} colors={colors} />
        </ChartFrame>
      </div>

      {/* ---------- Zones needing attention ---------- */}
      <div>
        <SectionTitle
          icon={Activity}
          title="Zones needing attention"
          subtitle={
            attention.length
              ? `${attention.length} of ${zones.length} zones are outside their normal envelope`
              : 'Every zone is inside its normal operating envelope'
          }
          right={
            <button onClick={() => navigate('/monitoring')} className="btn-ghost !py-1.5 !text-[12px]">
              Live monitoring <ArrowRight size={13} />
            </button>
          }
        />

        {attention.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="All zones nominal"
            message="Flow, pressure, tank levels and water quality are all tracking their expected curves. The agent will raise an alert the moment anything drifts."
            action={
              <button onClick={() => navigate('/monitoring')} className="btn-ghost !py-1.5 !text-[12px]">
                <Gauge size={13} /> Open live monitoring
              </button>
            }
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {attention.map((z) => (
              <SensorCard
                key={z.id}
                zone={z}
                history={state?.history[z.id] ?? []}
                onSelect={(zone) => {
                  setFocusedZoneId(zone.id)
                  navigate('/ai-agent')
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
