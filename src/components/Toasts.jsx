import { CheckCircle2, Info, AlertTriangle, Siren, X } from 'lucide-react'
import { useSimulation } from '../store/SimulationContext'

const TONES = {
  success: { icon: CheckCircle2, color: '#0B8A3D', on: '#FFFBD4' },
  info: { icon: Info, color: '#FFFBD4', on: '#000000' },
  warning: { icon: AlertTriangle, color: '#E8A200', on: '#000000' },
  critical: { icon: Siren, color: '#A90E02', on: '#FFFBD4' },
}

/** Action feedback — every operator command surfaces one of these. */
export default function Toasts() {
  const { toasts, dismissToast } = useSimulation()

  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[70] flex w-[min(94vw,420px)] -translate-x-1/2 flex-col gap-2 sm:left-auto sm:right-6 sm:translate-x-0 lg:bottom-24">
      {toasts.map((t) => {
        const tone = TONES[t.tone] ?? TONES.info
        const Icon = tone.icon
        return (
          <div
            key={t.id}
            className="glass pointer-events-auto animate-stamp overflow-hidden !p-0 !shadow-nb-lg"
            role="status"
          >
            <div
              className="flex items-start gap-2.5 px-3.5 py-3"
              style={{ background: tone.color, color: tone.on }}
            >
              <Icon size={18} strokeWidth={3} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="display-title text-[13.5px] leading-tight">{t.title}</p>
                <p className="mt-1 text-[12px] font-semibold leading-snug opacity-90">{t.message}</p>
              </div>
              <button onClick={() => dismissToast(t.id)} className="shrink-0" aria-label="Dismiss">
                <X size={15} strokeWidth={3} />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
