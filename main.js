// main.js — Sawadee Baht: Thai Restaurant Idle Simulator
// Game state, economy, save/load, offline earnings, UI rendering and sound.
// The 3D visuals live in render.js; this file is the "game designer" layer.

import { createRestaurant } from "./render.js";

const SAVE_KEY = "sawadeeBaht.save.v1";
const MAX_OFFLINE_SECONDS = 4 * 3600; // cap offline earnings at 4 hours
const MIN_OFFLINE_NOTICE = 25; // don't nag on quick reloads

const STATION_DEFS = [
  { name: "Pad Thai", icon: "🍜", baseCookTime: 2.0, baseValue: 5, unlockCost: 0 },
  { name: "Tom Yum Soup", icon: "🍲", baseCookTime: 4.0, baseValue: 18, unlockCost: 150 },
  { name: "Green Curry", icon: "🍛", baseCookTime: 6.0, baseValue: 55, unlockCost: 800 },
  { name: "Mango Sticky Rice", icon: "🥭", baseCookTime: 10.0, baseValue: 160, unlockCost: 4000 },
  { name: "Thai Iced Tea", icon: "🧋", baseCookTime: 15.0, baseValue: 500, unlockCost: 20000 },
];
const MAX_CHEFS = 8;

function freshState() {
  return {
    money: 0,
    totalEarned: 0,
    franchisePoints: 0,
    prestigeThreshold: 50000,
    muted: false,
    lastSave: Date.now(),
    stations: STATION_DEFS.map((d, i) => ({
      unlocked: i === 0,
      level: 1,
      speedLevel: 1,
      chefs: 0,
      manualCooldown: 0,
    })),
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: freshState(), offlineSeconds: 0 };
    const saved = JSON.parse(raw);
    const state = freshState();
    Object.assign(state, saved);
    state.stations = STATION_DEFS.map((d, i) => {
      const s = saved.stations && saved.stations[i];
      return s
        ? { unlocked: !!s.unlocked, level: s.level || 1, speedLevel: s.speedLevel || 1, chefs: s.chefs || 0, manualCooldown: 0 }
        : { unlocked: i === 0, level: 1, speedLevel: 1, chefs: 0, manualCooldown: 0 };
    });
    const elapsed = Math.max(0, (Date.now() - (saved.lastSave || Date.now())) / 1000);
    return { state, offlineSeconds: Math.min(elapsed, MAX_OFFLINE_SECONDS), rawElapsed: elapsed };
  } catch (e) {
    console.warn("Save load failed, starting fresh.", e);
    return { state: freshState(), offlineSeconds: 0 };
  }
}

