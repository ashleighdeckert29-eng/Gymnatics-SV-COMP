// ============================================================
// App logic — USA Gymnastics Development Program (Levels 6-10)
// Navigation, wizard builders, scoring
// ============================================================

const state = {
  UB: {level:10, els:[], srAnswers:{}, bonusAnswers:{}, noDismount:false, restrictedCount:0, history:[]},
  BB: {level:10, els:[], srAnswers:{}, bonusAnswers:{}, noDismount:false, restrictedCount:0, history:[]},
  FX: {level:10, els:[], srAnswers:{}, bonusAnswers:{}, noDismount:false, restrictedCount:0, history:[]},
  VT: {level:10, picked:null},
};
let uidCounter = 1;

// ---------------- UNDO (one-step-back) ----------------
// Snapshots the mutable, user-editable part of an apparatus's state before
// any change (add/remove/reorder/dismount/SR/bonus/level/etc.) so a single
// "Undo" click can restore it. History is capped so it can't grow forever.
const UNDO_LIMIT = 30;
function pushHistory(key){
  const s = state[key];
  const snap = JSON.parse(JSON.stringify({
    els:s.els, srAnswers:s.srAnswers, bonusAnswers:s.bonusAnswers,
    noDismount:s.noDismount, restrictedCount:s.restrictedCount, level:s.level,
  }));
  if(!s.history) s.history = [];
  s.history.push(snap);
  if(s.history.length > UNDO_LIMIT) s.history.shift();
  updateUndoBtn(key);
}
function undo(key){
  const s = state[key];
  if(!s.history || !s.history.length) return;
  const snap = s.history.pop();
  s.els = snap.els; s.srAnswers = snap.srAnswers; s.bonusAnswers = snap.bonusAnswers;
  s.noDismount = snap.noDismount; s.restrictedCount = snap.restrictedCount; s.level = snap.level;

  const container = document.getElementById("view-"+key);
  container.querySelectorAll(`#${key}-levelTabs .tab`).forEach(t=>{
    t.classList.toggle("active", parseInt(t.dataset.level,10)===s.level);
  });
  const noDmtBox = document.getElementById(`${key}-noDismount`);
  if(noDmtBox) noDmtBox.checked = s.noDismount;
  const restrictedInput = document.getElementById(`${key}-restrictedInput`);
  if(restrictedInput) restrictedInput.value = s.restrictedCount;

  renderSRList(key);
  renderBonusList(key);
  renderRoutineList(key);
  renderScore(key);
  updateUndoBtn(key);
}
function updateUndoBtn(key){
  const btn = document.getElementById(`${key}-undoBtn`);
  if(btn) btn.disabled = !(state[key].history && state[key].history.length);
}

// ---------------- NAVIGATION ----------------
document.querySelectorAll("#mainNav button").forEach(btn=>{
  btn.addEventListener("click", ()=> showView(btn.dataset.view));
});
document.querySelectorAll(".app-card").forEach(c=>{
  c.addEventListener("click", ()=> showView(c.dataset.goto));
});

function showView(v){
  document.querySelectorAll(".view").forEach(el=>el.classList.remove("active"));
  document.getElementById("view-"+v).classList.add("active");
  document.querySelectorAll("#mainNav button").forEach(b=>b.classList.toggle("active", b.dataset.view===v));
  window.scrollTo({top:0, behavior:"smooth"});
}

const APP_INTRO = {
  UB: "Pick your level, add elements, answer the Special Requirement and Bonus questions, and mark your dismount.",
  BB: "Pick your level, add elements, answer the Special Requirement and Bonus questions, and mark your dismount.",
  FX: "Pick your level, add elements, answer the Special Requirement and Bonus questions, and mark your dismount.",
};

// Categorize by the element's official Code of Points Table-of-Elements
// group (see GROUP_NAMES in data.js) rather than an ad-hoc bucket, so the
// picker mirrors the printed book's own organization. Custom (user-added)
// elements have no official group and fall into a catch-all label.
function skillCategory(key, skill){
  if(skill.group && GROUP_NAMES[key] && GROUP_NAMES[key][skill.group]){
    return GROUP_NAMES[key][skill.group];
  }
  return "Custom / Other";
}

