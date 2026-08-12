import { useState } from 'react'
import {
  Power,
  RefreshCw,
  CircleSlash,
  Droplets,
  BellOff,
  ShieldAlert,
  Waves as WavesIcon,
  Gauge,
  Zap,
  TriangleAlert,
  RotateCcw,
} from 'lucide-react'
import { StatusChip, Meter, DataRow } from './ui/Primitives'
import { useSimulation } from '../store/SimulationContext'
import { statusStyle, nFmt, round } from '../utils/format'

/** Loud, unmissable reminder that nothing here touches real infrastructure. */
export function SimulationBanner() {
  return (
    <div className="nb-stripes flex items-start gap-3 rounded-[14px] border-3 border-ink bg-warning px-4 py-3 shadow-nb">
      <TriangleAlert size={20} strokeWidth={3} className="mt-0.5 shrink-0 text-ink" />
      <div>
        <p className="display-title text-[14px] text-ink">
          Simulation mode — no real infrastructure is connected
        </p>
        <p className="mt-1 text-[12px] font-semibold leading-relaxed text-ink/80">
          Every control on this page acts on simulated sensor state only. In a production deployment these
          commands would be gated behind SCADA authentication, two-person approval and a physical
          local/remote interlock at the pump house.
        </p>
      </div>
    </div>
  )
}

/** Confirmation wrapper for the destructive-looking controls. */
function ConfirmButton({ children, onConfirm, className, confirmLabel = 'Confirm?' }) {
  const [armed, setArmed] = useState(false)
  return (
    <button
      className={className}
      onClick={() => {
        if (armed) {
          onConfirm()
          setArmed(false)
        } else {
          setArmed(true)
          setTimeout(() => setArmed(false), 3000)
        }
      }}
    >
      {armed ? confirmLabel : children}
    </button>
  )
}

/* -------------------------------------------------------------------------- */
/* Valve control                                                              */
/* -------------------------------------------------------------------------- */

