import { expect, mock, test } from 'claude-code/testing'

const PLUGIN = 'netrunner'
const band = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 120, scroll: { offset: 0, bodyRows: 6 }, view: {} }
const stop = (extra: Record<string, unknown>) => ({ hook_event_name: 'Stop', session_id: 's1', transcript_path: '/tmp/t.jsonl', cwd: '/repo', stop_hook_active: false, ...extra })

// netrunner-crew's published row (its `row` state), as it writes it when agents change.
const ROW = {
  count: 2,
  source: '<svg xmlns="http://www.w3.org/2000/svg"><text>2 agents running · Write the docs</text></svg>',
  w: 300,
  h: 22,
  head: '2 agents running',
  task: 'Write the docs',
}

type Node = { props?: { key?: string }; children?: unknown[] }
const holds = (n: unknown, key: string): boolean =>
  (n as Node)?.props?.key === key || ((n as Node)?.children ?? []).some(c => holds(c, key))

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: where the app draws each band apart, the published crew row joins the WAITING line`, async ($, on) => {
    on('classic.Stop' as never, (() => ({})) as never)
    const clock = mock.clock(on, { now: 1_800_000_000_000 })
    on('session.usage' as never, (() => ({ value: { rateLimits: [], context: { tokens: 0, window: 0 } } })) as never)
    on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)
    // No mod's band nests beneath this one: next(e) is the engine's own placeholder.
    // The crew's row is there only as its published state.
    on('state.get' as never, ((_$: unknown, e: { plugin: string; key: string }, next: (e: unknown) => unknown) =>
      e.plugin === 'netrunner-crew' && e.key === 'row' ? { value: { value: ROW, version: 1 } } : next(e)) as never)

    await (($ as unknown as { classic: { Stop: (e: unknown) => Promise<unknown> } }).classic.Stop)(stop({
      background_tasks: [
        { id: 'b1', type: 'shell', status: 'running', description: 'Demo timer' },
        { id: 'a1', type: 'subagent', status: 'running', description: 'Write the docs' },
      ],
    }))

    // First draw: the band finds nothing nested, so it does not draw the crew yet; it notes
    // that the bands are drawn apart (the crew reads that and leaves its own row out).
    const first = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await first.find({ key: 'crew' })).toBeUndefined()
    await clock.advance(5)

    // From then on the crew row sits inside the WAITING line, with its ×N.
    const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    const line = (await ui.find({ key: 'waiting' })) as unknown as { text?: string } | undefined
    expect(line).toBeDefined()
    expect(holds(line, 'crew')).toBe(true)
    expect((await ui.find({ key: 'crew-open' }))?.props.label).toBe('×2')
    // The other waiting work still shows after the crabs; the agent's task is not repeated as WAITING text.
    expect(line?.text ?? '').toContain('Demo timer')
    if (surface === 'terminal') expect((line?.text ?? '').split('Write the docs').length - 1).toBe(1)
  })

  test(`${surface}: a split set by mistake clears once the crew row nests beneath the band`, async ($, on) => {
    on('classic.Stop' as never, (() => ({})) as never)
    const clock = mock.clock(on, { now: 1_800_000_000_000 })
    on('session.usage' as never, (() => ({ value: { rateLimits: [], context: { tokens: 0, window: 0 } } })) as never)
    on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)
    on('state.get' as never, ((_$: unknown, e: { plugin: string; key: string }, next: (e: unknown) => unknown) =>
      e.plugin === 'netrunner-crew' && e.key === 'row' ? { value: { value: ROW, version: 1 } } : next(e)) as never)
    // The crew's nested row, as it reaches this band through next(e) on an app that nests.
    const crewRow = {
      type: 'Box',
      props: { key: 'savvy-crew-wrap', flexDirection: 'column' },
      children: [{ type: 'Box', props: { key: 'savvy-crew', flexDirection: 'row' }, children: [{ type: 'Text', children: ['2 agents running'] }] }],
    }
    let nest = false
    on('ui.render' as never, { component: 'AbovePrompt', plugin: '*' } as never,
      ((_$: unknown, e: unknown, next: (e: unknown) => unknown) => (nest ? crewRow : next(e))) as never)
    const mount = () => $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })

    await (($ as unknown as { classic: { Stop: (e: unknown) => Promise<unknown> } }).classic.Stop)(stop({
      background_tasks: [
        { id: 'b1', type: 'shell', status: 'running', description: 'Demo timer' },
        { id: 'a1', type: 'subagent', status: 'running', description: 'Write the docs' },
      ],
    }))

    // A draw that sees the published row with nothing nested sets split...
    await mount()
    await clock.advance(5)
    expect(await (await mount()).find({ key: 'crew' })).toBeDefined()
    // ...then the crew row nests beneath the band: this app nests after all, so split is dropped.
    nest = true
    await mount()
    await clock.advance(5)
    // With split gone, a lone draw that sees the published row again does not draw it.
    nest = false
    expect(await (await mount()).find({ key: 'crew' })).toBeUndefined()
  })

  test(`${surface}: with nothing running in the crew, no crew row is drawn`, async ($, on) => {
    on('classic.Stop' as never, (() => ({})) as never)
    const clock = mock.clock(on, { now: 1_800_000_000_000 })
    on('session.usage' as never, (() => ({ value: { rateLimits: [], context: { tokens: 0, window: 0 } } })) as never)
    on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)

    await (($ as unknown as { classic: { Stop: (e: unknown) => Promise<unknown> } }).classic.Stop)(stop({
      background_tasks: [{ id: 'b1', type: 'shell', status: 'running', description: 'Demo timer' }],
    }))
    const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    await clock.advance(5)
    expect(await ui.find({ key: 'crew' })).toBeUndefined()
    const again = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await again.find({ key: 'crew' })).toBeUndefined()
  })
}
