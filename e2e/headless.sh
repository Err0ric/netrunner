#!/usr/bin/env bash
# Presses the variant dots on a fresh install made with the README's commands. $1: branch or tag of the marketplace.
set -u
REPO=$PWD; REF=$1; MODE=$2; OUT=/tmp/e2e; [ -n "${WINDIR:-}" ] && OUT=$(cygpath -m "$RUNNER_TEMP")/e2e; export E2E_OUT=$OUT; mkdir -p $OUT/work
export CLAUDE_CONFIG_DIR=$OUT/config; mkdir -p "$CLAUDE_CONFIG_DIR"
export ANTHROPIC_API_KEY=sk-ant-stand-in-key-0000000000000000000000 ANTHROPIC_BASE_URL=http://127.0.0.1:8799 DISABLE_AUTOUPDATER=1
(cd $OUT/work && git init -q . && echo '# demo' > README.md && git add -A && git -c user.name=t -c user.email=t@example.com commit -qm init)
PY=$(command -v python3 || command -v python); $PY - <<'P'
import json, os
d = os.environ['CLAUDE_CONFIG_DIR']; key = os.environ['ANTHROPIC_API_KEY']
json.dump({'hasCompletedOnboarding': True, 'theme': 'dark', 'customApiKeyResponses': {'approved': [key[-20:]], 'rejected': []}, 'projects': {os.environ['E2E_OUT'] + '/work': {'hasTrustDialogAccepted': True, 'hasCompletedProjectOnboarding': True}}}, open(d + '/.claude.json', 'w'))
json.dump({'permissions': {'defaultMode': 'acceptEdits'}, 'tui': 'fullscreen'}, open(d + '/settings.json', 'w'))
P
if [ "$REF" != main ]; then
  claude plugin marketplace add Err0ric/netrunner; claude plugin install netrunner@netrunner; claude plugin marketplace remove netrunner
fi
SRC=Err0ric/netrunner; [ "$REF" = main ] || SRC="$SRC#$REF"
claude plugin marketplace add "$SRC"; claude plugin install netrunner@netrunner; claude plugin list
export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
$PY e2e/mock_api.py 8799 & API=$!
[ "$MODE" = sdk ] || export CLAUDE_CODE_ENTRYPOINT=claude-desktop
[ -n "${3:-}" ] && [ "$3" != - ] && npm install -g @anthropic-ai/claude-code@$3 >/dev/null 2>&1; claude --version
$PY e2e/drive.py "$REPO/e2e/dotprobe" "$MODE" "$REF" "${4:-}"
kill $API
cat "$CLAUDE_CONFIG_DIR/settings.json"
echo "=================== probe"; cut -c1-1500 $OUT/dotprobe.log
echo "=================== debug"; grep -iE 'config|netrunner|reload|surface|hooks module' $OUT/debug.log | grep -vE 'settled in|Checking plugin|hooks.json|temp file|Renaming|atomically|Failed to stat' | cut -c1-400 | tail -70
echo "=================== end"
