"""Network-isolated checks of confirmation and account-bound signup recovery."""
import asyncio
import base64
import json
import time
from pathlib import Path
from playwright.async_api import async_playwright

OUTPUT = Path('/tmp/browser/diary-registration')
OUTPUT.mkdir(parents=True, exist_ok=True)
OWNER = '11111111-1111-4111-8111-111111111111'
OTHER = '33333333-3333-4333-8333-333333333333'

def token(uid):
    encode = lambda value: base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
    return encode({'alg': 'HS256', 'typ': 'JWT'}) + '.' + encode({'sub': uid, 'exp': int(time.time()) + 3600}) + '.simulation'

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context()
        signup_fails = True
        join_fails = True
        current_uid = OWNER
        join_calls = []
        errors = []

        async def mock(route):
            url = route.request.url
            user = {'id': current_uid, 'email': 'audit@example.invalid' if current_uid == OWNER else 'second@example.invalid', 'aud': 'authenticated', 'role': 'authenticated'}
            if '/auth/v1/signup' in url:
                if signup_fails:
                    await route.fulfill(status=400, content_type='application/json', body=json.dumps({'msg': 'Signup rejected', 'code': 'signup_rejected'}))
                    return
                body = {'id': OWNER, 'email': 'audit@example.invalid'}
            elif '/auth/v1/token' in url:
                body = {'access_token': token(current_uid), 'refresh_token': 'simulation', 'token_type': 'bearer', 'expires_in': 3600, 'user': user}
            elif '/auth/v1/user' in url:
                body = user
            elif '/auth/v1/logout' in url:
                body = {}
            elif '/rest/v1/rpc/join_diary' in url:
                join_calls.append(current_uid)
                if join_fails:
                    await route.fulfill(status=503, content_type='application/json', body=json.dumps({'message': 'Join paused'}))
                    return
                body = {}
            elif '/rest/v1/profiles' in url:
                body = {'name': 'Auditoria'}
            elif '/rest/v1/' in url:
                body = []
            else:
                body = {}
            await route.fulfill(status=200, content_type='application/json', body=json.dumps(body))

        await context.route('https://*.supabase.co/**', mock)
        page = await context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto('http://localhost:8080', wait_until='domcontentloaded')
        f = page.frame_locator('iframe')
        await f.get_by_role('button', name='Abrir o diário').click()
        await f.locator('#pinInput').fill('TEST1234')
        await f.locator('#pinConfirm').fill('TEST1234')
        await f.locator('#pinSubmit').click()
        await f.locator('#pinGate').wait_for(state='hidden')
        await f.locator('[data-m="guest"]').click()
        for name, value in [('name', 'Auditoria'), ('key', 'KEY-TEST1234'), ('email', 'audit@example.invalid'), ('pass', 'simulation-only'), ('pass2', 'simulation-only')]:
            await f.locator('#' + name).fill(value)
        await f.locator('#go').click()
        await f.locator('#msg.err').wait_for()
        real = next(x for x in page.frames if '/legacy/' in x.url)
        assert await real.evaluate("localStorage.getItem(pendingSignupKey('audit@example.invalid'))") is None
        signup_fails = False
        await f.locator('#go').click()
        await f.locator('#msg.ok').wait_for()
        await page.screenshot(path=str(OUTPUT / 'confirmation.png'))
        pending = await real.evaluate("JSON.parse(localStorage.getItem(pendingSignupKey('audit@example.invalid')))")
        assert pending['userId'] == OWNER and pending['kind'] == 'join' and pending['key'] == 'KEY-TEST1234'
        await f.locator('#go').click()
        await f.locator('#msgH.err').wait_for()
        assert await real.evaluate("!!localStorage.getItem(pendingSignupKey('audit@example.invalid'))")
        assert join_calls == [OWNER]
        await f.locator('#out').click()
        await f.locator('#v-auth').wait_for(state='visible')
        current_uid = OTHER
        await f.locator('#email').fill('second@example.invalid')
        await f.locator('#pass').fill('simulation-only')
        await f.locator('#go').click()
        await f.locator('#v-home').wait_for(state='visible')
        await real.evaluate('afterLogin()')
        assert join_calls == [OWNER], join_calls
        await f.locator('#out').click()
        await f.locator('#v-auth').wait_for(state='visible')
        current_uid = OWNER
        join_fails = False
        await f.locator('#email').fill('audit@example.invalid')
        await f.locator('#pass').fill('simulation-only')
        await f.locator('#go').click()
        await f.locator('#v-home').wait_for(state='visible')
        await real.wait_for_function("localStorage.getItem(pendingSignupKey('audit@example.invalid'))===null")
        assert join_calls == [OWNER, OWNER], join_calls
        assert not errors, errors
        print('PASS: rejected signup leaves no intent; confirmation remains visible; failed join is retained; another account cannot consume it; successful retry clears it.')
        await browser.close()

asyncio.run(main())