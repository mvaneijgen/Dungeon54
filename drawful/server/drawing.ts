import type { Drawing, DrawingAction, DrawingPoint } from '../shared/game.ts'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readDrawing(value: unknown): Drawing | undefined {
  if (!isRecord(value) || !Array.isArray(value.actions) || value.actions.length > 10_000) return
  const aspectRatio = value.aspectRatio
  if (aspectRatio !== undefined && !inRange(aspectRatio, 0.1, 10)) return

  const actions: DrawingAction[] = []
  let lastTime = 0
  let strokeCount = 0
  let pointCount = 0
  for (const action of value.actions) {
    if (!isRecord(action)) return
    if (action.type === 'undo') {
      if (strokeCount === 0 || !validTime(action.time, lastTime)) return
      actions.push({ type: 'undo', time: action.time })
      lastTime = action.time
      strokeCount--
      continue
    }

    if (action.type !== 'stroke' || typeof action.color !== 'string' ||
        (action.color !== 'erase' && !/^#[0-9a-f]{6}$/i.test(action.color)) ||
        !inRange(action.width, 0.004, 0.15) || !Array.isArray(action.points) || !action.points.length) return

    const points: DrawingPoint[] = []
    pointCount += action.points.length
    if (pointCount > 40_000) return
    for (const point of action.points) {
      if (!isRecord(point) || !inRange(point.x, 0, 1) || !inRange(point.y, 0, 1) ||
          !validTime(point.time, lastTime) || (!actions.length && !points.length && point.time !== 0)) return
      points.push({ x: point.x, y: point.y, time: point.time })
      lastTime = point.time
    }
    actions.push({ type: 'stroke', color: action.color, width: action.width, points })
    strokeCount++
  }

  if (actions.length) return aspectRatio === undefined ? { actions } : { actions, aspectRatio }
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}

function validTime(value: unknown, min: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min
}
