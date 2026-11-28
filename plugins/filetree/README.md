# filetree (included in Netrunner)

This is a copy of [claude-code-filetree](https://github.com/data-goblin/claude-code-filetree) by Kurt Buhler (data-goblin), MIT licensed (see [LICENSE](LICENSE) and [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md)), taken at commit [`56de6f0`](https://github.com/data-goblin/claude-code-filetree/tree/56de6f0684653a4e2f165ce9229ff54290a3417d), version 0.9.0. It is part of this repository so that installing Netrunner fetches no code from anyone else's repository. Its code was read for security before it was included: it makes no network requests.

For how to use it (`/filetree`, keys, settings), see the [upstream README](https://github.com/data-goblin/claude-code-filetree/blob/56de6f0684653a4e2f165ce9229ff54290a3417d/README.md) and its [docs](https://github.com/data-goblin/claude-code-filetree/tree/56de6f0684653a4e2f165ce9229ff54290a3417d/docs).

## What differs from upstream

- **Nothing in the code.** Everything here is byte for byte the upstream commit.
- **Left out:** the upstream repository's `docs/` and `media/` (text, GIFs, screenshots and videos), `scripts/`, `.github/`, `.githooks/`, `AGENTS.md`, `.oxlintrc.json` and its own `marketplace.json`. Nothing at runtime uses them.

## Two defaults worth knowing

- **Open with** (`open`) is empty by default: a double-click or Enter opens the file in your system's default app, as a file manager does. In a repository you don't trust, set it to `preview` so files show in the pane instead.
- **Follow work** (`work`) is on by default: when Claude keeps working in another git repository for a few minutes, the session moves there with `/cd` (which still asks before entering an untrusted folder). Set it to `off` to keep the session where you put it.

## Updating

Pick a newer upstream commit, read its diff (above all anything calling `$.process`, `$.fs`, `$.config` or `$.http`, and `hooks/open.ts`, `hooks/work.ts`, `hooks/guard.ts`), copy the same files over, then run `claude plugin test plugins/filetree` and the Netrunner tests.