export function ZoneControlCard({ zone }) {
  const { dispatchAction } = useSimulation()
  const st = statusStyle(zone.status)
  const open = zone.valveStatus === 'OPEN'

  return (
    <div className="glass card-hover overflow-hidden !p-0">
      <div
        className="flex items-start justify-between gap-2 border-b-3 border-ink px-3.5 py-2"
        style={{ background: st.hex }}
      >
        <div className="min-w-0">
          <p className="display-title truncate text-[14px] leading-none" style={{ color: st.on }}>
            {zone.shortName}
          </p>
          <p
            className="mt-1 truncate text-[10px] font-bold uppercase tracking-wide opacity-85"
            style={{ color: st.on }}
          >
            Valves {zone.valves.join(' · ')} · {zone.pump}
          </p>
        </div>
        <StatusChip status={zone.status} showDot={false} className="bg-chiffon !text-ink" />
      </div>

      <div className="space-y-0.5 px-3.5 pt-2">
        <DataRow label="Flow" value={`${nFmt(zone.flow)} L/min`} />
        <DataRow label="Pressure" value={`${round(zone.pressure, 1)} bar`} />
        <DataRow label="Tank" value={`${round(zone.tankLevel)}%`} />
        <DataRow label="Valve" value={zone.valveStatus} tone={open ? '#0B8A3D' : '#A90E02'} />
      </div>

      <div className="flex gap-2 px-3.5 pb-3.5 pt-3">
        {open ? (
          <ConfirmButton
            className="btn-danger flex-1 !py-1.5 !text-[12px]"
            onConfirm={() => dispatchAction({ type: 'CLOSE_VALVE', zoneId: zone.id })}
            confirmLabel="Close it?"
          >
            <CircleSlash size={13} /> Close Valve
          </ConfirmButton>
        ) : (
          <button
            onClick={() => dispatchAction({ type: 'OPEN_VALVE', zoneId: zone.id })}
            className="btn-primary flex-1 !py-1.5 !text-[12px]"
          >
            <Droplets size={13} /> Open Valve
          </button>
        )}
        <button
          onClick={() => dispatchAction({ type: 'FLUSH_LINE', zoneId: zone.id })}
          className="btn-ghost !py-1.5 !text-[12px]"
          title="Open the scour valve and flush the main"
        >
          <WavesIcon size={13} /> Flush
        </button>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Pump control                                                               */
/* -------------------------------------------------------------------------- */

export function PumpControlCard({ pump }) {
  const { dispatchAction } = useSimulation()
  const running = pump.status === 'RUNNING'
  const unhealthy = pump.vibrationMm > 4.5 || pump.efficiencyPct < 70
  const tone = !running ? '#A90E02' : unhealthy ? '#E8A200' : '#0B8A3D'
  const onTone = tone === '#E8A200' ? '#000000' : '#FFFBD4'

  return (
    <div className="glass card-hover overflow-hidden !p-0">
      <div
        className="flex items-start justify-between gap-2 border-b-3 border-ink px-3.5 py-2"
        style={{ background: tone }}
      >
        <div>
          <p className="display-title flex items-center gap-1.5 text-[14px] leading-none" style={{ color: onTone }}>
            <Zap size={15} strokeWidth={3} />
            {pump.name}
          </p>
          <p
            className="mt-1 text-[10px] font-bold uppercase tracking-wide opacity-85"
            style={{ color: onTone }}
          >
            Serves zones {pump.zones.join(', ') || '—'}
          </p>
        </div>
        <span className="chip bg-chiffon !text-ink">{pump.status}</span>
      </div>

      <div className="space-y-2 px-3.5 pt-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-[10.5px] font-black uppercase tracking-wide">
            <span className="muted">Efficiency</span>
            <span className="num">{round(pump.efficiencyPct)}%</span>
          </div>
          <Meter value={pump.efficiencyPct} tone={pump.efficiencyPct < 70 ? '#E8A200' : '#0B8A3D'} />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-[10.5px] font-black uppercase tracking-wide">
            <span className="muted">Vibration · ISO limit 4.5</span>
            <span className="num">{round(pump.vibrationMm, 1)} mm/s</span>
          </div>
          <Meter value={(pump.vibrationMm / 10) * 100} tone={pump.vibrationMm > 4.5 ? '#A90E02' : '#0B8A3D'} />
        </div>
        <div className="grid grid-cols-2 gap-x-3">
          <DataRow label="Motor temp" value={`${round(pump.motorTempC)}°C`} />
          <DataRow label="Runtime" value={`${nFmt(pump.runtimeHours)} h`} />
          <DataRow label="Speed" value={`${round(pump.speedPct)}%`} />
          <DataRow label="Serviced" value={`${pump.lastServiceDays} d ago`} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-3.5 pb-3.5 pt-3">
        <button
          onClick={() => dispatchAction({ type: 'RESTART_PUMP', pump: pump.name })}
          className="btn-primary flex-1 !py-1.5 !text-[12px]"
        >
          <RefreshCw size={13} /> Restart Pump
        </button>
        {running ? (
          <ConfirmButton
            className="btn-danger !py-1.5 !text-[12px]"
            onConfirm={() => dispatchAction({ type: 'STOP_PUMP', pump: pump.name })}
            confirmLabel="Stop it?"
          >
            <Power size={13} /> Stop
          </ConfirmButton>
        ) : (
          <button
            onClick={() => dispatchAction({ type: 'START_PUMP', pump: pump.name })}
            className="btn-ghost !py-1.5 !text-[12px]"
          >
            <Power size={13} /> Start
          </button>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Global actions                                                             */
/* -------------------------------------------------------------------------- */

export function GlobalControls() {
  const { dispatchAction, alerts, summary, reset, runEmergency, emergency } = useSimulation()
  const activeCount = alerts.filter((a) => a.status === 'ACTIVE').length

  return (
    <div className="glass p-4">
      <p className="mb-3 text-[10px] font-black uppercase tracking-[0.14em]">Network-wide actions</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <button
          onClick={() => dispatchAction({ type: 'RESOLVE_ALL' })}
          disabled={activeCount === 0}
          className="btn-ghost !py-2.5"
        >
          <BellOff size={14} /> Reset Alerts ({activeCount})
        </button>
        <button
          onClick={() =>
            dispatchAction({ type: 'RESTART_PUMP', pump: 'Pump 2' })
          }
          className="btn-ghost !py-2.5"
        >
          <RefreshCw size={14} /> Restart Pump 2
        </button>
        {emergency ? (
          <button onClick={reset} className="btn-ghost !py-2.5">
            <RotateCcw size={14} /> Reset Simulation
          </button>
        ) : (
          <button onClick={() => runEmergency('B')} className="btn-danger !py-2.5">
            <ShieldAlert size={14} /> Run Emergency Simulation
          </button>
        )}
        <div
          className="flex items-center justify-center gap-2 rounded-[10px] border-3 border-ink px-3 py-2.5 shadow-nb-sm"
          style={{ background: 'rgb(var(--surface-2))' }}
        >
          <Gauge size={15} strokeWidth={3} />
          <span className="text-[11px] font-black uppercase tracking-wide">Health</span>
          <span className="num text-[15px] font-black">{summary?.health ?? '—'}</span>
        </div>
      </div>
    </div>
  )
}
