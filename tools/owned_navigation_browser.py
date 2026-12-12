"""Measure the HUD overlays and owned-structure navigation in a populated fixture."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from payment_pane_browser import settle

HIT = """n=>{const {x,y,width,height}=n.getBoundingClientRect();
    return n.contains(document.elementFromPoint(x+width/2,y+height/2))}"""
CROP = '#text-memo,.identity-summary,#transfer-amount{visibility:hidden!important}'


def open_fixture(browser, url, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    page.goto(url)
    page.wait_for_function('()=>!!window.fixture')
    return page


def reorient_inputs(page, output):
    page.locator('#join-action').click()
    page.locator('#sending-account').fill(page.evaluate('fixture.world().cannons[0].account'))
    page.locator('#identity-save').click()
    expect(page.locator('#workspace')).to_be_hidden()
    diverter = page.locator('#diverter-launcher')
    row = page.locator('#own-diverters button').first
    handle = page.locator('#aim-handle')
    memo = page.locator('#text-memo')
    prompt = page.locator('#action-prompt')
    directions = dict(NW=('N', 225), NE=('E', 315), SE=('S', 45), SW=('W', 135))
    results = {}

    def select_diverter():
        diverter.click()
        row.click()
        page.evaluate('fixture.shell.controller.cancel();fixture.pose(2002,64)')
        settle(page)

    def facing(current, proposed):
        expect(prompt).to_have_text(f'Current {directions[current][0]} · Proposed {directions[proposed][0]}')
        expect(memo).to_have_text(f'DROT 1 {directions[proposed][0]}')
        assert page.evaluate('fixture.proposal().worldAngle') == str(directions[proposed][1])
        return memo.text_content()

    def aim(proposed):
        expect(handle).to_be_visible()
        assert handle.evaluate(HIT)
        start = handle.bounding_box()
        end = page.evaluate("""degrees=>{
          const camera=fixture.camera,p=camera.cellPoint(fixture.world().deflectors[0].cell);
          const radians=degrees*Math.PI/180;
          return camera.screen(p.x+Math.cos(radians),p.y+Math.sin(radians));
        }""", directions[proposed][1])
        page.mouse.move(start['x']+start['width']/2,start['y']+start['height']/2)
        page.mouse.down()
        page.mouse.move(end['x'],end['y'],steps=8)
        page.mouse.up()

    def select_cannon():
        page.locator('#centre-cannon').click()
        page.locator('#own-cannons button').first.click()
        expect(page.locator('#panel-title')).to_have_text('Cannon #1')

    def switch_structure():
        select_cannon()
        select_diverter()

    def switch_action():
        move = page.locator('#move-action')
        expect(move).to_be_enabled()
        move.click()
        expect(move).to_have_attribute('aria-pressed','true')
        page.locator('#reorient-action').click()

    def publish(phase):
        page.evaluate("phase=>fixture.publish('fieldGuide',phase,true)",phase)

    def withhold():
        expect(page.locator('#transfer-controls')).to_have_attribute('data-payment-ready','false')
        assert page.evaluate('fixture.paymentTestArcade.paymentInstructions()===null')

    publish('NW')
    select_diverter()
    results['default'] = facing('NW','NE')
    select_cannon()
    publish('SW')
    select_diverter()
    results['untouchedAfterPublication'] = facing('SW','NW')
    select_cannon()
    publish('NW')
    select_diverter()
    facing('NW','NE')
    aim('SE')
    results['pointer'] = facing('NW','SE')
    switch_structure()
    results['pointerAfterStructureSwitch'] = facing('NW','SE')
    switch_action()
    results['pointerAfterActionSwitch'] = facing('NW','SE')
    page.locator('[data-board-quarter="1"]').click()
    settle(page)
    results['pointerAfterCameraTurn'] = facing('NW','SE')
    page.locator('[data-deflector-orientation=SW]').click()
    switch_action()
    switch_structure()
    results['button'] = facing('NW','SW')
    handle.press('ArrowLeft')
    switch_action()
    switch_structure()
    results['keyboard'] = facing('NW','SE')
    page.evaluate("fixture.status({worldReady:true,verified:true,fresh:false})")
    expect(page.locator('[data-copy=text]')).to_have_attribute('aria-disabled','true')
    withhold()
    page.evaluate("fixture.status({worldReady:true,resolved:{canPrepare:true,kind:'playing',label:'Live'}})")
    facing('NW','SE')
    publish('SE')
    expect(prompt).to_have_text('Current S · Proposed S')
    expect(memo).to_have_text('')
    expect(page.locator('#preparation-note')).to_contain_text('now matches the current facing')
    withhold()
    page.locator('[data-deflector-orientation=SW]').click()
    facing('SE','SW')
    publish('recoloured')
    withhold()
    expect(memo).to_have_text('')
    expect(page.locator('[data-copy=text]')).to_be_disabled()
    assert page.evaluate('fixture.records().length===0')
    results.update(staleWithheld=True, publicationInvalidated=True, ownershipWithheld=True, handoffs=0)
    (output/'reorient-inputs.json').write_text(json.dumps(results,indent=2)+'\n')
    return results


def status(page, output, baseline):
    page.evaluate("""()=>{
      fixture.cycles('certified');
      // The full application includes multiline producer/source diagnostics.
      // Model their reading height while keeping the production HUD code intact.
      const details={trust:'Disposable fixture',source:fixture.source(),
        producer:{rules:'Rules20',pace:'Trickle',ticksPerSecond:0.01,admissionOpen:true},
        certifiedPricing:{status:'fresh',identity:'fixture'},
        presentation:{verified:true,authoritative:true,lagSeconds:0},
        delivery:{state:'ready',missing:[],blocked:[]}};
      document.querySelector('#status-details').textContent=JSON.stringify(details,(_,v)=>typeof v==='bigint'?String(v):v,2);
    }""")
    page.locator('#status-button').click()
    page.get_by_text('Verification and operation', exact=True).click()
    settle(page)
    page.locator('#cycle-detail').evaluate("n=>n.scrollIntoView({block:'center'})")
    row = page.evaluate("""()=>{
      const box=n=>n.getBoundingClientRect().toJSON();
      const nodes=[...document.querySelectorAll('#board-compass button,#minimap')];
      const pane=box(document.querySelector('.panel-scroll')),detail=document.querySelector('#cycle-detail');
      const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
        Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
      const range=document.createRange();range.selectNodeContents(detail);
      const lines=[...range.getClientRects()];
      const hit=lines.flatMap(r=>[.2,.5,.8].flatMap(f=>{
        const x=r.left+r.width*f,y=r.top+r.height/2;
        return y>=pane.top&&y<pane.bottom?[detail.contains(document.elementFromPoint(x,y))]:[];
      }));
      return {pane,overlaps:nodes.map(n=>overlap(pane,box(n))),hit,detail:detail.textContent};
    }""")
    page.screenshot(path=output/f'status-{page.viewport_size["width"]}.jpg', style=CROP)
    if baseline:
        assert any(row['overlaps']), row
    else:
        assert not any(row['overlaps']) and row['hit'] and all(row['hit']), row
        assert 'Management total cycles' in row['detail'] and 'net-balance burn' in row['detail'], row
    return row


def navigate(page, output, baseline):
    page.locator('#join-action').click()
    page.locator('#sending-account').fill(page.evaluate('fixture.world().cannons[0].account'))
    page.locator('#identity-save').click()
    expect(page.locator('#workspace')).to_be_hidden()
    page.evaluate('fixture.select(1);fixture.pose(2002,64)')
    settle(page)
    page.screenshot(path=output/'cannon-source.jpg', style=CROP)
    if baseline:
        page.evaluate('fixture.paymentTestArcade.selectDeflector(1);fixture.pose(2002,64)')
        settle(page)
        page.screenshot(path=output/'diverter-source.jpg', style=CROP)
        return {}
    source_line = page.locator('#source-link')
    assert source_line.evaluate("n=>getComputedStyle(n).pointerEvents==='none'")
    def association(cell):
        return source_line.evaluate("""(svg,cell)=>{
          const path=svg.firstElementChild,p=path.getPointAtLength(path.getTotalLength());
          const q=fixture.camera.cellPoint(cell);
          const all=fixture.world(),neighbours=[...all.cannons,...all.deflectors]
            .filter(n=>n.cell!==cell).map(n=>fixture.camera.cellPoint(n.cell)).filter(n=>n.visible);
          const start=path.getPointAtLength(0),limit=Math.hypot(start.x-q.sx,start.y-q.sy);
          const samples=Array.from({length:101},(_,i)=>path.getPointAtLength(limit*i/100));
          const clearance=Math.min(...neighbours.flatMap(n=>samples
            .map(p=>Math.hypot(n.sx-p.x,n.sy-fixture.camera.scale*.18-p.y))));
          const edges=[...document.querySelectorAll('#workspace .panel-header,#workspace .panel-scroll')]
            .map(n=>n.getBoundingClientRect());
          const paneDistance=Math.min(...edges.map(r=>Math.hypot(
            Math.max(0,r.left-start.x,start.x-r.right),Math.max(0,r.top-start.y,start.y-r.bottom))));
          return {point:[q.sx,q.sy],endpoint:[p.x+6,p.y],clearance,paneDistance,
            requiredClearance:fixture.camera.scale*.53,
            delta:Math.hypot(p.x+6-q.sx,p.y-q.sy),visible:!svg.hasAttribute('hidden')};
        }""", cell)
    fire = association(0)
    assert fire['visible'] and fire['delta']<.01 and fire['paneDistance']<2 and fire['clearance']>=fire['requiredClearance'], fire
    expect(page.locator('#aiming-mode')).to_be_visible()
    other=page.evaluate('fixture.pointCell(fixture.world().cannons[1].cell)')
    page.mouse.click(other['x'],other['y'])
    expect(page.locator('#panel-title')).to_have_text('Cannon #1')
    page.locator('#war-cry').fill('EDGE REVIEW')
    memo=page.locator('#text-memo').text_content()
    cannon=page.locator('#centre-cannon')
    cannon.focus()
    page.keyboard.press('Enter')
    cannons=page.locator('#own-cannons button')
    expect(cannons.first).to_be_focused()
    page.keyboard.press('Escape')
    expect(cannon).to_be_focused()
    expect(cannon).to_have_attribute('aria-expanded','false')
    page.keyboard.press('Enter')
    cannons.nth(1).click()
    expect(page.locator('#panel-title')).to_have_text('Cannon #2')
    expect(page.locator('#text-memo')).to_have_text('FIRE 2 225 1')
    cannon.click()
    cannons.first.click()
    expect(page.locator('#text-memo')).to_have_text(memo)
    diverter=page.locator('#diverter-launcher')
    diverter.focus()
    page.keyboard.press('Enter')
    # Canonical directions are shown as the same N/E/S/W in the roster and pane.
    diverter_row=page.locator('#own-diverters button').first
    expect(diverter_row).to_contain_text('Diverter #1')
    expect(diverter_row).to_be_focused()
    current=page.evaluate('fixture.world().deflectors[0].orientation')
    directions=dict(NW='N', NE='E', SE='S', SW='W')
    order=list(directions)
    proposed=order[(order.index(current)+1)%4]
    diverter_row.press('Enter')
    page.evaluate('fixture.shell.controller.cancel();fixture.pose(2002,64)')
    settle(page)
    expect(page.locator('#action-prompt')).to_have_text(f'Current {directions[current]} · Proposed {directions[proposed]}')
    diverter_link=association(996000)
    assert diverter_link['visible'] and diverter_link['delta']<.01 and diverter_link['paneDistance']<2 and diverter_link['clearance']>=diverter_link['requiredClearance'], diverter_link
    page.screenshot(path=output/'diverter-source.jpg',style=CROP)
    edit=order[(order.index(current)+2)%4]
    page.locator(f'[data-deflector-orientation={edit}]').click()
    edited=page.locator('#text-memo').text_content()
    assert edited and edited!=memo
    page.locator('[data-board-quarter="1"]').click()
    settle(page)
    expect(page.locator('#text-memo')).to_have_text(edited)
    cannon.click()
    cannons.first.click()
    diverter.click()
    diverter_row.click()
    expect(page.locator('#text-memo')).to_have_text(edited)
    page.evaluate("(orientation)=>fixture.publish('fieldGuide',orientation,true)",edit)
    expect(page.locator('#action-prompt')).to_have_text(f'Current {directions[edit]} · Proposed {directions[edit]}')
    expect(page.locator('#preparation-note')).to_contain_text('now matches the current facing')
    expect(page.locator('[data-copy=text]')).to_be_disabled()
    page.locator('#reservoir-launcher').click()
    row=page.locator('#own-reservoirs button')
    expect(row).to_have_count(1)
    expect(row).to_contain_text('4 owned tiles')
    row.click()
    expect(page.locator('#reservoir-inspection')).to_have_text('4 owned tiles')
    expect(page.locator('#action-view')).to_be_hidden()
    settle(page)
    assert page.evaluate('Math.min(fixture.camera.y,1000-fixture.camera.y)<3')
    assert page.evaluate('fixture.records().length===0')
    return {'cannon':fire, 'diverter':diverter_link, 'default':proposed, 'edited':edit,
            'sourceSwitch':True, 'invalidatedChoiceRetained':True, 'reservoirTiles':4, 'handoffs':0}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fixture',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--baseline',action='store_true')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=args.fixture)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        url=f'http://127.0.0.1:{server.server_port}/?case=fieldGuide&rules20'
        with sync_playwright() as pw:
            browser=pw.chromium.launch(chromium_sandbox=True)
            results={}
            for width,height in ((1528,892),(1280,720)):
                page=open_fixture(browser,url,width,height)
                results[f'{width}x{height}']=status(page,args.output,args.baseline)
                page.close()
            page=open_fixture(browser,url,1528,892)
            results['navigation']=navigate(page,args.output,args.baseline)
            page.close()
            if not args.baseline:
                page=open_fixture(browser,url,1528,892)
                results['reorientInputs']=reorient_inputs(page,args.output)
                page.close()
                page=open_fixture(browser,url,390,844)
                states=[(None,'416147387464','Cycles ~416B/d'),
                        ('2000000000000',None,'Cycles 2.00T'),
                        ('2000000000000','416147387464','Cycles 2.00T ~416B/d'),
                        (None,None,'Cycles unavailable')]
                rows=[]
                for balance,burn,label in states:
                    page.evaluate("([total,rate])=>fixture.cycleRecord(total,rate,'Settled estimate.')",[balance,burn])
                    page.set_viewport_size({'width':320,'height':640})
                    controls=page.locator('.arena-header button')
                    assert controls.count()==3
                    for item in controls.all():
                        expect(item).to_be_in_viewport(ratio=1)
                        assert item.evaluate(HIT)
                    chip=page.locator('#cycles-display')
                    assert chip.evaluate("n=>n.nextElementSibling.id==='status-button'")
                    data=chip.evaluate(r"""n=>{
                        const value=[...n.children].find(item=>!item.hidden);
                        return {label:value.innerText.replace(/\s+/g,' ').trim(),
                            width:value.clientWidth,scrollWidth:value.scrollWidth,
                            height:value.getBoundingClientRect().height,chipHeight:n.clientHeight};
                    }""")
                    assert data['label']==label and data['scrollWidth']<=data['width']+1, data
                    assert data['height']<=data['chipHeight'], data
                    rows.append(dict(data,controls=[node.bounding_box() for node in controls.all()]))
                results['320pxHud']=rows
    (args.output/'results.json').write_text(json.dumps(results,indent=2)+'\n')


if __name__=='__main__':
    main()
