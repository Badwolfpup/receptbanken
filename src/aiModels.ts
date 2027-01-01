/**
 * Which AI is connected. None is: whoever fetches the project has their own AI set it going (AGENTS.md).
 * All that says which one is in this file and in server/ai/client.ts, which speaks the service's language.
 */

export type Effort = 'low' | 'medium' | 'high'

/** The one asked: an id from AI_MODELS. Empty means that no AI is connected, and what is built is the version without one (aiOn.ts). */
export const MODEL: string = ''
/** How hard it is to think, for a service that lets one say so. */
export const EFFORT: Effort = 'medium'
/** Where its service makes keys: the address of the link in Inställningar. */
export const KEY_PAGE = ''

/** Dollars for a million tokens in and out. */
export type AiModel = {
  id: string
  name: string
  input: number
  output: number
  /** What is read out of the service's cache costs this share of `input`; 1 where there is no cache. */
  cacheRead: number
  /** A dearer price when what is sent is over so many tokens. */
  long?: { over: number; input: number; output: number }
}

/** The models that can be asked and tried (scripts/ai/modellprov.ts), with prices from the service's own page. */
export const AI_MODELS: readonly AiModel[] = [
  // { id: 'the-model', name: 'The Model', input: 2, output: 10, cacheRead: 0.1 },
]

/** As the client hands them over. What was written to the cache and read out of it is not in input_tokens. */
export type AiUsage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }

/** Dollars for one call. Writing to the cache is counted at 1.25 of `input`: change it to what the service says. */
export function costOf(model: AiModel, u: AiUsage): number {
  const wrote = u.cache_creation_input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0
  const rate = model.long && u.input_tokens + wrote + read > model.long.over ? model.long : model
  return ((u.input_tokens + wrote * 1.25 + read * model.cacheRead) * rate.input + u.output_tokens * rate.output) / 1_000_000
}
