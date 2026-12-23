import contextlib, io, runpy, threading, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

probe=runpy.run_path('ops/live-check.py')
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        agents.append(self.headers['User-Agent'])
        self.send_response(403)
        self.send_header('CF-Ray','abc123-BOM')
        self.send_header('CF-Mitigated','challenge')
        self.end_headers()
        self.wfile.write(b'private response')
agents=[]
with HTTPServer(('127.0.0.1',0),Handler) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    log=io.StringIO()
    with contextlib.redirect_stdout(log):
        for name in ('runner_access','verify_site'):
            base='http://127.0.0.1:%d/'%server.server_port
            probe[name].__globals__['root']=base
            try:
                probe[name]('f'*40,*([base] if name=='verify_site' else []))
            except urllib.error.HTTPError as e:
                assert e.code==403
            else: raise AssertionError('denial ignored')
    server.shutdown()
assert agents==[probe['AGENT']]*2
assert log.getvalue().count('HTTP 403 CF-Ray=abc123-BOM CF-Mitigated=challenge')==2
assert 'private response' not in log.getvalue()
print('Preflight and release 403: diagnostic, fail closed, no body disclosed')
