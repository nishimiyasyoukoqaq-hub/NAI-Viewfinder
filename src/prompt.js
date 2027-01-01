import {Euler,Quaternion} from 'three';
import {poseBy,pairs,extraProof} from './state.js';
import {shots,heightName,viewIndex,viewpointNames} from './camera.js';
import {rad,round,wrap} from './rig.js';

const unique=items=>[...new Set(items.filter(Boolean).map(s=>s.trim()).filter(Boolean))];
function joinSections(tags,notes=[]){
 const line=unique(tags.filter(Boolean).map(t=>t.trim().replace(/,+$/,''))).join(', '),text=unique(notes).join(' ');
 return [line&&!/[.,!?]$/.test(line)?line+',':line,text].filter(Boolean).join('\n');
}
const shotTags={detail:'close-up',portrait:'portrait',upper:'upper body',cowboy:'cowboy shot',
 full:'full body',wide:'wide shot',vast:'very wide shot',lower:'lower body',partial:'cropped',outside:''};
const sides=['l','r'];
const sideName=s=>s==='l'?'left':'right';
const inFrame=(v,key)=>!!v.ndc[key]?.in;
const faceInFrame=v=>v.faceVisible??(inFrame(v,'face')&&v.localFace.z>.03);
const isClose=v=>v.shot==='detail'||v.shot==='portrait';
const azimuth=v=>wrap((v.shot==='detail'?v.relFace:v.relBody)??v.rel);
const viewOf=v=>viewIndex(azimuth(v));
const direction=i=>Math.min(i,8-i);
const viewTags=['straight-on','three quarter view','from side','three quarter view, from behind','from behind'];
const angle=n=>round(Math.abs(n),2);
const degrees=n=>n+' degree'+(n===1?'':'s');

