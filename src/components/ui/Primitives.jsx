/**
 * Shared presentational primitives — neobrutalist.
 *
 * House rules enforced here: flat fills, 3px ink outlines, hard offset
 * shadows, heavy uppercase labels. No gradients, no blur, no soft glows.
 * Wraps the vendored react-bits pieces (SpotlightCard, ShinyText) so pages
 * compose from one consistent kit.
 */

import { useEffect, useRef, useState } from 'react'
import { SpotlightCard, ShinyText } from '../reactbits'
import { statusStyle, SEVERITY_STYLES, nFmt } from '../../utils/format'

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */

/** Flat outlined card. `spotlight` adds react-bits' cursor highlight on hover. */
export function Panel({ children, className = '', padding = 'p-5', spotlight = true, ...rest }) {
  if (!spotlight) {
    return (
      <div className={`glass ${padding} ${className}`} {...rest}>
        {children}
      </div>
    )
  }
  return (
    <SpotlightCard
      baseClassName={`glass ${padding}`}
      className={className}
      spotlightColor="rgba(169, 14, 2, 0.10)"
      {...rest}
    >
      {children}
    </SpotlightCard>
  )
}

/* -------------------------------------------------------------------------- */
/* Section header                                                             */
/* -------------------------------------------------------------------------- */

export function SectionTitle({ icon: Icon, title, subtitle, right, className = '' }) {
  return (
    <div className={`mb-4 flex flex-wrap items-end justify-between gap-3 ${className}`}>
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border-3 border-ink bg-milano text-chiffon shadow-nb-sm">
            <Icon size={18} strokeWidth={2.6} />
          </span>
        )}
        <div>
          <h2 className="display-title text-[19px] leading-none">{title}</h2>
          {subtitle && <p className="muted mt-1.5 text-[12.5px] font-semibold leading-snug">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Status chips                                                               */
/* -------------------------------------------------------------------------- */

export function StatusChip({ status, showDot = true, className = '' }) {
  const s = statusStyle(status)
  return (
    <span className={`chip ${s.chip} ${className}`}>
      {showDot && status !== 'NORMAL' && (
        <span className="relative flex h-2 w-2">
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full"
            style={{ background: s.on }}
          />
          <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: s.on }} />
        </span>
      )}
      {status}
    </span>
  )
}

export function SeverityChip({ severity, className = '' }) {
  return (
    <span className={`chip ${SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.LOW} ${className}`}>
      {severity}
    </span>
  )
}

/* -------------------------------------------------------------------------- */
/* Live numeric value — flashes red when it changes                           */
/* -------------------------------------------------------------------------- */

export function LiveValue({ value, decimals = 0, suffix = '', className = '' }) {
  const [flash, setFlash] = useState(false)
  const prev = useRef(value)

  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value
      setFlash(true)
      const id = setTimeout(() => setFlash(false), 800)
      return () => clearTimeout(id)
    }
    return undefined
  }, [value])

  return (
    <span
      className={`num transition-colors duration-500 ${
        flash ? 'text-milano dark:text-[#F0655A]' : ''
      } ${className}`}
    >
      {nFmt(value, decimals)}
      {suffix && <span className="ml-0.5 text-[0.7em] font-bold opacity-65">{suffix}</span>}
    </span>
  )
}

/* -------------------------------------------------------------------------- */
/* Progress / gauge                                                           */
/* -------------------------------------------------------------------------- */

/** Flat bar in a hard-outlined track. */
export function Meter({ value, max = 100, tone = '#A90E02', height = 'h-2.5', className = '' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div
      className={`w-full overflow-hidden rounded-full border-2 border-ink ${height} ${className}`}
      style={{ background: 'rgb(var(--surface-2))' }}
    >
      <div
        className="h-full transition-all duration-500 ease-out"
        style={{ width: `${pct}%`, background: tone }}
      />
    </div>
  )
}

