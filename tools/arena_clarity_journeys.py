"""Matched browser journeys on the populated Rules20 disposable fixture. Report handoff digests only."""
import argparse
import functools
import hashlib
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from interaction_polish_browser import scene, board_point

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("fixture", type=Path)
p.add_argument("output", type=Path)
p.add_argument("--baseline", action="store_true")
args = p.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SimpleHTTPRequestHandler, directory=args.fixture))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://localhost:{server.server_port}/?case=fieldGuide&rules20&arrival"
report = {}
def record(key, value):
    report[key] = value
    (args.output/"journeys.json").write_text(json.dumps(report, indent=2)+"\n")
    print(key, flush=True)

def packet(page):
    fields = page.evaluate("""()=>{const q=fixture.paymentTestArcade.paymentInstructions();
        if(!q)return null; return [q.account,q.owner,String(q.amount),q.memo]}""")
    return hashlib.sha256(json.dumps(fields).encode()).hexdigest() if fields else None

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, chromium_sandbox=True, executable_path=pw.chromium.executable_path)
    ctx = browser.new_context(viewport={"width":320,"height":640}, permissions=["clipboard-read","clipboard-write"])
    page = ctx.new_page()
    page.set_default_timeout(7000)
    page.goto(url)
    page.wait_for_function("()=>!!window.fixture")
    if not args.baseline:
        expect(page.locator("#welcome-view")).to_be_visible()
        page.set_viewport_size({"width":320,"height":350})
        expect(page.locator("#welcome-explore")).to_be_in_viewport()
        page.locator("#welcome-guide").click()
        expect(page.locator("#guide-chapter")).to_have_value("0")
        page.locator("#reader-back").click()
        page.keyboard.press("Escape")
        page.reload()
        page.wait_for_function("()=>!!window.fixture")
        expect(page.locator("dialog[open]")).to_have_count(0)
        page.locator("#identify-button").click()
        page.locator("#menu-welcome").click()
        page.locator("#welcome-account").click()
        expect(page.locator("#sending-account")).to_be_focused()
        record("welcome", {"first_visit":True,"reopened":True,"guide_back":True,"dismissal_persisted":True})
        page.locator("#sending-account").fill("invalid!")
        page.locator("#identity-save").click()
        error = page.locator("#identity-note").text_content()
        assert error
        page.locator("#account-help").click()
        page.keyboard.press("Escape")
        expect(page.locator("#account-layer")).to_be_visible()
        expect(page.locator("#sending-account")).to_have_value("invalid!")
        expect(page.locator("#identity-note")).to_have_text(error)
        page.locator("#identity-form summary").click()
        page.locator("#identity-subaccount").focus()
        expect(page.locator("#identity-subaccount")).to_be_in_viewport()
        page.keyboard.press("Escape")
        record("account_help_and_validation",True)
    page.set_viewport_size({"width":1200,"height":800})
    page.locator("#join-action").click()
    page.locator("#sending-account").fill(page.evaluate("fixture.world().cannons[0].account"))
    page.locator("#identity-save").click()
    page.wait_for_function("()=>document.querySelector('#workspace').hidden")
    for kind in ["cannon","diverter"]:
        entity = "cannons" if kind=="cannon" else "deflectors"
        source = page.evaluate(f"fixture.world().{entity}[0].cell")
        scene(page,source,40,510,385)
        if kind=="cannon":
            page.evaluate("fixture.select(1)")
        else:
            page.evaluate("fixture.paymentTestArcade.selectDeflector(1)")
            if args.baseline:
                page.locator("[data-deflector-orientation]:enabled").first.click()
            else:
                expect(page.locator("[data-deflector-orientation][aria-pressed=true]")).to_have_count(1)
                expect(page.locator("#action-prompt")).to_have_text("Current E · Proposed S")
                expect(page.locator("#text-memo")).to_have_text("DROT 1 S")
            rotation=packet(page)
            assert rotation
            record("reorientation_packet", rotation)
        page.locator("#move-action").click()
        if not args.baseline:
            assert packet(page)
            assert page.evaluate("fixture.proposal().cell===fixture.destinations().cell && !!fixture.moveGuide()")
            page.locator("#about-action").click()
            expect(page.locator("#transfer-review")).to_be_visible()
            page.keyboard.press("Escape")
        cell = page.evaluate("""()=>{const m=fixture.paymentTestArcade.moveSelection();
            for(let y=-4;y<=4;y++)for(let x=-2;x<=8;x++){
                const n=(1000+y)%1000*1000+(1000+x)%1000;if(m.legal(n))return n;
            }throw Error('missing legal fixture site')}""")
        scene(page,cell,40,510,385)
        page.mouse.click(*board_point(page,cell))
        # A valid initial destination also enables Copy. Measure the packet
        # only once the deliberate board tap has bound the chosen destination.
        page.wait_for_function("""cell =>
          fixture.proposal().cell === cell &&
          fixture.paymentTestArcade.paymentInstructions()?.cell === cell""",arg=cell)
        expect(page.locator("[data-copy=text]")).to_be_enabled()
        shout=page.locator("#war-cry")
        shout.fill("π")
        chosen=packet(page)
        assert chosen
        page.locator("#about-action").click()
        expect(page.locator("#transfer-review")).to_be_visible()
        page.keyboard.press("Escape")
        assert packet(page)==chosen
        expected=page.locator("#text-memo").text_content()
        other=ctx.new_page()
        other.goto(f"http://localhost:{server.server_port}/style.css")
        other.evaluate("()=>{const t=document.createElement('textarea');document.body.replaceChildren(t);t.focus()}")
        page.bring_to_front()
        copy = page.locator("[data-copy=text]")
        copy.click()
        expect(copy).to_have_attribute("data-copied", "true")
        other.bring_to_front()
        sink = other.locator("textarea")
        sink.press("Control+v")
        expect(sink).to_have_value(expected)
        other.close()
        page.bring_to_front()
        page.locator("#identify-button").click()
        page.locator("#menu-account").click()
        page.keyboard.press("Escape")
        assert packet(page)==chosen
        page.evaluate("fixture.publish('fieldGuide','initial')")
        assert packet(page)==chosen
        page.evaluate("fixture.status({phase:'ERROR',verified:false,fresh:false})")
        assert packet(page) is None
        page.locator("#about-action").click()
        expect(page.locator("#transfer-review")).to_be_hidden()
        page.keyboard.press("Escape")
        record(kind+"_move", {"cell":cell,"packet_sha256":chosen,"external_paste":True,"stale_withheld":True})
        page.evaluate("fixture.render('fieldGuide')")
        page.keyboard.press("Escape")
    ctx.close()
    browser.close()
