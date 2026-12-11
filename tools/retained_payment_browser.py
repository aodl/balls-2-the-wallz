"""Measure retained Fire preparation using native controls, wheel, Tab and Shift+Tab."""
import json
import re

from playwright.sync_api import expect

MEMO = 'FIRE 1 40.45 3|EDGE REVIEW'
CONTROLS = [
    ('#about-action', ['#action-prompt', '#panel-title']),
    ('[data-copy=amount]', ['.wallet-label', '#transfer-amount']),
    ('#payer-change', ['.payment-from .payment-label', '#paying-account']),
    ('[data-copy=owner]', ['.payment-to .payment-label', '#payment-owner']),
    ('[data-copy=text]', ['.payment-memo .payment-label', '#text-memo']),
]

# Intersect the actual overflow ancestors, including the viewport. Never scroll
# a locator into view to measure it. Keep financial and account text out of logs.
FOCUS = """(n, fields) => {
  const rect = e => { const {x,y,width,height} = e.getBoundingClientRect(); return {x,y,width,height}; };
  const port = n.closest('.panel-scroll');
  function visible(e) {
    const r = e.getBoundingClientRect();
    let left = Math.max(0,r.left), right = Math.min(innerWidth,r.right);
    let top = Math.max(0,r.top), bottom = Math.min(innerHeight,r.bottom);
    for(let a=e.parentElement;a;a=a.parentElement){
      const style = getComputedStyle(a), b=a.getBoundingClientRect();
      if(style.overflowY!=='visible'){top=Math.max(top,b.top+a.clientTop);bottom=Math.min(bottom,b.top+a.clientTop+a.clientHeight);}
      if(style.overflowX!=='visible'){left=Math.max(left,b.left+a.clientLeft);right=Math.min(right,b.left+a.clientLeft+a.clientWidth);}
    }
    return {width:Math.max(0,right-left),height:Math.max(0,bottom-top)};
  }
  const r=n.getBoundingClientRect();
  const samples=[.2,.5,.8].flatMap(x=>[.2,.5,.8].map(y=>[x,y]));
  // Midpoints of straight edges avoid the intentionally rounded corners.
  samples.push([.5,.01],[.5,.05],[.5,.95],[.5,.99],[.01,.5],[.99,.5]);
  return {focused:n===document.activeElement,box:rect(n),visible:visible(n),
    paymentReady: n.closest('#transfer-controls')?.dataset.paymentReady === 'true',
    scrollTop:port.scrollTop,port:rect(port),content:port.scrollHeight,
    price: n.dataset.copy==='amount' ? (() => {
      const text=document.createRange();text.selectNodeContents(document.querySelector('#transfer-amount'));
      const lines=[...text.getClientRects()];return {lines:lines.length,clear:lines.every(line=>line.right<=r.left)};
    })() : null,
    fields:fields.map(selector=>{const e=document.querySelector(selector);
      return {selector,box:rect(e),visible:visible(e)};}),
    misses:samples.flatMap(([x,y])=>{const hit=document.elementFromPoint(r.x+x*r.width,r.y+y*r.height);
      return n.contains(hit)?[]:[{x,y,hit:hit?.id||hit?.tagName}];})};
}"""


def whole(row):
    return all(row['box'][k]>0 and row['visible'][k]>=row['box'][k]-.02 for k in ('width','height'))


def readable(row):
    return (row['focused'] and min(row['box']['height'],row['box']['width'])>=44 and whole(row)
            and not row['misses'] and all(map(whole,row['fields']))
            and row['price'] in (None, {'lines':1,'clear':True}))


def tab_to(page, selector):
    target = page.locator(selector)
    for _ in range(70):
        if target.evaluate('n=>n===document.activeElement'):
            return
        page.keyboard.press('Tab')
    raise AssertionError(f'Native Tab did not reach {selector}')


def wait_layout(page):
    # Let both the finite camera motion and CSS reflow finish. No fixture writes.
    page.wait_for_timeout(850)
    page.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')


