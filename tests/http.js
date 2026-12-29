'use strict';
/* End-to-end test: tijdelijke database en voorbeeldtafels, geen echte reserveringen. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),R=require('../js/reservation-rules');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'seefi-test-'));
const config=path.join(tmp,'config.json');fs.writeFileSync(config,JSON.stringify({fourPersonTables:1,sixPersonTables:1,eightPersonTables:1,closedDates:[]}));
const port=String(20000+Math.floor(Math.random()*20000));
const password='testing-only-'+randomUUID();
const server=spawn(process.execPath,[path.join(__dirname,'../server/start.js')],{env:{...process.env,PORT:port,HOST:'127.0.0.1',SEEFI_CONFIG:config,SEEFI_DB_PATH:path.join(tmp,'test.sqlite'),SEEFI_ADMIN_PASSWORD:password},stdio:['ignore','pipe','inherit']});
const base='http://127.0.0.1:'+port, auth='Basic '+Buffer.from('seefi:'+password).toString('base64');
const request=(url,body,admin=false)=>fetch(base+url,{headers:{...(admin?{Authorization:auth}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
(async()=>{
  await new Promise((ok,fail)=>{const timeout=setTimeout(()=>fail(new Error('Serverstart timeout')),8000);server.once('exit',()=>{clearTimeout(timeout);fail(new Error('Server gestopt'));});server.stdout.on('data',()=>{clearTimeout(timeout);ok();});});
  const now=R.now(),date=Array.from({length:7},(_,i)=>R.add(now.date,i+1)).find(d=>R.dateStatus(d,now)==='open');
  const q='/api/availability?start='+date+'&people=8';
  const page=await request('/reserveren.html');assert.equal(page.status,200);assert.ok((await page.text()).includes('js/reservation.js'));
  assert.equal((await request('/server/config.json')).status,404);assert.equal((await request('/beheer')).status,401);assert.equal((await request('/beheer',null,true)).status,200);
  assert.equal((await (await request(q)).json()).days[0].slots[0].status,'available');
  const payload={date,time:'17:00',people:8,name:'Testgast',phone:'0612345678',note:'',requestId:randomUUID()};
  const [a,b]=await Promise.all([request('/api/reservations',payload),request('/api/reservations',{...payload,requestId:randomUUID()})]);
  assert.deepEqual([a.status,b.status].sort(),[201,409]);const success=await (a.status===201?a:b).json();
  const live=await (await request(q)).json();
  assert.equal(live.days[0].slots.find(s=>s.time==='18:30').status,'full');assert.equal(live.days[0].slots.find(s=>s.time==='19:00').status,'available');
  const list=await (await request('/api/admin/reservations?start='+date,null,true)).json();assert.equal(list.items.length,1);
  assert.equal((await request('/api/admin/cancel',{reference:success.reference},true)).status,200);
  assert.equal((await (await request(q)).json()).days[0].slots[0].status,'available');
  console.log('PASS: webserver, statische pagina, authenticatie, privébestanden, gelijktijdige boeking, overlap, annulering.');
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>{server.kill();server.once('exit',()=>fs.rmSync(tmp,{recursive:true,force:true}));});
