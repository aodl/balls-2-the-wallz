"""Native input on controlled Rules21 worlds, separate from certified delivery."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from rail_clearance_browser import SIZES, TARGET, declare, settle


def verify(browser, origin, out):
    page = browser.new_page(viewport={"width":320,"height":640})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    declare(page, origin+'/?case=competition&rules21')
    chip = page.locator('#standing-chip')
    menu = page.locator('#identify-button')
    expect(page.locator('#standing-count')).to_have_text('4')
    expect(page.locator('#standing-rank')).to_have_text('#1')
    rows = []
    for width,height in SIZES:
        page.set_viewport_size(dict(width=width,height=height))
        settle(page)
        expect(chip).to_be_visible()
        sample = menu.evaluate(TARGET)
        sample['width'] = width
        sample['height'] = height
        sample['content'] = menu.inner_text()
        rows.append(sample)
        (out/'measurements.json').write_text(json.dumps(rows,indent=2))
        page.screenshot(path=out/f'hud-{width}.png')
        assert all(sample['hits']) and sample['rect']['right'] <= width and sample['rect']['height'] >= 44, sample
        menu.focus()
        page.keyboard.press('Enter')
        standings = page.locator('#standings')
        if not standings.evaluate('node=>node.open'):
            standings.locator('summary').click()
        mine = page.locator('#standing-rows tr[aria-current]')
        expect(mine).to_contain_text('You')
        expect(mine.locator('td').last).to_have_text('4')
        assert page.locator('#menu-routes').evaluate('n=>n.scrollWidth<=n.clientWidth')
        assert page.locator('#standing-table th').evaluate_all("""headers=>headers.every(h=>{
          const r=document.createRange();r.selectNodeContents(h);
          return r.getClientRects().length===1;
        })""")
        page.screenshot(path=out/f'ranks-{width}.png')
        page.keyboard.press('Escape')
        expect(menu).to_be_focused()
    page.evaluate("fixture.status({worldReady:false,resolved:{kind:'delivery',label:'Connection delayed',canPrepare:false}})")
    expect(chip).to_be_hidden()
    menu.click()
    expect(page.locator('#standing-table')).to_be_hidden()
    expect(page.locator('#standing-status')).to_contain_text('Waiting')
    page.evaluate("fixture.render('competition','occupied')")
    expect(page.locator('#standing-count')).to_have_text('5')
    expect(page.locator('#standing-rows tr[aria-current] td').last).to_have_text('5')
    assert not page.evaluate('fixture.records().length')
    page.goto(origin+'/?case=fieldGuide&rules20')
    page.wait_for_function('()=>!!window.fixture')
    expect(chip).to_be_hidden()
    assert page.locator('#standings').evaluate('n=>n.hidden')
    assert not errors, errors
    page.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fixture',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=args.fixture)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(chromium_sandbox=True)
            verify(browser,f'http://127.0.0.1:{server.server_port}',args.output)
            browser.close()
