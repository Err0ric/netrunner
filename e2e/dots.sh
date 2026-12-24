#!/usr/bin/env bash
# Presses the variant dots on a fresh install made with the README's commands. $1: branch or tag of the marketplace.
set -u
REPO=$PWD; REF=$1; OUT=/tmp/e2e; mkdir -p $OUT/work
export CLAUDE_CONFIG_DIR=$OUT/config; mkdir -p "$CLAUDE_CONFIG_DIR"
export ANTHROPIC_API_KEY=sk-ant-stand-in-key-0000000000000000000000 ANTHROPIC_BASE_URL=http://127.0.0.1:8799 DISABLE_AUTOUPDATER=1
(cd $OUT/work && git init -q . && echo '# demo' > README.md && git add -A && git -c user.name=t -c user.email=t@example.com commit -qm init)
python3 - <<'P'
import json, os
d = os.environ['CLAUDE_CONFIG_DIR']; key = os.environ['ANTHROPIC_API_KEY']
json.dump({'hasCompletedOnboarding': True, 'theme': 'dark', 'customApiKeyResponses': {'approved': [key[-20:]], 'rejected': []}, 'projects': {'/tmp/e2e/work': {'hasTrustDialogAccepted': True, 'hasCompletedProjectOnboarding': True}}}, open(d + '/.claude.json', 'w'))
json.dump({'permissions': {'defaultMode': 'acceptEdits'}, 'tui': 'fullscreen'}, open(d + '/settings.json', 'w'))
P
if [ "$REF" != main ]; then
  claude plugin marketplace add Err0ric/netrunner; claude plugin install netrunner@netrunner; claude plugin marketplace remove netrunner
fi
SRC=Err0ric/netrunner; [ "$REF" = main ] || SRC="$SRC#$REF"
claude plugin marketplace add "$SRC"; claude plugin install netrunner@netrunner; claude plugin list
export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
# The terminal has no card, so its dots never show: draw them there too, the presses unchanged.
for f in $(grep -rl 'const dots = open$' "$CLAUDE_CONFIG_DIR/plugins" --include=register.tsx); do echo "patch $f"; sed -i 's/const dots = open$/const dots = true/; s/const button = Svg ? (/const button = true ? (/' $f; done
python3 e2e/mock_api.py 8799 & API=$!
tmux new-session -d -s cc -x 150 -y 40 "cd $OUT/work && claude --plugin-dir $REPO/e2e/dotprobe --debug-file $OUT/debug.log 2>$OUT/stderr.log; echo EXIT; sleep 600"
shot() { sleep "$2"; tmux capture-pane -p -t cc > $OUT/s.txt; echo "=================== $1"; grep -v '^ *$' $OUT/s.txt | tail -${3:-16}; }
say() { tmux send-keys -t cc -l "$1"; sleep 1; tmux send-keys -t cc Enter; }
dot() { # clicks the nth dot
  tmux capture-pane -p -t cc > $OUT/s.txt
  read -r x y < <(python3 - $1 <<'P'
import re,sys
for y,l in enumerate(open('/tmp/e2e/s.txt').read().split('\n'),1):
    m=re.search('[◉•]{5}|[◉•]( ?[◉•]){4}',l)
    if m:
        c=[i for i in range(m.start(),m.end()) if l[i] in '◉•'];print(c[int(sys.argv[1])-1]+1,y);break
P
)
  echo "click dot $1 at ${x:-?} ${y:-?}"
  tmux send-keys -t cc -l "$(printf '\033[<0;%s;%sM' $x $y)"; sleep .2; tmux send-keys -t cc -l "$(printf '\033[<0;%s;%sm' $x $y)"
}
shot start 9; tmux send-keys -t cc Escape; sleep 1; say '/filetree'; sleep 2; tmux send-keys -t cc Escape; sleep 1
say 'hello'; shot reply 7
dot 2; shot zero-day 1; shot zero-day-later 5
dot 5; shot red-team 1; shot red-team-later 5
dot 1; shot packet-trace 1
[ "$REF" = main ] || { say '/netrunner cold-boot'; shot command 5; dot 4; shot black-ice 2; }
kill $API
cat "$CLAUDE_CONFIG_DIR/settings.json"
echo "=================== probe"; cut -c1-1500 $OUT/dotprobe.log
echo "=================== debug"; grep -iE 'config|netrunner|onPress|ui.press|reload|error' $OUT/debug.log | grep -vE 'settled in|Checking plugin|hooks.json' | cut -c1-400 | tail -90
echo "=================== end"
