import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BrainCircuit,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lightbulb,
  Droplets,
  Gauge,
  ShieldAlert,
  Search,
  CircleSlash,
  RefreshCw,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import { ElectricBorder, DecryptedText } from './reactbits'
import { ThinkingDots, SeverityChip, Meter } from './ui/Primitives'
import { useSimulation } from '../store/SimulationContext'
import { reasoningSteps } from '../services/aiAgent'
import { statusStyle, nFmt, round, timeAgo } from '../utils/format'

const ACTION_ICONS = {
  INSPECT: Search,
  CLOSE_VALVE: CircleSlash,
  OPEN_VALVE: Droplets,
  RESTART_PUMP: RefreshCw,
  STOP_PUMP: ShieldAlert,
}

/** Flat outlined sub-panel used throughout the briefing. */
function Block({ icon: Icon, title, children, className = '', style }) {
  return (
    <div
      className={`rounded-[10px] border-3 border-ink p-3 ${className}`}
      style={{ background: 'rgb(var(--surface-2))', ...style }}
    >
      {title && (
        <p className="mb-1.5 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-[0.14em]">
          {Icon && <Icon size={11} strokeWidth={3} />}
          {title}
        </p>
      )}
      {children}
    </div>
  )
}

/**
 * Animated reasoning trace.
 * `runKey` must be a STABLE string: `steps` is rebuilt on every 3s tick, so
 * keying the effect on the array identity would restart the reveal forever.
 */
function ReasoningTrace({ steps, running, runKey }) {
  const [shown, setShown] = useState(0)
  const total = steps.length

  useEffect(() => {
    setShown(0)
    if (!running) return undefined
    const id = setInterval(() => setShown((n) => (n >= total ? n : n + 1)), 420)
    return () => clearInterval(id)
  }, [runKey, running, total])

  return (
    <ol className="space-y-1.5">
      {steps.slice(0, running ? shown : steps.length).map((s, i) => (
        <li key={i} className="flex animate-slide-in items-start gap-2 text-[12px] font-semibold">
          <CheckCircle2 size={13} strokeWidth={3} className="mt-0.5 shrink-0 text-milano dark:text-[#F0655A]" />
          <span>{s}</span>
        </li>
      ))}
      {running && shown < steps.length && (
        <li className="flex items-center gap-2 text-[12px]">
          <ThinkingDots />
          <span className="muted font-bold italic">analysing…</span>
        </li>
      )}
    </ol>
  )
}

