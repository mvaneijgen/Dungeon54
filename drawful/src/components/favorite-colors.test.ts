import assert from 'node:assert/strict'
import test from 'node:test'
import { favoriteSlotCount, loadFavoriteColors, saveFavoriteColors } from './favorite-colors.ts'

test('round-trips unique hex favorites in their original order', () => {
  const entries = new Map<string, string>()
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
  }

  saveFavoriteColors(['#FE1032', 'red', '#fe1032', '#0000FF'], storage)
  assert.equal(entries.get('drawful.favorite-colors'), '["#fe1032","#0000ff"]')
  assert.deepEqual(loadFavoriteColors(storage), ['#fe1032', '#0000ff'])

  saveFavoriteColors([], storage)
  assert.deepEqual(loadFavoriteColors(storage), [])
})

test('uses a fresh default palette when favorites are missing, malformed, or blocked', () => {
  const defaults = loadFavoriteColors({ getItem: () => null })
  assert.equal(defaults.length, 12)
  assert.equal(new Set(defaults).size, defaults.length)
  assert.ok(defaults.every(color => /^#[0-9a-f]{6}$/.test(color)))
  assert.deepEqual(loadFavoriteColors({ getItem: () => '[' }), defaults)
  assert.deepEqual(loadFavoriteColors({ getItem: () => '{"color":"#abcded"}' }), defaults)
  assert.deepEqual(loadFavoriteColors({ getItem: () => '[null,1]' }), defaults)
  assert.deepEqual(loadFavoriteColors({ getItem: () => '[null,1,"#aabbcc","#AABBCC", "#abcd"]' }), ['#aabbcc'])

  const blocked = () => { throw new Error('Storage unavailable') }
  const secondPalette = loadFavoriteColors({ getItem: blocked })
  assert.deepEqual(secondPalette, defaults)
  assert.notEqual(secondPalette, defaults)
  assert.doesNotThrow(() => saveFavoriteColors(['#112233'], { setItem: blocked }))
})

test('keeps room for another favorite when slots fill up', () => {
  assert.equal(favoriteSlotCount(0), 12)
  assert.equal(favoriteSlotCount(11), 12)
  assert.equal(favoriteSlotCount(12), 18)
  assert.equal(favoriteSlotCount(100), 102)
})