function categoriesFor(key){
  const groupNums = Object.keys(GROUP_NAMES[key]).map(Number).sort((a,b)=>a-b);
  const set = [];
  groupNums.forEach(g=>{
    const label = GROUP_NAMES[key][g];
    if(SKILLS[key].some(s=>s.group===g)) set.push(label);
  });
  if(SKILLS[key].some(s=>!s.group)) set.push("Custom / Other");
  return set;
}

// ---------------- BUILD APPARATUS VIEW (UB/BB/FX) ----------------
["UB","BB","FX"].forEach(key=> buildApparatusView(key));

function buildApparatusView(key){
  const cats = categoriesFor(key);
  const container = document.getElementById("view-"+key);
  container.innerHTML = `
    <h1>${APP_NAMES[key]} — Start Value Builder</h1>
    <p class="lede">${APP_INTRO[key]}</p>

    <div class="card">
      <div class="step-title"><span class="step-num">1</span><h3 style="margin:0;">Choose your level</h3></div>
      <div class="tabs" id="${key}-levelTabs">
        ${LEVELS.map(l=>`<div class="tab ${l===state[key].level?'active':''}" data-level="${l}">Level ${l}</div>`).join("")}
      </div>
      <p class="skill-meta">Start Value begins at <strong><span id="${key}-baseSV"></span></strong> for Level <span id="${key}-lvlLbl2"></span>. <span id="${key}-bonusAvail"></span></p>
    </div>

    <div class="wizard-layout">
      <div>
        <div class="card">
          <div class="step-title"><span class="step-num">2</span><h3 style="margin:0;">Add elements to your routine</h3></div>
          <div class="tabs" id="${key}-tabs">
            ${cats.map((c,i)=>`<div class="tab ${i===0?'active':''}" data-cat="${c}">${c}</div>`).join("")}
            <div class="tab" data-cat="__custom">+ Custom element</div>
          </div>
          <input type="text" id="${key}-search" placeholder="Search elements...">
          <div class="skill-list" id="${key}-skillList"></div>
          <div id="${key}-customForm" style="display:none;"></div>
        </div>

        <div class="card">
          <h3>Your routine, in order</h3>
          <p class="skill-meta">Elements above your level's cap are automatically down-valued (Levels 6-8 cap at “B”, Level 9 caps at “C”). Drag an element (or use the arrows) to reorder it, and mark your dismount.</p>
          <ul class="routine-list" id="${key}-routineList"></ul>
          <button class="reset-link" onclick="resetApparatus('${key}')">Clear all elements</button>
          <button class="undo-link" id="${key}-undoBtn" onclick="undo('${key}')" disabled>↶ Undo last change</button>
        </div>

        <div class="card">
          <div class="step-title"><span class="step-num">3</span><h3 style="margin:0;">Special Requirements</h3></div>
          <div id="${key}-srList"></div>
        </div>

        <div class="card">
          <label style="display:flex;align-items:center;gap:8px;font-size:.9rem;">
            <input type="checkbox" id="${key}-noDismount" onchange="onNoDismount('${key}')"> Routine has no dismount (−0.30)
          </label>
        </div>

        <div class="card" id="${key}-bonusCard">
          <div class="step-title"><span class="step-num">4</span><h3 style="margin:0;">Bonus</h3></div>
          <div id="${key}-bonusList"></div>
        </div>
      </div>

      <div class="sticky">
        <div class="card score-panel">
          <h3>Start Value</h3>
          <div class="score-big" id="${key}-total">0.000</div>
          <div class="score-sub">Base SV − missing SR/VP/dismount + Bonus</div>
          <div class="breakdown-row"><span class="lbl">Base SV (Level <span id="${key}-lvlLbl"></span>)</span><span class="val" id="${key}-base">0.000</span></div>
          <div class="breakdown-row"><span class="lbl">Value Parts credited</span><span class="val" id="${key}-vp">0.000</span></div>
          <div class="breakdown-row"><span class="lbl">Missing Value Parts</span><span class="val" id="${key}-vpmiss">−0.000</span></div>
          <div class="breakdown-row"><span class="lbl">Missing Special Requirements</span><span class="val" id="${key}-srmiss">−0.000</span></div>
          <div class="breakdown-row"><span class="lbl">No dismount</span><span class="val" id="${key}-nodmt">−0.000</span></div>
          <div class="breakdown-row"><span class="lbl">Restricted elements</span><span class="val" id="${key}-restricted">−0.000</span></div>
          <div class="breakdown-row"><span class="lbl">Bonus (capped)</span><span class="val" id="${key}-bonus">+0.000</span></div>
          <label class="field" style="color:#dfe3ee;">Restricted elements performed beyond the first</label>
          <input type="number" min="0" id="${key}-restrictedInput" value="0" onchange="onRestrictedChange('${key}')">
          <div id="${key}-extraBonusNote" class="skill-meta" style="margin-top:10px;color:#f0d78c;"></div>
        </div>
      </div>
    </div>
  `;

  // level tabs
  container.querySelector(`#${key}-levelTabs`).addEventListener("click",(e)=>{
    const t = e.target.closest(".tab");
    if(!t) return;
    pushHistory(key);
    state[key].level = parseInt(t.dataset.level,10);
    container.querySelectorAll(`#${key}-levelTabs .tab`).forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    renderSRList(key);
    renderBonusList(key);
    renderRoutineList(key);
    renderScore(key);
  });

  // category tabs
  container.querySelector(`#${key}-tabs`).addEventListener("click", (e)=>{
    const t = e.target.closest(".tab");
    if(!t) return;
    container.querySelectorAll(`#${key}-tabs .tab`).forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    if(t.dataset.cat==="__custom"){
      container.querySelector(`#${key}-skillList`).style.display="none";
      container.querySelector(`#${key}-search`).style.display="none";
      renderCustomForm(key);
      container.querySelector(`#${key}-customForm`).style.display="block";
    } else {
      container.querySelector(`#${key}-skillList`).style.display="block";
      container.querySelector(`#${key}-search`).style.display="block";
      container.querySelector(`#${key}-customForm`).style.display="none";
      renderSkillList(key, t.dataset.cat, "");
    }
  });
  container.querySelector(`#${key}-search`).addEventListener("input", (e)=>{
    const activeCat = container.querySelector(`#${key}-tabs .tab.active`).dataset.cat;
    renderSkillList(key, activeCat, e.target.value);
  });

  attachRoutineDnD(key);
  renderSkillList(key, cats[0], "");
  renderRoutineList(key);
  renderSRList(key);
  renderBonusList(key);
  renderScore(key);
}

