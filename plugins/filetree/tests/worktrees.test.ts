// Netrunner: the pure path mapping behind worktree activity in the tree.
import { expect, test } from 'claude-code/testing'

import { mapToTree, parseWorktrees, worktreeOf } from '../hooks/worktrees'

const list = ['/code/app', '/code/app-b', '/code/app/.claude/worktrees/agent-1']

test('parseWorktrees reads the porcelain list, bare and detached entries included', async () => {
  const out = 'worktree /code/app\nHEAD abc\nbranch refs/heads/main\n\nworktree /code/app-b\nHEAD def\ndetached\n\nworktree /code/bare.git\nbare\n'
  expect(parseWorktrees(out)).toEqual(['/code/app', '/code/app-b', '/code/bare.git'])
  expect(parseWorktrees('')).toEqual([])
})

test('worktreeOf picks the innermost worktree, so a nested one wins', async () => {
  expect(worktreeOf(list, '/code/app/src/x.ts')).toBe('/code/app')
  expect(worktreeOf(list, '/code/app/.claude/worktrees/agent-1/src/x.ts')).toBe('/code/app/.claude/worktrees/agent-1')
  expect(worktreeOf(list, '/code/app-b/src/x.ts')).toBe('/code/app-b')
  expect(worktreeOf(list, '/code/app-bb/src/x.ts')).toBeUndefined()
})

test('mapToTree moves a path in another worktree onto the tree, and leaves the rest', async () => {
  expect(mapToTree('/code/app-b/src/x.ts', '/code/app', list)).toBe('/code/app/src/x.ts')
  expect(mapToTree('/code/app/.claude/worktrees/agent-1/src/x.ts', '/code/app', list)).toBe('/code/app/src/x.ts')
  expect(mapToTree('/code/app-b', '/code/app', list)).toBe('/code/app')
  // Already in the tree's own worktree, or in no worktree: nothing to map.
  expect(mapToTree('/code/app/src/x.ts', '/code/app', list)).toBeNull()
  expect(mapToTree('/elsewhere/x.ts', '/code/app', list)).toBeNull()
  // A single worktree maps nothing.
  expect(mapToTree('/code/app-b/src/x.ts', '/code/app', ['/code/app'])).toBeNull()
})

test('mapToTree works from a tree rooted in a worktree or in a subfolder', async () => {
  // Rooted in the sibling: the main checkout maps onto it.
  expect(mapToTree('/code/app/src/x.ts', '/code/app-b', list)).toBe('/code/app-b/src/x.ts')
  // Rooted in a subfolder: a path that lands inside it maps, one outside it does not.
  expect(mapToTree('/code/app-b/web/x.ts', '/code/app/web', list)).toBe('/code/app/web/x.ts')
  expect(mapToTree('/code/app-b/api/x.ts', '/code/app/web', list)).toBeNull()
})
