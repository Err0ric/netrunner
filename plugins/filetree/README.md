# filetree (included in Netrunner)

This is a copy of [claude-code-filetree](https://github.com/data-goblin/claude-code-filetree) by Kurt Buhler (data-goblin), MIT licensed (see [LICENSE](LICENSE) and [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md)), taken at commit [`a952fb2`](https://github.com/data-goblin/claude-code-filetree/tree/a952fb21c30c0a14e0355f984a9fa2004910a72f), version 0.14.0. It is part of this repository so that installing Netrunner fetches no code from anyone else's repository. Its code was read for security before it was included: it makes no network requests.

For how to use it (`/filetree`, keys, settings), see the [upstream README](https://github.com/data-goblin/claude-code-filetree/blob/a952fb21c30c0a14e0355f984a9fa2004910a72f/README.md) and its [docs](https://github.com/data-goblin/claude-code-filetree/tree/a952fb21c30c0a14e0355f984a9fa2004910a72f/docs).

## What differs from upstream

- **Worktree activity (added here).** Upstream shimmers only files inside the tree's root folder, so a session rooted at `~/code/app` that edits in another git worktree of the same repository (`~/code/app-b`, or a subagent's `~/code/app/.claude/worktrees/agent-…`) showed nothing. Here activity in any worktree of the repository lights the same file in the tree: a read or edit of `~/code/app-b/src/x.ts` shimmers `src/x.ts`, and a file that exists only in the other worktree shimmers its nearest folder. A shell command that writes in another worktree has that worktree scanned for changed files, the same scan filetree runs on its own folder. It is all in [`hooks/worktrees.ts`](hooks/worktrees.ts), with three small hook-ups in `hooks/activity.ts`, `hooks/gitstate.ts` (`Job.places`) and `hooks/register.tsx`, and tests at the end of `tests/surfaces.test.tsx` and in `tests/worktrees.test.ts` (the test world's `worktrees` field is in `tests/world.ts`). Outside a git repository, with a single worktree, or on any error, filetree behaves exactly as upstream. Upstream 0.14.0 treats worktrees of one repository as one repository when it decides whether to follow Claude's work, but still shimmers only files under the tree's root, so this addition is still needed. Version `0.14.0-netrunner.1`, so existing installs pick it up on update.
- **Everything else** is byte for byte the upstream commit.
- **Left out:** the upstream repository's `docs/` and `media/` (text, GIFs, screenshots and videos), `scripts/`, `.github/`, `.githooks/`, `AGENTS.md`, `REVIEW.md`, `.oxlintrc.json` and its own `marketplace.json`. Nothing at runtime uses them.

## Needs Claude Code 2.1.347 or later

Upstream 0.14.0 uses engine calls (`$.vcs`, `$.session.info`, `$.fs.rename`) that older versions lack. Its file icons come from Material Icon Theme (MIT), whose license is in [`third-party/material-icon-theme/LICENSE`](third-party/material-icon-theme/LICENSE).

## Two defaults worth knowing

- **Open with** (`open`) is empty by default: a double-click or Enter opens the file in your system's default app, as a file manager does. In a repository you don't trust, set it to `preview` so files show in the pane instead.
- **Follow work** (`work`) is on by default: when Claude keeps working in another git repository for a few minutes, the session moves there with `/cd` (which still asks before entering an untrusted folder). Set it to `off` to keep the session where you put it.

## Updating

Pick a newer upstream commit, read its diff (above all anything calling `$.process`, `$.fs`, `$.config` or `$.http`, and `hooks/open.ts`, `hooks/work.ts`, `hooks/guard.ts`), copy the same files over, keep the worktree addition above (re-apply it if upstream changed those files), then run `claude plugin test plugins/filetree` and the Netrunner tests.

## Install

```
/plugin install filetree --marketplace Err0ric/netrunner
```

Or from a shell: `claude plugin marketplace add Err0ric/netrunner`, then `claude plugin install filetree@netrunner`. Installing `netrunner` brings it too.