function EvidenceGrid({ evidence }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {evidence.map((e) => {
        const bad = e.invert ? e.delta < -12 : e.delta > 22
        return (
          <div
            key={e.label}
            className="rounded-[10px] border-3 border-ink p-2.5"
            style={{ background: 'rgb(var(--surface-2))' }}
          >
            <p className="text-[9px] font-black uppercase tracking-wider">{e.label}</p>
            <p className="num mt-1 text-[15px] font-black leading-none">{e.value}</p>
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <span className="muted text-[9.5px] font-bold">vs {e.baseline}</span>
              <span
                className={`num rounded-full border-2 border-ink px-1.5 text-[9.5px] font-black ${
                  bad ? 'bg-milano text-chiffon' : ''
                }`}
              >
                {e.delta > 0 ? '+' : ''}
                {e.delta}%
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/**
 * The AI Agent panel.
 * `variant="full"` is the dedicated AI Agent page card;
 * `variant="compact"` is the dashboard embed.
 */
export default function AIAgent({ variant = 'full' }) {
  const navigate = useNavigate()
  const { state, briefing, dispatchAction, setFocusedZoneId, focusedZoneId, zones } = useSimulation()
  const [thinking, setThinking] = useState(true)

  const key = briefing ? `${briefing.zone.id}:${briefing.issue?.code ?? 'ok'}` : 'none'
  const steps = useMemo(() => (state ? reasoningSteps(state, briefing) : []), [state, briefing])
  const stepCount = steps.length

  useEffect(() => {
    setThinking(true)
    const id = setTimeout(() => setThinking(false), stepCount * 420 + 500)
    return () => clearTimeout(id)
  }, [key, stepCount])

  if (!briefing) {
    return (
      <div className="glass p-6">
        <div className="flex items-center gap-2">
          <BrainCircuit size={18} strokeWidth={2.8} />
          <p className="display-title text-[15px]">AI Agent</p>
        </div>
        <p className="muted mt-2 text-sm font-semibold">Waiting for the first telemetry sweep…</p>
      </div>
    )
  }

  const { zone, issue, severity, confidence } = briefing
  const st = statusStyle(zone.status)
  const isCritical = zone.status === 'CRITICAL'

  const body = (
    <div className="overflow-hidden rounded-[11px]">
      {/* header — flat red band */}
      <div className="flex flex-wrap items-center gap-3 border-b-3 border-ink bg-milano px-4 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border-3 border-ink bg-chiffon">
          <BrainCircuit size={19} strokeWidth={2.8} className="text-ink" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="display-title text-[15px] leading-none text-chiffon">AI Agent</p>
            <span className="chip !px-2 !text-[8.5px]">autonomous</span>
          </div>
          <p className="mt-1 text-[11px] font-bold text-chiffon/85">
            {thinking ? (
              <span className="inline-flex items-center gap-1.5">
                Analysing {zones.length} zones <ThinkingDots />
              </span>
            ) : (
              <>
                Last sweep {timeAgo(zone.updatedAt)} · {zones.length} zones · 8 channels each
              </>
            )}
          </p>
        </div>

        {/* zone selector so the operator can interrogate any zone */}
        <select
          value={focusedZoneId ?? ''}
          onChange={(e) => setFocusedZoneId(e.target.value || null)}
          className="nb-input px-2 py-1.5 text-[11px] font-black uppercase"
          aria-label="Choose which zone the agent analyses"
        >
          <option value="">Auto · top priority</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.shortName} — {z.status}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3.5 px-4 py-4" style={{ background: 'rgb(var(--surface))' }}>
        {/* headline */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-3 border-ink"
                style={{ background: issue ? st.hex : '#0B8A3D', color: issue ? st.on : '#FFFBD4' }}
              >
                {issue ? (
                  <AlertTriangle size={16} strokeWidth={3} className={isCritical ? 'animate-pulse' : ''} />
                ) : (
                  <CheckCircle2 size={16} strokeWidth={3} />
                )}
              </span>
              <h3 className="display-title text-[20px] leading-tight">
                <DecryptedText
                  key={key}
                  text={briefing.headline}
                  animateOn="view"
                  sequential
                  speed={22}
                  maxIterations={8}
                  revealDirection="start"
                  parentClassName="inline-block"
                  className=""
                  encryptedClassName="opacity-40"
                />
              </h3>
            </div>
            <p className="muted mt-1.5 text-[12px] font-bold">
              Zone: <span className="text-milano dark:text-[#F0655A]">{zone.shortName}</span> ·{' '}
              {zone.name.split('·')[1]?.trim()} · {nFmt(zone.households)} households
            </p>
          </div>
          <SeverityChip severity={severity} />
        </div>

        {/* reasoning trace */}
        <Block icon={Sparkles} title="Reasoning trace">
          <ReasoningTrace steps={steps} running={thinking} runKey={key} />
        </Block>

        {!thinking && (
          <div className="animate-fade-up space-y-3.5">
            {/* observation + analysis */}
            <div className="grid gap-3 lg:grid-cols-2">
              <Block icon={Eye} title="Observation">
                <p className="text-[12.5px] font-semibold leading-relaxed">{briefing.observation}</p>
              </Block>
              <Block icon={BrainCircuit} title="Analysis">
                <p className="text-[12.5px] font-semibold leading-relaxed">{briefing.analysis}</p>
              </Block>
            </div>

            {/* evidence */}
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-[0.14em]">
                <Gauge size={11} strokeWidth={3} /> Sensor evidence
              </p>
              <EvidenceGrid evidence={briefing.evidence} />
            </div>

            {/* metrics strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Block title="Estimated loss">
                <p className="num text-[19px] font-black leading-none">
                  {briefing.lossLpm > 0 ? nFmt(briefing.lossLpm) : '0'}
                  <span className="ml-1 text-[10px] font-black uppercase opacity-70">L/min</span>
                </p>
                <p className="muted mt-1 text-[10px] font-bold">
                  {briefing.lossLpm > 0 ? `${nFmt(briefing.lossLph)} L/hr` : 'no measurable loss'}
                </p>
              </Block>
              <Block title="Severity">
                <p className="text-[19px] font-black leading-none" style={{ color: st.hex }}>
                  {severity}
                </p>
                <p className="muted mt-1 text-[10px] font-bold">zone status {zone.status}</p>
              </Block>
              <Block title="Confidence" className="col-span-2 sm:col-span-1">
                <p className="num text-[19px] font-black leading-none text-milano dark:text-[#F0655A]">
                  {confidence}%
                </p>
                <Meter value={confidence} tone="#A90E02" className="mt-2" />
              </Block>
            </div>

            {/* recommendation */}
            <div
              className="rounded-[10px] border-3 border-ink p-3.5 shadow-nb-sm"
              style={{ background: issue ? st.hex : 'rgb(var(--surface-2))' }}
            >
              <p
                className="mb-1.5 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-[0.14em]"
                style={{ color: issue ? st.on : undefined }}
              >
                <Lightbulb size={11} strokeWidth={3} /> Recommended action
              </p>
              <p
                className="text-[13.5px] font-bold leading-relaxed"
                style={{ color: issue ? st.on : undefined }}
              >
                {briefing.recommendation}
              </p>

              {briefing.actions?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {briefing.actions.map((a) => {
                    const Icon = ACTION_ICONS[a.type] ?? ChevronRight
                    return (
                      <button
                        key={a.type + a.label}
                        onClick={() => dispatchAction({ ...a, zoneId: zone.id })}
                        className="btn-ghost !py-1.5 !text-[11.5px]"
                      >
                        <Icon size={13} strokeWidth={3} />
                        {a.label}
                      </button>
                    )
                  })}
                  <button onClick={() => navigate('/control')} className="btn-ghost !py-1.5 !text-[11.5px]">
                    <ChevronRight size={13} strokeWidth={3} />
                    Control Center
                  </button>
                </div>
              )}
            </div>

            {/* secondary issues */}
            {briefing.otherIssues?.length > 0 && (
              <div>
                <p className="mb-2 text-[9.5px] font-black uppercase tracking-[0.14em]">
                  Also detected in this zone
                </p>
                <div className="space-y-1.5">
                  {briefing.otherIssues.map((o) => {
                    const os = statusStyle(o.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING')
                    return (
                      <div
                        key={o.code}
                        className="flex items-center gap-2 rounded-[8px] border-3 border-ink px-3 py-1.5"
                        style={{ background: 'rgb(var(--surface-2))' }}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-ink"
                          style={{ background: os.hex }}
                        />
                        <span className="min-w-0 flex-1 truncate text-[12px] font-extrabold">{o.title}</span>
                        <span className="num shrink-0 text-[11px] font-black">{o.confidence}%</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {variant === 'compact' && (
              <button onClick={() => navigate('/ai-agent')} className="btn-primary w-full !py-2 !text-[12px]">
                Open full AI Agent panel
                <ChevronRight size={14} strokeWidth={3} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )

  // Critical diagnoses get the react-bits electric border, in Milano Red.
  if (isCritical) {
    return (
      <ElectricBorder color="#A90E02" speed={1.1} chaos={0.35} borderRadius={14} className="!block">
        <div className="glass overflow-hidden !p-0">{body}</div>
      </ElectricBorder>
    )
  }

  return <div className="glass overflow-hidden !p-0">{body}</div>
}
