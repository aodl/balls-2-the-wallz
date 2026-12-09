"""Cold retained-compass journeys, native Tab scrolling and local direction feedback."""
import argparse
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright
from retained_payment_browser import CONTROLS, FOCUS, readable, retained_draft
from payment_readiness_browser import readiness_interruptions
from landscape_aim_browser import MEASURE, inspect_clear


def settle(page):
    page.wait_for_function("""()=>!fixture.shell.controller.active &&
        !fixture.shell.layoutState().dirty && !fixture.shell.layoutState().pendingFrame""")
    page.evaluate("""async()=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const body=document.querySelector('#workspace .panel-body');
        await Promise.all(body.getAnimations().map(animation=>animation.finished.catch(()=>{})));
    }""")


def snapshot(page):
    return page.evaluate("""()=>{const port=document.querySelector('.panel-scroll');
      const box=n=>{const {x,y,width,height}=n.getBoundingClientRect();return {x,y,width,height}};
      return {body:box(port),content:port.scrollHeight,scrollTop:port.scrollTop,
          panel:box(document.querySelector('#workspace')),quarter:fixture.camera.quarter}}""")


def wallet_tabs(page):
    # Actual Tab navigation drives browser scrolling. Inspect the resulting
    # clipping and hit ownership without moving the control into view first.
    page.locator('#close-panel').focus()
    results = []
    for selector, fields in CONTROLS:
        page.keyboard.press('Tab')
        page.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
        row=page.locator(selector).evaluate(FOCUS, fields)
        assert readable(row), (selector,row)
        results.append(row)
    return results


