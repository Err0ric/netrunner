#!/usr/bin/env bash
# Runs Claude Code in tmux against the stand-in API with all four plugins and a probe, and saves what the terminal shows.
set -u
REPO=$PWD
mkdir -p /tmp/e2e/shots /tmp/e2e/work
export CLAUDE_CONFIG_DIR=/tmp/e2e/config
mkdir -p "$CLAUDE_CONFIG_DIR"
export ANTHROPIC_API_KEY=sk-ant-stand-in-key-0000000000000000000000 ANTHROPIC_BASE_URL=http://127.0.0.1:8799
export DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
(cd /tmp/e2e/work && git init -q . && echo '# demo' > README.md && mkdir -p src && echo 'export const a = 1' > src/a.ts && git add -A && git -c user.name=t -c user.email=t@example.com commit -qm init)
python3 - <<'P'
import json, os
d = os.environ['CLAUDE_CONFIG_DIR']; key = os.environ['ANTHROPIC_API_KEY']
json.dump({'hasCompletedOnboarding': True, 'theme': 'dark', 'customApiKeyResponses': {'approved': [key[-20:]], 'rejected': []}, 'projects': {'/tmp/e2e/work': {'hasTrustDialogAccepted': True, 'hasCompletedProjectOnboarding': True}}}, open(d + '/.claude.json', 'w'))
json.dump({'permissions': {'allow': ['Bash', 'Agent', 'SendMessage', 'TaskStop'], 'defaultMode': 'acceptEdits'}, 'tui': os.environ.get('E2E_TUI', 'fullscreen')}, open(d + '/settings.json', 'w'))
P
claude plugin marketplace add "$REPO"; claude plugin install netrunner@netrunner --scope user; claude plugin list
python3 e2e/mock_api.py 8799 & API=$!
tmux new-session -d -s cc -x 190 -y 50 "cd /tmp/e2e/work && claude --model claude-opus-5-6 --plugin-dir $REPO/e2e/probe --debug-file /tmp/e2e/debug.log 2>/tmp/e2e/stderr.log; echo EXIT; sleep 600"
shot() { sleep "$2"; tmux capture-pane -p -t cc > "/tmp/e2e/shots/$1.txt"; tmux capture-pane -p -e -t cc > "/tmp/e2e/shots/$1.ansi"; echo "=================== $1 $(date -u +%T)"; grep -v '^ *$' "/tmp/e2e/shots/$1.txt" | tail -${3:-13}; }
say() { tmux send-keys -t cc -l "$1"; sleep 1; tmux send-keys -t cc Enter; }
shot 00-start 8
cols() { grep -oE '[34]8;(2|5);[0-9;]+' "/tmp/e2e/shots/$1.ansi" | sort | uniq -c | sort -rn | head -8; }
say 'SCENARIO hello'; shot 01-black-ice 6; cols 01-black-ice
say '/skin netrunner-zero-day'; shot 02-zero-day 5; say 'SCENARIO hello'; shot 03-zero-day-turn 6; cols 03-zero-day-turn
say '/skin netrunner-ghost'; shot 04-ghost 5; say 'SCENARIO hello'; shot 05-ghost-turn 6; cols 05-ghost-turn
say '/filetree'; shot 06-filetree 5; cols 06-filetree
kill $API
echo "=================== probe"; cut -c1-1100 /tmp/e2e/probe.log
echo "=================== api"; cut -c1-200 /tmp/e2e/api.log
echo "=================== mod lines in the debug log"; grep -iE 'netrunner|hook skipped|plugin|mod ' /tmp/e2e/debug.log | cut -c1-300 | grep -vE 'clearPluginCache|Checking plugin|Read hooks.json|Keeping ' | tail -60
echo "=================== end"
true
