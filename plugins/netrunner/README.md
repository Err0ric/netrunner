# Netrunner: a cyber theme for Claude Code

![Netrunner in the Claude desktop app, in the Packet Trace variant](assets/hero.png)

A dark cyber theme for Claude Code: the Claude desktop app's Code tab and the `claude` terminal, on Windows, macOS and Linux.

## What you get

- **App look and background**: the variant colors the whole desktop app and draws a sparse network map behind the conversation, with packets drifting along its links and a light that follows your pointer. It holds still when your system asks for reduced motion or `look` is `still`.
- **Message bubbles and fonts** of each variant's own, in the desktop app.
- **Status band** above the prompt: 7-day and 5-hour usage (amber at 60%, red at 85%) and the prompt cache, **WARM** with the minutes it has left, then **COLD** with what the next message costs to re-cache.
- **WAITING line**: when a turn ends with work still running, the band says what the session is waiting on and for how long. After two hours a command or monitor turns into a dim **LEFT RUNNING**.
- **Status beside the prompt**: busy, waiting or idle in one fixed spot (a terminal needs `/tui fullscreen`).
- **Sweep**: a light runs along the band while anything in the session is running, except work left running for hours.
- **Hacker crabs**: running subagents show as walking crabs with a count and their task (`netrunner-crew`, installed with this plugin).
- **Transcript skins**: five matching skins that color tool rows by kind (`skins`, installed with this plugin).
- **File tree** in the variant's colors (`filetree`, installed with this plugin).
- **Zero tokens**: everything is drawn from figures Claude Code already has. Nothing calls the model.

## Variants

| Variant | Look |
| --- | --- |
| **Packet Trace** (default) | Graphite, phosphor teal, violet highlights |
| **Zero Day** | Terminal green on near-black, magenta highlights |
| **Cold Boot** | Steel, ice cyan, periwinkle highlights |
| **Black ICE** | Black and white; color only for errors, warnings and success |
| **Red Team** | Red-black, deep crimson, ember highlights |

Switch with `/netrunner <name>`, for example `/netrunner red-team`; `/netrunner` alone lists them.

## Install

```
claude plugin marketplace add Err0ric/netrunner
claude plugin install netrunner@netrunner
```

Or in a session: `/plugin install netrunner --marketplace Err0ric/netrunner`.

One install brings `netrunner-crew`, `skins` and `filetree`. All four live in the same repository, so nothing is fetched from anywhere else.

## Settings

| Option | Values | Default |
| --- | --- | --- |
| `variant` | `packet-trace`, `zero-day`, `cold-boot`, `black-ice`, `red-team` | `packet-trace` |
| `look` | `animated`, `still`, `off` (keep the app's own colors and background) | `animated` |
| `messages` | `variant` (the variant's message bubbles and fonts, desktop app), `app` (the app's own) | `variant` |
| `readout` | `show` or `hide` the status beside the prompt | `show` |
| `skin` | `apply` switches the transcript skin with the variant; `keep` leaves your skin alone | `apply` |
| `filetree` | `match` sets filetree's palette to the variant's colors; `off` never touches it | `match` |

Updating, platform notes, the file tree palettes and credits are in the [repository README](https://github.com/Err0ric/netrunner#readme). Not affiliated with Anthropic. [MIT](https://github.com/Err0ric/netrunner/blob/main/LICENSE).