function saveState(state) {
  state.lastSave = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

// ---------- economy helpers ----------
function franchiseMultiplier(state) {
  return 1 + state.franchisePoints * 0.12;
}
function stationValue(def, s) {
  return def.baseValue * (1 + 0.18 * (s.level - 1));
}
function stationCookTime(def, s) {
  return Math.max(0.4, def.baseCookTime * Math.pow(0.92, s.speedLevel - 1));
}
function stationAutoRate(def, s, state) {
  if (!s.unlocked || s.chefs <= 0) return 0;
  return (s.chefs * stationValue(def, s) * franchiseMultiplier(state)) / stationCookTime(def, s);
}
function totalRate(state) {
  return STATION_DEFS.reduce((sum, def, i) => sum + stationAutoRate(def, state.stations[i], state), 0);
}
function upgradeCost(def, s) {
  return Math.round(def.baseValue * 2 * Math.pow(1.16, s.level - 1));
}
function speedCost(def, s) {
  return Math.round(def.baseValue * 5 * Math.pow(1.22, s.speedLevel - 1));
}
function hireCost(def, s) {
  return Math.round(def.baseValue * 10 * Math.pow(1.65, s.chefs));
}

function formatMoney(n) {
  const sign = n < 0 ? "-" : "";
  n = Math.abs(n);
  if (n < 1000) return sign + "฿" + Math.floor(n).toLocaleString();
  const units = ["K", "M", "B", "T", "Qa", "Qi"];
  let u = -1;
  while (n >= 1000 && u < units.length - 1) {
    n /= 1000;
    u++;
  }
  return sign + "฿" + n.toFixed(2) + units[u];
}

// ---------- sound (tiny WebAudio blips, no external files) ----------
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
function blip(freq, duration, type = "sine", gain = 0.08, state) {
  if (!state || state.muted) return;
  try {
    const ctx = ensureAudio();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = gain;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (e) {
    /* ignore audio errors */
  }
}
function sfxCook(state) {
  blip(520, 0.12, "triangle", 0.06, state);
}
function sfxCash(state) {
  blip(880, 0.1, "square", 0.05, state);
  setTimeout(() => blip(1320, 0.12, "square", 0.05, state), 60);
}
function sfxUnlock(state) {
  blip(660, 0.15, "sawtooth", 0.05, state);
  setTimeout(() => blip(990, 0.2, "sawtooth", 0.05, state), 100);
}
function sfxPrestige(state) {
  [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => blip(f, 0.2, "sine", 0.06, state), i * 90));
}

// ---------- boot ----------
const { state, offlineSeconds, rawElapsed } = loadState();

const canvas = document.getElementById("scene");
const labelsLayer = document.getElementById("labels");

const restaurant = createRestaurant(canvas, {
  onStationTap: (i) => manualCook(i),
});

STATION_DEFS.forEach((def, i) => {
  restaurant.setLocked(i, !state.stations[i].unlocked);
  restaurant.setChefCount(i, state.stations[i].chefs);
});

// Offline earnings
if (rawElapsed > MIN_OFFLINE_NOTICE) {
  const earned = totalRate(state) * offlineSeconds;
  if (earned > 0.01) {
    state.money += earned;
    state.totalEarned += earned;
    const hrs = offlineSeconds / 3600;
    document.getElementById("offlineText").textContent =
      `You were away for about ${hrs < 1 ? Math.round(offlineSeconds / 60) + " min" : hrs.toFixed(1) + " hr"}. ` +
      `Your chefs kept cooking and earned ${formatMoney(earned)}!`;
    document.getElementById("offlineModal").classList.remove("hidden");
  }
}
document.getElementById("offlineClose").addEventListener("click", () => {
  document.getElementById("offlineModal").classList.add("hidden");
});

// ---------- floating text helper ----------
function spawnFloatText(stationIndex, text, isAuto) {
  const pos = restaurant.stationScreenPos(stationIndex);
  if (!pos.visible) return;
  const el = document.createElement("div");
  el.className = "float-text" + (isAuto ? " auto" : "");
  el.style.left = pos.x + (Math.random() * 20 - 10) + "px";
  el.style.top = pos.y + "px";
  el.textContent = text;
  labelsLayer.appendChild(el);
  el.addEventListener("animationend", () => el.remove());
}

let autoTextAccumulator = STATION_DEFS.map(() => 0);

// ---------- manual cook ----------
function manualCook(index) {
  const def = STATION_DEFS[index];
  const s = state.stations[index];
  if (!s.unlocked) {
    toast(`Unlock ${def.name} first! Costs ${formatMoney(def.unlockCost)}`);
    return;
  }
  if (s.manualCooldown > 0) return;
  const cookTime = stationCookTime(def, s);
  s.manualCooldown = Math.max(0.45, cookTime * 0.55);
  const value = stationValue(def, s) * franchiseMultiplier(state);
  state.money += value;
  state.totalEarned += value;
  restaurant.bounce(index);
  spawnFloatText(index, "+" + formatMoney(value), false);
  sfxCook(state);
  renderStations();
}

// ---------- purchases ----------
function buyUpgrade(index) {
  const def = STATION_DEFS[index];
  const s = state.stations[index];
  const cost = upgradeCost(def, s);
  if (state.money < cost || !s.unlocked) return;
  state.money -= cost;
  s.level++;
  sfxCash(state);
  toast(`${def.name} upgraded to level ${s.level}!`);
  renderStations();
}
function buySpeed(index) {
  const def = STATION_DEFS[index];
  const s = state.stations[index];
  const cost = speedCost(def, s);
  if (state.money < cost || !s.unlocked) return;
  state.money -= cost;
  s.speedLevel++;
  sfxCash(state);
  toast(`${def.name} is cooking faster!`);
  renderStations();
}
function buyHire(index) {
  const def = STATION_DEFS[index];
  const s = state.stations[index];
  if (s.chefs >= MAX_CHEFS) return;
  const cost = hireCost(def, s);
  if (state.money < cost || !s.unlocked) return;
  state.money -= cost;
  s.chefs++;
  restaurant.setChefCount(index, s.chefs);
  sfxCash(state);
  toast(`Hired a chef for ${def.name}!`);
  renderStations();
}
function buyUnlock(index) {
  const def = STATION_DEFS[index];
  const s = state.stations[index];
  if (s.unlocked || state.money < def.unlockCost) return;
  state.money -= def.unlockCost;
  s.unlocked = true;
  restaurant.setLocked(index, false);
  sfxUnlock(state);
  toast(`${def.name} unlocked! ${def.icon}`);
  renderStations();
}

// ---------- prestige ----------
function prestigeGain() {
  return Math.floor(Math.sqrt(Math.max(0, state.totalEarned) / 2000));
}
function doPrestige() {
  const gain = prestigeGain();
  if (gain <= 0) return;
  if (!confirm(`Expand your franchise?\n\nYou'll gain +${gain} Franchise Points (permanent +${(gain * 12)}% bonus), but your money and kitchen upgrades will reset.`)) {
    return;
  }
  state.franchisePoints += gain;
  state.money = 0;
  state.totalEarned = 0;
  state.prestigeThreshold *= 4;
  state.stations = STATION_DEFS.map((d, i) => ({ unlocked: i === 0, level: 1, speedLevel: 1, chefs: 0, manualCooldown: 0 }));
  STATION_DEFS.forEach((d, i) => {
    restaurant.setLocked(i, !state.stations[i].unlocked);
    restaurant.setChefCount(i, 0);
  });
  sfxPrestige(state);
  toast(`🏯 Franchise expanded! +${gain} points`);
  renderStations();
}

// ---------- toast ----------
function toast(msg) {
  const layer = document.getElementById("toastLayer");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1900);
}

