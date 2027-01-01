import {$,el,button,pressed,toast,modal,copyText,download,setText} from './controls.js';
import {byGroup,byID,mainText,addRows,typeName} from './deck.js';
import {actorBase,cleanActor,poseBy} from './state.js';
import {round,clamp,wrap,rad,flipped} from './rig.js';
import {convertFrustumPose,convertFrustumHands,frustumPoses} from './frustum-poses.js';
import {ratios} from './camera.js';
const dims=(c)=>c==='moss'?null:String(c).split(/[:x]/).map(Number);
const abbreviate=t=>t?.split(' (')[0]||'';
const tagsForProjection={
 axon_iso:'isometric',rect_1pt:'vanishing point',rect_2pt:'perspective',rect_3pt:'perspective',
 pannini:'perspective',pannini_arch:'perspective',barrel:'perspective',stereographic:'fisheye',
 equidistant:'fisheye',equisolid:'fisheye',ortho_sphere:'fisheye',thoby:'fisheye',
 cyl_h:'panorama',cyl_v:'panorama',equirect:'panorama',six_point:'panorama',tiny_planet:'fisheye',dual_fisheye:'fisheye',
 mercator:'panorama',lambert_cyl:'panorama',miller:'panorama',aitoff:'panorama',hammer:'panorama',sinusoidal:'panorama',mollweide:'panorama'
};
function mossIndex(){
 const projections=new Map(),scenes=new Map(),options=new Map(),lights=new Map(),elevations=new Map();
 for(const row of byGroup.get('S')||[]){
  const t=row.trigger;if(!t)continue;
  if(t.api){
   const [k,v]=Object.entries(t.api)[0];options.set(k+'/'+v,row);continue;
  }
  const last=t.steps?.at(-1)||t,sel=last.selector||'';
  const name=sel.split("'")[1];
  if(sel.startsWith('[data-proj=')&&!projections.has(name))projections.set(name,row);
  if(sel.startsWith('[data-scene='))scenes.set(name,row);
  if(sel==='#lightClockSlider')lights.set(Number(last.value),row);
  if(sel==='#lightElevSlider')elevations.set(Number(last.value),row);
 }
 const tagsForGroup=g=>new Map((byGroup.get(g)||[]).filter(r=>r.group===g&&r.kind==='tag'&&!r.weight&&r.term===r.tag).map(r=>[r.tag,r]));
 return {projections,scenes,options,lights,elevations,cameraTags:tagsForGroup('B'),lightTags:tagsForGroup('K')};
}
function nearest(map,v){return [...map.keys()].sort((a,b)=>Math.abs(a-v)-Math.abs(b-v))[0]}
function mossRows(d,lib,space,light){
 const out=d.blendEnabled&&d.blendWeight>=.995?[]:[lib.projections.get(d.projA)];
 if(d.blendEnabled&&d.blendWeight>.01)out.push(lib.projections.get(d.projB));
 if(space&&!d.custom){
  const front=Math.abs(wrap(d.yaw))<=42&&Math.abs(d.pitch)<58&&Math.abs(wrap(d.roll))<55;
  const [a,b]=d.positions||[];
  const firstIsNear=a&&b&&a.z>0&&a.z<b.z;
  if(d.scene==='human_scale'?firstIsNear:d.scene==='room'||d.scene==='nine'?front:true)
   out.push(lib.scenes.get(d.scene));
 }
 if(light){
  const deg=(Math.round(d.lightClockDeg/30)*30%360+360)%360;
  out.push(lib.lights.get(deg));
  const n=nearest(lib.elevations,d.lightElevDeg);if(Math.abs(n-d.lightElevDeg)<9)out.push(lib.elevations.get(n));
  for(const k of ['lightShape','lightHardness','lightIntensity','lightColorTemp']){
   if(!d[k]||['neutral','medium'].includes(d[k]))continue;
   out.push(lib.options.get(k+'/'+d[k]));
  }
 }
 return [...new Set(out.filter(Boolean))];
}
function describe(d,lib,space,light,mode){
 const input=mossRows(d,lib,space,light),rows=[],evidence=[];
 const precise=mode==='precise',allowText=mode!=='tags',tags=[],phrases=[],seen=new Set();
 const angle=Math.abs(d.pitch);
 function put(term,kind='tag',note='按当前机位匹配',row=null){
  const t=term?.trim().replace(/[,，]+$/,'');
  if(!t||seen.has(t)||(!allowText&&kind!=='tag'))return;
  seen.add(t);
  const dest=/[.!?]$/.test(t)?phrases:tags;
  dest.push(t);evidence.push({term:t,kind,note});
  if(row)rows.push(row);
 }
 const addProjection=id=>{
  const r=lib.projections.get(id);
  if(r?.kind==='tag')put(mainText(r),'tag',r.name,r);
  else{
   const term=tagsForProjection[id]||'perspective';
   put(term,'tag','投影类别 · '+(r?.name||'普通透视'),lib.cameraTags.get(term));
  }
 };
 if(!d.blendEnabled||d.blendWeight<.995)addProjection(d.projA);
 if(d.blendEnabled&&d.blendWeight>.01)addProjection(d.projB);
 if(angle>=66)put(d.pitch<0?"bird's eye view":"worm's eye view");
 else if(angle>=7)put(d.pitch<0?'from above':'from below');
 if(Math.abs(d.roll)>7)put(Math.abs(d.roll)>155?'upside-down':'dutch angle');
 if(d.thirds)put('Rule of thirds composition.','written','三分法辅助线');
 if(space){
  if(d.humans===1)put('solo','tag','场内一人');
  if(d.humans===2)put('duo','tag','场内两人');
  if(!d.humans)put('no humans','tag','场内没有人偶');
  if(d.humans>2)put('There are '+d.humans+' figures in the scene.','written','场内实际人数');
  if(!d.custom&&d.scene==='city')put('street','tag','城市街道场景');
  if(!d.custom&&d.scene==='room')put('indoors','tag','室内场景');
  if(!d.custom&&d.scene==='human_scale'&&mode==='tags'){put('standing','tag','人物与空间参照');put('walking','tag','人物与空间参照')}
  if(d.humans===2&&!input.includes(lib.scenes.get(d.scene))){
   const [a,b]=d.positions||[];
   if(a&&b&&a.z>0&&b.z>0&&Math.abs(a.x-b.x)>.05){
    const [left,right]=a.x<b.x?[a,b]:[b,a];
    if(Math.abs(left.z-right.z)>.15)
     put('The figure on the '+(left.z<right.z?'left':'right')+' is closer to the camera.','written','按两人在当前画面的位置与深度计算');
    else put('The two figures are at the same depth.','written','按当前景深位置计算');
   }
  }
 }
 if(light&&d.light?.light_role==='rim-back')put('backlighting','tag','逆光方向',lib.lightTags.get('backlighting'));
 if(light&&Math.abs(Math.abs(wrap(d.lightClockDeg))-90)<16)
  put('sidelighting','tag','侧光方向',lib.lightTags.get('sidelighting'));
 if(precise)put('Field of view '+round(d.fov,1)+' degrees, yaw '+round(d.yaw,1)+' degrees, pitch '+round(d.pitch,1)+' degrees, roll '+round(d.roll,1)+' degrees.','written','当前机位参数');
 if(d.blendEnabled&&d.blendWeight>.01)put('The secondary projection contributes '+Math.round(d.blendWeight*100)+'%.','written','当前投影混合比例');
 if(light&&precise)put('Key light at '+d.light.clock+', '+Math.abs(round(d.lightElevDeg,1))+' degrees '+(d.lightElevDeg<0?'below':'above')+' the horizon.','written','光源方位与仰角');
 for(const r of input)put(mainText(r),r.kind,r.name,r);
 const line=tags.length?tags.join(', ')+',':'';
 return {text:[line,...phrases].filter(Boolean).join('\n'),rows,evidence};
}
function lens(fov){return clamp(Math.round(18/Math.tan(clamp(fov,15,155)*rad*.5)),14,135)}
function newCamera(c,d){
 const unit=d.unit||.802;
 c.az=round(wrap(-d.yaw),2);c.el=round(clamp(-d.pitch,-90,90),2);c.roll=round(wrap(d.roll),2);
 c.lens=lens(d.fov);c.distance=clamp(d.camDist*unit,.2,45);
 const rp=d.crop==='moss'?d.res:d.crop;
 const [w,h]=dims(rp)||[];if(w&&h){
  let best;for(const [name,[x,y]] of Object.entries(ratios))if(Math.abs(x/y-w/h)<.001)best=name;
  if(best)c.aspect=best;
 }
 if(d.camMode==='free'){
  const v=d.freeCamPos,r=c.distance,a=d.yaw*rad,e=d.pitch*rad;
  c.target=[v.x*unit+r*Math.sin(a)*Math.cos(e),(v.y-d.ground)*unit+r*Math.sin(e),-v.z*unit-r*Math.cos(a)*Math.cos(e)];
 }else{
  const v=d.orbitTarget;c.target=[v.x*unit,(v.y-d.ground)*unit,-v.z*unit];
 }
 c.target=c.target.map(v=>clamp(v,-50,50));
}
function importedActor(record,d,id,old){
 const {obj:o,bounds:b}=record,unit=d.unit||.802;
 const p=frustumPoses.find(p=>p.name===o.poseLabel)||frustumPoses.find(p=>p.mossId===o.pose);
 const a=actorBase(id,p?.id||'stand'),hands=convertFrustumHands(o);
 a.j=flipped(convertFrustumPose(o));a.mirror=true;
 a.hands={l:hands.r,r:hands.l};
 a.yaw=wrap(180-o.rotY);a.x=o.x*unit;a.z=-o.z*unit;
 a.scale=clamp(o.height_cm?o.height_cm/170:(o.scale||1),.55,1.45);
 a.y=clamp((b.minY-d.ground)*unit,-1.8,4);if(Math.abs(a.y)<.04)a.y=0;
 if(old){a.tag=old.tag;a.kind=old.kind}
 const preset=flipped(p?.j||{});
 a.edited=Object.keys(a.j).filter(k=>a.j[k].some((x,i)=>Math.abs(x-(preset[k]?.[i]||0))>4));
 return cleanActor(a,id);
}

