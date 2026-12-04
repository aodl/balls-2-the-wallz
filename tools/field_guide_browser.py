"""Disposable Rules20 roster, contextual placement and native reader regression."""
from playwright.sync_api import expect

from fluid_playability_browser import settled_panel
from interaction_polish_browser import scene


def focus_selected_source(page):
    # Locate and Focus share a camera command. Its animation and the next
    # layout pass can disable Focus as soon as the source fits its aiming lane.
    for selector in ("#locate-context", "#focus-cannon"):
        settled_panel(page)
        control = page.locator(selector)
        if control.is_visible() and control.is_enabled():
            control.click()
    settled_panel(page)


def field_guide_routes(browser, url, output):
    rows = []
    for width, height in ((320, 640), (1528, 892), (390, 844), (320, 350)):
        context = browser.new_context(viewport={"width": width, "height": max(640, height)},
                                      reduced_motion="reduce", has_touch=width < 700)
        page = context.new_page()
        page.goto(url)
        page.wait_for_function("()=>!!window.fixture")
        assert page.locator("#workspace").is_hidden()
        account = page.evaluate("fixture.world().cannons[0].account")
        page.locator("#join-action").click()
        page.locator("#sending-account").fill(account)
        page.locator("#identity-save").click()
        page.wait_for_function("()=>document.querySelector('#workspace').hidden")

        def select(number):
            page.locator("#centre-cannon").click()
            page.locator("#own-cannons button").nth(number - 1).click()
            focus_selected_source(page)
            expect(page.locator("#task-heading")).to_contain_text(f"Cannon #{number}")

        def reading(minimum):
            body = page.locator(".panel-scroll")
            result = body.evaluate("n=>({height:n.clientHeight,natural:n.scrollHeight,rect:n.getBoundingClientRect().toJSON()})")
            assert result["height"] >= min(minimum, result["natural"]), result
            return result

        if width > 700:
            scene(page, 997004, 67, 858, 558)
            page.mouse.click(858, 558)
            expect(page.locator("#reservoir-action")).to_have_attribute("aria-pressed", "true")
            settled_panel(page)
            details=reading(0)
            # The concrete build title may wrap at the normal split; only its
            # measured extra line may increase the common payment-body budget.
            title=page.locator("#action-prompt")
            expect(title).to_have_text("Build Reservoir")
            extra_line=title.evaluate("n=>Math.max(0,n.offsetHeight-parseFloat(getComputedStyle(n).lineHeight))")
            assert details["height"]==details["natural"] and details["height"]<=230+extra_line,details
            rows.append({"reservoir": details})
            page.locator("#about-action").click()
            expect(page.locator("#guide-chapter")).to_have_value("about")
            expect(page.locator("#action-about-title")).to_have_text("Build a Reservoir")
            expect(page.locator("#action-about-title")).to_be_in_viewport()
            page.keyboard.press("Escape")
            expect(page.locator("#about-action")).to_be_focused()
            prior=page.locator("#workspace").bounding_box()
            page.evaluate("fixture.camera.pan(2,0);fixture.draw()")
            settled_panel(page)
            assert page.locator("#workspace").bounding_box()==prior
            for x,y in ((100,160),(width-100,160),(100,height-160),(width-100,height-160)):
                scene(page,997004,67,x,y)
                settled_panel(page)
                rows.append({"corner":[x,y],"reservoir":reading(200)})
            page.keyboard.press("Escape")
            select(1)
            page.set_viewport_size({"width": 320, "height": 640})
        select(2)
        page.locator("#quantity-plus").click()
        page.locator("#war-cry").fill("Orbit")
        memo = page.locator("#text-memo").inner_text()
        if height < 520:
            page.set_viewport_size({"width": width, "height": height})
        settled_panel(page)
        rows.append({"entry": [width, height], "fire": reading(116 if height < 520 else 240)})
        # Account navigation, Guide and browser focus must not commit a proposal.
        if width > 700:
            page.set_viewport_size({"width": width, "height": height})
            settled_panel(page)
        page.locator("#about-action").click()
        expect(page.locator("#guide-chapter")).to_have_value("about")
        choose_chapter(page, 1)
        figures = page.locator('[data-guide-chapter="1"] canvas')
        assert set(figures.evaluate_all("nodes=>nodes.map(n=>n.dataset.kind)")) == {"cannon", "diverter", "connected", "basins"}
        assert figures.evaluate_all("""nodes=>nodes.every(n=>n.dataset.drawn==='true' &&
            n.getContext('2d').getImageData(0,0,n.width,n.height).data.some((v,i)=>i%4===3 && v>0))""")
        page.locator("#reader-back").click()
        expect(page.locator("#action-about-title")).to_have_text("Fire Balls")
        for scale in (1, 2):
            page.evaluate("s=>document.documentElement.style.fontSize=(s*16)+'px'", scale)
            reader = page.locator("#guide-article")
            if width==320 and height==350 and scale==1:
                assert reader.bounding_box()["height"]>=213
            assert reader.evaluate("""n=>{
              const box=n.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
              return box.height>=44 && n.contains(document.elementFromPoint(x,y));
            }""")
            assert reader.evaluate("""n=>{
             const box=n.getBoundingClientRect(),layer=n.closest('dialog');
             return [...document.querySelectorAll('#arena button')].every(b=>{
              const r=b.getBoundingClientRect(),l=Math.max(r.left,box.left),t=Math.max(r.top,box.top);
              const right=Math.min(r.right,box.right),bottom=Math.min(r.bottom,box.bottom);
              return right<=l||bottom<=t||layer.contains(document.elementFromPoint((l+right)/2,(t+bottom)/2));
             });
            }""")
            page.locator("#board").evaluate("n=>n.focus()")
            assert page.locator("#reading-layer").evaluate("n=>n.contains(document.activeElement)")
            exit_box = page.locator("#reader-close").bounding_box()
            assert exit_box["y"] >= 0 and exit_box["y"]+exit_box["height"] <= height
            page.screenshot(path=output/f"guide-{width}-{height}-{scale}x.png")
        page.keyboard.press("Escape")
        expect(page.locator("#about-action")).to_be_focused()
        expect(page.locator("#text-memo")).to_have_text(memo)
        page.evaluate("document.documentElement.style.fontSize=''")
        context.close()
    rows.extend(verify_narrow_focus(browser,url,output))
    rows.append(verify_wallet_and_reasons(browser,url,output))
    rows.append(verify_native_transfer_copy(browser,url,output))
    return rows


