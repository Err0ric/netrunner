const lines = []
let busy = false
async function flush($) {
  if (busy) return
  busy = true
  try { await $.fs.write('/tmp/e2e/dotprobe.log', lines.join('\n') + '\n') } catch {}
  busy = false
}
const note = ($, name, e) => { lines.push(`${new Date().toISOString().slice(11, 23)} ${name} ${JSON.stringify(e)}`); void flush($) }
const rows = async $ => (await $.config.list().catch(err => [{ key: String(err) }])).filter(r => /netrunner|filetree.*palette|^Error/.test(r.key)).map(({ key, value, kind, isLocked, options }) => ({ key, value, kind, isLocked, options }))
export function register(on) {
  on('session.start', async ($, e, next) => { const r = await next(e); $.clock.after(3000, async () => note($, 'rows', await rows($))); return r })
  on('config.set', async ($, e, next) => { try { const r = await next(e); note($, 'config.set', { e, r }); return r } catch (err) { note($, 'config.set threw', { e, err: String(err) }); throw err } })
  on('ui.press', async ($, e, next) => { try { const r = await next(e); note($, 'ui.press', { element: e.element, r }); return r } catch (err) { note($, 'ui.press threw', { element: e.element, err: String(err) }); throw err } })
}
