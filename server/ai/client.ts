/**
 * The one way out to the AI (2026-12-30): a question with fixed instructions, answered in a format we have
 * decided, never a chat. Plain fetch and no library, so that the same code runs in the phone.
 */
import { say } from '../../src/language.ts'
import { AI_MODELS, costOf, type AiModel, type AiUsage, type Effort } from '../../src/aiModels.ts'

/** A trial answers in its place (scripts/desktop-prov.ts); the phone app and everyone else have only the real one. */
const HOME = process.env.RECEPTBANKEN_PROVAI ?? 'https://api.anthropic.com'
const VERSION = '2026-10-21'

export type { Effort }
export type Block = { type: string; text?: string; [more: string]: unknown }
export type Message = { role: 'user' | 'assistant'; content: string | Block[] }

export type Question = {
  model: string
  effort: Effort
  /** What is the same every time: sent first, and kept in Anthropic's cache for five minutes. */
  fixed: string
  messages: Message[]
  schema: object
  maxTokens: number
}
export type Answer = { json: unknown; content: Block[]; usage: AiUsage; dollars: number; seconds: number }

/** Said to the user as it is. `again`: worth trying once more. */
export class AiError extends Error {
  constructor(message: string, readonly again = false, readonly dollars = 0) {
    super(message)
  }
}

export const modelOf = (id: string): AiModel => {
  const model = AI_MODELS.find((m) => m.id === id)
  if (!model) throw new AiError(`Okänd modell: ${id}`)
  return model
}

const WAIT = [2000, 8000, 20000]
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

function explain(status: number, type: string, message: string): AiError {
  if (status === 401) return new AiError(say('AI-tjänsten känner inte igen nyckeln. Klistra in den igen under Inställningar, eller skapa en ny.'))
  if (/credit balance/i.test(message)) return new AiError(say('Krediten hos AI-tjänsten är slut. Fyll på den på tjänstens webbplats.'))
  if (status === 429 || status >= 500) return new AiError(say('AI-tjänsten har för mycket att göra just nu. Försök igen om en stund.'), true)
  return new AiError(say('AI-tjänsten svarade {0}: {1}', `${status} ${type}`, message))
}

/** The key, and the one who keeps count: `before` says no when the limit is reached, `spent` is told of every call. */
export type Purse = { key: string; before: (model: AiModel) => void; spent: (model: AiModel, dollars: number) => void }

export async function ask(purse: Purse, q: Question): Promise<Answer> {
  const model = modelOf(q.model)
  const body = JSON.stringify({
    model: q.model,
    max_tokens: q.maxTokens,
    system: [{ type: 'text', text: q.fixed, cache_control: { type: 'ephemeral' } }],
    output_config: { effort: q.effort, format: { type: 'json_schema', schema: q.schema } },
    messages: q.messages,
  })
  const began = Date.now()
  for (let turn = 0; ; turn++) {
    purse.before(model)
    try {
      const answer = await once(purse.key, body, model, began)
      purse.spent(model, answer.dollars)
      return answer
    } catch (error) {
      if (error instanceof AiError && error.dollars > 0) purse.spent(model, error.dollars)
      if (!(error instanceof AiError) || !error.again || turn >= WAIT.length) throw error
      await pause(WAIT[turn]!)
    }
  }
}

async function once(key: string, body: string, model: AiModel, began: number): Promise<Answer> {
  let response: Response
  try {
    response = await fetch(`${HOME}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': VERSION },
      body,
      signal: AbortSignal.timeout(280_000),
    })
  } catch {
    // Not asked again by itself: it may have been answered, and paid for, all the same.
    throw new AiError(say('Fick inget svar från AI-tjänsten. Kontrollera att du har nät.'))
  }
  const said = (await response.json().catch(() => null)) as
    | { content?: Block[]; stop_reason?: string; usage?: AiUsage; error?: { type?: string; message?: string } }
    | null
  if (!response.ok || !said?.content || !said.usage) throw explain(response.status, said?.error?.type ?? '', said?.error?.message ?? 'okänt fel')
  const dollars = costOf(model, said.usage)
  if (said.stop_reason === 'refusal') throw new AiError(say('AI-tjänsten ville inte svara på det här. Försök med ett annat recept.'), false, dollars)
  if (said.stop_reason === 'max_tokens') throw new AiError(say('Svaret blev för långt och klipptes av.'), false, dollars)
  if (said.stop_reason !== 'end_turn') throw new AiError(say('AI-tjänsten blev inte klar ({0}).', said.stop_reason ?? ''), false, dollars)
  const text = said.content.filter((b) => b.type === 'text').at(-1)?.text ?? ''
  try {
    return { json: JSON.parse(text), content: said.content, usage: said.usage, dollars, seconds: (Date.now() - began) / 1000 }
  } catch {
    throw new AiError(say('Svaret gick inte att läsa.'), false, dollars)
  }
}

/** Asks which models the key reaches, which costs nothing. Throws, in words for the user, when it does not work. */
export async function tryKey(key: string): Promise<void> {
  if (!/^[\x21-\x7e]{20,300}$/.test(key)) throw new AiError(say('Det där ser inte ut som en nyckel. Kopiera hela, utan mellanslag.'))
  let response: Response
  try {
    response = await fetch(`${HOME}/v1/models?limit=100`, { headers: { 'x-api-key': key, 'anthropic-version': VERSION }, signal: AbortSignal.timeout(20_000) })
  } catch {
    throw new AiError(say('Fick inget svar från AI-tjänsten. Kontrollera att du har nät.'))
  }
  if (response.ok) return
  const said = (await response.json().catch(() => null)) as { error?: { type?: string; message?: string } } | null
  throw explain(response.status, said?.error?.type ?? '', said?.error?.message ?? '')
}
