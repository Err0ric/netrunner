import { expect, mock, test } from 'claude-code/testing'

const PLUGIN = 'netrunner'
const NOW = 1_800_000_000_000
const band = (cols: number) => ({ hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: cols, scroll: { offset: 0, bodyRows: 6 }, view: {} })
const stop = (extra: Record<string, unknown>) => ({ hook_event_name: 'Stop', session_id: 's1', transcript_path: '/tmp/t.jsonl', cwd: '/repo', stop_hook_active: false, ...extra })
const ROW = { count: 2, source: '<svg xmlns="http://www.w3.org/2000/svg"><text>2 agents running</text></svg>', w: 300, h: 22, head: '2 agents running', task: 'Write the docs' }

type Node = { type?: string; props?: { key?: string }; children?: unknown[] }
const keysOf = (n: unknown): string[] => ((n as Node)?.children ?? []).map(c => String((c as Node)?.props?.key ?? (c as Node)?.type ?? ''))
const holds = (n: unknown, key: string): boolean =>
  (n as Node)?.props?.key === key || ((n as Node)?.children ?? []).some(c => holds(c, key))

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const engine = async ($: any, on: any, surface: string, crew = false) => {
  on('classic.Stop' as never, (() => ({})) as never)
  on('classic.SessionStart' as never, (() => ({})) as never)
  on('session.start' as never, (async () => ({ cwd: '/repo' })) as never)
  on('session.usage' as never, (() => ({ value: { rateLimits: [
    { kind: 'seven_day', percentUsed: 12 },
    { kind: 'five_hour', percentUsed: 42 },
  ], context: { tokens: 48_000, window: 200_000 } } })) as never)
  on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)
  if (crew) {
    on('state.get' as never, ((_$: unknown, e: { plugin: string; key: string }, next: (e: unknown) => unknown) =>
      e.plugin === 'netrunner-crew' && e.key === 'row' ? { value: { value: ROW, version: 1 } } : next(e)) as never)
  }
  await $.classic.SessionStart({ hook_event_name: 'SessionStart', session_id: 's1', transcript_path: '/tmp/t.jsonl', cwd: '/repo', source: 'resume', seconds_since_last_response: 120, context_tokens: 48_000, model: 'claude-opus-5-5' })
  await $.session.start({ source: 'startup', cwd: '/repo', surface, isInteractive: true })
}

for (const surface of ['terminal', 'desktop'] as const) {
  for (const cols of [140, 80]) {
    test(`${surface} @${cols}: usage on the left, the cache at the right edge`, async ($, on) => {
      mock.clock(on, { now: NOW })
      await engine($, on, surface)
      const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band(cols) })
      const keys = keysOf(await ui.find({ key: 'row' }))
      // 7D, then 5H, then the spacer, then the cache, then (desktop) the fold button.
      const g = keys.indexOf('grow')
      expect(g).toBeGreaterThan(keys.indexOf('w-1'))
      expect(keys.indexOf('w-0')).toBeLessThan(keys.indexOf('w-1'))
      const cache = keys.findIndex(k => k === 'inline' || k === 'block')
      expect(cache).toBe(g + 1)
      if (surface === 'desktop') expect(keys[keys.length - 1]).toBe('fold')
      else expect(keys[keys.length - 1]).toBe(keys[cache])
    })
  }

  const running = (crabs: boolean) => stop({
    background_tasks: [
      { id: 'b1', type: 'shell', status: 'running', description: 'Demo timer' },
      { id: 'b2', type: 'shell', status: 'running', description: 'Run backend lint' },
      { id: 'b3', type: 'shell', status: 'running', description: 'Run the test suite' },
      ...(crabs ? [{ id: 'a1', type: 'subagent', status: 'running', description: 'Write the docs' }] : []),
    ],
  })
  const drawn = async ($: any, on: any, cols: number, crabs: boolean) => {
    const clock = mock.clock(on, { now: NOW })
    await engine($, on, surface, crabs)
    await $.classic.Stop(running(crabs))
    await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band(cols) })
    await clock.advance(5)
    return $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band(cols) })
  }

  test(`${surface}: on a wide band, WAITING and its age move up between the usage and the cache`, async ($, on) => {
    const ui = await drawn($, on, 140, true)
    const top = keysOf(await ui.find({ key: 'row' }))
    expect(top.indexOf('wlead')).toBe(top.indexOf('w-1') + 1)
    expect(top.indexOf('grow')).toBe(top.indexOf('wlead') + 1)
    expect(String((await ui.find({ key: 'wlead' }) as unknown as { text?: string })?.text ?? '')).toContain('<1m')
    // The line beneath is left to what is running: the crabs, the other work, then ×N at the edge.
    const line = await ui.find({ key: 'waiting' })
    expect(keysOf(line)).toEqual(['wcrew', 'wother', 'wgrow', 'wopen'])
    expect(holds(await ui.find({ key: 'crew' }), 'crew-open')).toBe(false)
    expect((await ui.find({ key: 'crew-open' }))?.props.label).toBe('×2')
  })

  test(`${surface}: on a wide band without crabs, the line beneath holds only the waiting work`, async ($, on) => {
    const ui = await drawn($, on, 140, false)
    expect(keysOf(await ui.find({ key: 'row' }))).toContain('wlead')
    expect(keysOf(await ui.find({ key: 'waiting' }))).toEqual(['wother'])
  })

  test(`${surface}: short of room on the usage row, WAITING stays on its own line`, async ($, on) => {
    // Two usage windows need about 110 columns with WAITING beside them.
    const ui = await drawn($, on, 90, true)
    expect(keysOf(await ui.find({ key: 'row' }))).not.toContain('wlead')
    expect(keysOf(await ui.find({ key: 'waiting' }))).toEqual(['wlead', 'wcrew', 'wother', 'wgrow', 'wopen'])
  })

  test(`${surface}: "+N more" keeps its width, so only the waiting text is cut`, async ($, on) => {
    const ui = await drawn($, on, 140, false)
    const other = (await ui.find({ key: 'wother' })) as unknown as { text?: string; children?: { props?: { key?: string; flexShrink?: number; wrap?: string } }[] }
    expect(other.children?.[0]?.props?.wrap).toBe('truncate-end')
    expect(other.children?.[1]?.props?.key).toBe('wmore')
    expect(other.children?.[1]?.props?.flexShrink).toBe(0)
    expect(other.text ?? '').toContain('+2 more')
  })
}
