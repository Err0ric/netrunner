import { expect, mock, test } from 'claude-code/testing'

import { liveValues, sceneName } from './look'
import { VARIANTS, VARIANT_IDS } from './palettes'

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
