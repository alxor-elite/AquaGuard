import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  TrendingUp,
  Droplets,
  AlertTriangle,
  Zap,
  TrendingDown,
  Clock,
  Target,
  Lightbulb,
  CheckCircle2,
} from 'lucide-react'
import { Panel, SectionTitle, SeverityChip, Meter, EmptyState, LivePill } from '../components/ui/Primitives'
import { BlurText, AnimatedContent } from '../components/reactbits'
import { ChartFrame, ProjectionChart, seriesColors } from '../components/Charts'
import { useSimulation } from '../store/SimulationContext'
import { projectReservoir } from '../services/predictions'
import { dateTime, nFmt, round } from '../utils/format'

const ICONS = {
  droplet: Droplets,
  alert: AlertTriangle,
  pump: Zap,
  trend: TrendingUp,
  loss: TrendingDown,
}

function PredictionCard({ prediction, index, onOpenZone }) {
  const Icon = ICONS[prediction.icon] ?? TrendingUp
  const tone =
    prediction.severity === 'HIGH' ? '#A90E02' : prediction.severity === 'MEDIUM' ? '#E8A200' : '#A90E02'

  return (
    <div
      className="glass card-hover animate-fade-up border-l-[3px] p-4"
      style={{ borderLeftColor: tone, animationDelay: `${index * 60}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl"
            style={{ background: `${tone}1f`, color: tone }}
          >
            <Icon size={17} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: tone }}>
              {prediction.type}
            </p>
            <p className="mt-0.5 text-[14px] font-bold leading-snug">{prediction.prediction}</p>
          </div>
        </div>
        <SeverityChip severity={prediction.severity} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 border-t-3 border-ink pt-3 sm:grid-cols-3">
        <div>
          <p className="muted flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider">
            <Target size={10} /> Probability
          </p>
          <p className="num mt-1 text-[16px] font-extrabold leading-none">{prediction.probability}%</p>
          <Meter value={prediction.probability} tone={tone} className="mt-1.5" />
        </div>
        <div>
          <p className="muted flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider">
            <Clock size={10} /> Expected in
          </p>
          <p className="num mt-1 text-[16px] font-extrabold leading-none">{prediction.horizonText}</p>
          <p className="muted mt-1 text-[10px]">{dateTime(prediction.expectedAt)}</p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <p className="muted text-[9.5px] font-bold uppercase tracking-wider">Scope</p>
          <p className="mt-1 text-[14px] font-bold leading-none">{prediction.zoneName}</p>
          {prediction.zoneId && (
            <button
              onClick={() => onOpenZone(prediction.zoneId)}
              className="mt-1.5 text-[11px] font-bold text-milano hover:underline dark:text-[#F0655A]"
            >
              Analyse zone →
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <div className="rounded-[10px] border-3 border-ink p-2.5" style={{ background: 'rgb(var(--surface-2))' }}>
          <p className="muted mb-1 text-[9.5px] font-bold uppercase tracking-wider">Reason</p>
          <p className="text-[12.5px] leading-relaxed">{prediction.reason}</p>
        </div>
        <div className="flex items-start gap-2 rounded-[10px] border-3 border-ink p-2.5" style={{ background: 'rgb(var(--surface-2))' }}>
          <Lightbulb size={13} className="mt-0.5 shrink-0 text-[#E8A200]" />
          <div>
            <p className="muted mb-0.5 text-[9.5px] font-bold uppercase tracking-wider">Recommended action</p>
            <p className="text-[12.5px] font-semibold leading-relaxed">{prediction.action}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Predictions() {
  const navigate = useNavigate()
  const { state, predictions, paused, setFocusedZoneId, pumps } = useSimulation()

  const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  const colors = seriesColors(theme)

  const projection = useMemo(() => (state ? projectReservoir(state, 12) : []), [state])
  const high = predictions.filter((p) => p.severity === 'HIGH')

  const openZone = (zoneId) => {
    setFocusedZoneId(zoneId)
    navigate('/ai-agent')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="AI Predictions"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1 text-[13px]">
            Forward-looking risks extrapolated from 7 days of telemetry trends · {predictions.length} active
            forecast{predictions.length === 1 ? '' : 's'}
            {high.length > 0 && ` · ${high.length} high severity`}
          </p>
        </div>
        <LivePill paused={paused} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {predictions.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No forecast risks above threshold"
              message="Every trend line is stable. The agent re-projects on each sweep and will surface a prediction as soon as a trajectory turns unfavourable."
            />
          ) : (
            <AnimatedContent distance={30} duration={0.5} threshold={0}>
              <div className="space-y-3">
                {predictions.map((p, i) => (
                  <PredictionCard key={p.id} prediction={p} index={i} onOpenZone={openZone} />
                ))}
              </div>
            </AnimatedContent>
          )}
        </div>

        <div className="space-y-4">
          <ChartFrame
            title="Reservoir projection"
            subtitle="Next 12 hours at the current inflow/outflow balance"
            height={210}
            tableData={projection}
            tableCols={[
              { key: 'hour', label: 'Hour', format: (h) => `+${h}h` },
              { key: 'projected', label: 'Level (%)' },
            ]}
          >
            <ProjectionChart data={projection} colors={colors} />
          </ChartFrame>

          <Panel padding="p-4" spotlight={false}>
            <SectionTitle icon={Zap} title="Pump health forecast" className="!mb-3" />
            <div className="space-y-2.5">
              {pumps.map((p) => {
                const risk = Math.min(
                  99,
                  Math.round(
                    (100 - p.efficiencyPct) * 0.9 +
                      p.vibrationMm * 4.2 +
                      Math.max(0, p.motorTempC - 60) * 0.8 +
                      Math.max(0, p.lastServiceDays - 180) * 0.05,
                  ),
                )
                const tone = risk > 70 ? '#A90E02' : risk > 45 ? '#E8A200' : '#0B8A3D'
                return (
                  <div key={p.id} className="rounded-[10px] border-3 border-ink p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12.5px] font-bold">{p.name}</p>
                      <span className="num text-[12px] font-extrabold" style={{ color: tone }}>
                        {risk}% risk
                      </span>
                    </div>
                    <Meter value={risk} tone={tone} className="mt-2" />
                    <div className="muted mt-2 grid grid-cols-3 gap-1 text-[10px]">
                      <span className="num">{round(p.efficiencyPct)}% eff</span>
                      <span className="num">{round(p.vibrationMm, 1)} mm/s</span>
                      <span className="num">{round(p.motorTempC)}°C</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>

          <Panel padding="p-4" spotlight={false}>
            <SectionTitle icon={TrendingUp} title="How the forecast works" className="!mb-2" />
            <ul className="muted space-y-2 text-[11.5px] leading-relaxed">
              <li>
                <strong className="text-milano dark:text-[#F0655A]">Trend extrapolation.</strong> A
                least-squares slope over the last 40 samples projects tank levels and pressure forward to
                the threshold crossing.
              </li>
              <li>
                <strong className="text-milano dark:text-[#F0655A]">Day-over-day comparison.</strong>{' '}
                Consumption is compared to the same window 24 hours ago to catch demand that is growing
                rather than merely high.
              </li>
              <li>
                <strong className="text-milano dark:text-[#F0655A]">Condition monitoring.</strong> Pump
                risk combines efficiency loss, ISO 10816 vibration, motor temperature and time since
                service.
              </li>
              <li>
                Every number on this page is derived from the simulated history in{' '}
                <code className="rounded px-1 py-0.5 font-mono text-[10.5px]">
                  services/predictions.js
                </code>
                — nothing is hard-coded.
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  )
}
