import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trim();
const vendor='vendor/frustum/';
export function embeddedFrustum(){
 let html=read(vendor+'original.html');
 const edit=(a,b)=>{
  if(typeof a==='string'?!html.includes(a):!a.test(html))throw Error('Frustum source changed · '+String(a).slice(0,120));
  html=html.replace(a,()=>b);
 };
 edit('<link rel="stylesheet" href="./tailwind.css">','<style>'+read(vendor+'tailwind.css')+'</style>');
 edit('<script src="./lucide-0.460.0.js"></script>','<script>'+read(vendor+'lucide-0.460.0.js').replace(/<\/script/ig,'<\\/script')+'</script>');
 edit("btn.addEventListener('click', () => selectProjection(p.id));","btn.dataset.proj=p.id;btn.addEventListener('click', () => selectProjection(p.id));");
 edit('if (obj.autoResolveSelfCollision !== false) resolveSelfCollisions(rig);',"if (obj.autoResolveSelfCollision !== false) resolveSelfCollisions(rig); if (obj._vfCapture) obj._vfRig=rig;");
 edit('    syncSceneObjectUI();\n  }\n\n  function getObjectWorldBounds3D(obj) {','    syncSceneObjectUI();\n    state.vfPresetKey=vfLayoutKey();\n  }\n\n  function getObjectWorldBounds3D(obj) {');
 edit('function tick() {','function tick() {\n    if(vfSleeping){requestAnimationFrame(tick);return;}');
 edit(/function copyAiPrompt\(\) \{[\s\S]*?\n  \}\n\n  function fallbackCopy/, 'function copyAiPrompt() {vfCopy(buildAiCameraPrompt());}\n\n  function fallbackCopy');
 edit(/document\.getElementById\('copyMossJsonBtn'\)\.addEventListener\('click', \(\) => \{[\s\S]*?\n  \}\);/,"document.getElementById('copyMossJsonBtn').addEventListener('click',()=>vfCopy(document.getElementById('mossJsonOutput').textContent));");
 html=html.replaceAll('link.click();','vfDownload(link);').replaceAll('    a.click();','    vfDownload(a);');
 for(const s of ['obj.name','b.label','item.name',"item.tag || '360° 球关节可微调'"]){
  html=html.replaceAll('$'+'{'+s+'}','$'+'{vfEscape('+s+')}');
 }
 edit('  requestAnimationFrame(tick);\n})();',read('src/frustum-link.js')+'\n  requestAnimationFrame(tick);\n})();');
 return html;
}
export const mossNotices=()=>['Frustum 3D / MOSS · Luxvanyu (MIT). The upstream v11.0 controller is adapted for offline use with an embedded NAI bridge.\n'+read('licenses/Frustum-LICENSE.txt'),'Lucide 0.460.0\n'+read('licenses/lucide-0.460.0-LICENSE.txt'),'Tailwind 3.4.17 · static utilities\n'+read('licenses/tailwind-LICENSE.txt')].join('\n\n\n');
