import { useEffect, useRef, useState } from 'react'
import { MessageSquare, X, Send, BrainCircuit, Sparkles, Trash2, Cpu, Cloud } from 'lucide-react'
import { TextType } from './reactbits'
import { ThinkingDots } from './ui/Primitives'
import { useSimulation } from '../store/SimulationContext'
import { askAssistant, STARTER_QUESTIONS, aiProvider } from '../services/chatEngine'
import { uid, clockTime } from '../utils/format'

/** Minimal markdown renderer: **bold**, bullet lines, blank-line paragraphs. */
function RichText({ text }) {
  return (
    <>
      {text.split('\n').map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1.5" />
        const bullet = line.startsWith('·') || line.startsWith('- ')
        const parts = line.replace(/^[·-]\s*/, '').split(/(\*\*[^*]+\*\*)/g)
        return (
          <p key={i} className={`text-[12.5px] font-semibold leading-relaxed ${bullet ? 'flex gap-1.5 pl-1' : ''}`}>
            {bullet && <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-milano" />}
            <span>
              {parts.map((p, j) =>
                p.startsWith('**') && p.endsWith('**') ? (
                  <strong key={j} className="font-bold">
                    {p.slice(2, -2)}
                  </strong>
                ) : (
                  <span key={j}>{p}</span>
                ),
              )}
            </span>
          </p>
        )
      })}
    </>
  )
}

const WELCOME = {
  id: 'welcome',
  role: 'agent',
  text:
    "Hello — I'm the **AquaGuard AI assistant**.\n\nI can see every zone's live telemetry. " +
    'Ask me about leaks, water loss, pump health, the reservoir, or why a zone is flagged.',
  ts: Date.now(),
  typed: true,
}

