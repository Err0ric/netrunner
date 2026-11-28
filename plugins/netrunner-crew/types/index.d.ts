export type Phase = 'plan' | 'design' | 'delegate' | 'review' | 'close'

export type PlannedTask = {
  title: string
  tier: string
  after: number[]
}

export type Flow = {
  title: string
  total: number
  done: number
  running: number
  phase: Phase
  isFinished: boolean
  tasks: PlannedTask[]
}

export type AgentStatus = 'running' | 'done' | 'failed'

export type AgentRun = {
  id: string
  agentId?: string
  type: string
  description: string
  model: string
  effort?: string
  status: AgentStatus
  startedAt: number
  endedAt?: number
  contextTokens: number
  contextMax: number
  tokens: number
  costUsd: number
  steps: number
  round: number
  /** Self-reported by the worker through the `step` tool. */
  stepDone?: number
  stepTotal?: number
  stepNote?: string
}

/**
 * The crew row as drawn for another band to place: the running count, the SVG and its
 * size (desktop), and the same words as text (terminal). Null while nothing runs.
 */
export type CrewRow = { count: number; source: string; w: number; h: number; head: string; task: string }

export type Panel = {
  isCompact: boolean
  isDoneCollapsed: boolean
  autoOpenedFor: string
}

declare module 'claude-code' {
  interface PluginState {
    'netrunner-crew': {
      flow: Flow | null
      agents: AgentRun[]
      panel: Panel
      now: number
      row: CrewRow | null
    }
    // Read only: Netrunner's own values (see drawnByNetrunner).
    'netrunner': { split: boolean; waiting: unknown[] }
  }
}
