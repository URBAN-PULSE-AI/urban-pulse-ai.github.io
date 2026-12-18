(() => {
"use strict";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- nav ---------- */
const nav = document.getElementById("nav");
const onScroll = () => nav.classList.toggle("solid", scrollY > 40);
addEventListener("scroll", onScroll, {passive:true}); onScroll();

/* ---------- junction simulation ---------- */
const cv = document.getElementById("junction");
const ctx = cv.getContext("2d");
const ROADS = ["N","E","S","W"];
const NAMES = {N:"North",E:"East",S:"South",W:"West"};
const W8 = {bike:1, car:2, auto:3, bus:6, truck:6, amb:2};
const TYPES = [["bike",.38],["car",.30],["auto",.19],["bus",.07],["truck",.06]];
const CAR_COLS = ["#E9E7E1","#B9BEC5","#7C838C","#C23B3B","#2F5D9E","#3B3F46","#D7CFC0"];
let W=0,H=0,DPR=1,cx=0,cy=0,RW=44,L=22,k=1,G={};
let blocks=[], trees=[], lights=[];
const sim = {veh:{N:[],E:[],S:[],W:[]}, phase:"G", road:0, t:0, dur:20, greens:{N:0,E:0,S:0,W:0},
  cycle:0, amb:null, ambPending:null, hold:false, rate:{N:.9,E:.5,S:.75,W:.35}, simTime:0, paused:false};

function rnd(a,b){return a+Math.random()*(b-a)}
function pickType(){let r=Math.random(),acc=0;for(const [t,p] of TYPES){acc+=p;if(r<acc)return t}return "car"}

function layout(){
  const r = cv.getBoundingClientRect();
  DPR = Math.min(2, devicePixelRatio||1);
  W = r.width; H = r.height;
  cv.width = Math.round(W*DPR); cv.height = Math.round(H*DPR);
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const wide = W > 860;
  cx = wide ? W*0.66 : W*0.5; cy = wide ? H*0.46 : H*0.5;
  RW = Math.max(30, Math.min(56, Math.min(W,H)*0.062)); L = RW*0.5; k = RW/44;
  G = {N:cy+80, S:H-cy+80, E:W-cx+80, W:cx+80};
  // city blocks
  blocks=[]; trees=[]; lights=[];
  const quad=[[0,0,cx-RW,cy-RW],[cx+RW,0,W,cy-RW],[0,cy+RW,cx-RW,H],[cx+RW,cy+RW,W,H]];
  for(const [x0,y0,x1,y1] of quad){
    const step=Math.max(70,110*k);
    for(let x=x0+14;x<x1-20;x+=step){
      for(let y=y0+14;y<y1-20;y+=step){
        const w=Math.min(step-18,x1-14-x), h=Math.min(step-18,y1-14-y);
        if(w<20||h<20)continue;
        if(Math.random()<.22){for(let i=0;i<3;i++)trees.push([x+rnd(0,w),y+rnd(0,h),rnd(8,16)*k]);continue}
        blocks.push([x,y,w,h,Math.random()]);
        if(Math.random()<.5) trees.push([x+rnd(0,w),y+(Math.random()<.5?-6:h+6),rnd(6,11)*k]);
      }
    }
  }
  for(const [sx,sy] of [[-1,-1],[1,-1],[-1,1],[1,1]]) lights.push([cx+sx*(RW+16),cy+sy*(RW+16)]);
  for(const r of ROADS) for(const v of sim.veh[r]) place(r,v);
}

function stopS(r){return G[r]-(RW+18)}
function place(r,v){
  const s=v.s, D=G[r];
  if(r==="N"){v.x=cx+L; v.y=cy-D+s; v.a=Math.PI/2}
  else if(r==="S"){v.x=cx-L; v.y=cy+D-s; v.a=-Math.PI/2}
  else if(r==="E"){v.y=cy+L; v.x=cx+D-s; v.a=Math.PI}
  else {v.y=cy-L; v.x=cx-D+s; v.a=0}
}
function mkVeh(type){
  const dims={bike:[10,4],car:[17,8.5],auto:[13,8],bus:[34,10.5],truck:[28,10],amb:[20,9.5]}[type];
  const vmax={bike:95,car:85,auto:70,bus:62,truck:58,amb:110}[type]*k;
  let col = type==="car"?CAR_COLS[Math.floor(Math.random()*CAR_COLS.length)]:null;
  return {type,len:dims[0]*k,wid:dims[1]*k,s:-dims[0]*k,v:vmax*.8,vmax,col,passed:false,conf:type==="amb"?99:Math.round(82+Math.random()*16)};
}
function spawn(r,type){
  const list=sim.veh[r], last=list[list.length-1];
  const v=mkVeh(type);
  if(last && last.s - last.len < 6*k) return false;
  v.s=0; v.r=r; list.push(v); place(r,v); return true;
}
function queueOf(r){
  let n=0,p=0; const st=stopS(r);
  for(const v of sim.veh[r]){ if(!v.passed && v.s>st-420*k && v.v<v.vmax*.6){n++;p+=W8[v.type]} }
  return {n,p};
}
function greenFor(i){
  let total=0; const q={};
  for(const r of ROADS){q[r]=queueOf(r).p+2; total+=q[r]}
  const cycle=Math.max(120,Math.min(180,120+0.5*Math.max(0,total-100)));
  const avail=cycle-20;
  return Math.max(10,Math.min(60,Math.round(q[ROADS[i]]*avail/total)));
}
const SPEEDUP=6; // displayed seconds per real second
function stepSignal(dt){
  const ds=dt*SPEEDUP; sim.t+=ds; sim.cycle+=ds;
  const amb=sim.amb;
  if(amb){
    const ar=ROADS.indexOf(amb.road);
    if(sim.phase==="G" && sim.road===ar){ sim.hold=true; }
    else if(sim.phase==="G"){ sim.phase="A"; sim.t=0; sim.dur=3; }
  }
  if(sim.phase==="G"){
    if(!sim.hold && sim.t>=sim.dur){sim.phase="A";sim.t=0;sim.dur=3}
  } else if(sim.phase==="A"){
    if(sim.t>=sim.dur){sim.phase="R";sim.t=0;sim.dur=2}
  } else if(sim.phase==="R"){
    if(sim.t>=sim.dur){
      if(amb){ sim.road=ROADS.indexOf(amb.road); }
      else { sim.road=(sim.road+1)%4; if(sim.road===0) sim.cycle=0; }
      sim.phase="G"; sim.t=0; sim.dur=greenFor(sim.road); sim.greens[ROADS[sim.road]]=sim.dur;
    }
  }
}
function canGo(r){return sim.phase==="G" && ROADS[sim.road]===r}
function stepVehicles(dt){
  for(const r of ROADS){
    const list=sim.veh[r], st=stopS(r), go=canGo(r), amber=sim.phase==="A"&&ROADS[sim.road]===r;
    for(let i=0;i<list.length;i++){
      const v=list[i], lead=list[i-1];
      let target=Infinity;
      if(lead) target=lead.s-lead.len-5*k;
      if(!v.passed){
        if(!go){
          const dist=st-v.s;
          if(!(amber && dist<8*k)) target=Math.min(target,st);
        }
      }
      const gap=target-v.s;
      let want=v.vmax;
      if(gap<70*k) want=Math.max(0,Math.min(v.vmax,gap*2.2));
      v.v += Math.max(-260*k,Math.min(120*k,(want-v.v)*4))*dt;
      if(v.v<0)v.v=0;
      v.s=Math.min(v.s+v.v*dt,target);
      if(!v.passed && v.s>st+1) v.passed=true;
      place(r,v);
    }
    const far=G[{N:"S",S:"N",E:"W",W:"E"}[r]]+G[r];
    while(list.length && list[0].s>far) {
      if(sim.amb && list[0]===sim.amb.v){}
      list.shift();
    }
  }
  if(sim.amb){
    const v=sim.amb.v;
    if(v.s>G[sim.amb.road]+RW+20){ sim.amb=null; sim.hold=false; sim.phase="A"; sim.t=0; sim.dur=3; setStatus(); }
  }
  if(sim.ambPending){
    if(spawn(sim.ambPending,"amb")){
      const list=sim.veh[sim.ambPending]; sim.amb={road:sim.ambPending,v:list[list.length-1]}; sim.ambPending=null; setStatus();
    }
  }
}
function stepSpawn(dt){
  sim.simTime+=dt;
  for(const r of ROADS){
    const base=sim.rate[r]*(0.75+0.35*Math.sin(sim.simTime/23+ROADS.indexOf(r)*1.7));
    if(Math.random()<base*dt*1.25) spawn(r,pickType());
  }
}

/* drawing */
function rr(x,y,w,h,r){ctx.beginPath();ctx.roundRect?ctx.roundRect(x,y,w,h,r):ctx.rect(x,y,w,h)}
function drawScene(){
  ctx.fillStyle="#191D22"; ctx.fillRect(0,0,W,H);
  for(const [x,y,w,h,s] of blocks){
    ctx.fillStyle = s<.3?"#23282F":s<.7?"#20252B":"#262B32"; rr(x,y,w,h,3*k); ctx.fill();
    ctx.fillStyle="rgba(255,255,255,.025)"; rr(x+5,y+5,w-10,h-10,2); ctx.fill();
    if(s>.82){ctx.fillStyle="rgba(255,214,140,.10)";ctx.fillRect(x+w*.2,y+h*.3,w*.18,h*.12)}
  }
  for(const [x,y,r] of trees){ctx.fillStyle="#18261E";ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.fillStyle="rgba(60,90,62,.35)";ctx.beginPath();ctx.arc(x-r*.25,y-r*.25,r*.6,0,7);ctx.fill()}
  // roads
  ctx.fillStyle="#2A2E35";
  ctx.fillRect(cx-RW,0,RW*2,H); ctx.fillRect(0,cy-RW,W,RW*2);
  // kerbs
  ctx.fillStyle="#3A3F47";
  for(const sx of[-1,1]){ctx.fillRect(cx+sx*RW-(sx<0?3:0),0,3,cy-RW);ctx.fillRect(cx+sx*RW-(sx<0?3:0),cy+RW,3,H-cy-RW);ctx.fillRect(0,cy+sx*RW-(sx<0?3:0),cx-RW,3);ctx.fillRect(cx+RW,cy+sx*RW-(sx<0?3:0),W-cx-RW,3)}
  // kerb paint (yellow/black) near junction
  for(const [x,y,w,h] of [[cx-RW-3,cy-RW-60*k,3,60*k],[cx+RW,cy-RW-60*k,3,60*k],[cx-RW-3,cy+RW,3,60*k],[cx+RW,cy+RW,3,60*k],[cx-RW-60*k,cy-RW-3,60*k,3],[cx-RW-60*k,cy+RW,60*k,3],[cx+RW,cy-RW-3,60*k,3],[cx+RW,cy+RW,60*k,3]]){
    const n=6; for(let i=0;i<n;i++){ctx.fillStyle=i%2?"#1A1E24":"#C99A08"; if(w>h)ctx.fillRect(x+i*w/n,y,w/n,h); else ctx.fillRect(x,y+i*h/n,w,h/n)}
  }
  // centre dashes
  ctx.strokeStyle="rgba(238,236,230,.45)"; ctx.lineWidth=2*k; ctx.setLineDash([14*k,14*k]);
  ctx.beginPath();
  ctx.moveTo(cx,0);ctx.lineTo(cx,cy-RW-22*k);ctx.moveTo(cx,cy+RW+22*k);ctx.lineTo(cx,H);
  ctx.moveTo(0,cy);ctx.lineTo(cx-RW-22*k,cy);ctx.moveTo(cx+RW+22*k,cy);ctx.lineTo(W,cy);
  ctx.stroke(); ctx.setLineDash([]);
  // zebra crossings + stop lines
  ctx.fillStyle="rgba(238,236,230,.72)";
  const zw=14*k, off=RW+4;
  for(let i=-RW+3;i<RW-3;i+=7*k){
    ctx.fillRect(cx+i,cy-off-zw,4*k,zw); ctx.fillRect(cx+i,cy+off,4*k,zw);
    ctx.fillRect(cx-off-zw,cy+i,zw,4*k); ctx.fillRect(cx+off,cy+i,zw,4*k);
  }
  ctx.fillStyle="rgba(238,236,230,.85)";
  const sl=RW+18;
  ctx.fillRect(cx,cy-sl-3,RW,3); ctx.fillRect(cx-RW,cy+sl,RW,3);
  ctx.fillRect(cx+sl,cy,3,RW); ctx.fillRect(cx-sl-3,cy-RW,3,RW);
  // street lights glow
  for(const [x,y] of lights){const g=ctx.createRadialGradient(x,y,0,x,y,120*k);g.addColorStop(0,"rgba(255,196,120,.16)");g.addColorStop(1,"rgba(255,196,120,0)");ctx.fillStyle=g;ctx.fillRect(x-120*k,y-120*k,240*k,240*k)}
}
function lampColor(r){
  if(ROADS[sim.road]!==r) return "#E5484D";
  return sim.phase==="G"?"#22C55E":sim.phase==="A"?"#F2B705":"#E5484D";
}
function drawSignals(){
  const p={N:[cx+RW+12*k,cy-RW-24*k],S:[cx-RW-12*k,cy+RW+24*k],E:[cx+RW+24*k,cy+RW+12*k],W:[cx-RW-24*k,cy-RW-12*k]};
  for(const r of ROADS){
    const [x,y]=p[r], c=lampColor(r);
    ctx.fillStyle="#111418"; ctx.beginPath(); ctx.arc(x,y,7*k,0,7); ctx.fill();
    const g=ctx.createRadialGradient(x,y,0,x,y,22*k); g.addColorStop(0,c+"AA"); g.addColorStop(1,c+"00");
    ctx.fillStyle=g; ctx.fillRect(x-22*k,y-22*k,44*k,44*k);
    ctx.fillStyle=c; ctx.beginPath(); ctx.arc(x,y,4.2*k,0,7); ctx.fill();
  }
}
function drawVeh(v,t){
  ctx.save(); ctx.translate(v.x,v.y); ctx.rotate(v.a);
  const l=v.len,w=v.wid;
  // headlight cone
  const g=ctx.createLinearGradient(0,0,46*k,0); g.addColorStop(0,"rgba(255,236,190,.20)"); g.addColorStop(1,"rgba(255,236,190,0)");
  ctx.fillStyle=g; ctx.beginPath(); ctx.moveTo(0,-w*.35); ctx.lineTo(46*k,-w*1.1); ctx.lineTo(46*k,w*1.1); ctx.lineTo(0,w*.35); ctx.fill();
  const x=-l, y=-w/2;
  if(v.type==="bike"){
    ctx.fillStyle="#3B4048"; rr(x,-1.4*k,l,2.8*k,1.4*k); ctx.fill();
    ctx.fillStyle=["#D9A441","#8FA3C8","#C9C4BA","#B85C5C"][(v.len*100|0)%4]; ctx.beginPath(); ctx.arc(x+l*.45,0,2.6*k,0,7); ctx.fill();
  } else if(v.type==="auto"){
    ctx.fillStyle="#2E7D4F"; rr(x,y,l,w,3*k); ctx.fill();
    ctx.fillStyle="#E6C229"; rr(x+1.5*k,y+1*k,l*.7,w-2*k,2.5*k); ctx.fill();
    ctx.fillStyle="#1A1E24"; ctx.fillRect(x+l*.72,y+1.5*k,1.4*k,w-3*k);
  } else if(v.type==="bus"){
    ctx.fillStyle="#B8322F"; rr(x,y,l,w,2.5*k); ctx.fill();
    ctx.fillStyle="#E9E2D0"; ctx.fillRect(x+2*k,y+2*k,l-4*k,w-4*k);
    ctx.fillStyle="rgba(26,30,36,.35)"; for(let i=0;i<4;i++) ctx.fillRect(x+5*k+i*7*k,y+3.5*k,4*k,w-7*k);
  } else if(v.type==="truck"){
    ctx.fillStyle="#C76B1E"; rr(x+l*.72,y,l*.28,w,2*k); ctx.fill();
    ctx.fillStyle="#4F5660"; rr(x,y+.5*k,l*.7,w-1*k,1.5*k); ctx.fill();
    ctx.fillStyle="#E8B84A"; ctx.fillRect(x+1.5*k,y+2*k,l*.66,1.2*k);
  } else if(v.type==="amb"){
    ctx.fillStyle="#F4F3EF"; rr(x,y,l,w,3*k); ctx.fill();
    ctx.fillStyle="#E5484D"; ctx.fillRect(x+l*.35,y+w*.42,l*.25,w*.16); ctx.fillRect(x+l*.44,y+w*.22,w*.16,w*.56);
    const on=Math.floor(t*6)%2===0;
    ctx.fillStyle=on?"#E5484D":"#3B82F6"; ctx.fillRect(x+l*.72,y+1.5*k,2.5*k,w-3*k);
    const fl=ctx.createRadialGradient(x+l*.75,0,0,x+l*.75,0,40*k); fl.addColorStop(0,on?"rgba(229,72,77,.45)":"rgba(59,130,246,.45)"); fl.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=fl; ctx.fillRect(x+l*.75-40*k,-40*k,80*k,80*k);
  } else {
    ctx.fillStyle=v.col; rr(x,y,l,w,3*k); ctx.fill();
    ctx.fillStyle="rgba(20,24,30,.55)"; rr(x+l*.2,y+1.2*k,l*.5,w-2.4*k,2*k); ctx.fill();
  }
  if(v.type!=="bike"){ctx.fillStyle="rgba(229,72,77,.85)";ctx.fillRect(x-.5*k,y+.8*k,1.4*k,1.6*k);ctx.fillRect(x-.5*k,y+w-2.4*k,1.4*k,1.6*k)}
  ctx.restore();
}
let aiView=true;
const LABEL={bike:"two-wheeler",car:"car",auto:"auto",bus:"bus",truck:"truck",amb:"ambulance"};
function drawVision(t){
  const zone=380*k;
  // camera field of view + scan line on each approach
  for(const r of ROADS){
    const st=stopS(r), near=st, far=st-zone;
    const pt=s=>{const v={s};place(r,v);return v};
    const a=pt(near), b=pt(far);
    const vert=(r==="N"||r==="S");
    const hw=L*1.05;
    ctx.save();
    const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y); g.addColorStop(0,"rgba(59,224,255,.10)"); g.addColorStop(1,"rgba(59,224,255,0)");
    ctx.fillStyle=g; ctx.beginPath();
    if(vert){ctx.moveTo(a.x-4*k,a.y);ctx.lineTo(b.x-hw,b.y);ctx.lineTo(b.x+hw,b.y);ctx.lineTo(a.x+4*k,a.y)}
    else{ctx.moveTo(a.x,a.y-4*k);ctx.lineTo(b.x,b.y-hw);ctx.lineTo(b.x,b.y+hw);ctx.lineTo(a.x,a.y+4*k)}
    ctx.fill();
    const ph=((t*0.45+ROADS.indexOf(r)*.25)%1), sc=pt(near-zone*ph);
    ctx.strokeStyle=`rgba(59,224,255,${.55*(1-ph)})`; ctx.lineWidth=1.5; ctx.beginPath();
    if(vert){ctx.moveTo(sc.x-hw*ph-4*k,sc.y);ctx.lineTo(sc.x+hw*ph+4*k,sc.y)} else {ctx.moveTo(sc.x,sc.y-hw*ph-4*k);ctx.lineTo(sc.x,sc.y+hw*ph+4*k)}
    ctx.stroke(); ctx.restore();
  }
  // detection boxes
  ctx.save(); ctx.font=`600 ${Math.max(9,9*k)}px Archivo, sans-serif`; ctx.textBaseline="bottom";
  for(const r of ROADS){
    const st=stopS(r);
    let idx=-1;
    for(const v of sim.veh[r]){
      if(v.passed || v.s<st-zone || v.s<10) continue;
      idx++;
      const vert=(r==="N"||r==="S"), bw=(vert?v.wid:v.len)+5*k, bh=(vert?v.len:v.wid)+5*k;
      const mx=v.x-Math.cos(v.a)*v.len/2, my=v.y-Math.sin(v.a)*v.len/2;
      const x=mx-bw/2, y=my-bh/2, c=Math.min(5*k,bw/2.5);
      const col=v.type==="amb"?"#FF6B6E":"#3BE0FF";
      ctx.strokeStyle=col; ctx.lineWidth=1.3; ctx.beginPath();
      ctx.moveTo(x,y+c);ctx.lineTo(x,y);ctx.lineTo(x+c,y); ctx.moveTo(x+bw-c,y);ctx.lineTo(x+bw,y);ctx.lineTo(x+bw,y+c);
      ctx.moveTo(x+bw,y+bh-c);ctx.lineTo(x+bw,y+bh);ctx.lineTo(x+bw-c,y+bh); ctx.moveTo(x+c,y+bh);ctx.lineTo(x,y+bh);ctx.lineTo(x,y+bh-c);
      ctx.stroke();
      if(v.type==="amb" || (idx%3===0 && (W>860 || v.type==="bus" || v.type==="truck"))){
        const txt=`${LABEL[v.type]} ${v.conf}%`, tw=ctx.measureText(txt).width+6;
        let lx=vert?x+bw+3:x, ly=vert?y+bh/2+5:((idx%6===0)?y-2:y+bh+12*Math.max(1,k));
        if(vert && r==="S"){lx=x-tw-3}
        ctx.fillStyle="rgba(17,20,24,.78)"; ctx.fillRect(lx,ly-11*Math.max(1,k),tw,12*Math.max(1,k));
        ctx.fillStyle=col; ctx.fillText(txt,lx+3,ly);
      }
    }
  }
  ctx.restore();
}
function draw(t){
  drawScene();
  if(aiView) drawVision(t);
  for(const r of ROADS) for(const v of sim.veh[r]) drawVeh(v,t);
  drawSignals();
}

/* panel */
const rowsEl=document.getElementById("rows"), statusEl=document.getElementById("status"), clk=document.getElementById("clk");
rowsEl.innerHTML=ROADS.map(r=>`<li><i class="lamp" id="l${r}"></i><span>${NAMES[r]}</span><span class="q" id="q${r}"></span><span class="gt" id="g${r}"></span></li>`).join("");
const ambBtn=document.getElementById("sendAmb");
function setStatus(){
  ambBtn.disabled=!!(sim.amb||sim.ambPending);
  if(sim.amb||sim.ambPending){
    const r=(sim.amb&&sim.amb.road)||sim.ambPending;
    statusEl.textContent=`Ambulance on the ${NAMES[r]} road. Clearing its queue now.`; statusEl.classList.add("amb");
  } else { statusEl.textContent="No ambulance right now. Green time follows the queues."; statusEl.classList.remove("amb"); }
}
let lastPanel=0;
function updatePanel(now){
  if(now-lastPanel<250) return; lastPanel=now;
  for(const r of ROADS){
    const q=queueOf(r).n, c=lampColor(r);
    document.getElementById("q"+r).textContent=q+(q===1?" vehicle":" vehicles");
    document.getElementById("g"+r).textContent=sim.greens[r]?sim.greens[r]+" s":"–";
    const lamp=document.getElementById("l"+r); lamp.className="lamp"+(c==="#22C55E"?" g":c==="#F2B705"?" a":"");
  }
  clk.textContent="Green time this cycle";
}
document.getElementById("sendAmb").addEventListener("click",()=>{
  if(sim.amb||sim.ambPending) return;
  let best="N",bq=-1; for(const r of ROADS){const q=queueOf(r).p; if(q>bq&&!canGo(r)){bq=q;best=r}}
  sim.ambPending=best; setStatus();
  if(sim.paused) togglePause();
});
const pauseBtn=document.getElementById("pause");
function togglePause(){sim.paused=!sim.paused; pauseBtn.textContent=sim.paused?"Play":"Pause"; pauseBtn.setAttribute("aria-pressed",sim.paused)}
pauseBtn.addEventListener("click",togglePause);
const aiBtn=document.getElementById("aiview");
aiBtn.addEventListener("click",()=>{aiView=!aiView; aiBtn.setAttribute("aria-pressed",aiView); if(sim.paused) draw(performance.now()/1000)});

// warm up
layout();
sim.dur=greenFor(0); sim.greens.N=sim.dur;
for(let i=0;i<900;i++){stepSpawn(1/30);stepSignal(1/30);stepVehicles(1/30)}
setStatus(); updatePanel(1e9);
let visible=true, last=performance.now();
new IntersectionObserver(e=>{visible=e[0].isIntersecting},{threshold:0}).observe(cv);
if(reduced){ togglePause(); }
function loop(now){
  const dt=Math.min(.05,(now-last)/1000); last=now;
  if(visible){
    if(!sim.paused){stepSpawn(dt);stepSignal(dt);stepVehicles(dt)}
    draw(now/1000); updatePanel(now);
  }
  requestAnimationFrame(loop);
}
draw(0);
requestAnimationFrame(loop);
let rz; addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{layout();draw(0)},120)});

