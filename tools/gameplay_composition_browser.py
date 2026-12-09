"""Exercise gameplay controls against a built populated Rules20 browser fixture."""
import argparse
import functools
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from initial_cannon_aim_browser import first_pose, aim_to_pinch


def check_row(row):
    gaps=row.evaluate("""n=>{const boxes=Array.from(n.children,e=>e.getBoundingClientRect());
        const [icon,id,count]=boxes;const text=document.createRange();text.selectNodeContents(n.lastElementChild);
        return [id.left-icon.right,text.getBoundingClientRect().left-id.right,
            n.getBoundingClientRect().right-text.getBoundingClientRect().right]}""")
    assert gaps[0]>=4 and gaps[1]>=4 and 0<gaps[2]<24,gaps


def exercise(browser, url, width, height):
    context = browser.new_context(viewport={"width": width, "height": height}, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(10000)
    try:
        page.goto(url + "/?case=fieldGuide&rules20")
        page.wait_for_function("()=>!!window.fixture")
        page.locator("#join-action").click()
        page.locator("#sending-account").fill(page.evaluate("fixture.world().cannons[0].account"))
        page.locator("#identity-save").click()
        launcher = page.locator("#centre-cannon")
        page.keyboard.press("Tab")
        launcher.focus()
        launcher.hover()
        hint = page.locator("#cannon-hint")
        expect(hint).to_be_in_viewport(ratio=1)
        page.evaluate("document.documentElement.style.fontSize='24px'")
        expect(hint).to_be_in_viewport(ratio=1)
        page.evaluate("document.documentElement.style.fontSize=''")
        launcher.click()
        rows = page.locator("#own-cannons button")
        expect(rows.first).to_have_accessible_name("Cannon #1 · Connected Balls 2")
        expect(rows.first.locator("use")).to_have_attribute("href", "#cannon-symbol")
        assert "Cannon" not in rows.first.inner_text()
        check_row(rows.first)
        expect(hint).to_be_hidden()
        bounds = page.locator("#workspace").bounding_box()
        rail = page.locator("#structure-rail").bounding_box()
        assert bounds["x"] >= rail["x"] + rail["width"] or bounds["y"] + bounds["height"] < rail["y"]
        rows.first.click()
        first = first_pose(page)
        assert first["hits"] == ["aim-handle"] * 5
        aim_to_pinch(page, first)
        if width < height:
            page.set_viewport_size({"width": 844, "height": 390})
        pose = first_pose(page)
        assert pose["hits"] == ["aim-handle"] * 5 and pose["clear"]
        for control in ("#fit", "#zoom-in", "#aim-handle"):
            expect(page.locator(control)).to_be_in_viewport(ratio=1)
            assert page.locator(control).evaluate("""e=>{const r=e.getBoundingClientRect();
                return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}""")
        page.locator("#move-action").click()
        cell = page.evaluate("fixture.proposal().cell")
        assert cell == page.evaluate("fixture.destinations().cell") and cell is not None
        memo = page.locator("#text-memo").inner_text()
        assert not page.evaluate("fixture.choose(fixture.world().cannons[0].cell)")
        assert page.locator("#text-memo").inner_text() == memo
        page.evaluate("fixture.pose(500500,80)")
        page.locator("#locate-destination").click()
        expect(page.locator("#locate-destination")).to_be_hidden()
        assert page.evaluate("fixture.proposal().cell") == cell
        page.set_viewport_size({"width": 320, "height": 640})
        shout = page.locator("#war-cry")
        shout.fill("Draft π")
        shout.evaluate("n=>{window.originalField=n;n.setSelectionRange(2,5)}")
        annotated = page.locator("#text-memo").text_content()
        page.set_viewport_size({"width": 320, "height": 350})
        page.wait_for_function("()=>fixture.camera.viewport.height===350")
        assert shout.evaluate("""n=>{const r=n.getBoundingClientRect();return n===originalField &&
            n===document.activeElement && n.selectionStart===2 && n.selectionEnd===5 &&
            document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}""")
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_function("()=>fixture.camera.viewport.height===844")
        assert page.locator("#text-memo").text_content() == annotated
        page.keyboard.press("Escape")
        page.locator("#board").press("b")
        expect(page.locator("#ball-mode-label")).to_contain_text("Current heading")
        page.get_by_role("button", name="Stop following").click()
        assert page.evaluate("!fixture.shell.followedBall() && fixture.shell.selectedBalls().size===1")
        page.get_by_role("button", name="Clear selection").click()
        expect(page.locator("#ball-mode")).to_be_hidden()
        page.locator("#identify-button").click()
        page.locator("#menu-account").click()
        account_row = page.locator("#account-cannons button").first
        expect(account_row).to_have_accessible_name("Cannon #1 · Connected Balls 2")
        expect(account_row.locator("use")).to_have_attribute("href", "#cannon-symbol")
        check_row(account_row)
        return {"start": [width,height], "roster": bounds, "first": first, "landscape": pose,
                "move_cell": cell, "draft_return": True, "ball_exit": True}
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixture", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1",0),functools.partial(SimpleHTTPRequestHandler,directory=args.fixture)) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(chromium_sandbox=True)
            rows = [exercise(browser, f"http://localhost:{server.server_port}", *size)
                    for size in ((844,390),(390,844))]
            args.output.write_text(json.dumps(rows, indent=2)+"\n")
            browser.close()
        server.shutdown()
