import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement } from 'claude-code'

import type { CacheFacts, CrewRow, Fold, WaitItem, Window } from '../types'
import {
  BG, BLUE, DIM, EMPTY, GLOW, HUE, INK, MAGENTA, MUTED, PILL_H, PILL_W, PILL_W_TIGHT, RED, TEXT, TTL_MS, WAIT, WORD, YELLOW,
  bandPx, cardSvg, chipSvg, costOf, fmtAge, fmtIdle, kindOf, leftChipSvg, pillSvg, priceOf, sweepSvg, SWEEP_H, usd, useVariant, waitChipSvg,
} from './cache-art'
import { DONE, SPINNER, VARIANT_IDS, VARIANTS, isNetrunnerPalette, shortName, skinName, variantNamed, variantOf } from './palettes'
import type { VariantId } from './palettes'
import type { CacheView } from './cache-art'
import { LINK_W, READOUT_H, READOUT_W } from './readout'
import type { ReadoutMode, ReadoutProps } from './readout'
import { liveValues, lookFor, lookModeOf, messageModeOf, sceneName, sceneSvg } from './look'

// Netrunner: a band above the prompt with pill bars for how much of each usage window
// is USED (7-day, then 5-hour; amber at 60%, red with HIGH at 85%), the prompt cache
// (WARM for an hour after the last request, then COLD with what the next message costs
// to re-cache; Show / Hide folds its card), and, while anything in the session runs,
// a WAITING line for the background work that will wake it and a sweep across the band.
// Four color variants (the `variant` option); the matching transcript skins are saved
// into the skins mod, when it is installed. Zero token cost: it reads the engine's own
// figures and draws. The usage bars are based on robonuggets/ribbon (MIT).

/** The skins mod's tool: Netrunner saves its four skins through it. */
const SKINS_TOOL = 'mcp__skins__design'
/** Bump when a variant's skin changes, so the next start saves the four again. */
const SKIN_SET = 'netrunner-skins-3'

/** The Netrunner skins the skins mod says it holds, or null when it would not say. */
const madeSkins = async ($: EngineInterface): Promise<string[] | null> => {
  const r = (await $.tool.call({ tool: SKINS_TOOL, action: 'show' } as never)) as { result?: unknown; deny?: string; isError?: boolean }
  if (!r || r.deny || r.isError) return null
  try {
    const made = (JSON.parse(String(r.result)) as { made?: unknown }).made
    return Array.isArray(made) ? made.filter((m): m is string => typeof m === 'string') : null
  } catch {
    return null
  }
}

/**
 * Saves the four Netrunner skins into the skins mod once per SKIN_SET, and switches the
 * transcript to the chosen variant's skin when that choice is new (`skin: apply`). Never
 * switches back over a skin the person picked later, until they pick another variant.
 *
 * With `check` (at session start) it first asks the skins mod which skins it holds: a
 * skins mod that lost them, or a new copy of it (switching to the one this marketplace
 * lists starts with an empty store), gets them saved again whatever the marker says, and
 * a copy holding no made skins at all gets the variant's skin applied too.
 */
export const syncSkins = async ($: EngineInterface, variant: VariantId, apply: boolean, check = false): Promise<'done' | 'missing' | 'failed'> => {
  let saved = await $.store.get('skinSet')
  let applied = await $.store.get('skinApplied')
  const call = async (input: Record<string, unknown>): Promise<boolean> => {
    const r = (await $.tool.call({ tool: SKINS_TOOL, ...input } as never)) as { deny?: string; isError?: boolean }
    return !r?.deny && !r?.isError
  }
  try {
    if (check) {
      const made = await madeSkins($)
      if (made) {
        const ours = VARIANT_IDS.filter(id => made.includes(skinName(id)))
        if (ours.length < VARIANT_IDS.length) saved = undefined
        // No made skins at all: a new copy nobody has picked a skin in yet.
        if (made.length === 0) applied = undefined
      }
    }
    if (saved !== SKIN_SET) {
      for (const id of VARIANT_IDS) {
        const v = VARIANTS[id]
        const ok = await call({ action: 'save', name: skinName(id), label: v.label, base: 'noir', palette: v.skin, spinner: SPINNER, done: DONE, apply: false })
        if (!ok) return 'failed'
      }
      await $.store.set('skinSet', SKIN_SET)
    }
    if (apply && applied !== variant) {
      if (!(await call({ action: 'apply', name: skinName(variant) }))) return 'failed'
      await $.store.set('skinApplied', variant)
    }
    return 'done'
  } catch {
    // No such tool: the skins mod is not installed (or not loaded yet).
    return 'missing'
  }
}

const CELLS = 10
const TIGHT_CELLS = 6
const WARN_AT = 60
const HIGH_AT = 85
/** Work that waits by design or ends by itself, however long it takes: never LEFT RUNNING. */
const ENDS_ITSELF = ['cron', 'subagent', 'workflow']
/**
 * How long background work counts as something the session is waiting on. Past this it is
 * more likely forgotten (a dev server, a command that never ends), so the band says LEFT
 * RUNNING, dim, and stops the sweep.
 */
