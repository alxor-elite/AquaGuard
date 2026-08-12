import { useEffect, useRef, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { SpotlightCard, CountUp } from './reactbits'
import { Sparkline, LiveValue } from './ui/Primitives'

/**
 * Headline statistic tile — neobrutalist.
 *
 * Flat fill, 3px ink outline, hard offset shadow, oversized mono number.
 * Composes react-bits <SpotlightCard> (cursor highlight) + <CountUp>.
 */
export default function StatCard({
  label,
  value,
  decimals = 0,
  unit,
  icon: Icon,
  tone = '#A90E02',
  delta,
  deltaLabel,
  invertDelta = false,
  spark = [],
  footnote,
  onClick,
  className = '',
}) {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : null
  const good = delta == null ? null : invertDelta ? delta <= 0 : delta >= 0
  const DeltaIcon = delta == null || delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight

  /**
   * react-bits <CountUp> is a one-shot reveal: it rewrites its text to `from`
   * whenever `to` changes and only repaints while its spring is moving, so a
   * slow-moving live statistic would freeze. Count up once, then hand over to
   * <LiveValue>, which tracks every tick.
   */
  const [revealed, setRevealed] = useState(false)
  const firstValue = useRef(numeric ?? 0)

  useEffect(() => {
    const id = setTimeout(() => setRevealed(true), 1300)
    return () => clearTimeout(id)
  }, [])

  return (
    <SpotlightCard
      baseClassName="glass p-4"
      className={`card-hover group ${onClick ? 'cursor-pointer' : ''} ${className}`}
      spotlightColor="rgba(169, 14, 2, 0.10)"
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10.5px] font-black uppercase leading-tight tracking-[0.1em]">{label}</p>
        {Icon && (
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] border-3 border-ink transition-transform duration-150 group-hover:-translate-y-0.5"
            style={{ background: tone, color: '#FFFBD4' }}
          >
            <Icon size={16} strokeWidth={2.8} />
          </span>
        )}
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-[30px] font-black leading-none tracking-tight sm:text-[34px]">
          {numeric == null ? (
            value
          ) : revealed ? (
            <LiveValue value={numeric} decimals={decimals} />
          ) : (
            <CountUp to={firstValue.current} from={0} duration={1.1} separator="," className="num" />
          )}
        </span>
        {unit && <span className="text-[12px] font-black uppercase opacity-70">{unit}</span>}
      </div>

      {(delta != null || footnote) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          {delta != null && (
            <span className={`chip !px-2 !text-[10px] ${good ? 'bg-normal text-chiffon' : 'bg-milano text-chiffon'}`}>
              <DeltaIcon size={11} strokeWidth={3} />
              {Math.abs(delta)}%
            </span>
          )}
          {(deltaLabel || footnote) && (
            <span className="muted text-[11px] font-bold">{deltaLabel ?? footnote}</span>
          )}
        </div>
      )}

      {spark.length > 1 && (
        <div
          className="mt-3 overflow-hidden rounded-[8px] border-2 border-ink"
          style={{ background: 'rgb(var(--surface-2))' }}
        >
          <Sparkline points={spark} tone={tone} height={30} />
        </div>
      )}
    </SpotlightCard>
  )
}
