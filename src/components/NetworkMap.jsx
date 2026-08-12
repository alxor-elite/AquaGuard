import { Fragment, useEffect, useMemo, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, Popup, CircleMarker, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Droplets, Zap, Home, BrainCircuit, CircleSlash, Search } from 'lucide-react'
import {
  CITY_CENTER,
  RESERVOIR,
  PUMP_STATION,
  JUNCTIONS,
  HOUSEHOLD_OFFSETS,
} from '../data/mockData'
import { useSimulation } from '../store/SimulationContext'
import { statusStyle, nFmt, round } from '../utils/format'
import { diagnosisText } from '../services/anomalyDetection'

/* -------------------------------------------------------------------------- */
/* Marker factories                                                           */
/* -------------------------------------------------------------------------- */

/** Zone marker: coloured dot + pulsing ring when not normal. */
function zoneIcon(zone) {
  const st = statusStyle(zone.status)
  const size = 34
  const pulse = zone.status !== 'NORMAL'
  return L.divIcon({
    className: 'zone-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `
      <div style="position:relative;width:${size}px;height:${size}px">
        ${pulse ? `<span class="zone-marker__ring" style="background:${st.hex};opacity:.55"></span>` : ''}
        <span class="zone-marker__dot" style="background:${st.hex}">${zone.id}</span>
      </div>`,
  })
}

function infraIcon(kind) {
  const map = {
    reservoir: { bg: '#FFFBD4', glyph: '▣', size: 40 },
    pump: { bg: '#E8A200', glyph: '⚙', size: 36 },
    junction: { bg: '#FFFFFF', glyph: '◆', size: 24 },
  }
  const cfg = map[kind]
  return L.divIcon({
    className: 'zone-marker',
    iconSize: [cfg.size, cfg.size],
    iconAnchor: [cfg.size / 2, cfg.size / 2],
    html: `<div style="position:relative;width:${cfg.size}px;height:${cfg.size}px">
             <span class="zone-marker__dot" style="background:${cfg.bg};color:#000;font-size:${
               cfg.size * 0.45
             }px">${cfg.glyph}</span>
           </div>`,
  })
}

/** Pans the map when the operator focuses a zone elsewhere in the app. */
function FocusController({ zone }) {
  const map = useMap()
  const last = useRef(null)
  useEffect(() => {
    if (!zone || last.current === zone.id) return
    last.current = zone.id
    map.flyTo(zone.position, Math.max(map.getZoom(), 14), { duration: 1.1 })
  }, [zone, map])
  return null
}

/* -------------------------------------------------------------------------- */
/* Popup content                                                              */
/* -------------------------------------------------------------------------- */

function ZonePopup({ zone, onAction }) {
  const st = statusStyle(zone.status)
  const issue = zone.primaryIssue

  return (
    <div className="p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[14px] font-extrabold leading-tight">{zone.shortName}</p>
          <p className="muted truncate text-[11px]">{zone.name.split('·')[1]?.trim()}</p>
        </div>
        <span className="chip shrink-0" style={{ background: `${st.hex}22`, color: st.hex }}>
          {zone.status}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t-3 border-ink pt-2.5">
        <div>
          <p className="muted text-[9.5px] font-bold uppercase tracking-wider">Flow</p>
          <p className="num text-[13px] font-bold">{nFmt(zone.flow)} L/min</p>
          <p className="muted num text-[10px]">normal {nFmt(zone.normalFlow)}</p>
        </div>
        <div>
          <p className="muted text-[9.5px] font-bold uppercase tracking-wider">Pressure</p>
          <p className="num text-[13px] font-bold" style={{ color: zone.pressure < 2.5 ? '#A90E02' : undefined }}>
            {round(zone.pressure, 1)} bar
          </p>
          <p className="muted num text-[10px]">normal {round(zone.normalPressure, 1)}</p>
        </div>
        <div>
          <p className="muted text-[9.5px] font-bold uppercase tracking-wider">Tank level</p>
          <p className="num text-[13px] font-bold">{round(zone.tankLevel)}%</p>
        </div>
        <div>
          <p className="muted text-[9.5px] font-bold uppercase tracking-wider">Consumption</p>
          <p className="num text-[13px] font-bold">{nFmt(zone.consumption)} L/min</p>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <span className="chip !text-[9px] ">
          <Zap size={9} /> {zone.pump} {zone.pumpStatus}
        </span>
        <span className="chip !text-[9px] ">Valve {zone.valveStatus}</span>
      </div>

      <div
        className="mt-3 rounded-[8px] border-3 border-ink p-2.5"
        style={{ background: st.hex, color: st.on }}
      >
        <p className="mb-1 flex items-center gap-1 text-[9px] font-black uppercase tracking-wider">
          <BrainCircuit size={10} strokeWidth={3} /> AI Diagnosis
        </p>
        <p className="text-[11.5px] font-bold leading-snug">{diagnosisText(zone)}</p>
        {issue && (
          <>
            <p className="mt-1.5 text-[11px] font-semibold leading-snug opacity-90">{issue.recommendation}</p>
            <p className="num mt-1.5 text-[10px] font-bold opacity-90">
              Confidence {issue.confidence}%
              {issue.estimatedLossLpm > 0 && ` · ~${nFmt(issue.estimatedLossLpm)} L/min lost`}
            </p>
          </>
        )}
      </div>

      <div className="mt-2.5 flex gap-1.5">
        <button
          onClick={() => onAction({ type: 'INSPECT', zoneId: zone.id })}
          className="btn-ghost flex-1 !py-1.5 !text-[11px]"
        >
          <Search size={11} /> Inspect
        </button>
        {zone.valveStatus === 'OPEN' ? (
          <button
            onClick={() => onAction({ type: 'CLOSE_VALVE', zoneId: zone.id })}
            className="btn-danger flex-1 !py-1.5 !text-[11px]"
          >
            <CircleSlash size={11} /> Close Valve
          </button>
        ) : (
          <button
            onClick={() => onAction({ type: 'OPEN_VALVE', zoneId: zone.id })}
            className="btn-primary flex-1 !py-1.5 !text-[11px]"
          >
            <Droplets size={11} /> Open Valve
          </button>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Map                                                                        */
/* -------------------------------------------------------------------------- */

export default function NetworkMap({ height = '100%', showLegend = true }) {
  const { zones, state, dispatchAction, focusedZoneId, setFocusedZoneId } = useSimulation()
  const focused = zones.find((z) => z.id === focusedZoneId) ?? null

  /* Trunk mains: reservoir → pump → junction → zone → households. */
  const trunkLines = useMemo(
    () => [
      { positions: [RESERVOIR.position, PUMP_STATION.position], weight: 7, color: '#000000' },
      ...JUNCTIONS.map((j) => ({
        positions: [PUMP_STATION.position, j.position],
        weight: 6,
        color: '#000000',
      })),
    ],
    [],
  )

  const zoneLines = zones.map((z) => {
    const j = JUNCTIONS.find((x) => x.id === z.junction) ?? JUNCTIONS[0]
    const st = statusStyle(z.status)
    return {
      key: z.id,
      positions: [j.position, z.position],
      color: st.hex,
      // Closed valves are drawn as dashed, de-emphasised lines.
      dashArray: z.valveStatus === 'CLOSED' ? '6 8' : z.status === 'CRITICAL' ? '12 6' : undefined,
      weight: z.status === 'CRITICAL' ? 6 : 4.5,
      opacity: z.valveStatus === 'CLOSED' ? 0.4 : 1,
    }
  })

  return (
    <div className="relative overflow-hidden rounded-2xl border" style={{ height }}>
      <MapContainer
        center={CITY_CENTER}
        zoom={13}
        scrollWheelZoom
        className="h-full w-full"
        zoomControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />

        <FocusController zone={focused} />

        {/* trunk mains */}
        {trunkLines.map((l, i) => (
          <Polyline key={`trunk-${i}`} positions={l.positions} pathOptions={{ color: l.color, weight: l.weight, opacity: 0.8 }} />
        ))}

        {/* distribution mains */}
        {zoneLines.map((l) => (
          <Polyline
            key={`zl-${l.key}`}
            positions={l.positions}
            pathOptions={{
              color: l.color,
              weight: l.weight,
              opacity: l.opacity,
              dashArray: l.dashArray,
            }}
          />
        ))}

        {/* household clusters */}
        {zones.map((z) =>
          HOUSEHOLD_OFFSETS.map((off, i) => {
            const pos = [z.position[0] + off[0], z.position[1] + off[1]]
            const st = statusStyle(z.status)
            return (
              <Fragment key={`${z.id}-h${i}`}>
                <Polyline
                  positions={[z.position, pos]}
                  pathOptions={{ color: st.hex, weight: 1.2, opacity: 0.35, dashArray: '2 4' }}
                />
                <CircleMarker
                  center={pos}
                  radius={3.2}
                  pathOptions={{ color: st.hex, fillColor: st.hex, fillOpacity: 0.85, weight: 1 }}
                >
                  <Popup>
                    <div className="p-2.5">
                      <p className="text-[12px] font-bold">Household cluster {z.id}-{i + 1}</p>
                      <p className="muted text-[11px]">
                        ~{Math.round(z.households / HOUSEHOLD_OFFSETS.length)} connections · supplied by{' '}
                        {z.shortName}
                      </p>
                      <p className="muted mt-1 text-[11px]">
                        Supply status: <strong style={{ color: statusStyle(z.status).hex }}>{z.status}</strong>
                      </p>
                    </div>
                  </Popup>
                </CircleMarker>
              </Fragment>
            )
          }),
        )}

        {/* reservoir */}
        <Marker position={RESERVOIR.position} icon={infraIcon('reservoir')}>
          <Popup>
            <div className="p-3">
              <p className="text-[13.5px] font-extrabold">{RESERVOIR.name}</p>
              <p className="muted text-[11px]">Primary source · gravity fed</p>
              <div className="mt-2 space-y-1 border-t-3 border-ink pt-2">
                <p className="num text-[12px]">
                  Level <strong>{round(state?.reservoir.level ?? 0)}%</strong> of {nFmt(RESERVOIR.capacityLitres / 1000)} kL
                </p>
                <p className="num text-[12px]">Inflow {nFmt(state?.reservoir.inflowLpm ?? 0)} L/min</p>
                <p className="num text-[12px]">Outflow {nFmt(state?.reservoir.outflowLpm ?? 0)} L/min</p>
              </div>
            </div>
          </Popup>
        </Marker>

        {/* pump station */}
        <Marker position={PUMP_STATION.position} icon={infraIcon('pump')}>
          <Popup>
            <div className="p-3">
              <p className="text-[13.5px] font-extrabold">{PUMP_STATION.name}</p>
              <p className="muted text-[11px]">Feeds both trunk mains</p>
              <div className="mt-2 space-y-1 border-t-3 border-ink pt-2">
                {(state?.pumps ?? []).map((p) => (
                  <p key={p.id} className="flex items-center justify-between gap-3 text-[12px]">
                    <span className="font-semibold">{p.name}</span>
                    <span
                      className="num"
                      style={{ color: p.status === 'RUNNING' ? '#0B8A3D' : '#A90E02' }}
                    >
                      {p.status} · {round(p.efficiencyPct)}%
                    </span>
                  </p>
                ))}
              </div>
            </div>
          </Popup>
        </Marker>

        {/* junctions */}
        {JUNCTIONS.map((j) => (
          <Marker key={j.id} position={j.position} icon={infraIcon('junction')}>
            <Popup>
              <div className="p-3">
                <p className="text-[13px] font-bold">{j.name}</p>
                <p className="muted text-[11px]">
                  Feeds {zones.filter((z) => z.junction === j.id).map((z) => z.id).join(', ')}
                </p>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* zones */}
        {zones.map((z) => (
          <Marker
            key={z.id}
            position={z.position}
            icon={zoneIcon(z)}
            eventHandlers={{ click: () => setFocusedZoneId(z.id) }}
          >
            <Popup>
              <ZonePopup zone={z} onAction={dispatchAction} />
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Legend */}
      {showLegend && (
        <div className="glass pointer-events-none absolute bottom-3 left-3 z-[400] px-3 py-2.5">
          <p className="mb-1.5 text-[9px] font-black uppercase tracking-[0.14em]">Legend</p>
          <div className="space-y-1">
            {[
              ['#0B8A3D', 'Normal'],
              ['#E8A200', 'Warning'],
              ['#A90E02', 'Critical'],
            ].map(([hex, label]) => (
              <div key={label} className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase">
                <span className="h-3 w-3 rounded-full border-2 border-ink" style={{ background: hex }} />
                {label}
              </div>
            ))}
            <div className="mt-1.5 space-y-1 border-t-2 border-ink pt-1.5">
              <div className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase">
                <Droplets size={11} strokeWidth={3} /> Reservoir
              </div>
              <div className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase">
                <Zap size={11} strokeWidth={3} /> Pump station
              </div>
              <div className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase">
                <Home size={11} strokeWidth={3} /> Households
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live counters */}
      <div className="glass pointer-events-none absolute right-3 top-3 z-[400] overflow-hidden !p-0">
        <div className="flex">
          {[
            ['#0B8A3D', '#FFFBD4', 'NORMAL', zones.filter((z) => z.status === 'NORMAL').length],
            ['#E8A200', '#000000', 'WARN', zones.filter((z) => z.status === 'WARNING').length],
            ['#A90E02', '#FFFBD4', 'CRIT', zones.filter((z) => z.status === 'CRITICAL').length],
          ].map(([bg, fg, label, count]) => (
            <div
              key={label}
              className="border-r-3 border-ink px-3 py-1.5 text-center last:border-r-0"
              style={{ background: bg, color: fg }}
            >
              <p className="num text-[17px] font-black leading-none">{count}</p>
              <p className="text-[8.5px] font-black uppercase tracking-wide">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
