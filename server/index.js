/**
 * ---------------------------------------------------------------------------
 * Optional AI proxy (Node.js + Express)
 * ---------------------------------------------------------------------------
 * The frontend does NOT need this to run — it falls back to a local rule-based
 * engine. Start it only if you want the chat assistant backed by a real model:
 *
 *   npm install express cors dotenv        (already in optionalDependencies)
 *   cp .env.example .env                   and fill in ANTHROPIC_API_KEY
 *   npm run server                         (terminal 1)
 *   npm run dev                            (terminal 2)
 *
 * Then set VITE_AI_API_URL=/api/ai/chat in .env and restart `npm run dev`.
 *
 * WHY A PROXY: an API key placed in a VITE_* variable is inlined into the
 * browser bundle and is readable by anyone. Keeping the key server-side is the
 * only safe pattern. This file never sends the key to the client.
 * ---------------------------------------------------------------------------
 */

import express from 'express'
import cors from 'cors'
import 'dotenv/config'

const app = express()
const PORT = process.env.PORT ?? 4000

app.use(cors())
app.use(express.json({ limit: '1mb' }))

const API_KEY = process.env.ANTHROPIC_API_KEY ?? ''
const MODEL = process.env.AI_MODEL ?? 'claude-sonnet-4-5'

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(API_KEY),
    model: API_KEY ? MODEL : null,
    note: API_KEY
      ? 'AI proxy ready.'
      : 'No ANTHROPIC_API_KEY set — the frontend will use its local rule-based engine.',
  })
})

/**
 * POST /api/ai/chat
 * body: { question: string, snapshot: object, system?: string }
 * → { reply: string }
 */
app.post('/api/ai/chat', async (req, res) => {
  const { question, snapshot, system } = req.body ?? {}

  if (!question) return res.status(400).json({ error: 'question is required' })

  // No key configured → tell the client so it degrades to the local engine.
  if (!API_KEY) {
    return res.status(503).json({
      error: 'AI provider not configured. Set ANTHROPIC_API_KEY in .env to enable it.',
    })
  }

  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 900,
        system: system ?? 'You are AquaGuard AI, a water-distribution operations agent.',
        messages: [
          {
            role: 'user',
            content: `Live network snapshot (JSON):\n${JSON.stringify(snapshot)}\n\nOperator question: ${question}`,
          },
        ],
      }),
    })

    if (!upstream.ok) {
      const detail = await upstream.text()
      return res.status(upstream.status).json({ error: `Upstream error: ${detail.slice(0, 300)}` })
    }

    const data = await upstream.json()
    const reply = (data.content ?? [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim()

    return res.json({ reply })
  } catch (err) {
    return res.status(502).json({ error: err.message })
  }
})

/**
 * Ingest endpoint sketch for real IoT hardware.
 * A field gateway would POST readings here; persist them with the schema in
 * `db/schema.sql`, then stream them to the frontend over websockets.
 */
app.post('/api/readings', (req, res) => {
  const reading = req.body
  if (!reading?.zone_id) return res.status(400).json({ error: 'zone_id is required' })
  // TODO: insert into Supabase/PostgreSQL — see db/schema.sql
  console.log('[ingest]', reading.zone_id, reading)
  res.status(202).json({ accepted: true })
})

app.listen(PORT, () => {
  console.log(`AquaGuard AI proxy listening on http://localhost:${PORT}`)
  console.log(API_KEY ? `AI model: ${MODEL}` : 'No ANTHROPIC_API_KEY — frontend will use the local engine.')
})
