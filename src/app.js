import {mountOcean} from "./ocean.js?v=22";
import {story} from "./story.js";
import {picture} from "./photos.js";
import {drawAtlas} from "./atlas.js?v=22";
import {phraseFor} from "./phrases.js";
import { CURRENT_LEVEL, THEMES, WORDS, byTheme, themeById, wordById } from "./data.js";
import {
  saveAttempt, getAttempts, seedWords,
  defaultProgress,
  getAllProgress,
  getAllImages,
  saveProgress,
  saveWordImage,
  getMeta,
  setMeta,
  configureLocalAccount,
  importGuestData
} from "./db.js?v=23";
import { cloudConfigured, cloudReady, initializeCloud, signIn, signUp, resendSignup, signOut, synchronize, queueCloudSync } from "./cloud.js?v=23";
import {
  dateOnly, addDaysISO,
  errorsInLastDays,
  scheduleFailure,
  scheduleNewlyLearned,
  scheduleReviewSuccess,
  buildReviewQueue,
  reviewUrgency,
  summarizeLevel
} from "./srs.js";

const root = document.querySelector("#app");
const navButtons = [...document.querySelectorAll(".bottom-nav [data-tab]")];
const reviewBadge = document.querySelector("#reviewBadge");

const state = {
  tab: "learn",
  screen: "home",
  topicId: null,
  progress: new Map(),
  images: new Map(),
  storageAvailable: true,
  session: null,
  attempts: [],
  checkpoints: {},
  account: null,
  cloudStatus: "local",
  cloudError: "",
  accountBusy: false,
  booting: true
};

const BLOCK_SIZE = 6;
const checkpointCount = Math.ceil(THEMES.length / BLOCK_SIZE);
const CHECKPOINTS = Array.from({ length: checkpointCount }, (_, index) => {
  const number = index + 1;
  const isFinal = number === checkpointCount;
  return {
    id: `checkpoint-${number}`,
    after: Math.min(number * BLOCK_SIZE, THEMES.length),
    title: isFinal ? "Prueba final A1" : `Prueba de nivel ${number}`,
    icon: isFinal ? "🎓" : "🏁",
    questionCount: 12
  };
});

const PHASES = ["flashcard", "choice", "typing"];

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function progressFor(wordId) {
  return state.progress.get(wordId) || defaultProgress(wordId);
}

function checkpointById(id) {
  return CHECKPOINTS.find(checkpoint => checkpoint.id === id);
}

function checkpointPassed(id) {
  return Boolean(state.checkpoints[id]);
}

function themeIndex(themeId) {
  return THEMES.findIndex(theme => theme.id === themeId);
}

function blockIndexForTheme(themeId) {
  return Math.floor(themeIndex(themeId) / 6);
}


function resultFor(id){
 const words=topicWords(id);
 const saved=progressFor(words[0].id).islandBest;
 if(saved)return saved;
 const complete=words.every(w=>progressFor(w.id).mastered);
 return {stars:complete?3:0,score:null};
}
function starRow(stars){
 return '<span class="stars" aria-label="'+stars+' de 3 estrellas">'+[1,2,3].map(n=>'<i class="'+(n<=stars?'gold':'')+'">★</i>').join('')+'</span>';
}
function themeUnlocked(id){
 const i=themeIndex(id);
 if(i<0)return false;
 const block=Math.floor(i/6);
 if(checkpointPassed("checkpoint-"+(block+1)))return true;
 if(block && !checkpointPassed("checkpoint-"+block))return false;
 return i%6===0 || resultFor(THEMES[i-1].id).stars>=2;
}
function checkpointThemes(checkpoint) {
  const start = checkpoint.after - 6;
  return THEMES.slice(start, checkpoint.after);
}

function checkpointAvailable(checkpoint) {
  return !!checkpoint && (checkpointPassed(checkpoint.id) || checkpointThemes(checkpoint).every(t=>themeUnlocked(t.id)&&resultFor(t.id).stars>=2));
}
function fullGerman(word) {
  return `${word.article ? word.article + " " : ""}${word.german}`;
}

function wordExample(word) {
  if (word.example) return word.example;
  if (word.article) return `Das ist ${word.article} ${word.german}.`;
  return `${word.german}.`;
}

function wordExplanation(word, correct, context = "") {
  const gender = word.article === "der" ? "masculino" : word.article === "die" ? "femenino" : word.article === "das" ? "neutro" : null;
  const headline = correct ? "¡Correcto!" : "Respuesta incorrecta";
  const grammar = gender ? ` Es un sustantivo ${gender} y lleva <b>${word.article}</b>.` : "";
  const correction = correct
    ? `<b>${escapeHTML(fullGerman(word))}</b> significa «${escapeHTML(word.spanish)}».`
    : `La respuesta correcta es <b>${escapeHTML(fullGerman(word))}</b>, «${escapeHTML(word.spanish)}».`;
  return `<strong>${headline}</strong><span>${correction}${grammar}${context ? " " + context : ""}</span><span class="feedback-example">Ejemplo: <i>${escapeHTML(wordExample(word).match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] || wordExample(word))}</i></span>`;
}

function feedbackDock(buttonId, label = "Continuar") {
  const session = state.session;
  if (!session?.feedback) return "";
  return `
    <aside class="feedback-dock ${session.feedbackTone === "wrong" ? "wrong" : "correct"}" aria-live="polite">
      <div class="feedback-dock-inner">
        <div class="feedback-copy">${session.feedback}</div>
        <button class="btn primary" id="${buttonId}">${label}</button>
      </div>
    </aside>
  `;
}

function isActivityScreen() {
  return ["session", "review-session", "checkpoint-session"].includes(state.screen);
}

async function persist(progress) {
  state.progress.set(progress.wordId, progress);
  try {
    await saveProgress(progress);
  } catch (error) {
    state.storageAvailable = false;
    console.warn("FLSHD: progress persistence unavailable", error);
  }
}

function topicWords(topicId) {
  return byTheme(topicId);
}

function topicProgress(topicId) {
  const words = topicWords(topicId);
  if (!words.length) return 0;

  const points = words.reduce((sum, word) => {
    const p = progressFor(word.id);
    const step = p.mastered ? 3 : Math.min(3, p.bestLearningStep || 0);
    return sum + step;
  }, 0);

  return Math.round((points / (words.length * 3)) * 100);
}

function learnedCount() {
  return WORDS.filter(word => progressFor(word.id).mastered).length;
}

function dueWords() {
  const today=dateOnly();
  return [...WORDS.filter(w=>writingDue(progressFor(w.id),today)), ...buildReviewQueue(WORDS,state.progress,today)];
}
function writingDue(p,today=dateOnly()){
  return !p.mastered && p.pendingWriting && p.nextReviewAt<=today;
}
function deferWriting(p){
  return {...scheduleFailure(p),pendingWriting:true,nextReviewAt:addDaysISO(1)};
}
function learned(p){
  return scheduleNewlyLearned({...p,learningStep:3,bestLearningStep:3,pendingWriting:false});
}

function levelProgressMarkup() {
  const level=summarizeLevel(THEMES,WORDS,state.progress,CURRENT_LEVEL);
  level.completed=THEMES.filter(t=>t.level===CURRENT_LEVEL&&resultFor(t.id).stars>=2).length;
  level.percent=Math.floor(100*level.completed/level.total);
  const label={empty:"Aún sin palabras aprendidas",fresh:"Memoria fresca",aging:"Conviene repasar",urgent:"Repaso urgente"}[level.tone];
  return `
    <section class="level-progress ${level.tone}" aria-label="Progreso del nivel ${escapeHTML(level.level)}">
      <div class="level-progress-head">
        <span><b>Nivel ${escapeHTML(level.level)}</b> <span class="level-count">· ${level.completed}/${level.total} actividades</span></span>
        <b class="level-percent">${level.percent}%</b>
      </div>
      <div class="level-track" role="progressbar" aria-label="Actividades completadas del nivel ${escapeHTML(level.level)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${level.percent}" aria-valuetext="${level.completed} de ${level.total} actividades completadas">
        <div class="level-fill" style="width:${level.percent}%"></div>
      </div>
      <div class="level-memory"><span class="level-memory-dot"></span><span>${label}</span></div>
    </section>
  `;
}

function refreshLevelProgress() {
  const bar=document.querySelector("#levelProgressSlot");
  if(bar) bar.innerHTML=levelProgressMarkup();
}

function renderTopbar() {
  return `
    <header class="topbar">
      <div class="brand">FL<span>SH</span>D 🇩🇪</div>
      <div class="top-stats">
        <span class="stat-pill">⭐ ${learnedCount()} / ${WORDS.length}</span>
        <span class="stat-pill">🧠 ${dueWords().length} por repasar</span>
        <button type="button" id="openAccount" class="account-button" aria-label="Cuenta" title="Cuenta y sincronización">👤 <span id="cloudIndicator">${state.account ? (state.cloudStatus==="synced"?"✓":"…") : ""}</span></button>
      </div>
    </header>
  `;
}

function syncNav() {
  for (const button of navButtons) {
    button.classList.toggle("active", button.dataset.tab === state.tab);
  }

  const due = dueWords().length;
  reviewBadge.textContent = String(due);
  reviewBadge.classList.toggle("hidden", due === 0);
}

// Use the actually visible viewport, including Safari's changing browser chrome
// and the on-screen keyboard, rather than the layout viewport.
function syncActivityViewport() {
  if (!isActivityScreen()) return;
  const viewport = window.visualViewport;
  const height = Math.floor(viewport?.height || window.innerHeight);
  const width = Math.floor(viewport?.width || window.innerWidth);
  root.style.setProperty("--activity-height", height + "px");
  root.style.setProperty("--activity-width", width + "px");
  root.style.setProperty("--activity-top", (viewport?.offsetTop || 0) + "px");
  root.style.setProperty("--activity-left", (viewport?.offsetLeft || 0) + "px");
  root.classList.toggle("short-activity", height < 560);
  root.classList.toggle("tiny-activity", height < 380);
  root.classList.toggle("typing-activity", Boolean(root.querySelector(".answer-input:not(:disabled)")));
}

