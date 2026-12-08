import asyncio,json,base64,time
from playwright.async_api import async_playwright
ROOT='/tmp/browser/diary-audit/'
from pathlib import Path
Path(ROOT).mkdir(parents=True,exist_ok=True)
# Network-isolated functional audit: never authenticates against or writes to the real project.
UID='11111111-1111-4111-8111-111111111111'
DID='22222222-2222-4222-8222-222222222222'
def jwt(uid=UID):
 enc=lambda o:base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
 return enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})+'.simulation'
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True,args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
  for role in ['dono','convidado']:
   context=await browser.new_context(permissions=['microphone'])
   data={t:[] for t in ['pages','chat_messages','reflexos','moments','page_reads','chat_seen']}
   errors=[]
   current_uid=UID
   unavailable=False
   async def mock(route):
    req=route.request;url=req.url
    if unavailable and '/rest/v1/' in url:
     await route.fulfill(status=503,content_type='application/json',body=json.dumps({'message':'Service unavailable'}));return
    if '/auth/v1/token' in url or '/auth/v1/user' in url:
     user={'id':current_uid,'email':'audit@example.invalid','aud':'authenticated','role':'authenticated','user_metadata':{'name':'Auditoria'}}
     body={'access_token':jwt(current_uid),'token_type':'bearer','expires_in':3600,'refresh_token':'simulation','user':user} if '/token' in url else user
    elif '/auth/v1/logout' in url:body={}
    elif '/rest/v1/profiles' in url:body={'name':'Auditoria'} if 'application/vnd.pgrst.object+json' in req.headers.get('accept','') else [{'id':UID,'name':'Auditoria'}]
    elif '/rest/v1/members' in url:
     member={'role':role,'user_id':UID,'diaries':{'id':DID,'name':'Diário de auditoria','key':'KEY-TEST1234'}}
     if current_uid!=UID:
      await route.fulfill(status=200,content_type='application/json',body='null' if 'application/vnd.pgrst.object+json' in req.headers.get('accept','') else '[]');return
     body=member if 'application/vnd.pgrst.object+json' in req.headers.get('accept','') else [member]
    elif '/rest/v1/' in url:
     table=url.split('/rest/v1/')[1].split('?')[0]
     if req.method in ['POST','PATCH']:
      row=req.post_data_json
      if isinstance(row,list):row=row[0]
      row={**row,'author_id':UID,'created_at':'2026-12-08T17:24:00Z','num':1}
      if table in data:data[table].append(row)
      body=[row]
     else:body=data.get(table,[])
    else:body={}
    await route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
   await context.route('https://*.supabase.co/**',mock)
   page=await context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('dialog',lambda d:d.accept())
   await page.goto('http://localhost:8080',wait_until='domcontentloaded')
   f=page.frame_locator('iframe');await f.get_by_role('button',name='Abrir o diário').click()
   await f.locator('#pinInput').fill('TEST1234');await f.locator('#pinConfirm').fill('TEST1234');await f.locator('#pinSubmit').click()
   await f.locator('#email').fill('audit@example.invalid');await f.locator('#pass').fill('simulation-only');await f.locator('#go').click()
   await f.locator('#list button').click();await f.locator('#dtitle').filter(has_text='Diário de auditoria').wait_for()
   print(role,'opened:',await f.locator('#dtitle').inner_text(),'owner_editor:',await f.locator('#ed-diario').is_visible(),'guest_editor:',await f.locator('#ed-reflexos').is_visible())
   if role=='dono':
    await f.locator('#dT').fill('Página de teste');await f.locator('#dX').fill('Texto de teste persistido na simulação')
    await f.locator('[data-a="savePage"]').click();await f.locator('#l-diario .paper').filter(has_text='Página de teste').wait_for()
   else:
    await f.locator('[data-a="tab"][data-i="reflexos"]').click();await f.locator('#rX').fill('Reflexo de teste');await f.locator('[data-a="saveReflex"]').click()
    await f.locator('#l-reflexos .paper').filter(has_text='Reflexo').wait_for()
   await f.locator('[data-a="tab"][data-i="chat"]').click();await f.locator('#cX').fill('Mensagem auditada');await f.locator('[data-a="sendChat"]').click()
   await f.locator('#l-chat').filter(has_text='Mensagem auditada').wait_for()
   await f.locator('[data-a="rec"][data-i="chat"]').click()
   await f.locator('[data-a="rec"][data-i="chat"]').filter(has_text='A gravar').wait_for()
   await page.wait_for_timeout(1200)
   await f.locator('[data-a="rec"][data-i="chat"]').click();await f.locator('#pv-chat').filter(has_text='voz-').wait_for()
   realframe=next(x for x in page.frames if '/legacy/' in x.url)
   audio=await realframe.evaluate('({size:pend.chat[0].size,type:pend.chat[0].type})');assert audio['size'] > 0
   assert audio['type'].startswith('audio/')
   print(role,'recording:',audio)
   playback=await realframe.evaluate('''async()=>{const f=pend.chat[0],path=D.id+'/test-audio.webm';FM[path]={path,name:f.name,type:f.type,size:f.size};await idbPut({k:offlineKey(path),blob:f,name:f.name,type:f.type});await act.openFile(path);return {source:$('#persistentAudio').src.startsWith('blob:'),visible:!$('#audioDock').classList.contains('hidden')}}''')
   assert playback['source'] and playback['visible']
   await f.locator('#persistentAudio').wait_for(state='visible');await page.wait_for_timeout(400)
   print(role,'playback:',playback,await realframe.evaluate("({time:$('#persistentAudio').currentTime,error:$('#persistentAudio').error?.code||null})"))
   await f.locator('#x').click();await f.locator('[data-a="closeAudio"]').click()
   lock_state=await realframe.evaluate('''async()=>{modal('<video id="lockVideo" controls></video>');const v=$('#lockVideo');v.src=mediaUrl(pend.chat[0]);await v.play();const playing=!v.paused;lockApp();return {playing,paused:v.paused,sourceRemoved:!v.getAttribute('src'),modalHidden:$('#modal').classList.contains('hidden'),urls:mediaUrls.size}}''')
   assert lock_state=={'playing':True,'paused':True,'sourceRemoved':True,'modalHidden':True,'urls':0},lock_state
   await page.screenshot(path=ROOT+role+'-locked-media.png')
   await f.locator('#pinInput').fill('TEST1234');await f.locator('#pinSubmit').click()
   await f.locator('#pinGate').wait_for(state='hidden')
   assert await f.locator('#modal').is_hidden()
   print(role,'media_stopped_after_lock:',lock_state)
   await page.screenshot(path=ROOT+role+'-chat.png')
   await f.get_by_role('button',name='Definições',exact=True).click()
   await f.locator('[data-a="settingsTheme"]').click()
   print(role,'theme:',await realframe.evaluate("document.querySelector('#diaryApp').classList.contains('theme-dark')"))
   await f.locator('[data-a="settingsColor"]').click();await f.locator('[data-color]').nth(3).click();await f.locator('[data-a="settingsBack"]').click()
   await f.locator('[data-a="settingsOffline"]').click();await f.locator('#mc').filter(has_text='Espaço utilizado').wait_for();await f.locator('[data-a="settingsBack"]').click()
   await f.locator('[data-a="settingsPin"]').click();await f.locator('#pinInput').fill('NEWP1234');await f.locator('#pinConfirm').fill('NEWP1234');await f.locator('#pinSubmit').click()
   await f.locator('#pinGate').wait_for(state='hidden');await f.get_by_role('button',name='Bloquear aplicativo').click();await f.locator('#pinInput').fill('BADP1234');await f.locator('#pinSubmit').click()
   print(role,'wrong_pin:',await f.locator('#pinError').inner_text())
   await f.locator('#pinInput').fill('NEWP1234');await f.locator('#pinSubmit').click()
   await f.get_by_role('button',name='Definições',exact=True).click();await f.locator('[data-a="settingsGuests"]').click()
   await f.locator('#mc').filter(has_text='Auditoria').wait_for();await page.screenshot(path=ROOT+role+'-participants.png')
   await f.locator('[data-a="settingsBack"]').click();await f.locator('#x').click()
   await context.set_offline(True)
   await f.locator('[data-a="tab"][data-i="chat"]').click();await f.locator('#cX').fill('Mensagem offline');await f.locator('[data-a="sendChat"]').click()
   await f.locator('#l-chat').filter(has_text='Mensagem offline').wait_for()
   queued=await realframe.evaluate("(async()=>({rows:(await obAll()).length,hasAccount:(await obAll()).every(x=>x.userId===accountId())}))()")
   assert queued['rows']>=1 and queued['hasAccount']
   print(role,'offline_queue:',queued)
   await f.get_by_role('button',name='Definições',exact=True).click();await f.locator('[data-a="settingsSwitch"]').click()
   await f.locator('#list button').wait_for();await context.set_offline(False)
   await f.locator('#list button').click();await f.locator('#dtitle').filter(has_text='Diário de auditoria').wait_for()
   await f.locator('[data-a="tab"][data-i="chat"]').click();await f.locator('[data-a="rec"][data-i="chat"]').click()
   await f.locator('[data-a="rec"][data-i="chat"]').filter(has_text='A gravar').wait_for()
   await f.get_by_role('button',name='Definições',exact=True).click();await f.locator('[data-a="settingsSwitch"]').click();await f.locator('#list button').wait_for()
   assert await realframe.evaluate("recorder?.state||null") in [None,'inactive']
   assert await realframe.evaluate("recordingStream===null")
   print(role,'microphone_stopped_after_leaving:',True)
   assert not await realframe.evaluate('''safeOfficeHtml('<div><img src="missing" onerror="window.__audit=1"></div>').includes('onerror')''')
   print(role,'document_sanitized:',True)
   await f.locator('#list button').click();await f.locator('#dtitle').filter(has_text='Diário de auditoria').wait_for()
   unavailable=True
   await realframe.evaluate("load('pages')")
   assert await realframe.evaluate('serviceAvailable===false')
   await f.locator('[data-a="tab"][data-i="chat"]').click();await f.locator('#cX').fill('Pendente da conta A');await f.locator('[data-a="sendChat"]').click()
   await f.locator('#l-chat').filter(has_text='Pendente da conta A').wait_for()
   await page.wait_for_timeout(150)
   await realframe.evaluate("idbPut({k:'account-marker',value:'private-a'})")
   await f.get_by_role('button',name='Definições',exact=True).click();await f.locator('[data-a="settingsSwitch"]').click();await f.locator('#list button').wait_for()
   await context.set_offline(True)

   await f.locator('#out').click()
   await f.locator('#v-auth').wait_for(state='visible')
   print(role,'logout_login_visible:',await f.locator('#v-auth').is_visible(),'stored_rows:',{k:len(v) for k,v in data.items()},'errors:',errors)
   assert await realframe.evaluate('Object.keys(FM).length===0 && OB.length===0 && !D')
   current_uid='33333333-3333-4333-8333-333333333333'
   unavailable=False
   await f.locator('#email').fill('second@example.invalid');await f.locator('#pass').fill('simulation-only');await f.locator('#go').click()
   await f.locator('#v-home').wait_for(state='visible')
   isolation=await realframe.evaluate("(async()=>({marker:await idbGet('account-marker'),snapshot:await idbGet('d:'+"+json.dumps(DID)+"),queue:(await obAll()).length,cache:(await cacheAll()).length}))()")
   print(role,'isolation_observed:',isolation)
   assert isolation['marker'] is None and isolation['snapshot'] is None and isolation['queue']==0
   assert await realframe.evaluate("(async()=>!(await cacheAll()).some(x=>x.blob))()")
   assert await f.locator('#list button').count()==0
   print(role,'second_account_isolated:',isolation)
   await f.locator('#out').click();await f.locator('#v-auth').wait_for(state='visible')
   current_uid=UID
   unavailable=True
   await f.locator('#email').fill('audit@example.invalid');await f.locator('#pass').fill('simulation-only');await f.locator('#go').click();await f.locator('#v-home').wait_for(state='visible')
   retained=await realframe.evaluate("(async()=>({marker:(await idbGet('account-marker'))?.value,queue:(await obAll()).filter(x=>x.row.body==='Pendente da conta A').length}))()")
   assert retained['marker']=='private-a' and retained['queue']==1
   print(role,'original_account_retained:',retained)
   assert not errors,errors
   await context.close()
  await browser.close()
asyncio.run(main())
