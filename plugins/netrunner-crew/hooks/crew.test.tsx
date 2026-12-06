import { expect, mock, test } from 'claude-code/testing'

const PLUGIN = 'netrunner-crew'
const band = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 4, bodyColumns: 100, scroll: { offset: 0, bodyRows: 4 }, view: {} }

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: a plain subagent shows as the compact crew row, with no panel opening`, async ($, on) => {
    mock.clock(on)
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }) as never)
    const opened: string[] = []
    on('ui.open', (_$, e) => {
      opened.push(e.id)
      return { value: { isPlaced: true } }
    })

    // Nothing running: no crew row.
    let ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await ui.find({ key: 'savvy-crew' })).toBeUndefined()

    await $.agent.spawn({ tool_use_id: 't1', prompt: 'p', description: 'Draft the release notes', subagentType: 'general-purpose', provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)

    ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    // A background agent is still running: one compact line whose button counts it and opens the panel only when pressed.
    expect(await ui.find({ key: 'savvy-crew' })).toBeDefined()
    expect((await ui.find({ key: 'savvy-agents' }))?.props.label).toBe('×1')
    if (surface === 'desktop') {
      const svg = (await ui.findAll({ type: 'Svg' })).map(el => String(el.props.source)).join('')
      expect(svg).toContain('1 agent running')
      expect(svg).toContain('Draft the release notes')
      expect(svg).toContain(' run"')
    } else {
      expect(await ui.find({ text: /1 agent running/ })).toBeDefined()
    }
    expect(opened).toEqual([])
  })
}

for (const cols of [60, 75, 100, 160] as const) {
  test(`desktop: five agents fit a ${cols}-column band beside the WAITING pill`, async ($, on) => {
    mock.clock(on)
    let n = 0
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: `a${++n}` }) as never)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    const types = ['general-purpose', 'Explore', 'savvy-flow:savvy-light', 'Plan', 'claude']
    for (let i = 0; i < 5; i++) {
      await $.agent.spawn({ tool_use_id: `t${i}`, prompt: 'p', description: i === 0 ? 'Backend: refactor the parser and add retries to the sync client for the accounts page' : `Task ${i}`, subagentType: types[i], provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)
    }
    const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'desktop', component: 'AbovePrompt', props: { ...band, bodyColumns: cols } })
    const svg = (await ui.findAll({ type: 'Svg' }))[0]
    const source = String(svg?.props.source)
    const width = Number(svg?.props.width)
    // Room for the WAITING pill and age (170px) stays free on a band about 8px a column wide.
    expect(width).toBeLessThanOrEqual(Math.max(160, cols * 8 - 60 - 170))
    expect(source).toContain('5 agents running')
    expect((await ui.find({ key: 'savvy-agents' }))?.props.label).toBe('×5')
    // Narrow bands draw 3 crabs, wide ones all 5; a long task is cut with an ellipsis, never mid-glyph.
    const crabs = source.split('class="c-').length - 1
    expect(crabs).toBe(cols * 8 - 60 - 170 >= 520 ? 5 : 3)
    if (source.includes('Backend')) expect(source.includes('accounts page') || source.includes('…')).toBe(true)
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: the crew row is published as state, and left out while Netrunner draws it`, async ($, on) => {
    mock.clock(on)
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }) as never)
    const rows: unknown[] = []
    on('state.set' as never, ((_$: unknown, e: { plugin: string; key: string; value: unknown }, next: (e: unknown) => unknown) => {
      if (e.plugin === 'netrunner-crew' && e.key === 'row') rows.push(e.value)
      return next(e)
    }) as never)

    // Netrunner's values, as it would hold them: its WAITING line is up; split is set below.
    let isSplit = false
    on('state.get' as never, ((_$: unknown, e: { plugin: string; key: string }, next: (e: unknown) => unknown) => {
      if (e.plugin === 'netrunner' && e.key === 'split') return { value: { value: isSplit, version: 1 } }
      if (e.plugin === 'netrunner' && e.key === 'waiting') return { value: { value: [{ id: 'b1', text: 'Demo timer', since: 0 }], version: 1 } }
      return next(e)
    }) as never)

    await $.agent.spawn({ tool_use_id: 't1', prompt: 'p', description: 'Write the docs', subagentType: 'general-purpose', provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)

    // Published once, with the count and the words a band beside it needs.
    const last = rows.at(-1) as { count: number; head: string; task: string; source: string } | undefined
    expect(last?.count).toBe(1)
    expect(last?.head).toBe('1 agent running')
    expect(last?.task).toBe('Write the docs')
    expect(last?.source).toContain('Write the docs')

    // Not split (an app that nests the bands): the row draws as before, for Netrunner to lift.
    let ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await ui.find({ key: 'savvy-crew' })).toBeDefined()

    // Netrunner has found the bands drawn apart: the crew's own row steps aside.
    isSplit = true
    ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await ui.find({ key: 'savvy-crew' })).toBeUndefined()
  })
}

