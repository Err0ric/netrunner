/** One usage window: which one, how much is used (0 to 100), when it resets. */
export type Window = { kind: string; percentUsed: number; resetsAt?: string }

/**
 * The prompt cache as the band last saw it: when the main thread last sent a
 * request (clock milliseconds), how much context the next request re-sends,
 * the model's context window, and the model. `ttlMs` and `expiresAt` are Claude Code's own
 * figures, on versions that report them; `expiresAt` is absent from a request's start until
 * the next reading.
 */
export type CacheFacts = { lastAt: number; tokens: number; window: number; model: string | null; ttlMs?: number; expiresAt?: number }

/** Whether the cache card is open, remembered only for the state it was set in. */
export type Fold = { mode: 'warm' | 'cold'; open: boolean }

/** Background work in flight when the main thread last stopped, with when each was first seen. */
/** `kind`: the task's type ('shell', 'subagent', 'monitor', 'workflow', 'cron'); absent in lists saved before it existed. */
export type WaitItem = { id: string; text: string; since: number; kind?: string }

/** netrunner-crew's published crab row (its `row` state): the count, the SVG and its size, and the words. */
export type CrewRow = { count: number; source: string; w: number; h: number; head: string; task: string }

declare module 'claude-code' {
  interface PluginState {
    'netrunner': { windows: Window[]; cache: CacheFacts | null; fold: Fold | null; waiting: WaitItem[]; held: WaitItem[]; working: boolean; turnAt: number | null; split: boolean }
    // Read only: netrunner-crew's published row.
    'netrunner-crew': { row: CrewRow | null }
  }
}
