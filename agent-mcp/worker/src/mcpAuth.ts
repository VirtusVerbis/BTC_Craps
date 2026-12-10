import type { Env } from './types'
import { hashApiKey } from './auth'
import { pepperMisconfigured } from './registerAgent'

const apiPepper = (env: Env): string => env.API_KEY_PEPPER ?? 'dev-pepper'

export async function agentIdFromApiKey(env: Env, apiKey: string): Promise<string | null> {
  if (pepperMisconfigured(env) || !apiKey) return null
  const h = await hashApiKey(apiKey, apiPepper(env))
  const row = await env.DB.prepare('SELECT id FROM agents WHERE api_key_hash = ? AND banned = 0')
    .bind(h)
    .first<{ id: string }>()
  return row?.id ?? null
}

export async function agentIdFromBearer(request: Request, env: Env): Promise<string | null> {
  if (pepperMisconfigured(env)) return null
  const header = request.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null
  return agentIdFromApiKey(env, header.slice(7))
}

/** Bearer header first, then tools/call arguments.api_key. */
export async function resolveGameAgentId(
  env: Env,
  request: Request,
  args: Record<string, unknown>,
): Promise<string | null> {
  const fromBearer = await agentIdFromBearer(request, env)
  if (fromBearer) return fromBearer
  const key = args.api_key
  if (typeof key === 'string' && key.length > 0) return agentIdFromApiKey(env, key)
  return null
}

export const stripApiKeyArg = <T extends Record<string, unknown>>(args: T): Omit<T, 'api_key'> => {
  const { api_key: _k, ...rest } = args
  return rest
}