function renderSkillList(key, cat, term){
  const list = SKILLS[key]
    .filter(s=>skillCategory(key,s)===cat && s.name.toLowerCase().includes(term.toLowerCase()))
    .sort((a,b)=> DV_VALUE[a.letter]-DV_VALUE[b.letter] || a.name.localeCompare(b.name));
  const el = document.getElementById(`${key}-skillList`);
  if(!list.length){ el.innerHTML = `<div class="empty-hint">No elements found.</div>`; return; }
  el.innerHTML = list.map(s=>`
    <div class="skill-row">
      <div><span class="letter-chip">${s.letter}</span><span class="skill-name">${s.name}</span> <span class="skill-meta">(${DV_VALUE[s.letter].toFixed(1)})</span></div>
      <button class="add-btn" onclick="addSkill('${key}','${s.id}')">Add</button>
    </div>
  `).join("");
}

function renderCustomForm(key){
  const el = document.getElementById(`${key}-customForm`);
  let extra = "";
  if(key==="UB"){
    extra = `<label class="field">Element role</label>
      <select id="${key}-c-role">
        <option value="nonflight">Circle / cast / turn (non-flight)</option>
        <option value="flight">Flight / release element</option>
        <option value="dismount">Dismount only</option>
      </select>
      <div class="flagrow full"><label><input type="checkbox" id="${key}-c-barchange"> Travels bar-to-bar (flight only)</label></div>`;
  } else {
    extra = `<label class="field">Element type</label>
      <select id="${key}-c-type">
        <option value="dance">Dance</option>
        <option value="turn">Turn (one leg)</option>
        <option value="acro">Acro</option>
        <option value="nonflight">Non-flight (roll/walkover)</option>
      </select>
      <div class="flagrow full">
        <label><input type="checkbox" id="${key}-c-split180"> Clears 180° split (dance)</label>
        <label><input type="checkbox" id="${key}-c-dismount"> This is the dismount</label>
      </div>`;
  }
  el.innerHTML = `
    <div class="custom-form">
      <div class="full"><label class="field">Element name</label><input type="text" id="${key}-c-name" placeholder="e.g. your gymnast's skill"></div>
      <div><label class="field">Difficulty letter</label>
        <select id="${key}-c-letter">${DV_LETTERS.map(l=>`<option value="${l}">${l} (${DV_VALUE[l].toFixed(1)})</option>`).join("")}</select>
      </div>
      <div>${extra}</div>
      <div class="full" style="margin-top:12px;"><button class="pill-btn" onclick="addCustomSkill('${key}')">Add to routine</button></div>
    </div>`;
}

