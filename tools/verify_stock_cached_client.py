#!/usr/bin/env python3
"""Check a cached embedded or versioned entry against the running disposable host."""
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

origin, contract_file, output = sys.argv[1:]
origin_parts = urlsplit(origin)
assert origin_parts.scheme == "http" and origin_parts.hostname.endswith(".localhost")
contract = json.loads(Path(contract_file).read_text())
backend = "s5ir5-gqaaa-aaaas-amyna-cai"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chromium", chromium_sandbox=True, headless=True)
    context = browser.new_context(service_workers="block")
    denied = []

    def guard(route):
        request = route.request
        url = urlsplit(request.url)
        if request.method == "GET" and request.url == origin + "/":
            route.fulfill(
                status=200, body=contract["entry"],
                headers={"content-type": "text/html; charset=utf-8", **dict(contract["policy"])},
            )
        elif url.netloc == origin_parts.netloc and request.method in {"GET", "HEAD", "OPTIONS"}:
            route.continue_()
        elif url.hostname == "icp-api.io" and request.method == "POST" and url.path.endswith(("/query", "/read_state")):
            route.continue_()
        else:
            denied.append(request.method)
            route.abort()

    context.route("**/*", guard)
    page = context.new_page()
    page.goto(origin + "/", wait_until="domcontentloaded", timeout=45_000)
    actual = page.evaluate("""async paths=>Object.fromEntries(await Promise.all(paths.map(async path=>{
        const response=await fetch(path,{cache:'no-store'});
        if(!response.ok)throw Error(path+': '+response.status);
        const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
        return [path,Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')];
    })))""", list(contract["dependencies"]))
    assert actual == contract["dependencies"]
    page.wait_for_function("""id=>globalThis.__dtrLive?.connected && __b2zExperience?.session?.ready
        && __b2zExperience.session.recording.canister_id===id
        && __b2zExperience.session.config.rules_version===20""", arg=backend, timeout=65_000)
    assert not [method for method in denied if method not in {"GET", "HEAD", "OPTIONS"}]
    assert page.evaluate("location.origin") == origin
    Path(output).write_text(json.dumps({"status": "PASS", "dependencies": actual, "backend": backend}, indent=2) + "\n")
    context.close()
    browser.close()
