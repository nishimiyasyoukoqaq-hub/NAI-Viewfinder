import {el,button,pressed} from './controls.js';
import {methodBy,groupBy,mainText} from './deck.js';

// Group statistics are independent of the public teaching examples.
export function rankTechniques(hits){
 const buckets=new Map(),list=[];
 for(const r of hits){
  if(!r.method||!methodBy.has(r.method))continue;
  if(!buckets.has(r.method))buckets.set(r.method,[]);
  buckets.get(r.method).push(r);
 }
 for(const [id,rows] of buckets){
  const m=methodBy.get(id);
  rows.sort((a,b)=>(b.score||0)-(a.score||0)||(b.images||0)-(a.images||0)||a.id.localeCompare(b.id));
  list.push({m,rows,score:m.score,images:m.images});
 }
 return {list,score:list.reduce((n,x)=>n+x.score,0)};
}
export function ranking(content,group,hits,{openCard,openMethod,addHits}){
 const g=groupBy.get(group),d=rankTechniques(hits);
 const head=el('div','rankHead'),intro=el('div','rankIntro');
 head.append(el('strong',null,d.score.toLocaleString('en-US')+' 分'),el('span',null,'当前匹配 '+d.list.length+' 种手法'));
 intro.append(head,el('p',null,'按匿名汇总的手法出现次数排序。一次计一分，同一张里的多次出现只计一张。筛选决定展示哪些手法，每项保留其总体分数。补写示例不参与计分。'));
 if(g?.guide)intro.append(el('b',null,g.guide));
 if(g?.intro)intro.append(el('p',null,g.intro));
 content.append(intro);
 const bar=el('div','rankBar'),cards=el('div','rankCards'),more=button('显示更多手法','继续往下看',()=>appendPage(),'ChevronDown','mutedBtn rankMore');
 let index=0,mode='score';
 const scores=button('按分数','按出现次数排列',()=>sort('score')),images=button('按图数','按覆盖图数排列',()=>sort('images'));
 bar.append(el('strong',null,'写法排行'),el('span','space'),scores,images);
 content.append(bar,cards,more);
 function appendPage(){
  const upper=Math.min(index+14,d.list.length);
  const max=d.list[0]?.[mode]||1;
  for(;index<upper;index++){
   const {m,rows,score,images:count}=d.list[index];
   const c=el('section','rankCard'),line=el('div','rankLine');
   line.append(el('span','rankN',String(index+1).padStart(2,'0')),el('b',null,m.name),el('span','space'),
    el('small',null,score+' 分  /  '+count+' 图'));
   const meter=el('div','rankMeter'),v=el('div');v.style.width=(d.list[index][mode]/max*100)+'%';meter.append(v);
   c.append(line,meter,el('p',null,m.guide.replaceAll('；','。')));
   const best=rows[0],sample=button('','查看示例、来源和权重',()=>openCard(best),null,'rankSample');
   sample.append(el('span',null,best.id+(best.score?' · '+best.score+' 分':' · 示例')),el('code',null,mainText(best)));
   const tools=el('div','rankActions');
   const expand=button('全部示例 · '+m.count,'转到完整手法 '+m.id,()=>openMethod(m),'ChevronRight');
   expand.dataset.technique=m.id;
   const add=button('加入此示例','以当前用词策略加入 '+mainText(best),()=>addHits([best]),'Plus','accent');
   add.dataset.top=best.id;
   tools.append(expand,el('span','space'),add);c.append(sample,tools);cards.append(c);
  }
  more.hidden=index>=d.list.length;
 }
 function sort(k){
  mode=k;index=0;
  d.list.sort((a,b)=>b[mode]-a[mode]||b.score-a.score||b.images-a.images||a.m.id.localeCompare(b.m.id));
  pressed(scores,k==='score');pressed(images,k==='images');cards.replaceChildren();appendPage();
 }
 sort('score');
}
