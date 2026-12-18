export const base = new URL('./', document.baseURI).pathname

export function gameHref(id: string, round?: number) {
  const params = new URLSearchParams({ game: id })
  if (round !== undefined) params.set('round', String(round))
  return `${base}?${params}`
}

export function gamePath(id: string) {
  return `/games/${encodeURIComponent(id)}`
}

export async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`${base}api${path}`, body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : undefined)
  const packet = await response.json().catch(() => null)
  if (!response.ok || packet === null) {
    throw new Error(packet?.error || 'Could not reach Drawful. Try again.')
  }
  return packet
}
