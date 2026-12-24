import { expect, mock, test } from 'claude-code/testing'

import { VARIANTS } from './palettes'

// A session an app starts: `$.config` lists the app's own rows and no plugin's.
type Run = { argv: string[]; stdin: unknown }

const world = (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on: any,
  { settings = {}, own = '/Applications/Some App/claude', works = () => true, os }: { settings?: Record<string, unknown>; own?: string; works?: (claude: string) => boolean; os?: string } = {},
) => {
  const runs: Run[] = []
  const writes: string[] = []
  const toasts: string[] = []
  const asked: string[] = []
  mock.store(on)
  on('session.usage' as never, (() => ({ value: { rateLimits: [], context: { tokens: 0, window: 0 } } })) as never)
  on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)
  on('session.start' as never, (async () => ({ cwd: '/repo' })) as never)
  on('config.list' as never, (() => ({
    value: [{ key: 'verbose', label: 'Verbose output', kind: 'boolean', value: false, provider: { plugin: 'engine', tier: 'core' }, isLocked: false }],
  })) as never)
  on('config.set' as never, ((_$: unknown, e: { key: string }) => {
    writes.push(e.key)
    throw new Error(`no /config row with key ${e.key}`)
  }) as never)
  on('settings.read' as never, (() => ({ value: settings })) as never)
  on('env.get' as never, ((_$: unknown, e: { name: string }) => ({ value: e.name === 'OS' ? os : undefined })) as never)
  on('process.hookEnv' as never, (() => ({ value: { CLAUDE_PID: '4242' } })) as never)
  on('process.run' as never, ((_$: unknown, e: { argv: string[]; init?: { stdin?: string } }) => {
    // Asked which file process 4242 runs from.
    if (!e.argv.includes('configure')) {
      asked.push(e.argv[0] ?? '')
      return { value: { exitCode: 0, stdout: `${own}\n`, stderr: '' } }
    }
    runs.push({ argv: e.argv, stdin: JSON.parse(e.init?.stdin ?? 'null') })
    return { value: { exitCode: works(e.argv[0] ?? '') ? 0 : 1, stdout: '', stderr: '' } }
  }) as never)
  on('ui.toast' as never, ((_$: unknown, e: { text: string }) => {
    toasts.push(e.text)
    return { value: undefined }
  }) as never)
  return { runs, writes, toasts, asked }
}

const both = { enabledPlugins: { 'netrunner@netrunner': true, 'filetree@netrunner': true } }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pick = async ($: any, clock: { advance: (ms: number) => Promise<unknown> }) => {
  await $.command.run({ command: 'netrunner', args: 'red-team' })
  await clock.advance(10)
}

test("an app's session, whose /config lists no plugin: the variant is saved through Claude Code itself", async ($, on) => {
  const clock = mock.clock(on)
  const { runs, writes, toasts } = world(on, { settings: both })
  await pick($, clock)
  expect(runs).toEqual([{ argv: ['claude', 'plugin', 'configure', 'netrunner@netrunner', '--values-stdin'], stdin: { variant: 'red-team' } }])
  expect(writes).toEqual([])
  expect(toasts).toEqual([])
})

test("without a claude on the PATH, the session's own is used", async ($, on) => {
  const clock = mock.clock(on)
  const { runs, toasts, asked } = world(on, { settings: both, works: claude => claude !== 'claude' })
  await pick($, clock)
  expect(runs.map(r => r.argv[0])).toEqual(['claude', '/Applications/Some App/claude'])
  expect(asked).toEqual(['sh'])
  expect(toasts).toEqual([])
})

test('on Windows too', async ($, on) => {
  const clock = mock.clock(on)
  const own = 'C:\\Users\\me\\AppData\\claude.exe'
  const { runs, asked } = world(on, { settings: both, own, os: 'Windows_NT', works: claude => claude !== 'claude' })
  await pick($, clock)
  expect(runs.map(r => r.argv[0])).toEqual(['claude', own])
  expect(asked).toEqual(['powershell'])
})

test('a program that is not Claude Code is never started', async ($, on) => {
  const clock = mock.clock(on)
  const { runs } = world(on, { settings: both, own: '/usr/bin/node', works: () => false })
  await pick($, clock)
  expect(runs.map(r => r.argv[0])).toEqual(['claude'])
})

test('when nothing can save it, the message says what to type', async ($, on) => {
  const clock = mock.clock(on)
  const { toasts } = world(on, { settings: both, works: () => false })
  await pick($, clock)
  expect(toasts.join()).toContain('Red Team not saved: type /reload-plugins, then try again')
})

test("the file tree's palette is saved the same way, and a person's own stays", { options: { variant: 'zero-day' } }, async ($, on) => {
  const clock = mock.clock(on)
  const { runs } = world(on, { settings: both })
  await $.session.start({ source: 'startup', cwd: '/repo', surface: null, isInteractive: false } as never)
  await clock.advance(2000)
  expect(runs).toEqual([{ argv: ['claude', 'plugin', 'configure', 'filetree@netrunner', '--values-stdin'], stdin: { palette: VARIANTS['zero-day'].filetree } }])
})

for (const [name, settings] of Object.entries({
  "a palette of the person's own": { ...both, pluginConfigs: { 'filetree@netrunner': { options: { palette: 'accent=#123456' } } } },
  'the palette already there': { ...both, pluginConfigs: { 'filetree@netrunner': { options: { palette: VARIANTS['packet-trace'].filetree } } } },
  'filetree switched off': { enabledPlugins: { 'netrunner@netrunner': true, 'filetree@netrunner': false } },
})) {
  test(`nothing is saved over ${name}`, async ($, on) => {
    const clock = mock.clock(on)
    const { runs } = world(on, { settings })
    await $.session.start({ source: 'startup', cwd: '/repo', surface: null, isInteractive: false } as never)
    await clock.advance(2000)
    expect(runs).toEqual([])
  })
}