function layoutActivity() {
  const active = isActivityScreen();
  document.documentElement.classList.toggle("activity-mode", active);
  if (!active) return;
  const screen = root.querySelector(".activity-screen");
  if (!screen) return;
  // Place actions and feedback in the actual bottom row, not relative to a
  // potentially larger browser viewport. Keep their event IDs unchanged.
  const dock = screen.querySelector(".feedback-dock, .activity-actions");
  if (dock && dock.parentElement !== screen) screen.appendChild(dock);
  syncActivityViewport();
}

window.addEventListener("resize", syncActivityViewport);
window.visualViewport?.addEventListener("resize", syncActivityViewport);
window.visualViewport?.addEventListener("scroll", syncActivityViewport);

function render() {
  syncNav();
  document.body.classList.toggle("activity-mode", isActivityScreen());

  let content = "";
  if (state.screen === "account") content = renderAccount();
  else if (state.screen === "topic") content = renderTopicIntro();
  else if (state.screen === "session") content = renderLearningSession();
  else if (state.screen === "review-session") content = renderReviewSession();
  else if (state.screen === "checkpoint-session") content = renderCheckpointSession();
  else if (state.tab === "learn") content = renderHome();
  else if (state.tab === "review") content = renderReviewPage();
  else content = renderProgressPage();

  const showLevel=state.screen==="home" && state.tab==="learn";
  const header=isActivityScreen() ? "" : showLevel
    ? `<div class="learning-header">${renderTopbar()}<div id="levelProgressSlot">${levelProgressMarkup()}</div></div>`
    : renderTopbar();
  clearTip();
  root.innerHTML = header + content;
  mountOcean(root);
  if(showLevel)mountAtlas();else if(root.querySelector(".loot"))drawAtlas(root);
  layoutActivity();
  bind();
}


