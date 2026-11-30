/* Direct Gemini browser adapter tests; all Google API responses mocked. */
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '..', 'static', 'gemini_direct.js');
const apiKey = 'FAKE_KEY_ONLY_FOR_TESTS';
let model = 'gemini-3.5-flash-lite';
const outgoing = [];
let status = 200;
let mockResponse;
const window = {NOTEPILOT_CONFIG: {geminiApiKey: apiKey, geminiModel: model}};
const sandbox = {
  window, AbortSignal,
  fetch: async (url, opts) => {
    outgoing.push({url,opts});
    if (status !== 200) return {ok:false,status,json:async()=>({error:{message:'Mock provider error.'}})};
    return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(mockResponse)}]}}]})};
  }
};
vm.runInNewContext(fs.readFileSync(file,'utf8'), sandbox);
const sample = {ref:'bio:1',name:'Biology',label:'Page 1',text:'ATP is an energy molecule.'};
const wrong = {ref:'unknown:2',name:'Unknown',label:'Page 1',text:'Unrelated.'};
(async()=>{
  mockResponse = {items:[{front:'What is ATP?',back:'An energy molecule.',refs:['bio:1']}]};
  const result = await window.NotePilotGemini.request('generate',{sources:[sample],kind:'flashcards',count:4,focus:'ATP'});
  assert.equal(result.items[0].front,'What is ATP?');
  assert.equal(result.items[0].refs[0],'bio:1');
  assert.equal(outgoing[0].url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
  assert.equal(outgoing[0].opts.headers['x-goog-api-key'],apiKey);
  assert.equal(outgoing[0].opts.headers['Content-Type'],'application/json');
  assert.ok(outgoing[0].opts.signal,'timeout configured');
  let body = JSON.parse(outgoing[0].opts.body);
  assert.ok(body.systemInstruction.parts[0].text.includes('source-grounded'));
  assert.ok(body.contents[0].parts[0].text.includes('ATP is an energy molecule'));
  assert.equal(body.generationConfig.responseMimeType,'application/json');
  assert.equal(JSON.stringify(result).includes(apiKey),false,'return data must not echo key');

  mockResponse = {answer:'ATP is a molecule that transfers energy.',refs:['bio:1']};
  const chat = await window.NotePilotGemini.request('chat',{sources:[sample],question:'What does ATP do?',history:[]});
  assert.ok(chat.answer.includes('ATP'));
  assert.equal(chat.refs[0],'bio:1');

  mockResponse = {items:[{front:'Explain ATP',back:'ATP transfers energy.',refs:['bio:1']}]};
  const revise = await window.NotePilotGemini.request('revise',{sources:[sample],kind:'flashcards',instruction:'simplify'});
  assert.equal(revise.items.length,1);

  mockResponse = {items:[{front:'Bad?',back:'Fake.',refs:['unknown:2']}]};
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[sample],kind:'flashcards'}),/invalid references|invalid source references/i);
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[wrong,wrong],kind:'guide'}),/unique valid IDs/);

  status = 429;
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[sample]}),/free-tier.*limit/);
  status = 403;
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[sample]}),/not authorized/);
  status = 404;
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[sample]}),/unavailable/);
  status = 400;
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[sample]}),/rejected this request/);
  status = 200;

  window.NOTEPILOT_CONFIG.geminiApiKey = 'PASTE_YOUR_GEMINI_API_KEY_HERE';
  const before = outgoing.length;
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[sample]}),/not configured/);
  assert.equal(outgoing.length,before,'blank key must not fetch Google');

  window.NOTEPILOT_CONFIG.geminiApiKey = apiKey;
  window.NOTEPILOT_CONFIG.geminiModel = 'unsafe/url';
  await assert.rejects(window.NotePilotGemini.request('generate',{sources:[sample]}),/Invalid Gemini model/);
  assert.equal(outgoing.length,before,'bad model must not fetch Google');
  console.log('PASS: Direct Gemini generation, source references, chat, revise, request formatting, errors and missing key (mocked).');
})().catch(e=>{console.error('FAIL',e);process.exitCode=1;});
