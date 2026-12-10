export const hashApiKey = async (apiKey: string, pepper: string): Promise<string> => {
  const data = new TextEncoder().encode(`${pepper}:${apiKey}`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const randomApiKey = (): string => {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const randomAgentId = (): string => crypto.randomUUID()