def journey(browser,url,width,height,output):
    context=browser.new_context(viewport={'width':width,'height':height},has_touch=True)
    try:
        p=context.new_page()
        p.goto(url+'/?case=landscapeAim&rules20')
        p.wait_for_function('()=>!!window.fixture')
        p.locator('#join-action').click()
        p.locator('#sending-account').fill(p.evaluate('fixture.world().cannons[0].account'))
        p.locator('#remember-account').check()
        p.locator('#identity-save').click()
        settle(p)
        quarter=0 if width in (844,1528) else 2
        if quarter:
            p.locator('[data-board-quarter="2"]').click()
            settle(p)
        # The fixture has no production app startup loop. Retain the real
        # declaration, then apply its saved camera just as app.mjs does on load.
        p.evaluate("""()=>{const c=fixture.camera,a=fixture.paymentTestArcade;
          c.scale=88;a.camera({projection:'isometric-1',x:c.x,y:c.y,scale:c.scale,quarter:c.quarter})}""")
        p.reload()
        p.wait_for_function('()=>window.fixture?.paymentTestArcade.camera()?.scale===88')
        p.evaluate("""()=>{const c=fixture.camera,s=fixture.paymentTestArcade.camera();
          c.scale=s.scale;c.angle=-s.quarter*Math.PI/2;c.centre(s.x,s.y);fixture.draw()}""")
        home=p.locator('#centre-cannon')
        home.focus()
        p.keyboard.press('Enter')
        first=p.locator('#own-cannons button').first
        assert first.evaluate('n=>n===document.activeElement') and 'Cannon #1' in first.get_attribute('aria-label')
        assert home.get_attribute('aria-expanded')=='true'
        assert home.get_attribute('aria-controls')=='roster-view'
        p.keyboard.press('Escape')
        assert home.evaluate('n=>n===document.activeElement') and home.get_attribute('aria-expanded')=='false'
        p.keyboard.press('Enter')
        p.keyboard.press('Enter')
        settle(p)
        result={}
        for action in ('Fire','Move'):
            if action=='Move':
                p.locator('#move-action').click()
                settle(p)
            row=snapshot(p)
            assert row['quarter']==quarter and row['body']['height']>=56, row
            memo=p.locator('#text-memo').text_content()
            if width==667:
                assert row['body']['height']=={'Fire':147,'Move':151}[action],row
                # The scrollport alone can pass while a three-column packet
                # still wraps its price over multiple lines or overlaps Copy.
                row['priceLayout']=p.locator('#transfer-amount').evaluate("""n=>{
                  const range=document.createRange();range.selectNodeContents(n);
                  const lines=Array.from(range.getClientRects()),copy=document.querySelector('[data-copy=amount]').getBoundingClientRect();
                  return {lines:lines.length,clear:lines.every(r=>r.right<=copy.left)};
                }""")
                assert row['priceLayout']=={'lines':1,'clear':True},row
            if action=='Fire':
                aim=p.evaluate(MEASURE)
                inspect_clear(aim)
                r=aim['rects']['aim-handle']
                if width==844:
                    assert (r['x'],r['y'])==(218.4375,212.046875),r
                row['handle']=[r[k] for k in ('x','y','width','height')]
                row['aimHits']=len(aim['hits'])
                # Verify the visible tip falls inside the hit target and its
                # rotation agrees with the projected source-to-handle vector.
                row['cue']=p.locator('#aim-handle').evaluate("""n=>{
                  const r=n.getBoundingClientRect(),p=fixture.camera.cellPoint(0);
                  const x=r.x+r.width/2,y=r.y+r.height/2,s=getComputedStyle(n,'::after');
                  const a=Math.atan2(y-p.sy,x-p.sx),expected=parseFloat(n.style.getPropertyValue('--aim-bearing'));
                  return {pointVisible:document.elementFromPoint(x+16*Math.cos(a),y+16*Math.sin(a))===n,
                    painted:s.content!=='none'&&parseFloat(s.borderTopWidth)>0&&s.transform!=='none',
                    alignment:Math.cos(expected-a)};}""")
                assert row['cue']['painted'] and row['cue']['pointVisible'] and row['cue']['alignment']>.999,row
            if width in (667,360,1528):
                p.screenshot(path=output/f'{width}-{action}.jpg',
                             style='#text-memo,.identity-summary{visibility:hidden!important}')
            row['tabs']=wallet_tabs(p)
            assert p.locator('#text-memo').text_content()==memo
            result[action]=row
        if width==1528:
            p.keyboard.press('Escape')
            placement=p.evaluate("""()=>{const c=fixture.camera;fixture.pose(4007,64);
              const site=c.cellPoint(4007);c.pan(innerWidth-40-site.sx,innerHeight/2-site.sy);
              fixture.draw();return fixture.paymentTestArcade.selectTile(4007)}""")
            assert placement
            settle(p)
            distance=p.evaluate("""()=>{const p=fixture.pointCell(4007),r=document.querySelector('#launch-editors').getBoundingClientRect();
              return Math.hypot(Math.max(0,r.left-p.x,p.x-r.right),Math.max(0,r.top-p.y,p.y-r.bottom))}""")
            assert distance<120,distance
            inspect_clear(p.evaluate(MEASURE))
            result['edgeBuildDistance']=distance
        return result
    finally:
        context.close()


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
            results={}
            for width,height in ((667,375),(360,640),(844,390),(812,375),(390,844),(1528,892)):
                results[f'{width}x{height}']=journey(browser,f'http://localhost:{server.server_port}',width,height,args.output)
                (args.output/'results.json').write_text(json.dumps(results,indent=2)+'\n')
            with browser.new_context(viewport={'width':360,'height':640},has_touch=True,
                                     permissions=['clipboard-read','clipboard-write']) as context:
                page=context.new_page()
                page.goto(f'http://localhost:{server.server_port}/?case=landscapeAim&rules20&retain-camera')
                page.wait_for_function('()=>!!window.fixture')
                page.locator('#join-action').click()
                page.locator('#sending-account').fill(page.evaluate('fixture.world().cannons[0].account'))
                page.locator('#remember-account').check()
                page.locator('#identity-save').click()
                settle(page)
                retained_draft(page,args.output)
                readiness_interruptions(page,args.output)
            browser.close()
