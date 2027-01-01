// Rasterize our own vector mark at the small sizes used by Windows Explorer.
const {open,base}=require('../test/env.cjs');
const path=require('path'),fs=require('fs');
(async()=>{
const b=await open(false);
try{
 const p=await b.newPage();
 const mark=fs.readFileSync(path.join(base,'src','mark.svg'),'utf8').trim();
 const all=[];
 for(const size of [16,20,24,32,40,48,64,96,128,256]){
  const s=await p.evaluate(async({size,mark})=>{
   const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(mark.replace('width="64" height="64"', 'width="'+size+'" height="'+size+'"'));
   await img.decode();
   const c=document.createElement('canvas');c.width=c.height=size;
   const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,size,size);
   return c.toDataURL('image/png').split(',')[1];
  },{size,mark});
  all.push([size,Buffer.from(s,'base64')]);
 }
 const table=Buffer.alloc(6+16*all.length);table.writeUInt16LE(1,2);table.writeUInt16LE(all.length,4);
 let pos=table.length;
 for(let i=0;i<all.length;i++){
  const [size,bytes]=all[i],off=6+i*16;
  table[off]=table[off+1]=size%256;table.writeUInt16LE(1,off+4);
  table.writeUInt16LE(32,off+6);table.writeUInt32LE(bytes.length,off+8);table.writeUInt32LE(pos,off+12);pos+=bytes.length;
 }
 fs.writeFileSync(path.join(base,'native','app.ico'),Buffer.concat([table,...all.map(a=>a[1])]));
 console.log('Saved Windows icon',pos);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
