const lines = []
let busy = false
export function register(on) {
  const flush = async $ => {
    if (busy) return
    busy = true
    try { await $.fs.write('/tmp/e2e/probe.log', lines.join('\n') + '\n') } catch (err) { lines.push('write failed ' + err) }
    busy = false
  }
  const note = ($, name, e) => {
    let s
    try { s = JSON.stringify(e, (k, v) => (typeof v === 'string' && v.length > 160 ? v.slice(0, 160) + '~' : v)) } catch { s = '?' }
    lines.push(`${new Date().toISOString().slice(11, 23)} ${name} ${String(s).slice(0, 1500)}`)
    void flush($)
  }
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    note($, 'session.start', e)
    $.clock.every(4000, async () => {
      const list = await $.agent.list().catch(err => String(err))
      const info = await $.session.info().catch(err => String(err))
      const usage = await $.session.usage().catch(err => String(err))
      note($, 'poll', { list, state: info && info.state, usage })
    })
    return r
  })
  on('turn.start', ($, e, next) => { note($, 'turn.start', { ...e, text: undefined }); return next(e) })
  on('turn.complete', ($, e, next) => { note($, 'turn.complete', e); return next(e) })
  on('session.state', ($, e, next) => { note($, 'session.state', e); return next(e) })
  on('session.measure', ($, e, next) => { note($, 'session.measure', e); return next(e) })
  on('agent.spawn', async ($, e, next) => { const r = await next(e); note($, 'agent.spawn', { e, r }); return r })
  on('classic.Stop', ($, e, next) => { note($, 'classic.Stop', { agent_id: e.agent_id, bg: e.background_tasks, crons: e.session_crons }); return next(e) })
  on('classic.SubagentStop', ($, e, next) => { note($, 'classic.SubagentStop', { agent_id: e.agent_id, bg: e.background_tasks, crons: e.session_crons }); return next(e) })
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const below = await next(e)
    note($, 'AbovePrompt', { isWorking: e.props.isWorking, cols: e.props.bodyColumns, surface: e.surface, below: below && below.type, key: below && below.props && below.props.key })
    return below
  })
}
