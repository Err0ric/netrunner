# skins (included in Netrunner)

This is a copy of [skins](https://github.com/hellosverre/claude-skins) by hellosverre, MIT licensed (see [LICENSE](LICENSE)), taken at commit [`a4cdb19`](https://github.com/hellosverre/claude-skins/tree/a4cdb19de27e08f985e4842d43cd19ccda60ffea), version 0.5.16 (here `0.5.16-netrunner.1`). It is part of this repository so that installing Netrunner fetches no code from anyone else's repository. Its code was read for security before it was included.

For how to use it (`/skin`, themes, settings), see the [upstream README](https://github.com/hellosverre/claude-skins/blob/a4cdb19de27e08f985e4842d43cd19ccda60ffea/README.md).

## What differs from upstream

- **No update check and no star ask.** Upstream fetches its own `plugin.json` from GitHub once a day to offer updates and asks for a GitHub star after three days. This copy is updated through the Netrunner marketplace, so both are switched off in `hooks/register.tsx` (search for "Netrunner's copy"). That was its only network request. Its test in `tests/rows.test.tsx` now checks that a session start fetches nothing and shows neither toast, and the version reads `0.5.16-netrunner.1` so existing installs pick up this copy.
- **Left out:** the upstream repository's `docs/` (images and previews), `bench/`, `scripts/` (including the build script for `hooks/vendor/mermaid-ascii.js`), `.github/`, `ROADMAP.md` and its own `marketplace.json`. Nothing at runtime uses them.

Everything else is byte for byte the upstream commit.

## Updating

Pick a newer upstream commit, read its diff (above all `hooks/register.tsx`, `hooks/vendor/` and anything calling `$.http`, `$.process` or `$.fs`), copy the same files over, put back the changes above, then run `claude plugin test plugins/skins` and the Netrunner tests.

## Install

```
/plugin install skins --marketplace Err0ric/netrunner
```

Or from a shell: `claude plugin marketplace add Err0ric/netrunner`, then `claude plugin install skins@netrunner`. Installing `netrunner` brings it too.
