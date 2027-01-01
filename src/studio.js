import * as T from 'three';
import {createRig,rad,clamp} from './rig.js';
import {updateCamera,projectInfo,frameRect,aspectOf,fit} from './camera.js';
import {dressRig} from './sculpt.js';
import {renderFallback} from './fallback.js';

function texture(draw,size=256){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const c=canvas.getContext('2d');c.scale(size,size);draw(c);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;return t;
}
function gridPlane(){
 const g=new T.PlaneGeometry(500,500);g.rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({
  vertexShader:`varying vec3 point;
  void main(){point=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 point;
    float grid(vec2 v,float width){
       vec2 s=max(fwidth(v),vec2(0.00001));
       vec2 f=abs(fract(v+0.5)-.5)/s;
       return (1.-smoothstep(.0,width,min(f.x,f.y)))*(1.-smoothstep(.4,1.1,max(s.x,s.y)));
    }
    void main(){
       vec2 d=point.xz;float fade=1.-smoothstep(1.,13.,length(d));
       float intensity=grid(d*4.,.82)*.13+grid(d,1.)*.125;
       gl_FragColor=vec4(.55,.69,.74,fade*intensity);
    }`,
  transparent:true,depthWrite:false,side:T.DoubleSide
 });
 const mesh=new T.Mesh(g,mat);mesh.renderOrder=-5;return mesh;
}
const centerColor='#354454';
const edgeColor='#1c2632';
export function makeStudio(canvas,preferFallback=false){
 const gl=!preferFallback&&canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true,preserveDrawingBuffer:true}):null;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),photo=new T.PerspectiveCamera();
 const entries=['A','B'].map(id=>{
   const rig=createRig();
   const refresh=dressRig(rig,id);scene.add(rig.root);
   return {rig,refresh,id};
 });
 const grid=gridPlane();scene.add(grid);
 const hemi=new T.HemisphereLight(0xeaf8ff,0x9297b0,1.56);
 const dir=(color,power)=>{const l=new T.DirectionalLight(color,power);scene.add(l);return l;};
 const key=dir(0xfff4e7,2.16),rim=dir(0xbce5ff,1.46),bounce=dir(0xc1fff1,.35);
 scene.add(hemi);
 const bg=texture(g=>{g.translate(.50,.38);g.scale(.96,1.08);
  const grad=g.createRadialGradient(0,0,.016,0,0,.76);
  grad.addColorStop(0,'#3d5062');grad.addColorStop(.6,'#2a3948');grad.addColorStop(1,edgeColor);
  g.fillStyle=grad;g.fillRect(-2,-2,4,4);
 },768);
 const shadow=texture(g=>{
  const a=g.createRadialGradient(.5,.5,0,.5,.5,.5);a.addColorStop(0,'#000c');a.addColorStop(.42,'#0007');a.addColorStop(.7,'#0002');a.addColorStop(1,'#0000');g.fillStyle=a;g.fillRect(0,0,1,1);
 });
 const shadeGroup=new T.Group(),shades=[];
 scene.add(shadeGroup);
 const plane=new T.PlaneGeometry(1,1);plane.rotateX(-Math.PI/2);
 for(let i=0;i<34;i++){
   const mesh=new T.Mesh(plane,new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false,side:T.DoubleSide}));
   mesh.renderOrder=-2;shadeGroup.add(mesh);shades.push(mesh);
 }
 const pick=new T.Raycaster(),tmp=new T.Vector3();
 let live=[],lastInfo=null;
 function sync(actors){
  live=entries.slice(0,actors.length);
  entries.forEach((e,i)=>{
   const actor=actors[i]; e.rig.root.visible=!!actor;if(!actor)return;
   e.actor=actor;e.rig.update(actor);e.refresh?.(actor);
  });
  return live;
 }
 function light(c){
  key.position.set(-2.6,4.2,3.6).applyAxisAngle(T.Object3D.DEFAULT_UP,c.az*rad);
  rim.position.set(3,2.4,-2.2).applyAxisAngle(T.Object3D.DEFAULT_UP,c.az*rad);
  bounce.position.set(.4,.7,3.2).applyAxisAngle(T.Object3D.DEFAULT_UP,c.az*rad);
  let p=0;
  const put=(v,rx,rz,opacity,a=0)=>{
    if(p>=shades.length)return;
    const o=shades[p++];o.visible=true;o.position.set(v.x,.002,v.z);
    o.material.opacity=clamp(opacity,0,1);o.scale.set(rx,1,rz);o.rotation.y=a;
  };
  for(const e of live){
    const pts=e.rig.points(),sc=e.actor.scale;
    put(pts.pelvis,1.44*sc,1.08*sc,.38/(1+Math.abs(e.actor.y)));
    for(const [k,pt] of Object.entries(pts)){
      if(!/Ankle|Toe|Hip|Knee|Hand|pelvis|Shoulder|head|Elbow/.test(k)||pt.y>.39*sc)continue;
      const s=Math.max(pt.y/sc,0);
      put(pt,sc*(.21+s*.78),sc*(.30+s*.6),.72*(1-s/.4),e.actor.yaw*rad);
    }
  }
  for(;p<shades.length;p++)shades[p].visible=false;
 }
 function draw(c,rect,opts={}){
   const dpr=opts.pixelRatio||1;
   const width=Math.max(1,Math.round(rect.width*dpr)),height=Math.max(1,Math.round(rect.height*dpr));
   updateCamera(camera,c,rect);
   if(renderer){
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
    light(c);
    grid.visible=opts.grid&&!opts.transparent&&!opts.thumbnail;
    shadeGroup.visible=!opts.transparent&&c.el>=-3&&!opts.thumbnail;
    scene.background=opts.transparent?null:bg;
    renderer.setClearColor(0,0);
    renderer.render(scene,camera);
   }else{
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    renderFallback(canvas,camera,live,opts);
   }
   return camera;
 }
 function render(s,rect,opts={}){
   sync(s.actors);draw(s.cam,rect,opts);lastInfo=projectInfo(s.cam,live,photo);
   return lastInfo;
 }
 function hit(x,y,rect){
   pick.setFromCamera({x:x/rect.width*2-1,y:1-y/rect.height*2},camera);
   const r=pick.intersectObjects(live.map(v=>v.rig.root),true)[0];
   if(!r)return null;
   return {id:r.object.userData.actorId||r.object.parent.parent?.name,joint:r.object.userData.joint||r.object.parent.name,point:r.point};
 }
 function screen(pt,rect){
  const n=tmp.copy(pt).project(camera);
  return {x:(n.x+1)*.5*rect.width,y:(1-n.y)*.5*rect.height,ok:n.z>=-1&&n.z<1};
 }
 function pointerPlane(x,y,rect,ref,ground=false,cam=camera){
   pick.setFromCamera({x:x/rect.width*2-1,y:1-y/rect.height*2},cam);
   const p=new T.Plane().setFromNormalAndCoplanarPoint(ground?new T.Vector3(0,1,0):cam.getWorldDirection(new T.Vector3()),ref);
   return pick.ray.intersectPlane(p,new T.Vector3());
 }
 function clean(){
  const objs=new Set();
  scene.traverse(o=>{if(o.geometry)objs.add(o.geometry);if(o.material)objs.add(o.material)});
  for(const o of objs)o.dispose();
  bg.dispose();shadow.dispose();renderer?.dispose();renderer?.forceContextLoss();
 }
 return {render,sync,hit,screen,draw,pointerPlane,camera,renderer,canvas,entries,scene,clean,get live(){return live},get info(){return lastInfo}};
}
export function capture(studio,s,width,height,transparent=false,showGrid=false){
 const cr=frameRect(width,height,aspectOf(s.cam),true);
 studio.sync(s.actors);studio.draw(s.cam,cr,{grid:showGrid,transparent});
 return studio.canvas.toDataURL('image/png');
}
// Render actual articulated previews in a dedicated hidden stage, independent from the live camera.
export function previews(studio,actors,az,el,aspect=1.07){
 const h=146,w=Math.round(h*aspect);
 const c={az,el,roll:0,distance:3.2,target:[0,.88,0],lens:64,aspect:w+':'+h};
 const list=studio.sync(actors);fit(c,list,'full',null,.90);
 studio.draw(c,frameRect(w,h,w/h,true),{transparent:true,thumbnail:true});
 return studio.canvas.toDataURL('image/webp',.9);
}