const zoneNames=["A la deriva","El bote","La pesca","A toda vela","La boya","Las balizas","La tormenta","Las rompientes","El valle de las brasas"];
const symbols="🪵 🪢 🪵 🕸️ 🛢️ 🛶 🏓 🪣 🪑 🧺 🔪 🧵 🪝 🐟 🟫 💧 🍶 🐦 🪵 🪚 ⚒️ 🪡 ⛵ 🪢 ⚓ 🛶 🌬️ ⭕ 🔑 🫗 🏮 🗺️ 🧭 ⏳ 📔 🌊 🔪 ⚓ 🪵 🪢 🛠️ ⛵ 🛶 ⚖️ 🌊 🪨 🌊 👣".split(" ");
let destination=null;
function art(name,open=false){
 return '<canvas width="320" height="240" aria-hidden="true" data-art="'+name+'" data-open="'+open+'"></canvas>';
}
function voyage(){
 const first=CHECKPOINTS.findIndex(c=>!checkpointPassed(c.id));
 const section=first<0?8:first;
 let count=section*6;
 while(count<48 && count<section*6+6 && resultFor(THEMES[count].id).stars>=2) count++;
 return {section,count};
}
function reward(i){
 const h=story[i];
 return `<div class="prize"><span aria-hidden="true">${symbols[i]}</span><div><strong>${escapeHTML(h.item)}</strong><br>${escapeHTML(h.use)}.</div></div>`;
}
function chapter(i){
 const h=story.slice(0,i+1).reverse().find(x=>x.scene);
 return `<h3>${escapeHTML(h.chapter)}</h3><p>${escapeHTML(h.scene)}</p>`;
}
function renderHome(){
 const {section,count}=voyage();
 const b=Math.min(section,destination?.block??section);
 const cp=CHECKPOINTS[b],land=b===8,passed=!land&&checkpointPassed(cp.id);
 const end=Math.min(count,b*6+6),i=land?48:Math.min(end,b*6+5);
 const ready=!land&&checkpointAvailable(cp);
 const header=`<canvas class="seascape" data-depth="${land?49:end}" aria-hidden="true"></canvas><div class="panorama">
 <div><small>LAS TRES OLAS · ${land?'A2':'A1 · TRAMO '+(b+1)+' / 8'}</small>
 <h2>${zoneNames[b]}</h2></div></div>
 <details class="journal">
 <summary title="Bitácora" aria-label="Bitácora, ${count} de 48 hitos">
 <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/><path d="M16 5v7l2-2 2 2V5"/></svg>
 <span>Bitácora</span><b>${count}/48</b><i aria-hidden="true">×</i>
 </summary>
 <div class="logbook">
 <nav aria-label="Tramos del viaje">
 <button data-leg="${b-1}" aria-label="Tramo anterior" ${b?'':'disabled'}>‹</button>
 <details><summary>Recompensas · ${count}</summary>
 <div><img class="log-illustration" loading="lazy" src="./voyage/scene${b}.webp" alt="">${count?story.slice(0,count).map((h,k)=>(h.scene?chapter(k):'')+reward(k)).join(""):"Tu viaje empieza en el agua. Consigue dos estrellas para recuperar la primera tabla."}</div></details>
 <button data-leg="${b+1}" aria-label="Tramo siguiente" ${b<section?'':'disabled'}>›</button>
 </nav>
 <details class="tale" open><summary>${escapeHTML(story[i].chapter)}</summary>
 <p>${escapeHTML(story.slice(0,i+1).reverse().find(x=>x.scene).scene)}</p></details>
 ${land?'<strong>A1 completado · Las actividades de A2 llegarán más adelante.</strong>':
 end>b*6?reward(end-1):''}
 ${b<section?'<button class="btn secondary" data-leg="'+section+'">Volver a mi viaje</button>':land?'':'<button id="sail">Ir al siguiente reto ↓</button>'}
 </div></details>`;
 return `<section class="atlas leg-${b}" aria-label="Las Tres Olas"><section class="zone">${header}
 ${land?`<div class="vessel beached" aria-hidden="true">${art('boat',48)}</div>`:`<div class="sea" data-done="${end-b*6}"><canvas class="route" width="600" aria-hidden="true"></canvas>
 ${passed?'':`<div class="vessel" aria-hidden="true">${art('boat',end)}</div>`}
 ${checkpointThemes(cp).map((t,k)=>{
    const r=resultFor(t.id),open=themeUnlocked(t.id),j=b*6+k,won=j<end;
    const pos=[50,24,36,68,76,45][k];
    return `<button class="isle ${open?won?'won':'ready':'sealed'}" style="left:${b%2?100-pos:pos}%;top:${k*202}px" data-topic="${t.id}" aria-label="Nivel ${j+1}. ${escapeHTML(t.name)}. ${escapeHTML(story[j].item)}. ${open?r.stars+' estrellas':'Bloqueado'}">
     <span class="land">${open&&!won?'':art(won?symbols[j]:'lock',j)}<b>${j+1}</b><i class="padlock"></i></span>
     <span class="isle-label">${escapeHTML(t.name.replace(" · Parte "," · "))}<small>${escapeHTML(story[j].item)}</small>${starRow(r.stars)}</span></button>`;
   }).join("")}
   <button class="treasure ${passed?'won':ready?'ready':'sealed'}" style="left:50%;top:1212px" data-checkpoint="${cp.id}" ${ready?'':'disabled'}>
    <span class="land">${art("chest",passed)}<i class="padlock"></i></span>
    <strong>${b===7?"Prueba final A1":"Prueba final · Tramo "+(b+1)}</strong>
    <small>${passed?"Cofre abierto":ready?"12 aciertos sin fallos":"Consigue 2 ★ en cada nivel"}</small></button>
   </div>`}</section></section>`+(state.storageAvailable?'':'<p>No se puede guardar el progreso en este navegador.</p>');
}
let mapWidth=0;
window.addEventListener("resize",()=>{
 const sea=root.querySelector(".sea");
 if(sea && sea.clientWidth!==mapWidth){mapWidth=sea.clientWidth;drawAtlas(root);}
});
function mountAtlas(){
 mapWidth=root.querySelector(".sea")?.clientWidth||0;
 const target=destination;
 drawAtlas(root,!!target?.unlock);
 destination=null;
 const el=target?.selector?root.querySelector(target.selector):null;
 if(!el || (el.offsetTop===0 && target.unlock)) window.scrollTo(0,0);
 if(!el)return;
 if(target?.unlock){el.classList.add("unlock");el.closest(".zone").classList.add("arrive");}
 if(target.unlock && el.offsetTop){
  // Frame both ends of the crossing between the sticky toolbar and bottom navigation.
  const top=root.querySelector(".learning-header").offsetHeight+12;
  const bottom=window.innerHeight-document.querySelector(".bottom-nav").offsetHeight;
  const midpoint=el.getBoundingClientRect().top+window.scrollY-32;
  window.scrollTo({top:midpoint-(top+bottom)/2,behavior:"instant"});
 }else if(!target.unlock) el.scrollIntoView({block:"center",behavior:"instant"});
}
function returnToMap(selector,unlock=false){
 const block=CHECKPOINTS.findIndex(c=>chestSelector(c.id)===selector||checkpointThemes(c).some(t=>islandSelector(t.id)===selector));
 destination={selector,unlock,block:block<0?undefined:block};
 navigateTab("learn");
}
function islandSelector(id){return '[data-topic="'+id+'"]'}
function chestSelector(id){return '[data-checkpoint="'+id+'"]'}
function renderTopicIntro() {
  const theme = themeById(state.topicId);
  const words = topicWords(theme.id);
  const mastered = words.filter(word => progressFor(word.id).mastered).length;
  const best=resultFor(theme.id);
  const available=words.some(w=>canStudy(progressFor(w.id)));
  const photos = words.filter(word => state.images.has(word.id)).length;
  const unlocked = themeUnlocked(theme.id);

  if (!unlocked) {
    return `
      <section class="page-head">
        <button class="back-btn" id="backHome" aria-label="Volver">←</button>
        <div>
          <h1>🔒 ${theme.icon} ${escapeHTML(theme.name)}</h1>
          <p>Este nivel todavía está bloqueado.</p>
        </div>
      </section>

      <div class="review-card locked-topic-card">
        <h2>Puedes mirar el vocabulario</h2>
        <p class="muted small">${themeIndex(theme.id)%6===0?"Abre el cofre de el tramo anterior.":"Consigue al menos 2 estrellas en el nivel anterior."}</p>
      </div>

      <div class="vocab-list">
        ${words.map(word => `
          <div class="vocab-row">
            <span class="vocab-icon">${word.icon}</span>
            <div>
              <b>${escapeHTML(fullGerman(word))}</b>
              ${word.plural ? `<small>Plural: ${escapeHTML(word.plural)}</small>` : ""}
              <small>${escapeHTML(word.spanish)}</small>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  return `
    <section class="page-head">
      <button class="back-btn" id="backHome" aria-label="Volver">←</button>
      <div>
        <h1>${theme.icon} ${escapeHTML(theme.name)}</h1>
        <p>${escapeHTML(theme.description)}</p>
      </div>
    </section>

    <div class="review-card">
      <small>NIVEL ${themeIndex(theme.id)+1} · ${best.stars>=2?"CONSEGUIDO":"OBJETIVO"}</small>
      ${story[themeIndex(theme.id)].scene?chapter(themeIndex(theme.id)):''}
      ${reward(themeIndex(theme.id))}
      <h2>${mastered} de ${words.length} dominadas</h2>${starRow(best.stars)} ${best.score!=null?"Mejor nota · "+best.score+"/10":""}<p>Con 2 estrellas desbloqueas el siguiente paso.</p>
      <p class="muted small">Tienes ${photos} fotos personales asociadas a este tema.</p>
      <div class="master-bar"><div style="width:${topicProgress(theme.id)}%"></div></div>
    </div>

    <div class="review-card">
      <h2>${mastered===words.length ? "Tema dominado" : available ? "De cinco en cinco" : "Por hoy has terminado"}</h2>
      <p class="muted small">${mastered===words.length ? "Encontrarás las palabras en Repasar cuando toque." : available ? "Descubre cinco palabras y reconócelas en preguntas cortas. Mientras aprendes las siguientes, escribirás las anteriores. Al final habrá como máximo una ronda de refuerzo." : "Las que te costaron volverán mañana en Repasar."}</p>
      ${available ? '<button class="btn primary" id="startTopic">Empezar este tema</button>' : '<button class="btn primary" id="openReview">Ir a Repasar</button>'}
      ${best.score!=null||mastered===words.length?'<button class="btn secondary" id="replay">Mejorar mi nota</button>':''}
    </div>
  `;
}
function canStudy(p){
  return !p.mastered && (!p.pendingWriting || writingDue(p));
}

// Each word gets one task per skill. Insert delayed writing into the next batch.
function lessonPlan(words,replay=false){
  const tasks=[];
  let previous=[];
  const fresh=replay?words:words.filter(w=>!progressFor(w.id).pendingWriting);
  const due=replay?[]:words.filter(w=>progressFor(w.id).pendingWriting);
  for(let i=0;i<fresh.length;i+=5){
    const group=fresh.slice(i,i+5);
    const batch=i/5+1;
    const steps=["flashcard","choice"].flatMap(phase=>group.map((w,k)=>({id:w.id,phase,batch,k})));
    const slots=steps.length+previous.length;
    let j=0;
    for(let n=0;n<slots;n++){
      if(j<previous.length && n===Math.floor((j+1)*slots/(previous.length+1))){
        tasks.push(previous[j++]);
      }else if(steps.length) tasks.push(steps.shift());
      else tasks.push(previous[j++]);
    }
    previous=group.map(w=>({id:w.id,phase:"typing",batch}));
  }
  tasks.push(...previous);
  for(const w of due) tasks.push({id:w.id,phase:"typing",due:true});
  return tasks;
}


function startTopic(topicId,replay=false){
  if(!themeUnlocked(topicId))return;
  state.topicId=topicId;
  const words=topicWords(topicId);
  const tasks=lessonPlan(replay?words:words.filter(w=>canStudy(progressFor(w.id))),replay);
  if(!tasks.length)return;
  state.session={type:"learning",topicId,tasks,index:0,phase:tasks[0].phase,misses:[],retry:false,replay,
    prior:resultFor(topicId),errors:new Map(),unrecognized:new Set(),written:new Set()};
  state.screen="session";
  render();
}
function markError(kind){
 const s=state.session,id=sessionWord().id;
 s.errors.set(id,(s.errors.get(id)||0)+1);
 if(kind==="choice")s.unrecognized.add(id);
}
function grade(s){
 const words=topicWords(s.topicId);
 let missing=0,penalty=0;
 for(const w of words){
   const ok=s.written.has(w.id)||(!s.replay&&progressFor(w.id).mastered);
   if(!ok)missing++;
   penalty+=ok?Math.min(.8,(s.errors.get(w.id)||0)*.35):1;
 }
 const n=words.length;
 const stars=missing>n/2?0:missing>n/4?1:missing||s.unrecognized.size?2:3;
 return {stars,score:Math.max(0,Math.floor(100*(n-penalty)/n+1e-8)/10),missing};
}
async function logResult(s){
 if(s.logged)return;
 s.logged=true;
 const test=Boolean(s.checkpointId),passed=test?s.result==="passed":s.result.stars>=2;
 const row={
  attempt_id:crypto.randomUUID(),stage:CURRENT_LEVEL,activity:test?"checkpoint":"lesson",
  activity_id:String(test?s.checkpointId:s.topicId),completed_at:new Date().toISOString(),
  score:test?(passed?10:Math.floor(s.index*100/s.queue.length)/10):s.result.score,
  stars:test?null:s.result.stars,passed,
  mistakes:test?(passed?0:1):[...s.errors.values()].reduce((a,b)=>a+b,0)
 };
 state.attempts=[row,...state.attempts].slice(0,50);
 try{await saveAttempt(row)}catch{state.storageAvailable=false}
}
async function finishIsland(s){
 const r=s.result=grade(s),best=s.prior;
 const first=topicWords(s.topicId)[0];
 const p=progressFor(first.id);
 const improved=r.stars>best.stars || (r.stars===best.stars&&r.score>(best.score??-1));
 await persist({...p,islandBest:improved?r:best,islandLast:r});
 await logResult(s);
}
function stageMarkup(activePhase) {
  return `
    <div class="stage-strip">
      ${PHASES.map((phase, index) => {
        const phaseIndex = PHASES.indexOf(activePhase);
        const cls = index === phaseIndex ? "active" : "";
        const labels = ["🃏 Tarjetas", "🎯 Reconocer", "✍️ Escribir"];
        return `<div class="stage-chip ${cls}">${labels[index]}</div>`;
      }).join("")}
    </div>
  `;
}

function sessionWord() {
  return wordById(state.session.tasks[state.session.index].id);
}

function sessionProgressPercent() {
  const session = state.session;
  if (!session?.tasks.length) return 100;
  return Math.round((session.index / session.tasks.length) * 100);
}

function hasWordPhoto(word) {
  const personal=state.images.get(word.id);
  return Boolean(personal?.dataUrl && !personal.useDefault);
}
function textCue(word, withHint = true) {
  const hint = withHint && word.visualHint
    ? `<span class="cue-icon" aria-hidden="true">${escapeHTML(word.visualHint)}</span>` : "";
  return `<div class="word-cue">${hint}<div class="cue-text">${escapeHTML(word.spanish)}</div></div>`;
}
function photoMarkup(word, className="word-photo") {
 if(hasWordPhoto(word)){
   return `<img class="${className} own-photo" src="${escapeHTML(state.images.get(word.id).dataUrl)}" alt="Foto personal">`;
 }
 const photo=picture(word.id);
 if(!photo)return "";
 return `<div class="${className} generated-photo" role="img" aria-label="Imagen de apoyo">
  <span><img draggable="false" alt="" decoding="async" src="${photo.src}" style="left:-${photo.column*100}%;top:-${photo.row*100}%"></span>
 </div>`;
}
function imageMarkup(word,className="word-photo"){
 const photo=photoMarkup(word,className);
 if(!photo)return textCue(word);
 // Keep a Spanish cue with all generated scenes, including abstract words.
 return photo+(isPhotoQuestion(word)?"":textCue(word,false));
}
function isPhotoQuestion(word){
 return word.visualType==="photo" && hasWordPhoto(word);
}
function photoControls(word){
 const own=hasWordPhoto(word),saved=state.images.get(word.id)?.dataUrl;
 return `<div class="photo-controls">
  <label class="upload-label">📷 ${own?"Cambiar mi foto":"Hacer mi foto"}
    <input id="photoInput" type="file" accept="image/*" capture="environment">
  </label>
  ${saved?`<button type="button" class="photo-switch" id="switchPhoto">${own?"Usar la generada":"Usar mi foto"}</button>`:""}
  </div>`;
}
function handleBrokenPhoto(e){
 const img=e.target;
 if(!img.matches?.(".generated-photo img,.own-photo"))return;
 const photo=img.closest(".generated-photo")||img;
 if(!photo.parentElement.querySelector(".word-cue,.translation")){
   const id=state.session?.tasks?.[state.session.index]?.id || state.session?.queue?.[state.session.index];
   const word=wordById(id);
   if(word)photo.insertAdjacentHTML("afterend",textCue(word));
 }
 photo.remove();
}
root.addEventListener("error",handleBrokenPhoto,true);

function germanPromptTitle(word, typing=false) {
  return isPhotoQuestion(word)
    ? (typing ? "Escribe el nombre en alemán" : "¿Cómo se llama esto en alemán?")
    : (typing ? "Escribe en alemán" : "¿Cómo se dice en alemán?");
}

function articleMarkup(word) {
  if (!word.article) return "";
  return `
    <button type="button" class="article-dot ${word.article}" id="articleDot" aria-label="Revelar artículo"></button>
    ${state.session.articleRevealed ? `<span class="article-reveal">${word.article}</span>` : ""}
  `;
}

function renderLearningSession() {
  const session = state.session;
  const theme = themeById(session.topicId);

  if (session.phase === "complete") {
    const r=session.result;
    const words=topicWords(session.topicId);
    const pending=words.filter(w=>!progressFor(w.id).mastered).length;
    return `
      <section class="activity-screen activity-complete">
        <div class="celebrate">
          ${starRow(r.stars)}
          <h2>${r.score.toFixed(1).replace(".",",")} / 10</h2>
          <p>${words.length-r.missing} de ${words.length} escritas correctamente · ${[...session.errors.values()].reduce((a,b)=>a+b,0)} fallos</p>
          <p>${r.stars>=2?"¡Nivel superado!":session.prior.stars>=2?"Conservas tus estrellas anteriores.":"Necesitas 2 estrellas para avanzar."}</p>
          ${r.stars>=2?reward(themeIndex(session.topicId)):''}
          ${pending?'<p>' +pending+' pendientes para Repasar.</p>':''}
          ${r.stars<3?'<button class="btn secondary" id="replay">Mejorar mi nota</button>':''}
          <button class="btn primary" id="finishTopic">Volver al camino</button>
        </div>
      </section>
    `;
  }

  const word = sessionWord();
  const task=session.tasks[session.index];
  const subtitle=session.retry?"Último refuerzo":task.due?"Escritura pendiente":(task.phase==="typing"?"Escribe · tanda ":"Tanda ")+task.batch;
  const count = `${session.index+1} / ${session.tasks.length}`;

  let body = "";
  if (session.phase === "flashcard") body = renderFlashcard(word);
  if (session.phase === "choice") body = renderChoiceQuestion(word);
  if (session.phase === "typing") body = renderTypingQuestion(word);

  return `
    <section class="activity-screen">
      <header class="activity-header">
        <button class="back-btn" id="leaveSession">←</button>
        <div class="activity-title"><b>${theme.icon} ${escapeHTML(theme.name)}</b><small>${subtitle}</small></div>
        <span class="activity-count">${count}</span>
      </header>
      ${stageMarkup(session.phase)}
      <div class="session-progress"><div style="width:${sessionProgressPercent()}%"></div></div>
      <main class="activity-main">
        ${body}
      </main>
    </section>
  `;
}
function renderFlashcard(word) {
  const revealed = state.session.revealed;
  if(state.session.answered)return `<section class="question-card compact-question"><h2>${escapeHTML(fullGerman(word))}</h2>${imageMarkup(word)}</section>${feedbackDock("continueQuestion")}`;

  return `
    <article class="study-card" id="studyCard">
      <span class="swipe-hint known" id="knownHint">ME LA SÉ ✓</span>
      <span class="swipe-hint unknown" id="unknownHint">NO LA SABÍA</span>

      ${imageMarkup(word)}
      ${photoControls(word)}
      <div class="flip-copy">${revealed ? "Toca la tarjeta para ocultar" : "Toca la tarjeta para revelar la palabra"}</div>
      <div class="answer-word">
        ${articleMarkup(word)}
        ${revealed ? escapeHTML(word.german) : "••••••"}
      </div>
      ${revealed && word.plural ? `<div class="small muted">Plural: ${escapeHTML(word.plural)}</div>` : ""}
      ${isPhotoQuestion(word) ? `<p class="translation">${escapeHTML(word.spanish)}</p>` : ""}
    </article>

    <div class="activity-actions split">
      <button class="btn danger" id="didntKnow">← No la sabía</button>
      <button class="btn primary" id="knewIt">Me la sé →</button>
    </div>
  `;
}
function optionCandidates(word) {
  const pool=[word];
  const seen=new Set([word.spanish.toLowerCase(),word.german.toLowerCase()]);
  const batch=state.session.tasks?.[state.session.index]?.batch;
  const familiar=new Set(state.session.tasks?.filter(t=>t.batch===batch).map(t=>t.id));
  for(const list of [topicWords(word.themeId).filter(w=>familiar.has(w.id)),topicWords(word.themeId),WORDS]){
    for(const w of [...list].sort(()=>Math.random()-.5)){
      if(seen.has(w.spanish.toLowerCase())||seen.has(w.german.toLowerCase()))continue;
      pool.push(w);
      seen.add(w.spanish.toLowerCase());
      seen.add(w.german.toLowerCase());
      if(pool.length===4)return pool.sort(()=>Math.random()-.5);
    }
  }
  return pool;
}
function phraseMarkup(e,answered){
 let index=-1;
 return e.de.replace(/\p{L}+/gu,token=>{
   index++;
   if(!answered&&index===e.index)return '<span class="blank">____</span>';
   return `<button type="button" class="gloss" data-gloss="${escapeHTML(e.gloss[index])}">${escapeHTML(token)}</button>`;
 });
}
function clearTip(){
 document.querySelectorAll(".gloss[aria-describedby]").forEach(b=>b.removeAttribute("aria-describedby"));
 document.getElementById("word-tip")?.remove();
}
document.addEventListener("click",event=>{
 const journal=root.querySelector(".journal[open]");
 if(journal&&!journal.contains(event.target))journal.open=false;
 const b=event.target.closest(".gloss");
 const close=b?.hasAttribute("aria-describedby");
 clearTip();
 if(!b||close)return;
 const tip=document.createElement("span");
 tip.id="word-tip";tip.role="tooltip";tip.textContent=b.dataset.gloss;
 b.setAttribute("aria-describedby",tip.id);
 document.body.append(tip);
 const r=b.getBoundingClientRect();
 tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left+(r.width-tip.offsetWidth)/2))+"px";
 tip.style.top=(r.top>tip.offsetHeight+12?r.top-tip.offsetHeight-6:r.bottom+6)+"px";
});
document.addEventListener("keydown",e=>{
 if(e.key!=="Escape")return;
 clearTip();
 const journal=root.querySelector(".journal[open]");
 if(journal){journal.open=false;journal.querySelector("summary").focus({preventScroll:true})}
});
window.addEventListener("scroll",clearTip,true);
window.addEventListener("resize",clearTip);
function prepareChoiceQuestion(word) {
  const session = state.session;
  if (session.optionWordId === word.id && session.options?.length) return;
  const task=session.tasks[session.index];
  const slot=(task.k+task.batch-1)%5;
  let kind=["image","reverse","context","translation","article"][slot];
  const gap=phraseFor(word);
  if(gap && kind!=="article" && (slot===2||task.k===2||kind==="translation"||!topicWords(word.themeId).some(w=>w.id!==word.id&&phraseFor(w))))kind="context";
  if(kind==="article"&&!word.article)kind="context";
  if(kind==="context"&&!gap)kind="reverse";
  session.gap=gap;
  session.optionWordId = word.id;
  session.questionKind = kind;

  if (kind === "article") {
    session.options = [
      { value: "article:der", label: "der" },
      { value: "article:die", label: "die" },
      { value: "article:das", label: "das" }
    ];
    session.correctChoice = `article:${word.article || "none"}`;
    return;
  }

  const candidates = optionCandidates(word);
  session.options = candidates.map(candidate => ({
    value: candidate.id,
    label: kind === "reverse" ? candidate.spanish : candidate.german
  }));
  session.correctChoice = word.id;
}
function renderChoiceQuestion(word) {
  const session = state.session;
  prepareChoiceQuestion(word);

  const kind = session.questionKind;
  const question = kind==="context" ? "¿Qué palabra falta?" : kind === "image"
    ? germanPromptTitle(word)
    : kind === "reverse"
      ? "¿Qué significa esta palabra?"
      : kind === "article"
        ? "¿Qué artículo lleva esta palabra?"
        : "¿Cómo se dice en alemán?";

  let prompt = "";
  if(kind==="context"){
    prompt=`<div class="prompt">${phraseMarkup(session.gap,session.answered)}</div><p class="small muted">${escapeHTML(word.spanish)}</p>`;
  } else if (kind === "image") {
    prompt = imageMarkup(word, "question-photo");
  } else if (kind === "reverse") {
    prompt = `<div class="prompt">${escapeHTML(word.german)}</div>`;
  } else if (kind === "article") {
    prompt = `<div class="prompt">${escapeHTML(word.german)}</div><p class="small muted">Elige der, die o das.</p>`;
  } else {
    prompt = `<div class="prompt">${escapeHTML(word.spanish)}</div>`;
  }

  return `
    <section class="question-card compact-question">
      <h2>${question}</h2>
      ${prompt}

    </section>

    <div class="options-grid">
      ${session.options.map(option => {
        let cls = "";
        if (session.answered && option.value === session.correctChoice) cls = "correct";
        if (session.answered && option.value === session.selected && option.value !== session.correctChoice) cls = "wrong";
        return `
          <button class="option ${cls}" data-option="${escapeHTML(option.value)}" ${session.answered ? "disabled" : ""}>
            ${escapeHTML(option.label)}
          </button>
        `;
      }).join("")}
    </div>

    ${feedbackDock("continueQuestion")}
  `;
}
function renderTypingQuestion(word) {
  const session = state.session;

  return `
    <section class="question-card compact-question">
      <h2>${germanPromptTitle(word,true)}</h2>
      ${imageMarkup(word, "question-photo")}
      <input id="typingAnswer" class="answer-input" type="text" autocomplete="off" autocapitalize="off"
        spellcheck="false" value="${escapeHTML(session.response||'')}" placeholder="Escribe en alemán…" ${session.answered ? "disabled" : ""}>
      <p class="small muted">${session.answered ? "" : "El artículo es opcional. Se aceptan mayúsculas y minúsculas."}</p>
    </section>

    ${session.answered
      ? feedbackDock("continueQuestion")
      : '<div class="activity-actions split"><button class="btn secondary" id="skipTyping">No lo sé</button><button class="btn primary" id="checkTyping">Comprobar</button></div>'}
  `;
}
async function flashcardResult(knew) {
  const session=state.session;
  const word = sessionWord();
  if(!knew)markError("flashcard");
  let p = progressFor(word.id);
  const now = dateOnly();

  if (knew) {
    p = {
      ...p,
      known: true,
      learningStep: 1,
      bestLearningStep: Math.max(p.bestLearningStep || 0, 1),
      flashcardSeenCount: (p.flashcardSeenCount || 0) + 1,
      lastSeenAt: now,
      lastSuccessAt: now,
      correctCount: (p.correctCount || 0) + 1
    };
  } else {
    p = scheduleFailure({
      ...p,
      flashcardSeenCount: (p.flashcardSeenCount || 0) + 1
    }, now);
    session.feedbackTone="wrong";
    session.feedback=`<strong>Fíjate en la palabra</strong><span>${escapeHTML(wordExample(word))}</span>`;
    session.revealed=true;
    session.answered=true;
  }
  if(!session.replay)await persist(p);
  if(state.session!==session)return;
  if(knew)nextLearningItem();
  else render();
}