/* ---------- ambulance demo ---------- */
const ac=document.getElementById("ambCanvas"), ax=ac.getContext("2d");
const qlen=document.getElementById("qlen"), qval=document.getElementById("qval"), ambRead=document.getElementById("ambRead");
const qTypes=Array.from({length:30},(_,i)=>["bike","car","auto","car","bike","bus","car","auto","bike","truck"][i%10]);
function drawAmb(){
  const r=ac.getBoundingClientRect(), d=Math.min(2,devicePixelRatio||1);
  ac.width=r.width*d; ac.height=r.height*d; ax.setTransform(d,0,0,d,0,0);
  const w=r.width,h=r.height, n=+qlen.value; qval.textContent=n;
  ax.fillStyle="#2A2E35"; ax.fillRect(0,h/2-34,w,68);
  ax.strokeStyle="rgba(238,236,230,.4)"; ax.setLineDash([12,12]); ax.lineWidth=2; ax.beginPath(); ax.moveTo(0,h/2); ax.lineTo(w-60,h/2); ax.stroke(); ax.setLineDash([]);
  const stopX=w-64;
  ax.fillStyle="rgba(238,236,230,.85)"; ax.fillRect(stopX,h/2,3,34);
  ax.fillStyle="#22C55E"; ax.beginPath(); ax.arc(w-30,h/2+50,7,0,7); ax.fill();
  // queue (left-hand lane = lower half)
  let x=stopX-4; const lane=h/2+17;
  for(let i=0;i<n;i++){
    const t=qTypes[i], len={bike:9,car:15,auto:12,bus:28,truck:24}[t], wd={bike:4,car:8,auto:8,bus:10,truck:10}[t];
    x-=len; if(x<10) break;
    ax.fillStyle={bike:"#8FA3C8",car:"#B9BEC5",auto:"#E6C229",bus:"#B8322F",truck:"#C76B1E"}[t];
    ax.beginPath(); ax.roundRect?ax.roundRect(x,lane-wd/2,len,wd,2):ax.rect(x,lane-wd/2,len,wd); ax.fill(); x-=4;
  }
  const qEnd=x;
  // ambulance far left
  const ambX=14;
  ax.fillStyle="#F4F3EF"; ax.fillRect(ambX,lane-5,20,10); ax.fillStyle="#E5484D"; ax.fillRect(ambX+8,lane-1.5,5,3); ax.fillRect(ambX+9,lane-4,3,8);
  // clearing-start marker: proportional to queue length (illustrative only)
  const span=stopX-60, frac=0.25+0.7*(n/30);
  const mx=Math.max(ambX+40, stopX - span*frac*1.0);
  ax.strokeStyle="#F2B705"; ax.lineWidth=2; ax.beginPath(); ax.moveTo(mx,h/2-44); ax.lineTo(mx,h/2+40); ax.stroke();
  ax.fillStyle="#F2B705"; ax.font="600 13px Archivo, sans-serif"; ax.textAlign="center";
  ax.fillText("Clearing starts when the ambulance is here", Math.min(Math.max(mx,140),w-140), h/2-52);
  ax.fillStyle="#A3AAB4"; ax.textAlign="right"; ax.fillText("Junction", w-6, h/2-44);
  ambRead.firstChild.nodeValue = n===0?"On arrival":n<8?"A little early":n<18?"Earlier":"Much earlier";
}
qlen.addEventListener("input",drawAmb); addEventListener("resize",drawAmb);
document.fonts && document.fonts.ready.then(drawAmb); drawAmb();

