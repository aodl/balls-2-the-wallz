"""Native input on controlled Rules21 worlds, separate from certified delivery."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from b2z_pilot_receipt import find_activity_receipt, focus_owned_target
from rail_clearance_browser import SIZES, TARGET, declare, settle


def verify_entry(browser, origin, out):
    page = browser.new_page(viewport={"width":1440,"height":900})
    declare(page, origin+'/?case=competition&rules21')
    expect(page.locator('#entry-note')).to_be_hidden()
    rows = []
    for stage in ['return', 'zoom']:
        if stage == 'zoom':
            page.locator('#zoom-in').click()
        settle(page)
        row = page.evaluate("""()=>{
          const w=fixture.world(), account=w.cannons[0].account;
          const top=document.querySelector('.arena-header').getBoundingClientRect().bottom;
          const bottom=document.querySelector('.camera-controls').getBoundingClientRect().top;
          return {top,bottom,pose:fixture.summary().camera,points:w.cannons
            .filter(c=>c.account===account).map(c=>fixture.pointCell(c.cell))};
        }""")
        rows.append(row)
        page.screenshot(path=out/f'entry-{stage}.png')
    (out/'entry.json').write_text(json.dumps(rows,indent=2))
    page.close()
    for row in rows:
        assert row['points'] and all(row['top'] < p['y'] < row['bottom'] and 0 < p['x'] < 1440
                                     for p in row['points']), row


def verify(browser, origin, out):
    page = browser.new_page(viewport={"width":320,"height":640})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    declare(page, origin+'/?case=competition&rules21')
    account = page.evaluate('fixture.world().cannons[0].account')
    diverter = page.evaluate('fixture.world().deflectors[0]')
    for target in [dict(kind='cannons', entry=1),
                   dict(kind='diverters', entry=diverter['id'], orientation=diverter['orientation']),
                   dict(kind='reservoirs', entry=998000, owned=4, total=4)]:
        focus_owned_target(page, account, target)
        page.locator('#close-panel').click()
    page.evaluate("fixture.render('competition','retired')")
    expect(page.locator('#centre-cannon')).to_have_accessible_name('My cannon')
    selected = focus_owned_target(page, account, dict(kind='cannons', entry=1))
    assert selected == {'title':'Cannon #1', 'label':'My cannon'}
    page.screenshot(path=out/'single-cannon.png')
    page.locator('#close-panel').click()
    page.evaluate("fixture.render('competition','initial')")
    expect(page.locator('#centre-cannon')).to_have_accessible_name('My cannons')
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
        sample['pace'] = page.locator('#arena-note').evaluate("""n=>({
            text:n.textContent, height:n.clientHeight, contentHeight:n.scrollHeight,
            width:n.clientWidth, contentWidth:n.scrollWidth
        })""")
        rows.append(sample)
        (out/'measurements.json').write_text(json.dumps(rows,indent=2))
        page.screenshot(path=out/f'hud-{width}.png')
        assert all(sample['hits']) and sample['rect']['right'] <= width and sample['rect']['height'] >= 44, sample
        pace = sample['pace']
        assert pace['text']=='Slow prelaunch' and pace['height']>=pace['contentHeight'] and pace['width']>=pace['contentWidth'], sample
        menu.focus()
        page.keyboard.press('Enter')
        standings = page.locator('#standings')
        if not standings.evaluate('node=>node.open'):
            standings.locator('summary').click()
        mine = page.locator('#standing-rows tr[aria-current]')
        expect(mine).to_contain_text('You')
        expect(mine.locator('td').last).to_have_text('4')
        # Link the rank, full account and visible identity across both views.
        assert page.locator('#standing-rows tr').evaluate_all("""rows=>{
          const players=fixture.world().playability.players;
          return players.length===rows.length && players.every(({id,account})=>{
            const cell=rows.find(row=>row.cells[1].title===account)?.cells[1];
            const label='Player #'+id+(cell?.parentElement.hasAttribute('aria-current')?' · You':'');
            return cell?.querySelector('b')?.innerText===label &&
              cell.getAttribute('aria-label')===label+' · '+account &&
              cell.innerText.includes(account.slice(0,6)+'…'+account.slice(-6)) &&
              cell.scrollWidth<=cell.clientWidth;
          });
        }""")
        own_label = mine.locator('b').inner_text()
        own_colour = mine.evaluate("row=>row.style.getPropertyValue('--player')")
        assert own_colour
        text_colour = mine.locator('b').evaluate('n=>getComputedStyle(n).color')
        stripe = mine.locator('td').first.evaluate('n=>getComputedStyle(n).borderLeftColor')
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
    page.keyboard.press('Escape')
    page.evaluate("""()=>{
      const account=fixture.world().cannons[0].account;
      const memo=new TextEncoder().encode('FIRE 1 0 3|<img src=x>');
      const text=Array.from(memo,b=>b.toString(16).padStart(2,'0')).join('');
      const position=42n, time=1795543283000000000n;
      const session={
        receipts:new Map(),annotations:new Map([['42',{version:1,position,account,cry:'<img src=x>'}]]),
        sequence:{last:{publication:{head:{source_to_exclusive:43n}}}},root:'controlled',
        async readActivity({recipient}){
          window.activityReads++;
          this.receipts.set('42',{position,account,cannon:1,amount:10000n,status:'partially_applied',actual_quantity:1,
            transfer:{to:recipient,spender:null,fee:10000n,ledger_recorded_ns:time,created_at_ns:null,legacy_memo:0n,memo:text}});
          return [{id:position,transaction:{memo:0n,icrc1_memo:[memo],timestamp:[{timestamp_nanos:time}],
            created_at_time:[],operation:{Transfer:{from:account,to:recipient,amount:{e8s:10000n},fee:{e8s:10000n},spender:[]}}}}];
        }
      };
      window.activityReads=0;
      window.activitySession=session;
      window.activityFresh=fixture.activitySession(session);
    }""")
    menu.click()
    page.locator('#arena-activity summary').click()
    feed=page.locator('#activity-list')
    expect(feed).to_contain_text('Partially applied · 1 launched')
    expect(feed.locator('blockquote')).to_have_text('<img src=x>')
    expect(feed.locator('img')).to_have_count(0)
    expect(feed.locator('li b')).to_have_text(own_label)
    assert feed.locator('li b').evaluate('n=>getComputedStyle(n).color') == text_colour
    assert feed.locator('li').evaluate('n=>getComputedStyle(n).borderLeftColor') == stripe
    assert feed.locator('li').evaluate("row=>row.style.getPropertyValue('--player')") == own_colour
    action = {'Fire': {'cannon': 1, 'quantity': 3, 'angle': 0}}
    receipt = dict(position=42, account=page.evaluate('fixture.world().cannons[0].account'),
                   kind='purchase_completed', reason='ACCEPTED', status='partially_applied',
                   actual_quantity=1, requested_quantity=3, cannon=1)
    assert find_activity_receipt(page, action, receipt)
    for mismatch in [dict(position=2), dict(account='other'), dict(status='applied'),
                     dict(cannon=2), dict(actual_quantity=2)]:
        assert not find_activity_receipt(page, action, {**receipt, **mismatch})
    for width,height in [(1528,892),(320,640),(667,375)]:
        page.set_viewport_size(dict(width=width,height=height))
        feed.scroll_into_view_if_needed()
        assert feed.evaluate('n=>n.scrollWidth<=n.clientWidth')
        page.screenshot(path=out/f'activity-{width}.png')
    assert page.evaluate('activityReads')==1
    page.evaluate('activityFresh(false)')
    expect(feed.locator('li')).to_have_count(0)
    assert not find_activity_receipt(page, action, receipt)
    expect(page.locator('#activity-refresh')).to_be_disabled()
    page.evaluate('activityFresh(true)')
    page.locator('#activity-refresh').click()
    expect(feed).to_contain_text('Partially applied')
    assert page.evaluate('activityReads')==2
    toggle=page.locator('#arena-activity summary')

    def toggle_activity():
        # Closed details retain the previous receipt text. Wait for the native
        # toggle handler before sampling reads or changing verification state.
        toggle.evaluate('''summary=>{
          window.activityToggled=new Promise(resolve=>
            summary.parentElement.addEventListener('toggle',()=>resolve(true),{once:true}));
        }''')
        toggle.click()
        page.wait_for_function('()=>activityToggled',timeout=5000)

    toggle_activity()
    expect(feed).to_be_hidden()
    page.evaluate('activityFresh(false)')
    expect(feed.locator('li')).to_have_count(0)
    toggle_activity()
    expect(page.locator('#activity-note')).to_have_text('Waiting for fresh verification.')
    expect(page.locator('#activity-refresh')).to_be_disabled()
    assert not find_activity_receipt(page, action, receipt)
    page.screenshot(path=out/'activity-reopened-stale.png')
    page.evaluate('activityFresh(true)')
    expect(feed).to_contain_text('Partially applied · 1 launched')
    for field,value in [('pendingAuthorityHead','44n'),('statusFailureKind',"'verification'")]:
        page.evaluate(f"()=>{{activitySession.{field}={value};activityFresh(true)}}")
        expect(feed.locator('li')).to_have_count(0)
        expect(page.locator('#activity-refresh')).to_be_disabled()
        page.evaluate(f"()=>{{delete activitySession.{field};activityFresh(true)}}")
        expect(feed).to_contain_text('Partially applied · 1 launched')
    assert page.evaluate('activityReads')==2
    assert not page.evaluate('fixture.records().length')
    page.set_viewport_size(dict(width=1528,height=892))
    pin=page.locator('#activity-pin')
    expect(pin).to_be_visible()
    pin.focus()
    page.keyboard.press('Enter')
    expect(toggle).to_be_focused()
    expect(page.locator('#reading-layer')).to_be_hidden()
    expect(feed.locator('b')).to_contain_text('Player #')
    expect(feed.locator('b')).to_contain_text('You')
    expect(feed).to_be_visible()
    page.screenshot(path=out/'pinned.png')
    page.evaluate("()=>{activitySession.root='quiet';activityFresh(true)}")
    assert page.evaluate('activityReads')==2
    page.evaluate("()=>{activitySession.sequence.last.publication.head.source_to_exclusive++;activitySession.root='advanced';activityFresh(true)}")
    expect(feed).to_contain_text('Partially applied · 1 launched')
    assert page.evaluate('activityReads')==3
    assert find_activity_receipt(page, action, receipt)
    feed.get_by_role('button',name='Find Cannon #1').click()
    expect(page.locator('#board')).to_be_focused()
    expect(feed).to_be_visible()
    assert not page.evaluate('fixture.records().length')
    toggle_activity()
    expect(feed).to_be_hidden()
    page.evaluate("()=>{activitySession.sequence.last.publication.head.source_to_exclusive++;activitySession.root='closed';activityFresh(true)}")
    assert page.evaluate('activityReads')==3
    toggle_activity()
    expect(feed).to_contain_text('Partially applied · 1 launched')
    assert page.evaluate('activityReads')==4
    page.evaluate("""()=>{
      const original=activitySession.readActivity.bind(activitySession);
      activitySession.readActivity=async source=>{
        const [own]=await original(source);
        const other=fixture.world().playability.players.find(p=>p.account!==own.transaction.operation.Transfer.from);
        const rival=structuredClone(own);
        rival.id=41n;
        rival.transaction.operation.Transfer.from=other.account;
        rival.transaction.icrc1_memo=[new TextEncoder().encode('RESERVOIR 4')];
        return [rival,own];
      };
      activitySession.sequence.last.publication.head.source_to_exclusive++;
      activityFresh(true);
    }""")
    expect(feed.locator('li')).to_have_count(2)
    expect(feed.locator('li').last).to_contain_text('Outcome unknown')
    expect(feed.locator('li').last.locator('button')).to_have_count(0)
    assert find_activity_receipt(page, action, receipt)
    assert page.evaluate('activityReads')==5
    assert feed.locator('b').evaluate_all("nodes=>new Set(nodes.map(n=>getComputedStyle(n).color)).size===2")
    page.screenshot(path=out/'rivals.png')
    assert page.locator('#activity-dock').evaluate('''dock=>{
      const r=dock.getBoundingClientRect(), {masks,canvas}=fixture.audioProbe();
      return masks.some(m=>m.left===r.left-canvas.left && m.right===r.right-canvas.left &&
        m.top===r.top-canvas.top && m.bottom===r.bottom-canvas.top);
    }'''), 'The dock must mask covered game cues'
    assert page.locator('#activity-dock').evaluate('''dock=>{
      const r=dock.getBoundingClientRect();
      return [...document.querySelectorAll('#minimap,.camera-controls,.arena-chrome')].every(n=>{
        const c=n.getBoundingClientRect();
        return r.bottom<=c.top || c.bottom<=r.top || r.right<=c.left || c.right<=r.left;
      });
    }'''), 'The dock must leave the navigation controls clear'
    # Force the populated dock to its scroll limit. The compass extends
    # beyond the overview canvas, with an enabled button at the top after rotation.
    page.set_viewport_size(dict(width=1024,height=600))
    settle(page)
    page.locator('[data-board-quarter="1"]').click()
    settle(page)
    upper = page.locator('[data-compass-slot="0"]')
    expect(upper).to_be_enabled()
    edge = upper.evaluate(TARGET)
    dock = page.locator('#activity-dock').bounding_box()
    assert dock and dock['height'] > 0
    gap = edge['rect']['top'] - dock['y'] - dock['height']
    (out/'compass-edge.json').write_text(json.dumps(dict(edge=edge, dock=dock, gap=gap)))
    page.screenshot(path=out/'compass-edge.png')
    assert gap >= 4 and all(edge['hits']), (gap, edge)
    page.mouse.click(edge['rect']['left']+edge['rect']['width']/2, edge['rect']['top']+9)
    settle(page)
    expect(upper).to_be_disabled()
    assert page.evaluate('activityReads')==5
    toggle.focus()
    target = feed.get_by_role('button', name='Find Cannon #1')
    for _ in range(6):
        if target.evaluate('node=>node===document.activeElement'):
            break
        page.keyboard.press('Tab')
    expect(target).to_be_focused()
    page.evaluate("()=>{activitySession.root='same-cursor';activityFresh(true)}")
    expect(target).to_be_focused()
    page.evaluate("()=>activityFresh(false)")
    expect(target).to_have_count(0)
    expect(page.locator('#activity-note')).to_have_text('Waiting for fresh verification.')
    expect(toggle).to_be_focused()
    page.screenshot(path=out/'activity-unavailable-focus.png')
    page.keyboard.press('Enter')
    expect(feed).to_be_hidden()
    page.evaluate("()=>activityFresh(true)")
    page.keyboard.press('Enter')
    expect(target).to_be_visible()
    assert not page.evaluate('fixture.records().length')
    page.set_viewport_size(dict(width=320,height=640))
    expect(page.locator('#activity-dock')).to_be_hidden()
    menu.click()
    expect(feed).to_be_visible()
    expect(pin).to_be_hidden()
    page.keyboard.press('Escape')
    expect(menu).to_be_focused()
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
            verify_entry(browser,f'http://127.0.0.1:{server.server_port}',args.output)
            verify(browser,f'http://127.0.0.1:{server.server_port}',args.output)
            browser.close()
