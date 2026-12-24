# Netrunner: a cyber theme for Claude Code

**Netrunner is a dark cyber theme for Claude Code** (the Claude desktop app's Code tab and the `claude` terminal) on **Windows, macOS and Linux**. It adds an animated network-map background, a status band above the prompt, hacker crabs for your subagents, a WAITING line that shows when a session is still working, and five color variants.

![Netrunner in the Claude desktop app, cycling through Packet Trace, Zero Day, Cold Boot, Black ICE and Red Team](docs/netrunner-hero.svg)

## Color variants

| Variant | Look |
| --- | --- |
| **Packet Trace** (default) | Graphite, phosphor teal, violet highlights |
| **Zero Day** | Terminal green on near-black, magenta highlights |
| **Cold Boot** | Steel, ice cyan, periwinkle highlights |
| **Black ICE** | Black and white; color only for errors, warnings and success |
| **Red Team** | Red-black, deep crimson, ember highlights |

Switch with `/netrunner <name>`, for example `/netrunner red-team`. It changes everything at once: the band, the transcript, the file tree and, in the desktop app, the whole window. `/netrunner` alone lists the five. The dots on the open cache card in the desktop app and the `variant` option (see Settings) do the same.

## What you get

- **App look and background**: in the desktop app, the variant colors the whole window and draws a sparse network map behind the conversation, with packets drifting along its links. It moves slowly and stays in the corners, away from the text. Links and nodes lighten faintly near your pointer, and a click on the empty background sends a ping. It all holds still if your system asks for reduced motion or you set `look` to `still`.
- **Message bubbles and fonts**: in the desktop app each variant draws your messages in a bubble of its own, and the conversation in its own font: code for Zero Day, a serif for Black ICE. Set `messages` to `app` to keep the app's own.
- **Title bar**: a session you open in its own desktop window gets a faint tint of the variant's accent on its title bar. The window's own **Window options** button overrides it.
- **Status band**: your 7-day and 5-hour usage (amber at 60%, red at 85%) and the prompt cache: **WARM** with the minutes it has left, then **COLD** with what the next message costs to re-cache. It lasts an hour on a subscription and five minutes on API billing or usage credits; the band shows whichever Claude Code reports. **▲** opens a card with the details and the variant dots.
- **WAITING line**: when a turn ends with work still running (a background command or agent, a monitor, a workflow or a scheduled wake-up), the band says what the session is waiting on and for how long. A command or monitor still going after two hours turns into a dim **LEFT RUNNING** instead, since it is probably forgotten.
- **Status beside the prompt**: **BUSY**, **WAITING** or **IDLE** and for how long, always in the same spot at the prompt's right. A terminal has room for it in the fullscreen layout (`/tui fullscreen`), the desktop app when the window is wide enough. Set `readout` to `hide` to turn it off.
- **Sweep**: a light runs along the band while anything in the session is running. A scheduled wake-up or work left running for hours doesn't keep it on.
- **Hacker crabs**: running subagents show as walking crabs with a count and their task. `×N` or `/crew` opens the agents panel.
- **Transcript skins**: five matching skins that color tool rows by kind, with spinner words like *Hacking the mainframe* and *Blaming DNS*, then *Pwned* or *Rooted* when done.
- **Zero tokens**: everything is drawn from figures Claude Code already has. Nothing calls the model.

## Install

From a shell:

```
claude plugin marketplace add Err0ric/netrunner
claude plugin install netrunner@netrunner
```

Or in a `claude` terminal session: `/plugin install netrunner --marketplace Err0ric/netrunner`, answer `y` to add the marketplace, then pick the user scope.

In the Claude desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `Err0ric/netrunner`, then **Add plugin** for `netrunner`.

One install brings everything: `netrunner-crew` (the crabs), [skins](https://github.com/hellosverre/claude-skins) (the transcript skins) and [filetree](https://github.com/data-goblin/claude-code-filetree) (a file tree in matching colors). All four live in this repository, so nothing is fetched from anywhere else. skins and filetree are MIT-licensed copies, reviewed before they were included: see [plugins/skins](plugins/skins/README.md) and [plugins/filetree](plugins/filetree/README.md).

The file tree gives each file type its own colored icon in the desktop app, and the folder button beside its search box takes a path and goes there, in the app and the terminal. It needs Claude Code 2.1.347 or later.

In a terminal, filetree's sidebar needs the fullscreen layout (`/tui fullscreen`, at least 110 columns); the desktop app docks it by itself. `/filetree` opens or closes it.

### Already have skins or filetree?

If you installed them from their own repositories, swap them for the copies here so you don't end up with two of each. Uninstalling resets their settings, so note any filetree options you changed in `/config` first.

```
claude plugin uninstall skins@hellosverre-mods
claude plugin uninstall filetree@claude-code-filetree
claude plugin install skins@netrunner
claude plugin install filetree@netrunner
```

Then run `/reload-plugins` or start a new session.

## Update

```
claude plugin marketplace update netrunner
claude plugin update netrunner@netrunner
claude plugin update netrunner-crew@netrunner
claude plugin update skins@netrunner
claude plugin update filetree@netrunner
```

Then run `/reload-plugins` in an open session, or start a new one. If `claude plugin list` shows a plugin missing, install it by name (for example `claude plugin install skins@netrunner`).

## Settings

In a terminal session, open `/config` and find **Netrunner**:

| Option | Values | Default |
| --- | --- | --- |
| `variant` | `packet-trace`, `zero-day`, `cold-boot`, `black-ice`, `red-team` | `packet-trace` |
| `look` | `animated`: the variant's colors and the moving map. `still`: the same map, held still. `off`: keep the app's own colors and background | `animated` |
| `messages` | `variant`: the variant's message bubbles and fonts (desktop app). `app`: the app's own | `variant` |
| `readout` | `show` or `hide` the status beside the prompt | `show` |
| `skin` | `apply` switches the transcript skin with the variant; `keep` leaves your skin alone | `apply` |
| `filetree` | `match` sets filetree's palette to the variant's colors (a palette of your own is left alone); `off` never touches filetree | `match` |

Or in `~/.claude/settings.json` (Windows: `%USERPROFILE%\.claude\settings.json`):

```json
{ "pluginConfigs": { "netrunner@netrunner": { "options": { "variant": "zero-day", "look": "still" } } } }
```

`netrunner-crew` has `autoOpen` (`off` by default, so the panel opens only from `×N` or `/crew`; `savvy` or `any` open it by itself), `finished` (`show` or `hide` finished agents) and `language` (`auto`, `en`, `ru`, `he`).

To change only the transcript: `/skin netrunner-black-ice` (or any other variant). `/netrunner` and the name of the variant you are on puts it back.

### File tree colors

With `filetree` set to `match`, Netrunner sets filetree's `palette` to your variant's line, so folders and git colors follow when you switch. To set one by hand instead:

| Variant | filetree `palette` |
| --- | --- |
| Packet Trace | `fg=#dae7e4 bg=#0b0f12 accent=#3ddcb4 muted=#869a96 urgent=#ff5c6c selection=#16302b hover=#131d22 jump=#9d8cff added=#9bd86a untracked=#9bd86a modified=#6cb8d6 renamed=#9d8cff add=#9bd86a del=#ff5c6c` |
| Zero Day | `fg=#c8d3cc bg=#0b100d accent=#4af58a muted=#7a958a urgent=#ff3b5c selection=#173322 hover=#121a15 jump=#d77bff added=#7ee787 untracked=#7ee787 modified=#5ccfe6 renamed=#d77bff add=#7ee787 del=#ff3b5c` |
| Cold Boot | `fg=#dce6f0 bg=#0a0f16 accent=#67e8f9 muted=#8394a8 urgent=#fb7185 selection=#16303a hover=#121a24 jump=#a5b4fc added=#86efac untracked=#86efac modified=#93c5fd renamed=#a5b4fc add=#86efac del=#fb7185` |
| Black ICE | `fg=#e8e8e8 bg=#0a0a0b accent=#f2f2f2 muted=#8c8c8c urgent=#ff5c5c selection=#2a2a2c hover=#18181a jump=#bdbdbd added=#9bd86a untracked=#9bd86a modified=#c8c8c8 renamed=#bdbdbd add=#9bd86a del=#ff5c5c` |
| Red Team | `fg=#f0dcdc bg=#0c0606 accent=#e0262f muted=#9a7f7f urgent=#ff4d4d selection=#3a1214 hover=#1c0d0d jump=#ff6f4d added=#9bd86a untracked=#9bd86a modified=#ff9a8a renamed=#ff6f4d add=#9bd86a del=#ff4d4d` |

## Platforms

The same files run on **Windows, macOS and Linux**, in the **desktop app** (animated drawings) and the **terminal** (a text version of the band). The app colors and background draw in the desktop and mobile apps; a terminal keeps its own background. Only one theme mod can set the app's look at a time: if you use another, set `look` to `off` here or turn the other one off.

## Credits

- Usage bars based on [robonuggets/ribbon](https://github.com/robonuggets/ribbon) (MIT).
- `netrunner-crew` is a fork of savvy-progress from [johnnyvizz/claude-kit](https://github.com/johnnyvizz/claude-kit) (MIT).
- Transcript skins drawn by [skins](https://github.com/hellosverre/claude-skins) by hellosverre (MIT), included as `plugins/skins`.
- File tree by [claude-code-filetree](https://github.com/data-goblin/claude-code-filetree) by Kurt Buhler (MIT), included as `plugins/filetree`.

See [NOTICE.md](NOTICE.md). Not affiliated with Anthropic.

## License

[MIT](LICENSE)

---

*Keywords: Claude Code theme, Claude Code themes, Claude Code skin, Claude Code dark theme, Claude Code background, Claude desktop app background, Claude Code animated background, Claude Code tech theme, Claude Code cyber theme, Claude Code status line, Claude Code usage meter, Claude Code prompt cache, Claude Code subagents, Claude Code plugin, Claude Code mod, Claude desktop app theme, Claude Code terminal theme, Windows, macOS, Linux.*