def choose_chapter(page, number):
    compact = page.locator("#guide-chapter")
    if compact.is_visible():
        compact.select_option(str(number))
    else:
        page.locator("#chapter-rail button").nth(number).click()


def verify_narrow_focus(browser, url, output):
    """An animated Focus must show the real source in the measured aim lane."""
    rows = []
    for long_route, quarter in ((False, 0), (True, 0), (False, 1), (True, 2), (False, 3)):
        ctx = browser.new_context(viewport={"width": 1440, "height": 900},
                                  has_touch=True, reduced_motion="no-preference")
        page = ctx.new_page()
        page.goto(url)
        page.wait_for_function("()=>!!window.fixture")
        page.locator("#join-action").click()
        page.locator("#sending-account").fill(page.evaluate("fixture.world().cannons[0].account"))
        page.locator("#identity-save").click()
        page.wait_for_function("()=>document.querySelector('#workspace').hidden")
        page.evaluate("q=>{fixture.camera.angle=-q*Math.PI/2;fixture.draw()}", quarter)
        if long_route:
            page.locator("#board").focus()
            page.keyboard.press("b")
            page.wait_for_function("()=>fixture.shell.selectedBalls().size>0")
        fit = page.locator("#fit")
        if fit.is_enabled():
            fit.click()
        page.wait_for_function("()=>!fixture.shell.controller.active")
        if long_route:
            page.locator("#identify-button").click()
            page.locator("#help-button").click()
            page.set_viewport_size({"width": 320, "height": 350})
            page.keyboard.press("Escape")
        page.set_viewport_size({"width": 320, "height": 640})
        page.locator("#centre-cannon").click()
        page.locator("#own-cannons button").nth(1).click()
        settled_panel(page)
        memo = page.locator("#text-memo").text_content()
        focus_selected_source(page)
        page.wait_for_function("()=>!fixture.shell.controller.active && fixture.camera.scale>=59")
        state = page.evaluate("""()=>{const c=fixture.camera,p=fixture.point(2);
            const hit=document.elementFromPoint(p.x,p.y),h=document.querySelector('#aim-handle');
            const r=h.getBoundingClientRect();return {pose:[c.x,c.y,c.scale],source:p,
            sourceClear:hit===document.querySelector('#board')||hit===h,
            aimClear:h.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
            focused:document.querySelector('#focus-cannon').disabled,
            reading:document.querySelector('.panel-scroll').clientHeight,natural:document.querySelector('.panel-scroll').scrollHeight}}""")
        assert state["sourceClear"] and state["aimClear"] and state["focused"], state
        assert state["reading"] >= min(240,state["natural"]), state
        page.wait_for_timeout(450)
        assert state["pose"] == page.evaluate("fixture.summary().camera")
        expect(page.locator("#text-memo")).to_have_text(memo)
        rows.append(dict(long_route=long_route, quarter=quarter, **state))
        ctx.close()
    return rows