async function choiceResult(optionId) {
  const session = state.session;
  if (session.answered) return;

  const word = sessionWord();
  const correct = optionId === session.correctChoice;
  let p = progressFor(word.id);
  const now = dateOnly();

  session.answered = true;
  session.selected = optionId;
  session.feedbackTone = correct ? "correct" : "wrong";

  if(!correct)markError("choice");
  if (correct) {
    p = {
      ...p,
      known: true,
      learningStep: 2,
      bestLearningStep: Math.max(p.bestLearningStep || 0, 2),
      lastSeenAt: now,
      lastSuccessAt: now,
      correctCount: (p.correctCount || 0) + 1
    };
    session.feedback=wordExplanation(word,true);
  } else {
    p=scheduleFailure(p,now);
    session.feedback=wordExplanation(word,false,"Practicarás la escritura más adelante.");
  }
  if(session.questionKind==="context"){
    session.feedback=`<strong>${correct?"¡Correcto!":"Respuesta: "+escapeHTML(word.german)}</strong><span>${escapeHTML(session.gap.de)}</span><b>${escapeHTML(session.gap.es)}</b>`;
  }
  if(!session.replay)await persist(p);
  if(state.session===session)render();
}
function normalizeAnswer(value) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase("de-DE")
    .replace(/^(der|die|das)\s+/, "")
    .replace(/\s+/g, " ");
}

