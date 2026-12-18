import type { Drawing, DrawingAction } from '../../shared/game.ts'

type Stroke = Extract<DrawingAction, { type: 'stroke' }>

export { drawingDuration } from '../../shared/game.ts'

export function drawingFrame(actions: DrawingAction[], elapsed: number) {
  const strokes: { stroke: Stroke; pointCount: number }[] = []

  for (const action of actions) {
    if (action.type === 'undo') {
      if (action.time > elapsed) return { strokes, nextChange: action.time }
      strokes.pop()
      continue
    }

    if (action.points[0].time > elapsed) return { strokes, nextChange: action.points[0].time }
    if (action.points.at(-1)!.time <= elapsed) {
      strokes.push({ stroke: action, pointCount: action.points.length })
      continue
    }

    const pointCount = action.points.findIndex((point) => point.time > elapsed)
    strokes.push({ stroke: action, pointCount })
    return { strokes, nextChange: action.points[pointCount].time }
  }

  return { strokes, nextChange: Infinity }
}

export function resizePaper(canvas: HTMLCanvasElement) {
  const { width, height } = canvas.getBoundingClientRect()
  const density = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(width, height))
  const pixelWidth = Math.max(1, Math.round(width * density))
  const pixelHeight = Math.max(1, Math.round(height * density))
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight
}

export function fitDrawing(width: number, height: number, aspectRatio = 3 / 2) {
  const fittedWidth = Math.min(width, height * aspectRatio)
  const fittedHeight = Math.min(height, width / aspectRatio)
  return {
    left: (width - fittedWidth) / 2,
    top: (height - fittedHeight) / 2,
    width: fittedWidth,
    height: fittedHeight,
  }
}

export function paintDrawing(canvas: HTMLCanvasElement, drawing: Drawing, elapsed = Infinity): number {
  const { strokes, nextChange } = drawingFrame(drawing.actions, elapsed)
  const context = canvas.getContext('2d')
  if (!context) return nextChange

  const { width, height } = canvas
  context.clearRect(0, 0, width, height)
  if (!drawing.actions.length) return nextChange

  const bounds = fitDrawing(width, height, drawing.aspectRatio)
  const { left, top, width: sheetWidth, height: sheetHeight } = bounds
  if (left > 0.5 || top > 0.5) {
    context.fillStyle = 'rgb(34 36 59 / 10%)'
    if (left > 0.5) {
      context.fillRect(0, 0, left, height)
      context.fillRect(left + sheetWidth, 0, left, height)
    }
    if (top > 0.5) {
      context.fillRect(0, 0, width, top)
      context.fillRect(0, top + sheetHeight, width, top)
    }
  }

  context.save()
  context.beginPath()
  context.rect(left, top, sheetWidth, sheetHeight)
  context.clip()
  context.lineCap = 'round'
  context.lineJoin = 'round'

  for (const { stroke, pointCount } of strokes) {
    const first = stroke.points[0]
    const brushWidth = stroke.width * Math.min(sheetWidth, sheetHeight)
    const color = stroke.color === 'erase' ? '#000000' : stroke.color
    context.globalCompositeOperation = stroke.color === 'erase' ? 'destination-out' : 'source-over'
    context.beginPath()

    if (pointCount === 1) {
      context.fillStyle = color
      context.arc(left + first.x * sheetWidth, top + first.y * sheetHeight, brushWidth / 2, 0, 2 * Math.PI)
      context.fill()
      continue
    }

    context.lineWidth = brushWidth
    context.strokeStyle = color
    context.moveTo(left + first.x * sheetWidth, top + first.y * sheetHeight)
    for (let index = 1; index < pointCount; index++) {
      const point = stroke.points[index]
      context.lineTo(left + point.x * sheetWidth, top + point.y * sheetHeight)
    }
    context.stroke()
  }

  context.restore()
  return nextChange
}