/* ---------- crossing demo ---------- */
const people=[["Standard",12],["Deaf",15],["Elderly",18],["Blind",20],["Guide dog",20],["Crutches",22],["Cognitive",24],["Wheelchair",25],["Walker",26]];
const chips=document.getElementById("chips"), walker=document.getElementById("walker"), zclock=document.getElementById("zclock"), std=document.getElementById("std"), crossText=document.getElementById("crossText");
chips.innerHTML=people.map(([n,s],i)=>`<button class="chip" type="button" data-i="${i}" aria-pressed="${i===7}">${n}<span>${s} s</span></button>`).join("");
let sel=7, anim=null;
function runCross(){
  const [name,secs]=people[sel];
  const zebra=walker.parentElement, track=zebra.clientWidth-50;
  std.style.left=(12+track*12/secs+13)+"px";
  std.style.display = secs===12?"none":"block";
  crossText.innerHTML = secs===12 ? `<b>Standard crossing:</b> 12 seconds for everyone.` : `<b>${name}:</b> the crossing stays open for ${secs} seconds, ${secs-12} more than standard.`;
  if(anim) cancelAnimationFrame(anim);
  if(reduced){walker.style.transform=`translateX(${track}px)`; zclock.textContent=secs+" s"; return}
  const scale=4, total=secs*1000/scale, t0=performance.now();
  const f=now=>{const p=Math.min(1,(now-t0)/total); walker.style.transform=`translateX(${p*track}px)`; zclock.textContent=Math.floor(p*secs)+" s"; if(p<1) anim=requestAnimationFrame(f)};
  anim=requestAnimationFrame(f);
}
chips.addEventListener("click",e=>{const b=e.target.closest(".chip"); if(!b)return; sel=+b.dataset.i; chips.querySelectorAll(".chip").forEach(c=>c.setAttribute("aria-pressed",c===b)); runCross()});
document.getElementById("replay").addEventListener("click",runCross);
new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){runCross();o.disconnect()}},{threshold:.4}).observe(walker.parentElement);

