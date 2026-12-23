"""Probe the real packaged Worker over loopback before allowing a promotion."""
import runpy
import sys
import time
import urllib.request

local = 'http://127.0.0.1:8794/'
for attempt in range(60):
    try:
        with urllib.request.urlopen(local,timeout=2) as response:
            if response.status == 200:
                break
    except OSError:
        pass
    time.sleep(.5)
else:
    sys.exit('Local Worker not ready')

verify = runpy.run_path('ops/live-check.py')['verify_site']
verify(sys.argv[1],local)
try:
    verify('incorrect-release',local)
except ValueError as e:
    if str(e)!='version':
        raise
else:
    raise AssertionError('stale marker accepted')
