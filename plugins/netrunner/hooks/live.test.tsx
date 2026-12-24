import { expect, mock, test } from 'claude-code/testing'

import { BL, BL_LINKS, TR, TR_LINKS, liveValues, sceneName } from './look'
import { VARIANTS, VARIANT_IDS } from './palettes'
// @ts-expect-error the file's own text, not its exports: it only runs on a GPU
import liveSource from './live.ts' with { type: 'text' }

const PLUGIN = 'netrunner'
const start = { source: 'startup', cwd: '/repo', surface: 'desktop', isInteractive: true }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const engine = (on: any) => {
  mock.clock(on)
  mock.store(on)
  on('session.usage' as never, (() => ({ value: { rateLimits: [], context: { tokens: 0, window: 0 } } })) as never)
  on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)
  on('session.start' as never, (async () => ({ cwd: '/repo' })) as never)
  on('theme.set' as never, (() => ({ value: { isDrawn: true } })) as never)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const backdrop = async ($: any, scene: string, surface = 'desktop') => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'Backdrop', props: { scene, plugin: PLUGIN, glass: false } })
  return { shader: await ui.find({ type: 'Shader' }), svgs: await ui.findAll({ type: 'Svg' }) }
}

for (const id of VARIANT_IDS) {
  test(`${id}: the map answers the pointer, over the whole drawing`, { options: { variant: id } }, async ($, on) => {
    engine(on)
    await $.session.start(start as never)
    const { shader, svgs } = await backdrop($, sceneName(VARIANTS[id]))
    expect(shader?.props.values).toEqual(liveValues(VARIANTS[id].look))
    for (const lane of Object.values(liveValues(VARIANTS[id].look))) expect(lane >= 0 && lane <= 1).toBe(true)
    // What shows alone where no shader runs: the same moving map as before.
    expect(svgs.length).toBe(1)
    expect(String(svgs[0]?.props.source)).toContain('@keyframes travel')
  })
}

test('still: the map is only a drawing', { options: { look: 'still' } }, async ($, on) => {
  engine(on)
  await $.session.start(start as never)
  const { shader, svgs } = await backdrop($, 'netrunner-packet-trace')
  expect(shader).toBeUndefined()
  expect(svgs.length).toBe(1)
})

test('mobile has no pointer to follow: only the drawing', async ($, on) => {
  engine(on)
  await $.session.start(start as never)
  expect((await backdrop($, 'netrunner-packet-trace', 'mobile')).shader).toBeUndefined()
})

// The lit links must lie on the drawn ones. A shader file can import nothing, so live.ts
// holds a copy of the map, as points from each map's own window corner.
const rowsOf = (name: string): number[][] => {
  const body = new RegExp(`const ${name} = table\\((\\[[\\s\\S]*?\\])\\)`).exec(String(liveSource))?.[1] ?? '[]'
  return JSON.parse(body.replace(/,(\s*\])/g, '$1')) as number[][]
}

test("live.ts holds look.ts's map", () => {
  const tr = ([x, y]: [number, number]): number[] => [1600 - x, y]
  const bl = ([x, y]: [number, number]): number[] => [x, 1000 - y]
  type Map = Record<string, [number, number]>
  const links = (m: Map, list: string[], to: (p: [number, number]) => number[]) =>
    list.map(l => [...l].flatMap(k => to(m[k] ?? [0, 0])))
  expect(rowsOf('TR')).toEqual(links(TR, TR_LINKS, tr))
  expect(rowsOf('BL')).toEqual(links(BL, BL_LINKS, bl))
  const sorted = (rows: number[][]) => rows.map(r => r.join()).sort()
  expect(sorted(rowsOf('TR_NODES'))).toEqual(sorted(Object.values(TR).map(tr)))
  expect(sorted(rowsOf('BL_NODES'))).toEqual(sorted(Object.values(BL).map(bl)))
})