// Positive horizontal angles move toward the subject's own left. The screen
// direction of that person's gaze or body is determined separately after roll.
function azimuthNote(a,precise,sceneAxis=false){
 const n=angle(a);
 if(precise){
  if(n===0)return 'Front view at 0 degrees.';
  if(n===180)return 'Rear view at 180 degrees.';
  const side=sceneAxis?(a>0?'right':'left'):(a>0?'left':'right');
  return 'The camera is '+degrees(n)+' from the front toward the '+(sceneAxis?'scene':'subject')+"'s "+side+'.';
 }
 const i=direction(viewIndex(a));
 if(i===0||i===4)return '';
 const side=a>0?'left':'right';
 return "View from the subject's "+(i===1?'front ':i===3?'rear ':'')+side+'.';
}
function cameraText(scene,info){
 const {cam:c,options:o}=scene,{inside:visible,shot}=info;
 const prose=o.mode!=='tags',exact=o.mode==='precise';
 const one=visible.length===1,first=visible[0],el=c.el,ab=angle(el),ar=angle(c.roll);
 const horizontal=ab<81&&!!first;
 const same=horizontal&&visible.every(v=>direction(viewOf(v))===direction(viewOf(first)));
 const tags=[],notes=[],other=[];
 if(o.incShot&&shotTags[shot])tags.push(shotTags[shot]);
 if(o.incAz&&same&&!(direction(viewOf(first))===0&&ab>=17))tags.push(...viewTags[direction(viewOf(first))].split(', '));
 if(o.incEl){
  if(ab>=66)tags.push(el>0?"bird's eye view":"worm's eye view");
  else if(ab>=7)tags.push(el>0?'from above':'from below');
  else if(prose&&!exact)tags.push('eye level');
 }
 if(o.incRoll&&ar>=7)tags.push(ar>=151?'upside-down':ar>=70&&ar<=110?'sideways':'dutch angle');
 if(o.incLens){
  if(prose)tags.push(round(c.lens,1)+'mm lens');
  else if(c.lens>=85)tags.push('telephoto lens');
  else if(c.lens<=28)tags.push('perspective');
  if(prose&&c.lens<=27)notes.push('Wide-angle perspective exaggerates foreground scale.');
 }
 if(o.incAz&&prose&&ab<81){
  if(one){
   if(!exact&&direction(viewOf(first))===0&&ab>=17)notes.push('The camera faces the subject from the front.');
   if(exact&&Math.abs(wrap(c.az-azimuth(first)))>.05)notes.push('Scene azimuth '+(round(c.az,2)>0?'+':'')+degrees(round(c.az,2))+'.');
   notes.push(azimuthNote(azimuth(first),exact));
  }
  else if(exact)notes.push(azimuthNote(c.az,true,true));
 }
 if(o.incEl&&prose){
  if(ab===90)notes.push('The camera looks straight '+(el>0?'down':'up')+(exact?' at 90 degrees.':'.'));
  else if(exact)notes.push(ab===0?'Level camera at 0 degrees.':'Camera angled '+degrees(ab)+(el>0?' down.':' up.'));
  else if(ab>=40&&ab<66)notes.push(el>0?'Steep downward view.':'Steep upward view.');
 }
 if(o.incRoll&&prose&&(exact||ar>=7)){
  if(ar===0)notes.push('Roll 0 degrees.');
  else if(ar===180){if(exact)notes.push('Roll 180 degrees.');}
  else notes.push((c.roll>0?'Clockwise':'Counterclockwise')+' roll'+(exact?' of '+degrees(ar):'')+'.');
 }
 if(o.incShot&&prose&&first){
  if(shot==='detail'&&one&&faceInFrame(first)){
   const covered=sides.every(s=>first.points[s+'Hand'].distanceTo(first.points.face)<.13*first.actor.scale);
   if(!covered)notes.push('The face fills the frame.');
  }
  if(shot==='wide'||shot==='vast')notes.push(one?'A small figure in the frame.':'Both figures are small in the frame.');
 }
 if(exact&&o.incShot)notes.push('The camera is '+round(c.distance,2)+' m from the framing center.');
 for(const k of ['depth','composition','motion','style']){
  const value=o[k];
  if(!value)continue;
  if(value==='POV')other.push('pov');
  else if(value==='shallow depth of field'&&!prose)other.push('depth of field');
  else if(!prose&&extraProof[value])continue;
  else if(value==='rule of thirds')notes.push('Rule of thirds composition.');
  else other.push(value);
 }
 // Strength only wraps camera terms. Leave optional style and custom NAI weights intact.
 const w=round(o.strength,2),core=unique(tags).join(', ');
 const camera=[core&&w!==1?w+'::'+core+'::':core,...other.filter(t=>!tags.includes(t))];
 if(o.custom?.trim())camera.push(o.custom.trim().replace(/,+$/,''));
 const sameSide=horizontal&&visible.every(v=>viewOf(v)===viewOf(first));
 const label=[o.incShot&&shots[shot],horizontal&&(sameSide?viewpointNames[viewOf(first)]:'多朝向'),heightName(el)].filter(Boolean).join(' · ');
 return {tags:camera,notes,label,text:joinSections(camera,notes)};
}

// Visibility and edits veto preset tags before any new joint descriptions are added.
const aliases={'arms outstretched':'outstretched arms','reaching out':'reaching',
 'dangling legs':'hanging legs','cupped hands':'cupping hands'};
