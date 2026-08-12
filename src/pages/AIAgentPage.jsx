import { useMemo } from 'react'
import { BrainCircuit, ListChecks, Radar, Gauge, Layers, Siren, RotateCcw } from 'lucide-react'
import AIAgent from '../components/AIAgent'
import { Panel, SectionTitle, StatusChip, Meter, LivePill } from '../components/ui/Primitives'
import { BlurText, ShinyText, StarBorder, Magnet } from '../components/reactbits'
import { useSimulation } from '../store/SimulationContext'
import { THRESHOLDS } from '../data/mockData'
import { statusStyle, nFmt, round } from '../utils/format'

/** The rule book, rendered — shows the marker how the detection actually works. */
const RULES = [
  {
    code: 'LEAK',
    title: 'Pipeline leakage',
    logic: `flow > normalFlow × ${THRESHOLDS.leakFlowRatio}  AND  pressure < normalPressure × ${THRESHOLDS.leakPressureRatio}`,
    result: 'CRITICAL',
  },
  {
    code: 'LOW_PRESSURE',
    title: 'Abnormal pressure',
    logic: `pressure < ${THRESHOLDS.lowPressureBar} bar  (CRITICAL below ${THRESHOLDS.criticalPressureBar} bar)`,
    result: 'WARNING',
  },
  {
    code: 'HIGH_CONSUMPTION',
    title: 'Unusual consumption',
    logic: `consumption > historicalAverage × ${THRESHOLDS.highConsumptionRatio}`,
    result: 'WARNING',
  },
  {
    code: 'PUMP_FAILURE',
    title: 'Pump failure',
    logic: `pumpStatus = RUNNING  AND  flow < expectedFlow × ${THRESHOLDS.pumpFailureFlowRatio}`,
    result: 'CRITICAL',
  },
  {
    code: 'PUMP_DEGRADED',
    title: 'Pump efficiency loss',
    logic: 'pumpStatus = RUNNING  AND  flow 40–72% of rated  AND  pressure < 90% of rated',
    result: 'WARNING',
  },
  {
    code: 'BLOCKAGE',
    title: 'Pipeline blockage',
    logic: `flow < normalFlow × ${THRESHOLDS.blockageFlowRatio}  AND  pressure > normalPressure × ${THRESHOLDS.blockagePressureRatio}`,
    result: 'WARNING',
  },
  {
    code: 'WATER_SHORTAGE',
    title: 'Low reservoir level',
    logic: `tankLevel < ${THRESHOLDS.lowTankPercent}%  AND  consumption > averageConsumption`,
    result: 'CRITICAL',
  },
  {
    code: 'WASTAGE',
    title: 'Water wastage',
    logic: `flow > consumption × ${THRESHOLDS.wastageRatio}  (sustained, valve open)`,
    result: 'WARNING',
  },
  {
    code: 'QUALITY',
    title: 'Water-quality abnormality',
    logic: 'pH ∉ [6.5, 8.5]  OR  turbidity > 5 NTU  OR  chlorine ∉ [0.2, 4] mg/L  OR  TDS ∉ [50, 500] ppm',
    result: 'CRITICAL',
  },
]

