const {open,base}=require('./env.cjs'),packed=require('./packed.cjs')();
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url');
(async()=>{
 const b=await open(false),p=await b.newPage({viewport:{width:1500,height:960}});
 const errors=[],issues=[];
 p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(5500);
 try{
  await p.goto(url.pathToFileURL(path.join(base,'dist','NAI取景台.html')).href);
  await p.waitForFunction(()=>window.__NAI_READY__);
  await p.click('#noticeOK');
  await p.click('#bookButton');
  const stats=await p.evaluate(()=>{
   const search=q=>{const s=document.getElementById('bookQ');s.value=q;s.dispatchEvent(new InputEvent('input'))};
   for(const id of ['P1063','P1302','P0081','P1605','P1730']){search(id);document.querySelector('.wordMain').click()}
   document.querySelector('[data-groupid="B"]').click();
   return document.getElementById('selN').textContent
  });assert.equal(stats,'5');
  for(const [width,height] of [[1500,960],[1920,1080],[1600,900],[1391,850],[1366,768],[1280,720],[1151,730],[1100,672],[1021,650],[1000,660],[960,610],[930,630],[900,660]]){
   await p.setViewportSize({width,height});
   const result=await p.evaluate((width)=>{
    const issue=[],seen=new Set();
    const report=(x,n,d)=>{if(!seen.has(x)){seen.add(x);issue.push([x,n,d])}};
    const one=s=>document.querySelector(s);
    const bounds=e=>e.getBoundingClientRect();
    for(const g of ['K','B','C','R','S','D','X','M','G','L','F','J','A','N','H','E','Q','']){
     one('[data-groupid="'+g+'"]').click();
     for(const c of document.querySelectorAll('#results .wordCard')){
      const q=c.querySelector('.copyWord');
      if(!q||!q.nextElementSibling.classList.contains('pinWord')||q.getBoundingClientRect().width<16)report('copy control',c.dataset.row,c.innerText);
      const f=c.querySelector('.wordMeta'),n=c.querySelector('.wordName strong'),en=c.querySelector('.english');
      if(bounds(n).bottom>bounds(en).top+.1)report('title-overlap',c.dataset.row,[bounds(n).bottom,bounds(en).top]);
      if(bounds(en).bottom>bounds(f).top+.1)report('english-overlap',c.dataset.row,[bounds(en).bottom,bounds(f).top]);
      if(bounds(f.querySelector('.inspectWord')).right>bounds(c).right+1)report('card-tools',c.dataset.row,Math.ceil(bounds(f.querySelector('.inspectWord')).right-bounds(c).right));
      if(f.scrollWidth>f.clientWidth+2)report('card-overflow',c.dataset.row,[f.scrollWidth,f.clientWidth]);
      if(bounds(f).bottom>bounds(c).bottom+1)report('card-height',c.dataset.row,Math.ceil(bounds(f).bottom-bounds(c).bottom));
     }
     for(const sel of ['#book','#results','#pickFilter','.topicTitle','#chapters','.selActions','#branchList','.basketHead','.basketMeta','#basketTabs','.basketActions','#bagList','.bookHead','#treeView']){
      const e=one(sel);
      if(e.scrollWidth>e.clientWidth+3)report('overrun '+sel,g,[e.scrollWidth,e.clientWidth]);
      if(bounds(e).right>innerWidth+1||bounds(e).bottom>innerHeight+1)report('viewport '+sel,g,[bounds(e).right,bounds(e).bottom]);
     }
     for(const e of document.querySelectorAll('#book button:not(.wordMain):not(.branch):not(.chapter):not(.bagText)')){
      if(!e.clientWidth||!e.clientHeight)continue;
      const r=bounds(e);
      if(e.scrollWidth>e.clientWidth+3||r.right>innerWidth+1)report('button '+(e.id||e.className),g,[e.scrollWidth,e.clientWidth]);
     }
    }
    return issue;
   },width);
   if(result.length)issues.push([width,result]);
   if([1500,960,1021,900].includes(width)){
    await p.fill('#bookQ','轮廓光');await p.waitForTimeout(80);await p.screenshot({path:path.join(base,'_temp','book-width-'+width+'.png')});
   }
  }
  console.log('book issues',JSON.stringify(issues).slice(0,2600),'errors',errors,'words',packed.rows.length);
  assert.equal(issues.length+errors.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
