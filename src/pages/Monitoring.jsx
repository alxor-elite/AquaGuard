import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  LayoutGrid,
  Table2,
  Search,
  Zap,
  GitCommitVertical,
  ArrowUpDown,
  Thermometer,
  FlaskConical,
  Droplet,
} from 'lucide-react'
import SensorCard from '../components/SensorCard'
import { Panel, SectionTitle, StatusChip, LiveValue, LivePill, Sparkline, EmptyState, Meter } from '../components/ui/Primitives'
import { BlurText, AnimatedContent } from '../components/reactbits'
import { useSimulation } from '../store/SimulationContext'
import { statusStyle, nFmt, round, timeAgo } from '../utils/format'

const SORTS = [
  { value: 'status', label: 'Severity' },
  { value: 'id', label: 'Zone' },
  { value: 'flow', label: 'Flow' },
  { value: 'pressure', label: 'Pressure' },
  { value: 'tankLevel', label: 'Tank level' },
  { value: 'consumption', label: 'Consumption' },
]

const FILTERS = ['ALL', 'NORMAL', 'WARNING', 'CRITICAL']

/** Dense table row — the operator's default view. */
function ZoneRow({ zone, history, onSelect }) {
  const st = statusStyle(zone.status)
  return (
    <tr
      onClick={() => onSelect(zone)}
      className="cursor-pointer border-t transition-colors hover:bg-[rgb(var(--surface-2))]"
    >
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="h-7 w-1 shrink-0 rounded-full" style={{ background: st.hex }} />
          <div className="min-w-0">
            <p className="text-[13px] font-bold leading-tight">{zone.shortName}</p>
            <p className="muted truncate text-[10.5px]">{zone.name.split('·')[1]?.trim()}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-2.5">
        <p className="text-[13px] font-semibold">
          <LiveValue value={zone.flow} suffix="L/min" />
        </p>
        <p className="muted num text-[10px]">normal {nFmt(zone.normalFlow)}</p>
      </td>
      <td className="px-3 py-2.5">
        <p className="text-[13px] font-semibold" style={{ color: zone.pressure < 2.5 ? '#A90E02' : undefined }}>
          <LiveValue value={zone.pressure} decimals={1} suffix="bar" />
        </p>
        <p className="muted num text-[10px]">normal {round(zone.normalPressure, 1)}</p>
      </td>
      <td className="px-3 py-2.5">
        <p className="text-[13px] font-semibold">
          <LiveValue value={zone.tankLevel} suffix="%" />
        </p>
        <Meter value={zone.tankLevel} tone={zone.tankLevel < 30 ? '#A90E02' : '#A90E02'} height="h-1" className="mt-1 max-w-[64px]" />
      </td>
      <td className="hidden px-3 py-2.5 md:table-cell">
        <p className="text-[13px] font-semibold">
          <LiveValue value={zone.consumption} suffix="L/min" />
        </p>
        <p className="muted num text-[10px]">avg {nFmt(zone.avgConsumption)}</p>
      </td>
      <td className="hidden px-3 py-2.5 lg:table-cell">
        <span
          className={`chip !text-[9.5px] ${
            zone.pumpStatus === 'RUNNING'
              ? 'bg-normal text-chiffon'
              : 'bg-milano text-chiffon'
          }`}
        >
          <Zap size={9} /> {zone.pumpStatus}
        </span>
        <p className="muted mt-0.5 text-[10px]">{zone.pump}</p>
      </td>
      <td className="hidden px-3 py-2.5 lg:table-cell">
        <span
          className={`chip !text-[9.5px] ${
            zone.valveStatus === 'OPEN'
              ? 'bg-normal text-chiffon'
              : 'bg-warning text-ink'
          }`}
        >
          <GitCommitVertical size={9} /> {zone.valveStatus}
        </span>
      </td>
      <td className="hidden px-3 py-2.5 xl:table-cell">
        <div className="w-[86px]">
          <Sparkline points={history.slice(-24).map((h) => h.flow)} tone={st.hex} height={24} />
        </div>
      </td>
      <td className="px-3 py-2.5">
        <StatusChip status={zone.status} />
        {zone.primaryIssue && (
          <p className="muted mt-1 max-w-[190px] truncate text-[10.5px]">{zone.primaryIssue.title}</p>
        )}
      </td>
    </tr>
  )
}