const LEFT_AFTER_MS = 2 * 60 * 60 * 1000
/** Whether work in flight has gone on so long that it is probably forgotten. */
const isLeftAt = (w: WaitItem, now: number): boolean => !ENDS_ITSELF.includes(w.kind ?? '') && now - w.since >= LEFT_AFTER_MS
/** How often the band redraws, so the countdown and the warm-to-cold flip stay current. */
const TICK_MS = 30_000

const windows = atom({ plugin: 'netrunner', key: 'windows' } as const, [] as Window[])
const cache = atom({ plugin: 'netrunner', key: 'cache' } as const, null as CacheFacts | null)
const fold = atom({ plugin: 'netrunner', key: 'fold' } as const, null as Fold | null)
// Set once this band finds the app draws each mod's band on its own: netrunner-crew's row
// then never reaches it through next(e), so it draws the row netrunner-crew publishes.
const split = atom({ plugin: 'netrunner', key: 'split' } as const, false as boolean)
const CREW_ROW = { plugin: 'netrunner-crew', key: 'row' } as const

// WAITING: when a turn ends with work still in flight (a background shell, a background
// agent, a monitor, a workflow, a scheduled wake-up), the session is idle but not done.
// The engine lists that work in the Stop hook's input; the band shows it until the next
// turn starts, so "waiting" no longer looks the same as "finished".
const waiting = atom({ plugin: 'netrunner', key: 'waiting' } as const, [] as WaitItem[])
// The list as it stood when the running turn began. The turn's stop reads from it when each
// item was first seen, so an age carries over from turn to turn; and an interrupted turn,
// which has no stop, puts it back.
const held = atom({ plugin: 'netrunner', key: 'held' } as const, [] as WaitItem[])

// Whether a main-thread turn is running, from its own start and end. The band's
// `isWorking` prop says the same, but the desktop app can hand the band false for
// the whole turn, which left the sweep off there; this keeps it running.
const working = atom({ plugin: 'netrunner', key: 'working' } as const, false as boolean)
// When that turn began, for the readout beside the prompt.
const turnAt = atom({ plugin: 'netrunner', key: 'turnAt' } as const, null as number | null)

type TaskLike = { id?: string; type?: string; description?: string; command?: string; name?: string; agent_type?: string }
type CronLike = { id?: string; recurring?: boolean }

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
// Reading another mod's drawing: elements are plain { type, props, children } values.
type El = { type?: string; props?: { key?: string }; children?: unknown[] }
/**
 * netrunner-crew's crab row as it came through next(e): its root (keyed savvy-crew-wrap,
 * carrying netrunner-crew's own stamp, so its ×N button still presses) when that root
 * holds nothing but the row itself. Moved whole, never taken apart; null otherwise.
 */
const liftCrew = (below: RenderElement | null): RenderElement | null => {
  const root = below as El | null
  if (!root || root.props?.key !== 'savvy-crew-wrap') return null
  const kids = (root.children ?? []).filter(k => k !== null && k !== undefined && k !== false)
  return kids.length === 1 && (kids[0] as El).props?.key === 'savvy-crew' ? below : null
}

const taskText = (t: TaskLike): string => {
  const raw = (t.type === 'workflow' && t.name) || t.description || t.command || t.agent_type || t.type || 'background task'
  return clip(String(raw).replace(/\s+/g, ' ').trim(), 44)
}

const NAMES: Record<string, string> = { seven_day: '7D', five_hour: '5H', spend_limit: 'SPEND' }
const ORDER: Record<string, number> = { seven_day: 0, five_hour: 1 }
const COLORS: Record<string, string> = { seven_day: BLUE, five_hour: MAGENTA }

const clean = (list: readonly Window[]): Window[] =>
  list
    .map(w => ({ kind: w.kind, percentUsed: w.percentUsed, resetsAt: w.resetsAt }))
    .sort((a, b) => (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9))

/** The terminal's bar: heavy rules, lit for the share used. */
const rule = (used: number, cells: number): { on: string; off: string } => {
  const n = Math.max(0, Math.min(cells, Math.round((used / 100) * cells)))
  return { on: '━'.repeat(n), off: '━'.repeat(cells - n) }
}

