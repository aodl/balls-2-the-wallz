"""Exercise the production cold landscape aim pose using the Rules20 browser fixture."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from initial_cannon_aim_browser import first_pose, aim_to_pinch

MEASURE = """()=>{
  const ids=['aim-handle','aim-ring','launch-editors','war-cry-editor','quantity-controls','workspace'];
  const nodes=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
  const rects=Object.fromEntries(ids.map(id=>[id,nodes[id].getBoundingClientRect().toJSON()]));
  const hit=(r,x,y)=>document.elementFromPoint(r.left+r.width*x,r.top+r.height*y);
  const handle=rects['aim-handle'];
  const grid=[.2,.35,.5,.65,.8];
  const hits=grid.flatMap(x=>grid.filter(y=>Math.hypot(x-.5,y-.5)<.45)
    .map(y=>hit(handle,x,y)?.id??null));
  const stack=document.elementsFromPoint(handle.x+22,handle.y+22).map(n=>n.id||n.tagName);
  const editorHits=['war-cry','quantity-minus','quantity-plus'].map(id=>{
    const node=document.getElementById(id),r=node.getBoundingClientRect();
    return r.width>0&&node.contains(hit(r,.5,.5));
  });
  const {x,y,scale,quarter}=fixture.camera;
  return {rects,hits,stack,editorHits,pose:[x,y,scale,quarter],intent:fixture.proposal(),layout:fixture.shell.layoutState()};
}"""


def enter(page, url, width, *, start_scale=None, single=False):
    page.on("pageerror",lambda error:print(error,flush=True))
    case='landscapeAimSingle' if single else 'landscapeAim'
    page.goto(f'{url}/?case={case}&rules20')
    page.wait_for_function("()=>!!window.fixture")
    page.locator('#join-action').click()
    page.locator('#sending-account').fill(page.evaluate('fixture.world().cannons[0].account'))
    page.locator('#identity-save').click()
    page.wait_for_function('()=>!fixture.shell.controller.active')
    if start_scale is not None:
        page.evaluate("s=>{fixture.camera.scale=s;fixture.draw()}",start_scale)
    page.locator('#centre-cannon').click()
    if not single:
        page.locator('#own-cannons').get_by_role('button',name='Cannon #1 ·',exact=False).click()
    page.wait_for_function("()=>!fixture.shell.controller.active&&fixture.camera.viewport.width===innerWidth")
    page.wait_for_function("()=>{const s=fixture.shell.layoutState();return !s.dirty&&!s.pendingFrame&&s.revision===s.committedRevision}")
    return page.evaluate(MEASURE)


def inspect_clear(row):
    r=row['rects']['aim-handle']
    assert r['width']==r['height']==44, row
    assert all(hit=='aim-handle' for hit in row['hits']),row
    assert all(row['editorHits']),row


def matrix(browser,url,output):
    rows=[]
    for width,height in ((844,390),(812,375),(667,375),(390,844)):
        ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=True,
            record_video_dir=output/'touch' if width==844 else None)
        page=ctx.new_page()
        page.set_default_timeout(15000)
        try:
            first=enter(page,url,width,start_scale=88 if width==844 else None,single=width==812)
            rows.append({'size':[width,height],'stage':'cold','row':first})
            inspect_clear(first)
            if width==844:
                aim_to_pinch(page,first_pose(page))
                page.locator('[data-board-quarter="1"]').click()
                for _ in range(6):
                    page.wait_for_timeout(60)
                    rows.append({'size':[width,height],'stage':'rotation sample','row':page.evaluate(MEASURE)})
                page.wait_for_function("()=>!fixture.shell.controller.active")
                # A deliberate pan near the left edge keeps the entire target
                # in the viewport, without asking Focus to repair the pose.
                page.evaluate("""()=>{
                   const p=fixture.camera.cellPoint(0);
                   fixture.camera.pan(110-p.sx,148-p.sy);
                   fixture.draw();
                }""")
                rows.append({'size':[width,height],'stage':'near left edge','row':page.evaluate(MEASURE)})
                page.locator('#focus-cannon').click()
                page.wait_for_function("()=>!fixture.shell.controller.active")
            for q in range(4):
                current=page.evaluate('fixture.camera.quarter')
                turn=(current-q)%4
                if turn:
                    page.locator(f'[data-board-quarter="{turn}"]').click()
                # Preserve the compass's camera accommodation before testing
                # headings. Heading edits themselves must leave the pose fixed.
                page.wait_for_function("""q=>fixture.camera.quarter===q &&
                  !fixture.shell.controller.active && !fixture.shell.layoutState().pendingFrame""",arg=q)
                pose=page.evaluate('[fixture.camera.x,fixture.camera.y,fixture.camera.scale]')
                for heading in range(0,360,45):
                    page.evaluate("""heading=>{
                      fixture.paymentTestArcade.setHeading(heading);
                      fixture.draw();
                    }""",heading)
                    row=page.evaluate(MEASURE)
                    assert row['pose'][:3]==pose,(q,heading,pose,row['pose'])
                    rows.append({'size':[width,height],'q':q,'heading':heading,'row':row})

            # Add the signed control footprint without authorizing a transfer.
            if width==844:
                page.evaluate("""()=>{
                  const pay=document.createElement('div');
                  pay.className='direct-pay-controls';
                  pay.innerHTML='<button id="direct-pay" disabled>Pay</button><small id="direct-fee">Transfer fee 0.0001 ICP extra</small>';
                  document.getElementById('prepared-card').append(pay);
                  fixture.draw();
                }""")
                rows.append({'size':[width,height],'stage':'signed control geometry','row':page.evaluate(MEASURE)})
                page.evaluate("document.querySelector('.direct-pay-controls').remove();fixture.draw()")
            shout=page.locator('#war-cry')
            shout.fill('Review π')
            shout.evaluate("n=>{window.heldShout=n;n.setSelectionRange(2,5)}")
            page.evaluate("fixture.publish(new URLSearchParams(location.search).get('case'),'initial',true);fixture.draw()")
            original=page.locator('#text-memo').text_content()
            rows.append({'size':[width,height],'stage':'focused refresh','row':page.evaluate(MEASURE)})
            page.set_viewport_size({'width':320,'height':300})
            expect(page.locator('#aim-handle')).to_be_hidden()
            assert shout.evaluate("""n=>{const r=n.getBoundingClientRect();return n===heldShout&&n===document.activeElement
             &&n.selectionStart===2&&n.selectionEnd===5&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}""")
            page.set_viewport_size({'width':width,'height':height})
            expect(page.locator('#aim-handle')).to_be_visible()
            assert shout.evaluate("n=>n===heldShout&&n.value==='Review π'&&n.selectionStart===2&&n.selectionEnd===5")
            assert page.locator('#text-memo').text_content()==original
            rows.append({'size':[width,height],'stage':'keyboard return','row':page.evaluate(MEASURE)})
        finally:
            (output/'matrix.json').write_text(json.dumps(rows,indent=2)+'\n')
            ctx.close()
    for case in rows:
        try:inspect_clear(case['row'])
        except AssertionError as error:raise AssertionError(case) from error


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fixture',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--baseline',action='store_true')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=args.fixture)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        url=f'http://localhost:{server.server_port}'
        with sync_playwright() as pw:
            b=pw.chromium.launch(chromium_sandbox=True)
            p=b.new_page(viewport={'width':844,'height':390},has_touch=True)
            row=enter(p,url,844,start_scale=88)
            (args.output/'cold-production-pose.json').write_text(json.dumps(row,indent=2)+'\n')
            p.screenshot(path=args.output/'cold-production-pose.png',mask=[p.locator('.panel-content')])
            if args.baseline:
                assert row['stack'][0] in ('war-cry-editor','war-cry','launch-editors'),row
            else:
                inspect_clear(row)
                matrix(b,url,args.output)
            b.close()
        server.shutdown()


if __name__=='__main__':
    main()