function addCustomSkill(key){
  const name = document.getElementById(`${key}-c-name`).value.trim() || "Custom element";
  const letter = document.getElementById(`${key}-c-letter`).value;
  let skill = {id:"custom_"+Date.now(), name, letter};
  if(key==="UB"){
    const role = document.getElementById(`${key}-c-role`).value;
    skill.type = "acro";
    skill.isFlight = role==="flight";
    skill.isBarChange = document.getElementById(`${key}-c-barchange`).checked;
    skill.isDismountOnly = role==="dismount";
    if(role==="nonflight") skill.type="nonflight";
  } else {
    skill.type = document.getElementById(`${key}-c-type`).value;
    skill.split180 = document.getElementById(`${key}-c-split180`).checked;
    skill.isDismountOnly = document.getElementById(`${key}-c-dismount`).checked;
  }
  addSkillObj(key, skill);
  document.getElementById(`${key}-c-name`).value = "";
}

function addSkill(key, skillId){
  addSkillObj(key, SKILLS[key].find(s=>s.id===skillId));
}
function addSkillObj(key, skill){
  pushHistory(key);
  state[key].els.push({uid: uidCounter++, skill, isDismount:false});
  renderRoutineList(key);
  renderScore(key);
}
function removeElement(key, uid){
  pushHistory(key);
  state[key].els = state[key].els.filter(e=>e.uid!==uid);
  renderRoutineList(key);
  renderScore(key);
}
function resetApparatus(key){
  pushHistory(key);
  state[key].els = [];
  renderRoutineList(key);
  renderScore(key);
}
function setDismount(key, uid){
  pushHistory(key);
  state[key].els.forEach(e=> e.isDismount = (e.uid===uid));
  renderRoutineList(key);
  renderScore(key);
}
function onNoDismount(key){
  pushHistory(key);
  state[key].noDismount = document.getElementById(`${key}-noDismount`).checked;
  renderScore(key);
}
function onRestrictedChange(key){
  pushHistory(key);
  state[key].restrictedCount = parseInt(document.getElementById(`${key}-restrictedInput`).value,10) || 0;
  renderScore(key);
}
function moveElement(key, uid, dir){
  const els = state[key].els;
  const idx = els.findIndex(e=>e.uid===uid);
  const newIdx = idx + dir;
  if(idx<0 || newIdx<0 || newIdx>=els.length) return;
  pushHistory(key);
  [els[idx], els[newIdx]] = [els[newIdx], els[idx]];
  renderRoutineList(key);
  renderScore(key);
}
function reorderElements(key, dragUid, dropUid){
  if(dragUid===dropUid) return;
  const els = state[key].els;
  const fromIdx = els.findIndex(e=>e.uid===dragUid);
  const toIdx = els.findIndex(e=>e.uid===dropUid);
  if(fromIdx<0 || toIdx<0) return;
  pushHistory(key);
  const [moved] = els.splice(fromIdx,1);
  els.splice(toIdx,0,moved);
  renderRoutineList(key);
  renderScore(key);
}
function attachRoutineDnD(key){
  const list = document.getElementById(`${key}-routineList`);
  let dragUid = null;
  list.addEventListener("dragstart",(e)=>{
    const li = e.target.closest(".routine-item");
    if(!li) return;
    dragUid = parseInt(li.dataset.uid,10);
    li.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
  });
  list.addEventListener("dragend",(e)=>{
    const li = e.target.closest(".routine-item");
    if(li) li.classList.remove("dragging");
    list.querySelectorAll(".routine-item.drag-over").forEach(x=>x.classList.remove("drag-over"));
    dragUid = null;
  });
  list.addEventListener("dragover",(e)=>{
    e.preventDefault();
    const li = e.target.closest(".routine-item");
    if(!li) return;
    list.querySelectorAll(".routine-item.drag-over").forEach(x=>x.classList.remove("drag-over"));
    li.classList.add("drag-over");
  });
  list.addEventListener("drop",(e)=>{
    e.preventDefault();
    const li = e.target.closest(".routine-item");
    if(!li || dragUid==null) return;
    li.classList.remove("drag-over");
    const dropUid = parseInt(li.dataset.uid,10);
    reorderElements(key, dragUid, dropUid);
    dragUid = null;
  });
}