def verify_wallet_and_reasons(browser, url, output):
    ctx=browser.new_context(viewport={"width":390,"height":844},has_touch=True,
                            reduced_motion="reduce",permissions=["clipboard-read","clipboard-write"])
    page=ctx.new_page()
    page.goto(url)
    page.wait_for_function("()=>!!window.fixture")
    account=page.evaluate("fixture.world().cannons[0].account")
    page.locator("#join-action").click()
    page.locator("#sending-account").fill(account)
    page.locator("#identity-save").click()
    page.wait_for_function("()=>document.querySelector('#workspace').hidden")
    page.locator("#centre-cannon").click()
    page.locator("#own-cannons button").nth(1).click()
    if page.locator("#locate-context").is_visible():
        page.locator("#locate-context").click()
    settled_panel(page)
    review=page.locator("#transfer-review")
    page.locator("#about-action").click()
    review.locator("summary").click()
    expect(page.locator("#review-account")).to_have_text(account)
    expect(page.locator("#review-network")).to_have_text("pocketic-local-ui-fixture")
    packet=page.locator("#transfer-review dd").all_text_contents()
    page.keyboard.press("Escape")
    for field,label,value in (("amount","Amount",packet[3].removesuffix(" ICP")),("owner","Recipient",packet[2]),("text","Memo",packet[4])):
        control=page.locator('[data-copy="'+field+'"]')
        control.scroll_into_view_if_needed()
        before=control.bounding_box()
        control.click()
        expect(control).to_be_focused()
        expect(control).to_have_attribute("data-copied","true")
        expect(page.locator("#copy-feedback")).to_contain_text(label+" copied.")
        assert control.evaluate("b=>getComputedStyle(b,'::before').content").strip('"')==label+" copied · no payment sent"
        assert before==control.bounding_box()
        assert page.evaluate("navigator.clipboard.readText()")==value
    page.screenshot(path=output/"wallet-copy.png")
    page.locator("#quantity-plus").click()
    assert not review.evaluate("n=>n.open")
    assert not page.locator("[data-copied=true]").count()
    page.locator("#about-action").click()
    page.evaluate("fixture.status({worldReady:false,resolved:{canPrepare:false,kind:'delivery',label:'Reconnecting'}})")
    expect(review).to_be_hidden()
    expect(page.locator("#action-about-title")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator('[data-copy="text"]')).to_be_disabled()
    page.locator("#about-action").click()
    expect(review).to_be_hidden()
    page.keyboard.press("Escape")
    page.evaluate("fixture.status({worldReady:true,resolved:{canPrepare:true,kind:'playing',label:'Live'}})")
    expect(page.locator('[data-copy="text"]')).to_be_enabled()
    page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error('denied')}}")
    page.locator('[data-copy="text"]').click()
    expect(page.locator('#manual-value')).to_be_focused()
    assert page.locator('#manual-value').input_value()==page.locator('#text-memo').text_content()
    page.keyboard.press("Escape")
    page.evaluate("fixture.paymentTestArcade.selectTile(997004)")
    if page.locator("#locate-context").is_visible():
        page.locator("#locate-context").click()
    settled_panel(page)
    expect(page.locator("#reservoir-action")).to_have_attribute("aria-pressed","true")
    for action in ("build","deflect"):
        btn=page.locator("#"+action+"-action")
        expect(btn).to_have_attribute("aria-disabled","true")
        page.locator("#close-panel").focus()
        for _ in range(12):
            page.keyboard.press("Shift+Tab")
            if btn.evaluate("n=>document.activeElement===n"):
                break
        expect(btn).to_be_focused()
        hint=page.locator("#toolbar-hint")
        expect(hint).to_contain_text(btn.get_attribute("title"))
        page.keyboard.press("Enter")
        box=btn.bounding_box()
        page.touchscreen.tap(box["x"]+22,box["y"]+22)
        expect(hint).to_be_visible()
        expect(page.locator("#reservoir-action")).to_have_attribute("aria-pressed","true")
        assert page.evaluate("fixture.proposal().cell")==997004
    page.locator("#identify-button").click()
    page.locator("#menu-account").click()
    page.locator("#territory-progress > summary").click()
    expect(page.locator("#territory-facts")).to_be_visible()
    units = page.evaluate("account=>(fixture.world().credits.find(c=>c.account===account)?.units??[0n,1n]).join('/')", account)
    exact_score = page.locator("#territory-score-exact")
    expect(exact_score).to_be_hidden()
    page.get_by_text("Exact area-time", exact=True).click()
    expect(exact_score).to_be_visible()
    expect(exact_score).to_have_text(units)
    page.evaluate("fixture.status({worldReady:true,presentationLagSeconds:10,verified:true,fresh:true,live:false})")
    expect(page.locator("#territory-frontier")).to_contain_text("playback is behind")
    page.evaluate("fixture.status({worldReady:false,verified:true,fresh:false})")
    expect(page.locator("#territory-facts")).to_be_hidden()
    expect(exact_score).to_be_hidden()
    ctx.close()
    return {"copies":3,"denied_clipboard":True,"touch_and_keyboard_reasons":2,
            "progress_fence":True,"exact_area_time":units}


