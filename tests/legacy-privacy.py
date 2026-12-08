"""Two-diary privacy checks. All external requests are intercepted; no real data is changed."""
import asyncio
import base64
import json
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.async_api import async_playwright

OUTPUT = Path('/tmp/browser/diary-privacy')
OUTPUT.mkdir(parents=True, exist_ok=True)
OWNER = '11111111-1111-4111-8111-111111111111'
A = '22222222-2222-4222-8222-222222222222'
B = '44444444-4444-4444-8444-444444444444'
DIAGNOSE = '--diagnose' in sys.argv

def token():
    encode = lambda v: base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
    return encode({'alg': 'HS256', 'typ': 'JWT'}) + '.' + encode({'sub': OWNER, 'exp': int(time.time()) + 3600}) + '.simulation'

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 379, 'height': 784})
        revoked = False
        deleted = False
        delayed = False
        entered = asyncio.Event()
        release = asyncio.Event()
        errors = []
        writes = []
        results = {}

        async def mock(route):
            nonlocal delayed
            req = route.request
            url = req.url
            query = parse_qs(urlparse(url).query)
            user = {'id': OWNER, 'email': 'privacy@example.invalid', 'aud': 'authenticated', 'role': 'authenticated'}
            if '/auth/v1/user' in url and deleted:
                await route.fulfill(status=401, content_type='application/json', body=json.dumps({'message': 'User from sub claim in JWT does not exist', 'code': 'user_not_found'}))
                return
            if '/auth/v1/token' in url:
                body = {'access_token': token(), 'refresh_token': 'simulation', 'token_type': 'bearer', 'expires_in': 3600, 'user': user}
            elif '/auth/v1/user' in url:
                body = user
            elif '/rest/v1/profiles' in url:
                body = {'name': 'Privacidade'} if 'object+json' in req.headers.get('accept', '') else [{'id': OWNER, 'name': 'Privacidade'}]
            elif '/rest/v1/members' in url:
                diary = query.get('diary_id', [''])[0].removeprefix('eq.')
                if delayed and diary == A:
                    delayed = False
                    entered.set()
                    await release.wait()
                members = [{'user_id': OWNER, 'role': 'dono', 'diaries': {'id': d, 'name': 'Diário ' + ('A' if d == A else 'B'), 'key': 'KEY-TEST1234'}} for d in [A, B] if not (revoked and d == A)]
                if diary:
                    members = [m for m in members if m['diaries']['id'] == diary]
                body = (members[0] if members else None) if 'object+json' in req.headers.get('accept', '') else members
            elif '/rest/v1/' in url:
                if req.method in ['POST', 'PATCH', 'DELETE']:
                    writes.append({'url': url, 'body': req.post_data})
                body = []
            else:
                body = {}
            await route.fulfill(status=200, content_type='application/json', body=json.dumps(body))

        await context.route('https://*.supabase.co/**', mock)
        page = await context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('dialog', lambda d: d.accept())
        await page.goto('http://localhost:8080', wait_until='domcontentloaded')
        f = page.frame_locator('iframe')
        await f.get_by_role('button', name='Abrir o diário').click()
        await f.locator('#pinInput').fill('TEST1234')
        await f.locator('#pinConfirm').fill('TEST1234')
        await f.locator('#pinSubmit').click()
        await f.locator('#email').fill('privacy@example.invalid')
        await f.locator('#pass').fill('simulation-only')
        await f.locator('#go').click()
        await f.locator('#v-home').wait_for(state='visible')
        real = next(x for x in page.frames if '/legacy/' in x.url)
        await f.locator('#list .diary').filter(has_text='Diário A').get_by_role('button', name='Abrir').click()
        await f.locator('#dtitle').filter(has_text='Diário A').wait_for()
        await f.locator('#dX').fill('Rascunho privado do diário A')
        await real.evaluate("FM['" + A + "/secret.txt']={path:'" + A + "/secret.txt',name:'Segredo A',type:'text/plain'}")
        await f.get_by_role('button', name='Voltar', exact=True).click()
        await f.locator('#list .diary').filter(has_text='Diário B').get_by_role('button', name='Abrir').click()
        await f.locator('#dtitle').filter(has_text='Diário B').wait_for()
        await real.evaluate("idbPut({k:'d:" + B + "',userId:accountId(),D:{id:'" + B + "',name:'Diário B',key:'KEY-TEST1234'},role:'dono',S:{pages:[]}})")
        results['draft_and_files_isolated'] = await real.evaluate("$('#dX').value==='' && !Object.keys(FM).some(k=>k.startsWith('" + A + "/'))")
        # Offline storage panel must not reveal attachments from another diary.
        await real.evaluate("""async()=>{await idbPut({k:'file:%s/private-a.txt',blob:new Blob(['A']),name:'Anexo privado A'});await idbPut({k:'file:%s/private-b.txt',blob:new Blob(['B']),name:'Anexo privado B'});await renderOfflineSettings()}""" % (A,B))
        results['offline_panel_isolated'] = await f.locator('#mc').filter(has_text='Anexo privado B').count() == 1 and 'Anexo privado A' not in await f.locator('#mc').inner_text()
        await f.locator('[data-a="settingsClearOffline"]').click()
        results['clearing_b_keeps_a'] = await real.evaluate("(async()=>!!(await idbGet('file:" + A + "/private-a.txt'))&&!(await idbGet('file:" + B + "/private-b.txt')))()")
        await f.locator('#x').click()
        await page.screenshot(path=str(OUTPUT / '1_diary_b.png'))

        # Delay A's first membership read, open B, then let A's stale response finish.
        await real.evaluate("tx('cache','readwrite',s=>s.delete('d:" + A + "'))")
        delayed = True
        await real.evaluate("void (window.openA=startDiary('" + A + "'))")
        await asyncio.wait_for(entered.wait(), 10)
        await real.evaluate("startDiary('" + B + "')")
        release.set()
        await real.evaluate('window.openA')
        results['late_open_cannot_replace_b'] = await real.evaluate("D?.id==='" + B + "'")

        # Revoke membership after deliberately storing local files and an offline send.
        await real.evaluate("startDiary('" + A + "')")
        await real.evaluate("""async()=>{
          await idbPut({k:'d:%s',userId:accountId(),D:{id:'%s',name:'Diário A',key:'KEY-TEST1234'},role:'dono',S:{pages:[]}});
          await idbPut({k:'file:%s/secret.txt',blob:new Blob(['segredo']),name:'Segredo A'});
          await idbPut({k:'table:%s:pages',rows:[{body:'segredo A'}]});
          await idbPut({k:'participants:%s',members:[{name:'Pessoa A'}]});
          await obPut({id:'pending-a',userId:accountId(),diary:'%s',table:'chat_messages',row:{body:'Não enviar após revogação'},files:[],ts:Date.now()});
        }""" % (A, A, A, A, A, A))
        revoked = True
        await real.evaluate("refreshDiaryFromCloud('" + A + "',true)")
        results['revocation_closes_diary'] = await real.evaluate("!D && $('#diaryApp').classList.contains('hidden')")
        await real.wait_for_function("(async()=>!(await cacheAll()).some(x=>belongsToDiary(x,'" + A + "')))()")
        results['revocation_purges_only_a'] = await real.evaluate("""async()=>({clean:!(await cacheAll()).some(x=>x.k==='d:%s'||x.k.startsWith('file:%s/')||x.k.startsWith('table:%s:')||x.k==='participants:%s'),queue:!(await obAll()).some(x=>x.diary==='%s'),b:!!(await idbGet('d:%s'))})""" % (A,A,A,A,A,B))
        await page.screenshot(path=str(OUTPUT / '2_revoked.png'))
        await real.evaluate('flush()')
        results['revoked_send_quarantined'] = await real.evaluate("(async()=> (await tx('outbox','readonly',s=>s.get('pending-a')))?.diary==='" + A + "')()")

        # Deleted-account rejection must stop cached opening rather than trust a local session.
        deleted = True
        await real.evaluate("startDiary('" + B + "')")
        results['deleted_account_cannot_open_cache'] = await real.evaluate("!accountId() && !D && $('#v-auth').classList.contains('hidden')===false")
        await page.screenshot(path=str(OUTPUT / '3_deleted_account.png'))
        print(json.dumps(results, ensure_ascii=False, indent=2))
        print('JavaScript errors:', errors)
        if not DIAGNOSE:
            assert results['draft_and_files_isolated']
            assert results['offline_panel_isolated']
            assert results['clearing_b_keeps_a']
            assert results['late_open_cannot_replace_b']
            assert results['revocation_closes_diary']
            assert results['revocation_purges_only_a'] == {'clean': True, 'queue': True, 'b': True}
            assert results['deleted_account_cannot_open_cache']
            assert results['revoked_send_quarantined']
            assert not errors, errors
            assert not any('Não enviar após revogação' in (w['body'] or '') for w in writes)
        await browser.close()

asyncio.run(main())