/* ---------- count-ups ---------- */
document.querySelectorAll("[data-count]").forEach(el=>{
  if(reduced) return;
  const n=+el.dataset.count, pre=el.dataset.pre||"", suf=el.dataset.suf||"";
  el.textContent=pre+"0"+suf;
  new IntersectionObserver((e,o)=>{ if(!e[0].isIntersecting) return; o.disconnect();
    const t0=performance.now(), d=1400;
    const f=now=>{const p=Math.min(1,(now-t0)/d), v=Math.round(n*(1-Math.pow(1-p,3))); el.textContent=pre+v+suf; if(p<1) requestAnimationFrame(f)};
    requestAnimationFrame(f);
  },{threshold:.6}).observe(el);
});

/* ---------- pipeline steps ---------- */
const pipe=document.getElementById("pipe"), stepEls=[...document.querySelectorAll("#steps2 li")];
let curStep=-1;
function setStep(n){
  if(n===curStep) return; curStep=n;
  pipe.setAttribute("class",[0,1,2,3].filter(i=>i<=n).map(i=>"s"+i).join(" "));
  stepEls.forEach((li,i)=>li.classList.toggle("on",i<=n));
}
const wideMQ=matchMedia("(min-width: 901px)");
if(window.gsap && window.ScrollTrigger && !reduced){
  gsap.registerPlugin(ScrollTrigger);
  // hero entrance: the one orchestrated moment
  gsap.from(".hero h1 .ln>span",{yPercent:110,duration:1.1,ease:"power4.out",stagger:.12,delay:.1});
  gsap.from(".hero .lede, .hero .ctas",{y:24,opacity:0,duration:.9,ease:"power3.out",stagger:.12,delay:.55});
  gsap.from(".panel",{x:30,opacity:0,duration:.9,ease:"power3.out",delay:.8});
  gsap.from(".hud i",{scale:1.6,opacity:0,duration:.8,ease:"power3.out",stagger:.08,delay:.9});
  ScrollTrigger.matchMedia({
    "(min-width: 901px)":()=>{
      setStep(0);
      const st=ScrollTrigger.create({trigger:"#howGrid",start:"top top+=80",end:"+=1800",pin:true,scrub:true,
        onUpdate:self=>setStep(Math.min(3,Math.floor(self.progress*4.2)))});
      return ()=>st.kill();
    },
    "(max-width: 900px)":()=>{ setStep(3); }
  });
} else {
  setStep(3);
}
})();
