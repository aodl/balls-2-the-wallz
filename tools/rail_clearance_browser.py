"""Measure the structure rail with native input against a disposable Rules20 fixture."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from payment_pane_browser import settle

SIZES = ((320,640),(360,640),(390,844),(667,375),(844,390),(1024,600),(1280,720),(1528,892))
LAUNCHERS = ('centre-cannon', 'diverter-launcher', 'reservoir-launcher')
# Sample rectangular control edges away from intentionally rounded corners.
TARGET = """n=>{
 const r=n.getBoundingClientRect(), pts=[[.5,.5],[0,.5],[1,.5],[.5,0],[.5,1]];
 const hits=pts.flatMap(([a,b])=>[.5,1,2].map(d=>{
  const x=r.left+d+(r.width-2*d)*a,y=r.top+d+(r.height-2*d)*b;
  return n.contains(document.elementFromPoint(x,y));
 }));
 return {rect:r.toJSON(),hits};
}"""

def declare(page, url):
    page.goto(url)
    page.wait_for_function('()=>!!window.fixture')
    page.locator('#join-action').click()
    page.locator('#sending-account').fill(page.evaluate('fixture.world().cannons[0].account'))
    page.locator('#remember-account').check()
    page.locator('#identity-save').click()
    expect(page.locator('#workspace')).to_be_hidden()


def snapshot(page):
    return page.evaluate("""()=>({source:document.querySelector('#panel-title').textContent,
      memo:document.querySelector('#text-memo').textContent,
      ready:document.querySelector('#transfer-controls').dataset.paymentReady,
      copyEnabled:!document.querySelector('[data-copy=text]').disabled && document.querySelector('[data-copy=text]').getAttribute('aria-disabled')!=='true',
      handoff:Boolean(fixture.paymentTestArcade.paymentInstructions()),
      records:fixture.records().length})""")


def suite(browser, url, out, baseline):
    failures = []
    rows = {}
    def record(key, data, passed):
        rows[key] = dict(data=data, passed=bool(passed))
        (out/'observations.json').write_text(json.dumps(rows,indent=2)+'\n')
        if not passed:
            failures.append(key)

    for width,height in SIZES:
        page=browser.new_page(viewport=dict(width=width,height=height), reduced_motion='reduce',has_touch=True)
        size=f'{width}x{height}'
        declare(page,url)
        page.reload()
        page.wait_for_function("()=>!!window.fixture && !document.querySelector('#centre-cannon').hidden")
        touch=page.context.new_cdp_session(page)
        for font in ('','20px'):
            page.evaluate('v=>document.documentElement.style.fontSize=v',font)
            settle(page)
            controls=page.locator('.camera-controls button,#structure-rail button:visible')
            targets=controls.evaluate_all('ns=>ns.map('+TARGET+')')
            a,b=[page.locator(s).bounding_box() for s in ('#structure-rail','.camera-controls')]
            gap=max(a['x']-b['x']-b['width'],b['x']-a['x']-a['width'],b['y']-a['y']-a['height'],a['y']-b['y']-b['height'])
            if width==844 and not font:
                page.screenshot(path=out/'landscape-camera.jpg',clip={'x':0,'y':int(min(a['y'],b['y']))-5,'width':245,'height':height-int(min(a['y'],b['y']))+5})
            record(f'{size}-camera-{font}',dict(gap=gap,targets=targets),gap>=4 and all(all(t['hits']) for t in targets))
            if not baseline:
                page.evaluate("fixture.cycleRecord('2000000000000','8000000000','Controlled settled net decline.')")
                settle(page)
                chip=page.locator('#cycles-display')
                values=chip.evaluate("""n=>{const chip=n.getBoundingClientRect();
                    return Object.fromEntries(['cycles-balance','cycles-burn'].map(id=>{
                        const el=document.getElementById(id), range=document.createRange();
                        range.selectNodeContents(el);
                        return [id,{text:el.textContent,contained:[...range.getClientRects()].some(r=>r.width>0) &&
                            [...range.getClientRects()].every(r=>r.left>=chip.left && r.right<=chip.right &&
                                r.top>=chip.top && r.bottom<=chip.bottom)}];
                    }));}""")
                target=chip.evaluate(TARGET)
                record(f'{size}-resources-{font}',dict(values=values,target=target),
                       [v['text'] for v in values.values()]==['2.00T','~8B/d'] and
                       all(v['contained'] for v in values.values()) and all(target['hits']))
                page.evaluate("fixture.cycleRecord(null,null,'')")
        page.evaluate("document.documentElement.style.fontSize=''")
        for launcher in (*LAUNCHERS,'audio-button'):
            button=page.locator('#'+launcher)
            # Tab from the preceding visible control to exercise focus-visible.
            button.focus()
            page.keyboard.press('Shift+Tab')
            page.keyboard.press('Tab')
            expect(button).to_be_focused()
            hint=button.locator('[aria-hidden=true]:not(svg)').last
            label=button.get_attribute('aria-label')
            visible=hint.count() and hint.is_visible() and hint.inner_text()==label
            def revealed():
                if not hint.count() or not hint.is_visible():
                    return False
                return hint.evaluate("""n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&getComputedStyle(n).pointerEvents==='none'}""")
            keyboard=bool(visible and revealed())
            if width==360:
                page.screenshot(path=out/f'focus-{launcher}.jpg',clip={'x':0,'y':50,'width':260,'height':245})
            page.keyboard.press('Tab')
            button.hover()
            hover=revealed()
            page.mouse.move(width-2,height//2)
            box=button.bounding_box()
            point=dict(x=box['x']+22,y=box['y']+22)
            previous=button.get_attribute('aria-pressed')
            touch.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[point]))
            page.wait_for_timeout(620)
            held=revealed()
            touch.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
            idle=page.locator('#workspace').is_hidden() and button.get_attribute('aria-pressed')==previous
            record(f'{size}-hint-{launcher}',dict(label=label,keyboard=keyboard,hover=hover,held=held,idle=idle),
                   keyboard and hover and held and idle)
            if not idle:
                page.keyboard.press('Escape')
            if launcher=='audio-button':
                continue
            button.focus()
            page.keyboard.press('Enter')
            row=page.locator('#roster-view button:visible').first
            expect(row).to_be_focused()
            settle(page)
            for repeat in range(2):
                page.evaluate('fixture.draw()')
                close=page.locator('#close-panel').evaluate(TARGET)
                box=page.locator('#workspace').bounding_box()
                content=page.locator('#roster-view button:visible').evaluate_all("""nodes=>nodes.flatMap(n=>{const r=n.getBoundingClientRect();return [...n.querySelectorAll('strong,span')].map(el=>{
                  const range=document.createRange();range.selectNodeContents(el);
                  return {text:el.textContent,visible:[...range.getClientRects()].every(b=>b.left>=r.left&&b.right<=Math.min(innerWidth,r.right)&&b.bottom<=r.bottom)}
                })})""")
                record(f'{size}-{launcher}-{repeat}',dict(box=box,close=close,content=content),
                       box['x']+box['width']<=width and all(close['hits']) and all(t['visible'] for t in content))
            if width in (320,360):
                page.screenshot(path=out/f'{size}-{launcher}.jpg')
            page.keyboard.press('Escape')
            expect(button).to_be_focused()
            button.click()
            expect(row).to_be_visible()
            page.keyboard.press('Escape')
        page.locator('#status-button').click()
        page.get_by_text('Verification and operation',exact=True).click()
        settle(page)
        boxes=page.evaluate("""()=>{const pane=document.querySelector('#workspace').getBoundingClientRect();
          return [...document.querySelectorAll('#structure-rail button,.camera-controls button,#board-compass button,#minimap')].map(n=>{
            const r=n.getBoundingClientRect();return {id:n.id,area:Math.max(0,Math.min(pane.right,r.right)-Math.max(pane.left,r.left))*Math.max(0,Math.min(pane.bottom,r.bottom)-Math.max(pane.top,r.top))};
          })}""")
        record(f'{size}-status',boxes,not any(r['area'] for r in boxes))
        if width in (320,360,844):
            page.screenshot(path=out/f'{size}-status.jpg')
        page.keyboard.press('Escape')
        for kind,launcher in zip(('cannons','diverters'),LAUNCHERS):
            page.locator('#'+launcher).click()
            page.locator('#own-'+kind+' button').first.click()
            settle(page)
            before=snapshot(page)
            # Pan the arena with its overview map, retaining the open proposal.
            mini=page.locator('#minimap').bounding_box()
            page.mouse.click(mini['x']+mini['width']*0.74,mini['y']+mini['height']/2)
            locate=page.locator('#locate-context')
            expect(locate).to_be_visible()
            settle(page)
            target=locate.evaluate(TARGET)
            label=locate.inner_text()
            r=target['rect']
            point=(30,148) if width in (320,360) and r['left']<30<r['right'] and r['top']<148<r['bottom'] else (r['left']+2,r['top']+r['height']/2)
            page.mouse.click(*point)
            settle(page)
            after=snapshot(page)
            record(f'{size}-locate-{kind}',dict(target=target,label=label,point=point,before=before,after=after),
                   label==('Locate cannon' if kind=='cannons' else 'Locate Diverter') and all(target['hits']) and before==after and before['ready']=='true' and before['memo'] and before['handoff'] and before['copyEnabled'] and locate.is_hidden())
            if kind=='diverters' and width in (320,360):
                # UX-12: the canvas can move without a resize notification.
                # Use a whole-pixel offset so pointer rounding cannot change the destination.
                dx,dy=round(mini['width']*.74),round(mini['height']/2)
                def pan():
                    box=page.locator('#minimap').bounding_box()
                    page.mouse.click(box['x']+dx,box['y']+dy)
                    settle(page)
                    return box,page.evaluate('[fixture.camera.x,fixture.camera.y]')
                initial,destination=pan()
                locate.click()
                settle(page)
                expect(locate).to_be_hidden()
                other=360 if width==320 else 320
                page.set_viewport_size(dict(width=other,height=height))
                settle(page)
                shifted,actual=pan()
                record(f'{size}-overview-to-{other}',dict(before=initial,after=shifted,expected=destination,actual=actual),
                       shifted['x']!=initial['x'] and shifted['width']==initial['width'] and shifted['height']==initial['height']
                       and actual==destination and locate.is_visible() and snapshot(page)==before)
            page.keyboard.press('Escape')
        page.close()
    for start,end in [((844,390),(320,640)),((1528,892),(360,640))]:
        page=browser.new_page(viewport=dict(zip(('width','height'),start)),reduced_motion='reduce')
        declare(page,url)
        page.locator('#centre-cannon').click()
        page.locator('#own-cannons button').first.click()
        settle(page)
        # Set the retained composition in board coordinates. All navigation,
        # quantity, Shout and recovery inputs below use browser controls.
        # Align the controlled camera by a fraction of a pixel so an integer
        # native pointer coordinate represents the reviewed canonical bearing.
        point=page.evaluate("""()=>{const c=fixture.camera,src=c.cellPoint(fixture.world().cannons[0].cell);
          const angle=40.45*Math.PI/180,end=c.screen(src.x+2*Math.cos(angle),src.y+2*Math.sin(angle));
          const x=Math.round(end.x),y=Math.round(end.y);
          c.pan(x-end.x,y-end.y);fixture.draw();return {x,y};
        }""")
        settle(page)
        handle=page.locator('#aim-handle').bounding_box()
        page.mouse.move(handle['x']+22,handle['y']+22)
        page.mouse.down()
        page.mouse.move(point['x'],point['y'],steps=5)
        page.mouse.up()
        expect(page.locator('#text-memo')).to_have_text('FIRE 1 40.45 1')
        for _ in range(2):
            page.locator('#quantity-plus').click()
        page.locator('#war-cry').fill('EDGE REVIEW')
        page.locator('#war-cry').press('Tab')
        expected=snapshot(page)
        for _ in range(4):
            page.locator('[data-board-quarter="1"]').click()
            settle(page)
            assert snapshot(page)==expected, snapshot(page)
        for launcher in ('diverter-launcher','centre-cannon'):
            page.locator('#'+launcher).click()
            page.locator('#roster-view button:visible').first.click()
            settle(page)
        assert snapshot(page)==expected and expected['memo']=='FIRE 1 40.45 3|EDGE REVIEW' and expected['ready']=='true' and expected['copyEnabled'] and expected['handoff'], (expected,snapshot(page))
        if start[0]==1528:
            page.locator('[data-board-quarter="2"]').click()
            settle(page)
        page.evaluate("""()=>{const c=fixture.camera,p=c.cellPoint(fixture.world().cannons[0].cell);
          c.pan(innerWidth*.84-p.sx,innerHeight*.45-p.sy);fixture.draw()}""")
        assert page.locator('#locate-context').is_hidden()
        page.set_viewport_size(dict(zip(('width','height'),end)))
        locate=page.locator('#locate-context')
        expect(locate).to_be_visible()
        settle(page)
        target=locate.evaluate(TARGET)
        page.screenshot(path=out/f'warm-{end[0]}-locate.jpg')
        owner=page.evaluate('document.elementFromPoint(30,148).closest("button")?.id')
        page.mouse.click(30,148)
        settle(page)
        after=snapshot(page)
        record(f'warm-{start}-{end}',dict(before=expected,target=target,oldPointOwner=owner,after=after),
               owner=='locate-context' and all(target['hits']) and locate.is_hidden() and after==expected)
        page.close()
    print('Failing observations:',failures,flush=True)
    if not baseline:
        assert not failures, failures


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fixture',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--baseline',action='store_true')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=args.fixture)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(chromium_sandbox=True)
            suite(browser,f'http://127.0.0.1:{server.server_port}/?case=fieldGuide&rules20',args.output,args.baseline)
            browser.close()

if __name__=='__main__':
    main()