// ---------- UI rendering ----------
const stationListEl = document.getElementById("stationList");
let uiDirty = true;

function renderStations() {
  uiDirty = true;
}

function buildStationHTML() {
  return STATION_DEFS.map((def, i) => {
    const s = state.stations[i];
    if (!s.unlocked) {
      return `
      <div class="station-card locked" data-i="${i}">
        <div class="sc-head">
          <div class="sc-icon">🔒</div>
          <div class="sc-name">${def.name}</div>
          <div class="sc-lvl">${def.icon}</div>
        </div>
        <div class="sc-actions">
          <button class="sc-btn unlock" data-action="unlock" data-i="${i}">Unlock — ${formatMoney(def.unlockCost)}</button>
        </div>
      </div>`;
    }
    const value = stationValue(def, s);
    const rate = stationAutoRate(def, s, state);
    return `
    <div class="station-card" data-i="${i}">
      <div class="sc-head">
        <div class="sc-icon">${def.icon}</div>
        <div class="sc-name">${def.name}<div class="sc-lvl">Lv.${s.level} · Spd.${s.speedLevel} · 👨‍🍳${s.chefs}/${MAX_CHEFS}</div></div>
      </div>
      <div class="sc-rate">${formatMoney(value)}/dish ${rate > 0 ? "· " + formatMoney(rate) + "/s auto" : ""}</div>
      <div class="sc-actions">
        <button class="sc-btn cook" data-action="cook" data-i="${i}">🍳<b>Cook</b></button>
        <button class="sc-btn" data-action="upgrade" data-i="${i}" ${state.money < upgradeCost(def, s) ? "disabled" : ""}>⬆️ Value<b>${formatMoney(upgradeCost(def, s))}</b></button>
        <button class="sc-btn" data-action="speed" data-i="${i}" ${state.money < speedCost(def, s) ? "disabled" : ""}>⚡ Speed<b>${formatMoney(speedCost(def, s))}</b></button>
        <button class="sc-btn" data-action="hire" data-i="${i}" ${s.chefs >= MAX_CHEFS ? "disabled" : state.money < hireCost(def, s) ? "disabled" : ""}>👨‍🍳 Hire<b>${s.chefs >= MAX_CHEFS ? "MAX" : formatMoney(hireCost(def, s))}</b></button>
      </div>
    </div>`;
  }).join("");
}

stationListEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const i = parseInt(btn.dataset.i, 10);
  const action = btn.dataset.action;
  if (action === "cook") manualCook(i);
  else if (action === "upgrade") buyUpgrade(i);
  else if (action === "speed") buySpeed(i);
  else if (action === "hire") buyHire(i);
  else if (action === "unlock") buyUnlock(i);
});

document.getElementById("prestigeBtn").addEventListener("click", doPrestige);
document.getElementById("resetBtn").addEventListener("click", () => {
  if (confirm("Reset ALL progress? This cannot be undone.")) {
    localStorage.removeItem(SAVE_KEY);
    location.reload();
  }
});
document.getElementById("muteBtn").addEventListener("click", () => {
  state.muted = !state.muted;
  document.getElementById("muteBtn").textContent = state.muted ? "🔇" : "🔊";
  ensureAudio();
});
document.getElementById("menuToggle").addEventListener("click", () => {
  document.getElementById("panel").classList.toggle("collapsed");
});

// ---------- game loop ----------
let lastTick = performance.now();
let uiTimer = 0;
let saveTimer = 0;

function gameTick() {
  const now = performance.now();
  const dt = Math.min((now - lastTick) / 1000, 0.25);
  lastTick = now;

  // auto income (continuous)
  const rate = totalRate(state);
  if (rate > 0) {
    const earned = rate * dt;
    state.money += earned;
    state.totalEarned += earned;
  }

  // manual cooldowns
  state.stations.forEach((s) => {
    if (s.manualCooldown > 0) s.manualCooldown = Math.max(0, s.manualCooldown - dt);
  });

  // occasional auto-cook visual bounce + floating text for stations with chefs
  STATION_DEFS.forEach((def, i) => {
    const s = state.stations[i];
    if (!s.unlocked || s.chefs <= 0) return;
    autoTextAccumulator[i] += dt;
    const cycle = stationCookTime(def, s);
    if (autoTextAccumulator[i] >= cycle) {
      autoTextAccumulator[i] -= cycle;
      restaurant.bounce(i);
      const batch = s.chefs * stationValue(def, s) * franchiseMultiplier(state);
      spawnFloatText(i, "+" + formatMoney(batch), true);
    }
  });

  // UI refresh (throttled)
  uiTimer += dt;
  if (uiTimer > 0.25 || uiDirty) {
    uiTimer = 0;
    uiDirty = false;
    document.getElementById("moneyDisplay").textContent = formatMoney(state.money);
    document.getElementById("rateDisplay").textContent = "+" + formatMoney(totalRate(state)) + "/s";
    document.getElementById("franchiseBadge").textContent = "x" + franchiseMultiplier(state).toFixed(2);
    const gain = prestigeGain();
    const bar = document.getElementById("prestigeBar");
    if (state.totalEarned >= state.prestigeThreshold * 0.1 || state.franchisePoints > 0) {
      bar.classList.remove("hidden");
      document.getElementById("prestigeBtn").disabled = gain <= 0;
      document.getElementById("prestigeInfo").textContent =
        gain > 0 ? `+${gain} points available` : `Earn ${formatMoney(state.prestigeThreshold / 10)} lifetime to unlock points`;
    }
    stationListEl.innerHTML = buildStationHTML();
  }

  saveTimer += dt;
  if (saveTimer > 5) {
    saveTimer = 0;
    saveState(state);
  }

  requestAnimationFrame(gameTick);
}
requestAnimationFrame(gameTick);

// persist on hide/unload so offline-earnings timing is accurate
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") saveState(state);
});
window.addEventListener("pagehide", () => saveState(state));

// first paint
renderStations();
document.getElementById("moneyDisplay").textContent = formatMoney(state.money);

// hide loading splash
window.addEventListener("load", () => {
  setTimeout(() => document.getElementById("loading").classList.add("hidden"), 250);
});
// in case 'load' already fired
if (document.readyState === "complete") {
  document.getElementById("loading").classList.add("hidden");
}