def verify_native_transfer_copy(browser, url, output):
    # Use the full Chromium browser and paste into a separate document with
    # no application event handlers. The headless shell has different paste
    # behaviour under delayed writes.
    from re import sub
    full = browser.browser_type.launch(channel="chromium", headless=True, chromium_sandbox=True)
    ctx = full.new_context(viewport={"width": 1000, "height": 800},
                           permissions=["clipboard-read", "clipboard-write"],
                           reduced_motion="reduce")
    target = "http://127.0.0.1:8042/external-paste"
    ctx.route(target, lambda r: r.fulfill(content_type="text/html",body='<textarea aria-label="External paste"></textarea>'))
    try:
        page = ctx.new_page()
        page.goto(url)
        page.wait_for_function("()=>!!window.fixture")
        page.locator("#join-action").click()
        page.locator("#sending-account").fill(page.evaluate("fixture.world().cannons[0].account"))
        page.locator("#identity-save").click()
        page.wait_for_function("()=>document.querySelector('#workspace').hidden")
        page.locator("#centre-cannon").click()
        page.locator("#own-cannons button").nth(1).click()
        focus_selected_source(page)
        page.locator("#war-cry").fill("Nord 🏰")
        page.locator("#war-cry").press("Enter")
        draft=page.locator("#text-memo").text_content()
        assert "🏰" in draft
        wallet=ctx.new_page()
        wallet.goto(target)
        page.bring_to_front()
        before=page.evaluate("fixture.records().length")
        page.locator("#about-action").press("Enter")
        expect(page.locator("#action-about-title")).to_be_focused()
        assert page.evaluate("""()=>{
          const title=document.querySelector('#action-about-title'),article=title.closest('article');
          const choice=document.querySelector('#action-about-choice');
          return parseFloat(getComputedStyle(title).fontSize)>parseFloat(getComputedStyle(article.querySelector('h3')).fontSize)
            && choice.getBoundingClientRect().bottom<=article.getBoundingClientRect().bottom+1;
        }""")
        page.locator("#transfer-review summary").click()
        rows=[]
        for start,end,partial in [
            ("review-account","review-memo",False),("review-payer","review-network",False),
            ("review-recipient","review-memo",False),("review-recipient","review-recipient",False),
            ("review-memo","review-memo",True),("action-about-choice","action-about-choice",False),
        ]:
            page.evaluate("document.querySelector('#guide-article').focus()")
            selected=page.evaluate("""([a,b,partial])=>{
              const first=document.getElementById(a).firstChild,last=document.getElementById(b).firstChild;
              const r=new Range(),s=getSelection();
              r.setStart(first,partial?1:0);r.setEnd(last,partial?last.length-1:last.length);
              s.removeAllRanges();s.addRange(r);return s.toString();
            }""",[start,end,partial])
            assert selected
            page.keyboard.press("Control+c")
            wallet.bring_to_front()
            sink=wallet.locator("textarea")
            sink.fill("")
            sink.press("Control+v")
            pasted=sink.input_value()
            # The browser's plain-text serialization of a definition list
            # can represent block boundaries as spaces, tabs or newlines.
            assert (sub(r"\s+"," ",pasted).strip()==sub(r"\s+"," ",selected).strip() if start!=end else pasted==selected),(start,end,partial,selected,pasted)
            rows.append({"from":start,"to":end,"partial":partial,"selected":selected,"pasted":pasted})
            page.bring_to_front()
        assert page.evaluate("fixture.records().length")==before
        page.evaluate("""()=>{
          const selected=getSelection(),r=new Range();
          r.selectNodeContents(document.getElementById('review-memo'));
          selected.removeAllRanges();selected.addRange(r);
          fixture.status({worldReady:false,resolved:{canPrepare:false,kind:'delivery',label:'Reconnecting'}});
        }""")
        expect(page.locator("#transfer-review")).to_be_hidden()
        page.keyboard.press("Control+c")
        wallet.bring_to_front()
        sink.fill("")
        sink.press("Control+v")
        assert sink.input_value()!=draft
        page.bring_to_front()
        page.evaluate("fixture.status({worldReady:true,resolved:{canPrepare:true,kind:'playing',label:'Live'}})")
        page.keyboard.press("Escape")
        expect(page.locator("#about-action")).to_be_focused()
        expect(page.locator("#text-memo")).to_have_text(draft)
        for field,value in (("amount",page.locator("#transfer-amount").text_content().removesuffix(" ICP")),
                            ("owner",page.locator("#full-recipient").text_content()),("text",draft)):
            control=page.locator('[data-copy="'+field+'"]')
            control.click()
            expect(control).to_have_attribute("data-copied","true")
            wallet.bring_to_front()
            sink.fill("")
            sink.press("Control+v")
            expect(sink).to_have_value(value)
            page.bring_to_front()
        return {"native_external_paste":rows,"dedicated_external_copy":3,
                "reader_copy_saves_no_instructions":True,"stale_transfer_withheld":True}
    finally:
        ctx.close()
        full.close()