function creditedLetter(key, skill){
  const cap = LETTER_CAP[state[key].level];
  if(DV_VALUE[skill.letter] > DV_VALUE[cap]) return cap;
  return skill.letter;
}

function renderRoutineList(key){
  const list = document.getElementById(`${key}-routineList`);
  const els = state[key].els;
  if(!els.length){ list.innerHTML = `<div class="empty-hint">No elements added yet — use the panel above.</div>`; return; }
  list.innerHTML = els.map((e,i)=>{
    const credited = creditedLetter(key, e.skill);
    const capped = credited !== e.skill.letter;
    return `
    <li class="routine-item" draggable="true" data-uid="${e.uid}">
      <span class="drag-handle" title="Drag to reorder">⠿</span>
      <div class="idx">${i+1}</div>
      <div class="info">
        <div class="nm">${e.skill.name} <span class="letter-chip" style="margin-left:6px;">${e.skill.letter}</span></div>
        <div class="mt">${skillCategory(key,e.skill)}${capped ? ` · counted as “${credited}” (level cap)` : ""}${e.isDismount?' · <strong>Dismount</strong>':''}</div>
      </div>
      <div class="move-btns">
        <button title="Move up" onclick="moveElement('${key}',${e.uid},-1)" ${i===0?"disabled":""}>▲</button>
        <button title="Move down" onclick="moveElement('${key}',${e.uid},1)" ${i===els.length-1?"disabled":""}>▼</button>
      </div>
      <button class="add-btn" style="background:${e.isDismount?'var(--gold)':'#e4e0d8'};color:${e.isDismount?'var(--navy-dark)':'#555'};" onclick="setDismount('${key}',${e.uid})">Dismount</button>
      <button class="icon-btn" onclick="removeElement('${key}',${e.uid})">✕</button>
    </li>
  `;}).join("");
}

function renderSRList(key){
  const level = state[key].level;
  const srs = SR_DEFS[key][level];
  const container = document.getElementById(`${key}-srList`);
  if(!state[key].srAnswers[level]) state[key].srAnswers[level] = srs.map(()=>true);
  container.innerHTML = srs.map((label,i)=>`
    <label style="display:flex;align-items:flex-start;gap:8px;margin-bottom:8px;font-size:.88rem;">
      <input type="checkbox" ${state[key].srAnswers[level][i] ? "checked":""} onchange="toggleSR('${key}',${i})" style="margin-top:3px;">
      <span>${label}</span>
    </label>
  `).join("");
}
function toggleSR(key, idx){
  pushHistory(key);
  const level = state[key].level;
  state[key].srAnswers[level][idx] = !state[key].srAnswers[level][idx];
  renderScore(key);
}