async function typingResult(skip=false) {
  if (state.session.answered) return;

  const input = document.querySelector("#typingAnswer");
  const word = sessionWord();
  const value = input?.value || "";
  if (!skip && !value.trim()) return;

  const correct = !skip && normalizeAnswer(value) === normalizeAnswer(word.german);
  const session=state.session;
  const p=progressFor(word.id);
  session.response=value;
  session.answered=true;
  session.feedbackTone=correct?"correct":"wrong";
  if(!correct && !session.retry)session.misses.push({id:word.id,at:session.index});
  session.feedback=wordExplanation(word,correct,correct?"Aprendida.":session.retry?"Vuelve mañana en Repasar.":"La guardamos para reforzarla más adelante.");
  if(correct)session.written.add(word.id);else markError("typing");
  if(!session.replay||!p.mastered)await persist(correct ? learned(p) : deferWriting(p));
  if(state.session===session)render();
}
function resetQuestionState() {
  const session = state.session;
  session.revealed = false;
  session.articleRevealed = false;
  session.answered = false;
  session.feedback = null;
  session.feedbackTone = null;
  session.selected = null;
  session.options = null;
  session.optionWordId = null;
  session.correctChoice = null;
  session.questionKind = null;
}
async function nextLearningItem() {
  const s=state.session;
  s.index++;
  if(s.index===s.tasks.length && !s.retry){
    const retry=[];
    for(const miss of s.misses){
      // Never repeat immediately, even when only one mistake remains.
      if(s.tasks.length+retry.length-miss.at-1>=4)retry.push({id:miss.id,phase:"typing"});
    }
    s.tasks=retry;
    s.index=0;
    s.retry=true;
  }
  resetQuestionState();
  s.response="";
  s.swiping=false;
  s.phase=s.tasks[s.index]?.phase || "complete";
  if(s.phase==="complete"){
    if(s.result)return;
    await finishIsland(s);
    if(state.session!==s)return;
  }
  render();
}

function checkpointPool(checkpoint) {
  const ids = new Set(checkpointThemes(checkpoint).map(theme => theme.id));
  return WORDS.filter(word => ids.has(word.themeId));
}

function buildCheckpointQueue(checkpoint) {
  const selected = [];
  const selectedIds = new Set();

  // Give every activity in the block representation first.
  for (const theme of checkpointThemes(checkpoint)) {
    const picks = [...topicWords(theme.id)].sort(() => Math.random() - .5).slice(0, 2);
    for (const word of picks) {
      if (!selectedIds.has(word.id)) {
        selected.push(word);
        selectedIds.add(word.id);
      }
    }
  }

  // Very short activities may provide fewer than two cards. Fill the test from
  // the rest of the same six-activity block until the target length is reached.
  const remainder = checkpointPool(checkpoint)
    .filter(word => !selectedIds.has(word.id))
    .sort(() => Math.random() - .5);

  while (selected.length < checkpoint.questionCount && remainder.length) {
    selected.push(remainder.shift());
  }

  return selected.sort(() => Math.random() - .5)
    .slice(0, checkpoint.questionCount)
    .map(word => word.id);
}

function startCheckpoint(checkpointId) {
  const checkpoint = checkpointById(checkpointId);
  if (!checkpointAvailable(checkpoint)) return;

  state.session = {
    type: "checkpoint",
    checkpointId,
    queue: buildCheckpointQueue(checkpoint),
    index: 0,
    answered: false,
    selected: null,
    feedback: null,
    feedbackTone: null,
    optionWordId: null,
    options: null,
    correctChoice: null,
    questionKind: null,
    result: null,
    failedWordId: null
  };
  state.screen = "checkpoint-session";
  render();
}
function prepareCheckpointQuestion(word) {
  const session = state.session;
  if (session.optionWordId === word.id && session.questionKind) return;

  const kinds = ["translation", "image", "reverse", "article", "typing"];
  let kind = kinds[session.index % kinds.length];
  if (kind === "article" && !word.article) kind = "image";

  session.questionKind = kind;
  session.optionWordId = word.id;
  session.options = null;
  session.correctChoice = null;

  if (kind === "typing") return;

  if (kind === "article") {
    session.options = [
      { value: "article:der", label: "der" },
      { value: "article:die", label: "die" },
      { value: "article:das", label: "das" },
      { value: "article:none", label: "sin artículo" }
    ];
    session.correctChoice = `article:${word.article || "none"}`;
    return;
  }

  const pool = checkpointPool(checkpointById(session.checkpointId)).filter(candidate => candidate.id !== word.id);
  const candidates = [word, ...pool.sort(() => Math.random() - .5).slice(0, 3)].sort(() => Math.random() - .5);
  session.options = candidates.map(candidate => ({
    value: candidate.id,
    label: kind === "reverse" ? candidate.spanish : candidate.german
  }));
  session.correctChoice = word.id;
}

function renderCheckpointSession() {
  const session = state.session;
  const checkpoint = checkpointById(session.checkpointId);

  if (session.result === "failed") {
    const word = wordById(session.failedWordId);
    return `
      <section class="activity-screen activity-complete">
        <div class="checkpoint-result failed">
          <div class="emoji">🧩</div>
          <h2>Prueba no superada</h2>
          <p>En esta prueba no se puede fallar ninguna pregunta. La próxima vez empezarás desde la primera, sin penalización ni límite de intentos.</p>
          <div class="checkpoint-correction">${wordExplanation(word, false, "Repasa esta palabra y vuelve a intentarlo cuando quieras.")}</div>
          <div class="action-row">
            <button class="btn secondary" id="exitCheckpoint">Volver</button>
            <button class="btn primary" id="retryCheckpoint">Probar otra vez</button>
          </div>
        </div>
      </section>
    `;
  }

  if (session.result === "passed") {
    return `
      <section class="activity-screen activity-complete">
        <div class="checkpoint-result passed">
          <div class="loot">${art("chest",true)}</div>
          <h2>¡Prueba perfecta!</h2>
          <p>${checkpoint.after===THEMES.length?"¡Has llegado a tierra! A2 desbloqueado.":"Tramo desbloqueado · "+zoneNames[checkpoint.after/6]}</p>
          ${checkpoint.after===48?'<p>La arena te araña las rodillas. Te echas a reír. Hacía semanas que nada se quedaba quieto bajo tus pies.</p>':''}
          <button class="btn primary" id="exitCheckpoint">${checkpoint.after===48?"Entrar en el valle":"Continuar"}</button>
        </div>
      </section>
    `;
  }

  const word = wordById(session.queue[session.index]);
  if (!word) return "";
  prepareCheckpointQuestion(word);

  const kind = session.questionKind;
  let question = "";
  let prompt = "";
  let answerArea = "";

  if (kind === "typing") {
    question = germanPromptTitle(word,true);
    prompt = imageMarkup(word, "question-photo");
    answerArea = `
      <input id="checkpointTyping" class="answer-input" autocomplete="off" autocapitalize="off"
        spellcheck="false" placeholder="Escribe la palabra…" ${session.answered ? "disabled" : ""}>
      ${session.answered ? "" : '<div class="activity-actions"><button class="btn primary" id="checkCheckpointTyping">Comprobar</button></div>'}
    `;
  } else {
    question = kind === "image"
      ? germanPromptTitle(word)
      : kind === "reverse"
        ? "¿Qué significa esta palabra?"
        : kind === "article"
          ? "¿Qué artículo lleva?"
          : "¿Cómo se dice en alemán?";

    prompt = kind === "image"
      ? imageMarkup(word, "question-photo")
      : `<div class="prompt">${escapeHTML(kind === "translation" ? word.spanish : word.german)}</div>`;

    answerArea = `
      <div class="options-grid">
        ${session.options.map(option => {
          let cls = "";
          if (session.answered && option.value === session.correctChoice) cls = "correct";
          return `<button class="option ${cls}" data-checkpoint-option="${escapeHTML(option.value)}" ${session.answered ? "disabled" : ""}>${escapeHTML(option.label)}</button>`;
        }).join("")}
      </div>
    `;
  }

  return `
    <section class="activity-screen checkpoint-activity">
      <header class="activity-header">
        <button class="back-btn" id="exitCheckpoint">←</button>
        <div class="activity-title"><b>🏁 ${escapeHTML(checkpoint.title)}</b><small>0 errores permitidos</small></div>
        <span class="activity-count">${session.index + 1} / ${session.queue.length}</span>
      </header>
      <div class="session-progress"><div style="width:${Math.round(session.index / session.queue.length * 100)}%"></div></div>
      <main class="activity-main">
        <section class="question-card compact-question">
          <h2>${question}</h2>
          ${prompt}
          ${kind === "article" ? '<p class="small muted">Elige der, die, das o “sin artículo”.</p>' : ""}
          ${answerArea}
        </section>
      </main>
      ${feedbackDock("continueCheckpoint")}
    </section>
  `;
}

