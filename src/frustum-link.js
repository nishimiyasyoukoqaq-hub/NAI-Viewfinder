// This file is appended *inside* the local Frustum closure at build time.
// The sandboxed page can request clipboard writes and exports through its
// parent, but it never gets access to the main page, storage or host objects.
function vfEscape(v){
 return String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
}
const vfPost=(event,body={})=>parent.postMessage({source:'vf-moss-2',event,...body},'*');
function vfCopy(s){vfPost('clipboard',{text:String(s)});}
async function vfDownload(anchor){
 const href=anchor.href,download=anchor.download;
 if(!/^blob:|^data:image\/png;base64,/.test(href)||!/\.(json|png|svg)$/i.test(download))return;
 if(href.startsWith('data:')){vfPost('download',{download,href});return}
 const blob=vfBlobs.get(href);
 if(blob)vfPost('download',{download,blob});
}
const vfBlobs=new Map(),vfCreate=URL.createObjectURL.bind(URL),vfRevoke=URL.revokeObjectURL.bind(URL);
URL.createObjectURL=b=>{const u=vfCreate(b);vfBlobs.set(u,b);return u};
URL.revokeObjectURL=u=>{vfBlobs.delete(u);vfRevoke(u)};
const vfHistory=[],vfForward=[];
const vfParts=['vfPresetKey','sceneObjects','scenePreset','selectedObjectId','selectedObjectIds','nextObjUid','customPoses','layout2dBoxes','yaw','pitch','roll','fov','projA','projB','blendEnabled','blendWeight','lightClockDeg','lightElevDeg','lightColorTemp','lightShape','lightHardness','lightIntensity','camMode','camDist','freeCamPos','orbitTarget','clampAboveGround','canvasMode','cropRatio','paperBg','isDark','colors','show','gridDensity','gridOpacity','renderStyle','tool','snapAxis','sphereStrokes','strokes3D','activePlane'];
function vfSave(){
 const data={};
 for(const k of vfParts)if(state[k]!==undefined)data[k]=state[k];
 data.renderStyle=state.renderStyle||'studio';
 data.lightShape=state.lightShape||'directional_sun';data.lightHardness=state.lightHardness||'';data.lightIntensity=state.lightIntensity||'medium';data.lightColorTemp=state.lightColorTemp||'neutral';
 data.mossRes=document.getElementById('mossResSelect').value;
 return JSON.parse(JSON.stringify(data));
}
function vfSync(){
 syncCameraUI();syncFreeCamUI();syncLightUI();renderProjectionList(document.getElementById('projSearch').value);
 syncSceneObjectUI();syncLayout2DUI();requestRender();
}
function vfRestore(data){
 if(!data||typeof data!=='object'||!Array.isArray(data.sceneObjects)||!Object.hasOwn(PROJ_MAP,data.projA))return;
 for(const k of vfParts)if(Object.hasOwn(data,k))state[k]=data[k];
 for(const id of ['mossResSelect','topMossResSelect'])if(data.mossRes)document.getElementById(id).value=data.mossRes;
 document.getElementById('cropRatioSelect').value=state.cropRatio;
 document.getElementById('lightClockSlider').value=state.lightClockDeg;
 document.getElementById('lightElevSlider').value=state.lightElevDeg;
 document.getElementById('blendEnableChk').checked=!!state.blendEnabled;
 document.getElementById('blendControls').classList.toggle('opacity-50',!state.blendEnabled);
 document.getElementById('blendControls').classList.toggle('pointer-events-none',!state.blendEnabled);
 document.getElementById('projBSelect').value=state.projB;
 document.getElementById('blendWeightSlider').value=state.blendWeight;
 for(const n of document.querySelectorAll('.scene-btn')){
  const yes=n.dataset.scene===state.scenePreset;
  n.className='scene-btn '+(n.dataset.scene==='ring'?'col-span-2 ':'')+'px-2 py-1.5 rounded-lg border text-[11px] transition '+(yes?'bg-sky-500/20 border-sky-500 text-sky-200':'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600');
 }
 for(const [id,k] of Object.entries({showThirdsChk:'thirds',showXChk:'x',showYChk:'y',showZChk:'z',showVPChk:'vp',showFovRingsChk:'fovRings',showHorizonChk:'horizon',showGroundGridChk:'groundGrid',showShadowChk:'shadow'})){
  const n=document.getElementById(id);if(n)n.checked=!!state.show[k];
 }
 vfSync();resizeCanvas();
}
// Only a pristine set of props and poses can use the stock layout sentence.
function vfLayoutKey(){
 return JSON.stringify(state.sceneObjects.map(o=>[o.type,o.id,o.name,o.x,o.y,o.z,o.sx,o.sy,o.sz,o.rotY,o.pose,o.poseLabel,o.scale,o.height_cm,o.joints]));
}
function vfPreview(includeObjects=false){
 const out=window.FRUSTUM_API.getState(),a=PROJ_MAP[state.projA],b=PROJ_MAP[state.projB];
 const light=getLightInfo();
 const humans=state.sceneObjects.filter(o=>o.type==='human'),basis=getCameraBasis(state.yaw,state.pitch,state.roll);
 const positions=humans.slice(0,2).map(o=>{
  const q=projectWorldPointToScreen(o,basis,0,0,1);
  return q&&Number.isFinite(q.x)&&Number.isFinite(q.depth)?{x:Math.round(q.x*1e3)/1e3,z:Math.round(q.depth*1e3)/1e3}:null;
 });
 Object.assign(out,{title:a?.name,titleB:b?.name,scene:state.scenePreset,canvasMode:state.canvasMode,
 lightShape:state.lightShape,lightHardness:state.lightHardness,lightIntensity:state.lightIntensity,lightColorTemp:state.lightColorTemp,
 crop:state.cropRatio,res:document.getElementById('mossResSelect').value,thirds:state.show.thirds,light,
 layout:state.layout2dBoxes.length,undo:vfHistory.length,redo:vfForward.length,unit:UNIT_TO_M,ground:GROUND_Y,
 selected:state.selectedObjectId,humans:humans.length,positions,custom:state.vfPresetKey!==vfLayoutKey()});
 if(includeObjects){
  out.people=humans.slice(0,2).map(o=>{
   const obj=structuredClone(o);obj._vfCapture=true;
   const bounds=getObjectWorldBounds3D(obj);delete obj._vfCapture;
   return {obj,bounds};
  });
 }
 return out;
}
function vfStep(action){
 if(action.steps){for(const s of action.steps)vfStep(s);return}
 if(action.api){
  const entries=Object.entries(action.api).filter(([k])=>['lightShape','lightIntensity','lightHardness','lightColorTemp','renderStyle'].includes(k));
  if(!entries.length)throw Error('控制台参数不存在');
  window.FRUSTUM_API.loadScene({reset:false,...Object.fromEntries(entries)});
  return;
 }
 const sel=action.selector;
 if(typeof sel!=='string'||!/^(?:#[\w-]+|\[data-[a-z0-9-]+=['"][#\w.-]+['"]\])$/.test(sel))throw Error('不是可执行的预设');
 const control=document.querySelector(sel);if(!control)throw Error('找不到预设控件 '+sel);
 if(/data-hcm/.test(sel)&&!state.sceneObjects.find(o=>o.id===state.selectedObjectId&&o.type==='human')){
  const human=state.sceneObjects.find(o=>o.type==='human');
  if(human){state.selectedObjectId=human.id;syncSceneObjectUI()}
  else throw Error('请先在空间台添加一个人偶');
 }
 if(control.disabled)throw Error('此操作需先选中合适的场景对象');
 if(Object.hasOwn(action,'checked')){
  control.checked=!!action.checked;control.dispatchEvent(new Event('change',{bubbles:true}));
 }else if(Object.hasOwn(action,'value')){
  control.value=action.value;
  if(control.tagName==='SELECT'&&!control.selectedOptions.length)throw Error('预设值不可用');
  control.dispatchEvent(new Event(control.tagName==='SELECT'?'change':'input',{bubbles:true}));
 }else control.click();
}
let vfLast='',vfTimer,vfSleeping=false;
function vfPublish(force=false){
 if(vfSleeping&&!force)return;
 const detail=vfPreview(),json=JSON.stringify(detail);
 if(force||json!==vfLast){vfLast=json;vfPost('update',{detail})}
}
function vfSchedule(){
 clearTimeout(vfTimer);vfTimer=setTimeout(()=>vfPublish(false),45);
}
for(const k of ['pointerup','input','change','click','keyup','wheel'])window.addEventListener(k,vfSchedule,{passive:true});
window.addEventListener('message',event=>{
 if(event.source!==parent||event.data?.source!=='vf-studio-2')return;
 const {cmd,data,id}=event.data;
 try{
  if(cmd==='preset'){
   const before=vfSave();
   try{vfStep(data)}catch(ex){vfRestore(before);throw ex}
   vfHistory.push(before);if(vfHistory.length>18)vfHistory.shift();vfForward.length=0;
   resizeCanvas();requestRender();
  }else if(cmd==='undo'||cmd==='redo'){
   const [from,to]=cmd==='undo'?[vfHistory,vfForward]:[vfForward,vfHistory];
   if(from.length){to.push(vfSave());vfRestore(from.pop())}
  }else if(cmd==='resume'){
   vfSleeping=false;resizeCanvas();requestRender();
  }else if(cmd==='sleep'){vfSleeping=true;return}
  else if(cmd==='snapshot'){vfPost('snapshot',{detail:vfPreview(true),id});return}
  else if(cmd==='stage'){
   vfHistory.push(vfSave());if(vfHistory.length>18)vfHistory.shift();vfForward.length=0;
   if(data&&typeof data==='object'){
    const {yaw,pitch,roll,fov,camDist}=data;
    if([yaw,pitch,roll,fov,camDist].every(Number.isFinite)){
     window.FRUSTUM_API.loadScene({reset:false,projA:'rect_3pt',camMode:'orbit',yaw,pitch,roll,camDist,fov,blendEnabled:false});
     document.getElementById('blendEnableChk').checked=false;vfSync();
    }
   }
  }else if(cmd==='ack'){
   showToast(data);return;
  }else if(cmd==='ping'){}
  else return;
  vfPublish(true);vfPost('ok',{id,detail:vfPreview()});
 }catch(ex){vfPost('failed',{id,error:String(ex.message||ex)})}
});
window.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&!document.querySelector('#exportModal:not(.hidden)')&&!document.querySelector('#poseLibraryModal:not(.hidden)'))vfPost('close');
});
setInterval(()=>{if(!vfSleeping)vfPublish()},325);
vfPost('ready',{detail:vfPreview(),projections:window.FRUSTUM_API.listProjections()});
