import {joints,limitFor,flipped,round,mark,wrap,clamp} from './rig.js';
import {extraOpts,extraProof,defaultOpts,poseBy,handTypes} from './state.js';
import {linkArms} from './contact.js';
import {drawOrbit} from './orbit.js';
import {ratios,makeCamera,shotBtns,shots,cameraPresets,artShots} from './camera.js';
import {$,el,icon,button,pressed,sliders,choose,val,setText,fill,toast} from './controls.js';
const colors=['#68d9c6','#79acf6','#ffa875','#a698f3','#8ecce6'];
const notes={
 smart:'以常用标签为主，补充侧向、倾斜和动作短句。适合直接贴入 NAI。',
 tags:'只用简短标签。省去数值和方向说明，左右和较细的动作可能无法区分。',
 precise:'在标签后补上角度、焦距和距离等英文参数。数值用于描述，成图可能有偏差。'
};
const bilateral=k=>/^[lr][A-Z]/.test(k);
const opposite=k=>(k[0]==='l'?'r':'l')+k.slice(1);
const where={head:'头部',neck:'颈部',pelvis:'骨盆',torso:'躯干'};
export function inspector({ui,actor,select,apply,reframe,refresh,setPanel,setMode,selectJoint,showPrompt,history,markChange,persist}){
 const axes=sliders(history,()=>refresh());
 const presets=()=>actor().mirror?flipped(poseBy(actor().pose).j):poseBy(actor().pose).j;
 const defaultJoint=()=>(presets()[ui.joint]||[0,0,0]);
 const current=()=>actor().j[ui.joint]||[0,0,0];
 const setCamera=(key,v)=>{ui.s.cam[key]=v};
 const both=()=>ui.s.actors.length===2;
 const syncPrompt=()=>{if(ui.show==='camera')showPrompt('full')};
 const desiredSubject=()=>both()&&ui.focusActor?ui.active:null;
 for(const b of $('panels').children)b.onclick=()=>{const v=b.dataset.panel;setPanel(v);if(v==='actor'&&ui.mode!=='move')setMode('pose',false);if(v==='camera')setMode('orbit',false)};
 $('resetCam').onclick=()=>apply(()=>{
  const aspect=ui.s.cam.aspect;
  ui.s.cam={...makeCamera(),az:0,el:0,aspect};reframe();
 });
 for(const b of $('orbitType').children)b.onclick=()=>{ui.relative=b.dataset.rel==='1';refresh();persist()};
 fill($('aspect'),Object.keys(ratios).map(k=>[k,k]));
 $('aspect').onchange=e=>apply(()=>{
  const shot=ui.info?.shot||'full';
  ui.s.cam.aspect=e.target.value;
  if(shotBtns.includes(shot)||shot==='vast')reframe(shot,desiredSubject());
 });
 for(const [i,[key,name,unit,lo,hi,step,digits,reset,help]] of [
  ['az','方位','°',-180,180,.1,2,0,'正值转向场景初始人偶的左侧'],
  ['el','俯仰','°',-90,90,.1,2,0,'正值俯拍，负值仰拍'],
  ['roll','翻滚','°',-180,180,.1,1,0,'正值使画面顺时针倾斜'],
  ['distance','距离','m',.2,45,.01,2,3.3,'相机到取景中心的距离'],
  ['lens','焦距','mm',14,135,1,0,50,'等效焦距，改变透视范围']
 ].entries()){
  axes.create('camAxes',{id:key,name,limits:[lo,hi],unit,step,precision:digits,color:colors[i],log:key==='distance',reset,help,get:()=>ui.s.cam[key],set:v=>setCamera(key,v)});
 }
 for(const x of [18,24,35,50,85]){
  const b=button(x+'',x+' mm',()=>apply(()=>setCamera('lens',x)));b.dataset.lens=x;$('focusMarks').append(b);
 }
 for(const shot of shotBtns){
  const b=button(shots[shot],'按'+shots[shot]+'重新取景',()=>apply(()=>reframe(shot,desiredSubject())));
  b.dataset.shot=shot;$('shotBtns').append(b);
 }
 $('focusTarget').onclick=()=>{
  ui.focusActor=!ui.focusActor;refresh();persist();toast(ui.focusActor?'下一次景别调整对焦人物 '+ui.active:'下一次景别调整包含两人');
 };
 for(const [id,name,az,el,roll] of cameraPresets){
  const b=button(name,name+'  '+az+'° / '+el+'° / '+roll+'°',()=>apply(()=>{
   const shot=ui.info.shot;Object.assign(ui.s.cam,{az,el,roll});
   if(shotBtns.includes(shot)||shot==='vast')reframe(shot,desiredSubject());
  }));b.dataset.cam=id;$('camPresets').append(b);
 }
 fill($('artShots'),[['','组合机位  ·  Anima 与常用镜头'],...artShots.map(p=>[p.id,p.name+'  /  '+p.desc])]);
 $('artShots').onchange=()=>{
  const selected=artShots.find(p=>p.id===$('artShots').value);if(!selected)return;
  const {az,el,roll,lens,shot}=selected;
  apply(()=>{Object.assign(ui.s.cam,{az,el,roll,lens});reframe(shot,desiredSubject())});
  $('artShots').value='';toast('已套用 '+selected.name+'  ·  '+selected.desc);
 };
 for(const [side,key] of [['l','handL'],['r','handR']]){
  const n=$(key);fill(n,Object.entries(handTypes));
  n.onchange=()=>apply(()=>{
   actor().hands[side]=n.value;
   selectJoint(side+'Wrist');syncPrompt();n.blur();
  });
 }
 $('swapHands').onclick=()=>apply(()=>{const h=actor().hands;actor().hands={l:h.r,r:h.l};syncPrompt()});
 for(const b of $('links').children)b.onclick=()=>apply(()=>{
  const result=linkArms(ui.s,b.dataset.link,ui.active);
  if(result.ok){
   selectJoint(result.side+'Wrist');setMode('pose',false);showPrompt('full');
  }
  toast(result.message,!result.ok);
 });
 fill($('joint'),Object.entries(joints).map(([k,v])=>[k,v[0]]));
 $('joint').onchange=e=>{selectJoint(e.target.value);setMode('pose',false);refresh()};
 for(const id of ['A','B']){
  const b=button(id,'编辑人物 '+id,()=>select(id,true));b.dataset.who=id;$('pickPerson').append(b);
 }
 function bindText(key,read,assign){
  const input=$(key);
  input.onfocus=()=>history.begin();
  input.oninput=()=>{history.begin();assign(input.value);refresh()};
  input.onblur=()=>{assign(input.value.trim());history.finish();input.value=read();refresh()};
  input.onkeydown=e=>{if(e.key==='Enter'&&key==='character'){input.blur();e.preventDefault()}};
 }
 $('kind').onchange=e=>apply(()=>{actor().kind=e.target.value;syncPrompt()});
 bindText('character',()=>actor().tag,x=>{actor().tag=x;if(document.activeElement===$('character'))syncPrompt()});
 for(let i=0;i<3;i++){
  axes.create('jointAxes',{id:'j'+i,name:['X 轴','Y 轴','Z 轴'][i],limits:()=>limitFor(ui.joint,i),unit:'°',step:.1,precision:1,color:colors[i],reset:()=>defaultJoint()[i],
   get:()=>current()[i],set:v=>{
    const a=actor(),j=[...current()];j[i]=v;a.j[ui.joint]=j;
    if(j.every((x,n)=>Math.abs(x-defaultJoint()[n])<.001))a.edited=a.edited.filter(k=>k!==ui.joint);
    else mark(a,ui.joint);
    markChange(ui.joint);
   }});
 }
 $('resetJoint').onclick=()=>apply(()=>{
  actor().j[ui.joint]=[...defaultJoint()];actor().edited=actor().edited.filter(k=>k!==ui.joint);markChange(ui.joint);
 });
 $('jointMirror').onclick=()=>apply(()=>{
  if(!bilateral(ui.joint))return;
  const key=opposite(ui.joint),j=flipped({[ui.joint]:current()})[key];
  actor().j[key]=j;mark(actor(),key);markChange(key);
  toast('已将'+joints[ui.joint][0]+'的角度传到'+joints[key][0]);
 });
 for(const [i,[key,name,unit,lo,hi,step,digits,reset]] of [
  ['yaw','转身','°',-180,180,.1,1,0],['x','横移','m',-5,5,.01,2,0],['y','高度','m',-1.8,4,.01,2,0],['z','前后','m',-5,5,.01,2,0],['scale','比例','×',.55,1.45,.01,2,1]
 ].entries()){
  axes.create('personAxes',{id:key,name,limits:[lo,hi],unit,step,precision:digits,color:colors[i],reset,get:()=>actor()[key],set:v=>{actor()[key]=v;markChange('move')}});
 }
 $('resetPos').onclick=()=>apply(()=>{
  Object.assign(actor(),{x:both()?(ui.active==='A'?-.4:.4):0,y:poseBy(actor().pose).y||0,z:0,scale:1,yaw:0});
  markChange('move');if(!ui.lockCamera)reframe();
 });
 $('resetOptions').onclick=()=>apply(()=>{ui.s.options=defaultOpts()});
 for(const b of $('languages').children)b.onclick=()=>apply(()=>{ui.s.options.mode=b.dataset.opt});
 axes.create('weightAxis',{id:'strength',name:'权重',unit:'×',limits:[.5,2],step:.05,precision:2,color:colors[0],reset:1,get:()=>ui.s.options.strength,set:x=>{ui.s.options.strength=x}});
 for(const [key,name] of Object.entries({incShot:'景别与距离',incAz:'水平机位',incEl:'俯拍与仰拍',incRoll:'画面倾斜',incLens:'焦距与透视',position:'人物画面位置'})){
  const label=el('label'),input=el('input');input.type='checkbox';input.id=key;
  input.onchange=()=>apply(()=>{ui.s.options[key]=input.checked;if(key==='position')syncPrompt()});
  label.append(input,document.createTextNode(name));$('switches').append(label);
 }
 for(const [key,name] of Object.entries({depth:'景深',composition:'构图',motion:'动感',style:'光影风格'})){
  const label=el('label',null,name),select=el('select');select.id=key;
  fill(select,extraOpts[key].map(([id,label])=>[id,!id?label:label+' · '+(!extraProof[id]?'标签':extraProof[id]==='补写'?'补写':'短语')]));
  for(const o of select.options)if(o.value)o.title=o.value+' · '+(extraProof[o.value]||'已核对标签');
  select.onchange=()=>apply(()=>{ui.s.options[key]=select.value});
  label.append(select);$('extras').append(label);
 }
 bindText('custom',()=>ui.s.options.custom,x=>ui.s.options.custom=x);
 function sync(){
  const {s,active,panel,joint}=ui,a=actor();
  const {options:o,cam:c}=s;
  choose('panels','panel',panel);
  for(const [k,id] of [['camera','camPane'],['actor','actorPane'],['options','optionsPane']])$(id).hidden=k!==panel;
  $('focusTarget').hidden=!both();setText($('focusTarget'),ui.focusActor?'对焦人物 '+active+'  ⇄':'两人同框  ⇄');
  setText($('orbitActor'),active);val($('aspect'),c.aspect);choose('orbitType','rel',ui.relative?'1':'0');
  if(panel==='camera'){
   const v=ui.info.actors.find(p=>p.actor.id===active);
   drawOrbit($('orbit'),c,v?c.az-(v.shot==='detail'?v.relFace:v.relBody):a.yaw,active);choose('focusMarks','lens',String(c.lens));choose('shotBtns','shot',ui.info.shot);
   const best=cameraPresets.find(([,name,az,el,r])=>Math.abs(wrap(c.az-az))<.5&&Math.abs(c.el-el)<.5&&Math.abs(wrap(c.roll-r))<.5);
   choose('camPresets','cam',best?.[0]||'');
  }
  if(panel==='actor'){
   $('pairActions').hidden=!both();
   choose('links','link',ui.out?.link?(s.contact?.type||s.pair):'');
   choose('pickPerson','who',active);$('pickPerson').lastChild.hidden=!both();
   val($('handL'),a.hands.l);val($('handR'),a.hands.r);val($('kind'),a.kind);val($('character'),a.tag);val($('joint'),joint);
   $('jointMirror').disabled=!bilateral(joint);
   const desc=richHint(joint);setText($('jointHint'),desc);
   $('resetJoint').title='恢复'+joints[joint][0]+'在预设「'+poseBy(a.pose).name+'」中的角度';
  }
  if(panel==='options'){
   choose('languages','opt',o.mode);setText($('modeDesc'),notes[o.mode]);
   for(const k in o)if(typeof o[k]==='boolean'&&$(k))$(k).checked=o[k];
   const omitted=[];
   for(const k in extraOpts){
    const n=$(k);val(n,o[k]);n.title=n.selectedOptions[0]?.title||'';
    if(o.mode==='tags'&&extraProof[o[k]])omitted.push(o[k]==='shallow depth of field'?'浅景深改用 depth of field':'略过'+n.selectedOptions[0].text.split(' · ')[0]);
   }
   const note=$('extraNote');setText(note,omitted.length?'纯标签模式 · '+omitted.join('，'):'机位数值与动作解释由取景台补写。自填内容按原文输出。');
   val($('custom'),o.custom);
   $('position').disabled=o.mode==='tags';$('position').parentElement.style.opacity=o.mode==='tags'?.48:1;
  }
  axes.sync();
 }
 function richHint(k){
  if(where[k])return '拖动'+where[k]+'调整俯仰和转向，按住 Alt 横拖调整侧倾。';
  if(/Wrist|Ankle/.test(k))return '拖动圆点牵引整条肢体。按住 Alt 上下拖动改变前后深度。滑杆只调整关节自身。';
  if(/Knee|Elbow/.test(k))return '直接拖动圆点改变肢体方向。用 X 轴调整'+joints[k][0]+'的弯曲程度。';
  return '拖动圆点旋转关节，亦可在数值框输入角度。双击参数名称还原这一轴。';
 }
 return {sync};
}