async function checkpointChoiceResult(value) {
  const session = state.session;
  if (session.answered) return;
  const word = wordById(session.queue[session.index]);

  if (value !== session.correctChoice) {
    session.result = "failed";
    session.failedWordId = word.id;
    void logResult(session);
    session.feedback = null;
    render();
    return;
  }

  session.answered = true;
  session.selected = value;
  session.feedbackTone = "correct";
  session.feedback = wordExplanation(word, true, "Sigue así: la prueba exige una ronda perfecta.");
  render();
}

async function checkpointTypingResult() {
  const input = document.querySelector("#checkpointTyping");
  const session = state.session;
  const word = wordById(session.queue[session.index]);
  if (!input?.value.trim() || session.answered) return;

  if (normalizeAnswer(input.value) !== normalizeAnswer(word.german)) {
    session.result = "failed";
    session.failedWordId = word.id;
    void logResult(session);
    render();
    return;
  }

  session.answered = true;
  session.feedbackTone = "correct";
  session.feedback = wordExplanation(word, true, "Sigue así: la prueba exige una ronda perfecta.");
  render();
}

async function continueCheckpoint() {
  const session = state.session;
  session.index += 1;
  session.answered = false;
  session.selected = null;
  session.feedback = null;
  session.feedbackTone = null;
  session.optionWordId = null;
  session.options = null;
  session.correctChoice = null;
  session.questionKind = null;

  if (session.index >= session.queue.length) {
    session.newZone=!checkpointPassed(session.checkpointId);
    state.checkpoints[session.checkpointId] = true;
    session.result = "passed";
    void logResult(session);
    try {
      await setMeta("checkpoints-v3", state.checkpoints);
    } catch (error) {
      state.storageAvailable = false;
      console.warn("Could not persist checkpoint state", error);
    }
  }

  render();
}

function renderReviewPage() {
  const due = dueWords();

  return `
    <section class="hero">
      <div class="eyebrow">Memoria a largo plazo</div>
      <h1>Repasar 🧠</h1>
      <p>Las palabras vencidas y las que más te cuestan aparecen primero.</p>
    </section>

    <div class="review-card">
      <h2>${due.length} palabras pendientes</h2>
      <p class="muted small">Ritmo base: 3 → 7 → 14 → 30 → 60 → 120 días. Si fallas, vuelve en 1–2 días y reinicia la progresión.</p>
      <button class="btn primary" id="startReview" ${due.length ? "" : "disabled"}>Empezar repaso</button>
    </div>

    <div class="review-list">
      ${due.length ? due.slice(0, 25).map(word => {
        const p = progressFor(word.id);
        return `
          <div class="review-row">
            <div><b>${escapeHTML(word.article ? word.article + " " : "")}${escapeHTML(word.german)}</b><small>${escapeHTML(word.spanish)}</small></div>
            <span class="urgency">${writingDue(p) ? "Practica la escritura" : errorsInLastDays(p)+" fallos · prioridad "+reviewUrgency(p).toFixed(1)}</span>
          </div>
        `;
      }).join("") : '<div class="empty-card">🌱 No tienes repasos vencidos. Sigue aprendiendo temas nuevos.</div>'}
    </div>
  `;
}

function startReview() {
  const due = dueWords();
  if (!due.length) return;

  state.session = {
    type: "review",
    queue: due.map(word => word.id),
    index: 0,
    answered: false,
    feedback: null,
    selected: null,
    options: null
  };
  state.screen = "review-session";
  render();
}

function renderReviewSession() {
  const session = state.session;
  const word = wordById(session.queue[session.index]);

  if (!word) {
    return `
      <section class="activity-screen activity-complete">
        <div class="celebrate">
          <div class="emoji">🧠✨</div>
          <h2>Repaso terminado</h2>
          <p>Has vaciado la cola de hoy.</p>
          <button class="btn primary" id="finishReview">Volver</button>
        </div>
      </section>
    `;
  }

  const typed = writingDue(progressFor(word.id)) || session.index % 3 === 1;
  const reverse = session.index % 3 === 2;

  let body;
  if (typed) {
    body = `
      <section class="question-card compact-question">
        <h2>${germanPromptTitle(word,true)}</h2>
        ${imageMarkup(word, "question-photo")}
        <input id="reviewTyping" class="answer-input" autocomplete="off" autocapitalize="off" spellcheck="false"
          placeholder="Escribe la palabra…" ${session.answered ? "disabled" : ""}>
      </section>
      ${session.answered
        ? feedbackDock("continueReview")
        : '<div class="activity-actions"><button class="btn primary" id="checkReviewTyping">Comprobar</button></div>'}
    `;
  } else {
    if (!session.options || session.optionWordId !== word.id) {
      const candidates = optionCandidates(word);
      session.options = candidates.map(item => ({ value:item.id, label: reverse ? item.spanish : item.german }));
      session.correctChoice = word.id;
      session.optionWordId = word.id;
    }
    body = `
      <section class="question-card compact-question">
        <h2>${reverse ? "¿Qué significa esta palabra?" : germanPromptTitle(word)}</h2>
        ${reverse ? `<div class="prompt">${escapeHTML(word.german)}</div>` : imageMarkup(word, "question-photo")}
      </section>
      <div class="options-grid">
        ${session.options.map(option => {
          let cls = "";
          if (session.answered && option.value === session.correctChoice) cls = "correct";
          if (session.answered && option.value === session.selected && option.value !== session.correctChoice) cls = "wrong";
          return `<button class="option ${cls}" data-review-option="${option.value}" ${session.answered ? "disabled" : ""}>${escapeHTML(option.label)}</button>`;
        }).join("")}
      </div>
      ${feedbackDock("continueReview")}
    `;
  }

  return `
    <section class="activity-screen">
      <header class="activity-header">
        <button class="back-btn" id="leaveReview">←</button>
        <div class="activity-title"><b>🧠 Repaso</b><small>Errores recientes = más prioridad</small></div>
        <span class="activity-count">${session.index + 1} / ${session.queue.length}</span>
      </header>
      <div class="session-progress"><div style="width:${Math.round(session.index / session.queue.length * 100)}%"></div></div>
      <main class="activity-main">${body}</main>
    </section>
  `;
}
async function reviewResult(correct) {
  if(state.session.answered)return;
  const word = wordById(state.session.queue[state.session.index]);
  let p = progressFor(word.id);
  const now = dateOnly();

  if (correct) {
    p = writingDue(p) ? learned(p) : scheduleReviewSuccess(p, now);
    state.session.feedbackTone = "correct";
    state.session.feedback = wordExplanation(word, true, "El siguiente repaso queda programado automáticamente.");
  } else {
    p = writingDue(p) ? deferWriting(p) : scheduleFailure(p, now);
    state.session.feedbackTone = "wrong";
    state.session.feedback = wordExplanation(word, false, "Volverá en un próximo repaso.");
  }

  state.session.answered = true;
  await persist(p);
  render();
}
function continueReview() {
  state.session.index += 1;
  state.session.answered = false;
  state.session.feedback = null;
  state.session.feedbackTone = null;
  state.session.selected = null;
  state.session.options = null;
  state.session.optionWordId = null;
  state.session.correctChoice = null;
  render();
}

function renderProgressPage() {
  const mastered = learnedCount();
  const percent = Math.round(mastered / WORDS.length * 100);
  const totalErrors = [...state.progress.values()].reduce((sum, p) => sum + (p.totalErrorCount || 0), 0);

  return `
    <section class="hero">
      <div class="eyebrow">Tus datos</div>
      <h1>Progreso 📊</h1>
      <p>No solo cuenta cuántas palabras has visto, sino cuáles puedes recordar sin ayuda.</p>
    </section>

    <div class="stats-card">
      <h2>${mastered} palabras dominadas</h2>
      <p class="muted small">${dueWords().length} pendientes de repaso · ${totalErrors} errores registrados</p>
      <div class="master-bar"><div style="width:${percent}%"></div></div>
    </div>

    <div class="stats-card">
      <h2>Últimos intentos</h2>
      ${state.attempts.length?state.attempts.slice(0,10).map(a=>{
        const title=a.activity==="checkpoint"?checkpointById(a.activity_id)?.title:themeById(a.activity_id)?.name;
        return `<div class="topic-stat"><div class="grow"><b>${escapeHTML(title||a.activity_id)}</b>
        <div class="muted small">${new Date(a.completed_at).toLocaleString("es-ES",{dateStyle:"short",timeStyle:"short"})} · ${Number(a.mistakes)} errores</div></div>
        <div><b>${Number(a.score).toFixed(1).replace(".",",")}/10</b>${a.stars==null?(a.passed?" · Superada":" · Pendiente"):starRow(Number(a.stars))}</div></div>`;
      }).join(""):"<p>Al terminar un nivel o una prueba aparecerá aquí tu resultado.</p>"}
    </div>
    <div class="stats-card">
      <h2>Por tema</h2>
      ${THEMES.map(theme => {
        const progress = topicProgress(theme.id);
        return `
          <div class="topic-stat">
            <span>${theme.icon}</span>
            <div class="grow"><b>${escapeHTML(theme.name)}</b><div class="mini"><div style="width:${progress}%"></div></div></div>
            <div>${starRow(resultFor(theme.id).stars)}<b>${progress}%</b></div>
          </div>
        `;
      }).join("")}
    </div>

    <div class="stats-card">
      <h2>Artículos</h2>
      <p class="muted small">
        <span class="article-dot der"></span> der ·
        <span class="article-dot die"></span> die ·
        <span class="article-dot das"></span> das
      </p>
    </div>
  `;
}