def retained_draft(page, output, *, baseline=False):
    """Start with a declared player at North. This function also runs on the actual app."""
    def compass(q):
        return page.locator(f'[data-board-quarter="{q}"]')

    compass(2).click()
    wait_layout(page)
    expect(compass(2)).to_have_attribute('data-compass-slot', '0')
    page.reload(wait_until='domcontentloaded')
    expect(compass(2)).to_have_attribute('data-compass-slot', '0', timeout=45000)
    home = page.locator('#centre-cannon')
    tab_to(page, '#centre-cannon')
    page.keyboard.press('Enter')
    first = page.locator('#own-cannons button').first
    expect(first).to_be_focused()
    expect(first).to_have_attribute('aria-label', re.compile('Cannon #1'))
    expect(home).to_have_attribute('aria-expanded', 'true')
    page.keyboard.press('Escape')
    expect(home).to_be_focused()
    expect(home).to_have_attribute('aria-expanded', 'false')
    page.keyboard.press('Enter')
    page.keyboard.press('Enter')
    wait_layout(page)
    memo = page.locator('#text-memo')
    expect(memo).to_have_text('FIRE 1 37.5 1')
    tab_to(page, '#aim-handle')
    page.keyboard.press('Shift+ArrowRight')
    expect(memo).to_have_text('FIRE 1 40.45 1')
    for quantity in (2, 3):
        page.locator('#quantity-plus').click()
        expect(memo).to_have_text(f'FIRE 1 40.45 {quantity}')
    page.locator('#war-cry').fill('EDGE REVIEW')
    page.keyboard.press('Tab')
    expect(memo).to_have_text(MEMO)
    for width,height in ((812,375),(844,390)):
        page.set_viewport_size({'width':width,'height':height})
        wait_layout(page)
        expect(memo).to_have_text(MEMO)
    compass(1).click()
    wait_layout(page)
    expect(compass(1)).to_have_attribute('data-compass-slot', '0')
    trace=[]
    port=page.locator('#workspace .panel-scroll')
    if not baseline:
        assert port.bounding_box()['height']==112
    port.hover()
    page.mouse.wheel(0,-900)
    wait_layout(page)
    for entry in ('forward','repeat','wheel-bottom'):
        if entry=='forward':
            tab_to(page, '#close-panel')
        else:
            page.keyboard.press('Shift+Tab')  # About to Close
            expect(page.locator('#close-panel')).to_be_focused()
        port.hover()
        page.mouse.wheel(0, 900 if entry=='wheel-bottom' else -900)
        wait_layout(page)
        top=port.evaluate('n=>n.scrollTop')
        if entry == 'wheel-bottom':
            assert top > 0, (entry, top)
        else:
            assert top == 0, (entry, top)
        for direction,controls in [('Tab',CONTROLS),('Shift+Tab',list(reversed(CONTROLS)))]:
            if direction=='Shift+Tab':
                page.keyboard.press('Tab')  # Step past Copy memo, then re-enter backwards.
            for selector,fields in controls:
                target=page.locator(selector)
                page.keyboard.press(direction)
                immediate=target.evaluate(FOCUS, fields)
                # Separate settled samples; observing a focus target must never move it.
                page.wait_for_timeout(180)
                row=target.evaluate(FOCUS, fields)
                trace.append(dict(entry=entry,key=direction,control=selector,
                                  immediateVisible=immediate['visible'],
                                  immediateMisses=immediate['misses'],**row))
                if not row['focused']:
                    (output/'native-focus.json').write_text(json.dumps(trace,indent=2)+'\n')
                    raise AssertionError((entry,direction,selector,page.evaluate(
                        '()=>document.activeElement.id||document.activeElement.tagName')))
                if entry=='forward' and selector=='#about-action' and direction=='Tab':
                    # Review crop retains the complete composition. Mask current account
                    # and financial values even if clipped or visible under the pane.
                    page.screenshot(path=output/'about.jpg',quality=88,
                        clip={'x':0,'y':48,'width':844,'height':337},
                        mask_color='#272e32', mask=[page.locator(s) for s in
                            ('.identity-summary','#transfer-amount','#text-memo')])
    (output/'native-focus.json').write_text(json.dumps(trace,indent=2)+'\n')
    failures=[(r['entry'],r['key'],r['control']) for r in trace if not readable(r)]
    rotations=[]
    for q in (1,0,3,2):
        if q!=1:
            compass(1).click()
            wait_layout(page)
        expect(compass(q)).to_have_attribute('data-compass-slot','0')
        expect(memo).to_have_text(MEMO)
        expect(page.locator('#panel-title')).to_contain_text('Cannon #1')
        expect(page.locator('#war-cry')).to_have_value('EDGE REVIEW')
        expect(page.locator('#quantity-count')).to_have_text('3')
        hits=page.locator('#aim-handle').evaluate("""n=>{
          const owns=(e,x,y)=>{const r=e.getBoundingClientRect();
            return e.contains(document.elementFromPoint(r.x+r.width*x,r.y+r.height*y));};
          const grid=[.2,.35,.5,.65,.8];
          return {aim:grid.flatMap(x=>grid.map(y=>owns(n,x,y))).filter(Boolean).length,
            editors:['quantity-minus','quantity-plus','war-cry'].map(id=>owns(document.getElementById(id),.5,.5))};
        }""")
        rotations.append(dict(quarter=q,**hits))
        assert hits['aim']==25 and all(hits['editors']), rotations
    (output/'rotations.json').write_text(json.dumps(rotations,indent=2)+'\n')
    if baseline:
        assert ('forward','Tab','#about-action') in failures and ('repeat','Tab','[data-copy=amount]') in failures
    else:
        assert not failures, failures