const posture=/^(standing|sitting|kneeling|seiza|squatting|lying|on back|on side|on stomach|curled up|on ground|indian style|walking|running|jumping|floating|dancing|lunging|high kick|fighting stance|contrapposto)/;
const lower=/legs?|knees?|thighs?|ankles?|feet|foot|ground|high kick/;
const trunk=/leaning|twisted|arched|bowing|contrapposto/;
const arms=/arms?|hands?|hugging|waving|punching|drawing|reaching|stretching|praying|palms|covering|shading|fighting stance/;
const head=/\b(?:head|looking|shading|hair|chin|face)\b/;
const isJoint=(a,re)=>a.edited.some(k=>re.test(k));
const joint=(a,k)=>a.j[k]||[0,0,0];
function rotation(a,parent,child){
 // The rig stores local XYZ angles. Compose before measuring head yaw, pitch and tilt.
 const q=k=>new Quaternion().setFromEuler(new Euler(...joint(a,k).map(x=>x*rad),'XYZ'));
 const e=new Euler().setFromQuaternion(q(parent).multiply(q(child)),'YXZ');
 return [e.x/rad,e.y/rad,e.z/rad];
}
function constraints(v){
 const a=v.actor,close=isClose(v),has=k=>inFrame(v,k);
 const see=part=>sides.some(s=>has(s+part));
 const root=a.edited.includes('pelvis');
 const chest=!close&&v.shot!=='lower'&&has('chest');
 const knees=see('Knee'),feet=see('Ankle')||see('Toe');
 const legs=!close&&v.shot!=='upper'&&(feet||knees||has('pelvis')&&v.shot==='cowboy');
 const hands=sides.filter(s=>has(s+'Hand')&&v.shot!=='lower');
 return {has,chest,legs,knees,feet,hands,head:has('head')||has('crown')||has('face'),
  frontOfHead:has('face')&&v.localFace.z>-.08,
  face:faceInFrame(v),arm:isJoint(a,/Shoulder|Elbow|Wrist|Hand/),leg:root||isJoint(a,/Hip|Knee|Ankle|Toe/),
  trunk:root||a.edited.includes('torso'),neck:isJoint(a,/head|neck/)};
}
function keepPoseTag(t,f){
 if((posture.test(t)||lower.test(t))&&(!f.legs||f.leg))return false;
 if((/knees?/.test(t)&&!f.knees)||(/feet|foot|ground|hanging legs|high kick/.test(t)&&!f.feet))return false;
 if(trunk.test(t)&&(!f.chest||f.trunk))return false;
 if(head.test(t)&&(!f.head||f.neck))return false;
 if(/\bface\b/.test(t)&&!f.frontOfHead)return false;
 if(/looking|chin|shading/.test(t)&&!f.face)return false;
 if(/looking|fighting stance|hip|thigh|knee|ground/.test(t)&&f.trunk)return false;
 if(arms.test(t)){
  if(f.arm||!f.hands.length)return false;
  if(/hands|arms|palms/.test(t)&&f.hands.length!==2)return false;
  if(!f.chest&&!head.test(t))return false;
  if(/hip/.test(t)&&!f.has('pelvis'))return false;
 }
 return true;
}