/** Circular gauge with a hard outline instead of a soft track. */
export function RadialGauge({ value, size = 92, stroke = 12, tone = '#A90E02', label, sublabel }) {
  const r = (size - stroke - 6) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        {/* outer + inner ink rings frame the track */}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke + 6} stroke="#000" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          style={{ stroke: 'rgb(var(--surface-2))' }}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          stroke={tone}
          strokeLinecap="butt"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.22,1,.36,1)' }}
        />
      </svg>
      <div className="absolute grid place-items-center text-center leading-none">
        <span className="num text-[20px] font-black">{label ?? `${Math.round(pct)}%`}</span>
        {sublabel && (
          <span className="muted mt-0.5 text-[10px] font-extrabold uppercase tracking-wide">{sublabel}</span>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Sparkline                                                                  */
/* -------------------------------------------------------------------------- */

export function Sparkline({ points = [], tone = '#A90E02', height = 30, className = '' }) {
  if (points.length < 2) return <div className={`skeleton ${className}`} style={{ height }} />

  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const w = 100
  const d = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * w
      const y = height - ((p - min) / span) * (height - 5) - 2.5
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="none"
      className={`w-full ${className}`}
      style={{ height }}
    >
      {/* flat fill, no gradient */}
      <path d={`${d} L${w},${height} L0,${height} Z`} fill={tone} opacity="0.18" />
      <path
        d={d}
        fill="none"
        stroke={tone}
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/* Loading / empty states                                                     */
/* -------------------------------------------------------------------------- */

export function SkeletonCard({ lines = 3, className = '' }) {
  return (
    <div className={`glass p-5 ${className}`}>
      <div className="skeleton mb-3 h-5 w-1/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton mb-2 h-4" style={{ width: `${90 - i * 14}%` }} />
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, message, action }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 rounded-[14px] border-3 border-dashed border-ink px-6 py-12 text-center"
      style={{ background: 'rgb(var(--surface))' }}
    >
      {Icon && (
        <span className="grid h-14 w-14 place-items-center rounded-[12px] border-3 border-ink bg-milano text-chiffon shadow-nb">
          <Icon size={24} strokeWidth={2.6} />
        </span>
      )}
      <div>
        <p className="display-title text-[16px]">{title}</p>
        {message && <p className="muted mx-auto mt-1.5 max-w-sm text-[13px] font-semibold">{message}</p>}
      </div>
      {action}
    </div>
  )
}

/** Three-dot "AI is thinking" indicator. */
export function ThinkingDots({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="thinking-dot h-2 w-2 rounded-full border border-ink bg-milano"
          style={{ animationDelay: `${i * 0.16}s` }}
        />
      ))}
    </span>
  )
}

/** "LIVE" pill with a shimmering label (react-bits ShinyText). */
export function LivePill({ paused = false, className = '' }) {
  return (
    <span
      className={`chip ${paused ? '' : 'bg-milano text-chiffon'} ${className}`}
      style={paused ? { background: 'rgb(var(--surface-2))' } : undefined}
    >
      <span className="relative flex h-2 w-2">
        {!paused && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-chiffon" />
        )}
        <span
          className={`relative h-2 w-2 rounded-full ${paused ? 'bg-ink/50' : 'bg-chiffon'}`}
        />
      </span>
      {paused ? 'PAUSED' : <ShinyText text="LIVE" speed={2.6} color="#FFFBD4" shineColor="#FFFFFF" />}
    </span>
  )
}

/** Segmented control (used by the analytics range picker). */
export function Segmented({ options, value, onChange, className = '' }) {
  return (
    <div
      className={`inline-flex gap-1 rounded-[12px] border-3 border-ink p-1 shadow-nb-sm ${className}`}
      style={{ background: 'rgb(var(--surface-2))' }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-[7px] border-2 px-3 py-1.5 text-[11.5px] font-extrabold uppercase tracking-wide transition-all duration-100 ${
            value === o.value
              ? 'border-ink bg-milano text-chiffon shadow-nb-sm'
              : 'border-transparent muted hover:border-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Key/value row used inside popups and detail panels. */
export function DataRow({ label, value, tone, mono = true }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b-2 border-dotted border-ink/25 py-1.5 last:border-0">
      <span className="muted text-[11.5px] font-bold uppercase tracking-wide">{label}</span>
      <span
        className={`text-[13px] font-extrabold ${mono ? 'num' : ''}`}
        style={tone ? { color: tone } : undefined}
      >
        {value}
      </span>
    </div>
  )
}
