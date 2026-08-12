import {
  Gauge,
  Droplet,
  Waves as WavesIcon,
  Users,
  Zap,
  GitCommitVertical,
  Thermometer,
  FlaskConical,
} from 'lucide-react'
import { GlareHover } from './reactbits'
import { StatusChip, LiveValue, Meter, Sparkline } from './ui/Primitives'
import { statusStyle, round, nFmt } from '../utils/format'

/** One sensor readout inside the card. */
function Reading({ icon: Icon, label, value, decimals, suffix, tone, ratio }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center gap-1 text-[9.5px] font-black uppercase tracking-wider">
        <Icon size={11} strokeWidth={3} />
        <span className="truncate">{label}</span>
      </div>
      <p className="text-[16px] font-black leading-none">
        <LiveValue value={value} decimals={decimals} suffix={suffix} />
      </p>
      {ratio != null && <Meter value={ratio} tone={tone} height="h-1.5" className="mt-1.5" />}
    </div>
  )
}

/**
 * Live sensor card for one zone — the card form of the monitoring table row.
 * Wrapped in react-bits <GlareHover> for the sweeping highlight on hover.
 */
export default function SensorCard({ zone, history = [], onSelect, compact = false }) {
  const st = statusStyle(zone.status)
  const flowPts = history.slice(-30).map((h) => h.flow)
  const pressurePct = (zone.pressure / (zone.normalPressure * 1.4)) * 100
  const flowPct = (zone.flow / (zone.normalFlow * 1.8)) * 100

  return (
    <GlareHover
      width="100%"
      height="100%"
      background="transparent"
      borderColor="transparent"
      borderRadius="14px"
      glareColor="#FFFBD4"
      glareOpacity={0.28}
      glareSize={220}
      transitionDuration={700}
      className="!block !h-auto !w-full"
      style={{ display: 'block', height: 'auto', width: '100%' }}
    >
      <button
        type="button"
        onClick={() => onSelect?.(zone)}
        className="card-hover glass w-full overflow-hidden p-0 text-left"
      >
        {/* Coloured status header bar */}
        <div
          className="flex items-center justify-between gap-2 border-b-3 border-ink px-3.5 py-2"
          style={{ background: st.hex }}
        >
          <div className="min-w-0">
            <p
              className="display-title truncate text-[15px] leading-none"
              style={{ color: st.on }}
            >
              {zone.shortName}
            </p>
            <p
              className="truncate text-[10px] font-bold uppercase tracking-wide opacity-80"
              style={{ color: st.on }}
            >
              {zone.name.split('·')[1]?.trim()}
            </p>
          </div>
          <StatusChip status={zone.status} className="!border-ink bg-chiffon !text-ink" showDot={false} />
        </div>

        <div className="p-3.5">
          <div className={`grid gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
            <Reading icon={WavesIcon} label="Flow" value={zone.flow} suffix="L/min" tone={st.hex} ratio={flowPct} />
            <Reading
              icon={Gauge}
              label="Pressure"
              value={zone.pressure}
              decimals={1}
              suffix="bar"
              tone={st.hex}
              ratio={pressurePct}
            />
            <Reading icon={Droplet} label="Tank" value={zone.tankLevel} suffix="%" tone={st.hex} ratio={zone.tankLevel} />
            <Reading icon={Users} label="Usage" value={zone.consumption} suffix="L/min" tone={st.hex} />
          </div>

          {!compact && (
            <>
              <div
                className="mt-3 overflow-hidden rounded-[8px] border-2 border-ink"
                style={{ background: 'rgb(var(--surface-2))' }}
              >
                <Sparkline points={flowPts} tone={st.hex} height={28} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span
                  className={`chip !px-2 !text-[9.5px] ${
                    zone.pumpStatus === 'RUNNING' ? 'bg-normal text-chiffon' : 'bg-milano text-chiffon'
                  }`}
                >
                  <Zap size={10} strokeWidth={3} />
                  {zone.pump} {zone.pumpStatus}
                </span>
                <span
                  className={`chip !px-2 !text-[9.5px] ${
                    zone.valveStatus === 'OPEN' ? '' : 'bg-warning text-ink'
                  }`}
                >
                  <GitCommitVertical size={10} strokeWidth={3} />
                  Valve {zone.valveStatus}
                </span>
                <span className="chip !px-2 !text-[9.5px]">
                  <Thermometer size={10} strokeWidth={3} />
                  {round(zone.temperature, 1)}°C
                </span>
                <span className="chip !px-2 !text-[9.5px]">
                  <FlaskConical size={10} strokeWidth={3} />
                  pH {zone.quality.ph}
                </span>
              </div>
            </>
          )}

          {zone.primaryIssue && (
            <p
              className="mt-3 rounded-[8px] border-3 border-ink px-2.5 py-2 text-[11.5px] font-bold leading-snug"
              style={{ background: st.hex, color: st.on }}
            >
              <span className="font-black uppercase">AI:</span> {zone.primaryIssue.title} ·{' '}
              {zone.primaryIssue.confidence}% confidence
              {zone.estimatedLossLpm > 0 && ` · ~${nFmt(zone.estimatedLossLpm)} L/min lost`}
            </p>
          )}
        </div>
      </button>
    </GlareHover>
  )
}
