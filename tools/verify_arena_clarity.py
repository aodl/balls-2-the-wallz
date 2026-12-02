"""Disposable Rules20 rehearsal. Observe the focused input before any locator can scroll it."""
import argparse
import functools
import json
import shutil
import subprocess
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--baseline", action="store_true")
parser.add_argument("--fixture", type=Path, help="Use the retained bundle from the specified source")
args = parser.parse_args()
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
app = Path("apps/b2z-observer")
if not args.fixture:
    subprocess.run(["node", "tools/fixtures/prepare-playability-actions.mjs", str(out/"fixture.json")], check=True)
    subprocess.run(["node_modules/.bin/esbuild", "tools/fixtures/playability-action-browser.mjs", "--bundle", "--platform=browser", "--format=esm", "--outfile="+str(out/"fixture.mjs")], check=True)
    (out/"index.html").write_text((app/"index.html").read_text().replace('src="./app.mjs"', 'src="./fixture.mjs"'))
    for asset in ["style.css", "balls-to-the-wallz-b2z-wordmark.svg", "icon.svg"]:
        shutil.copyfile(app/asset, out/asset)
    shutil.copytree(app/"cursors",out/"cursors",dirs_exist_ok=True)
    for asset in ["favicon.ico","balls-to-the-wallz-b2-icon-matched.svg"]:
        shutil.copyfile(app/asset,out/asset)
server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SimpleHTTPRequestHandler, directory=args.fixture or out))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, chromium_sandbox=True)
    ctx = browser.new_context(viewport={"width":320,"height":640})
    page = ctx.new_page()
    page.on("pageerror", lambda e: print(e, flush=True))
    page.goto(f"http://localhost:{server.server_port}/?case=fieldGuide&rules20&arrival")
    page.wait_for_function("()=>!!window.fixture")
    if not args.baseline:
        page.locator("#welcome-explore").click()
    page.locator("#join-action").click()
    field = page.locator("#sending-account")
    field.fill("review")
    field.press("Shift+ArrowLeft")
    rows = []
    for h in [350, 640, 350, 640]:
        page.set_viewport_size({"width":320, "height":h})
        page.wait_for_timeout(400)
        row = page.evaluate("""()=>{const f=document.querySelector('#sending-account'),r=f.getBoundingClientRect(),n=document.querySelector('[data-board-quarter="0"]').getBoundingClientRect(), hit=x=>document.elementFromPoint(x,r.y+r.height/2)===f;
        return {height:innerHeight,input:r.toJSON(),north:n.toJSON(),button:document.querySelector('#identity-save').getBoundingClientRect().toJSON(),hit:[hit(r.left+4),hit(r.right-4),hit(n.left+n.width/2)],focus:f===document.activeElement,range:[f.selectionStart,f.selectionEnd],text:f.value}}""")
        rows.append(row)
        if h==350:
            page.screenshot(path=str(out/"account-contracted.png"))
    field.fill(page.evaluate("fixture.world().cannons[0].account"))
    page.locator("#identity-save").click()
    page.wait_for_timeout(500)
    page.evaluate("fixture.shell.controller.cancel();fixture.camera.scale=42;fixture.camera.centre(455,455);fixture.draw()")
    page.locator("#centre-cannon").click()
    roster = page.locator("#own-cannons button")
    if roster.first.is_visible():
        roster.last.click()
    page.wait_for_timeout(1200)
    nav=page.evaluate("""()=>{const s=fixture.summary();return {pose:s.camera,selected:s.selected,locateVisible:!!document.querySelector('#locate-context').offsetWidth,subject:fixture.point(s.selected)}}""")
    (out/"results.json").write_text(json.dumps({"resize":rows,"navigation":nav},indent=2))
    ctx.close()
    browser.close()
    if not args.baseline:
        assert all(all(r["hit"]) and r["focus"] and r["range"]==[5,6] and r["text"]=="review" for r in rows)
        assert not nav["locateVisible"] and 0 < nav["subject"]["x"] < 320 and 0 < nav["subject"]["y"] < 640
        assert all(0 <= r["button"]["y"] and r["button"]["bottom"] <= r["height"] for r in rows)