const fmtReset = (iso: string | undefined, now: number): string => {
  if (!iso) return ''
  const ms = Date.parse(iso) - now
  if (Number.isNaN(ms)) return ''
  if (ms <= 0) return 'resetting'
  const mins = Math.round(ms / 60000)
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${mins % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** What the cache drawings read, or null until a request and its context size are known. */
export const viewOf = (c: CacheFacts | null, now: number): CacheView | null => {
  if (!c || c.lastAt <= 0 || c.tokens <= 0) return null
  const ttlMs = c.ttlMs ?? TTL_MS
  const leftMs = (c.expiresAt ?? c.lastAt + ttlMs) - now
  return {
    mode: leftMs <= 0 ? 'cold' : 'warm',
    idle: fmtIdle(Math.max(0, now - c.lastAt)),
    leftMin: Math.max(0, Math.min(Math.round(ttlMs / 60000), Math.ceil(leftMs / 60000))),
    ttlMin: Math.round(ttlMs / 60000),
    tokens: c.tokens,
    window: c.window,
    mine: priceOf(c.model),
  }
}

/** Claude Code's own word on the prompt cache (2.1.333 and later); nothing on older versions. */
const cacheClock = (reading: unknown): { ttlMs?: number; expiresAt?: number } => {
  const p = (reading as { promptCache?: { isWarm: boolean; expiresAt?: number; ttl: '5m' | '1h' } }).promptCache
  if (!p) return {}
  const ttlMs = p.ttl === '5m' ? 5 * 60 * 1000 : TTL_MS
  // No expiry and not warm: nothing is cached, which is cold.
  return { ttlMs, expiresAt: p.expiresAt ?? (p.isWarm ? undefined : 0) }
}

const pull = async ($: EngineInterface): Promise<void> => {
  const u = await $.session.usage()
  await update($, windows, () => clean(u.rateLimits))
}

/** Fresh context figures from the engine onto the cache facts, when it has them. */
const measure = async ($: EngineInterface, lastAt: number | null, model: string | null): Promise<void> => {
  const u = await $.session.usage()
  const m = model ?? (await $.session.model())
  await update($, cache, c => ({
    lastAt: lastAt ?? c?.lastAt ?? 0,
    tokens: u.context.tokens && u.context.tokens > 0 ? u.context.tokens : (c?.tokens ?? 0),
    window: u.context.window || c?.window || 0,
    model: m || c?.model || null,
    ...cacheClock(u),
  }))
}

/** True only when Claude Code itself says that nothing in the session runs. */
const isIdle = async ($: EngineInterface): Promise<boolean> => {
  try {
    const info = (await $.session.info()) as { state?: { status?: string } }
    return info.state?.status === 'idle'
  } catch {
    return false
  }
}

/**
 * Clears a `working` left on by a turn whose end this mod missed: a changed option or a
 * /reload-plugins during a turn reloads the mod, and an end that lands in between is never
 * heard. Claude Code 2.1.333 and later says whether the session is idle; older ones don't.
 */
const settle = async ($: EngineInterface): Promise<void> => {
  if (!(await read($, working))) return
  if (await isIdle($)) await update($, working, () => false)
}

/**
 * Saves a picked variant as the `variant` option, as the /config menu would. A changed
 * option reloads the mod, so `register` and `session.start` run again with it: the band,
 * the app's look, the network map and the transcript skin all follow from there.
 */
export const pickVariant = async ($: EngineInterface, id: VariantId): Promise<void> => {
  const rows = await $.config.list().catch(() => [])
  const key = rows.find(r => /^netrunner(@[^.]+)?\.variant$/.test(r.key))?.key ?? 'netrunner.variant'
  const r = (await $.config.set({ key, value: id }).catch((err: unknown) => ({
    deny: err instanceof Error ? err.message : String(err),
  }))) as { deny?: string }
  if (r.deny) void $.ui.toast(`Netrunner: ${shortName(id)} not saved: ${r.deny}`)
}

/**
 * Points the filetree mod's `palette` option at the variant's line, so its folders and
 * git colors follow the theme. Only when filetree is installed (its row is listed), and
 * only over an empty palette or one Netrunner wrote: a palette of the person's own stays.
 * The write reloads filetree, which redraws with it.
 */
export const syncFiletree = async ($: EngineInterface, variant: VariantId): Promise<'set' | 'same' | 'kept' | 'absent'> => {
  const rows = await $.config.list().catch(() => [])
  const row = rows.find(r => /^filetree(@[^.]+)?\.palette$/.test(r.key))
  if (!row || row.isLocked) return 'absent'
  const want = VARIANTS[variant].filetree
  const now = typeof row.value === 'string' ? row.value : ''
  if (now === want) return 'same'
  if (!isNetrunnerPalette(now)) return 'kept'
  const r = (await $.config.set({ key: row.key, value: want }).catch(() => ({ deny: 'failed' }))) as { deny?: string }
  return r.deny ? 'kept' : 'set'
}

export const register: Register = (on, options) => {
  const variant = variantOf(options.variant).id
  useVariant(variant)
  const applySkin = options.skin !== 'keep'
  const matchFiletree = options.filetree !== 'off'
  const lookMode = lookModeOf(options.look)
  const messageMode = messageModeOf(options.messages)
  const showReadout = options.readout !== 'hide'
  const scene = lookMode === 'off' ? '' : sceneSvg(variantOf(variant).look, lookMode === 'still')

  const live = liveValues(variantOf(variant).look)

  on('session.start', async ($, e, next) => {
    // The whole app's look (desktop and mobile): the variant's surfaces and the network map.
    if (lookMode !== 'off') {
      const { look, problems } = lookFor(variantOf(variant), messageMode)
      const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
      if (unpainted !== undefined) void $.ui.toast(`Netrunner: ${unpainted}`)
      // A host that can't take a look must not cost the band its start.
      try {
        await $.theme.set(look)
      } catch {
        // Claude Code before 2.1.329 takes no message style and refuses the whole look over
        // it: the colors and the map go in again without it.
        const { style: _style, ...plain } = look
        try {
          await $.theme.set(plain)
        } catch {
          /* the app keeps its own look */
        }
      }
    }
    // A session that already has a command of this name must not cost the band its start.
    await $.command
      .register({
        name: 'netrunner',
        description: 'Switch every Netrunner color at once: the band, the transcript, the file tree and the app',
        argumentHint: `[${VARIANT_IDS.join(' | ')}]`,
      })
      .catch(() => undefined)
    // The skins mod registers its tool as its own session starts: give it a moment.
    // filetree's rows are listed by then too.
    $.clock.after(1500, async () => {
      if (matchFiletree) await syncFiletree($, variant).catch(() => undefined)
      const r = await syncSkins($, variant, applySkin, true)
      if (r === 'missing' && !(await $.store.get('skinsHintShown'))) {
        await $.store.set('skinsHintShown', true)
        void $.ui.toast('Netrunner: install the skins mod to color the transcript too (see the Netrunner README).')
      }
    })
    await pull($)
    $.clock.every(TICK_MS, () => {
      void settle($).catch(() => undefined)
      $.ui.invalidate('ui.render')
    })
    return next(e)
  })

  // /netrunner <variant>: the same switch as the card's dots and /config, by name.
  on('command.run', { command: 'netrunner' }, async ($, e) => {
    const typed = String(e.args ?? '').trim()
    const names = VARIANT_IDS.map(id => `${id === variant ? '●' : '○'} ${id}`).join('\n')
    if (!typed) return { text: `Netrunner is on ${shortName(variant)}. Switch with /netrunner <name>:\n${names}` }
    const id = variantNamed(typed)
    if (!id) return { text: `Netrunner has no variant called "${clip(typed, 40)}". Pick one of these:\n${names}` }
    if (id !== variant) {
      // Saving the option reloads this mod, so it waits until this answer is out.
      $.clock.after(1, () => pickVariant($, id))
      return { text: `Switching to ${shortName(id)}.` }
    }
    // Already on it: put back the parts that were changed by hand since, a /skin above all.
    if (applySkin) {
      await $.store.set('skinApplied', '').catch(() => undefined)
      await syncSkins($, variant, true)
    }
    if (matchFiletree) await syncFiletree($, variant).catch(() => undefined)
    return { text: `Netrunner is on ${shortName(variant)}.` }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (!scene || (e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== sceneName(variantOf(variant))) {
      return next(e)
    }
    const ui = $.ui.resolve(e)
    const { Svg } = ui
    const drawing = <Svg source={scene} alt="A sparse network map with packets drifting slowly between nodes" isInteractive />
    // The map answers the pointer on a desktop that plays shaders (Claude Code 2.1.326 and
    // later). `still` holds that too.
    if (lookMode !== 'animated' || e.surface !== 'desktop' || !('Shader' in ui)) return drawing
    const { Shader } = ui
    return (
      <Shader module="./live.ts" values={live}>
        {drawing}
      </Shader>
    )
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await update($, windows, () => clean(e.rateLimits))
    }
    if (e.changed.includes('context') && e.context.tokens && e.context.tokens > 0) {
      const tokens = e.context.tokens
      await update($, cache, c => (c ? { ...c, tokens, window: e.context.window || c.window } : c))
    }
    if ((e.changed as readonly string[]).includes('promptCache')) {
      const clock = cacheClock(e)
      await update($, cache, c => (c ? { ...c, ...clock } : c))
    }
    return next(e)
  })

  // A resumed or forked session knows how long it was away and how big it is.
  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    if (e.source === 'clear' || e.source === 'compact') {
      await update($, cache, () => null)
      await update($, fold, () => null)
    } else if ((e.source === 'resume' || e.source === 'fork') && typeof e.seconds_since_last_response === 'number') {
      const now = await $.clock.now()
      const lastAt = now - e.seconds_since_last_response * 1000
      const window = (await $.session.usage()).context.window
      const model = typeof e.model === 'string' ? e.model : await $.session.model()
      const tokens = typeof e.context_tokens === 'number' ? e.context_tokens : 0
      await update($, cache, () => ({ lastAt, tokens, window, model }))
    }
    return r
  }).catch(($, e, next) => next(e)) // a band that fails to seed never holds up the session

  // The end of a main-thread turn: note what is still in flight and will wake the session.
  on('classic.Stop', async ($, e, next) => {
    const r = await next(e)
    const ev = e as unknown as { agent_id?: string; background_tasks?: TaskLike[]; session_crons?: CronLike[] }
    if (ev.agent_id) return r
    // The main thread stopped: no turn is running, whatever turn.complete said.
    await update($, working, () => false)
    const now = await $.clock.now()
    const prev = [...(await read($, waiting)), ...(await read($, held))]
    const seen = new Map(prev.map(w => [w.id, w.since]))
    const items = [
      ...(ev.background_tasks ?? []).map((t, i) => ({ id: `task-${t.id ?? i}`, text: taskText(t), kind: t.type ?? 'task' })),
      ...(ev.session_crons ?? []).map((c, i) => ({ id: `cron-${c.id ?? i}`, text: c.recurring ? 'loop (recurring)' : 'scheduled wake-up', kind: 'cron' })),
    ].map(w => ({ ...w, since: seen.get(w.id) ?? now }))
    await update($, waiting, () => items)
    await update($, held, () => [])
    return r
  }).catch(($, e, next) => next(e)) // a band that fails to read the list never holds up the stop

  // A new main-thread turn is working, not waiting: the spinner says so. The next stop refills the list.
  on('turn.start', async ($, e, next) => {
    if (!e.agentId) {
      // A turn that a finished task woke names that task: it is not in flight any more.
      const said = String((e as { text?: unknown }).text ?? '')
      const list = (await read($, waiting)).filter(w => !said.includes(w.id.replace(/^(task|cron)-/, '')))
      if (list.length > 0) await update($, held, () => list)
      await update($, waiting, () => [])
      await update($, working, () => true)
      const now = await $.clock.now()
      await update($, turnAt, () => now)
    }
    return next(e)
  })

  // Each main-thread request reads or writes the cache, so its start resets the hour.
  on('turn.step', async function* ($, e, next) {
    if (!e.agentId) {
      const now = await $.clock.now()
      await update($, cache, c => ({ lastAt: now, tokens: c?.tokens ?? 0, window: c?.window ?? 0, model: c?.model ?? null, ttlMs: c?.ttlMs }))
    }
    yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    // Cleared first, so a failing answer below cannot leave the sweep running.
    if (!e.agentId) {
      await update($, working, () => false)
      // No stop came for this turn (it was interrupted): what was in flight before it still is.
      const list = await read($, held)
      if (list.length > 0) {
        await update($, waiting, () => list)
        await update($, held, () => [])
      }
    }
    const r = await next(e)
    if (e.agentId) return r
    // Catch up on the skins when the mod was not ready at start: cheap once done.
    void syncSkins($, variant, applySkin)
    const now = await $.clock.now()
    const c = await read($, cache)
    // turn.step stamps the exact request time; when no step of this turn did, the turn's end is the floor.
    const lastAt = !c || now - c.lastAt > e.durationMs ? now : c.lastAt
    await measure($, lastAt, e.usage?.model ?? null)
    return r
  })

  // Beside the prompt: busy, waiting or idle in one fixed spot, whatever the band above
  // holds. The terminal has this place in its fullscreen layout, the desktop app in the
  // free gutter beside the message box. Work left running for hours is not waited on, so it
  // reads idle here, as the band's dim LEFT RUNNING says.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (!showReadout || e.props.maxColumns < LINK_W) return next(e)
    const { Box, Client } = $.ui.resolve(e)
    const now = await $.clock.now()
    const waits = (await read($, waiting)).filter(w => !isLeftAt(w, now))
    const heard = await read($, working)
    const busy = Boolean(e.props.isWorking) || heard
    const mode: ReadoutMode = busy ? 'busy' : waits.length > 0 ? 'waiting' : 'idle'
    // A turn whose start this mod missed has no known age: BUSY stands alone.
    const since = busy ? (heard ? await read($, turnAt) : null) : waits.length > 0 ? Math.min(...waits.map(w => w.since)) : null
    const narrow = e.props.maxColumns < READOUT_W
    const colors: ReadoutProps['colors'] = { accent: WAIT, glow: GLOW, dim: DIM, text: TEXT, muted: MUTED }
    const props: ReadoutProps & { narrow: boolean } = { mode, since, at: now, colors, narrow }
    return (
      <Box key="readout" flexDirection="column">
        <Client key="netrunner-readout" module="./beside.tsx" props={props} width={narrow ? LINK_W : READOUT_W} height={READOUT_H} />
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    // Share the band: draw the other mods' bands (netrunner-crew and any others)
    // beneath this one. Claude Code's own placeholder ({ type: 'engine' }) is
    // never nested: the desktop drops a band that nests it.
    const drawn = await Promise.resolve(next(e)).catch(() => null)
    const below: RenderElement | null =
      drawn && typeof drawn === 'object' && (drawn as { type?: string }).type !== 'engine' ? (drawn as RenderElement) : null
    // What goes beneath this band; the WAITING line may lift the crew row (netrunner-crew) out of it.
    let beneath: RenderElement | null = below

    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    const stack = (tree: RenderElement): RenderElement =>
      beneath ? (
        <Box flexDirection="column">
          {tree}
          {beneath}
        </Box>
      ) : tree
    // Svg draws on desktop, mobile and VS Code; the terminal gets the text form.
    // Ask the surface, not the table: the terminal's table still lists Svg.
    const Svg = e.surface !== 'terminal' && 'Svg' in ui ? ui.Svg : null
    // netrunner-crew's published row, drawn here when the app does not nest the bands:
    // the crabs, and apart from them ×N, which the WAITING line puts at its right edge.
    // ×N opens the agents panel through the crew's own /crew command.
    const crewRowOf = (r: CrewRow): { crabs: RenderElement; open: RenderElement } => {
      const run = () => {
        $.clock.after(1, () => $.command.run({ command: 'crew' }).catch(() => undefined))
      }
      const open = <Button key="crew-open" label={`×${r.count}`} plain onPress={run} />
      const crabs = Svg ? (
        <Box key="crew" flexDirection="row" alignItems="center" gap={1} paddingX={1}>
          <Svg key="crabs" source={r.source} alt={r.task ? `${r.head}: ${r.task}` : r.head} width={r.w} height={r.h} isInteractive />
        </Box>
      ) : (
        <Box key="crew" flexDirection="row" gap={1} paddingX={1}>
          <Text color={WAIT}>▣</Text>
          <Text bold>{r.head}</Text>
          {r.task ? <Text color={MUTED} wrap="truncate-end">· {clip(r.task, 48)}</Text> : null}
        </Box>
      )
      return { crabs, open }
    }
    const list = await read($, windows)
    const now = await $.clock.now()
    const view = viewOf(await read($, cache), now)

    const columns = e.props.bodyColumns ?? e.viewport?.columns ?? 100
    const kind = kindOf(columns)

    // Its own row, under the usage and cache, only while something is in flight.
    // Work in flight for hours is likely forgotten: it is named only when nothing newer is
    // waiting, dim and still. A scheduled wake-up waits by design, and agents and workflows
    // end by themselves, however long they take.
    const all = await read($, waiting)
    const isLeft = (w: WaitItem): boolean => isLeftAt(w, now)
    const current = all.filter(w => !isLeft(w))
    const leftOnly = current.length === 0 && all.length > 0
    const waits = [...current, ...all.filter(isLeft)]
    let waitRow = null
    // On a wide band with room to spare, WAITING and its age move up onto the usage row,
    // between the usage and the cache, and the line beneath is left to what is running.
    // About 36 columns a usage window (name, bar, percent, reset), 18 for WAITING and its
    // age, and 20 for the cache and the fold; short of that, WAITING stays on its line.
    const topFits = kind === 'wide' && list.length > 0 && columns >= 38 + 36 * list.length
    let waitTop: RenderElement | null = null
    const first = waits[0]
    if (first) {
      const oldest = Math.min(...(leftOnly ? waits : current).map(w => w.since))
      const more = waits.length - 1
      const word = leftOnly ? 'LEFT RUNNING' : 'WAITING'
      const wc = Svg ? (leftOnly ? leftChipSvg() : waitChipSvg()) : null
      const chip = wc && Svg
        ? <Svg key="wchip" source={wc.source} alt={word} width={wc.w} height={wc.h} isInteractive />
        : <Text key="wchip" backgroundColor={leftOnly ? EMPTY : WAIT} color={leftOnly ? MUTED : INK} bold>{` ● ${word} `}</Text>
      const age = <Text key="wage" color={leftOnly ? MUTED : WAIT} bold>{` · ${fmtAge(now - oldest)}`}</Text>

      // netrunner-crew draws running subagents as a crab row. While waiting, it joins
      // this line whole: WAITING and its age, then the crabs, their task and ×N, then
      // any other waiting work. The agent's task is not repeated as WAITING text.
      const crew = liftCrew(below)
      // Some apps draw each mod's band on its own, so the crew row never reaches this band
      // through next(e). netrunner-crew publishes its drawing as state; once this band has
      // seen that happen (split), it draws the row here, and the crew leaves its own row
      // out. An app that nests the bands takes the lift above, as before.
      let crewEl: RenderElement | null = crew
      // ×N on its own, at the line's right edge: only for the row drawn here. A lifted row
      // keeps its ×N inside it, moved whole so its button still presses.
      let crewOpen: RenderElement | null = null
      if (!crew && below === null) {
        const published = (await $.state.get(CREW_ROW)).value
        if (published && published.count > 0) {
          if (await read($, split)) {
            const drawn = crewRowOf(published)
            crewEl = drawn.crabs
            crewOpen = drawn.open
          } else $.clock.after(1, () => update($, split, () => true))
        }
      }
      // In a narrow band the WAITING chip, its age and the crab row keep their width, and the
      // waiting text gives way: it is cut to one line with an ellipsis, never wrapped under
      // the chip or run into the crabs' ×N.
      const fixed = (key: string, kids: RenderElement[]) => (
        <Box key={key} flexDirection="row" alignItems="center" flexShrink={0}>
          {kids}
        </Box>
      )
      // Only the text gives way: "+N more" keeps its width, so it never wraps onto two lines.
      const giving = (key: string, text: string, n: number) => (
        <Box key={key} flexDirection="row" alignItems="center" flexShrink={1} minWidth={0}>
          <Text key="wtext" color={TEXT} wrap="truncate-end">{text}</Text>
          {n > 0 ? (
            <Box key="wmore" flexShrink={0}>
              <Text color={MUTED}>{` +${n} more`}</Text>
            </Box>
          ) : null}
        </Box>
      )
      if (topFits) {
        waitTop = (
          <Box key="wlead" flexDirection="row" alignItems="center" flexShrink={0} marginRight={1}>
            {chip}
            {age}
          </Box>
        )
      }
      let line
      if (crewEl) {
        beneath = null
        const other = waits.filter(w => w.kind !== 'subagent')
        line = (
          <Box key="waiting" flexDirection="row" paddingX={1} alignItems="center">
            {waitTop ? null : fixed('wlead', [chip, age])}
            {fixed('wcrew', [crewEl])}
            {other[0] ? giving('wother', `· ${other[0].text}`, other.length - 1) : null}
            {crewOpen ? <Box key="wgrow" flexGrow={1} /> : null}
            {crewOpen ? fixed('wopen', [crewOpen]) : null}
          </Box>
        )
      } else {
        line = (
          <Box key="waiting" flexDirection="row" paddingX={1} alignItems="center">
            {waitTop ? null : fixed('wlead', [chip])}
            {giving('wother', waitTop ? first.text : ` ${first.text}`, more)}
            {waitTop ? null : fixed('wage', [age])}
          </Box>
        )
      }
      waitRow = (
        <Box key="waiting-wrap" flexDirection="column">
          {line}
        </Box>
      )
    }

    // The sweep runs across the bottom of the band whenever anything in this session is
    // running: a turn in progress, work the session is WAITING on, or subagents (the crab
    // row beneath). A scheduled wake-up is not running yet, and work LEFT RUNNING for hours
    // no longer counts, or one forgotten command would keep the light on for days.
    const crewBelow = (below as { props?: { key?: string } } | null)?.props?.key === 'savvy-crew-wrap'
    // The crew's row nested beneath this band means the app nests the bands after all, so a
    // `split` set by mistake is dropped: a draw can land between netrunner-crew updating its
    // agents and its published row, and see the row while nothing nests. An app that draws
    // the bands apart never nests the row, so this never clears a real split.
    if (crewBelow && (await read($, split))) $.clock.after(1, () => update($, split, () => false))
    // Where the bands are drawn apart, running subagents are read from the published row.
    const crewApart = (await read($, split)) && ((await $.state.get(CREW_ROW)).value?.count ?? 0) > 0
    const busy = Boolean(e.props.isWorking) || (await read($, working)) || current.some(w => w.kind !== 'cron') || crewBelow || crewApart
    // The desktop band is about 8.5 CSS px a reported column (bandPx's 12 is the card's
    // scale; measured: 89 columns, a band about 750px wide). At 8 a column the line
    // stopped short of the band's right edge. A few px too wide is cropped and unseen; much
    // wider and the light would spend part of each pass off the visible band.
    const sweepW = Math.max(160, Math.round((e.props.bodyColumns ?? e.viewport?.columns ?? 100) * 8.5))
    const sweep = busy && Svg ? (
      <Box key="wsweep" flexDirection="row">
        {/* alt is required: the desktop app drops an Svg whose alt is empty. */}
        <Svg source={sweepSvg(sweepW)} alt="Working" width={sweepW} height={SWEEP_H} isInteractive />
      </Box>
    ) : null

    if (list.length === 0 && !view) {
      return stack(
        <Box flexDirection="column" backgroundColor={BG}>
          <Box paddingX={1}>
            <Text color={MUTED}>USAGE · waiting for the first reply</Text>
          </Box>
          {waitRow}
          {sweep}
        </Box>
      )
    }

    const isWide = kind === 'wide'
    const cells = kind === 'tight' ? TIGHT_CELLS : CELLS
    const pillW = kind === 'tight' ? PILL_W_TIGHT : PILL_W

    const parts = (w: Window) => {
      const used = Math.max(0, Math.min(100, Math.round(w.percentUsed * 10) / 10))
      const name = NAMES[w.kind] ?? w.kind.toUpperCase()
      return {
        used,
        name,
        col: used >= HIGH_AT ? RED : used >= WARN_AT ? YELLOW : (COLORS[w.kind] ?? TEXT),
        high: used >= HIGH_AT,
        reset: fmtReset(w.resetsAt, now),
      }
    }

    const bar = (p: ReturnType<typeof parts>) => {
      if (Svg) {
        // isInteractive lets the pixels' CSS twinkle run.
        return [<Svg key="pill" source={pillSvg(p.used, p.col, pillW)} alt={`${p.name} ${p.used}% used`} width={pillW} height={PILL_H} isInteractive />]
      }
      const r = rule(p.used, cells)
      return [<Text key="on" color={p.col}>{r.on}</Text>, <Text key="off" color={EMPTY}>{r.off}</Text>]
    }

    // Wide: every window on one row. Narrow: each window is a block of three
    // lines (name and pill, percent used, reset time) so nothing wraps or clips.
    const wide = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="row" flexShrink={0} marginRight={3} alignItems="center">
          <Text color={MUTED} bold>{p.name} </Text>
          {bar(p)}
          <Text color={p.col} bold> {p.used}%</Text>
          <Text color={MUTED}> used</Text>
          {p.high ? <Text color={RED} bold> HIGH</Text> : null}
          {p.reset ? <Text color={MUTED}> · ↻ {p.reset}</Text> : null}
        </Box>
      )
    }

    const stacked = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="column" flexShrink={0} marginRight={3}>
          <Box flexDirection="row" alignItems="center">
            <Text color={MUTED} bold>{p.name} </Text>
            {bar(p)}
          </Box>
          <Box flexDirection="row">
            <Text color={p.col} bold>{p.used}% used</Text>
            {p.high ? <Text color={RED} bold> HIGH</Text> : null}
          </Box>
          {p.reset ? <Text color={MUTED}>↻ {p.reset}</Text> : null}
        </Box>
      )
    }

    // On one row the window names say enough; the label only heads the stacked blocks.
    const label = isWide ? null : (
      <Box key="label" flexShrink={0} marginRight={3}>
        <Text color={TEXT} bold>USAGE</Text>
      </Box>
    )
    const usage = list.length > 0
      ? list.map(isWide ? wide : stacked)
      : [<Box key="wait" flexShrink={0} marginRight={3}><Text color={MUTED}>{view ? 'no plan limits reported' : 'waiting for the first reply'}</Text></Box>]

    // Before the first reply there is no cache to show.
    if (!view) {
      return stack(
        <Box flexDirection="column" backgroundColor={BG}>
          <Box flexDirection="row" paddingX={1} alignItems="center">
            {label}
            {usage}
          </Box>
          {waitRow}
          {sweep}
        </Box>
      )
    }

    const mode = view.mode
    const cold = mode === 'cold'
    const hue = HUE[mode]
    const mine = view.mine
    const stored = await read($, fold)
    // Folding needs the card, and the card is a drawing: the terminal stays folded.
    // Always starts folded; only a click opens it, and that choice holds across warm/cold flips.
    const open = Svg !== null && (stored?.open ?? false)
    const toggle = () =>
      update($, fold, f => ({ mode, open: !(f?.open ?? false) }))

    const badge = Svg
      ? (() => {
          const c = chipSvg(mode)
          return [<Svg key="chip" source={c.source} alt={WORD[mode]} width={c.w} height={c.h} />]
        })()
      : [<Text key="chip" backgroundColor={hue} color={INK} bold>{` ${WORD[mode]} `}</Text>]

    const summary = cold
      ? [
          <Text key="idle" color={hue} bold>{` ${view.idle}`}</Text>,
          mine ? <Text key="dot" color={MUTED}> · </Text> : null,
          mine ? <Text key="cost" color={TEXT} bold>{usd(costOf(mine, mode, view.tokens, view.ttlMin))}</Text> : null,
        ]
      : [<Text key="left" color={hue} bold>{` ${view.leftMin}m`}</Text>]

    // While the card is open, one dot per variant sits just left of the fold glyph, on the
    // row that is already there: no row of its own. Each dot is its variant's accent; the
    // current one is ringed. A press saves the option and the reload repaints everything.
    // One small circle per variant, the current one ringed, no spacers between them. No
    // `label`: a desktop draws a Button's label in place of its children, so a label made
    // each dot a full variant name and pushed the fold control off the card. The desktop
    // also draws the circles in one color, so each lights in its variant's accent while
    // the pointer is over the row (the keyed `variants` Box).
    const dots = open
      ? VARIANT_IDS.map(id => (
          <Button key={`variant-${id}`} plain hover={{ color: VARIANTS[id].band.accent }} onPress={() => (id === variant ? undefined : pickVariant($, id))}>
            <Text color={VARIANTS[id].band.accent} bold={id === variant}>{id === variant ? '◉' : '•'}</Text>
          </Button>
        ))
      : []
    const button = Svg ? (
      <Box key="fold" flexDirection="row" flexShrink={0} alignItems="flex-start">
        {dots.length ? <Box key="variants" flexDirection="row" flexShrink={0} marginRight={1}>{dots}</Box> : null}
        {/* One dim glyph instead of a full button: no label, which a desktop would draw instead. */}
        <Button key="cache-fold" plain dimColor onPress={toggle}>
          {open ? '▼' : '▲'}
        </Button>
      </Box>
    ) : null
    const grow = <Box key="grow" flexGrow={1} />

    let rows
    if (kind === 'wide') {
      rows = (
        <Box key="row" flexDirection="row" paddingX={1} alignItems="center">
          {label}
          {usage}
          {waitTop}
          {grow}
          {open ? null : (
            <Box key="inline" flexDirection="row" flexShrink={0} marginRight={1} alignItems="center">
              {badge}
              {summary}
            </Box>
          )}
          {button}
        </Box>
      )
    } else if (kind === 'stacked') {
      // The cache becomes a third stacked block, the same shape as 7D and 5H.
      rows = (
        <Box key="row" flexDirection="row" paddingX={1}>
          {label}
          {usage}
          {grow}
          {open ? null : (
            <Box key="block" flexDirection="column" flexShrink={0} marginRight={1}>
              <Box flexDirection="row" alignItems="center">{badge}</Box>
              <Text color={hue} bold>{cold ? `${view.idle} idle` : `${view.leftMin}m left`}</Text>
              {mine ? (
                <Box flexDirection="row">
                  <Text color={TEXT} bold>{usd(costOf(mine, mode, view.tokens, view.ttlMin))}</Text>
                  <Text color={MUTED}> next</Text>
                </Box>
              ) : null}
            </Box>
          )}
          {button}
        </Box>
      )
    } else {
      // Narrow: the cache gets its own row under the usage blocks.
      rows = [
        <Box key="row" flexDirection="row" paddingX={1}>
          {label}
          {usage}
        </Box>,
        <Box key="cache" flexDirection="row" paddingX={1} alignItems="center">
          {badge}
          {summary}
          {grow}
          {button}
        </Box>,
      ]
    }

    let card = null
    if (open && Svg) {
      const c = cardSvg(view, kind, bandPx(columns))
      card = (
        <Box key="card" flexDirection="row">
          <Svg source={c.source} alt={c.alt} width={c.w} height={c.h} />
        </Box>
      )
    }

    return stack(
      <Box flexDirection="column" backgroundColor={BG}>
        {rows}
        {card}
        {waitRow}
        {sweep}
      </Box>
    )
  })
}