// A finished flow's bar (a demo or an earlier /savvy-flow) used to hold the crew row's place in the
// terminal while new subagents ran. There it now steps aside; the desktop draws exactly as before.
for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: a finished flow and running subagents`, async ($, on) => {
    mock.clock(on)
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }) as never)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    const PROGRESS = 'mcp__netrunner-crew__progress'
    await $.tool.call({ tool: PROGRESS, title: 'Plugin demo', total: 3, done: 3 } as never)
    await $.tool.call({ tool: PROGRESS, finished: true } as never)

    // Nothing running: the finished bar shows, with its ✕, on both surfaces.
    let ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await ui.find({ key: 'savvy-dismiss' })).toBeDefined()

    await $.agent.spawn({ tool_use_id: 't1', prompt: 'p', description: 'Summarize the docs', subagentType: 'Explore', provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)
    ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    if (surface === 'terminal') {
      expect(await ui.find({ key: 'savvy-dismiss' })).toBeUndefined()
      expect(await ui.find({ key: 'savvy-crew' })).toBeDefined()
      expect(await ui.find({ text: /1 agent running/ })).toBeDefined()
    } else {
      expect(await ui.find({ key: 'savvy-dismiss' })).toBeDefined()
      expect(await ui.find({ key: 'savvy-crew' })).toBeUndefined()
    }
  })
}

// A background savvy worker returns from its Agent call at once. The flow the safety net made
// used to read "Tasks 0 running · 0%" while it worked, and stayed at 0% after it was done.
const AGENT_TOOL = { tool: 'Agent', tool_use_id: 'u1', description: 'Fix the parser', prompt: 'p', subagent_type: 'savvy-flow:savvy-medium', run_in_background: true }

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: a background worker with no reported flow shows as the crew row, then nothing`, async ($, on) => {
    mock.clock(on)
    on('turn.complete', () => ({ text: '' }) as never)
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }) as never)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    // The engine's Agent tool: a background launch returns at once; the worker then runs.
    on('tool.call', { tool: 'Agent' }, () => ({ result: 'launched' }) as never)
    await $.tool.call(AGENT_TOOL as never)
    await $.agent.spawn({ tool_use_id: 'u1', prompt: 'p', description: 'Fix the parser', subagentType: 'savvy-flow:savvy-medium', provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)

    let ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await ui.find({ key: 'savvy-dismiss' })).toBeUndefined()
    expect(await ui.find({ key: 'savvy-crew' })).toBeDefined()
    expect((await ui.find({ key: 'savvy-agents' }))?.props.label).toBe('×1')

    // Done: no bar is left behind at 0%.
    await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId: 'w1', reason: 'answer', agentId: 'a1' } as never)
    ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await ui.find({ key: 'savvy-dismiss' })).toBeUndefined()
    expect(await ui.find({ key: 'savvy-crew' })).toBeUndefined()
  })

  test(`${surface}: a reported flow counts background workers that are still running`, async ($, on) => {
    mock.clock(on)
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }) as never)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    // The engine's Agent tool: a background launch returns at once; the worker then runs.
    on('tool.call', { tool: 'Agent' }, () => ({ result: 'launched' }) as never)
    await $.tool.call({ tool: 'mcp__netrunner-crew__progress', title: 'Parser fixes', phase: 'delegate' } as never)
    await $.tool.call(AGENT_TOOL as never)
    await $.agent.spawn({ tool_use_id: 'u1', prompt: 'p', description: 'Fix the parser', subagentType: 'savvy-flow:savvy-medium', provider: 'engine', parentModel: 'claude-opus-5-5', background: true, fork: false } as never)

    const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: band })
    expect(await ui.find({ key: 'savvy-dismiss' })).toBeDefined()
    if (surface === 'desktop') {
      const svg = (await ui.findAll({ type: 'Svg' })).map(el => String(el.props.source)).join('')
      expect(svg).toContain('Tasks 1 running')
    } else {
      expect(await ui.find({ text: /Tasks 1 running/ })).toBeDefined()
    }
  })
}
