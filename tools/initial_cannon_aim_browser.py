"""Measure the first settled Fire pose before any resize, Focus or locator repair."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

from fluid_playability_browser import settled_panel


def first_pose(page):
    page.wait_for_function("""() => fixture.summary().selected !== null &&
      !fixture.shell.controller.active && !document.querySelector('#aim-handle').hidden""")
    settled_panel(page)
    return page.evaluate("""() => {
      const handle = document.querySelector('#aim-handle'), rect = handle.getBoundingClientRect();
      const x = rect.x + rect.width/2, y = rect.y + rect.height/2;
      const hits = [[0,0],[-15,0],[15,0],[0,-15],[0,15]].map(([dx,dy]) => {
        const node = document.elementFromPoint(x+dx,y+dy);
        return node?.id || node?.className;
      });
      const source = fixture.point(fixture.summary().selected);
      const panel = document.querySelector('#workspace').getBoundingClientRect();
      const clear = source.x+60<=panel.left || source.x-60>=panel.right ||
                    source.y+60<=panel.top || source.y-60>=panel.bottom;
      return {x,y,hits,clear,quarter:fixture.camera.quarter,pose:fixture.summary().camera,
        panel:document.querySelector('#workspace').getBoundingClientRect().toJSON()};
    }""")


def aim_to_pinch(page, pose):
    x, y = pose['x'], pose['y']
    other = page.evaluate("""([x,y]) => {
      for(let v=145;v<innerHeight-100;v+=25)for(let u=25;u<innerWidth-40;u+=23)
        if(Math.hypot(u-x,v-y)>105 && document.elementFromPoint(u,v)?.id==='board')return [u,v];
    }""", [x,y])
    assert other, 'second finger needs exposed arena'
    session = page.context.new_cdp_session(page)
    def touch(kind, *points):
        session.send('Input.dispatchTouchEvent', {'type':kind, 'touchPoints':[
            {'id':i,'x':px,'y':py} for i, (px,py) in enumerate(points,1)]})
    before = page.evaluate('fixture.proposal().degrees')
    quantity = page.locator('#quantity-count').inner_text()
    touch('touchStart', (x,y))
    touch('touchMove', (x+15,y-14))
    page.wait_for_function('d=>fixture.proposal().degrees!==d', arg=before)
    memo = page.locator('#text-memo').text_content()
    scale = page.evaluate('fixture.camera.scale')
    touch('touchStart', (x+15,y-14), other)
    touch('touchMove', (x+30,y+12), other)
    touch('touchEnd')
    page.wait_for_function('s=>fixture.camera.scale!==s', arg=scale)
    assert page.locator('#text-memo').text_content()==memo
    assert page.locator('#quantity-count').inner_text()==quantity
    session.detach()


def journey(browser, url, width, height, quarter, route, number):
    case_label = (width,height,route,number,quarter)
    scene = 'rules20Mobile' if route == 'shortcut' else 'fieldGuide'
    ctx = browser.new_context(viewport={'width':width, 'height':height}, has_touch=True)
    try:
        page = ctx.new_page()
        page.goto(f'{url}/?case={scene}&rules20')
        page.wait_for_function('()=>!!window.fixture')
        page.locator('#join-action').click()
        page.locator('#sending-account').fill(page.evaluate('fixture.world().cannons[0].account'))
        page.locator('#identity-save').click()
        page.wait_for_function("()=>document.querySelector('#workspace').hidden")
        # Declaring the fixture account queues its returning-territory camera.
        # Finish that navigation before establishing the recorded start pose.
        page.evaluate('fixture.draw()')
        page.wait_for_function('()=>!fixture.shell.controller.active')
        # Start relative to the fixture Cannon using the owner's recorded North
        # camera offset from its cell centre. No camera assistance after selection.
        page.evaluate("""([q,n,board])=>{
          const c=fixture.camera, p=c.cellPoint(fixture.world().cannons.find(v=>v.id===n).cell);
          c.angle=-q*Math.PI/2; c.scale=88;
          c.centre(p.x+(board?0:2.7681537608360713),p.y+(board?0:-0.28526188519663265));
          fixture.draw();
        }""", [quarter,number,route=='board'])
        if route == 'board':
            point = page.evaluate('id=>fixture.point(id)', number)
            assert page.evaluate('p=>document.elementFromPoint(p.x,p.y)===document.querySelector("#board")',point), (case_label,point)
            page.mouse.click(point['x'],point['y'])
        elif route == 'account':
            page.locator('#identify-button').click()
            page.locator('#menu-account').click()
            page.locator('#account-cannons button').nth(number-1).click()
        else:
            page.locator('#centre-cannon').click()
            if route == 'roster':
                page.locator('#own-cannons button').nth(number-1).click()

        pose = first_pose(page)
        assert pose['clear'] and pose['hits'] == ['aim-handle']*5, (route, width, quarter, pose)
        assert pose['quarter']==quarter and page.evaluate('fixture.summary().selected')==number
        # Use real pointer capture, not synthetic events dispatched to a hidden handle.
        memo = page.locator('#text-memo')
        before = memo.text_content()
        x,y = pose['x'],pose['y']
        page.mouse.move(x,y)
        page.mouse.down()
        assert page.evaluate("document.querySelector('#board').hasPointerCapture(1)")
        page.mouse.move(x+26,y+16,steps=3)
        page.mouse.up()
        assert not page.evaluate("document.querySelector('#board').hasPointerCapture(1)")
        after = memo.text_content()
        assert after and after != before, (route, before, after)
        quantity = page.locator('#quantity-count').inner_text()
        page.evaluate("scene=>{fixture.publish(scene,'initial',true);fixture.draw()}", scene)
        assert memo.text_content()==after and page.locator('#quantity-count').inner_text()==quantity
        refreshed = first_pose(page)
        assert refreshed['pose']==pose['pose'], (case_label, pose, refreshed)
        if route == 'roster' and quarter == 0:
            board = page.locator('#board')
            board.focus()
            for _ in range(7):
                board.press('ArrowDown')
                page.wait_for_function('()=>!fixture.shell.controller.active')
            shifted = first_pose(page)
            assert shifted['pose'] != pose['pose'] and shifted['clear'], shifted
            page.evaluate("fixture.publish('fieldGuide','initial',true);fixture.draw()")
            assert first_pose(page)['pose']==shifted['pose']
            for _ in range(20):
                if page.locator('#locate-context').is_visible():
                    break
                board.press('ArrowRight')
                page.wait_for_function('()=>!fixture.shell.controller.active')
            page.locator('#locate-context').click()
            assert first_pose(page)['hits']==['aim-handle']*5
            assert memo.text_content()==after
        if route == 'shortcut':
            page.evaluate("document.documentElement.style.fontSize='24px'")
            enlarged = first_pose(page)
            assert enlarged['clear'], enlarged
            assert page.locator('.panel-scroll').first.evaluate(
                'n=>n.scrollHeight>240 && n.scrollHeight===n.clientHeight')
        if route == 'roster' and quarter == 1:
            aim_to_pinch(page, first_pose(page))
        if width == 320:
            page.set_viewport_size({'width':320,'height':350})
            page.wait_for_function("()=>document.querySelector('#aim-handle').hidden")
            scroll = page.locator('.panel-scroll').first
            assert scroll.evaluate('n=>n.clientHeight>=Math.min(116,n.scrollHeight)')
            page.set_viewport_size({'width':width,'height':height})
            assert first_pose(page)['hits']==['aim-handle']*5 and memo.text_content()==after
        return pose
    finally:
        ctx.close()


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fixture', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    cases = [(390,844,0,'roster',1), (390,844,1,'roster',2),
             (320,640,2,'account',1), (412,915,3,'shortcut',1),
             (390,844,0,'board',1), (1200,800,3,'roster',2)]
    with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=args.fixture)) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(chromium_sandbox=True)
            rows = []
            for case in cases:
                row = journey(browser,f'http://localhost:{server.server_port}',*case)
                rows.append({'case':case,**row})
                args.output.write_text(json.dumps(rows,indent=2)+'\n')
            browser.close()
        server.shutdown()
