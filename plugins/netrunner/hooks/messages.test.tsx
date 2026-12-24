import type { ThemeSetArgs } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { VARIANTS, VARIANT_IDS } from './palettes'

const start = { source: 'startup', cwd: '/repo', surface: 'desktop', isInteractive: true }

/** Takes every look, or refuses one that carries a `style`, as Claude Code before 2.1.329 does. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const engine = (on: any, takesStyle = true) => {
  const looks: ThemeSetArgs[] = []
  on('session.usage' as never, (() => ({ value: { rateLimits: [], context: { tokens: 0, window: 0 } } })) as never)
  on('session.model' as never, (() => ({ value: 'claude-opus-5-5' })) as never)
  on('session.start' as never, (async () => ({ cwd: '/repo' })) as never)
  on('theme.set' as never, ((_$: unknown, e: ThemeSetArgs) => {
    if (!takesStyle && 'style' in e) throw new Error('theme.set does not know the attribute "style"')
    looks.push(e)
    return { value: { isDrawn: true } }
  }) as never)
  mock.store(on)
  return looks
}

const lum = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => {
  const [hi = 0, lo = 0] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

type Bubble = { backgroundColor: string; color: string; fill?: { gradient: { stops: string[] } } }
const bubbleOf = (id: (typeof VARIANT_IDS)[number]): Bubble => VARIANTS[id].messages.UserMessage as unknown as Bubble

for (const id of VARIANT_IDS) {
  test(`${id}: messages take the variant's bubble and font`, { options: { variant: id } }, async ($, on) => {
    mock.clock(on)
    const looks = engine(on)
    await $.session.start(start as never)
    expect(looks.length).toBe(1)
    expect(looks[0]?.style).toEqual(VARIANTS[id].messages)
    // One call carries the whole theme: a second would drop the colors and the map.
    expect(typeof looks[0]?.colors).toBe('object')
    expect(looks[0]?.backdrop).toBeDefined()
  })
}

test('no two variants share a bubble, and every bubble reads', () => {
  expect(new Set(VARIANT_IDS.map(id => JSON.stringify(bubbleOf(id)))).size).toBe(VARIANT_IDS.length)
  for (const id of VARIANT_IDS) {
    const b = bubbleOf(id)
    for (const under of [b.backgroundColor, ...(b.fill?.gradient.stops ?? [])]) {
      expect([id, under, contrast(b.color, under) >= 4.5]).toEqual([id, under, true])
    }
  }
})

test('only text on a solid fill is colored: over the map the app would not draw the rest', () => {
  for (const id of VARIANT_IDS) {
    const { Text, Heading, AssistantMessage } = VARIANTS[id].messages
    for (const rule of [Text, Heading, AssistantMessage]) expect(JSON.stringify(rule ?? {})).not.toContain('color')
  }
})

test("app: messages keep the app's own look", { options: { messages: 'app' } }, async ($, on) => {
  mock.clock(on)
  const looks = engine(on)
  await $.session.start(start as never)
  expect(looks.length).toBe(1)
  expect(looks[0]?.style).toBeUndefined()
  expect(looks[0]?.backdrop).toBeDefined()
})

test('a Claude Code that takes no message style still gets the colors and the map', { options: { variant: 'red-team' } }, async ($, on) => {
  mock.clock(on)
  const looks = engine(on, false)
  await $.session.start(start as never)
  expect(looks.length).toBe(1)
  expect(looks[0]?.style).toBeUndefined()
  expect((looks[0]?.backdrop as { scene?: string } | undefined)?.scene).toBe('netrunner-red-team')
})