export default function AIAgentPage() {
  const { zones, summary, paused, setFocusedZoneId, focusedZoneId, runEmergency, reset, emergency, state } =
    useSimulation()

  const detections = useMemo(
    () =>
      zones
        .flatMap((z) => z.issues.map((i) => ({ ...i, zone: z })))
        .sort((a, b) =>
          a.severity === b.severity ? b.confidence - a.confidence : a.severity === 'CRITICAL' ? -1 : 1,
        ),
    [zones],
  )

  const ruleHits = useMemo(() => {
    const map = {}
    detections.forEach((d) => {
      map[d.code] = (map[d.code] ?? 0) + 1
    })
    return map
  }, [detections])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="AI Agent"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1 text-[13px]">
            Continuous anomaly detection across {zones.length} zones ·{' '}
            {state ? nFmt(zones.length * 8) : '—'} sensor channels · {detections.length} open detection
            {detections.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LivePill paused={paused} />
          {emergency ? (
            <button onClick={reset} className="btn-ghost !py-2 !text-[12px]">
              <RotateCcw size={13} /> Reset Simulation
            </button>
          ) : (
            <Magnet padding={40} magnetStrength={7}>
              <StarBorder
                as="button"
                onClick={() => runEmergency('B')}
                color="#FFFBD4"
                speed="4s"
                className="!rounded-xl"
                innerClassName="bg-milano text-chiffon text-[12px] font-black uppercase tracking-wide border-3 border-ink py-2 px-3.5 rounded-[10px] flex items-center gap-1.5 shadow-nb-sm"
              >
                <Siren size={13} /> Run Emergency Simulation
              </StarBorder>
            </Magnet>
          )}
        </div>
      </div>

      {/* The briefing */}
      <AIAgent variant="full" />

      {/* Detection queue + rule book */}
      {/* items-start: let each column size to its own content instead of
          stretching the shorter panel to the row height. */}
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_400px]">
        <Panel padding="p-4" spotlight={false}>
          <SectionTitle
            icon={ListChecks}
            title="Detection queue"
            subtitle="Every rule violation the agent currently holds, ranked by severity then confidence"
          />

          {detections.length === 0 ? (
            <p className="muted py-10 text-center text-[13px]">
              No rule violations across the network. Everything is inside its envelope. 🟢
            </p>
          ) : (
            <div className="space-y-2">
              {detections.map((d, i) => {
                const st = statusStyle(d.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING')
                const active = focusedZoneId === d.zone.id
                return (
                  <button
                    key={`${d.zone.id}-${d.code}`}
                    onClick={() => setFocusedZoneId(d.zone.id)}
                    className={`w-full animate-fade-up rounded-[10px] border-3 border-ink p-3 text-left transition-all duration-200 hover:border-ink ${
                      active ? 'border-ink bg-[rgb(var(--surface-2))]' : ''
                    }`}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: st.hex }} />
                        <p className="truncate text-[13px] font-bold">{d.title}</p>
                        <span className="chip !text-[9px] muted ">{d.code}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="muted num text-[11px]">{d.zone.shortName}</span>
                        <StatusChip status={d.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING'} showDot={false} />
                      </div>
                    </div>
                    <p className="muted mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed">{d.observation}</p>
                    <div className="mt-2 flex items-center gap-2.5">
                      <span className="muted text-[10px] font-bold uppercase tracking-wider">Confidence</span>
                      <Meter value={d.confidence} tone={st.hex} className="max-w-[130px]" />
                      <span className="num text-[11.5px] font-extrabold">{d.confidence}%</span>
                      {d.estimatedLossLpm > 0 && (
                        <span className="num ml-auto text-[11px] font-bold text-milano dark:text-[#F0655A]">
                          {nFmt(d.estimatedLossLpm)} L/min lost
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel padding="p-4" spotlight={false}>
            <SectionTitle icon={Radar} title="Agent vitals" className="!mb-3" />
            <div className="grid grid-cols-2 gap-2.5">
              {[
                ['Zones watched', zones.length],
                ['Sensor channels', zones.length * 8],
                ['Rules evaluated', RULES.length],
                ['Open detections', detections.length],
                ['Sweep interval', '3 s'],
                ['Network health', `${summary?.health ?? '—'}/100`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-[10px] border-3 border-ink p-2.5" style={{ background: 'rgb(var(--surface-2))' }}>
                  <p className="muted text-[9.5px] font-bold uppercase tracking-wider">{k}</p>
                  <p className="num mt-0.5 text-[15px] font-extrabold">{v}</p>
                </div>
              ))}
            </div>
            <p className="muted mt-3 text-[11px] leading-relaxed">
              <ShinyText
                text="The agent combines multiple sensor channels per rule — no single reading can raise a critical alarm on its own."
                speed={6}
                color="#7d99ad"
                shineColor="#22d3ee"
              />
            </p>
          </Panel>

          <Panel padding="p-4" spotlight={false}>
            <SectionTitle
              icon={Layers}
              title="Rule book"
              subtitle="The detection logic, exactly as implemented"
              className="!mb-3"
            />
            <div className="space-y-2">
              {RULES.map((r) => {
                const hits = ruleHits[r.code] ?? 0
                const st = statusStyle(r.result)
                return (
                  <div
                    key={r.code}
                    className={`rounded-[10px] border-3 border-ink p-2.5 transition-colors ${hits ? 'border-ink bg-[rgb(var(--surface-2))]' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12px] font-bold">{r.title}</p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {hits > 0 && (
                          <span className="chip !text-[9px] bg-milano text-milano dark:text-[#F0655A]">
                            {hits} firing
                          </span>
                        )}
                        <span className="chip !text-[9px]" style={{ background: `${st.hex}1a`, color: st.hex }}>
                          {r.result}
                        </span>
                      </div>
                    </div>
                    <code className="muted mt-1.5 block rounded-lg px-2 py-1.5 font-mono text-[10.5px] leading-relaxed" style={{ background: 'rgb(var(--surface-2))' }}>
                      {r.logic}
                    </code>
                  </div>
                )
              })}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
