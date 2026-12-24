const lines = []
let busy = false
async function flush($) {
  const dir = (await $.env.get('E2E_OUT')) || '/tmp/e2e'
  if (busy) return
  busy = true
  try { await $.fs.write(dir + '/dotprobe.log', lines.join('\n') + '\n') } catch {}
  busy = false
}
const note = ($, name, e) => { lines.push(`${new Date().toISOString().slice(11, 23)} ${name} ${JSON.stringify(e)}`); void flush($) }
const rows = async $ => (await $.config.list().catch(err => [{ key: String(err) }])).filter(r => /netrunner|filetree.*palette|^Error/.test(r.key)).map(({ key, value, kind, isLocked, options }) => ({ key, value, kind, isLocked, options }))
export function register(on) {
  on('process.run', async ($, e, next) => { try { const r = await next(e); note($, 'process.run', { argv: e.argv, r }); return r } catch (err) { note($, 'process.run threw', { argv: e.argv, err: String(err) }); throw err } })
  on('ui.toast', ($, e, next) => { note($, 'toast', e); return next(e) })
  on('session.start', async ($, e, next) => { const r = await next(e); note($, 'start', { exe: await $.env.get('CLAUDE_CODE_EXECPATH'), surface: e.surface, isInteractive: e.isInteractive }); $.clock.every(5000, async () => { const all = await $.config.list().catch(err => String(err)); note($, 'rows', { count: all.length, err: typeof all === 'string' ? all : undefined, mine: Array.isArray(all) ? all.filter(r => /netrunner|palette/.test(r.key)).map(r => r.key + '=' + String(r.value).slice(0, 14)) : null }) }); return r })
  on('config.set', async ($, e, next) => { try { const r = await next(e); note($, 'config.set', { e, r }); return r } catch (err) { note($, 'config.set threw', { e, err: String(err) }); throw err } })
  on('ui.press', async ($, e, next) => { try { const r = await next(e); note($, 'ui.press', { element: e.element, r }); return r } catch (err) { note($, 'ui.press threw', { element: e.element, err: String(err) }); throw err } })
}