function renderBonusList(key){
  const level = state[key].level;
  const container = document.getElementById(`${key}-bonusList`);
  const defs = (BONUS_DEFS[key] && BONUS_DEFS[key][level]) || [];
  if(!defs.length){
    container.innerHTML = `<p class="skill-meta">No bonus is available at Level ${level}.</p>`;
    return;
  }
  if(!state[key].bonusAnswers[level]) state[key].bonusAnswers[level] = defs.map(()=>0); // 0=no,1=yes,2=alt(yes+)
  container.innerHTML = defs.map((b,i)=>{
    const answer = state[key].bonusAnswers[level][i];
    let options = `<option value="0" ${answer===0?"selected":""}>No</option><option value="1" ${answer===1?"selected":""}>Yes (+${b.val.toFixed(2)})</option>`;
    if(b.altVal) options += `<option value="2" ${answer===2?"selected":""}>Yes, stronger (+${b.altVal.toFixed(2)})</option>`;
    return `
      <div style="margin-bottom:12px;font-size:.88rem;">
        <div style="margin-bottom:4px;">${b.q}</div>
        <select onchange="setBonusAnswer('${key}',${i},this.value)">${options}</select>
      </div>`;
  }).join("");
}
function setBonusAnswer(key, idx, val){
  pushHistory(key);
  state[key].bonusAnswers[state[key].level][idx] = parseInt(val,10);
  renderScore(key);
}

function renderScore(key){
  const level = state[key].level;
  const els = state[key].els;

  document.getElementById(`${key}-baseSV`).textContent = BASE_SV[level].toFixed(2);
  document.getElementById(`${key}-lvlLbl`).textContent = level;
  document.getElementById(`${key}-lvlLbl2`).textContent = level;
  document.getElementById(`${key}-bonusAvail`).textContent = BONUS_MAX[level]>0 ? `Up to +${BONUS_MAX[level].toFixed(2)} bonus is available.` : "No bonus is available at this level.";

  // VP sum (capped letters), missing VP = shortfall vs target
  let vpSum = els.reduce((s,e)=> s + DV_VALUE[creditedLetter(key,e.skill)], 0);
  const target = VP_TARGET[level];
  const vpCredited = Math.min(vpSum, target);
  const vpMissing = Math.max(0, target - vpSum);

  // Missing SR
  const srAnswers = state[key].srAnswers[level] || SR_DEFS[key][level].map(()=>true);
  const missingSRCount = srAnswers.filter(a=>!a).length;
  const srMiss = missingSRCount * 0.5;

  // No dismount
  const noDmt = state[key].noDismount ? 0.3 : 0;

  // Restricted elements
  const restrictedMiss = (state[key].restrictedCount||0) * 0.5;

  // Bonus
  const defs = (BONUS_DEFS[key] && BONUS_DEFS[key][level]) || [];
  const bAnswers = state[key].bonusAnswers[level] || defs.map(()=>0);
  let bonusRaw = 0;
  defs.forEach((b,i)=>{
    const a = bAnswers[i];
    if(a===1) bonusRaw += b.val;
    else if(a===2) bonusRaw += b.altVal;
  });
  const bonusCapped = Math.min(bonusRaw, BONUS_MAX[level]);

  const total = Math.min(10, BASE_SV[level] - vpMissing - srMiss - noDmt - restrictedMiss + bonusCapped);

  document.getElementById(`${key}-base`).textContent = BASE_SV[level].toFixed(3);
  document.getElementById(`${key}-vp`).textContent = vpCredited.toFixed(3) + " / " + target.toFixed(2);
  document.getElementById(`${key}-vpmiss`).textContent = "−"+vpMissing.toFixed(3);
  document.getElementById(`${key}-srmiss`).textContent = "−"+srMiss.toFixed(3);
  document.getElementById(`${key}-nodmt`).textContent = "−"+noDmt.toFixed(3);
  document.getElementById(`${key}-restricted`).textContent = "−"+restrictedMiss.toFixed(3);
  document.getElementById(`${key}-bonus`).textContent = "+"+bonusCapped.toFixed(3);
  document.getElementById(`${key}-total`).textContent = total.toFixed(3);

  const noteEl = document.getElementById(`${key}-extraBonusNote`);
  if(level===10 && bonusRaw >= LEVEL10_EXTRA_BONUS_THRESHOLD){
    noteEl.textContent = `Eligible for the Level 10 extra +0.10 (flashed separately, not added to SV) — confirm the routine includes a qualifying "E" element.`;
  } else {
    noteEl.textContent = "";
  }
}

