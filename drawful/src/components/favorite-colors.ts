const key = 'drawful.favorite-colors'
const defaultColors = [
  '#7445b8', '#ad68ec', '#df5c9d', '#ed6c66', '#a85a38', '#d5a32b',
  '#778c2b', '#267543', '#107d81', '#39a9c3', '#287bd7', '#626d85',
]

export function favoriteSlotCount(savedCount: number): number {
  return Math.max(12, Math.ceil((savedCount + 1) / 6) * 6)
}

function validColors(input: unknown): string[] {
  if (!Array.isArray(input)) return []

  const colors = new Set<string>()
  for (const value of input) {
    if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) colors.add(value.toLowerCase())
  }
  return [...colors]
}

export function loadFavoriteColors(storage?: Pick<Storage, 'getItem'>): string[] {
  try {
    const saved = (storage ?? window.localStorage).getItem(key)
    if (saved !== null) {
      const stored: unknown = JSON.parse(saved)
      const colors = validColors(stored)
      if (colors.length || (Array.isArray(stored) && stored.length === 0)) return colors
    }
  } catch {
    // Use the default palette when storage is unavailable or unreadable.
  }
  return [...defaultColors]
}

export function saveFavoriteColors(colors: string[], storage?: Pick<Storage, 'setItem'>): void {
  try {
    (storage ?? window.localStorage).setItem(key, JSON.stringify(validColors(colors)))
  } catch {
    // Keep the favorites selected for this visit when storage is unavailable.
  }
}
