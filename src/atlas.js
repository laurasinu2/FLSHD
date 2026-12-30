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
 const n=+c.dataset.art;
 oval(80,87,64,23,"#b07644");oval(80,82,65,23,"#f7be59");oval(80,78,65,23,"#ffe7a1");
 oval(80,74,55,20,"#3d9b60");oval(80,70,55,19,["#88d742","#78d68b","#a6d745"][n%3]);
 const pine=(x,y,h)=>{box(x-3,y-17,6,19,2,dark);for(let i=0;i<3;i++){let a=h*(.34-.055*i),b=y-5-i*h*.22;poly(i===0?"#146c62":i===1?"#129067":"#30b676",x-a,b,x,b-h*.57,x+a,b)}};
 const palm=(x,y,d)=>{poly("#99522a",x-5,y,x+d-3,y-42,x+d+3,y-42,x+5,y);for(let i=0;i<4;i++){let k=i%2?-1:1,b=i<2?0:12;poly(i<2?"#137a53":"#19ad63",x+d,y-40,x+d+k*10,y-56+b,x+d+k*21,y-54+b,x+d+k*28,y-42+b,x+d+k*16,y-46+b)}oval(x+d,y-40,4,4,dark)};
 if(n%3===0){palm(48,72,6);palm(113,69,-4)}
 if(n%3===1){poly("#46779b",32,68,67,13,99,70);poly("#7198b6",67,13,63,69,99,70);poly("white",54,33,67,13,81,37,69,31,63,38);pine(110,75,55);pine(43,71,31)}
 if(n%3===2){pine(48,72,51);box(91,40,27,34,2,"#fff3c9");box(91,50,27,9,0,"#ec6045");box(89,29,31,13,3,"#234968");box(95,31,19,8,2,light);poly("#e95039",84,30,104,13,124,30);box(101,63,7,11,3,"#314963")}
 for(let x of [34,42,115,123]){oval(x,80-x%7,5,4,"#348655");oval(x-1,77-x%7,4,3,"#91dd32")}
 if(n%3===0){box(78,12,4,54,2,"#844025");poly("#ff5f41",82,12,107,18,82,28)}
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