// ---------------- VAULT ----------------
function buildVaultView(){
  const container = document.getElementById("view-VT");
  container.innerHTML = `
    <h1>Vault — Start Value</h1>
    <p class="lede">Vault has no Special Requirements or element-building — the Start Value is the fixed table value of the specific vault performed, per your level's allowed vault chart.</p>
    <div class="card">
      <div class="step-title"><span class="step-num">1</span><h3 style="margin:0;">Choose your level</h3></div>
      <div class="tabs" id="VT-levelTabs">
        ${LEVELS.map(l=>`<div class="tab ${l===state.VT.level?'active':''}" data-level="${l}">Level ${l}</div>`).join("")}
      </div>
    </div>
    <div class="card">
      <h3>Select your vault</h3>
      <input type="text" id="VT-search" placeholder="Search vaults...">
      <div class="vault-table-wrap" id="VT-list"></div>
    </div>
    <div class="card score-panel">
      <h3>Start Value</h3>
      <div class="score-big" id="VT-score">0.000</div>
      <div class="score-sub" id="VT-pickedName">No vault selected yet</div>
      <div class="breakdown-row" id="VT-bonusRow" style="display:none;"><span class="lbl">Level 10 successful-vault bonus (flashed, not in SV)</span><span class="val">+0.10</span></div>
    </div>
  `;
  container.querySelector("#VT-levelTabs").addEventListener("click",(e)=>{
    const t = e.target.closest(".tab"); if(!t) return;
    state.VT.level = parseInt(t.dataset.level,10);
    state.VT.picked = null;
    container.querySelectorAll("#VT-levelTabs .tab").forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    renderVaultChart("");
    document.getElementById("VT-score").textContent = "0.000";
    document.getElementById("VT-pickedName").textContent = "No vault selected yet";
    document.getElementById("VT-bonusRow").style.display = "none";
  });
  container.querySelector("#VT-search").addEventListener("input",(e)=> renderVaultChart(e.target.value));
  renderVaultChart("");
}

function chartForLevel(level){
  if(level===6||level===7) return [{group:`Level ${level} — only these vaults are allowed`, vaults: VAULT_L6_L7.filter(v=>v.levels.includes(level))}];
  if(level===8) return [{group:"Level 8 — allowed vaults (Groups 1/3/4/5)", vaults: VAULT_L8}];
  if(level===9) return VAULT_L9;
  return VAULT_L10;
}

function renderVaultChart(term){
  const level = state.VT.level;
  const chart = chartForLevel(level);
  const el = document.getElementById("VT-list");
  el.innerHTML = chart.map(g=>{
    const rows = g.vaults.filter(v=> v.name.toLowerCase().includes((term||"").toLowerCase()) || v.code.includes(term||""));
    if(!rows.length) return "";
    return `<div class="vgroup-title">${g.group}</div>` + rows.map(v=>`
      <div class="skill-row">
        <div><span class="skill-name">${v.code} — ${v.name}</span></div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="skill-meta">${v.val.toFixed(2)}${v.noBonus?" (no L10 bonus)":""}</span>
          <button class="add-btn" onclick='pickVault(${JSON.stringify(v)})'>Select</button>
        </div>
      </div>`).join("");
  }).join("");
}

function pickVault(v){
  state.VT.picked = v;
  document.getElementById("VT-score").textContent = v.val.toFixed(3);
  document.getElementById("VT-pickedName").textContent = `${v.code} — ${v.name}`;
  const eligible = state.VT.level===10 && v.val>=10.0 && !v.noBonus;
  document.getElementById("VT-bonusRow").style.display = eligible ? "flex":"none";
}

buildVaultView();
