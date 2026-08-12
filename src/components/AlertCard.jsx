import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  BrainCircuit,
  Lightbulb,
  ChevronDown,
  Check,
  Eye,
  Droplets,
} from 'lucide-react'
import { StatusChip, Meter } from './ui/Primitives'
import { statusStyle, dateTime, timeAgo, nFmt } from '../utils/format'

const STATUS_META = {
  ACTIVE: { label: 'Active', cls: 'bg-milano text-chiffon' },
  ACKNOWLEDGED: { label: 'Acked', cls: 'bg-warning text-ink' },
  RESOLVED: { label: 'Resolved', cls: 'bg-normal text-chiffon' },
}

export default function AlertCard({ alert, onResolve, onAcknowledge, onAction, index = 0 }) {
  const [open, setOpen] = useState(false)
  const st = statusStyle(alert.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING')
  const meta = STATUS_META[alert.status] ?? STATUS_META.ACTIVE
  const resolved = alert.status === 'RESOLVED'
  const bandColor = resolved ? '#0B8A3D' : st.hex
  const bandInk = resolved ? '#FFFBD4' : st.on

  return (
    <div
      className={`glass card-hover overflow-hidden !p-0 ${alert.isNew ? 'animate-stamp' : ''} ${
        resolved ? 'opacity-80' : ''
      }`}
      style={{ animationDelay: `${index * 45}ms` }}
    >
      {/* Status band */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b-3 border-ink px-3.5 py-2"
        style={{ background: bandColor }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-3 border-ink bg-chiffon text-ink">
            {resolved ? (
              <CheckCircle2 size={16} strokeWidth={3} />
            ) : (
              <AlertTriangle size={16} strokeWidth={3} className={alert.severity === 'CRITICAL' ? 'animate-pulse' : ''} />
            )}
          </span>
          <p className="display-title truncate text-[15px] leading-none" style={{ color: bandInk }}>
            {alert.title}
          </p>
          {alert.isNew && !resolved && (
            <span className="chip animate-pulse !px-2 !text-[8.5px]">NEW</span>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <StatusChip
            status={alert.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING'}
            showDot={false}
            className="bg-chiffon !text-ink"
          />
          <span className={`chip ${meta.cls}`}>{meta.label}</span>
        </div>
      </div>

      <div className="p-3.5">
        <div className="muted flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold uppercase tracking-wide">
          <span className="inline-flex items-center gap-1">
            <MapPin size={11} strokeWidth={3} /> {alert.zoneName}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock size={11} strokeWidth={3} /> {timeAgo(alert.ts)} · {dateTime(alert.ts)}
          </span>
          {alert.estimatedLossLpm > 0 && (
            <span className="chip !px-2 !text-[9.5px] bg-milano text-chiffon">
              <Droplets size={10} strokeWidth={3} /> {nFmt(alert.estimatedLossLpm)} L/min lost
            </span>
          )}
        </div>

        {/* confidence */}
        <div className="mt-3 flex items-center gap-3">
          <span className="shrink-0 text-[9.5px] font-black uppercase tracking-wider">AI confidence</span>
          <Meter value={alert.confidence} tone={bandColor} className="max-w-[180px]" />
          <span className="num text-[13px] font-black">{alert.confidence}%</span>
        </div>

        {/* recommendation */}
        <div
          className="mt-3 flex items-start gap-2 rounded-[10px] border-3 border-ink px-3 py-2.5"
          style={{ background: 'rgb(var(--surface-2))' }}
        >
          <Lightbulb size={14} strokeWidth={3} className="mt-0.5 shrink-0" />
          <p className={`text-[12.5px] font-semibold leading-relaxed ${open ? '' : 'line-clamp-2'}`}>
            {alert.recommendation}
          </p>
        </div>

        {/* expandable detail */}
        {open && (
          <div className="mt-3 animate-fade-up space-y-2.5">
            <div
              className="rounded-[10px] border-3 border-ink p-3"
              style={{ background: 'rgb(var(--surface-2))' }}
            >
              <p className="mb-1 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider">
                <Eye size={10} strokeWidth={3} /> Observation
              </p>
              <p className="text-[12.5px] font-semibold leading-relaxed">{alert.observation}</p>
            </div>
            <div
              className="rounded-[10px] border-3 border-ink p-3"
              style={{ background: 'rgb(var(--surface-2))' }}
            >
              <p className="mb-1 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider">
                <BrainCircuit size={10} strokeWidth={3} /> AI analysis
              </p>
              <p className="text-[12.5px] font-semibold leading-relaxed">{alert.analysis}</p>
            </div>
            {resolved && alert.resolvedBy && (
              <p className="muted text-[11.5px] font-bold">
                Resolved {timeAgo(alert.resolvedAt)} by <strong>{alert.resolvedBy}</strong>.
              </p>
            )}
          </div>
        )}

        {/* actions */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={() => setOpen((o) => !o)} className="btn-ghost !py-1.5 !text-[11.5px]">
            <ChevronDown
              size={13}
              strokeWidth={3}
              className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
            {open ? 'Less' : 'Details'}
          </button>

          {!resolved && (
            <>
              {alert.actions?.map((a) => (
                <button
                  key={a.type + a.label}
                  onClick={() => onAction?.({ ...a, zoneId: alert.zoneId })}
                  className="btn-ghost !py-1.5 !text-[11.5px]"
                >
                  {a.label}
                </button>
              ))}
              {alert.status === 'ACTIVE' && (
                <button onClick={() => onAcknowledge?.(alert)} className="btn-ghost !py-1.5 !text-[11.5px]">
                  Acknowledge
                </button>
              )}
              {/* No `ml-auto`: with five buttons the auto margin pushes this
                  one past the card's overflow-hidden edge and clips it. */}
              <button onClick={() => onResolve?.(alert)} className="btn-primary shrink-0 !py-1.5 !text-[11.5px]">
                <Check size={13} strokeWidth={3} /> Resolve
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