export default function Monitoring() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { state, zones, paused, setFocusedZoneId } = useSimulation()

  const [view, setView] = useState('table')
  const [filter, setFilter] = useState('ALL')
  const [sort, setSort] = useState('status')
  const [desc, setDesc] = useState(true)
  const [query, setQuery] = useState(params.get('zone') ?? '')

  const rows = useMemo(() => {
    const rank = { CRITICAL: 3, WARNING: 2, NORMAL: 1 }
    let list = [...zones]

    if (filter !== 'ALL') list = list.filter((z) => z.status === filter)
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter((z) => `${z.id} ${z.name} ${z.pump}`.toLowerCase().includes(q))
    }

    list.sort((a, b) => {
      if (sort === 'status') return (rank[b.status] - rank[a.status]) * (desc ? 1 : -1) || a.id.localeCompare(b.id)
      if (sort === 'id') return a.id.localeCompare(b.id) * (desc ? 1 : -1)
      return (b[sort] - a[sort]) * (desc ? 1 : -1)
    })
    return list
  }, [zones, filter, query, sort, desc])

  const openZone = (zone) => {
    setFocusedZoneId(zone.id)
    navigate('/ai-agent')
  }

  const counts = useMemo(
    () => ({
      ALL: zones.length,
      NORMAL: zones.filter((z) => z.status === 'NORMAL').length,
      WARNING: zones.filter((z) => z.status === 'WARNING').length,
      CRITICAL: zones.filter((z) => z.status === 'CRITICAL').length,
    }),
    [zones],
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="Live Monitoring"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1 text-[13px]">
            Streaming sensor readings · updates every 3 seconds ·{' '}
            {state && `last sweep ${timeAgo(state.now)}`}
          </p>
        </div>
        <LivePill paused={paused} />
      </div>

      {/* Controls */}
      <Panel padding="p-3" spotlight={false}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search size={14} className="muted pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter zones…"
              className="w-full rounded-xl border py-2 pl-9 pr-3 text-[13px] outline-none focus:border-ink"
              style={{ background: 'rgb(var(--surface-2))' }}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const active = filter === f
              const st = f === 'ALL' ? null : statusStyle(f)
              return (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`chip transition-all duration-200 ${
                    active ? 'ring-2' : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{
                    background: st ? `${st.hex}1a` : 'rgb(var(--surface-2))',
                    color: st ? st.hex : undefined,
                    boxShadow: active ? `0 0 0 1.5px ${st ? st.hex : '#A90E02'}` : undefined,
                  }}
                >
                  {f} · {counts[f]}
                </button>
              )
            })}
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-[10px] border-3 border-ink px-2.5 py-2 text-[12px] font-semibold outline-none focus:border-ink"
            style={{ background: 'rgb(var(--surface-2))' }}
            aria-label="Sort by"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                Sort: {s.label}
              </option>
            ))}
          </select>

          <button onClick={() => setDesc((d) => !d)} className="btn-ghost !px-2.5 !py-2" title="Reverse sort order">
            <ArrowUpDown size={14} />
          </button>

          <div className="ml-auto flex rounded-[10px] border-3 border-ink p-1" style={{ background: 'rgb(var(--surface-2))' }}>
            <button
              onClick={() => setView('table')}
              className={`rounded-lg px-2.5 py-1.5 transition-colors ${view === 'table' ? 'bg-milano text-white' : 'muted'}`}
              aria-label="Table view"
            >
              <Table2 size={14} />
            </button>
            <button
              onClick={() => setView('cards')}
              className={`rounded-lg px-2.5 py-1.5 transition-colors ${view === 'cards' ? 'bg-milano text-white' : 'muted'}`}
              aria-label="Card view"
            >
              <LayoutGrid size={14} />
            </button>
          </div>
        </div>
      </Panel>

      {rows.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No zones match this filter"
          message="Try clearing the search box or switching back to the ALL filter."
          action={
            <button
              onClick={() => {
                setQuery('')
                setFilter('ALL')
              }}
              className="btn-ghost !py-1.5 !text-[12px]"
            >
              Clear filters
            </button>
          }
        />
      ) : view === 'table' ? (
        <Panel padding="p-0" spotlight={false} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b-3 border-ink" style={{ background: 'rgb(var(--surface-2))' }}>
                  {[
                    'Zone',
                    'Flow',
                    'Pressure',
                    'Tank',
                    'Consumption',
                    'Pump',
                    'Valve',
                    'Trend',
                    'Status',
                  ].map((h, i) => (
                    <th
                      key={h}
                      className={`muted px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${
                        i === 4 ? 'hidden md:table-cell' : i === 5 || i === 6 ? 'hidden lg:table-cell' : i === 7 ? 'hidden xl:table-cell' : ''
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((z) => (
                  <ZoneRow key={z.id} zone={z} history={state?.history[z.id] ?? []} onSelect={openZone} />
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : (
        <AnimatedContent distance={30} duration={0.5} threshold={0}>
          <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {rows.map((z) => (
              <SensorCard key={z.id} zone={z} history={state?.history[z.id] ?? []} onSelect={openZone} />
            ))}
          </div>
        </AnimatedContent>
      )}

      {/* Water quality strip */}
      <div>
        <SectionTitle icon={FlaskConical} title="Water quality" subtitle="pH 6.5–8.5 · turbidity < 5 NTU · chlorine 0.2–4 mg/L · TDS 50–500 ppm" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {zones.map((z) => {
            const bad = z.issues.some((i) => i.code === 'QUALITY')
            return (
              <div key={z.id} className={`glass card-hover p-3.5 ${bad ? 'border-red-500/40' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-bold">{z.shortName}</p>
                  <span className={`chip !text-[9px] ${bad ? 'bg-milano text-chiffon' : 'bg-normal text-chiffon'}`}>
                    {bad ? 'Out of range' : 'Potable'}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
                  <span className="muted flex items-center gap-1">
                    <FlaskConical size={10} /> pH <span className="num ml-auto font-bold" style={{ color: 'rgb(var(--ink))' }}>{z.quality.ph}</span>
                  </span>
                  <span className="muted flex items-center gap-1">
                    <Droplet size={10} /> NTU{' '}
                    <span className="num ml-auto font-bold" style={{ color: z.quality.turbidity > 5 ? '#A90E02' : 'rgb(var(--ink))' }}>
                      {z.quality.turbidity}
                    </span>
                  </span>
                  <span className="muted flex items-center gap-1">
                    Cl₂{' '}
                    <span className="num ml-auto font-bold" style={{ color: z.quality.chlorine < 0.2 ? '#A90E02' : 'rgb(var(--ink))' }}>
                      {z.quality.chlorine}
                    </span>
                  </span>
                  <span className="muted flex items-center gap-1">
                    <Thermometer size={10} /> °C <span className="num ml-auto font-bold" style={{ color: 'rgb(var(--ink))' }}>{round(z.temperature, 1)}</span>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
