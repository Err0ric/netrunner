import { expect, mock, test } from 'claude-code/testing'

// Work in flight across turns and hours: its age, an interrupted turn, and what stops the light.

const PLUGIN = 'netrunner'
const NOW = 1_800_000_000_000
const MIN = 60_000
const HOUR = 60 * MIN
const band = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 120, scroll: { offset: 0, bodyRows: 6 }, view: {} }
const stop = (background_tasks: unknown[], session_crons: unknown[] = []) => ({ hook_event_name: 'Stop', session_id: 's1', transcript_path: '/tmp/t.jsonl', cwd: '/repo', stop_hook_active: false, background_tasks, session_crons })
const shell = (id: string, description: string) => ({ id, type: 'shell', status: 'running', description, command: 'sleep 100000' })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any
const world = (on: Any, extra: Record<string, unknown> = {}) => {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on)
  on('classic.Stop', () => ({}))
  on('classic.SessionStart', () => ({}))
  on('session.start', () => ({ cwd: '/repo' }))
  on('session.measure', (_$: Any, e: Any) => ({ changed: e.changed }))
  on('turn.start', () => ({ turnId: 't1' }))
  on('turn.complete', () => ({ text: '' }))
  on('session.usage', () => ({ value: { rateLimits: [{ kind: 'seven_day', percentUsed: 12 }], context: { tokens: 0, window: 0 }, ...extra } }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  return clock
}
const draw = async ($: Any, surface: string) => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
  const text = JSON.stringify(await ui.drawn())
  return { text, isSweeping: text.includes('@keyframes sw') }
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: work forgotten for hours reads LEFT RUNNING and stops the light`, async ($: Any, on: Any) => {
    const clock = world(on)
    await $.classic.Stop(stop([shell('b1', 'Dev server')]))
    let now = await draw($, surface)
    expect(now.text).toContain('WAITING')
    if (surface === 'desktop') expect(now.isSweeping).toBe(true)

    await clock.advance(119 * MIN)
    now = await draw($, surface)
    expect(now.text).toContain('WAITING')
    expect(now.text).toContain('1h 59m')

    await clock.advance(21 * HOUR)
    now = await draw($, surface)
    expect(now.text).toContain('LEFT RUNNING')
    expect(now.text).not.toContain('WAITING')
    expect(now.text).toContain('Dev server')
    expect(now.text).toContain('22h 59m')
    expect(now.isSweeping).toBe(false)

    // Something new to wait on takes the line, with its own age; the old work is counted.
    await $.turn.start({ text: 'go', turnId: 't2' })
    await $.classic.Stop(stop([shell('b1', 'Dev server'), shell('b2', 'Run the tests')]))
    await $.turn.complete({ turnId: 't2', reason: 'answer', answer: '', durationMs: 1, isAborted: false })
    now = await draw($, surface)
    expect(now.text).not.toContain('LEFT RUNNING')
    expect(now.text).toContain('Run the tests')
    expect(now.text).toContain('+1 more')
    expect(now.text).toContain('<1m')
    if (surface === 'desktop') expect(now.isSweeping).toBe(true)
  })

  test(`${surface}: the age counts from when the work was first seen, across turns`, async ($: Any, on: Any) => {
    const clock = world(on)
    await $.classic.Stop(stop([shell('b1', 'Merge queue')]))
    await clock.advance(20 * MIN)
    await $.turn.start({ text: 'how long?', turnId: 't2' })
    await clock.advance(MIN)
    await $.classic.Stop(stop([shell('b1', 'Merge queue')]))
    await $.turn.complete({ turnId: 't2', reason: 'answer', answer: '', durationMs: MIN, isAborted: false })
    expect((await draw($, surface)).text).toContain(' · 21m')
  })

  test(`${surface}: an interrupted turn puts the WAITING line back`, async ($: Any, on: Any) => {
    const clock = world(on)
    await $.classic.Stop(stop([shell('b1', 'Run the tests')]))
    await clock.advance(5 * MIN)
    await $.turn.start({ text: 'and', turnId: 't2' })
    expect((await draw($, surface)).text).not.toContain('Run the tests')
    // Esc: the turn completes with no stop.
    await $.turn.complete({ turnId: 't2', reason: 'aborted', answer: '', durationMs: 10, isAborted: true })
    const now = await draw($, surface)
    expect(now.text).toContain('Run the tests')
    expect(now.text).toContain(' · 5m')
  })
}

test('an interrupted turn that a finished task had woken does not bring that task back', async ($: Any, on: Any) => {
  world(on)
  await $.classic.Stop(stop([shell('b1', 'Run the tests')]))
  await $.turn.start({ text: '<task-notification><task-id>b1</task-id></task-notification>', turnId: 't2' })
  await $.turn.complete({ turnId: 't2', reason: 'aborted', answer: '', durationMs: 10, isAborted: true })
  expect((await draw($, 'terminal')).text).not.toContain('Run the tests')
})

test('desktop: a scheduled wake-up shows as WAITING without the light', async ($: Any, on: Any) => {
  const clock = world(on)
  await $.classic.Stop(stop([], [{ id: 'c1', schedule: '0 9 * * *', recurring: false, prompt: 'check' }]))
  await clock.advance(5 * HOUR)
  const now = await draw($, 'desktop')
  expect(now.text).toContain('WAITING')
  expect(now.text).toContain('scheduled wake-up')
  expect(now.isSweeping).toBe(false)
})

test('desktop: a turn whose end was missed stops the light once Claude Code says it is idle', async ($: Any, on: Any) => {
  const clock = world(on)
  let status = 'busy'
  on('session.info', () => ({ value: { state: { status } } }))
  on('theme.set', () => ({ value: { isDrawn: true } }))
  await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await clock.advance(MIN)
  expect((await draw($, 'desktop')).isSweeping).toBe(true)
  status = 'idle'
  await clock.advance(MIN)
  expect((await draw($, 'desktop')).isSweeping).toBe(false)
})

const resume = { hook_event_name: 'SessionStart', session_id: 's1', transcript_path: '/tmp/t.jsonl', cwd: '/repo', source: 'resume', seconds_since_last_response: 120, context_tokens: 100_000, model: 'claude-opus-5-6' }

test('the cache follows the lifetime Claude Code reports: five minutes, not always an hour', async ($: Any, on: Any) => {
  const clock = world(on)
  await $.classic.SessionStart(resume)
  // Unreported, it is the subscription's hour.
  expect((await draw($, 'terminal')).text).toContain(' 58m')

  await $.session.measure({ context: { window: 1_000_000 }, rateLimits: [], promptCache: { isWarm: true, expiresAt: NOW + 3 * MIN, ttl: '5m' }, changed: ['promptCache'] })
  let now = await draw($, 'terminal')
  expect(now.text).toContain('WARM')
  expect(now.text).toContain(' 3m')

  await clock.advance(4 * MIN)
  now = await draw($, 'terminal')
  expect(now.text).toContain('COLD')
  // 100K tokens written at the 5-minute rate: 0.1 × $4 × 1.25.
  expect(now.text).toContain('$0.50')
})
