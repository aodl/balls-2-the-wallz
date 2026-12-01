#!/usr/bin/env python3
"""Exercise actual frontend bytes and same-origin browser storage around reinstall."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin, directory, phase = sys.argv[1:]
origin_parts = urlsplit(origin)
assert origin_parts.scheme == "http" and origin_parts.hostname.endswith(".localhost")
out = Path(directory)
backend = "s5ir5-gqaaa-aaaas-amyna-cai"

def open_account(page):
    page.locator("#identify-button").click()
    page.locator("#menu-account").click()

def physical_storage(page):
    return page.evaluate("""() => Object.fromEntries(Object.entries(localStorage)
      .filter(([name]) => name.startsWith('BTZ-identify-v1:') || name.startsWith('B2Z-activity-v1:')))""")

def instruction_digests(storage):
    return {name: sha256(value.encode()).hexdigest() for name, value in storage.items()
            if name.startswith("B2Z-activity")}

with sync_playwright() as pw:
    context = pw.chromium.launch_persistent_context(
        out / "chromium-disposable-profile",
        channel="chromium", chromium_sandbox=True, headless=True, reduced_motion="reduce",
        viewport={"width": 1440, "height": 900}, permissions=["clipboard-read", "clipboard-write"],
    )
    denied = []
    def guard(route):
        req = route.request
        url = urlsplit(req.url)
        website = url.netloc == origin_parts.netloc and req.method in {"GET", "HEAD", "OPTIONS"}
        signed_reads = (url.hostname == "icp-api.io"
                        and req.method == "POST" and url.path.endswith(("/query", "/read_state")))
        if website or signed_reads:
            route.continue_()
        else:
            denied.append({"method": req.method, "host": url.hostname, "path": url.path})
            route.abort()
    context.route("**/*", guard)
    page = context.pages[0]
    traces = []
    try:
        assert page.goto(origin + "/", wait_until="domcontentloaded", timeout=45000).status == 200
        page.wait_for_function("""id=>globalThis.__dtrLive?.connected && __b2zExperience?.session?.ready
          && __b2zExperience.session.recording.canister_id===id
          && __b2zExperience.session.config.rules_version===20
          && __b2zExperience.session.referenceWorld.cannons.length>0""", arg=backend, timeout=65000)
        assert page.evaluate("isSecureContext && location.origin") == origin
        assert page.evaluate("document.querySelector('script[src$=\"app.mjs\"]').src").startswith(origin + "/")
        remembered_before = physical_storage(page)
        if phase == "baseline":
            cannon = page.evaluate("__b2zExperience.session.referenceWorld.cannons[0]")
            open_account(page)
            page.locator("#sending-account").fill(cannon["account"])
            page.locator("#remember-account").check()
            page.locator("#identity-save").click()
            page.keyboard.press("Escape")
        else:
            prior = json.loads((out / "browser-baseline.json").read_text())
            cannon_id = prior["cannon"]
            assert sorted(remembered_before) == prior["storage_keys"]
            if phase == "recovery":
                prior = json.loads((out / "browser-candidate.json").read_text())
            assert instruction_digests(remembered_before) == prior["instruction_digests"]
            cannon = page.evaluate("id=>__b2zExperience.session.referenceWorld.cannons.find(x=>String(x.id)===id)", cannon_id)
            assert cannon is not None
            open_account(page)
            details = page.locator("details").filter(has=page.locator("#saved-list"))
            if details.count() and not details.evaluate("element=>element.open"):
                details.locator(":scope > summary").click()
            expect(page.locator("#saved-list")).to_be_visible()
            page.keyboard.press("Escape")
        for width, height in ([(1440, 900), (390, 844), (320, 640), (320, 350)]
                              if phase == "candidate" else [(1440, 900)]):
            page.set_viewport_size({"width": width, "height": max(640,height)})
            page.locator("#centre-cannon").click()
            roster = page.get_by_role("button", name=f"Cannon #{cannon['id']} ·", exact=False)
            expect(roster).to_be_visible()
            roster.click()
            if page.locator("#action-view").is_hidden() and page.locator("#fire-action").is_visible():
                page.locator("#fire-action").click()
            expect(page.locator("#action-view")).to_be_visible(timeout=15000)
            expect(page.locator("[data-copy=amount]")).to_be_enabled(timeout=15000)
            if height != max(640, height):
                page.set_viewport_size({"width": width, "height": height})
                page.wait_for_function("h=>__b2zCamera.viewport.height===h", arg=height)
            if phase == "baseline":
                page.locator("[data-copy=amount]").click()
                page.wait_for_function("""()=>document.querySelector('#copy-feedback').textContent.includes('saved')
                  || !document.querySelector('#manual-copy').hidden""")
                if page.locator("#manual-copy").is_visible():
                    expect(page.locator("#manual-value")).not_to_have_value("")
                    page.locator("#manual-handoff").click()
            assert any(name.startswith("B2Z-activity") and value
                       for name, value in physical_storage(page).items())
            row = {"viewport": [width,height], "manual_instructions_saved": True}
            if phase == "candidate":
                before = page.locator("#about-action").bounding_box()
                assert before and (before["width"],before["height"]) == (44,44)
                page.locator("#about-action").click()
                expect(page.get_by_text("Current transfer", exact=True)).to_be_visible()
                page.get_by_text("Current transfer", exact=True).click()
                page.keyboard.press("Escape")
                expect(page.locator("#about-action")).to_be_focused()
                row["about"] = {"target_css_pixels": [44,44], "current_transfer_and_focus_return": True}
            traces.append(row)
            page.keyboard.press("Escape")
        persisted = physical_storage(page)
        assert any(name.startswith("B2Z-activity") for name in persisted)
        assert not [req for req in denied if req["method"] not in {"GET", "HEAD", "OPTIONS"}], denied
        (out / f"browser-{phase}.json").write_text(json.dumps({
            "status": "PASS", "phase": phase, "origin": origin, "backend": backend,
            "cannon": str(cannon["id"]), "storage_keys": sorted(persisted),
            "instruction_digests": instruction_digests(persisted), "cases": traces,
        }, indent=2) + "\n")
    finally:
        context.close()