export default function ChatAssistant() {
  const { state, setFocusedZoneId } = useSimulation()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([WELCOME])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [unread, setUnread] = useState(false)
  const scrollRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy, open])

  useEffect(() => {
    if (open) {
      setUnread(false)
      setTimeout(() => inputRef.current?.focus(), 250)
    }
  }, [open])

  const send = async (question) => {
    const q = (question ?? input).trim()
    if (!q || busy || !state) return

    setInput('')
    setBusy(true)
    setMessages((m) => [...m, { id: uid('m'), role: 'user', text: q, ts: Date.now() }])

    // Small deliberate delay so the "thinking" state is perceptible.
    const started = Date.now()
    const res = await askAssistant(q, state)
    const wait = Math.max(0, 620 - (Date.now() - started))
    await new Promise((r) => setTimeout(r, wait))

    if (res.zoneId) setFocusedZoneId(res.zoneId)
    setMessages((m) => [
      ...m,
      {
        id: uid('m'),
        role: 'agent',
        text: res.text,
        note: res.note,
        source: res.source,
        suggestions: res.suggestions,
        ts: Date.now(),
      },
    ])
    setBusy(false)
    if (!open) setUnread(true)
  }

  const clear = () => setMessages([{ ...WELCOME, id: uid('m'), ts: Date.now() }])

  return (
    <>
      {/* Floating launcher */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="group fixed bottom-5 right-5 z-[60] grid h-14 w-14 place-items-center rounded-[14px] border-3 border-ink bg-milano text-chiffon shadow-nb-lg transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-nb-xl active:translate-x-1 active:translate-y-1 active:shadow-none sm:bottom-6 sm:right-6"
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
      >
        {open ? (
          <X size={22} strokeWidth={3} />
        ) : (
          <>
            <MessageSquare size={22} strokeWidth={2.8} />
            {unread && (
              <span className="absolute -right-1.5 -top-1.5 h-4 w-4 rounded-full border-3 border-ink bg-warning" />
            )}
          </>
        )}
      </button>

      {/* Panel */}
      <div
        className={`glass fixed bottom-[86px] right-3 z-[60] flex w-[min(94vw,394px)] flex-col overflow-hidden !p-0 !shadow-nb-lg transition-all duration-200 sm:right-6 ${
          open ? 'pointer-events-auto translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'
        }`}
        style={{ height: 'min(74vh, 580px)' }}
        role="dialog"
        aria-label="AI assistant"
      >
        {/* header */}
        <div className="flex items-center gap-2.5 border-b-3 border-ink bg-milano px-3 py-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] border-3 border-ink bg-chiffon text-ink">
            <BrainCircuit size={17} strokeWidth={2.8} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="display-title text-[14px] leading-none text-chiffon">AquaGuard Assistant</p>
            <p className="mt-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-chiffon/85">
              {aiProvider === 'external' ? <Cloud size={10} strokeWidth={3} /> : <Cpu size={10} strokeWidth={3} />}
              {aiProvider === 'external' ? 'External AI' : 'On-device engine'} · live data
            </p>
          </div>
          <button onClick={clear} className="btn-ghost !px-2 !py-1.5" title="Clear conversation" aria-label="Clear conversation">
            <Trash2 size={13} strokeWidth={3} />
          </button>
          <button onClick={() => setOpen(false)} className="btn-ghost !px-2 !py-1.5" aria-label="Close">
            <X size={14} strokeWidth={3} />
          </button>
        </div>

        {/* messages */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-3 overflow-y-auto px-3.5 py-4"
          style={{ background: 'rgb(var(--surface))' }}
        >
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] animate-fade-up rounded-[12px] border-3 border-ink bg-milano px-3 py-2 text-[13px] font-bold text-chiffon shadow-nb-sm">
                  {m.text}
                  <p className="mt-1 text-[9px] font-black uppercase opacity-70">{clockTime(m.ts)}</p>
                </div>
              </div>
            ) : (
              <div key={m.id} className="flex gap-2">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-2 border-ink bg-warning text-ink">
                  <Sparkles size={13} strokeWidth={3} />
                </span>
                <div className="min-w-0 max-w-[88%] animate-fade-up">
                  <div
                    className="rounded-[12px] border-3 border-ink px-3 py-2 shadow-nb-sm"
                    style={{ background: 'rgb(var(--surface-2))' }}
                  >
                    {m.typed ? (
                      <TextType
                        text={[m.text.replace(/\*\*/g, '')]}
                        typingSpeed={12}
                        loop={false}
                        showCursor={false}
                        initialDelay={200}
                        className="text-[13px] leading-relaxed"
                      />
                    ) : (
                      <RichText text={m.text} />
                    )}
                    {m.note && (
                      <p className="muted mt-2 border-t-2 border-ink/25 pt-2 text-[10.5px] font-bold italic">
                        {m.note}
                      </p>
                    )}
                  </div>
                  <p className="muted mt-1 px-1 text-[9px] font-black uppercase">{clockTime(m.ts)}</p>

                  {m.suggestions?.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {m.suggestions.map((s) => (
                        <button
                          key={s}
                          onClick={() => send(s)}
                          className="rounded-full border-2 border-ink bg-warning px-2.5 py-1 text-[10.5px] font-extrabold text-ink transition-transform duration-100 hover:-translate-y-0.5"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ),
          )}

          {busy && (
            <div className="flex gap-2">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border-2 border-ink bg-warning text-ink">
                <Sparkles size={13} strokeWidth={3} />
              </span>
              <div
                className="flex items-center gap-2 rounded-[12px] border-3 border-ink px-3 py-2.5 shadow-nb-sm"
                style={{ background: 'rgb(var(--surface-2))' }}
              >
                <ThinkingDots />
                <span className="muted text-[12px] font-bold italic">reading live telemetry…</span>
              </div>
            </div>
          )}

          {messages.length === 1 && !busy && (
            <div className="pt-1">
              <p className="mb-2 px-1 text-[9.5px] font-black uppercase tracking-[0.14em]">Try asking</p>
              <div className="grid gap-1.5">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="rounded-[10px] border-3 border-ink px-3 py-2 text-left text-[12px] font-bold shadow-nb-sm transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5"
                    style={{ background: 'rgb(var(--surface-2))' }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
          className="flex items-center gap-2 border-t-3 border-ink px-3 py-3"
          style={{ background: 'rgb(var(--surface-2))' }}
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about any zone, pump or alert…"
            disabled={busy}
            className="nb-input flex-1 px-3 py-2 text-[13px] outline-none disabled:opacity-60"
            aria-label="Message"
          />
          <button type="submit" disabled={busy || !input.trim()} className="btn-danger !px-3 !py-2.5" aria-label="Send">
            <Send size={15} strokeWidth={3} />
          </button>
        </form>
      </div>
    </>
  )
}
