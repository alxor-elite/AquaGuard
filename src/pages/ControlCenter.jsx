import { SlidersHorizontal, Zap, GitCommitVertical, History, Siren, RotateCcw, Play, Pause } from 'lucide-react'
import {
  SimulationBanner,
  ZoneControlCard,
  PumpControlCard,
  GlobalControls,
} from '../components/ControlPanel'
import { Panel, SectionTitle, LivePill, EmptyState } from '../components/ui/Primitives'
import { BlurText, AnimatedContent, StarBorder, Magnet } from '../components/reactbits'
import { useSimulation } from '../store/SimulationContext'
import { timeAgo, clockTime } from '../utils/format'

const LOG_TONES = {
  operator: '#A90E02',
  demo: '#A90E02',
  system: '#8C8360',
}

export default function ControlCenter() {
  const { state, zones, pumps, paused, setPaused, runEmergency, reset, emergency } = useSimulation()
  const log = state?.actionLog ?? []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="Control Center"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1 text-[13px]">
            Operator actions on valves, pumps and alerts. Every command updates the simulated network state.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LivePill paused={paused} />
          <button onClick={() => setPaused((p) => !p)} className="btn-ghost !py-2 !text-[12px]">
            {paused ? <Play size={13} /> : <Pause size={13} />}
            {paused ? 'Resume' : 'Pause'} simulation
          </button>
        </div>
      </div>

      <SimulationBanner />

      {/* Demo controls */}
      <Panel padding="p-4" spotlight={false}>
        <SectionTitle
          icon={Siren}
          title="Demo scenario"
          subtitle="Inject a major pipeline rupture into Zone B and watch the agent detect, explain and recommend"
          className="!mb-3"
        />
        <div className="flex flex-wrap items-center gap-3">
          {emergency ? (
            <span className="chip animate-pulse bg-milano px-3 py-2 text-red-600 ring-1 ring-red-500/30 dark:text-red-300">
              <Siren size={12} /> Emergency active in Zone {emergency.zoneId}
            </span>
          ) : (
            <Magnet padding={50} magnetStrength={7}>
              <StarBorder
                as="button"
                onClick={() => runEmergency('B')}
                color="#FFFBD4"
                speed="4s"
                className="!rounded-xl"
                innerClassName="bg-milano text-chiffon text-[13px] font-black uppercase tracking-wide border-3 border-ink py-2.5 px-4 rounded-[10px] flex items-center gap-2 shadow-nb-sm"
              >
                <Siren size={15} /> Run Emergency Simulation
              </StarBorder>
            </Magnet>
          )}

          {/* Always available: the operator may have already isolated the leak,
              which ends the emergency but leaves valves/pumps in a changed state. */}
          <button onClick={reset} className="btn-ghost !py-2.5 !text-[12.5px]">
            <RotateCcw size={14} /> Reset Simulation
          </button>
          <p className="muted max-w-md text-[11.5px] leading-relaxed">
            Zone B flow jumps from ~500 to ~850 L/min while pressure collapses from 4.5 to ~1.8 bar. The rule
            engine fires, an alert opens, the map marker turns red and the agent recommends closing Valve B3.
          </p>
        </div>
      </Panel>

      <GlobalControls />

      {/* Pumps */}
      <div>
        <SectionTitle icon={Zap} title="Pump control" subtitle={`${pumps.filter((p) => p.status === 'RUNNING').length} of ${pumps.length} pumps running`} />
        <AnimatedContent distance={30} duration={0.5} threshold={0}>
          <div className="grid gap-3 lg:grid-cols-3">
            {pumps.map((p) => (
              <PumpControlCard key={p.id} pump={p} />
            ))}
          </div>
        </AnimatedContent>
      </div>

      {/* Valves */}
      <div>
        <SectionTitle
          icon={GitCommitVertical}
          title="Valve control"
          subtitle={`${zones.filter((z) => z.valveStatus === 'OPEN').length} of ${zones.length} zone valves open`}
        />
        <AnimatedContent distance={30} duration={0.5} delay={0.05} threshold={0}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {zones.map((z) => (
              <ZoneControlCard key={z.id} zone={z} />
            ))}
          </div>
        </AnimatedContent>
      </div>

      {/* Action log */}
      <div>
        <SectionTitle icon={History} title="Action log" subtitle="Audit trail of every command issued this session" />
        <Panel padding="p-0" spotlight={false} className="overflow-hidden">
          {log.length === 0 ? (
            <EmptyState icon={History} title="No actions yet" message="Commands you issue will be recorded here." />
          ) : (
            <div className="max-h-[380px] overflow-y-auto">
              {log.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 border-b-3 border-ink px-4 py-3 last:border-0">
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                    style={{ background: LOG_TONES[entry.kind] ?? LOG_TONES.system }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold leading-tight">{entry.label}</p>
                    <p className="muted mt-0.5 text-[11.5px] leading-snug">{entry.detail}</p>
                  </div>
                  <span className="muted num shrink-0 text-[10.5px]">
                    {clockTime(entry.ts)} · {timeAgo(entry.ts)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
