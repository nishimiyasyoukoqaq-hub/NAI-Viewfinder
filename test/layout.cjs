const {open,base}=require('./env.cjs');
const path=require('node:path'),url=require('node:url'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
const b=await open(true);
try{
 const errors=[];
 for(const [width,height,dpr] of [[1500,960,1],[1600,900,1],[1920,1080,1],[1366,768,1],[1280,720,1],[1150,672,1.25],[1100,696,1],[1021,650,1],[1000,680,1.5],[960,610,1],[985,615,2]]){
 const p=await b.newPage({viewport:{width,height},deviceScaleFactor:dpr});
 p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(String(e)));
 await p.goto(url.pathToFileURL(path.join(base,'dist','NAI取景台.html')).href);await p.waitForFunction(()=>window.__NAI_READY__);
 const snap=(name)=>p.screenshot({path:path.join(base,'_temp','layout-'+name+'.png')});
 const check=async()=>{
  await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  const result=await p.evaluate(()=>{
    const failures=[];
    for(const b of document.querySelectorAll('button,#cast,#handSelectors,.files,header,.tools,.libraryFoot,.promptbar,.identity,.axis,.jointbox,#switches,#categories,.inspector,.library,#extras,.center')){
     if(!b.clientWidth||!b.clientHeight)continue;
     const r=b.getBoundingClientRect();
     if(b.scrollWidth>b.clientWidth+2||r.right>innerWidth+1||r.left< -1)failures.push([b.id||b.className||b.title,b.clientWidth,b.scrollWidth,Math.round(r.right)]);
    }
    const cards=document.getElementById('cards');
    return {failures,extra:cards.scrollHeight-cards.clientHeight};
  });
  if(result.failures.length||result.extra>5)errors.push({width,height,dpr,...result});
 };
 await check();
 const notice=await p.locator('#modal').evaluate(e=>({height:e.scrollHeight,visible:e.clientHeight,width:e.scrollWidth,available:e.clientWidth}));
 if(notice.height>notice.visible+2||notice.width>notice.available+2)errors.push({width,height,notice});
 await p.click('#noticeOK');
 await check();await p.click('#add');await check();
 await p.click('[data-panel=actor]');await check();if(width===960)await snap('small');
 await p.click('[data-panel=options]');await check();
 if(width===1500){
  await p.click('[data-panel=camera]');await p.click('[data-group="双人"]');await p.click('[data-pose=highfive]');
  const set=async(k,v)=>{await p.fill('#n-'+k,String(v));await p.press('#n-'+k,'Enter')};
  await set('az',-12);await set('el',-9);await set('roll',-7);
  await p.click('#fit');await p.click('[data-show=camera]');await p.selectOption('#quickMode','precise');
  await p.mouse.move(10,10);await p.waitForFunction(()=>[...document.querySelectorAll('.pose img')].every(n=>n.naturalWidth>0));
  await p.waitForTimeout(250);await snap('cover');await check();
 }
 await p.close();console.log('Checked',width,height,dpr);
 }
 console.log('Layout issues',JSON.stringify(errors));assert.equal(errors.length,0);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
