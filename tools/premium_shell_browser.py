"""Native renderer startup failure over a verified browser observation."""
from field_guide_browser import choose_chapter
from playwright.sync_api import expect


def verify_renderer_unavailable(chromium, url, output, configure=lambda context: None):
    browser = chromium.launch(headless=True, chromium_sandbox=True, args=['--disable-webgl'])
    try:
        context = browser.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block')
        configure(context)
        page = context.new_page()
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_function("()=>__b2zExperience?.session?.ready&&__b2zExperience.status.kind==='render-error'", timeout=65000)
        expect(page.locator('#render-error')).to_contain_text('WebGL 2')
        expect(page.locator('#motion-wait')).to_be_hidden()
        welcome = page.locator('#welcome-explore')
        if welcome.is_visible():
            welcome.press('Enter')
            expect(page.locator('#reading-layer')).to_be_hidden()
        page.locator('#status-button').press('Enter')
        expect(page.locator('#status-view')).to_be_visible()
        rows = []
        for width,height in ((1440,900),(390,844),(320,640),(320,350)):
            page.set_viewport_size({'width':width,'height':height})
            page.wait_for_function("p=>__b2zCamera.viewport.width===p[0]&&__b2zCamera.viewport.height===p[1]", arg=[width,height])
            page.wait_for_function("h=>{const r=document.querySelector('#workspace').getBoundingClientRect();return r.height>=Math.min(140,h/2)&&r.bottom<=h;}",arg=height)
            for selector in ('#board-compass', '#minimap', '.camera-controls'):
                expect(page.locator(selector)).to_have_count(1)
                assert page.locator(selector).bounding_box() is None, selector
            assert not page.evaluate('__b2zExperience.status.canPrepare')
            assert page.locator('[data-copy=text]').is_disabled()
            rows.append({'viewport':[width,height], 'panel':page.locator('#workspace').bounding_box(), 'status':page.evaluate('__b2zExperience.status')})
            page.screenshot(path=output/f'no-webgl-status-{width}-{height}.png')
        for row in rows:
            width,height = row['viewport']
            page.set_viewport_size({'width':width,'height':height})
            page.locator('#identify-button').press('Enter')
            expect(page.locator('#menu-account')).to_be_visible()
            page.locator('#help-button').press('Enter')
            help_view = page.locator('#help-view')
            expect(help_view).to_be_visible()
            choose_chapter(page, 4)
            expect(help_view).to_contain_text('Copy sends nothing.')
            expect(help_view).to_contain_text('submits the displayed transfer')
            expect(help_view).to_contain_text('Ledger confirmation means a transfer was recorded')
            help_view.locator('section:visible p').last.scroll_into_view_if_needed()
            assert page.locator('#guide-article').evaluate('(node)=>node.clientHeight>0')
            row['help'] = page.locator('#reading-layer').bounding_box()
            page.screenshot(path=output/f'no-webgl-help-{width}-{height}.png')
            page.keyboard.press('Escape')
        return rows
    finally:
        browser.close()


def board_description(page):
    session = page.context.new_cdp_session(page)
    try:
        root = session.send('DOM.getDocument')['root']['nodeId']
        board = session.send('DOM.querySelector', {'nodeId': root, 'selector': '#board'})['nodeId']
        arena = session.send('Accessibility.getPartialAXTree', {'nodeId': board, 'fetchRelatives': False})['nodes'][0]
        description = arena['description']['value']
        assert 'Alt plus arrow keys' in description and 'Aim with bracket keys' in description
        assert 'Press B' in description and 'Ctrl-click' in description
        return description
    finally:
        session.detach()


def verify_context_loss_with_proposal(page, output):
    description = board_description(page)
    copy = page.locator('[data-copy=text]')
    expect(copy).to_be_enabled()
    memo = page.locator('#text-memo').text_content()
    page.evaluate("""()=>{
      const gl=document.getElementById('board').getContext('webgl2');
      globalThis.__premiumContextTest=gl?.getExtension('WEBGL_lose_context');
      if(!__premiumContextTest)throw Error('Native WebGL context lifecycle unavailable');
      __premiumContextTest.loseContext();
    }""")
    expect(page.locator('#render-error')).to_be_visible()
    expect(copy).to_be_disabled()
    assert not page.evaluate('__b2zExperience.status.canPrepare')
    page.screenshot(path=output/'webgl-proposal-fenced.png')
    page.evaluate('__premiumContextTest.restoreContext()')
    expect(page.locator('#render-error')).to_be_hidden(timeout=10000)
    expect(copy).to_be_enabled(timeout=15000)
    expect(page.locator('#text-memo')).to_have_text(memo)
    return {'status':'PASS','memo_preserved':True,'copy_fenced_while_unavailable':True,'computed_board_description':description}
