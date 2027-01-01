const {open,base}=require('./env.cjs');
const path=require('node:path'),url=require('node:url'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const {embeddedFrustum}=await import('../build/frustum.mjs');
 const frame=embeddedFrustum(),cases=require('../data/moss.json').filter(x=>x.trigger);
 const b=await open(false),p=await b.newPage({viewport:{width:1540,height:890}});
 try{
 const err=[],bad=[];p.on('pageerror',e=>err.push(e.stack));
 p.on('console',m=>{if(m.type()==='error')err.push(m.text())});p.setDefaultTimeout(5000);
 const dpage=path.join(base,'_temp','frame-test.html');fs.writeFileSync(dpage,'<meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';img-src data: blob:;frame-src \'self\' about:;font-src data:;connect-src blob: data:;object-src \'none\'"><style>body{margin:0}iframe{display:block;width:100vw;height:100vh;border:0}</style><iframe sandbox="allow-scripts"></iframe>');
 await p.goto(url.pathToFileURL(dpage).href);
 await p.evaluate(doc=>{
  window.replies=[];window.errors=[];
  window.addEventListener('message',ev=>{if(ev.data.source==='vf-moss-2'&&ev.data.event!=='update')window.replies.push(ev.data)});
  document.querySelector('iframe').srcdoc=doc;
 },frame);
 await p.waitForFunction(()=>replies.some(d=>d.event==='ready')).catch(()=>{});
 let ready=await p.evaluate(()=>replies[0]);console.log('Start',ready?.detail,'projections',ready?.projections?.length,err.slice(0,3));
 await p.screenshot({path:path.join(base,'_temp','moss-start.png')});
 if(!ready)throw Error('No ready signal');
 assert.equal(ready.projections.length,27);
 const command=async(cmd,data,id)=>p.evaluate(({cmd,data,id})=>new Promise(resolve=>{
  const on=e=>{if(e.data?.id!==id)return;window.removeEventListener('message',on);clearTimeout(timer);resolve(e.data)};
  window.addEventListener('message',on);
  const timer=setTimeout(()=>{window.removeEventListener('message',on);resolve({error:'timeout'})},3000);
  document.querySelector('iframe').contentWindow.postMessage({source:'vf-studio-2',cmd,data,id},'*');
 }),{cmd,data,id});
 const results=[];
 for(let i=0;i<cases.length;i++){
   const row=cases[i],r=await command('preset',row.trigger,'m'+i);
   const {detail:d}=r;
   if(r.error)bad.push([i,row.name,r.error]);results.push([i,row.name,r.error,d?.projA,d?.scene,d?.fov]);
   if(row.trigger?.steps?.at(-1)?.selector?.startsWith('[data-proj='))assert.equal(d?.projA,row.trigger.steps.at(-1).selector.split("'")[1]);
   if([34,57,82].includes(i)){await p.waitForTimeout(130);await p.screenshot({path:path.join(base,'_temp','moss-'+i+'.png')})}
 }
 const snap=await command('snapshot',null,'ss');console.log('Final',snap.detail?.projA,snap.detail?.people?.length,'Total',cases.length,'Rejected',bad.length,bad,'ERR',err.slice(0,5));
 fs.writeFileSync(path.join(base,'_temp','moss-actions.json'),JSON.stringify({results,bad,err,snap}));
 assert.equal(cases.length,179);assert.equal(bad.length,0);assert.equal(err.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
