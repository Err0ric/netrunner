"""A stand-in for the Messages API: scripted answers, no network, no real key."""
import json, re, sys, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LOG = open(__import__('os').environ.get('E2E_OUT', '/tmp/e2e') + '/api.log', 'a', buffering=1)

def flat(c):
    if isinstance(c, str): return c
    out = []
    for b in c or []:
        if b.get('type') == 'text': out.append(b['text'])
        elif b.get('type') == 'tool_result': out.append('[[TOOL_RESULT]]' + flat(b.get('content')))
    return '\n'.join(out)

def tool(name, inp): return {'type': 'tool_use', 'id': 'toolu_' + uuid.uuid4().hex[:20], 'name': name, 'input': inp}
def text(t): return {'type': 'text', 'text': t}

def answer(body):
    msgs = body.get('messages', [])
    tools = {t.get('name') for t in body.get('tools') or []}
    first = flat(msgs[0]['content']) if msgs else ''
    users = [flat(m['content']) for m in msgs if m['role'] == 'user']
    last = users[-1] if users else ''
    if not tools: return [text('ok')]
    is_sub = 'SUBAGENT-TASK' in first
    # After an interruption the next prompt shares its message with the cut-off tool result.
    tail = last.rsplit('[[TOOL_RESULT]]', 1)[-1]
    fresh = 'SCENARIO' in tail and 'interrupted' in last
    has_result = '[[TOOL_RESULT]]' in last and not fresh
    if is_sub:
        if has_result: return [text('Subagent finished its part.')]
        if 'AGAIN' in last: return [text('Subagent answered again.')]
        if 'LEAVE-SHELL' in first: return [tool('Bash', {'command': 'sleep 100000', 'description': 'Left behind by the agent', 'run_in_background': True})]
        return [tool('Bash', {'command': 'sleep 90' if 'LONG' in first else 'sleep 22' if 'CREW' in first else 'sleep 9', 'description': 'Agent works a bit'})]
    everything = '\n'.join(users)
    ids = re.findall(r'agentId: (\w+)', everything)
    if has_result: return [text('Main thread is done for now.')]
    last = tail if fresh else last
    if '<task-notification>' in last and 'SCENARIO' not in last: return [text('Noted the finished task.')]
    if 'SCENARIO crew' in last: return [tool('Agent', {'description': d, 'subagent_type': t, 'prompt': 'SUBAGENT-TASK CREW', 'run_in_background': True}) for d, t in [('Update the docs', 'general-purpose'), ('Refresh the examples', 'Explore'), ('Write the changelog', 'general-purpose')]]
    if 'SCENARIO bgshort' in last: return [tool('Bash', {'command': 'sleep 25', 'description': 'Short background job', 'run_in_background': True})]
    if 'SCENARIO resume' in last: return [tool('SendMessage', {'to': ids[-1] if ids else 'none', 'summary': 'One more question', 'message': 'AGAIN please'})]
    if 'SCENARIO kill' in last: return [tool('TaskStop', {'task_id': ids[-1] if ids else 'none'})]
    if 'SCENARIO agent-long' in last: return [tool('Agent', {'description': 'Agent to be stopped', 'subagent_type': 'general-purpose', 'prompt': 'SUBAGENT-TASK LONG', 'run_in_background': True})]
    if 'SCENARIO slow' in last: return [tool('Bash', {'command': 'sleep 40', 'description': 'Slow foreground job'})]
    if 'SCENARIO agent-plain' in last: return [tool('Agent', {'description': 'Plain probe agent', 'subagent_type': 'general-purpose', 'prompt': 'SUBAGENT-TASK plain', 'run_in_background': True})]
    if 'SCENARIO agent-stuck' in last: return [tool('Agent', {'description': 'Agent that leaves a shell', 'subagent_type': 'general-purpose', 'prompt': 'SUBAGENT-TASK LEAVE-SHELL', 'run_in_background': True})]
    return [text('Hello from the stand-in model.')]

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def send(self, code, data, ctype='application/json', extra=()):
        self.send_response(code); self.send_header('content-type', ctype)
        for k, v in extra: self.send_header(k, v)
        self.send_header('content-length', str(len(data))); self.end_headers(); self.wfile.write(data)
    def do_GET(self): self.send(200, b'{"data":[]}')
    def do_POST(self):
        n = int(self.headers.get('content-length') or 0); raw = self.rfile.read(n)
        try: body = json.loads(raw)
        except Exception: return self.send(200, b'{}')
        if 'count_tokens' in self.path: return self.send(200, b'{"input_tokens": 1200}')
        if '/messages' not in self.path: return self.send(200, b'{}')
        blocks = answer(body); model = body.get('model')
        stop = 'tool_use' if any(b['type'] == 'tool_use' for b in blocks) else 'end_turn'
        usage = {'input_tokens': 1000, 'cache_read_input_tokens': 40000, 'cache_creation_input_tokens': 2000, 'output_tokens': 100}
        LOG.write(json.dumps({'t': time.time(), 'model': model, 'tools': len(body.get('tools') or []), 'n': len(body.get('messages', [])), 'out': [b.get('name') or b.get('text') for b in blocks]}) + '\n')
        now = int(time.time())
        extra = [('anthropic-ratelimit-unified-status', 'allowed'), ('anthropic-ratelimit-unified-5h-utilization', '0.42'), ('anthropic-ratelimit-unified-5h-reset', str(now + 7200)),
                 ('anthropic-ratelimit-unified-7d-utilization', '0.65'), ('anthropic-ratelimit-unified-7d-reset', str(now + 200000)), ('request-id', 'req_' + uuid.uuid4().hex[:12])]
        mid = 'msg_' + uuid.uuid4().hex[:20]
        if not body.get('stream'):
            return self.send(200, json.dumps({'id': mid, 'type': 'message', 'role': 'assistant', 'model': model, 'content': blocks, 'stop_reason': stop, 'stop_sequence': None, 'usage': usage}).encode(), extra=extra)
        ev = [('message_start', {'message': {'id': mid, 'type': 'message', 'role': 'assistant', 'model': model, 'content': [], 'stop_reason': None, 'stop_sequence': None, 'usage': {**usage, 'output_tokens': 1}}})]
        for i, b in enumerate(blocks):
            if b['type'] == 'text':
                ev += [('content_block_start', {'index': i, 'content_block': {'type': 'text', 'text': ''}}), ('content_block_delta', {'index': i, 'delta': {'type': 'text_delta', 'text': b['text']}})]
            else:
                ev += [('content_block_start', {'index': i, 'content_block': {**b, 'input': {}}}), ('content_block_delta', {'index': i, 'delta': {'type': 'input_json_delta', 'partial_json': json.dumps(b['input'])}})]
            ev.append(('content_block_stop', {'index': i}))
        ev += [('message_delta', {'delta': {'stop_reason': stop, 'stop_sequence': None}, 'usage': usage}), ('message_stop', {})]
        time.sleep(1.5)
        self.send(200, ''.join(f'event: {k}\ndata: {json.dumps({"type": k, **v})}\n\n' for k, v in ev).encode(), 'text/event-stream', extra)

ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
