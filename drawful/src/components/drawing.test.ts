import assert from 'node:assert/strict'
import test from 'node:test'
import type { DrawingAction } from '../../shared/game.ts'
import { drawingDuration, drawingFrame, fitDrawing } from './drawing.ts'

test('replays pauses, partial strokes, erasing, and undo at their recorded times', () => {
  const pen: DrawingAction = {
    type: 'stroke',
    color: '#22243b',
    width: 0.024,
    points: [{ x: 0.2, y: 0.3, time: 0 }, { x: 0.5, y: 0.6, time: 300 }],
  }
  const eraser: DrawingAction = {
    type: 'stroke',
    color: 'erase',
    width: 0.08,
    points: [{ x: 0.2, y: 0.3, time: 3300 }, { x: 0.5, y: 0.6, time: 3500 }],
  }
  const actions: DrawingAction[] = [pen, eraser, { type: 'undo', time: 4200 }]

  assert.deepEqual(drawingFrame(actions, -1), { strokes: [], nextChange: 0 })
  assert.deepEqual(drawingFrame(actions, 299), { strokes: [{ stroke: pen, pointCount: 1 }], nextChange: 300 })
  assert.deepEqual(drawingFrame(actions, 3299), { strokes: [{ stroke: pen, pointCount: 2 }], nextChange: 3300 })
  assert.deepEqual(drawingFrame(actions, 3500), {
    strokes: [{ stroke: pen, pointCount: 2 }, { stroke: eraser, pointCount: 2 }],
    nextChange: 4200,
  })
  assert.deepEqual(drawingFrame(actions, 4200), { strokes: [{ stroke: pen, pointCount: 2 }], nextChange: Infinity })
  assert.equal(drawingDuration(actions), 4200)
})

test('fits the recorded shape without stretching desktop, portrait, or legacy drawings', () => {
  assert.deepEqual(fitDrawing(1200, 500, 2.4), { left: 0, top: 0, width: 1200, height: 500 })
  assert.deepEqual(fitDrawing(360, 600, 2.4), { left: 0, top: 225, width: 360, height: 150 })
  assert.deepEqual(fitDrawing(1200, 600, 0.6), { left: 420, top: 0, width: 360, height: 600 })
  assert.deepEqual(fitDrawing(600, 600), { left: 0, top: 100, width: 600, height: 400 })
})
