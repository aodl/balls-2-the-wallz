"""Observe action and declaration transitions on the populated disposable Rules20 fixture."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading

from fluid_playability_browser import settled_panel
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("fixture", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--observe", action="store_true", help="Record the uncorrected baseline")
args = parser.parse_args()
server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SimpleHTTPRequestHandler, directory=args.fixture))
threading.Thread(target=server.serve_forever, daemon=True).start()
results = {}


def summary(name):
    results[name] = page.evaluate("""() => ({
        summary: document.querySelector('#amount-detail').innerText,
        hidden: document.querySelector('#amount-detail').hidden,
        memo: document.querySelector('#text-memo').textContent,
        ready: !!fixture.paymentTestArcade.paymentInstructions(),
        copy: !document.querySelector('[data-copy=text]').disabled
    })""")


with sync_playwright() as pw:
    browser = pw.chromium.launch(chromium_sandbox=True)
    page = browser.new_page(viewport={"width": 1100, "height": 750}, reduced_motion="reduce")
    page.goto(f"http://localhost:{server.server_port}/?case=fieldGuide&rules20")
    page.wait_for_function("()=>!!window.fixture")
    page.locator("#join-action").click()
    account = page.evaluate("fixture.world().cannons[0].account")
    page.locator("#sending-account").fill(account)
    page.locator("#identity-save").click()
    page.wait_for_function("()=>document.querySelector('#workspace').hidden")
    page.evaluate("fixture.select(1)")
    summary("fire")
    page.locator("#move-action").click()
    summary("proposed_move")
    page.locator("#fire-action").click()
    page.locator("#quantity-plus").click()
    summary("two_balls")
    shout = page.locator("#war-cry")
    shout.dispatch_event("compositionstart")
    page.evaluate("fixture.publish('fieldGuide','initial')")
    summary("unprepared_fire")
    shout.dispatch_event("compositionend")
    summary("restored_fire")
    page.locator("#move-action").click()
    summary("proposed_after_two")
    assert page.evaluate("fixture.choose(996004)")
    summary("chosen_move")
    page.evaluate("fixture.pose(996004,48)")
    about = page.locator("#about-action")
    settled_panel(page)
    # The fixture camera has just moved. Check the actual control under the
    # pointer before introducing the publication that invalidates this draft.
    assert about.evaluate("""n=>{const r=n.getBoundingClientRect();
        return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}""")
    rect = about.bounding_box()
    page.mouse.move(rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2)
    about.evaluate("""n=>{n.addEventListener('pointerdown',()=>{
        window.pressedAbout=n.getBoundingClientRect().toJSON()},{once:true})}""")
    page.mouse.down()
    held = page.evaluate('window.pressedAbout')
    assert held and all(held[k]==v for k,v in rect.items()),(rect,held)
    # Observe the live publication synchronously as well as after layout. A
    # transient hint row used to move the held button for a single frame.
    during = page.evaluate("""()=>{
        const button=document.querySelector('#about-action');
        const box=()=>{const {x,y,width,height}=button.getBoundingClientRect();return {x,y,width,height}};
        fixture.publish('fieldGuide','occupied',true);
        const published=box();fixture.draw();return [published,box()];
    }""")
    summary("occupied")
    if not args.observe:
        measured = [*during, about.bounding_box()]
        assert all(sample == rect for sample in measured),(rect,measured)
    page.mouse.up()
    if not args.observe:
        assert page.locator("#reading-layer").evaluate("layer=>layer.open")
        assert page.locator("#transfer-review").is_hidden()
    if page.locator("#reading-layer").evaluate("layer=>layer.open"):
        page.keyboard.press("Escape")
    page.evaluate("fixture.publish('fieldGuide','initial',true);fixture.draw()")
    summary("restored_move")
    page.evaluate("fixture.paymentTestArcade.selectTile(997004)")
    summary("reservoir")
    page.keyboard.press("Escape")
    page.evaluate("fixture.paymentTestArcade.selectDeflector(1)")
    summary("proposed_reorient")
    page.locator("#identify-button").click()
    page.locator("#menu-account").click()
    # Abandon an invalid declaration edit. Forget must clear the retained DOM state.
    page.locator("#change-account").click()
    page.locator("#identity-form summary").click()
    page.locator("#identity-subaccount").fill("bad")
    page.locator("#identity-save").click()
    assert page.locator("#identity-note").text_content()
    page.keyboard.press("Escape")
    page.locator("#identify-button").click()
    page.locator("#menu-account").click()
    page.set_viewport_size({"width": 320, "height": 350})
    page.locator("#identity-forget").click()
    results["forgotten"] = page.evaluate("""() => ({
      blank: !document.querySelector('#sending-account').value && !document.querySelector('#identity-subaccount').value,
      feedback: document.querySelector('#identity-note').textContent,
      focus: document.activeElement.id,
      remember: document.querySelector('#remember-account').checked
    })""")
    if not args.observe:
        assert page.locator("#sending-account").evaluate("""field=>{
            const r=field.getBoundingClientRect();
            return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===field
        }""")
    page.reload()
    page.wait_for_function("()=>!!window.fixture")
    page.locator("#join-action").click()
    assert page.locator("#sending-account").input_value() == ""
    page.locator("#sending-account").fill(account)
    page.locator("#identity-save").click()
    assert page.locator("#centre-cannon").is_visible()
    browser.close()

args.output.write_text(json.dumps(results, indent=2) + "\n")
if not args.observe:
    assert results["fire"]["summary"] == "1 ball" and results["two_balls"]["summary"] == "2 balls"
    assert results["reservoir"]["summary"] == "1 reservoir"
    for name in ("unprepared_fire", "occupied"):
        assert results[name] == dict(summary="", hidden=True, memo="", ready=False, copy=False), name
    assert results["proposed_reorient"]["ready"] and results["proposed_reorient"]["memo"].startswith("DROT 1 ")
    assert results["restored_fire"] == results["two_balls"]
    assert results["chosen_move"] == results["restored_move"] and results["chosen_move"]["ready"]
    assert results["forgotten"] == dict(blank=True, feedback="", focus="sending-account", remember=True)

    for name in ("proposed_move", "proposed_after_two"):
        assert results[name]["ready"] and results[name]["memo"].startswith("MOVE ")
        assert "ball" not in results[name]["summary"]
