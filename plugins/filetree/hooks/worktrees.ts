// Activity in another git worktree of the tree's repository shows in the tree.
//
// A session rooted at /code/app often edits in a worktree of the same repository,
// such as /code/app-b or /code/app/.claude/worktrees/agent-1. Those paths sit
// outside the tree (or in a hidden folder of it), so their shimmer never showed.
// Here a path in any worktree maps to the same relative path in the worktree the
// tree is rooted in: /code/app-b/src/x.ts lights /code/app/src/x.ts. A file that
// exists only in the other worktree lights its nearest folder that exists here.
//
// Netrunner addition, not in upstream filetree. Everything here falls back to the
// paths it was given: no repository, a single worktree, or any error changes nothing.

import type { EngineInterface } from 'claude-code'
import { git } from './gitstate'
import { get } from './store'
import { dirname, inside, isAbsolute, join, posix, relative } from './tree'
import { exists } from './util'

const TTL_MS = 15_000
const MAX_WORKTREES = 128
const MAX_ELSEWHERE = 3

let cache: { root: string; at: number; list: string[] } | null = null

/** The worktree paths in `git worktree list --porcelain` output. */
export function parseWorktrees(porcelain: string): string[] {
  return porcelain
    .split('\n')
    .filter(line => line.startsWith('worktree '))
    .map(line => posix(line.slice('worktree '.length).trim().replace(/\\/g, '/')))
    .filter(p => p !== '' && isAbsolute(p))
}

/** The innermost worktree holding `path`, so a worktree nested in another wins. */
export function worktreeOf(list: string[], path: string): string | undefined {
  let best: string | undefined
  for (const w of list) if (inside(w, path) && (best === undefined || w.length > best.length)) best = w
  return best
}

/**
 * Where `path` shows in a tree rooted at `root`, when it lies in another worktree
 * of the same repository: the same relative path in the root's own worktree.
 * Null when it is in the root's worktree already, in none, or maps outside the root.
 */
export function mapToTree(path: string, root: string, list: string[]): string | null {
  if (list.length < 2) return null
  const p = posix(path)
  const home = worktreeOf(list, root)
  const from = worktreeOf(list, p)
  if (home === undefined || from === undefined || from === home) return null
  const rel = relative(from, p)
  const mapped = rel ? join(home, rel) : home
  return inside(root, mapped) ? mapped : null
}

/** The repository's worktrees, as seen from the tree's root, for a few seconds at a time. */
export async function worktreesOf($: EngineInterface, root: string): Promise<string[]> {
  const now = await $.clock.now()
  if (cache && cache.root === root && now - cache.at < TTL_MS) return cache.list
  let list: string[] = []
  try {
    const run = await git($, root, ['worktree', 'list', '--porcelain'], 3_000)
    if (run.exitCode === 0) list = parseWorktrees(run.stdout).slice(0, MAX_WORKTREES)
  } catch {
    list = []
  }
  cache = { root, at: now, list }
  return list
}

/** Forget the cached list, as a test or a new root needs. */
export function forgetWorktrees(): void {
  cache = null
}

async function nearestHere($: EngineInterface, path: string, root: string): Promise<string> {
  let p = path
  while (p !== root && inside(root, p) && !(await exists($, p))) p = dirname(p)
  return inside(root, p) ? p : root
}

/**
 * `paths` with each one in another worktree replaced by where it shows in the tree
 * (its nearest existing folder when the file is not here). The rest stay as given.
 */
export async function intoTree($: EngineInterface, paths: string[]): Promise<string[]> {
  if (paths.length === 0) return paths
  try {
    const t = await get($)
    if (!t.root || !t.top) return paths
    const list = await worktreesOf($, t.root)
    if (list.length < 2) return paths
    const out: string[] = []
    for (const p of paths) {
      const mapped = mapToTree(p, t.root, list)
      out.push(mapped === null ? p : await nearestHere($, mapped, t.root))
    }
    return [...new Set(out)]
  } catch {
    return paths
  }
}

/**
 * The other worktrees a shell command worked in, judged by its working folder and
 * the paths it names: at most a few, never the tree's own.
 */
export async function worktreesNamed($: EngineInterface, places: string[]): Promise<string[]> {
  if (places.length === 0) return []
  try {
    const t = await get($)
    if (!t.root || !t.top) return []
    const list = await worktreesOf($, t.root)
    if (list.length < 2) return []
    const home = worktreeOf(list, t.root)
    const out = new Set<string>()
    for (const place of places) {
      const w = worktreeOf(list, posix(place))
      if (w !== undefined && w !== home) out.add(w)
      if (out.size >= MAX_ELSEWHERE) break
    }
    return [...out]
  } catch {
    return []
  }
}
