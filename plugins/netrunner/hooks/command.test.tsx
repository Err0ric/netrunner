import { expect, mock, test } from 'claude-code/testing'

import { VARIANT_IDS, skinName, variantNamed } from './palettes'

const SKINS = 'mcp__skins__design'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const engine = (on: any, current = 'packet-trace') => {
  const writes: string[] = []
  const skins: string[] = []
  const store = new Map<string, unknown>()
  on('store.get' as never, ((_$: unknown, e: { key: string }) => ({ value: store.get(e.key) })) as never)
  on('store.set' as never, ((_$: unknown, e: { key: string; value: unknown }) => {
    store.set(e.key, e.value)
    return { value: undefined }
  }) as never)
  on('config.list' as never, (() => ({
    value: [{ key: 'netrunner.variant', label: 'Color variant', kind: 'choice', value: current, options: [...VARIANT_IDS], provider: { plugin: 'netrunner', tier: 'user' }, isLocked: false }],
  })) as never)
  on('config.set' as never, ((_$: unknown, e: { key: string; value: unknown }) => {
    writes.push(`${e.key}=${String(e.value)}`)
    return { value: e.value }
  }) as never)
  on('tool.call' as never, { tool: SKINS } as never, ((_$: unknown, e: { action?: string; name?: string }) => {
    if (e.action === 'apply') skins.push(String(e.name))
    return { result: 'ok' }
  }) as never)
  return { writes, skins, store }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = async ($: any, args: string): Promise<string> => String((await $.command.run({ command: 'netrunner', args })).text)

test('names are read in any spelling that fits one variant', () => {
  for (const id of VARIANT_IDS) expect(variantNamed(id)).toBe(id)
  expect(variantNamed('Red Team')).toBe('red-team')
  expect(variantNamed('REDTEAM')).toBe('red-team')
  expect(variantNamed('netrunner-black-ice')).toBe('black-ice')
  expect(variantNamed('Netrunner: Cold Boot')).toBe('cold-boot')
  expect(variantNamed('zero')).toBe('zero-day')
  expect(variantNamed('')).toBe(null)
  expect(variantNamed('blue')).toBe(null)
})

test('/netrunner <name> saves the variant, which everything else follows', async ($, on) => {
  const clock = mock.clock(on)
  const { writes } = engine(on)
  expect(await run($, 'red team')).toContain('Red Team')
  await clock.advance(10)
  expect(writes).toEqual(['netrunner.variant=red-team'])
})

test('/netrunner alone lists the five and marks the current one', { options: { variant: 'cold-boot' } }, async ($, on) => {
  const clock = mock.clock(on)
  const { writes } = engine(on, 'cold-boot')
  const text = await run($, '')
  for (const id of VARIANT_IDS) expect(text).toContain(id)
  expect(text).toContain('● cold-boot')
  expect(text).toContain('○ red-team')
  await clock.advance(10)
  expect(writes).toEqual([])
})

test('a name it does not know changes nothing and lists the five', async ($, on) => {
  const clock = mock.clock(on)
  const { writes } = engine(on)
  const text = await run($, 'vaporwave')
  expect(text).toContain('vaporwave')
  expect(text).toContain('black-ice')
  await clock.advance(10)
  expect(writes).toEqual([])
})

test('naming the current variant puts back a skin changed by hand', { options: { variant: 'black-ice' } }, async ($, on) => {
  const clock = mock.clock(on)
  const { writes, skins, store } = engine(on, 'black-ice')
  store.set('skinApplied', 'black-ice')
  await run($, 'black-ice')
  await clock.advance(10)
  expect(writes).toEqual([])
  expect(skins).toEqual([skinName('black-ice')])
})

test('keep: naming the current variant leaves the skin alone', { options: { variant: 'black-ice', skin: 'keep' } }, async ($, on) => {
  mock.clock(on)
  const { skins } = engine(on, 'black-ice')
  await run($, 'black-ice')
  expect(skins).toEqual([])
})
