import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');import fs from 'fs';
export async function open(w,h,o={}){const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,...o});const p=await c.newPage();p.on('console',m=>['error','warning'].includes(m.type())&&console.log('C:',m.text().slice(0,300)));p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,600)));
if(process.env.THREE_JS)await p.route('**/cdn.jsdelivr.net/**',r=>r.fulfill({path:process.env.THREE_JS,contentType:'text/javascript'}));await p.route('**/fonts.g*/**',r=>r.abort());return{b,p}}
