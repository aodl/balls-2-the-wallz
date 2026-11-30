"""Disposable Rules20 roster, contextual placement and native reader regression."""
from playwright.sync_api import expect

from fluid_playability_browser import settled_panel
from interaction_polish_browser import scene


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
            for target in ("#locate-context", "#focus-cannon"):
                control = page.locator(target)
                if control.is_visible() and control.is_enabled():
                    control.click()
            settled_panel(page)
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
            rows.append({"reservoir": reading(290)})
            page.locator("#about-action").click()
            expect(page.locator("#guide-chapter")).to_have_value("1")
            assert page.locator("#guide-reservoir").evaluate("""n=>{
                const a=n.closest('article').getBoundingClientRect(),h=n.getBoundingClientRect();
                return h.top>=a.top-1 && h.bottom<=a.bottom;
            }""")
            page.keyboard.press("Escape")
            expect(page.locator("#about-action")).to_be_focused()
            prior=page.locator("#workspace").bounding_box()
            page.evaluate("fixture.camera.pan(2,0);fixture.draw()")
            settled_panel(page)
            assert page.locator("#workspace").bounding_box()==prior
            for x,y in ((100,160),(width-100,160),(100,height-160),(width-100,height-160)):
                scene(page,997004,67,x,y)
                settled_panel(page)
                rows.append({"corner":[x,y],"reservoir":reading(290)})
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
        rows.append({"entry": [width, height], "fire": reading(116 if height < 520 else 294 if width == 390 else 240)})
        # Account navigation, Guide and browser focus must not commit a proposal.
        if width > 700:
            page.set_viewport_size({"width": width, "height": height})
            settled_panel(page)
        page.locator("#about-action").click()
        expect(page.locator("#guide-chapter")).to_have_value("2")
        page.locator("#guide-chapter").select_option("1")
        expect(page.locator(".guide-model[data-drawn=true]")).to_have_count(3)
        page.locator("#reader-back").click()
        expect(page.locator("#guide-chapter")).to_have_value("2")
        for scale in (1, 2):
            page.evaluate("s=>document.documentElement.style.fontSize=(s*16)+'px'", scale)
            reader = page.locator("#guide-article")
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
    return rows
