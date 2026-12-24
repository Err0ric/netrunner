import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

// How a run's row lives past its first turn: an agent sent another message goes on in the
// same row, and one whose end was never heard is ended from Claude Code's own list.

const PLUGIN = 'netrunner-crew'
const pane = { title: '', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} } as const
const band = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 4, bodyColumns: 100, scroll: { offset: 0, bodyRows: 4 }, view: {} }
const USAGE = { input_tokens: 1e6, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } // $4.00 on Opus 5.6

const world = (on: On) => {
  const clock = mock.clock(on, { now: 1_800_000_000_000 })
  on('session.start', () => ({ cwd: '/work' }) as never)
  on('tool.register', () => ({ value: undefined }) as never)
  on('command.register', () => ({ value: undefined }) as never)
  on('settings.read', () => ({ value: {} }) as never)
  on('env.get', () => ({ value: undefined }) as never)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.spawn', () => ({ model: 'claude-opus-5-6', agentId: 'a1' }))
  on('turn.complete', () => ({ text: '' }) as never)
  return clock
}
const begin = ($: Engine) => $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true } as never)
const spawn = ($: Engine, extra: Record<string, unknown> = {}) =>
  $.agent.spawn({ tool_use_id: 't1', prompt: 'p', description: 'Check the parser', subagentType: 'general-purpose', provider: 'engine', parentModel: 'claude-opus-5-6', background: true, fork: false, ...extra } as never)
const end = ($: Engine) =>
  ($.turn.complete as (e: unknown) => Promise<unknown>)({ agentId: 'a1', reason: 'answer', answer: 'ok', usage: { model: 'claude-opus-5-6', ...USAGE } })
const panel = ($: Engine) => $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: pane })
const row = ($: Engine) => $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: band })

test('a resumed agent keeps one row, its cost so far and the time it worked', async ($, on) => {
  const clock = world(on)
  await spawn($)
  await clock.advance(60_000)
  await end($)
  // Idle for ten minutes, then sent another message.
  await clock.advance(600_000)
  await spawn($, { tool_use_id: 't2', resume: { agentId: 'a1' } })

  let ui = await panel($)
  expect(await ui.find({ type: 'Text', text: /^Running · 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Finished/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /round 2/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /≈\$4\.00 1:00/ })).toBeDefined()

  // The ten idle minutes are not work: one more minute makes two.
  await clock.advance(60_000)
  await end($)
  await ui.unmount()
  ui = await panel($)
  expect(await ui.find({ type: 'Text', text: / 2:00/ })).toBeDefined()
})

for (const [taskStatus, status, glyph] of [['completed', 'waiting', '✓'], ['killed', 'killed', '✗']] as const) {
  test(`a run whose end was missed is ended when Claude Code says ${taskStatus}`, async ($, on) => {
    const clock = world(on)
    let list: unknown[] = [{ id: 'a1', status: 'running', taskStatus: 'running' }]
    on('agent.list', () => ({ value: list }) as never)
    on('session.info', () => ({ value: { state: { status: 'busy' } } }) as never)
    await begin($)
    await spawn($)
    await clock.advance(30_000)
    expect(await (await row($)).find({ text: /1 agent running/ })).toBeDefined()

    // Its turn.complete never reaches the mod.
    list = [{ id: 'a1', status, taskStatus }]
    await clock.advance(10_000)
    expect(await (await row($)).find({ text: /1 agent running/ })).toBeUndefined()
    expect(await (await panel($)).find({ type: 'Text', text: glyph })).toBeDefined()
  })
}

test('an agent Claude Code does not list keeps running until the session is idle', async ($, on) => {
  const clock = world(on)
  let state = 'busy'
  on('agent.list', () => ({ value: [] }) as never)
  on('session.info', () => ({ value: { state: { status: state } } }) as never)
  await begin($)
  await spawn($)
  await clock.advance(30_000)
  expect(await (await row($)).find({ text: /1 agent running/ })).toBeDefined()
  state = 'idle'
  await clock.advance(10_000)
  expect(await (await row($)).find({ text: /1 agent running/ })).toBeUndefined()
})
