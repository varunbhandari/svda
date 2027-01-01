// A careful automatic driver. usage: node bot.mjs c199|elice up|down easy|normal|hard, with the game served on port 8099
import {open} from './shot.mjs';const {b,p}=await open(400,240);const [car,dir,help]=process.argv.slice(2);
await p.goto('http://localhost:8099/index.html');await p.waitForFunction(()=>document.getElementById('load').hidden,null,{timeout:60000});
console.log(car,dir,help,JSON.stringify(await p.evaluate(([car,dir,help])=>{const S=stunt;Object.assign(S.sel,{car,dir,help});S.newRun();S.stop();const r0=S.run,log=[];let n=0,maxv=0,sum=0;
const says=document.getElementById('say');let lastSay='';
while(!(S.run.over)&&n++<120*900){const r=S.run,p=r.p;const L={c199:.98,elice:1.03}[car];
 // careful driver: brakes for bends, bikes, vans and wide cars
 let want=24;for(let a=0;a<80;a+=4)want=Math.min(want,Math.sqrt(.5*L*9.81/Math.max(1e-4,Math.abs(r.road.at(r.road.k,p.s+a)))+2*4*a));
 let tgt=1.7;for(const c of r.cars){const g=c.s-p.s;if(c.role=='bike'&&g>-4&&g<40)tgt=.95;if(c.role=='wide'&&g>0&&g<170){tgt=2.45;want=Math.min(want,13)}if(c.role=='van'&&c.state!=2&&g>0&&g<70)want=Math.min(want,c.v+(g-20)*.3)}
 const need=(1-r.L.assist)*r.road.at(r.road.k,p.s+p.v*.12);
 S.input.steer=Math.max(-1,Math.min(1,(tgt-p.d)*.45-p.psi*2+need/Math.min(.065,1.15*L*9.81/Math.max(9,p.v*p.v))));S.input.gas=p.v<want?1:0;S.input.brake=p.v>want+1?1:0;
 S.step(1/120);maxv=Math.max(maxv,p.v);sum+=p.v;const t=says.textContent;if(t!=lastSay){lastSay=t;log.push(Math.round(r.time)+':'+t)}}
const r=S.run;return{time:r.time,hand:r.handicap,cross:r.crossings,pts:Math.round(r.points),gate:r.gate,clock:r.clock,max:maxv*2.237|0,avg:sum/n*2.237|0,par:r.road.par.reduce((a,b)=>a+b),s:r.p.s|0,v:r.p.v,log:log.filter(x=>!/:(Ready|Go!|[123])$/.test(x)).join(' | ')}},[car,dir,help])));await b.close()
