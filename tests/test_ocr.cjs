/* Run `node tests/test_ocr.cjs` for browser OCR adapter checks with mocked engine. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
let created=0, terminated=0, recognized=[];
const reports=[];
globalThis.window={Tesseract:{createWorker:async language=>{
  assert.equal(language,'eng');created++;
  return {
    recognize:async image=>{recognized.push(image);return {data:{text:'  ATP is a cellular energy carrier.  '}};},
    terminate:async()=>{terminated++;}
  };
}}};
globalThis.document={createElement:tag=>{
  if(tag!=='canvas')throw new Error('Unexpected DOM element');
  return {width:0,height:0,getContext:()=>({}),rendered:false,toBlob(cb){cb(new Blob(['image'],{type:'image/png'}));}};
}};
globalThis.createImageBitmap=async blob=>({width:blob.size?300:100,height:100,close(){}});
vm.runInThisContext(fs.readFileSync(__dirname+'/../static/ocr.js','utf8'));
(async()=>{
  const ocr=window.NotePilotOCR;
  assert.equal(ocr.MAX_JOBS,60);
  const session=ocr.createSession(message=>reports.push(message));
  assert.equal(await session.recognize('first image','Slide 1'),'ATP is a cellular energy carrier.');
  assert.equal(await session.recognize('second image','Slide 2'),'ATP is a cellular energy carrier.');
  assert.equal(created,1,'one worker reused across images');
  assert.equal(recognized.length,2);
  assert.ok(reports.some(x=>x.includes('Slide 1')||x.includes('slide 1')));
  await session.close();
  assert.equal(terminated,1);
  await assert.rejects(session.recognize('third','Slide 3'),/ended/);
  const page={getViewport:({scale})=>({width:600*scale,height:900*scale}),render:()=>({promise:Promise.resolve()})};
  const blob=await ocr.renderPage(page);
  assert.equal(blob.type,'image/png');
  assert.ok(await ocr.readableImage(new Blob(['x'])));
  const limit=ocr.createSession();
  for(let i=0;i<60;i++)await limit.recognize('x','Page '+i);
  await assert.rejects(limit.recognize('x','Page 61'),/more than 60/);
  await limit.close();
  assert.equal(terminated,2);
  console.log('PASS: OCR English initialization, recognition, worker reuse/cleanup, PDF render helper, image eligibility, progress and 60-job safety limit (mocked)');
})().catch(e=>{console.error('FAIL:',e);process.exitCode=1;});