function navigateTab(tab) {
  if(state.booting || state.accountBusy) return;
  state.tab = tab;
  state.topicId = null;
  state.session = null;
  state.screen = "home";
  render();
}

function bind() {
  document.querySelectorAll("[data-leg]").forEach(button=>button.addEventListener("click",()=>{
    destination={block:Number(button.dataset.leg)};
    render();
  }));
  document.querySelector("#sail")?.addEventListener("click",()=>{
    root.querySelector(".journal").open=false;
    const goal=root.querySelector(".ready");
    goal?.focus({preventScroll:true});
    goal?.scrollIntoView({block:"center"});
  });
  document.querySelector("#openAccount")?.addEventListener("click",()=>{state.screen="account";render();});
  bindAccount();
  document.querySelectorAll("[data-topic]").forEach(button => {
    button.addEventListener("click", () => {
      state.topicId = button.dataset.topic;
      state.screen = "topic";
      render();window.scrollTo(0,0);
    });
  });

  document.querySelectorAll("[data-checkpoint]").forEach(button => {
    button.addEventListener("click", () => startCheckpoint(button.dataset.checkpoint));
  });

  document.querySelector("#continueLearning")?.addEventListener("click", () => {
    const theme = THEMES.find(item => themeUnlocked(item.id) && topicProgress(item.id) > 0 && topicProgress(item.id) < 100)
      || THEMES.find(item => themeUnlocked(item.id) && topicProgress(item.id) < 100)
      || THEMES.find(item => themeUnlocked(item.id))
      || THEMES[0];
    state.topicId = theme.id;
    state.screen = "topic";
    render();
  });

  document.querySelector("#openReview")?.addEventListener("click", () => navigateTab("review"));
  document.querySelector("#backHome")?.addEventListener("click", () => state.topicId?returnToMap(islandSelector(state.topicId)):navigateTab("learn"));
  document.querySelector("#startTopic")?.addEventListener("click", () => {
    if (themeUnlocked(state.topicId)) startTopic(state.topicId);
  });
  document.querySelector("#replay")?.addEventListener("click",()=>startTopic(state.topicId,true));
  document.querySelector("#finishTopic")?.addEventListener("click",()=>{
    const s=state.session,i=themeIndex(s.topicId),next=THEMES[i+1];
    const unlock=s.prior.stars<2&&s.result.stars>=2;
    const selector=!unlock?islandSelector(s.topicId):(i%6===5?chestSelector(CHECKPOINTS[Math.floor(i/6)].id):islandSelector(next.id));
    returnToMap(selector,unlock);
  });
  document.querySelector("#leaveSession")?.addEventListener("click", () => {
    state.screen = "topic";
    state.session = null;
    render();
  });

  bindFlashcard();
  bindQuestions();

  document.querySelector("#startReview")?.addEventListener("click", startReview);
  document.querySelector("#leaveReview")?.addEventListener("click", () => navigateTab("review"));
  document.querySelector("#finishReview")?.addEventListener("click", () => navigateTab("review"));

  document.querySelectorAll("[data-review-option]").forEach(button => {
    button.addEventListener("click", async () => {
      if (state.session.answered) return;
      const word = wordById(state.session.queue[state.session.index]);
      state.session.selected = button.dataset.reviewOption;
      await reviewResult(button.dataset.reviewOption === word.id);
    });
  });

  document.querySelector("#checkReviewTyping")?.addEventListener("click", checkReviewTyping);
  document.querySelector("#reviewTyping")?.addEventListener("keydown", event => {
    if (event.key === "Enter") checkReviewTyping();
  });
  document.querySelector("#continueReview")?.addEventListener("click", continueReview);

  document.querySelectorAll("[data-checkpoint-option]").forEach(button => {
    button.addEventListener("click", () => checkpointChoiceResult(button.dataset.checkpointOption));
  });
  document.querySelector("#checkCheckpointTyping")?.addEventListener("click", checkpointTypingResult);
  document.querySelector("#checkpointTyping")?.addEventListener("keydown", event => {
    if (event.key === "Enter") checkpointTypingResult();
  });
  document.querySelector("#continueCheckpoint")?.addEventListener("click", continueCheckpoint);
  document.querySelector("#retryCheckpoint")?.addEventListener("click", () => startCheckpoint(state.session.checkpointId));
  document.querySelector("#exitCheckpoint")?.addEventListener("click",()=>{
    const s=state.session,cp=checkpointById(s.checkpointId),next=THEMES[cp.after];
    if(cp.after===48)navigateTab("learn");
    else if(s.newZone&&next)returnToMap(islandSelector(next.id),true);
    else returnToMap(chestSelector(cp.id));
  });
}

function bindQuestions() {
  document.querySelectorAll("[data-option]").forEach(button => {
    button.addEventListener("click", () => choiceResult(button.dataset.option));
  });

  document.querySelector("#continueQuestion")?.addEventListener("click", nextLearningItem);
  document.querySelector("#checkTyping")?.addEventListener("click", () => typingResult());
  document.querySelector("#skipTyping")?.addEventListener("click",()=>typingResult(true));
  document.querySelector("#typingAnswer")?.addEventListener("keydown", event => {
    if (event.key === "Enter") typingResult();
  });
}

function bindFlashcard() {
  const card = document.querySelector("#studyCard");
  if (!card || state.session.answered) return;

  const photoInput = document.querySelector("#photoInput");
  photoInput?.addEventListener("change", handlePhotoUpload);
  document.querySelector("#switchPhoto")?.addEventListener("click",async()=>{
    const word=sessionWord(),image=state.images.get(word.id);
    if(image?.dataUrl)await changePhoto(word,image.dataUrl,!image.useDefault);
  });

  document.querySelector("#articleDot")?.addEventListener("click", event => {
    event.stopPropagation();
    state.session.articleRevealed = !state.session.articleRevealed;
    render();
  });

  card.addEventListener("click", event => {
    if (event.target.closest(".photo-controls") || event.target.closest("#articleDot")) return;
    if (Math.abs(currentX) > 10) return;
    state.session.revealed = !state.session.revealed;
    render();
  });

  document.querySelector("#knewIt")?.addEventListener("click", () => animateSwipe(true));
  document.querySelector("#didntKnow")?.addEventListener("click", () => animateSwipe(false));

  let pointerId = null;
  let startX = 0;
  let currentX = 0;

  card.addEventListener("pointerdown", event => {
    if (event.target.closest(".photo-controls") || event.target.closest("#articleDot")) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    currentX = 0;
    card.setPointerCapture(pointerId);
    card.classList.add("dragging");
  });

  card.addEventListener("pointermove", event => {
    if (pointerId !== event.pointerId) return;
    currentX = event.clientX - startX;
    card.style.setProperty("--drag", `${currentX}px`);

    const strength = Math.min(1, Math.abs(currentX) / 100);
    const knownHint = document.querySelector("#knownHint");
    const unknownHint = document.querySelector("#unknownHint");
    if (knownHint) knownHint.style.opacity = currentX > 0 ? strength : 0;
    if (unknownHint) unknownHint.style.opacity = currentX < 0 ? strength : 0;
  });

  const finishDrag = event => {
    if (pointerId !== event.pointerId) return;
    card.classList.remove("dragging");
    card.releasePointerCapture?.(pointerId);
    pointerId = null;

    if (Math.abs(currentX) >= 80) {
      animateSwipe(currentX > 0);
    } else {
      card.style.setProperty("--drag", "0px");
      const knownHint = document.querySelector("#knownHint");
      const unknownHint = document.querySelector("#unknownHint");
      if (knownHint) knownHint.style.opacity = 0;
      if (unknownHint) unknownHint.style.opacity = 0;
    }
  };

  card.addEventListener("pointerup", finishDrag);
  card.addEventListener("pointercancel", finishDrag);
}

function animateSwipe(knew) {
  const s=state.session;
  if(!s || s.swiping || s.answered)return;
  s.swiping=true;
  const card=document.querySelector("#studyCard");

  card.classList.add(knew ? "swipe-right" : "swipe-left");
  window.setTimeout(() => {if(state.session===s)flashcardResult(knew);}, 170);
}

