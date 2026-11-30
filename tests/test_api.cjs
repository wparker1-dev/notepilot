/* Data-layer regression test. Run: node tests/test_api.cjs
   Simulates IndexedDB transaction events; does not replace a real-browser E2E test. */
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
globalThis.crypto=webcrypto;
globalThis.location={href:'https://student.github.io/notepilot/'};
globalThis.window={NOTEPILOT_CONFIG:{aiEndpoint:''}};
class MemoryDB{
  constructor(){this.stores={};}
  createObjectStore(name){this.stores[name]=new Map();}
  transaction(names,mode){return new MemoryTransaction(this);}
}
class MemoryTransaction{
  constructor(db){this.db=db;this.active=0;this.aborted=false;this.completeScheduled=false;}
  objectStore(name){
    const map=this.db.stores[name], tx=this;
    return {
      get(key){return tx.request(()=>structuredClone(map.get(key)));},
      getAll(){return tx.request(()=>[...map.values()].map(v=>structuredClone(v)));},
      put(data){return tx.request(()=>{map.set(data.id,structuredClone(data));return data.id;});},
      delete(key){return tx.request(()=>map.delete(key))}
    };
  }
  request(fn){
    this.active++;
    const req={onsuccess:null,onerror:null,result:undefined};
    setImmediate(()=>{
      if(this.aborted)return;
      try{req.result=fn();req.onsuccess?.({target:req});}
      catch(e){this.error=e;this.abort();}
      this.active--;
      if(!this.active&&!this.completeScheduled){this.completeScheduled=true;setImmediate(()=>{if(!this.aborted&&this.active===0)this.oncomplete?.();});}
    });
    return req;
  }
  abort(){this.aborted=true;this.onabort?.();}
}
const memoryDB=new MemoryDB();
globalThis.indexedDB={open(){
  const req={result:memoryDB,onsuccess:null,onerror:null,onupgradeneeded:null};
  setImmediate(()=>{req.onupgradeneeded?.();req.onsuccess?.();});return req;
}};
vm.runInThisContext(fs.readFileSync(__dirname+'/../static/web_api.js','utf8'));
const api=window.NotePilotLocal.api;
(async()=>{
 const baseline=await api('/api/state');assert.deepEqual(baseline.documents,[]);
 assert.deepEqual(baseline.classes,[]);await api('/api/classes','POST',{name:'CS 382'});await api('/api/classes','POST',{name:'CS 382'});assert.deepEqual((await api('/api/state')).classes,['CS 382']);await assert.rejects(api('/api/classes','POST',{name:'*'}));
 const note=Array.from({length:10},(_,i)=>`Biology concept ${i}: Enzyme mechanism ${i} describes how the reactants interact with each other during a controlled metabolic process.`).join('\n');
 const {id:sourceId}=await api('/api/paste','POST',{title:'Class biology notes',text:note});
 assert.equal((await api('/api/state')).documents.length,1);
 const {id:mid,count}=await api('/api/generate','POST',{title:'My Exam 1',kind:'flashcards',mode:'rules',source_ids:[sourceId],count:12});
 assert.ok(count>=8,`rule generation gave ${count}`);
 let m=await api('/api/materials/'+mid);
 assert.equal(m.items.length,count);assert.ok(m.items.every(x=>x.refs.every(r=>m.sources.some(s=>s.ref===r))));
 let item=m.items[0];
 let result=await api(`/api/materials/${mid}/progress`,'POST',{item_id:item.id,status:'known',version:m.version});
 assert.equal(result.earned,5);
 m=await api('/api/materials/'+mid);
 result=await api(`/api/materials/${mid}/progress`,'POST',{item_id:item.id,status:'review',version:m.version});
 m=await api('/api/materials/'+mid);
 result=await api(`/api/materials/${mid}/progress`,'POST',{item_id:item.id,status:'known',version:m.version});
 assert.equal(result.earned,0,'same item cannot earn coins twice');
 const chat=await api(`/api/materials/${mid}/chat`,'POST',{message:'Where is the enzyme mechanism described?',mode:'rules',item_id:item.id});
 assert.ok(chat.refs.length>=1);
 m=await api('/api/materials/'+mid);
 await api(`/api/materials/${mid}/items/${item.id}`,'PUT',{front:'Edited question',back:'Edited answer',version:m.version});
 m=await api('/api/materials/'+mid);assert.equal(m.items[0].front,'Edited question');
 await api(`/api/materials/${mid}/undo`,'POST',{version:m.version});
 m=await api('/api/materials/'+mid);assert.notEqual(m.items[0].front,'Edited question');
 for(const next of m.items.slice(1,8)){
  const fresh=await api('/api/materials/'+mid);
  await api(`/api/materials/${mid}/progress`,'POST',{item_id:next.id,status:'known',version:fresh.version});
 }
 const s=await api('/api/shop');assert.equal(s.profile.coins,40);
 const bought=await api('/api/shop/buy','POST',{theme:'ocean'});
 assert.equal(bought.profile.coins,5);assert.equal(bought.profile.equipped,'ocean');
 await api('/api/shop/equip','POST',{theme:'lavender'});
 assert.equal((await api('/api/shop')).profile.equipped,'lavender');
 assert.ok((await api('/api/state')).materials.length===1);
 // V2 migration and independently equipped cosmetics.
 let oldProfile=memoryDB.stores.settings.get('profile');
 delete oldProfile.loadout;delete oldProfile.studyDays;oldProfile.equipped='ocean';oldProfile.coins=200;
 memoryDB.stores.settings.set('profile',oldProfile);
 let shop=await api('/api/shop');assert.equal(shop.catalog.length,37);assert.equal(shop.profile.loadout.theme,'ocean');assert.equal(shop.profile.loadout.avatar,'pilot');
 await api('/api/shop/buy','POST',{item:'owl'});await api('/api/shop/buy','POST',{item:'notebook'});await api('/api/shop/buy','POST',{item:'gold-frame'});await api('/api/shop/buy','POST',{item:'curious'});
 shop=await api('/api/shop');assert.deepEqual(shop.profile.loadout,{theme:'ocean',avatar:'owl',card:'notebook',frame:'gold-frame',title:'curious'});assert.equal(shop.profile.coins,60);
 await assert.rejects(api('/api/shop/buy','POST',{item:'owl'}));await assert.rejects(api('/api/shop/buy','POST',{item:'dragon'}));await assert.rejects(api('/api/shop/equip','POST',{item:'wizard'}));
 await api('/api/shop/equip','POST',{item:'pilot'});assert.equal((await api('/api/shop')).profile.loadout.card,'notebook');
 await api('/api/documents/'+sourceId,'PUT',{course:'Biology 101'});await api('/api/materials/'+mid,'PUT',{course:'Biology 101'});
 let records=await api('/api/state');assert.equal(records.documents[0].course,'Biology 101');assert.equal(records.materials[0].course,'Biology 101');
 const {id:correction}=await api('/api/paste','POST',{title:'OCR notes',course:'Biology 101',text:'A recognition mistake needs correcting.'});
 await api('/api/documents/'+correction,'PUT',{units:['Corrected recognition text.']});assert.equal((await api('/api/documents/'+correction)).units[0].text,'Corrected recognition text.');await api('/api/documents/'+correction,'DELETE');
 await assert.rejects(api('/api/documents/'+sourceId,'PUT',{units:[]}),/locked/);
 const capped=await api('/api/generate','POST',{title:'Limited cards',kind:'flashcards',mode:'rules',source_ids:[sourceId],count:3,full:false});assert.equal(capped.count,3);
 let seenDifficulty;window.NotePilotGemini={request:async(task,input)=>{seenDifficulty=input.difficulty;return {items:[{front:'Application question',back:'Source-based answer',refs:[input.sources[0].ref]}]};}};
 await api('/api/generate','POST',{title:'Application exam',kind:'exam',mode:'ai',source_ids:[sourceId],count:5,difficulty:'application'});assert.equal(seenDifficulty,'application');
 const imported=await api('/api/import-cards','POST',{title:'Imported',course:'CS',text:'CPU\tCentral processing unit\nRAM\tRandom access memory'});assert.equal(imported.count,2);
 let importedSet=await api('/api/materials/'+imported.id);assert.equal(importedSet.items[0].front,'CPU');assert.equal(importedSet.sources.length,2);
 await api('/api/materials/'+imported.id+'/progress','POST',{item_id:importedSet.items[0].id,status:'review',version:importedSet.version});assert.equal((await api('/api/shop')).streak,1);
 await assert.rejects(api('/api/import-cards','POST',{title:'Bad',text:'no tabs'}),/tab/);
 console.log('PASS V2: 37 cosmetics, migration, independent equip, insufficient coins, folders, editable OCR, count limit, AI difficulty, TSV import, daily streak');

 // File OCR integration: an image upload becomes a source-linked, stored document.
 let ocrClosed=0,ocrCalled=0;
 window.NotePilotOCR={
   createSession:()=>({recognize:async()=>{ocrCalled++;return 'ATP carries energy throughout cellular processes and is important in biology lectures.';},close:async()=>{ocrClosed++;}}),
   readableImage:async()=>true
 };
 const img=new File([new Uint8Array([137,80,78,71])],'diagram.png',{type:'image/png'});
 const form=new FormData();form.append('ocr_mode','auto');form.append('files',img);
 const scanned=await api('/api/upload','POST',form);
 assert.equal(scanned.ids.length,1);
 const OCRdoc=await api('/api/documents/'+scanned.ids[0]);
 assert.ok(OCRdoc.units[0].text.includes('ATP carries energy'));
 assert.ok(OCRdoc.units[0].label.includes('OCR'));
 assert.equal(ocrCalled,1);assert.equal(ocrClosed,1);
 const formNoOCR=new FormData();formNoOCR.append('ocr_mode','off');formNoOCR.append('files',img);
 await assert.rejects(api('/api/upload','POST',formNoOCR),/enable OCR/);
 await api('/api/documents/'+scanned.ids[0],'DELETE');
 const snapshot=await api('/api/materials/'+mid);
 await assert.rejects(api(`/api/materials/${mid}/items/${item.id}`,'PUT',{front:'Should fail',back:'Stale write',version:snapshot.version-1}));
 let guide=await api('/api/generate','POST',{title:'Guide',kind:'guide',mode:'rules',source_ids:[sourceId],count:5});
 assert.ok(guide.count>0);
 let exam=await api('/api/generate','POST',{title:'Exam',kind:'exam',mode:'rules',source_ids:[sourceId],count:5});
 assert.ok(exam.count>0);
 const sharing=window.NotePilotLocal;
 for(const set of [imported,guide,exam]){
   const original=await api('/api/materials/'+set.id);
   for(const include of [false,true]){
     const data=await sharing.createShare(set.id,include);
     assert.equal(data.kind,original.kind);assert.equal(!!data.sources.length,include);
     const token=await sharing.encodeShare(data);const decoded=await sharing.decodeShare(token);assert.deepEqual(decoded,data);
     assert.ok(!JSON.stringify(data).includes('rewarded'));assert.ok(!('messages' in data));
     const out=await sharing.importShare(decoded,'CS 382');const copy=await api('/api/materials/'+out.id);
     assert.notEqual(copy.id,original.id);assert.equal(copy.kind,original.kind);assert.equal(copy.course,'CS 382');assert.equal(copy.mode,'shared');
     assert.equal(copy.items.length,original.items.length);assert.ok(copy.items.every(i=>i.status==='new'&&!i.rewarded&&!original.items.some(x=>x.id===i.id)));
     assert.ok(copy.items.every(i=>i.refs.every(r=>copy.sources.some(u=>u.ref===r))));assert.deepEqual(copy.messages,[]);
   }
 }
 await assert.rejects(sharing.decodeShare('g!!!'),/Could not open/);
 await assert.rejects(sharing.decodeShare('u'+'a'.repeat(16001)),/oversized/);
 const data=await sharing.createShare(imported.id,false);data.items[0].refs=[99];await assert.rejects(sharing.importShare(data,''),/reference/);
 console.log('PASS: sharing flashcards, guides, exams; optional cited sources; new IDs and review status; malformed and oversized links rejected');
 await assert.rejects(api('/api/documents/'+sourceId,'DELETE'),/Delete the study sets/);
 for(const record of (await api('/api/state')).materials)await api('/api/materials/'+record.id,'DELETE');
 for(const record of (await api('/api/state')).documents)await api('/api/documents/'+record.id,'DELETE');
 assert.equal((await api('/api/state')).documents.length,0);
 console.log('PASS: persistence, class-specific generation, citations, study progress, no repeat coin rewards, source helper, editing, undo, shop, stale versions, guide, exam, protected source delete');
})().catch(e=>{console.error('FAIL:',e);process.exitCode=1;});
