"""Serve the real loopback-only local build and use the normal pilot witness."""
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
from urllib.parse import urlsplit


def main(out):
    config = json.loads((out/'metadata.json').read_text())
    gateway = urlsplit(config['host'])
    if (config['network'] != 'pocketic-local' or gateway.scheme != 'http'
            or gateway.hostname not in ('127.0.0.1', 'localhost')):
        raise ValueError('Disposable gateway required')
    from playwright.sync_api import sync_playwright
    from b2z_pilot_browser import serve
    players = json.loads((out/'players.json').read_text())['players']
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    origin = f'http://127.0.0.1:{port}'
    policy = out/'local-policy.json'
    policy.write_text(json.dumps({**config, 'host': origin, 'competition_activity':True}))
    subprocess.run(['node', 'tools/build_observer_playability.mjs', '--local-test-config',
                    str(policy), '--output', str(out/'assets')], check=True)
    with (out/'server.log').open('w') as log:
        server = subprocess.Popen([
            sys.executable, '-B', 'tools/serve_observer.py', '--port', str(port),
            '--deployment-assets', str(out/'assets'), '--live-config', str(out),
            '--ic-gateway', config['host'], '--live-canister', config['canister_id'],
            '--live-index', config['index'], '--proxy-trace', str(out/'proxy.jsonl')], stdout=log, stderr=subprocess.STDOUT)
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(headless=True, chromium_sandbox=True)
                try:
                    serve(browser, out/'browser', {p['alias']:p['account_identifier'] for p in players},
                          None, time.monotonic()+int(os.environ["B2Z_REHEARSAL_SECONDS"]), origin=origin+'/', network=config['network'],
                          backend=config['canister_id'])
                finally:
                    browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
