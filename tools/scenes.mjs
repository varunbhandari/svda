import {open} from './shot.mjs';const [W,H,car,dir]=[+process.argv[2],+process.argv[3],process.argv[4],process.argv[5]],want=process.argv.slice(6);const {b,p}=await open(W,H,{deviceScaleFactor:+(process.env.D||1)});
await p.goto('http://localhost:8099/index.html');await p.waitForFunction(()=>document.getElementById('load').hidden,null,{timeout:60000});
await p.evaluate(([c,d])=>{Object.assign(stunt.sel,{car:c,dir:d,help:'normal'})},[car,dir]);
for(const k of want){
 if(k=='menu'){await p.evaluate(c=>document.querySelector('[data-v='+c+']').click(),car);await p.waitForTimeout(2500);await p.screenshot({path:`z_${k}_${car}.png`});continue}
 await p.evaluate(k=>{const S=stunt;S.newRun();S.stop();const r=S.run;r.count=0;let t=1.8,stop;
 const find=o=>r.cars.find(c=>c.role==o);
 if(k!='drive'&&k!='cross'){r.plan=[{s:0,kind:{wide:'wide',pass:'pass',van:'van',jail:'bike',jailcard:'bike',bike:'bike'}[k]}]}else r.plan=[];
 if(k=='drive'||k=='cross'){r.p.s=2300;r.p.y=r.road.at(r.road.y,2300);r.clock=300;r.gate=2}
 stop={wide:()=>{const c=find('wide');return c&&c.state==1&&c.d>-.2&&c.s-r.p.s<62},pass:()=>{const c=find('pass');return c&&c.state==1&&c.s-r.p.s>3},van:()=>{const c=find('van');return c&&c.state==2&&c.d>4.3},bike:()=>{const c=find('bike');return c&&c.s-r.p.s<9},jail:()=>r.over&&r.over.t<1.3,drive:()=>r.p.s>2560,cross:()=>r.crossings>0}[k];
 if(k.startsWith('jail'))t=3;let n=0;while(n++<9000&&!(k=='jailcard'?!document.getElementById('over').hidden:stop())){const p=r.p;let w=k=='drive'?22:16;for(const c of r.cars)if(c.role=='van'&&c.state!=2)w=Math.min(w,c.v+(c.s-p.s-18)*.3);if(k=='wide')t=2.4;if(k=='bike')t=1.1;if(k=='cross'&&n>400)t=-1;for(let a=0;a<60;a+=4)w=Math.min(w,Math.sqrt(4.8/Math.max(1e-4,Math.abs(r.road.at(r.road.k,p.s+a)))+8*a));S.input.steer=Math.max(-1,Math.min(1,(t-p.d)*.5-p.psi*2+.25*r.road.at(r.road.k,p.s+3)/.05));S.input.gas=p.v<w?1:0;S.input.brake=p.v>w+1?1:0;S.step(1/120)}
 if(k=='hood'){}for(let i=0;k!='jailcard'&&i<25;i++)S.render(.05)},k);
 await p.screenshot({path:`z_${k}_${car}.png`});console.log(k,JSON.stringify(await p.evaluate(()=>[stunt.run.over?.t,stunt.run.crossings,stunt.info().triangles,stunt.info().calls])))}
await b.close()
