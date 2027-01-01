// Browser tests run in a temporary profile. Set BROWSER_EXE or BROWSER_CHANNEL if needed.
const path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright-core');
const base=path.resolve(__dirname,'..');
fs.mkdirSync(path.join(base,'_temp'),{recursive:true});
async function open(gpu=true){
 const engine=process.env.BROWSER_EXE?{executablePath:process.env.BROWSER_EXE}
  :{channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':'chrome')};
 return chromium.launch({...engine,headless:true,args:['--no-first-run','--no-default-browser-check','--disable-background-networking',
  ...(gpu===false?['--disable-webgl']:gpu==='sw'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]});
}
module.exports={open,base};
