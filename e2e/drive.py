import json, os, shutil, subprocess, sys, threading, time
out_dir = os.environ['E2E_OUT']
claude = shutil.which('claude')
probe, mode, ref = sys.argv[1:4]
env = dict(os.environ)
if len(sys.argv) > 4 and sys.argv[4] == 'nopath':
    env['PATH'] = os.pathsep.join(d for d in env['PATH'].split(os.pathsep) if not shutil.which('claude', path=d))
    print('SAY claude on the path:', shutil.which('claude', path=env['PATH']), flush=True)
p = subprocess.Popen([claude, '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--plugin-dir', probe, '--debug-file', out_dir + '/debug.log'], cwd=out_dir + '/work', stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', env=env)
def out():
    for l in p.stdout: print('OUT', l.rstrip()[:1500], flush=True)
threading.Thread(target=out, daemon=True).start()
def say(t):
    print('SAY', t, flush=True)
    p.stdin.write(json.dumps({'type': 'user', 'message': {'role': 'user', 'content': t}}) + '\n'); p.stdin.flush()
time.sleep(4); say('hello'); time.sleep(8)
if mode == 'reload':
    say('/reload-plugins'); time.sleep(8); say('/netrunner red-team'); time.sleep(6)
elif mode == 'config':
    say('/config netrunner.variant=red-team'); time.sleep(6); say('/netrunner'); time.sleep(6)
elif mode == 'outside':
    print('RUN', subprocess.run([claude, 'plugin', 'configure', 'netrunner@netrunner', '--values-stdin'], input=json.dumps({'variant': 'red-team'}), capture_output=True, text=True), flush=True); time.sleep(8)
    say('/netrunner'); time.sleep(5); say('/netrunner zero-day'); time.sleep(6)
else:
    say('/netrunner'); time.sleep(3); say('/netrunner red-team'); time.sleep(6)
if mode == 'open':
    src = 'Err0ric/netrunner#feat/look-ideas'
    env = {**os.environ}
    for c in (['marketplace', 'remove', 'netrunner'], ['marketplace', 'add', src], ['install', 'netrunner@netrunner']):
        print('RUN', c, subprocess.run([claude, 'plugin', *c], capture_output=True, text=True, env=env).stdout[-300:], flush=True); time.sleep(3)
    say('/netrunner zero-day'); time.sleep(5); say('hello again'); time.sleep(4); say('/reload-plugins'); time.sleep(8); say('/netrunner cold-boot'); time.sleep(6)
if mode == 'desktop':
    say('/netrunner'); time.sleep(5); say('/netrunner zero-day'); time.sleep(10); say('/netrunner'); time.sleep(5)
p.stdin.close()
try: p.wait(8)
except Exception: p.kill()
