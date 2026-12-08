"""Exercise the exact loopback observer with read-only European observations."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from retained_payment_browser import retained_draft, wait_layout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('assets', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--browser-channel', choices=['msedge'])
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    observation = {'readOnly': True, 'denied': [], 'pageErrors': [], 'readiness': []}

    with ThreadingHTTPServer(('127.0.0.1', 0),
                             partial(SimpleHTTPRequestHandler, directory=args.assets)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}'

        def read_only(route):
            req = route.request
            target = urlsplit(req.url)
            local = target.netloc == f'127.0.0.1:{server.server_port}'
            gateway = target.scheme == 'https' and target.netloc == 'icp-api.io'
            if ((local or gateway) and req.method in ('GET', 'HEAD', 'OPTIONS')
                    or gateway and req.method == 'POST' and target.path.endswith(('/query', '/read_state'))):
                route.continue_()
            else:
                observation['denied'].append([req.method, target.netloc, target.path])
                route.abort()

        with sync_playwright() as pw:
            browser = pw.chromium.launch(chromium_sandbox=True, channel=args.browser_channel)
            context = browser.new_context(viewport={'width': 360, 'height': 640}, service_workers='block')
            context.route('**/*', read_only)
            page = context.new_page()
            page.on('pageerror', lambda error: observation['pageErrors'].append(str(error)))
            page.expose_function('recordReadiness', lambda row: observation['readiness'].append(row))
            page.add_init_script("""document.addEventListener('DOMContentLoaded', () => {
              const packet = document.getElementById('transfer-controls');
              const owner = document.querySelector('[data-copy=owner]');
              new MutationObserver(() => {
                const active = document.activeElement;
                window.recordReadiness({at: performance.now(), ready: packet.dataset.paymentReady,
                  status: document.getElementById('arena-note').textContent,
                  active: active.id || active.dataset.copy || active.tagName,
                  nativeDisabled: owner.disabled, ariaDisabled: owner.getAttribute('aria-disabled')});
              }).observe(packet, {attributes: true, attributeFilter: ['data-payment-ready']});
            })""")
            try:
                observation['browser'] = browser.version
                assert page.goto(url, wait_until='domcontentloaded').ok
                page.wait_for_function('()=>__b2zExperience?.session?.ready && __b2zExperience.status.canPrepare',
                                       timeout=120000)
                assert page.evaluate("""() => {
                  const s = __b2zExperience.session;
                  return s.mode === 'live' && s.source.network === 'ic' && s.config.rules_version === 20;
                }""")
                if page.locator('#welcome-account').is_visible():
                    page.locator('#welcome-account').click()
                if not page.locator('#sending-account').is_visible():
                    page.locator('#join-action').click()
                account = page.evaluate('__b2zExperience.session.referenceWorld.cannons.find(c=>c.id===1).account')
                page.locator('#sending-account').fill(account)
                page.locator('#remember-account').check()
                page.locator('#identity-save').click()
                wait_layout(page)
                if page.locator('#account-layer').is_visible():
                    page.keyboard.press('Escape')
                if page.locator('#audio-button').get_attribute('aria-pressed') == 'true':
                    page.locator('#audio-button').click()
                expect(page.locator('#centre-cannon')).to_be_enabled()
                retained_draft(page, args.output)
                assert not observation['denied'] and not observation['pageErrors'], observation
                observation['completed'] = True
            finally:
                (args.output/'readiness.json').write_text(json.dumps(observation, indent=2)+'\n')
                browser.close()


if __name__ == '__main__':
    main()
