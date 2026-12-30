// Orthographic ocean. Bake the seabed once, then move the surface independently.
const tau=2*Math.PI;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.max(0,Math.min(1,t));
function randomSeries(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
const random=randomSeries(821);
const grid=Float32Array.from({length:65536},random);
function noise(x,y){
 let i=Math.floor(x),j=Math.floor(y);
 const at=(a,b)=>grid[(a&255)+((b&255)<<8)];
 x-=i;y-=j;x*=x*(3-2*x);y*=y*(3-2*y);
 return mix(mix(at(i,j),at(i+1,j),x),mix(at(i,j+1),at(i+1,j+1),x),y);
}
function swell(x,y){
 let n=0,f=.55;
 for(let k=0;k<5;k++){
  n+=f*noise(x,y);
  [x,y]=[x*1.7+y*1.3,y*1.7-x*1.3];
  f*=.47;
 }
 return n;
}
const palette=[[4,24,66],[6,55,109],[8,95,149],[4,133,166],[4,162,177],[25,189,184],[103,213,196],[172,230,200],[234,232,181]];
function beach(x,w,h){
 return h*(.63+.14*(x/w-.5)+.055*Math.sin(x/w*7)+.035*(swell(x/120,6)-.5));
}
export function floorMap(ctx,w,h,level){
 const data=ctx.createImageData(w,h),pixels=data.data;
 const seed=level/19,shore=level===49;
 const edge=Array.from({length:w},(_,x)=>beach(x,w,h));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=(y*w+x)*4,u=x/95+seed,v=y/95+seed;
  const n=swell(u,v),r=swell(u*3+n,v*5+n);
  const inland=(y-edge[x])/h;
  const depth=shore?6.6+inland*6:1.04+5.25*level/48+(y/h-.5)*.84;
  const value=Math.max(0,Math.min(7.99,depth+(n-.5)*3.1+(r-.5)*1.25));
  const k=Math.floor(value),t=value-k;
  const grain=(noise(x*1.4,y*1.4)-.5)*7;
  const glint=clamp(1-Math.abs(r-.54)*20)*clamp((value-3)/3)*22;
  const wet=clamp(inland*9);
  const sand=[222+wet*32,184+wet*40,120+wet*44];
  for(let c=0;c<3;c++){
   const sea=mix(palette[k][c],palette[k+1][c],t)+glint;
   pixels[p+c]=grain+(shore?mix(sea,sand[c]+10*(n-.5),clamp(12*inland+1)):sea);
  }
  pixels[p+3]=255;
 }
 ctx.putImageData(data,0,0);
}
export function surface(g,w,h,level,time){
 const random=randomSeries(347),shore=level===49;
 const line=shore?beach:null;
 g.lineCap="round";
 // Broken crests and flashes of light, independent of the route.
 for(let i=0;i<w*h/1700;i++){
  const x=random()*w+Math.sin(time*.4+i)*9;
  const y=(random()*h+time*(4+i%3))%(h+50)-25;
  const phase=time*.75+i*7;
  const a=.5+.5*Math.sin(phase),len=6+random()*44;
  if(shore && y>line(x,w,h)-12)continue;
  g.strokeStyle=i%4?"#ceffff":"#06385b";
  g.globalAlpha=a*(i%9?.17:.48);
  g.lineWidth=i%9?1.35:2.1;
  g.beginPath();
  for(let j=0;j<=12;j++){
   const d=j/12*len;
   g.lineTo(x+d,y+Math.sin(d*.19+x+time)*1.4+Math.sin(x*.021)*d*.23);
  }
  g.stroke();
  if(i%9===0){g.fillStyle="#fff";g.fillRect(x+len+4,y,3,2)}
 }
 // A small school beneath the surface.
 if(level>8){
  g.fillStyle="#00314a";g.globalAlpha=.24;
  for(let i=0;i<8;i++){
   const x=(time*14+w*.24)%(w+180)-90+random()*95;
   const y=h*.35+Math.sin(time*.6+i)*4+random()*65;
   g.beginPath();g.ellipse(x,y,7,2.4,.1,0,tau);g.fill();
   g.beginPath();g.moveTo(x-5,y);g.lineTo(x-11,y-4+Math.sin(time*5+i)*2);
   g.lineTo(x-11,y+2+Math.sin(time*5+i)*2);g.fill();
  }
 }
 if(shore){
  for(let j=0;j<3;j++){
   const progress=(time*.15+j/3)%1;
   g.beginPath();
   for(let x=0;x<=w+3;x+=3){
    const y=line(x,w,h)+h*(progress*.19-.16)+4*Math.sin(x*.04+time)+noise(x*.17,time*.42)*6;
    g.lineTo(x,y);
   }
   for(const thickness of [23,9,3]){
    g.globalAlpha=Math.sin(progress*Math.PI)*(thickness===3?.95:.33);
    g.strokeStyle="#fff";g.lineWidth=thickness;g.stroke();
   }
  }
 }
 g.globalAlpha=1;
}
let stop;
export function mountOcean(root){
 stop?.();
 stop=undefined;
 const canvas=root.querySelector(".seascape");
 if(!canvas)return;
 const level=Number(canvas.dataset.depth),ctx=canvas.getContext("2d");
 const base=document.createElement("canvas");
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 let frame,last=-100,observer;
 function paint(ms){
  if(!canvas.isConnected){dispose();return}
  if(!motion.matches)frame=requestAnimationFrame(paint);
  if(ms-last<50)return;
  last=ms;
  ctx.drawImage(base,0,0,canvas.width,canvas.height);
  surface(ctx,canvas.width,canvas.height,level,ms/1000);
 }
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const scale=Math.min(1,380/Math.max(w,h));
  base.width=Math.max(1,Math.round(w*scale));base.height=Math.max(1,Math.round(h*scale));
  canvas.width=w;canvas.height=h;
  floorMap(base.getContext("2d"),base.width,base.height,level);
  cancelAnimationFrame(frame);last=-100;paint(0);
 }
 function dispose(){
  cancelAnimationFrame(frame);observer.disconnect();motion.removeEventListener("change",resize);
 }
 stop=dispose;
 observer=new ResizeObserver(resize);observer.observe(canvas);
 motion.addEventListener("change",resize);
}
