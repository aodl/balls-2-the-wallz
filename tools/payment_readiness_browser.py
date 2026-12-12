"""Controlled readiness transitions with native focus, input and clipboard."""
import json

from playwright.sync_api import expect
from retained_payment_browser import MEMO, tab_to

OWNER = '[data-copy=owner]'
PAYER = '#payer-change'
COPY_MEMO = '[data-copy=text]'
SENTINEL = 'untouched clipboard'


def readiness_interruptions(page, output, *, baseline=False):
    page.evaluate("""async sentinel => {
      const write = navigator.clipboard.writeText.bind(navigator.clipboard);
      await write(sentinel);
      window.resetProbeClipboard = () => write(sentinel);
      window.copyProbe = {writes: 0, native: [], trace: []};
      navigator.clipboard.writeText = value => {
        copyProbe.writes++;
        if (copyProbe.hold) return new Promise((_, reject) => {
          window.denyPendingCopy = () => reject(new Error('Fixture late clipboard denial'));
        });
        return copyProbe.deny ? Promise.reject(new Error('Fixture clipboard denial')) : write(value);
      };
      document.addEventListener('copy', e => copyProbe.native.push({
        trusted: e.isTrusted, prevented: e.defaultPrevented
      }));
      window.readiness = fresh => fixture.status({phase: 'PLAYING', live: true,
        verified: true, fresh, healthy: true, operationalFresh: true, advancing: true,
        operational: {run: {running: true, idle: false, last_error: [],
          pace: {mode: 'Trickle', nominal_milli: 100, supported_milli: 100,
            admission_open: true}}, source: {binding_checked: true, last_error: []}}});
    }""", SENTINEL)
    owner = page.locator(OWNER)
    memo = page.locator('#text-memo')
    packet_now = """() => {
      const q = fixture.paymentTestArcade.paymentInstructions();
      if (!q) return null;
      const {cannon, owner, recipient, angle, requested, cry, memo, hex, amount} = q;
      return JSON.stringify({cannon, owner, recipient, angle, requested, cry, memo, hex, amount: String(amount)});
    }"""
    packet = page.evaluate(packet_now)
    assert packet is not None

    def observe(label, focus, *, ready, packet_present=True):
        expect(page.locator(focus)).to_be_focused()
        row = page.evaluate("""label => {
          const active = document.activeElement;
          const copy = document.querySelector('[data-copy=owner]');
          const result = {label, focus: active.id || active.dataset.copy || active.tagName,
            nativeDisabled: copy.disabled, ariaDisabled: copy.getAttribute('aria-disabled'),
            describedBy: copy.getAttribute('aria-describedby'),
            ready: document.querySelector('#transfer-controls').dataset.paymentReady,
            status: document.querySelector('#arena-note').textContent,
            writes: copyProbe.writes, saved: fixture.records().length};
          copyProbe.trace.push(result);
          return result;
        }""", label)
        assert row['ready'] == str(ready).lower(), row
        assert page.evaluate(packet_now) == (packet if ready else None), row
        if packet_present:
            assert row['status'] == ('Slow prelaunch' if ready else 'Verification delayed'), row
            assert row['nativeDisabled'] is False, row
            assert row['ariaDisabled'] == (None if ready else 'true'), row
            assert row['describedBy'] == (None if ready else 'transfer-unavailable'), row
            expect(memo).to_have_text(MEMO)
            if not ready:
                expect(page.locator('#transfer-unavailable')).to_be_visible()
        return row

    def toggle(fresh):
        page.evaluate('fresh => readiness(fresh)', fresh)

    def blocked_clipboard(writes=0, *, native_copy=False):
        actual_writes = page.evaluate('copyProbe.writes')
        saved = page.evaluate('fixture.records().length')
        assert (actual_writes, saved) == (writes, 0), (actual_writes, saved)
        value = page.evaluate('navigator.clipboard.readText()')
        # The existing canceled native event explicitly supplies empty text.
        # Chromium may replace the clipboard with that empty value.
        assert value in ((SENTINEL, '') if native_copy else (SENTINEL,)), 'Unexpected clipboard content'

    def click_unavailable(locator):
        # Locator.click correctly honors aria-disabled, so send a real pointer
        # hit and exercise the application's click guard.
        locator.scroll_into_view_if_needed()
        box = locator.bounding_box()
        page.mouse.click(box['x'] + box['width']/2, box['y'] + box['height']/2)

    # A current, authenticated world can have closed admission. Retain
    # the exact draft while explaining the operational pause.
    unavailable = page.locator('#transfer-unavailable')
    page.evaluate("""() => fixture.status({phase:'PLAYING', live:true,
      verified:true, fresh:true, operationalFresh:true, healthy:true,
      operational:{run:{running:true, last_error:[],
        pace:{mode:'ReserveProtection', admission_open:false, nominal_milli:0, supported_milli:0}},
        source:{binding_checked:true, last_error:[]}}})""")
    expect(page.locator('#arena-note')).to_have_text('Game paused · low energy')
    expect(unavailable).to_have_text('Game paused · low energy')
    expect(unavailable).to_be_visible()
    expect(memo).to_have_text(MEMO)
    assert page.evaluate(packet_now) is None
    assert page.locator('[data-copy]:enabled').count() == 0
    blocked_clipboard()
    toggle(False)
    expect(unavailable).to_have_text('Waiting for verification')
    toggle(True)
    expect(unavailable).to_be_hidden()
    assert page.evaluate(packet_now) == packet

    tab_to(page, PAYER)
    page.keyboard.press('Tab')
    observe('forward arrival', OWNER, ready=True)
    toggle(False)
    expect(page.locator('#transfer-amount')).to_be_hidden()
    page.screenshot(path=output/'verification-delayed.jpg', quality=88,
                    clip={'x': 0, 'y': 48, 'width': 844, 'height': 337},
                    mask=[page.locator(s) for s in ('.identity-summary', '#text-memo')],
                    mask_color='#272e32')
    if baseline:
        before = page.evaluate("""() => ({
          active: document.activeElement.tagName,
          nativeDisabled: document.querySelector('[data-copy=owner]').disabled,
          ready: document.querySelector('#transfer-controls').dataset.paymentReady,
          status: document.getElementById('arena-note').textContent
        })""")
        assert before == {'active': 'BODY', 'nativeDisabled': True,
                          'ready': 'false', 'status': 'Verification delayed'}, before
        (output/'verification-baseline.json').write_text(json.dumps(before,indent=2)+'\n')
        return
    observe('interruption while focused', OWNER, ready=False)
    click_unavailable(owner)
    page.keyboard.press('Enter')
    page.keyboard.press('Space')
    blocked_clipboard()
    page.evaluate("""() => getSelection().selectAllChildren(document.querySelector('#payment-owner'))""")
    page.keyboard.press('Control+c')
    assert page.evaluate('copyProbe.native.at(-1)') == {'trusted': True, 'prevented': True}
    page.evaluate('getSelection().removeAllRanges()')
    blocked_clipboard(native_copy=True)
    page.evaluate('resetProbeClipboard()')
    toggle(True)
    observe('recovery at recipient', OWNER, ready=True)
    blocked_clipboard()

    # Deliver readiness loss during the real keydown, before native Tab's
    # default navigation runs. Cover arrival from either neighbouring control.
    for start, key in ((PAYER, 'Tab'), (COPY_MEMO, 'Shift+Tab')):
        tab_to(page, start)
        page.evaluate("""() => {
          function interruptOnTab(e) {
            if (e.key !== 'Tab') return;
            document.removeEventListener('keydown', interruptOnTab, true);
            readiness(false);
          }
          document.addEventListener('keydown', interruptOnTab, true);
        }""")
        page.keyboard.press(key)
        observe(f'interruption during {key}', OWNER, ready=False)
        page.keyboard.press(key)
        other = COPY_MEMO if key == 'Tab' else PAYER
        observe(f'user leaves recipient with {key}', other, ready=False)
        toggle(True)
        observe(f'recovery after {key} navigation', other, ready=True)
    blocked_clipboard()

    # A delayed clipboard denial must not take focus back from a user who
    # moved to the next control while the write was pending.
    page.evaluate('copyProbe.hold = true')
    owner.click()
    page.wait_for_function('()=>typeof denyPendingCopy === "function"')
    page.keyboard.press('Tab')
    expect(page.locator(COPY_MEMO)).to_be_focused()
    page.evaluate('copyProbe.hold = false; denyPendingCopy()')
    expect(page.locator('#manual-value')).to_be_enabled()
    observe('late clipboard denial after user Tab', COPY_MEMO, ready=True)
    blocked_clipboard(writes=1)

    # Chromium can keep the selection in a disabled textarea after focus
    # leaves it. Unavailability must clear the fallback's selected value.
    page.evaluate('copyProbe.deny = true')
    owner.click()
    expect(page.locator('#manual-value')).to_be_focused()
    toggle(False)
    expect(page.locator('#manual-copy')).to_be_hidden()
    expect(page.locator('#manual-value')).to_be_disabled()
    expect(page.locator('#manual-value')).to_have_value('')
    expect(page.locator('#manual-handoff')).to_be_disabled()
    page.keyboard.press('Control+c')
    page.locator('#manual-handoff').dispatch_event('click')
    blocked_clipboard(writes=2, native_copy=True)
    page.evaluate('resetProbeClipboard()')
    toggle(True)
    expect(page.locator('#manual-copy')).to_be_hidden()
    assert page.evaluate(packet_now) == packet
    blocked_clipboard(writes=2)

    # Invalidate the proposal while verification is still delayed. Closing
    # must leave recovery on the focus destination chosen by Close.
    tab_to(page, OWNER)
    toggle(False)
    page.locator('#close-panel').click()
    expect(page.locator('#workspace')).to_be_hidden()
    expect(page.locator('#manual-copy')).to_be_hidden()
    expect(page.locator('#manual-value')).to_have_value('')
    active = page.evaluate('document.activeElement.id')
    assert active and active != 'close-panel'
    toggle(True)
    observe('recovery after Close', f'#{active}', ready=False, packet_present=False)
    blocked_clipboard(writes=2)
    (output/'verification-focus.json').write_text(json.dumps(page.evaluate('copyProbe'),indent=2)+'\n')
