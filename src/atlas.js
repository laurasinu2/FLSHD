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
  oval(80,76,45,20,"#fff");oval(80,76,40,16,"#1eb9bb");
  oval(80,76,32,12,"#eaffff");
  box(73,44,13,38,6,"#995334");box(69,32,22,28,10,"#ffc681");
  for(let i=0;i<4;i++)box(69+i*6,20+Math.abs(i-1)*3,5,21,3,"#ffc681");
  box(63,41,11,8,4,"#ffc681");
  return;
 }
 const mast=n>=21&&(n<36||n>=41);
 if(mast)box(76,8,6,79,3,dark);
 if(n>=23&&mast){
  poly("#fbf6d2",85,10,n>=42?121:144,64,85,59);
  poly("#f6ac40",85,48,n>=42?121:144,64,85,59);
  poly("#ed6740",78,6,51,13,78,19);
 }
 if(n>=5)for(const x of [39,98]){
  box(x,62,23,36,9,dark);box(x+2,63,19,31,8,"#e39b43");
  for(const y of [68,87])box(x,y,23,5,2,"#3d5267");
 }
 for(let i=0;i<(n>=3?2:1);i++){
  const y=76+i*11;
  box(21,y,119,13,4,dark);box(23,y+1,115,8,3,"#e69237");box(24,y+1,110,3,1,"#ffcf6a");
 }
 if(n>=2)for(let x of [36,41,114,119])box(x,74,4,n>=3?26:16,2,"#ffeab1");
 if(n>=6){
  poly(dark,9,65,150,65,124,99,37,99);
  poly("#bc612b",19,68,141,68,123,91,38,91);
  box(9,63,141,7,3,"#ffc35c");box(26,78,108,4,2,"#813e22");
 }
 if(n>=7){poly(dark,80,58,86,62,36,105,30,99);poly("#ffad36",57,77,65,85,36,110,22,101)}
 if(n>=18){
  oval(40,54,18,10,"white");oval(51,44,9,10,"white");oval(54,42,2,2,dark);
  poly(gold,58,43,69,47,58,49);poly("#7ea6c7",14,44,44,51,37,60);
 }
 if(n>=31){box(102,50,12,17,3,dark);box(104,53,8,10,2,light)}
}
export function drawAtlas(root){
 root.querySelectorAll("canvas[data-art]").forEach(paint);
 for(const zone of root.querySelectorAll(".sea")){
   const route=zone.querySelector("canvas.route"),g=route.getContext("2d");
   const width=zone.clientWidth;
   const points=[...zone.querySelectorAll(".isle,.treasure")].map(b=>[parseFloat(b.style.left)*width/100,b.offsetTop+69]);
   route.width=width*2;
   route.height=zone.offsetHeight*2;
   g.scale(2,2);
   for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[u,v]=points[i];
    const dir=u>x?1:-1;
    const edge=Math.max(15,Math.min(width-15,x+dir*Math.min(width*.39,177)));
    let lastX=x,lastY=y;
    for(let k=1;k<=140;k++){
      const t=k/140,a=1-t;
      const px=x*a*a*a+3*a*a*t*edge+3*a*t*t*edge+u*t*t*t;
      const py=y+(v-y)*t*t*(3-2*t);
      if(Math.hypot(px-lastX,py-lastY)<13)continue;
      lastX=px;lastY=py;
      g.beginPath();g.arc(px,py,3.2,0,Math.PI*2);
      g.fillStyle=i<=+zone.dataset.done?"#ffaf17":"#fff";g.fill();
    }
   }
 }
}
