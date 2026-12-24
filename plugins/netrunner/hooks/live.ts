// The map's answer to the pointer, over the drawing in look.ts: links, nodes and the dot
// grid light up near it, and a press on the bare background sends a ping. The desktop app
// runs this on the GPU; everywhere else, and under reduced motion, the drawing shows alone.
//
// The points below are look.ts's TR and BL maps; .github/check-live-map.mjs keeps the two in step.

import {
  abs, clamp, fract, length, max, min, picture, pointers, range, shader, size, smoothstep, sqrt, table, values, vec2, vec4,
} from 'claude-code/shader'

const { lr, lg, lb, pr, pg, pb } = values({ lr: [0, 1], lg: [0, 1], lb: [0, 1], pr: [0, 1], pg: [0, 1], pb: [0, 1] })

// Each link as x1, y1, x2, y2, in points from its map's own window corner: the top right
// (x to the left, y down), then the bottom left (x to the right, y up).
const TR = table([
  [390, 110, 270, 64], [270, 64, 138, 150], [138, 150, 212, 252], [212, 252, 338, 226], [338, 226, 390, 110],
  [138, 150, 72, 310], [212, 252, 72, 310], [138, 150, 60, 70], [270, 64, 60, 70],
])
const BL = table([
  [302, 310, 96, 284], [96, 284, 228, 204], [228, 204, 164, 96], [164, 96, 54, 154], [54, 154, 96, 284],
  [228, 204, 336, 116], [336, 116, 164, 96], [336, 116, 430, 50], [302, 310, 228, 204],
])

const TR_NODES = table([[390, 110], [270, 64], [138, 150], [212, 252], [72, 310], [338, 226], [60, 70]])
const BL_NODES = table([[96, 284], [228, 204], [164, 96], [336, 116], [54, 154], [302, 310], [430, 50]])

/**
 * How strong all of it is, from 0 (nothing) to 1: the light near the pointer and the ping
 * alike. Kept faint on purpose, so the words of a reply stay the brightest thing on screen.
 */
const STRENGTH = 0.14
/** What is left of the light while the pointer is over the app itself, such as a reply's text. */
const OVER_TEXT = 0.4
/** How far the light reaches, in points. */
const REACH = 190
/** A ping's speed, in points a second, and its life in seconds. */
const SPEED = 230
const LIFE = 0.9

/** The square of a point's distance to a link. Squares, so the loop takes no square roots. */
function off(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const wx = x2 - x1
  const wy = y2 - y1
  const t = clamp(((x - x1) * wx + (y - y1) * wy) / (wx * wx + wy * wy), 0, 1)
  const dx = x - x1 - wx * t
  const dy = y - y1 - wy * t
  return dx * dx + dy * dy
}

const live = picture(p => {
  let near = 0
  let ring = 0
  for (const pointer of pointers) {
    const d = length(vec2(p.point.x - pointer.at.x, p.point.y - pointer.at.y))
    // In over a quarter second, and out as `gone` counts from 0 to 1.
    const here = min(pointer.age * 4, 1) * (1 - min(pointer.gone, 1)) * (1 - (1 - OVER_TEXT) * pointer.over)
    near = max(near, smoothstep(REACH, 0, d) * here)
    // A press on the bare background, not one on the app's own buttons and text.
    const left = clamp(1 - pointer.age / LIFE, 0, 1) * pointer.down * (1 - pointer.over)
    ring = max(ring, smoothstep(2.4, 0.6, abs(d - pointer.age * SPEED)) * left)
  }

  const rx = size.x - p.point.x
  const ry = size.y - p.point.y
  let wire = 1e6
  let node = 1e6
  for (const i of range(9)) {
    const a = TR.at(i)
    const b = BL.at(i)
    wire = min(wire, min(off(rx, ry, a.x, a.y, a.z, a.w), off(p.point.x, p.point.y, b.x, b.y, b.z, b.w)))
  }
  for (const i of range(7)) {
    const a = TR_NODES.at(i)
    const b = BL_NODES.at(i)
    const ax = rx - a.x
    const ay = ry - a.y
    const bx = p.point.x - b.x
    const by = p.point.y - b.y
    node = min(node, min(ax * ax + ay * ay, bx * bx + by * by))
  }
  const line = max(smoothstep(2.2, 0.4, sqrt(wire)), smoothstep(6.5, 4, sqrt(node)))

  // look.ts's dot grid: 28 units in a 1600 x 1000 box that covers the window from its middle.
  const k = max(size.x / 1600, size.y / 1000)
  const gx = fract(((p.point.x - size.x / 2) / k + 800) / 28) - 0.5
  const gy = fract((500 - (p.point.y - size.y / 2) / k) / 28) - 0.5
  const dot = smoothstep(2, 0.8, length(vec2(gx, gy)) * 28 * k)

  // The wires and the ping, a fainter grid, and a pool of light fainter still.
  const bright = clamp((line * near * 0.85 + ring * 0.7) * STRENGTH, 0, 1)
  const soft = clamp((dot * near * 0.45 + near * near * 0.12) * STRENGTH, 0, 1) * (1 - bright)
  return vec4(pr * bright + lr * soft, pg * bright + lg * soft, pb * bright + lb * soft, bright + soft)
})

export default shader({ fps: 30, passes: [live] })