function motion(v,f,o){
 const a=v.actor,p=v.points,sc=a.scale,exact=o.mode==='precise';
 const tags=[],notes=[],note=t=>{if(o.mode!=='tags')notes.push(t);};
 const add=t=>tags.push(t);
 for(const raw of poseBy(a.pose).tags||[]){
  const t=raw==='reaching up'?'reaching':aliases[raw]||raw;
  if(!keepPoseTag(t,f))continue;
  if(t==='open hand')continue;
  const active=a.mirror?'l':'r',shape=a.hands?.[active]||'relax';
  if(t==='punching'&&shape!=='fist')continue;
  if((t==='waving'||t==='outstretched hand')&&!['relax','open'].includes(shape))continue;
  if((t==='cupping hands'||t==='palms up'||t==='praying'||t==='own hands together')&&sides.some(k=>!['relax','open'].includes(a.hands?.[k]||'relax')))continue;
  if(t==='palms up'){note('Both palms face up.');continue;}
  if(raw==='reaching up')note('One hand reaches upward.');
  if(t==='hand on own hip'&&a.pose==='casual'){
   const side=a.mirror?'r':'l';
   if(!f.hands.includes(side))continue;
   note('The '+sideName(side)+' hand rests on the hip.');
  }
  add(t);
 }
 if(f.neck&&f.head){
  const [pitch,yaw,tilt]=rotation(a,'neck','head');
  const amount=x=>exact?' '+degrees(angle(x)):'';
  if(Math.abs(yaw)>(exact?1:10))note('The head turns'+amount(yaw)+" to the subject's "+(yaw>0?'left.':'right.'));
  if(Math.abs(tilt)>8){
   add('head tilt');
   note('The head tilts'+amount(tilt)+' toward the '+(tilt>0?'right':'left')+' shoulder.');
  }
  if(pitch>14)add('head down');else if(pitch< -14)add('head back');
  if(exact&&Math.abs(pitch)>1)note('The head tips'+amount(pitch)+(pitch>0?' down.':' up.'));
 }
 if(f.trunk&&f.chest){
  const [pitch,,tilt]=rotation(a,'pelvis','torso');
  if(pitch>10)add('leaning forward');else if(pitch< -10)add('leaning back');
  if(Math.abs(joint(a,'torso')[1])>14)add('twisted torso');
  if(Math.abs(tilt)>9)add('leaning to the side');
 }
 if(f.leg&&f.legs){
  const bend=s=>joint(a,s+'Knee')[0],height=k=>(p[k].y-a.y)/sc,pelvis=height('pelvis');
  const kneeOnFloor=s=>height(s+'Knee')<.15&&bend(s)>58;
  if(Math.abs(height('head')-pelvis)<.28&&pelvis<.38)add('lying');
  else if(pelvis>.75&&sides.some(s=>height(s+'Knee')<pelvis-.25))add('standing');
  else if(f.knees&&sides.some(kneeOnFloor)&&pelvis>.2)add('kneeling');
  else if(pelvis<.22&&height('head')>pelvis+.35)add('sitting');
  if(sides.every(s=>f.has(s+'Knee')&&bend(s)>36))add('bent knees');
  for(const s of sides){
   const other=s==='l'?'r':'l',side=sideName(s);
   if(f.has(s+'Ankle')&&height(s+'Ankle')-height(other+'Ankle')>.18){
    add('leg up');note('The '+side+' foot is raised.');
   }
   if(f.has(s+'Knee')&&bend(s)>26&&['Knee','Hip'].some(k=>a.edited.includes(s+k)))
    note('The '+side+' knee bends'+(exact?' '+degrees(angle(bend(s))):'')+'.');
  }
 }
 if(f.arm){
  const raised=[];
  for(const s of f.hands){
   const h=p[s+'Hand'],shoulder=p[s+'Shoulder'],near=(k,d)=>h.distanceTo(p[k])<d*sc;
   const side=sideName(s),who='The '+side+' hand ';
   const edited=a.edited.some(k=>k[0]===s&&/Shoulder|Elbow|Wrist|Hand/.test(k));
   if(!edited&&a.pose!=='hips'&&a.pose!=='casual')continue;
   if(f.face&&near('face',.145)){add('hand on own face');note(who+'is near the face.');}
   else if(f.head&&near('head',.20)){add('hand on own head');note(who+'is beside the head.');}
   else if(!f.chest)continue;
   else if(near('chest',.17)){add('hand on own chest');note(who+'rests on the chest.');}
   else if(f.has(s+'Hip')&&near(s+'Hip',.18)){add('hand on own hip');note(who+'rests on the hip.');}
   else if(!edited)continue;
   else if(f.legs&&f.has(s+'Knee')&&near(s+'Knee',.17)){add('hand on own knee');note(who+'rests near the knee.');}
   else if(f.legs&&f.feet&&h.y-a.y<.12*sc){add('hand on ground');note(who+'reaches the ground.');}
   else if(h.y-shoulder.y>.12*sc){
    raised.push(s);
    note(who+(h.y-p.head.y>.18*sc?'is above the head.':'is above shoulder height.'));
   }else if(v.ndc[s+'Shoulder'].z-v.ndc[s+'Hand'].z>.29*sc){
    add('reaching towards viewer');note('The '+side+' arm reaches toward the camera.');
   }else if(Math.abs(h.y-shoulder.y)<.21*sc&&!near(s+'Shoulder',.36)){
    add('outstretched arm');note('The '+side+' arm extends at shoulder height.');
   }else if(f.has('pelvis')&&Math.abs(h.y-p.pelvis.y)<.16*sc)note(who+'is at waist level.');
   else note('The '+side+' arm extends downward.');
   if(!f.chest||!edited)continue;
   const elbow=Math.abs(joint(a,s+'Elbow')[0]),wrist=joint(a,s+'Wrist')[0];
   if(f.has(s+'Elbow')&&a.edited.includes(s+'Elbow')&&elbow>46)
    note('The '+side+' elbow bends'+(exact?' '+degrees(angle(elbow)):'')+'.');
   if(a.edited.includes(s+'Wrist')&&Math.abs(wrist)>22)
    note('The '+side+' wrist bends'+(exact?' '+degrees(angle(wrist)):'')+(wrist<0?' forward.':' back.'));
  }
  if(raised.length)add(raised.length===2?'arms up':'arm up');
 }
 const shaped=f.hands.filter(s=>a.hands?.[s]&&a.hands[s]!=='relax');
 if(shaped.length===2&&a.hands.l===a.hands.r){
  const key=a.hands.l;
  add(({open:'open hand',fist:'clenched hands',point:'pointing',peace:'peace sign'})[key]);
  if(key==='open')note('Both hands are open.');
  if(key==='peace')note('Both hands form V signs.');
  if(key==='point')note('Both index fingers point outward.');
 }else for(const s of shaped){
  const key=a.hands[s],side=sideName(s);
  const tag={open:'open hand',fist:'clenched hand',point:'pointing',peace:'peace sign'}[key];
  if(!tag)continue;
  add(tag);
  if(key==='peace')note('The '+side+' hand forms a V sign.');
  else if(key==='fist')note('The '+side+' hand is clenched.');
  else if(key==='open')note('The '+side+' hand is open.');
  else if(key==='point'){
   const w=v.ndc[s+'Wrist'],t=v.ndc[s+'Tip'];
   const dx=t.x-w.x,dy=t.y-w.y;
   const axis=p[s+'Tip'].clone().sub(p[s+'Wrist']).length();
   if(w.z-t.z>.87*axis){add('pointing at viewer');note('The '+side+' index finger points toward the viewer.')}
   else if(t.z-w.z>.87*axis)note('The '+side+' index finger points away from the viewer.');
   else note('The '+side+' index finger points '+(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up')+' in the frame.');
  }
 }
 return {tags:unique(tags),notes,note};
}

function facing(v,f,o,post,mixed){
 if(!o.incAz)return;
 const detail=v.shot==='detail',i=direction(viewOf(v)),dir=detail?v.localFace:v.localForward;
 const faceIndex=direction(viewIndex(v.relFace));
 if(f.face&&faceIndex===2&&Math.abs(v.localFace.z)<.37&&Math.abs(v.localFace.x)>.80)
  post.tags.push('profile');
 if(!detail&&!f.chest)return;
 if(mixed){
  if(i===0)post.tags.push('facing viewer');
  else if(i===4||i===3)post.tags.push('facing away');
  else if(i===1&&f.face&&faceIndex===1)post.tags.push('three quarter profile');
 }
 if((i!==2&&!(mixed&&(i===1||i===3)))||(detail&&!f.head))return;
 const edge=Math.abs(dir.x)>=Math.abs(dir.y)?(dir.x<0?'left':'right'):(dir.y<0?'bottom':'top');
 post.note('The '+(detail?'head':'body')+' faces the '+edge+' edge of the frame.');
}

const counts=actors=>{
 if(!actors.length)return [];
 if(actors.some(a=>a.kind==='person'))return [actors.length===1?'solo':'duo'];
 const n=k=>actors.filter(a=>a.kind===k).length;
 return ['girl','boy'].map(k=>n(k)?n(k)+k+(n(k)>1?'s':''):'').filter(Boolean).concat(actors.length===1?['solo']:[]);
};
function named(a){
 // Keep the full NAI field in its own slot, but use a readable name in shared sentences.
 const first=a.tag.trim().split(',')[0].replace(/^\s*[-+]?\d*\.?\d+::\s*/,'').replace(/::\s*$/,'').trim();
 const name=first.split('(')[0].trim();
 if(!/^[A-Za-z][A-Za-z0-9 '-]{0,55}$/.test(name))return '';
 if(/\b(hair|eyes?|skin|dress|wearing|man|woman|boy|girl|shirt|jacket|skirt|suit|solo|male|female|people|hat|outfit|ponytail|looking|tall|boots|gloves|smile|hoodie)\b/i.test(name))return '';
 if(!first.includes('(')&&a.tag.includes(',')&&!/^[A-Z]/.test(name))return '';
 return name;
}
function startName(a,index,actors){
 const name=named(a);
 return !name||actors.some(other=>a!==other&&named(other).toLowerCase()===name.toLowerCase())?'Character '+(index+1):name;
}

// Distances are in rig metres at unit scale. Preset IDs carry intent, never
// proof of a contact after one person moves, turns, or leaves the crop.
function linkFor(scene,people){
 const none={tag:'',description:'',prefixes:[]};
 if(people.length!==2)return none;
 const [{v:a,f:fa,name:n1},{v:b,f:fb,name:n2}]=people;
 const scale=(a.actor.scale+b.actor.scale)/2;
 const gap=(u,v)=>a.points[u].distanceTo(b.points[v])/scale;
 const near=(u,v,d)=>fa.has(u)&&fb.has(v)&&gap(u,v)<d;
 const touch=(keyA,keyB,d)=>sides.some(i=>sides.some(j=>near(i+keyA,j+keyB,d)));
 const body=fa.chest&&fb.chest;
 const bothDoing=(x,y=x)=>people[0].post.tags.includes(x)&&people[1].post.tags.includes(y);
 const theta=Math.atan2(b.points.chest.x-a.points.chest.x,b.points.chest.z-a.points.chest.z)/rad;
 const yawA=scene.cam.az-a.relBody,yawB=scene.cam.az-b.relBody;
 const ad=Math.abs(wrap(yawA-theta)),bd=Math.abs(wrap(yawB-theta-180));
 const gapChest=gap('chest','chest'),parallel=Math.abs(wrap(yawA-yawB))<50;
 const opposed=ad<42&&bd<42,beside=parallel&&Math.abs(ad-90)<42&&gapChest<1.5&&gapChest>.20;
 const link=(tag,description='',role='')=>({tag,description,prefixes:role==='both'?['mutual#'+tag,'mutual#'+tag]:
   role==='one'?['source#'+tag,'target#'+tag]:[]});
 const manual=scene.contact,gesture=manual?.type||scene.pair;
 const tag=pairs.find(p=>p.id===gesture)?.tag;
 switch(gesture){
  case 'hold':
  case 'highfive':{
   const high=gesture==='highfive';
   const contact=sides.some(i=>sides.some(j=>{
    if(manual&&(manual.a!==i||manual.b!==j))return false;
    const ka=i+'Hand',kb=j+'Hand';
    const suitable=(actor,side)=>['relax','open'].includes(actor.hands?.[side]||'relax');
    return suitable(a.actor,i)&&suitable(b.actor,j)&&near(ka,kb,.13)&&(!high||a.points[ka].y>a.points.chest.y&&b.points[kb].y>b.points.chest.y);
   }));
   if(!contact)return none;
   if(manual)return link(tag,n1+"'s "+sideName(manual.a)+' hand '+(high?'meets ':'holds ')+n2+"'s "+sideName(manual.b)+' hand'+(high?' in a high five.':'.'),'both');
   return link(tag,n1+' and '+n2+(high?' meet palms in a high five.':' hold hands.'),'both');
  }
  case 'shoulder':
   if(manual){
    const rev=manual.source==='B',u=rev?n2:n1,v=rev?n1:n2;
    if(!near(manual.a+(rev?'Shoulder':'Hand'),manual.b+(rev?'Hand':'Shoulder'),.16))return none;
    const out=link(tag,u+' rests the '+sideName(rev?manual.b:manual.a)+' hand on '+v+"'s "+sideName(rev?manual.a:manual.b)+' shoulder.','one');
    if(rev)out.prefixes.reverse();
    return out;
   }
   return touch('Hand','Shoulder',.16)?link(tag,n1+' rests one hand on '+n2+"'s shoulder.",'one'):none;
  case 'hug':{
   const aWrap=sides.some(s=>near(s+'Hand','chest',.36));
   const bWrap=sides.some(s=>near('chest',s+'Hand',.36));
   return body&&gapChest<.38&&aWrap&&bWrap?link(tag,n1+' and '+n2+' embrace.','both'):none;
  }
  case 'mirror':
   return body&&opposed&&touch('Hand','Hand',.34)?link(tag,n1+' and '+n2+' reach toward each other.'):none;
  case 'walk':
  case 'sit':
   return bothDoing(scene.pair==='walk'?'walking':'sitting')&&beside?link('side-by-side'):none;
  case 'talk':
   return bothDoing('sitting','standing')&&gapChest<1.5&&a.points.pelvis.y<b.points.pelvis.y?
    link('',n1+' sits beside '+n2+', who is standing.'):none;
  case 'chase':
   return bothDoing('running')&&parallel&&ad<60&&bd>120&&gapChest<3?link(tag,n1+' chases '+n2+'.','one'):none;
 }
 if(!body)return none;
 if(gapChest<1.6&&opposed)return link('face-to-face');
 if(gapChest<.55&&ad>145&&bd>145)return link('back-to-back');
 if(beside&&Math.abs(a.depth-b.depth)<gapChest*scale*.65)return link('side-by-side');
 return none;
}
function placement(o,people){
 if(!o.position||o.mode==='tags'||!people.length)return '';
 if(people.length===1){
  const {v}=people[0];
  const hor=v.xc<.4?'left':v.xc>.6?'right':'';
  const ver=!v.all?'':v.yc<.35?'upper':v.yc>.65?'lower':'';
  if(!hor&&!ver)return '';
  if(hor&&ver)return 'The subject is in the '+ver+' '+hor+' of the frame.';
  return hor?'The subject is on the '+hor+'.':'The subject is in the '+ver+' part of the frame.';
 }
 const [a,b]=people,[left,right]=a.v.xc<=b.v.xc?[a,b]:[b,a],notes=[];
 if(Math.abs(a.v.xc-b.v.xc)>.065)notes.push(left.name+' is on the left and '+right.name+' is on the right.');
 else if(Math.abs(a.v.yc-b.v.yc)>.14)notes.push((a.v.yc<b.v.yc?a:b).name+' is higher in the frame.');
 const depth=v=>isClose(v)&&inFrame(v,'face')?v.ndc.face.z:v.depth;
 const da=depth(a.v),db=depth(b.v);
 if(Math.abs(da-db)>.22)notes.push((da<db?a:b).name+' is closer to the viewer.');
 return notes.join(' ');
}
export function compose(scene,info){
 const camera=cameraText(scene,info),o=scene.options,tagsOnly=o.mode==='tags';
 const visible=info.inside.map(v=>v.actor);
 const people=info.inside.map(v=>{
  const a=v.actor,index=scene.actors.findIndex(p=>p.id===a.id);
  const f=constraints(v),post=motion(v,f,o);
  if(Math.abs(scene.cam.el)<81)facing(v,f,o,post,info.inside.some(w=>viewOf(w)!==viewOf(v)));
  return {a,v,f,post,index,name:startName(a,index,visible)};
 });
 const link=linkFor(scene,people),pos=placement(o,people),cts=counts(visible);
 // Keep the relationship itself in the Base field. Only retain joint-by-joint
 // mechanics in parameter mode for automatically placed arm chains.
 if(o.mode==='smart'&&link.tag&&people.length===2){
  const hand=scene.contact;
  for(const {a,post} of people){
   if(hand&&(hand.type!=='shoulder'||a.id===hand.source)){
    const side=sideName(hand[a.id.toLowerCase()]);
    post.notes=post.notes.filter(t=>!(t.startsWith('The '+side+' ')&&/^The (left|right) (elbow|wrist|arm|hand) /.test(t)));
   }
   if(link.tag==='high five')post.notes=post.notes.filter(t=>!/^The (left|right) hand is open/.test(t));
  }
 }
 const baseTags=[...cts,...camera.tags,link.tag],baseNotes=[...camera.notes,pos,tagsOnly?'':link.description];
 const base=joinSections(baseTags,baseNotes);
 const slots=['',''];
 for(const [i,{a,index,post}] of people.entries()){
  slots[index]=joinSections([a.kind,a.tag,...post.tags,link.prefixes[i]],post.notes);
 }
 let full=base;
 if(people.length===1){
  const {a,post}=people[0];
  full=joinSections([...cts,a.tag,...camera.tags,...post.tags],[...baseNotes,...post.notes]);
 }else if(people.length===2){
  full=[base,...people.map(({a,index,post})=>joinSections([
   a.tag||(tagsOnly?a.kind:'Character '+(index+1)),...post.tags
  ],post.notes))].filter(Boolean).join('\n');
 }
 return {camera:camera.text,full,base,a:slots[0],b:slots[1],label:camera.label,link:link.tag,shot:shots[info.shot]};
}
