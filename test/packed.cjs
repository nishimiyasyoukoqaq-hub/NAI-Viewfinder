// Test the exact snapshot shipped to the user, even after the build cache is cleared.
const path=require('node:path'),fs=require('node:fs');
module.exports=function readPacked(){
 const doc=fs.readFileSync(path.resolve(__dirname,'../dist/NAI取景台.html'),'utf8');
 const m=doc.match(/<script type="application\/json" id="wordData">([\s\S]+?)<\/script>/);
 if(!m)throw new Error('No packaged dictionary found');
 return JSON.parse(m[1]);
};
