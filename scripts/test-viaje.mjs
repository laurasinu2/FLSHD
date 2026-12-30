// Run from the project root with Node 24. No browser, accounts or real storage.
import fs from 'node:fs';
import assert from 'node:assert/strict';
globalThis.window={addEventListener(){}};
globalThis.document={querySelectorAll:()=>[],querySelector:()=>({addEventListener(){}}),addEventListener(){}};
const code=fs.readFileSync('src/app.js','utf8').replace(/^import .*cloud.js.*";/m,'').split('// Refresh memory colour')[0];
const tmp='src/.test-'+process.pid+'.mjs';
try {
 fs.writeFileSync(tmp,code+'\nexport {state,story,THEMES,CHECKPOINTS,voyage,renderHome,topicWords,checkpointAvailable,themeUnlocked,renderTopicIntro,drawAtlas};');
 const {state,story,THEMES,CHECKPOINTS,voyage,renderHome,topicWords,checkpointAvailable,themeUnlocked,renderTopicIntro,drawAtlas}=await import('../'+tmp);
 const ctx=new Proxy({},{get:()=>()=>{}});
 state.checkpoints={};
 state.progress.clear();
 assert.equal(THEMES.length,48);
 for(let i=0;i<48;i++){
  const t=THEMES[i],b=Math.floor(i/6),cp=CHECKPOINTS[b];
  assert.deepEqual(voyage(),{section:b,count:i});
  assert(themeUnlocked(t.id));
  const html=renderHome();
  assert(html.includes('data-depth="'+i+'"'));
  assert(html.includes('scene'+b+'.webp') && !html.includes('scene8.webp'));
  assert.equal(html.match(/data-topic=/g).length,6);
  assert(html.includes('data-art="boat" data-open="'+i+'"'));
  const canvases=Array.from(html.matchAll(/data-art="([^"]+)" data-open="([^"]+)"/g),([,art,open])=>({dataset:{art,open},getContext:()=>ctx}));
  drawAtlas({querySelectorAll:q=>q==='canvas[data-art]'?canvases:[]});
  state.topicId=t.id;
  assert(renderTopicIntro().includes(story[i].item));
  const key=topicWords(t.id)[0].id;
  state.progress.set(key,{islandBest:{stars:1}});
  assert.equal(voyage().count,i);
  state.progress.set(key,{islandBest:{stars:2}});
  assert.equal(voyage().count,i+1);
  assert.equal(checkpointAvailable(cp),i%6===5);
  if(i%6===5){
   if(i<47)assert(!themeUnlocked(THEMES[i+1].id));
   assert(!renderHome().includes('scene8.webp'));
   state.checkpoints[cp.id]=true;
  }
 }
 assert.deepEqual(voyage(),{section:8,count:48});
 assert(renderHome().includes("Una noche en seco"));
 assert(renderHome().includes('data-depth="49"'));
 assert(!renderHome().includes("data-topic="));
 for(let b=0;b<=8;b++)assert(fs.statSync('voyage/scene'+b+'.webp').size>1000);
 console.log('OK · 48 hitos, 8 cofres, llegada a A2 y 9 fondos');
}finally{fs.rmSync(tmp,{force:true})}
const {crossing}=await import('../src/atlas.js');
for(const width of [280,360,600]){
 for(const sign of [1,-1]){
  const nodes=[50,24,36,68,76,45,50].map((x,i)=>[width*(50+sign*(x-50))/100+(i===6?Math.min(104,width*.29):0),202*i+(i===6?32:56)]);
  for(let i=1;i<nodes.length;i++){
   const path=crossing(nodes[i-1],nodes[i],width);
   assert.deepEqual(path[0],nodes[i-1]);
   assert.deepEqual(path.at(-1),nodes[i]);
   assert(path.every(([x,y],j)=>x>=0&&x<=width&&(!j||y>=path[j-1][1])));
  }
 }
}
console.log("OK · 36 recorridos en ambas direcciones");
