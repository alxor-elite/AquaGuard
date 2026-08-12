import { useNavigate } from 'react-router-dom'
import { Map as MapIcon, Droplets, Zap, GitFork, Home, Target, BrainCircuit } from 'lucide-react'
import NetworkMap from '../components/NetworkMap'
import { Panel, SectionTitle, StatusChip, DataRow, LivePill } from '../components/ui/Primitives'
import { BlurText } from '../components/reactbits'
import { useSimulation } from '../store/SimulationContext'
import { RESERVOIR, PUMP_STATION, JUNCTIONS } from '../data/mockData'
import { statusStyle, nFmt, round } from '../utils/format'
import { diagnosisText } from '../services/anomalyDetection'

/** Reservoir → pump → junction → zone → household, as a readable hierarchy. */
function TopologyTree() {
  const { zones, state } = useSimulation()

  return (
    <div className="space-y-2.5">
      {/* text-ink is explicit: these tiles keep a fixed light fill in both
          themes, so they must not inherit the dark theme's cream ink. */}
      <div className="flex items-center gap-2.5 rounded-[10px] border-3 border-ink bg-chiffon px-3 py-2.5 text-ink shadow-nb-sm">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-2 border-ink bg-milano text-chiffon">
          <Droplets size={15} strokeWidth={2.8} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-extrabold">{RESERVOIR.name}</p>
          <p className="num text-[10.5px] font-bold text-ink/70">
            {round(state?.reservoir.level ?? 0)}% · {nFmt(RESERVOIR.capacityLitres / 1000)} kL capacity
          </p>
        </div>
      </div>

      <div className="ml-4 border-l-2 border-dashed pl-4">
        <div className="flex items-center gap-2.5 rounded-[10px] border-3 border-ink bg-warning px-3 py-2.5 text-ink shadow-nb-sm">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-2 border-ink bg-milano text-chiffon">
            <Zap size={15} strokeWidth={2.8} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-extrabold">{PUMP_STATION.name}</p>
            <p className="text-[10.5px] font-bold text-ink/70">
              {(state?.pumps ?? []).filter((p) => p.status === 'RUNNING').length}/
              {state?.pumps.length ?? 0} pumps running
            </p>
          </div>
        </div>

        <div className="ml-4 mt-2.5 space-y-2.5 border-l-2 border-dashed pl-4">
          {JUNCTIONS.map((j) => {
            const fed = zones.filter((z) => z.junction === j.id)
            return (
              <div key={j.id}>
                <div className="flex items-center gap-2.5 rounded-[10px] border-3 border-ink px-3 py-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg muted">
                    <GitFork size={13} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-bold">{j.name}</p>
                    <p className="muted text-[10px]">{fed.length} zones downstream</p>
                  </div>
                </div>
                <div className="ml-3.5 mt-2 space-y-1.5 border-l-2 border-dashed pl-3.5">
                  {fed.map((z) => {
                    const st = statusStyle(z.status)
                    return (
                      <div key={z.id} className="flex items-center gap-2 rounded-[8px] border-3 border-ink px-2.5 py-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: st.hex }} />
                        <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold">{z.shortName}</span>
                        <span className="muted num flex shrink-0 items-center gap-1 text-[10px]">
                          <Home size={9} /> {nFmt(z.households)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default function NetworkMapPage() {
  const navigate = useNavigate()
  const { zones, focusedZoneId, setFocusedZoneId, paused } = useSimulation()
  const focused = zones.find((z) => z.id === focusedZoneId) ?? null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="Water Network Map"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1 text-[13px]">
            Click any zone marker for live readings and the agent's diagnosis. Critical zones pulse.
          </p>
        </div>
        <LivePill paused={paused} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Panel padding="p-3" spotlight={false}>
          <NetworkMap height="min(66vh, 620px)" />
        </Panel>

        <div className="space-y-4">
          {/* Focused zone detail */}
          <Panel padding="p-4">
            <SectionTitle
              icon={Target}
              title={focused ? focused.shortName : 'Select a zone'}
              subtitle={focused ? focused.name.split('·')[1]?.trim() : 'Click a marker on the map'}
              className="!mb-3"
              right={focused ? <StatusChip status={focused.status} /> : null}
            />

            {!focused ? (
              <p className="muted py-6 text-center text-[12.5px]">
                No zone selected. Click a coloured marker to inspect it.
              </p>
            ) : (
              <>
                <div className="space-y-0.5 border-t-3 border-ink pt-2.5">
                  <DataRow label="Flow" value={`${nFmt(focused.flow)} L/min`} />
                  <DataRow label="Normal flow" value={`${nFmt(focused.normalFlow)} L/min`} />
                  <DataRow
                    label="Pressure"
                    value={`${round(focused.pressure, 1)} bar`}
                    tone={focused.pressure < 2.5 ? '#A90E02' : undefined}
                  />
                  <DataRow label="Tank level" value={`${round(focused.tankLevel)}%`} />
                  <DataRow label="Consumption" value={`${nFmt(focused.consumption)} L/min`} />
                  <DataRow label="Households" value={nFmt(focused.households)} />
                  <DataRow label="Pump" value={`${focused.pump} · ${focused.pumpStatus}`} />
                  <DataRow label="Valve" value={focused.valveStatus} />
                </div>

                <div
                  className="mt-3 rounded-xl p-3"
                  style={{
                    background: `${statusStyle(focused.status).hex}12`,
                    border: `1px solid ${statusStyle(focused.status).hex}33`,
                  }}
                >
                  <p
                    className="mb-1 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider"
                    style={{ color: statusStyle(focused.status).hex }}
                  >
                    <BrainCircuit size={11} /> AI Diagnosis
                  </p>
                  <p className="text-[12.5px] font-semibold leading-snug">{diagnosisText(focused)}</p>
                  {focused.primaryIssue && (
                    <p className="muted mt-1.5 text-[11.5px] leading-snug">
                      {focused.primaryIssue.recommendation}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => navigate('/ai-agent')}
                    className="btn-primary flex-1 !py-1.5 !text-[12px]"
                  >
                    <BrainCircuit size={13} /> Full analysis
                  </button>
                  <button onClick={() => setFocusedZoneId(null)} className="btn-ghost !py-1.5 !text-[12px]">
                    Clear
                  </button>
                </div>
              </>
            )}
          </Panel>

          <Panel padding="p-4" spotlight={false}>
            <SectionTitle icon={MapIcon} title="Network topology" className="!mb-3" />
            <TopologyTree />
          </Panel>
        </div>
      </div>
    </div>
  )
}
