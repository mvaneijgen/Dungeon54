import { onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { SUITS } from './game.ts'
import type { Destination, Source } from './game.ts'

interface DragOptions {
  canPick(source: Source): boolean
  start(source: Source): void
  drop(source: Source, destination: Destination): void
  cancel(): void
}

interface Drag {
  source: Source
  x: number
  y: number
  width: number
  height: number
}

function destinationAt(x: number, y: number): Destination | null {
  const zone = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-kind][data-drop-index]')
  if (!zone) return null
  const { dropKind, dropIndex } = zone.dataset
  if (dropKind !== 'column' && dropKind !== 'foundation') return null
  if (!dropIndex || !/^\d+$/.test(dropIndex)) return null
  const index = Number(dropIndex)
  return index < (dropKind === 'column' ? 5 : SUITS.length) ? { kind: dropKind, index } : null
}

export function useCardDrag(options: DragOptions) {
  const drag = shallowRef<Drag | null>(null)
  let press: { origin: Drag, id: number, x: number, y: number, button: HTMLElement } | null = null
  let suppressClick = false

  function resetClick(event: PointerEvent) {
    if (event.isPrimary) suppressClick = false
  }

  function guardClick(event: MouseEvent) {
    if (!suppressClick || event.detail === 0) return
    suppressClick = false
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  function pointerDown(event: PointerEvent, source: Source) {
    const button = event.currentTarget
    if (press || !event.isPrimary || event.button !== 0 || !(button instanceof HTMLElement) || !options.canPick(source)) return
    const { left, top, width, height } = button.getBoundingClientRect()
    press = {
      origin: { source, x: left, y: top, width, height },
      id: event.pointerId, x: event.clientX, y: event.clientY, button,
    }
    button.setPointerCapture(event.pointerId)
  }

  function pointerMove(event: PointerEvent) {
    if (!press || press.id !== event.pointerId) return
    const dx = event.clientX - press.x
    const dy = event.clientY - press.y
    if (!drag.value) {
      if (Math.hypot(dx, dy) < 6) return
      options.start(press.origin.source)
    }
    if (event.cancelable) event.preventDefault()
    const { origin } = press
    drag.value = { ...origin, x: origin.x + dx, y: origin.y + dy }
  }

  function clear() {
    const previous = press
    press = null
    drag.value = null
    if (previous?.button.hasPointerCapture(previous.id)) previous.button.releasePointerCapture(previous.id)
  }

  function pointerUp(event: PointerEvent) {
    if (!press || press.id !== event.pointerId) return
    pointerMove(event)
    const source = drag.value?.source
    clear()
    if (!source) return
    suppressClick = true
    const destination = destinationAt(event.clientX, event.clientY)
    if (destination) options.drop(source, destination)
    else options.cancel()
  }

  function cancel(event?: PointerEvent) {
    if (!press || (event && press.id !== event.pointerId)) return
    const wasDragging = drag.value !== null
    clear()
    if (wasDragging) {
      suppressClick = true
      options.cancel()
    }
  }

  const onBlur = () => cancel()
  onMounted(() => {
    window.addEventListener('pointerdown', resetClick, true)
    window.addEventListener('pointermove', pointerMove)
    window.addEventListener('pointerup', pointerUp)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('lostpointercapture', cancel)
    window.addEventListener('blur', onBlur)
  })
  onBeforeUnmount(() => {
    clear()
    window.removeEventListener('pointerdown', resetClick, true)
    window.removeEventListener('pointermove', pointerMove)
    window.removeEventListener('pointerup', pointerUp)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('lostpointercapture', cancel)
    window.removeEventListener('blur', onBlur)
  })
  return { drag, pointerDown, guardClick }
}
