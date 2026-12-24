import type { EngineInterface } from 'claude-code'

// Saving a plugin's option from a mod. A terminal session lists every plugin's options in
// `$.config`, and that is the way in. A session an app starts (the desktop app) lists none
// until its plugins are reloaded, seen with Claude Code 2.1.340 to 2.1.358, and
// `$.config.set` refuses a row it doesn't list. There the option goes through
// `claude plugin configure`, which writes the same saved setting; every open session reads
// the change and reloads the mod with it.

/** A plugin's option as it stands: its `$.config` key when the session lists it, else the plugin's installed id. */
export type Spot = { value: unknown; isLocked: boolean } & ({ key: string; id?: undefined } | { id: string; key?: undefined })

/** Where `plugin`'s option `field` lives, or null when the plugin isn't installed and on. */
export async function spotOf($: EngineInterface, plugin: string, field: string): Promise<Spot | null> {
  const rows = await $.config.list().catch(() => [])
  const row = rows.find(r => r.key === `${plugin}.${field}` || (r.key.startsWith(`${plugin}@`) && r.key.endsWith(`.${field}`)))
  if (row) return { key: row.key, value: row.value, isLocked: row.isLocked }
  try {
    const { enabledPlugins, pluginConfigs } = (await $.settings.read()) as {
      enabledPlugins?: Record<string, unknown>
      pluginConfigs?: Record<string, { options?: Record<string, unknown> }>
    }
    const id = Object.keys(enabledPlugins ?? {}).find(name => name.startsWith(`${plugin}@`) && enabledPlugins?.[name])
    return id ? { id, value: pluginConfigs?.[id]?.options?.[field], isLocked: false } : null
  } catch {
    return null
  }
}

/** Saves the option; resolves with nothing once saved, or with why not. */
export async function saveAt($: EngineInterface, spot: Spot | null, field: string, value: string): Promise<string | undefined> {
  if (spot?.key !== undefined) {
    try {
      return ((await $.config.set({ key: spot.key, value })) as { deny?: string }).deny
    } catch (err) {
      return err instanceof Error ? err.message : String(err)
    }
  }
  const byHand = 'type /reload-plugins, then try again'
  if (!spot) return byHand
  const argv = ['plugin', 'configure', spot.id, '--values-stdin']
  const init = { stdin: JSON.stringify({ [field]: value }), timeoutMs: 20_000 }
  if (await ran($, ['claude', ...argv], init)) return undefined
  // Someone with the desktop app alone has no `claude` on the PATH: the one running this session.
  const own = await ownClaude($)
  if (own && (await ran($, [own, ...argv], init))) return undefined
  return byHand
}

async function ran($: EngineInterface, argv: string[], init: { stdin: string; timeoutMs: number }): Promise<boolean> {
  try {
    return (await $.process.run(argv, init)).exitCode === 0
  } catch {
    return false
  }
}

/** The file this session's own Claude Code runs from, or null when the system won't say. */
async function ownClaude($: EngineInterface): Promise<string | null> {
  try {
    const pid = (await $.process.hookEnv()).CLAUDE_PID ?? ''
    if (!/^\d+$/.test(pid)) return null
    const windows = (await $.env.get('OS')) === 'Windows_NT'
    const { exitCode, stdout } = await $.process.run(
      windows
        ? ['powershell', '-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${pid}).Path`]
        : ['sh', '-c', 'readlink "/proc/$1/exe" 2>/dev/null || ps -o comm= -p "$1"', 'sh', pid],
      { timeoutMs: 10_000 },
    )
    const path = stdout.trim()
    return exitCode === 0 && /[\\/]claude[^\\/]*$/i.test(path) ? path : null
  } catch {
    return null
  }
}