export function spaceStudio(api){
 const {ui,apply,reframe,refresh,openBook,refreshLibrary}=api;
 const root=$('mossSpace'),box=$('mossFrame'),mode=$('mossOpt');
 const lib=mossIndex();let frame,last,ready=false,task=0,pending=[],timer,rendered=null;
 const visible=()=>!root.hidden;
 const light=()=>$('mossLight').checked,room=()=>$('mossRoom').checked;
 function publish(d){
  if(!d)return;last=d;rendered=describe(d,lib,room(),light(),mode.value);
  setText($('mossWords'),rendered.text);
  setText($('mossAt'),[abbreviate(d.title),Math.round(d.fov)+'°',d.custom?'自定义场景':lib.scenes.get(d.scene)?.name||'自定义场景',d.humans+' 人',[...new Set(rendered.evidence.map(x=>typeName[x.kind]))].join(' + ')].join('  ·  '));
  $('mossUndo').disabled=!d.undo;$('mossRedo').disabled=!d.redo;
  $('mossProof').disabled=$('mossCopy').disabled=!rendered.text;$('mossApply').disabled=false;
 }
 const send=(cmd,data=null)=>{
  const payload={source:'vf-studio-2',cmd,data,id:++task};
  if(!ready){pending.push(payload);return}
  frame.contentWindow.postMessage(payload,'*');
 };
 function open(row){
  root.hidden=false;document.body.classList.add('inMoss');
  mode.value=ui.s.options.mode;
  if(!frame){
   frame=el('iframe');frame.setAttribute('title','陆玹玙 Frustum 光学透视与空间控制台');frame.setAttribute('sandbox','allow-scripts');
   frame.srcdoc=JSON.parse($('spaceData').textContent);
   box.append(frame);$('mossCopy').disabled=$('mossApply').disabled=true;
   timer=setTimeout(()=>{if(!ready){const n=box.querySelector('.spaceLoading');if(n)n.textContent='空间台未载入。请使用新版 Edge 或取景台桌面版。'}},9000);
  }
  send('resume');
  if(row?.trigger)send('preset',row.trigger);
  if(last)publish(last);
 }
 function close(){
  root.hidden=true;document.body.classList.remove('inMoss');
  if(ready)send('sleep');
  refresh();
 }
 function bring(d){
  const c=el('div','form bringForm'),choices={};
  const selected=describe(d,lib,room(),light(),mode.value);
  const check=(key,title,on,disabled=false)=>{
   const l=el('label'),ck=el('input');ck.type='checkbox';ck.checked=on;ck.disabled=disabled;ck.id='bring-'+key;
   choices[key]=ck;l.append(ck,el('span',null,title));c.append(l);
  };
  c.append(el('p',null,'原空间台会保留现在的场景。本次操作会写入主舞台，返回后可用 Ctrl + Z 撤销。'));
  check('camera','带回方向、翻滚、等效焦距与画幅',true);
  check('words','加入可复用的投影、场景和光影词（'+selected.rows.length+' 项）',!!selected.rows.length,!selected.rows.length);
  const ids=new Set(selected.rows.map(r=>r.id)),lights=new Set(['lightDir','lightElev','lightTemp','lightIntensity','lightHardness','lightShape']);
  const replaces=new Set(ui.s.deck.items.filter(([id,dst])=>{
   if(ids.has(id)||dst==='uc')return false;
   const r=byID.get(id);if(!r)return false;
   if(dst==='camera'&&['lens','projection','focal','az','el','roll','height'].includes(r.slot))return true;
   if(r.group==='S'&&room()&&r.trigger?.selector?.startsWith('[data-scene='))return true;
   return light()&&r.group==='S'&&lights.has(r.slot);
  }));
  if(replaces.size){
   check('replace','移除与本次机位相关的旧镜头和空间台预设词（'+replaces.size+' 项）',true);
   choices.replace.parentNode.title=[...replaces].map(p=>byID.get(p[0]).name).join('、');
   choices.words.onchange=()=>{choices.replace.disabled=!choices.words.checked};
  }
  check('people',d.humans?'替换主舞台姿势和站位 · '+(d.humans>2?'仅取前两人':d.humans+' 人'):'场景内没有人偶，保留主舞台人物',false,!d.humans);
  check('fit','按新方向让主舞台人物完整入框',true);
  c.append(el('p',null,'鱼眼、全景与混合投影以空间台为准。主舞台用普通透视近似，原投影可作为词条保留。标记框与道具留在空间台。参数、人数和相对位置根据主舞台重新出词。'));
  const acts=el('div','action');
  acts.append(button('取消','保持原状',()=>$('modal').close()),button('确认带回','应用到主舞台',()=>{
   const has=k=>choices[k].checked;
   apply(()=>{
    if(has('people')&&d.people?.length){
     ui.s.actors=d.people.slice(0,2).map((x,i)=>importedActor(x,d,i?'B':'A',ui.s.actors[i]));ui.s.pair='';ui.s.contact=null;
     ui.active='A';ui.joint='head';ui.focusActor=false;
    }
    if(has('camera')){newCamera(ui.s.cam,d);ui.thirds=!!d.thirds}
    if(has('words')){
     if(choices.replace?.checked)ui.s.deck.items=ui.s.deck.items.filter(p=>!replaces.has(p));
     const base=selected.rows.filter(r=>r.trigger?.selector?.startsWith('[data-scene=')||r.target!=='camera');
     addRows(ui.s.deck,selected.rows.filter(r=>!base.includes(r)),'camera',ui.active);addRows(ui.s.deck,base,'base',ui.active);
    }
    if(has('fit'))reframe();
    ui.show='full';ui.panel='camera';ui.mode='orbit';
   });
   $('modal').close();close();refreshLibrary();toast('已带回取景台，可撤销');
  },'Check','primary'));
  acts.lastChild.id='bringConfirm';c.append(acts);modal('带回取景台',c);
 }
 window.addEventListener('message',async e=>{
  if(!frame||e.source!==frame.contentWindow||e.data?.source!=='vf-moss-2')return;
  const m=e.data;
  if(m.event==='ready'){
   ready=true;clearTimeout(timer);box.querySelector('.spaceLoading')?.remove();publish(m.detail);
   for(const item of pending)frame.contentWindow.postMessage(item,'*');pending=[];
  }else if(m.event==='update'||m.event==='ok'){
   publish(m.detail);
  }else if(m.event==='failed'){toast(m.error||'此预设未应用',true)}
  else if(m.event==='close'&&visible()&&!$('modal').open&&!$('book').open)close();
  else if(m.event==='snapshot'&&visible())bring(m.detail);
  else if(m.event==='clipboard'&&visible()&&typeof m.text==='string'&&m.text.length<2000000){
   if(await copyText(m.text,'空间台'))send('ack','已复制');
  }else if(m.event==='download'&&visible()&&typeof m.download==='string'){
   const name=m.download.replace(/[^\w.\-]+/g,'_').slice(0,180);
   if(!/\.(json|png|svg)$/.test(name))return;
   if(m.blob instanceof Blob&&m.blob.size<90*1024*1024)download(m.blob,name);
   else if(typeof m.href==='string'&&m.href.startsWith('data:image/png;base64,')&&m.href.length<112000000){
    const data=atob(m.href.slice(m.href.indexOf(',')+1)),buf=Uint8Array.from(data,v=>v.charCodeAt(0));
    download(new Blob([buf],{type:'image/png'}),name);
   }
  }
 });
 $('mossProof').onclick=()=>{
  if(!rendered)return;
  const page=el('div','mossProofBody');
  page.append(el('p','quiet','此处标注当前出词的来源。复制时只取英文，不带来源说明。'));
  for(const {kind,note,term} of rendered.evidence){
   const r=el('div','proofTerm'),tag=el('span','tagBadge '+({tag:'kindTag',original:'kindOrig',written:'kindNew'}[kind]),typeName[kind]);
   const value=el('div');value.append(el('small','quiet',note),el('p',null,term));r.append(tag,value);page.append(r);
  }
  modal('空间台 · 用词来源',page);
 };
 $('mossUndo').onclick=()=>send('undo');$('mossRedo').onclick=()=>send('redo');
 $('mossApply').onclick=()=>send('snapshot');
 $('mossCopy').onclick=()=>copyText(rendered?.text,'空间台 NAI ');
 $('mossClose').onclick=close;$('mossShelf').onclick=()=>openBook('S');
 $('spaceButton').onclick=()=>open(null);
 for(const id of ['mossOpt','mossLight','mossRoom'])$(id).onchange=()=>publish(last);
 $('mossReceive').onclick=()=>{
  const c=ui.s.cam;
  send('stage',{yaw:-c.az,pitch:-c.el,roll:c.roll,camDist:c.distance/(last?.unit||.802),fov:clamp(Math.atan(18/c.lens)*2/rad,15,150)});
  toast('已读入取景台方向与等效视角');
 };
 return {open,close,visible,publish};
}