async function changePhoto(word,dataUrl,useDefault=false){
  try{
    const image=await saveWordImage(word.id,dataUrl,useDefault);
    state.images.set(word.id,image);
    if(state.screen==="session" && state.session.phase==="flashcard" && sessionWord()?.id===word.id)render();
  }catch{
    window.alert("No se pudo guardar la foto. Comprueba el espacio disponible en este navegador.");
  }
}
async function handlePhotoUpload(event) {
  const file=event.target.files?.[0];
  if(!file)return;
  const word=sessionWord();
  event.target.value="";
  try{
    const dataUrl=await compressImage(file);
    await changePhoto(word,dataUrl);
  }catch{window.alert("No se pudo leer la imagen. Prueba otra foto en JPEG o PNG.");}
}
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("La imagen no es válida."));
      image.onload = () => {
        const maxSide = 1100;
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        let encoded=canvas.toDataURL("image/jpeg",.78);
        for(let attempt=0;encoded.length>430000&&attempt<6;attempt++){
          const reduced=document.createElement("canvas");
          reduced.width=Math.max(1,Math.round(canvas.width*.75));
          reduced.height=Math.max(1,Math.round(canvas.height*.75));
          reduced.getContext("2d").drawImage(canvas,0,0,reduced.width,reduced.height);
          canvas.width=reduced.width;canvas.height=reduced.height;
          canvas.getContext("2d").drawImage(reduced,0,0);
          encoded=canvas.toDataURL("image/jpeg",.72);
        }
        if(encoded.length>430000){reject(new Error("La fotografía es demasiado grande"));return;}
        resolve(encoded);
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function checkReviewTyping() {
  const input = document.querySelector("#reviewTyping");
  const word = wordById(state.session.queue[state.session.index]);
  if (!input?.value.trim()) return;
  await reviewResult(normalizeAnswer(input.value) === normalizeAnswer(word.german));
}

for (const button of navButtons) {
  button.addEventListener("click", () => navigateTab(button.dataset.tab));
}


function cloudStatusText() {
  if(!cloudConfigured) return "Base de datos local · Supabase pendiente de configurar";
  if(!cloudReady()) return "No se pudo conectar con Supabase";
  if(!state.account) return "Modo invitado · datos en este navegador";
  return ({syncing:"Sincronizando…",synced:"Cambios enviados a la nube",history:"Historial pendiente · progreso sincronizado",pending:"Cambios pendientes de sincronizar",local:"Datos locales"})[state.cloudStatus] || "Datos locales";
}
function reportCloud(status,error) {
  state.cloudStatus=status;
  state.cloudError=status==="history" ? (["PGRST205","42P01"].includes(error?.code)?"Falta instalar la tabla de historial en Supabase. Los intentos se conservan en este dispositivo.":"Los intentos siguen guardados en este dispositivo. Reintenta la sincronización.") : error ? "No se ha podido sincronizar. Tus cambios guardados localmente se conservan para reintentar." : "";
  const badge=document.querySelector("#cloudIndicator");
  if(badge) badge.textContent=state.account?(status==="synced"?"✓":status==="pending"?"!":"…"):"";
  const line=document.querySelector("#cloudStatus");
  if(line) line.textContent=cloudStatusText();
  const detail=document.querySelector("#cloudError");
  if(detail) detail.textContent=state.cloudError;
}
function accountError(error){
 const messages={
  signup_disabled:"Este proyecto no admite nuevas cuentas. Hay que activar los registros en Supabase Auth.",
  email_provider_disabled:"El acceso por correo está desactivado en Supabase Auth.",
  email_not_confirmed:"Falta confirmar tu correo. Revisa también la carpeta de spam.",
  invalid_credentials:"Comprueba tu correo y contraseña. Si acabas de registrarte, confirma el correo.",
  weak_password:"Usa una contraseña más larga y combina mayúsculas, minúsculas, números y símbolos.",
  email_address_invalid:"Revisa la dirección de correo.",
  over_email_send_rate_limit:"Se ha alcanzado el límite de correos. Espera antes de solicitar otro.",
  over_request_rate_limit:"Demasiados intentos. Espera unos minutos antes de volver a probar.",
  user_already_exists:"Prueba a iniciar sesión o a solicitar la confirmación del correo."
 };
 if(messages[error?.code])return messages[error.code];
 if(error?.status===429)return messages.over_request_rate_limit;
 if(error?.status===0||error?.name==="AuthRetryableFetchError"||/fetch|network|load failed/i.test(error?.message||""))
  return "No se puede contactar con Supabase. Comprueba tu conexión. Si el proyecto está pausado, su administrador debe reactivarlo.";
 if(error?.status>=500)return "Supabase no ha completado la operación. Reinténtalo más tarde.";
 return "No se pudo completar la operación. Revisa los datos y la configuración del proyecto.";
}
function renderAccount(){
  const user=state.account;
  return `
    <section class="page-head"><button class="back-btn" id="backHome" aria-label="Volver">←</button><div><h1>Mi cuenta</h1><p>Tu alemán, en tus dispositivos</p></div></section>
    <section class="review-card account-card">
      <h2>${user ? "Sesión iniciada" : "Inicia sesión"}</h2>
      <p id="cloudStatus" class="muted small">${escapeHTML(cloudStatusText())}</p>
      <p id="cloudError" class="account-error" role="status">${escapeHTML(state.cloudError)}</p>
      ${!cloudConfigured ? '<p>El acceso con cuenta se activará cuando esté configurado el proyecto Supabase. Puedes seguir estudiando en modo local.</p>' : !cloudReady() ? '<button class="btn secondary" id="retryCloud">Reintentar conexión</button>' : user ? `
        <button type="button" class="btn secondary" id="showAccountEmail" aria-expanded="false">Mostrar mi correo</button>
        <p id="privateAccountEmail" class="small muted" hidden></p>
        <p>Fotos, palabras, errores, fechas de repaso y pruebas superadas pertenecen a esta cuenta.</p>
        <div class="account-actions">
          <button class="btn primary" id="syncAccount">Sincronizar ahora</button>
          <button class="btn secondary" id="importGuest">Importar mis datos anteriores</button>
          <button class="btn secondary" id="signOut">Cerrar sesión</button>
        </div>
        <p class="small muted">Cerrar sesión no borra tus datos. Si hay cambios pendientes, podrás conservarlos localmente para sincronizarlos más tarde.</p>
      ` : `
        <form id="authForm" class="account-form" autocomplete="off">
          <label>Correo electrónico<input name="email" type="email" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
          <label>Contraseña<input name="password" type="password" autocomplete="off" minlength="6" required></label>
          <button type="submit" class="btn primary">Iniciar sesión</button>
          <button type="button" id="signUp" class="btn secondary">Crear cuenta</button>
          <button type="button" class="btn secondary" id="resendSignup">Reenviar confirmación</button>
        </form>
        <p class="small muted">Puedes seguir como invitado. Al crear una cuenta podrás importar tus datos locales desde este navegador.</p>
      `}
      <p id="accountMessage" role="status" class="account-message"></p>
    </section>`;
}
async function loadLocalState(){
  const [progress, images, checkpoints]=await Promise.all([getAllProgress(),getAllImages(),getMeta("checkpoints-v3",{})]);
  state.attempts=(await getAttempts()).slice(0,50);
  state.progress=progress;
  state.images=images;
  state.checkpoints={...(checkpoints||{})};
}
function bindAccount(){
  const form=document.querySelector("#authForm");
  const message=document.querySelector("#accountMessage");
  document.querySelector("#showAccountEmail")?.addEventListener("click",event=>{
    const email=document.querySelector("#privateAccountEmail");
    if(!state.account || !email)return;
    email.hidden=!email.hidden;
    email.textContent=email.hidden?"":(state.account.email||"");
    event.currentTarget.textContent=email.hidden?"Mostrar mi correo":"Ocultar mi correo";
    event.currentTarget.setAttribute("aria-expanded",String(!email.hidden));
  });
  async function run(fn){
    if(state.accountBusy)return;
    state.accountBusy=true;
    const controls=[...document.querySelectorAll(".account-card button,.account-card input,#backHome,#openAccount")];
    controls.forEach(el=>el.disabled=true);
    if(message)message.textContent="Procesando…";
    try{const result=await fn();if(message)message.textContent=result||"";}
    catch(error){if(message)message.textContent=accountError(error);}
    finally{state.accountBusy=false;controls.forEach(el=>el.disabled=false);}
  }
  const credentials=()=>({email:form.elements.email.value.trim(),password:form.elements.password.value});
  form?.addEventListener("submit",event=>{event.preventDefault();const c=credentials();run(()=>signIn(c.email,c.password));});
  document.querySelector("#resendSignup")?.addEventListener("click",()=>{
    if(!form.elements.email.reportValidity())return;
    run(async()=>{await resendSignup(form.elements.email.value.trim());return "Si hay una cuenta pendiente, recibirás un enlace de confirmación.";});
  });
  document.querySelector("#signUp")?.addEventListener("click",()=>{
    if(!form.reportValidity())return;const c=credentials();
    run(async()=>{const immediate=await signUp(c.email,c.password);form.elements.password.value="";return immediate?"Cuenta creada.":"Revisa tu correo y la carpeta de spam. Abre el enlace y después inicia sesión. Si ya tenías cuenta, prueba a entrar directamente.";});
  });
  document.querySelector("#retryCloud")?.addEventListener("click",()=>location.reload());
  document.querySelector("#syncAccount")?.addEventListener("click",()=>run(async()=>{
    const ok=await synchronize(true);await loadLocalState();return ok?"Sincronización completada.":"El historial aún está pendiente.";
  }));
  document.querySelector("#signOut")?.addEventListener("click",()=>run(()=>signOut()));
  document.querySelector("#importGuest")?.addEventListener("click",()=>{
    if(!window.confirm("¿Copiar las fotos y el progreso del modo invitado de este navegador a tu cuenta? No se borrará el original."))return;
    run(async()=>{
      await synchronize(true);
      const count=await importGuestData(new Set(WORDS.map(w=>w.id)), async dataUrl => compressImage(await (await fetch(dataUrl)).blob()));
      await loadLocalState();
      const ok=await synchronize(true);await loadLocalState();
      if(!ok)return "Datos importados. Historial pendiente de sincronización.";
      return count+" registros locales importados y sincronizados.";
    });
  });
}

async function init() {
  try {
    state.account=await initializeCloud(reportCloud);
  } catch(error) {
    state.cloudError="No se pudo abrir la sesión. Reintenta desde Mi cuenta; mientras tanto estás en modo invitado.";
  }
  try {
    configureLocalAccount(state.account?.id,queueCloudSync);
    await seedWords(WORDS);
    await loadLocalState();
    if(state.account) {
      try { await synchronize(true); await loadLocalState(); }
      catch(error) { /* Local state remains available when the network fails. */ }
    }
  } catch (error) {
    state.storageAvailable = false;
    console.warn("FLSHD is running without persistent storage.", error);
  }
  state.booting=false;
  render();
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch(error => console.warn("Service worker unavailable", error));
  }
}
// Refresh memory colour after a long pause or a date change, without resetting a lesson.
window.addEventListener("focus",refreshLevelProgress);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshLevelProgress();});
setInterval(refreshLevelProgress,60000);
init();

