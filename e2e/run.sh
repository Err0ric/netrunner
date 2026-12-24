#!/usr/bin/env bash
# Runs Claude Code in tmux against the stand-in API with all four plugins and a probe, and saves what the terminal shows.
set -u
REPO=$PWD
mkdir -p /tmp/e2e/shots /tmp/e2e/work
export CLAUDE_CONFIG_DIR=/tmp/e2e/config
mkdir -p "$CLAUDE_CONFIG_DIR"
export ANTHROPIC_API_KEY=sk-ant-stand-in-key-0000000000000000000000 ANTHROPIC_BASE_URL=http://127.0.0.1:8799
export COLORTERM=truecolor
export DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
(cd /tmp/e2e/work && git init -q . && echo '# demo' > README.md && mkdir -p src && echo 'export const a = 1' > src/a.ts && git add -A && git -c user.name=t -c user.email=t@example.com commit -qm init)
python3 - <<'P'
import json, os
d = os.environ['CLAUDE_CONFIG_DIR']; key = os.environ['ANTHROPIC_API_KEY']
json.dump({'hasCompletedOnboarding': True, 'theme': 'dark', 'customApiKeyResponses': {'approved': [key[-20:]], 'rejected': []}, 'projects': {'/tmp/e2e/work': {'hasTrustDialogAccepted': True, 'hasCompletedProjectOnboarding': True}}}, open(d + '/.claude.json', 'w'))
json.dump({'permissions': {'allow': ['Bash', 'Agent', 'SendMessage', 'TaskStop'], 'defaultMode': 'acceptEdits'}, 'pluginConfigs': {'netrunner@netrunner': {'options': {'variant': 'packet-trace'}}}, 'tui': os.environ.get('E2E_TUI', 'fullscreen')}, open(d + '/settings.json', 'w'))
P
claude plugin marketplace add "$REPO"; claude plugin install netrunner@netrunner --scope user; claude plugin list
python3 e2e/mock_api.py 8799 & API=$!
printf "set -g default-terminal tmux-256color\nset -ga terminal-features \",*:RGB\"\nset -g focus-events on\nset-environment -g COLORTERM truecolor\n" > ~/.tmux.conf
tmux new-session -d -s cc -x 130 -y 40 "cd /tmp/e2e/work && claude --model claude-opus-5-6 --plugin-dir $REPO/e2e/probe --debug-file /tmp/e2e/debug.log 2>/tmp/e2e/stderr.log; echo EXIT; sleep 600"
shot() { sleep "$2"; tmux capture-pane -p -t cc > "/tmp/e2e/shots/$1.txt"; tmux capture-pane -p -e -t cc > "/tmp/e2e/shots/$1.ansi"; echo "=================== $1 $(date -u +%T)"; grep -v '^ *$' "/tmp/e2e/shots/$1.txt" | tail -${3:-13}; }
say() { tmux send-keys -t cc -l "$1"; sleep 1; tmux send-keys -t cc Enter; }
shot 00-start 8
cols() { grep -oE '[34]8;(2|5);[0-9;]+' "/tmp/e2e/shots/$1.ansi" | sort | uniq -c | sort -rn | head -8; }
say 'SCENARIO crew'; shot 01-busy 3 16; shot 02-crew 6 16; cols 02-crew; shot 03-crew-later 4 16
shot 04-crew-done 28 16
say 'SCENARIO bgshort'; shot 05-waiting 7 16; shot 06-after 28 16
say 'SCENARIO slow'; shot 07-busy-a 6 16; shot 08-busy-b 2 6
shot 09-idle 40 8
say '/netrunner'; shot 10-list 4 20
say '/netrunner red team'; shot 11-red 8 20; cols 11-red
say '/skin netrunner-cold-boot'; shot 12-skin-only 5 16; cols 12-skin-only
say '/netrunner red-team'; shot 13-red-back 6 16; cols 13-red-back
say '/netrunner nope'; shot 14-unknown 4 14
say 'SCENARIO crew'; shot 15-crew-red 9 16
say '/filetree'; shot 16-tree 6 40
cat "$CLAUDE_CONFIG_DIR/settings.json"
kill $API
echo "=================== probe"; cut -c1-1100 /tmp/e2e/probe.log
echo "=================== api"; cut -c1-200 /tmp/e2e/api.log
echo "=================== mod lines in the debug log"; grep -iE 'netrunner|hook skipped|plugin|mod ' /tmp/e2e/debug.log | cut -c1-300 | grep -vE 'clearPluginCache|Checking plugin|Read hooks.json|Keeping ' | tail -60
echo "=================== captures"; tar -C /tmp/e2e/shots -cf - . | xz -9 | base64 -w 180 | sed "s/^/CAP:/"
echo "=================== end"
true
