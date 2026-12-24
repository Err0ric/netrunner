import { expect, mock, test } from 'claude-code/testing'

import { LINK_W, READOUT_W, WORDS, linkCells, shortAge } from './readout'
import type { ReadoutMode, ReadoutProps } from './readout'

const PLUGIN = 'netrunner'
const HOUR = 60 * 60 * 1000
const beside = (over: Record<string, unknown> = {}) => ({ maxColumns: 40, floatRows: 10, floatColumns: 60, isWorking: false, view: {}, ...over })
const stop = (tasks: unknown[]) => ({
  hook_event_name: 'Stop', session_id: 's1', transcript_path: '/tmp/t.jsonl', cwd: '/repo', stop_hook_active: false, background_tasks: tasks, session_crons: [],
})
const shell = { id: 'b1', type: 'shell', status: 'running', description: 'Run the test suite', command: 'npm test' }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const engine = (on: any) => {
  on('classic.Stop' as never, (() => ({})) as never)
  on('turn.start' as never, (() => ({ turnId: 't1' })) as never)
  on('session.usage' as never, (() => ({ value: { rateLimits: [], context: { tokens: 0, window: 0 } } })) as never)
  on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const shown = async ($: any, surface: 'terminal' | 'desktop', over: Record<string, unknown> = {}) => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'BesidePrompt', props: beside(over) })
  const el = await ui.find({ key: 'netrunner-readout' })
  return el as { props: { props: ReadoutProps & { narrow: boolean }; width: number } } | undefined
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: idle, busy for the turn, then waiting on what it left in flight`, async ($, on) => {
    const clock = mock.clock(on, { now: 1_800_000_000_000 })
    engine(on)
    expect((await shown($, surface))?.props.props.mode).toBe('idle')
    expect((await shown($, surface))?.props.props.since).toBe(null)

    await $.turn.start({ text: 'go', turnId: 't1' } as never)
    const began = clock.now()
    await clock.advance(5000)
    const busy = await shown($, surface)
    expect([busy?.props.props.mode, busy?.props.props.since]).toEqual(['busy', began])

    await $.classic.Stop(stop([shell]) as never)
    const stopped = clock.now()
    await clock.advance(60_000)
    const waits = await shown($, surface)
    expect([waits?.props.props.mode, waits?.props.props.since]).toEqual(['waiting', stopped])

    // Hours later it is LEFT RUNNING in the band, and nothing to wait for here.
    await clock.advance(2 * HOUR)
    expect((await shown($, surface))?.props.props.mode).toBe('idle')
    // One width in every state, so the prompt never shifts.
    expect([busy?.props.width, waits?.props.width]).toEqual([READOUT_W, READOUT_W])
  })
}

test('the engine saying a turn runs is enough', async ($, on) => {
  mock.clock(on)
  engine(on)
  expect((await shown($, 'terminal', { isWorking: true }))?.props.props.mode).toBe('busy')
})

test('little room keeps the link; none leaves the place to others', async ($, on) => {
  mock.clock(on)
  engine(on)
  const small = await shown($, 'terminal', { maxColumns: LINK_W })
  expect([small?.props.width, small?.props.props.narrow]).toEqual([LINK_W, true])
  expect(await shown($, 'terminal', { maxColumns: LINK_W - 1 })).toBeUndefined()
})

test('hide: nothing beside the prompt', { options: { readout: 'hide' } }, async ($, on) => {
  mock.clock(on)
  engine(on)
  expect(await shown($, 'desktop')).toBeUndefined()
})

test('every state fits its cell, whatever the age', () => {
  const colors = { accent: '#111111', glow: '#222222', dim: '#333333', text: '#444444', muted: '#555555' }
  for (const mode of ['busy', 'waiting', 'idle'] as ReadoutMode[]) {
    for (let step = 0; step < LINK_W * 2; step++) {
      expect([...linkCells(mode, step, colors).map(c => c.t).join('')].length).toBe(LINK_W)
    }
    for (const ms of [0, 59_000, 60_000, 59 * 60_000, 23 * HOUR, 47 * HOUR, 4000 * HOUR]) {
      expect(WORDS[mode].length + 1 + shortAge(ms, mode === 'busy').length <= READOUT_W).toBe(true)
    }
  }
  // The packet moves one cell a step.
  const at = (step: number) => linkCells('busy', step, colors).findIndex(c => c.t === '●')
  expect([at(0), at(1), at(6), at(7)]).toEqual([0, 1, 6, 0])
  expect(shortAge(42_000, true)).toBe('42s')
  expect(shortAge(42_000, false)).toBe('<1m')
})
