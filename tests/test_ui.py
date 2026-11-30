"""Browser DOM interaction smoke test. Uses real HTML/CSS/JS and an in-memory
IndexedDB shim because the sandbox blocks navigation to local HTTP servers.
Requires Python playwright and Chromium. No network or real Gemini key used.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import re, os
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'index.html').read_text()
html=re.sub(r'<script\b[^>]*>.*?</script>','',html,flags=re.S)
html=re.sub(r'<link rel="stylesheet"[^>]*>','',html)
shim=(ROOT/'tests/test_api.cjs').read_text().split('class MemoryDB{',1)[1].split('vm.runInThisContext',1)[0]
shim='class MemoryDB{'+shim
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(html)
    page.add_style_tag(content=(ROOT/'static/style.css').read_text())
    page.add_script_tag(content="window.setImmediate=fn=>setTimeout(fn,0); if(!crypto.randomUUID)crypto.randomUUID=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');")
    page.add_script_tag(content=shim.replace('globalThis.indexedDB={open()', 'Object.defineProperty(globalThis,"indexedDB",{configurable:true,value:{open()').replace('}};\n','}}});\n'))
    # Seed a legacy profile to verify upgrade behavior (60 coins, Forest theme).
    page.add_script_tag(content="window.NOTEPILOT_CONFIG={geminiApiKey:'',geminiModel:'gemini-3.5-flash-lite'};")
    for filename in ['ocr.js','gemini_direct.js','web_api.js']:
        page.add_script_tag(content=(ROOT/'static'/filename).read_text())
    page.evaluate("async()=>{await NotePilotLocal.api('/api/state');memoryDB.stores.settings.set('profile',{id:'profile',coins:60,unlocked:['lavender','ocean','forest','sunset'],equipped:'forest',rewardedIds:[]});}")
    page.add_script_tag(content=(ROOT/'static/app.js').read_text())
    expect(page.locator('#startup-notice')).to_be_hidden(timeout=5000)
    page.locator('#nav-shop').click()
    expect(page.locator('#shop-tabs button')).to_have_count(5)
    expect(page.locator('#shop-grid article')).to_have_count(9)
    owl=page.locator('#shop-grid article').filter(has_text='Night Owl')
    owl.get_by_role('button',name='Unlock · 25 coins').click()
    expect(page.locator('#shop-balance')).to_contain_text('35 coins')
    expect(page.locator('#profile-avatar')).to_have_text('🦉')
    for label,num in [('Themes',10),('Card skins',7),('Avatar frames',6),('Titles',5)]:
        page.locator('#shop-tabs').get_by_role('button',name=label,exact=True).click()
        expect(page.locator('#shop-grid article')).to_have_count(num)
    page.locator('#shop-tabs').get_by_role('button',name='Card skins',exact=True).click()
    page.locator('#shop-grid article').filter(has_text='Notebook').get_by_role('button',name='Unlock · 30 coins').click()
    expect(page.locator('#shop-balance')).to_contain_text('5 coins')
    expect(page.locator('html')).to_have_attribute('data-card','notebook')
    page.locator('#nav-library').click()
    page.locator('#new-class').click()
    expect(page.locator('#modal')).to_be_visible()
    page.locator('#new-class-name').fill('CS 382')
    page.locator('#modal').get_by_role('button',name='Create class').click()
    expect(page.locator('#modal')).to_be_hidden()
    expect(page.locator('#library-folder')).to_have_value('CS 382')
    page.locator('#import-cards').click()
    expect(page.locator('#import-course')).to_have_value('CS 382')
    page.locator('#import-title').fill('Computer architecture')
    page.locator('#import-text').fill('Bad row')
    page.locator('#modal').get_by_role('button',name='Import cards').click()
    expect(page.locator('#modal-error')).to_contain_text('tab')
    page.locator('#import-text').fill('CPU\tCentral processing unit\nRAM\tRandom access memory')
    page.locator('#modal').get_by_role('button',name='Import cards').click()
    expect(page.locator('#study-heading')).to_have_text('Computer architecture')
    page.get_by_role('button',name='Flip card').click()
    expect(page.locator('.answer')).to_have_text('Central processing unit')
    page.get_by_role('button',name='Got it',exact=True).click()
    expect(page.locator('#coin-balance')).to_contain_text('10 coins')
    page.locator('#nav-library').click()
    expect(page.locator('#library-folder')).to_have_value('CS 382')
    expect(page.locator('#material-grid')).to_contain_text('Computer architecture')
    # Exercise the upload-file import path as well.
    page.locator('#import-cards').click()
    page.locator('#import-file').set_input_files({'name':'Additional.tsv','mimeType':'text/tab-separated-values','buffer':b'Cache\tFast memory\nRegister\tCPU storage'})
    expect(page.locator('#import-title')).to_have_value('Additional')
    page.locator('#modal').get_by_role('button',name='Import cards').click()
    expect(page.locator('#study-heading')).to_have_text('Additional')
    page.locator('#nav-library').click()
    expect(page.locator('#material-grid')).to_contain_text('Additional')
    # Share an existing set and import the link as a new, independently saved copy.
    page.locator('#material-grid article').filter(has_text='Computer architecture').get_by_role('button',name='Share',exact=True).click()
    expect(page.locator('#share-link')).not_to_have_value('')
    link=page.locator('#share-link').input_value()
    token=link.split('#share=')[1]
    shared=page.evaluate('(t)=>NotePilotLocal.decodeShare(t)',token)
    assert shared['sources']==[] and 'status' not in shared['items'][0]
    page.locator('#share-sources').check()
    expect(page.locator('#share-status')).to_contain_text('snapshot')
    token_with_notes=page.locator('#share-link').input_value().split('#share=')[1]
    assert page.evaluate('(t)=>NotePilotLocal.decodeShare(t)',token_with_notes)['sources']
    page.locator('#modal-close').click()
    page.evaluate('(t)=>location.hash="share="+t',token)
    expect(page.locator('#modal-title')).to_have_text('Open shared study set')
    expect(page.locator('#modal-body')).to_contain_text('Computer architecture')
    page.locator('#share-course').select_option('CS 382')
    page.get_by_role('button',name='Add to my study sets').click()
    expect(page.locator('#study-heading')).to_have_text('Computer architecture')
    expect(page.locator('#study-progress')).to_have_text('0/2 marked known')
    expect(page.locator('#modal')).to_be_hidden()
    result=page.evaluate("async()=>{const m=(await NotePilotLocal.api('/api/state')).materials.filter(m=>m.title==='Computer architecture');return m.map(x=>({known:x.known,course:x.course,id:x.id,mode:x.mode}));}")
    assert len(result)==2 and len({m['id'] for m in result})==2 and sorted(m['known'] for m in result)==[0,1]
    assert all(m['course']=='CS 382' for m in result)
    page.locator('#nav-library').click()
    page.evaluate('location.hash="share=invalid!"')
    expect(page.locator('#modal-title')).to_have_text('Cannot open shared set')
    page.get_by_role('button',name='Back to library').click()
    expect(page.locator('#modal')).to_be_hidden()
    # Download format is accepted by the shared file importer for all types.
    import json
    page.locator('#share-file').set_input_files({'name':'set.npshare.json','mimeType':'application/json','buffer':json.dumps(shared).encode()})
    expect(page.locator('#modal-title')).to_have_text('Open shared study set')
    page.get_by_role('button',name='Cancel',exact=True).click()
    expect(page.locator('#modal')).to_be_hidden()
    page.locator('#focus-toggle').click()
    expect(page.locator('html')).to_have_class(re.compile('focus-mode'))
    page.locator('#focus-toggle').click()
    page.locator('#nav-shop').click()
    page.locator('#shop-tabs').get_by_role('button',name='Avatars',exact=True).click()
    expect(page.locator('#shop-avatar')).to_have_text('🦉')
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'mobile horizontal overflow'
    assert not errors, errors
    print('PASS: Chromium DOM controls: 37 cosmetics, legacy coins/theme, purchase avatar/card skin, classes, import validation, flashcard review rewards, focus mode, shared link preview, class assignment, independent progress, invalid link and share-file preview, narrow viewport (mock storage).')
    browser.close()
