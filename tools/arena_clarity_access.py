"""Fresh and returning Rules20 fixture journeys, including real Chromium page zoom."""
import argparse
import functools
import json
import math
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('fixture',type=Path)
p.add_argument('output',type=Path)
args=p.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=args.fixture))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://localhost:{server.server_port}'
rows={}
def check(name,value=True):
    rows[name]=value
    (args.output/'access.json').write_text(json.dumps(rows,indent=2)+'\n')

with sync_playwright() as pw:
    executable=pw.chromium.executable_path
    with tempfile.TemporaryDirectory(dir=args.output) as profile:
        pref=Path(profile)/'Default'/'Preferences'
        pref.parent.mkdir()
        pref.write_text(json.dumps({'partition':{'default_zoom_level':{'x':math.log(2)/math.log(1.2)}}}))
        zoom=pw.chromium.launch_persistent_context(profile,executable_path=executable,headless=True,chromium_sandbox=True,no_viewport=True,args=['--window-size=680,720'])
        page=zoom.pages[0]
        page.goto(origin+'/?case=clarityEmpty&rules20&arrival')
        page.wait_for_function('()=>!!window.fixture')
        assert page.evaluate('devicePixelRatio===2 && innerWidth===outerWidth/2')
        expect(page.locator('#welcome-explore')).to_be_in_viewport()
        page.locator('#welcome-explore').click()
        assert page.evaluate('fixture.summary().cannons===0 && fixture.proposal().cell===null')
        page.locator('#join-action').click()
        page.locator('#sending-account').fill('INVALID')
        page.locator('#identity-save').click()
        assert page.locator('#identity-note').text_content()
        page.locator('#identity-form summary').click()
        page.locator('#identity-subaccount').focus()
        for i in range(12):
            page.keyboard.press('Tab')
            assert page.evaluate("!document.activeElement.closest('.compass,.camera-controls,.arena-header')")
        expect(page.locator('#close-panel')).to_be_in_viewport()
        page.keyboard.press('Escape')
        check('native_zoom_and_empty_arrival',page.evaluate('[innerWidth,innerHeight,devicePixelRatio]'))
        zoom.close()
    browser=pw.chromium.launch(headless=True,executable_path=executable,chromium_sandbox=True)
    denied=browser.new_context()
    denied.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('unavailable')}})")
    page=denied.new_page()
    page.goto(origin+'/?case=clarityEmpty&rules20&arrival')
    page.wait_for_function('()=>!!window.fixture')
    expect(page.locator('#welcome-view')).to_be_visible()
    page.keyboard.press('Escape')
    page.evaluate('fixture.paymentTestArcade.firstVisit()')
    expect(page.locator('dialog[open]')).to_have_count(0)
    check('storage_unavailable_session_dismissal')
    denied.close()
    ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce',permissions=['clipboard-write'])
    page=ctx.new_page()
    page.goto(origin+'/?case=rules20Mobile&rules20')
    page.wait_for_function('()=>!!window.fixture')
    page.locator('#join-action').click()
    account=page.evaluate('fixture.world().cannons[0].account')
    page.locator('#sending-account').fill(account)
    page.locator('#identity-save').click()
    page.wait_for_function("()=>document.querySelector('#workspace').hidden")
    home=page.locator('#centre-cannon')
    expect(home).to_have_accessible_name('My cannon')
    box=home.bounding_box()
    assert min(box['width'],box['height'])>=44
    touch=ctx.new_cdp_session(page)
    touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+22,'y':box['y']+22}]})
    page.wait_for_timeout(650)
    hint=home.locator('#cannon-hint')
    expect(hint).to_be_visible()
    expect(hint).to_have_text('My cannon')
    assert hint.evaluate('n=>{const r=n.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight}')
    touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    check('touch_hold_and_target',box)
    for q in range(4):
        page.keyboard.press('Escape')
        page.evaluate("""q=>{const c=fixture.camera;fixture.shell.controller.cancel();c.angle=-q*Math.PI/2;c.scale=42;c.centre(400,400);fixture.draw()}""",q)
        home.click()
        page.wait_for_function("()=>fixture.summary().selected!==null && !document.querySelector('#workspace').inert && !document.querySelector('#locate-context').offsetWidth")
        page.wait_for_function('()=>{const p=fixture.point(fixture.summary().selected);return p.x>0 && p.x<innerWidth && p.y>0 && p.y<innerHeight}')
        assert page.evaluate('fixture.camera.quarter')==q
    check('one_cannon_shortcut_four_orientations')
    page.keyboard.press('Escape')
    page.evaluate("fixture.render('fieldGuide')")
    account=page.evaluate('fixture.world().cannons[0].account')
    page.locator('#identify-button').click()
    page.locator('#menu-account').click()
    page.locator('#change-account').click()
    page.locator('#sending-account').fill(account)
    page.locator('#identity-save').click()
    page.locator('#account-cannons button').first.click()
    page.locator('[data-copy=text]').click()
    page.wait_for_function('()=>fixture.records().length>0')
    history=page.evaluate('fixture.records()')
    assert len(history)>0
    page.locator('#identify-button').click()
    page.locator('#menu-account').click()
    page.locator('#identity-forget').click()
    expect(page.locator('#sending-account')).to_be_focused()
    page.keyboard.press('Escape')
    home.focus()
    page.keyboard.press('Enter')
    expect(page.locator('#own-cannons')).to_have_text('Declare a sending account to find your structures.')
    expect(page.locator('#own-cannons button')).to_have_count(0)
    page.keyboard.press('Escape')
    expect(home).to_be_focused()
    page.locator('#identify-button').click()
    page.locator('#menu-account').click()
    page.locator('#sending-account').fill(account)
    page.locator('#identity-save').click()
    assert page.evaluate('fixture.records()')==history
    cannon=page.locator('#account-cannons button')
    expect(cannon).to_have_count(2)
    assert 'Connected Balls' in cannon.first.text_content()
    cannon.last.click()
    page.wait_for_function("()=>!document.querySelector('#workspace').inert")
    page.evaluate("fixture.publish('fieldGuide','initial')")
    assert home.locator('svg').count()==1
    check('forget_restore_saved_instructions_and_account_navigation')
    ctx.close()
    browser.close()
