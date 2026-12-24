// The readout beside the prompt, as plain values: a link between two nodes over one word
// and its age. Shared by the hook that asks for it and the module that draws it.

export type ReadoutMode = 'busy' | 'waiting' | 'idle'
export type ReadoutColors = { accent: string; glow: string; dim: string; text: string; muted: string }
/**
 * `since`: when the turn or the oldest waiting work began, clock milliseconds; null while idle.
 * `at`: when this was asked for. It changes with every redraw, so a still readout's age moves on.
 */
export type ReadoutProps = { mode: ReadoutMode; since: number | null; at: number; colors: ReadoutColors }

/** `WAITING 59m`, the widest it gets. The cell keeps this width in every state, so the prompt never shifts. */
export const READOUT_W = 11
export const READOUT_H = 2
/** The link alone, for a window with no room for the word. */
export const LINK_W = 7
/** The packet moves one cell a step. */
export const STEP_MS = 400

export const WORDS: Record<ReadoutMode, string> = { busy: 'BUSY', waiting: 'WAITING', idle: 'IDLE' }

/** An age in at most three characters: 42s (busy only), 59m, 23h, 9d. */
export const shortAge = (ms: number, withSeconds: boolean): string => {
  const s = Math.floor(Math.max(0, ms) / 1000)
  if (s < 60) return withSeconds ? `${s}s` : '<1m'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h` : `${Math.min(99, Math.floor(h / 24))}d`
}

export type Cell = { t: string; c: string }

/**
 * The link: a packet travelling between the nodes while busy, a dotted line held open while
 * something is waited on, two bare nodes when idle. `step` counts the packet's moves.
 */
export const linkCells = (mode: ReadoutMode, step: number, c: ReadoutColors): Cell[] => {
  const last = LINK_W - 1
  if (mode === 'idle') return [{ t: '○', c: c.muted }, { t: ' '.repeat(LINK_W - 2), c: c.muted }, { t: '○', c: c.muted }]
  if (mode === 'waiting') return [{ t: '●', c: c.accent }, { t: '┄'.repeat(LINK_W - 2), c: c.dim }, { t: '○', c: c.accent }]
  const at = ((step % LINK_W) + LINK_W) % LINK_W
  return Array.from({ length: LINK_W }, (_, i) =>
    i === at ? { t: '●', c: c.glow } : { t: i === 0 || i === last ? '○' : '─', c: i < at ? c.accent : c.dim })
}
