import ZAI from 'z-ai-web-dev-sdk'

// ─── LLM wrapper: real AI with graceful degradation ─────────────────────────
// Returns null on any failure so callers can fall back to the deterministic
// engine — the product never blocks on the model being available.

let cached: Awaited<ReturnType<typeof ZAI.create>> | null = null

async function client() {
  if (!cached) cached = await ZAI.create()
  return cached
}

export interface LlmMessage { role: 'system' | 'user' | 'assistant'; content: string }

export async function llm(messages: LlmMessage[], opts?: { timeoutMs?: number }): Promise<string | null> {
  try {
    const zai = await client()
    const completion = (await Promise.race([
      zai.chat.completions.create({
        messages: messages.map(m => ({ role: m.role === 'system' ? 'assistant' : m.role, content: m.content })),
        thinking: { type: 'disabled' },
      }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('llm_timeout')), opts?.timeoutMs ?? 45_000)),
    ])) as { choices?: { message?: { content?: string } }[] }
    const text = completion?.choices?.[0]?.message?.content
    if (!text || text.trim().length === 0) console.error('[ai] empty completion', JSON.stringify(completion).slice(0, 300))
    llmHealthy = !!text
    return text && text.trim().length > 0 ? text.trim() : null
  } catch (e) {
    llmHealthy = false
    console.error('[ai] llm call failed:', e instanceof Error ? e.message : e)
    return null
  }
}

/** Ask the LLM for a JSON object. Returns null when the model is unavailable or the reply isn't parseable. */
export async function llmJson<T>(system: string, user: string, timeoutMs?: number): Promise<T | null> {
  const raw = await llm([
    { role: 'system', content: `${system}\nRespond with valid JSON only. No markdown fences, no commentary.` },
    { role: 'user', content: user },
  ], { timeoutMs })
  if (!raw) return null
  const cleaned = raw.replace(/^```(?:json)?/m, '').replace(/```\s*$/m, '').trim()
  const starts = ['{', '['].map(c => { const i = cleaned.indexOf(c); return i === -1 ? Infinity : i })
  const finite = starts.filter(Number.isFinite)
  const start = finite.length ? Math.min(...finite) : Infinity
  const candidate = Number.isFinite(start) ? cleaned.slice(start) : cleaned
  try {
    return JSON.parse(candidate) as T
  } catch {
    try {
      return JSON.parse(candidate.slice(0, candidate.lastIndexOf('}') + 1)) as T
    } catch {
      console.error('[ai] llm reply not parseable as JSON:', raw.slice(0, 240))
      return null
    }
  }
}

// ─── Image generation ────────────────────────────────────────────────────────

const IMAGE_SIZES: Record<string, string> = {
  '1:1': '1024x1024',
  '4:5': '864x1152',
  '9:16': '720x1440',
  '16:9': '1344x768',
}

export async function generateImage(prompt: string, aspect = '1:1'): Promise<string | null> {
  try {
    const zai = await client()
    const size = (IMAGE_SIZES[aspect] ?? '1024x1024') as '1024x1024' | '768x1344' | '864x1152' | '1344x768' | '1152x864' | '1440x720' | '720x1440'
    const response = (await Promise.race([
      zai.images.generations.create({ prompt, size }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('image_timeout')), 90_000)),
    ])) as { data?: { base64?: string }[] }
    const b64 = response?.data?.[0]?.base64
    return b64 ? `data:image/png;base64,${b64}` : null
  } catch {
    return null
  }
}

/** True when the LLM answered at least once this process — surfaced to the UI as the AI mode badge. */
let llmHealthy = true
export function llmAvailable(): boolean {
  return llmHealthy
}
export function markLlmHealth(ok: boolean): void {
  llmHealthy = ok
}
