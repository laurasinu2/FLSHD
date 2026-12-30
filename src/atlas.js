// Artwork uses a 160 x 120 logical canvas, scaled for high-density displays.
function paint(c){
 const g=c.getContext("2d");g.resetTransform();g.clearRect(0,0,c.width,c.height);g.scale(2,2);
 const oval=(x,y,w,h,color)=>{g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill()};
 const box=(x,y,w,h,r,color)=>{g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
 const poly=(color,...pts)=>{g.fillStyle=color;g.beginPath();for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();g.fill()};
 const gold="#ffb92c",light="#ffe983",dark="#78391f";
 oval(80,94,75,22,"#fff9");oval(80,95,71,19,"#38a4be55");
 if(c.dataset.art==="chest"){
  const open=c.dataset.open==="true";
  oval(80,99,58,11,"#326d8880");
  if(open){for(let i=0;i<14;i++){let a=i*Math.PI/7;poly("#ffe57088",80,59,80+78*Math.cos(a),59+57*Math.sin(a),80+73*Math.cos(a+.13),59+55*Math.sin(a+.13))}}
  box(26,open?9:24,108,52,19,dark);box(30,open?13:28,100,47,16,gold);
  box(36,open?19:33,88,40,12,open?dark:"#ce5734");
  if(!open)box(38,39,84,6,3,"#f28649");
  box(29,55,102,49,9,dark);box(33,59,94,40,6,"#ba482e");
  for(let y of [65,79,92])box(34,y,92,4,1,"#863822");
  if(open)for(let i=0;i<14;i++)oval(38+i*6,56-(i*13%11),8,6,i%2?light:gold);
  for(let x of [40,108]){box(x,open?60:29,12,open?38:70,3,gold);box(x+1,open?61:31,4,open?34:65,2,light);oval(x+6,87,2,2,dark)}
  box(25,55,110,11,4,dark);box(26,56,108,7,3,gold);box(28,56,104,3,1,light);
  box(65,49,30,31,7,dark);box(68,51,24,25,5,light);oval(80,61,5,5,dark);poly(dark,80,61,76,71,84,71);return;
 }
 const n=Number(c.dataset.open),kind=c.dataset.art;
 if(kind!=="boat"){
  const lock=kind==="lock";
  oval(80,65,46,46,lock?"#557c94":dark);
  oval(80,61,45,45,"white");
  oval(80,61,41,41,lock?"#b6d2d9":gold);
  oval(80,61,34,34,lock?"#dcebf1":light);
  if(!lock){
   g.font="42px sans-serif";g.textAlign="center";g.textBaseline="middle";
   g.fillText(kind,80,62);
  }
  return;
 }
 if(!n){
  g.clearRect(0,0,160,120);
  oval(80,76,45,20,"#fff");oval(80,76,40,16,"#1eb9bb");
  oval(80,76,32,12,"#eaffff");
  box(73,44,13,38,6,"#995334");box(69,32,22,28,10,"#ffc681");
  for(let i=0;i<4;i++)box(69+i*6,20+Math.abs(i-1)*3,5,21,3,"#ffc681");
  box(63,41,11,8,4,"#ffc681");
  return;
 }
 // Looking down on the craft, bow towards the next waypoint.
 g.clearRect(0,0,160,120);
 g.save();
 g.translate(80,58);
 g.rotate(-.16);
 const plank=(x,y,w,h)=>{
  box(x-1,y-1,w+2,h+2,3,"#542d22");
  box(x,y,w,h,2,"#b86430");box(x+1,y+1,w-3,h-4,2,"#ed9f4b");
  box(x+1,y+1,2,h-4,1,"#ffda82");
  box(x+w*.6,y+h*.32,1,h*.45,1,"#ba692d");
  for(const yy of [y+5,y+h-6])oval(x+w/2,yy,1.3,1.3,dark);
 };
 if(n<6){
  g.rotate(.95);
  if(n>=5)for(const y of [-27,13]){
   box(-30,y,60,21,6,dark);box(-29,y+2,58,16,6,"#d98032");
   for(const x of [-21,16])box(x,y,5,21,1,"#345579");
  }
  plank(n<3?-9:-19,-44,18,89);
  if(n>=3)plank(1,-41,18,86);
  if(n>=2)for(const y of [-30,24])for(let i=0;i<3;i++)
   box(n<3?-11:-21,y+3*i,n<3?22:42,2.7,1,"#fff0ab");
  if(n>=4)for(let j=-15;j<=15;j+=6){
   box(j,-15,1,30,0,"#773b28");box(-15,j,30,1,0,"#773b28");
  }
  g.restore();return;
 }
 function hull(color,scale){
  g.save();g.scale(scale,scale);g.fillStyle=color;
  g.beginPath();g.moveTo(-26,-46);g.lineTo(26,-46);
  g.bezierCurveTo(39,-7,34,32,0,55);
  g.bezierCurveTo(-34,32,-39,-7,-26,-46);g.fill();g.restore();
 }
 hull("#592d20",1);hull("#ffda83",.93);hull("#8e4829",.81);
 for(let i=-2;i<=2;i++)plank(i*9-4,-35,8,74-Math.abs(i)*10);
 if(n>=7)for(const dir of [-1,1]){
  g.save();g.scale(dir,1);g.translate(19,1);g.rotate(-.48);
  box(-9,-3,58,6,2,dark);box(-8,-2,56,3,1,light);
  box(37,-6,20,12,4,dark);box(38,-5,18,9,3,gold);g.restore();
 }
 if(n>=9){box(-25,-14,50,10,2,dark);box(-24,-14,48,7,2,"#ffbb57")}
 if(n>=10){oval(8,-25,10,9,dark);oval(8,-26,9,8,"#ffc567");oval(8,-26,6,5,"#98561c")}
 if(n>=15)box(-17,11,30,10,3,"#38a4ae");
 const mast=n>=21&&(n<36||n>=41);
 if(mast){oval(0,1,8,8,dark);oval(0,1,5,5,light)}
 if(mast&&n>=23){
  g.save();g.rotate(.26);
  if(n>=42)g.scale(.72,.76);
  box(-41,-2,82,5,2,dark);
  g.fillStyle="#fff6d5";g.beginPath();g.moveTo(-39,0);
  g.quadraticCurveTo(0,17,39,0);g.quadraticCurveTo(0,69,-39,0);g.fill();
  g.fillStyle="#e65a33";g.beginPath();g.moveTo(-28,6);
  g.quadraticCurveTo(0,38,28,6);g.quadraticCurveTo(0,52,-28,6);g.fill();
  poly("#fb593a",-2,1,-29,-10,-14,-12,-30,-21,2,-6);
  oval(0,0,4,4,dark);g.restore();
 }
 if(n>=31){oval(-12,-27,9,9,"#ffa72f99");oval(-12,-27,5,5,gold);oval(-12,-27,3,3,"#fffccc")}
 if(n>=18){
  g.translate(43,-31);g.rotate(.45);
  poly("#fff",0,1,-9,-5,-20,1,-10,-10,0,-5,10,-10,20,1,9,-5);
  oval(0,-2,4,9,"white");poly(gold,-2,6,0,11,2,6);
 }
 g.restore();
}
// The dots and the travelling marker use the same path, sampled by distance.
export function crossing([x,y],[u,v],width){
 const edge=Math.max(16,Math.min(width-16,x+Math.sign(u-x)*Math.min(width*.39,177)));
 const points=[[x,y]];
 for(let k=1;k<200;k++){
  const t=k/200,a=1-t;
  const px=x*a*a*a+3*a*t*edge+u*t*t*t;
  const py=y+(v-y)*t*t*(3-2*t);
  const [lastX,lastY]=points.at(-1);
  if(Math.hypot(px-lastX,py-lastY)>=6)points.push([px,py]);
 }
 points.push([u,v]);
 return points;
}

export function drawAtlas(root,advance=false){
 root.querySelectorAll("canvas[data-art]").forEach(paint);
 for(const zone of root.querySelectorAll(".sea")){
  const route=zone.querySelector("canvas.route"),g=route.getContext("2d");
  const width=zone.clientWidth,done=Number(zone.dataset.done);
  const points=[...zone.querySelectorAll(".isle,.treasure")].map((b,i)=>[
   parseFloat(b.style.left)*width/100+(i===6?Math.min(104,width*.29):0),b.offsetTop+(i===6?32:56)
  ]);
  const ship=zone.querySelector(".vessel");
  const travel=advance && ship && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [endX,endY]=points[done];
  if(ship){
   ship.getAnimations().forEach(a=>a.cancel());
   ship.style.left=endX+"px";
   ship.style.top=endY+"px";
  }
  route.width=width*2;
  route.height=zone.offsetHeight*2;
  g.scale(2,2);
  g.lineWidth=2;
  g.strokeStyle="#063854a8";
  const dot=([x,y],lit)=>{
   g.beginPath();g.arc(x,y,4,0,Math.PI*2);
   g.fillStyle=lit?"#ffd14a":"#fff";g.stroke();g.fill();
  };
  let path;
  for(let i=1;i<points.length;i++){
   const segment=crossing(points[i-1],points[i],width);
   if(i===done)path=segment;
   for(let j=2;j<segment.length-1;j+=2)dot(segment[j],i<done || i===done&&!travel);
  }
  if(!travel)continue;
  // Enter a newly unlocked stretch from above its first waypoint.
  if(!path)path=crossing([width*.16,-48],points[0],width);
  ship.classList.add("sailing");
  const animation=ship.animate(path.map(([x,y],j)=>{
   const [a,b]=path[Math.max(0,j-2)],[c,d]=path[Math.min(path.length-1,j+2)];
   const angle=Math.atan2(a-c,d-b)*Math.min(1,j/6,(path.length-1-j)/6);
   return {transform:'translate('+(x-endX)+'px,'+(y-endY)+'px) rotate('+angle+'rad)'};
  }),{duration:1550,delay:140,easing:"ease-in-out",fill:"backwards"});
  animation.onfinish=animation.oncancel=()=>ship.classList.remove("sailing");
  let next=2;
  function trail(){
   if(!ship.isConnected || animation.playState==="idle")return;
   const progress=animation.effect.getComputedTiming().progress??1;
   while(next<path.length-1 && next<=(path.length-1)*progress){
    if(done){
     const [x,y]=path[next];
     dot(path[next],true);
     const spray=document.createElement("i");
     spray.className="spray";
     spray.style.left=x+"px";
     spray.style.top=y+"px";
     zone.append(spray);
     spray.animate([{transform:"scale(.25)",opacity:.95},{transform:"scale(1.7)",opacity:0}],{duration:570}).onfinish=()=>spray.remove();
    }
    next+=2;
   }
   if(animation.playState!=="finished")requestAnimationFrame(trail);
  }
  requestAnimationFrame(trail);
 }
}
