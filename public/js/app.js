// Saathi front end: the patient phone (left) and the hospital console (right) on one page.
// The patient only ever speaks; every reply is a voice note in their language.
import { LANGS, S, SAMPLES, DOCTOR_SAMPLES, DELETE_WORDS, fill } from "./i18n.js";
import { listen, stopListening, canListen, isBrave, speak, stopSpeaking, voiceFor, initLocalVoice, local } from "./speech.js";
import { DEPARTMENTS, DOCTORS, seedQueue, seedCounters } from "./seed.js";
import { startTour, stopTour, resumeTour } from "./tour.js";

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const langInfo = (code) => LANGS.find((l) => l.code === code) || LANGS[4];
const INTAKE = ["name", "age", "phone", "problem", "since", "allergies"];
const FIELD_LABEL = { name: "Name", age: "Age", phone: "Phone", problem: "Problem", since: "Since", allergies: "Allergies" };
const PREFIX = { "General Medicine": "GM", Paediatrics: "PD", Orthopaedics: "OR", ENT: "EN", Ophthalmology: "EY", Dental: "DN", Dermatology: "DM", "Obstetrics & Gynaecology": "OG", Casualty: "EM" };

// ---------------- State ----------------
const state = {
  mode: "demo",
  lang: null,
  step: "lang", // lang | consent | name..allergies | done | waiting | consult | plan | emergency | declined
  pending: null, // an answer waiting for the patient's "yes, that's right"
  retries: {},
  busy: false,
  listening: null, // "patient" | "doctor" | "dictation"
  selectedId: null,
  warnedVoices: new Set(),
  deskDept: "General Medicine", // which department's line the front desk is looking at
  role: "all", // who we're viewing as: all | patient | desk | doctor | admin (also ?view= in the URL)
  announced: {}, // queue-position updates already spoken to the live patient: { 5: true, 2: true }
  announceLater: false, // a queue update arrived while Saathi was talking; speak it when free
};
const queue = seedQueue();
const counters = seedCounters(queue);
let nextOrder = queue.length;
let patient = null; // the live patient on the phone

// ---------------- Queue order ----------------
// Who goes in next, within one department. Only "waiting" patients are in line:
// "vitals" patients are at the nursing station, "consult" ones are with the doctor.
//
// p.prio is set only when the front desk taps Priority ("elderly" | "pregnant" | null).
// p.order is arrival order (lower = came earlier).
function compareInLine(a, b) {
  const pa = a.prio ? 0 : 1;
  const pb = b.prio ? 0 : 1;
  if (pa !== pb) return pa - pb; // priority patients first...
  return a.order - b.order; // ...then first come, first served
}

const inLine = (dept) => queue.filter((p) => p.dept === dept && p.status === "waiting").sort(compareInLine);
const aheadOf = (p) => {
  const line = inLine(p.dept);
  const i = line.indexOf(p);
  return i < 0 ? null : i;
};
// Suggest priority (the desk still decides): 60+ or pregnant. Never applied automatically,
// because moving someone mid-queue is a staff call, not the AI's.
const prioSuggestion = (p) => (p.prio ? null : /pregnan/i.test(`${p.summary || ""} ${p.english?.problem || ""}`) ? "pregnant" : Number(p.age) >= 60 ? "elderly" : null);

// ---------------- API ----------------
async function api(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function loadStatus() {
  const pill = $("#modePill");
  try {
    const s = await fetch("/api/status").then((r) => r.json());
    state.mode = s.mode;
    pill.className = `chip chip-mode ${s.mode}`;
    const ears = s.voice?.stt ? "Whisper" : "";
    const mouth = s.voice?.tts?.length ? `MMS voice (${s.voice.tts.join(", ")})` : "";
    const voice = [ears, mouth].filter(Boolean).join(" + ");
    pill.textContent = s.mode === "claude" ? "Claude AI · live" : s.mode === "local" ? `Local open models · ${s.model}` : voice ? "Local voice · built-in rules" : "Offline mode · built-in rules";
    pill.title =
      (s.mode === "claude" ? `Understanding and translation by ${s.model}.` : s.mode === "local" ? `Built-in rules first; ${s.model} (running on this computer) fills gaps the rules miss. Emergencies and care plans stay on rules.` : "No AI key on this server: Saathi understands the 5 languages with built-in rules (sample lines and common phrases). With an Anthropic key it understands free-form speech.") +
      (voice ? ` Speech on this computer: ${voice}.` : "");
    if (s.mode === "local") pill.className = "chip chip-mode claude";
  } catch {
    pill.textContent = "Server offline";
  }
}

// ---------------- Toast ----------------
let toastTimer;
function toast(msg, ms = 4200) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

// ---------------- Phone: chat bubbles ----------------
const chat = $("#chat");
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';

function wave(n = 26, seed = 1) {
  let out = "";
  for (let i = 0; i < n; i++) {
    const h = 6 + Math.abs(Math.sin((i + 1) * 1.7 * seed) * 18);
    out += `<i style="height:${h.toFixed(0)}px"></i>`;
  }
  return out;
}

function scrollChat() {
  requestAnimationFrame(() => (chat.scrollTop = chat.scrollHeight));
}

function addNode(html, dir = "in") {
  const el = document.createElement("div");
  el.className = `msg ${dir}`;
  el.innerHTML = html;
  chat.append(el);
  scrollChat();
  return el;
}

/** Saathi speaks: a voice-note bubble with the words under it. Resolves after speaking. */
async function say(text, { label = "", speakIt = true, lang = state.lang || "en", english = "", gloss = "" } = {}) {
  const secs = Math.max(2, Math.round(text.length / 14));
  const el = addNode(
    `<div class="bubble">
      ${label ? `<div class="label">${esc(label)}</div>` : ""}
      <div class="voice"><button class="play" type="button" aria-label="Play">${PLAY}</button><div class="wave">${wave(26, text.length % 7 + 1)}</div><span class="dur">0:${String(secs).padStart(2, "0")}</span></div>
      <div class="transcript">${esc(text)}</div>
      ${gloss && lang !== "en" ? `<div class="transcript gloss" title="English meaning, for viewers. Not shown to patients in the pilot.">${esc(gloss)}</div>` : ""}
      ${english ? `<div class="re-say"><button type="button" data-re="slow">🐢 ${esc(S[lang].ui.slower)}</button><button type="button" data-re="simple" ${state.mode === "claude" ? "" : 'disabled title="Needs Claude (add an API key): the built-in phrases are already as simple as they get."'}>💬 ${esc(S[lang].ui.simpler)}</button></div>` : ""}
      <div class="meta">${now()}</div>
    </div>`,
  );
  const v = $(".voice", el);
  // The patient can hear the doctor's words again, slower, or re-said in simpler words.
  $('[data-re="slow"]', el)?.addEventListener("click", async () => {
    v.classList.add("playing");
    await speak(text, langInfo(lang).speech, { rate: 0.68 });
    v.classList.remove("playing");
  });
  $('[data-re="simple"]', el)?.addEventListener("click", async (e) => {
    if (state.busy) return;
    e.currentTarget.disabled = true;
    try {
      const r = await api("/api/translate", { text: english, from: "en", to: lang, simple: true });
      patient?.log.push({ who: "doctor", main: english, sub: r.text, back: `Simpler wording, asked for by the patient. Back-translation: ${r.back_translation}` });
      render();
      await say(r.text, { label: `${S[lang].doctorSays} · ${S[lang].ui.simpler}`, lang });
    } catch (err) {
      toast(err.message);
    }
  });
  const play = async () => {
    v.classList.add("playing");
    const r = await speak(text, langInfo(lang).speech);
    v.classList.remove("playing");
    if (r.reason === "no-voice" && !state.warnedVoices.has(lang) && !document.body.classList.contains("touring")) {
      state.warnedVoices.add(lang);
      toast(`No ${langInfo(lang).english} voice is installed on this computer, so Saathi's reply is shown as text. On a Mac: System Settings › Accessibility › Spoken Content › System voice › Manage voices.`, 7000);
    }
  };
  $(".play", el).addEventListener("click", play);
  if (speakIt) await play();
  return el;
}

function addPatientBubble(text, english = "") {
  const secs = Math.max(1, Math.round(text.length / 12));
  return addNode(
    `<div class="bubble">
      <div class="voice"><button class="play" type="button" aria-label="Voice note" tabindex="-1">${PLAY}</button><div class="wave">${wave(24, text.length % 5 + 2)}</div><span class="dur">0:${String(secs).padStart(2, "0")}</span></div>
      <div class="transcript">${esc(text)}</div>
      ${english ? `<div class="transcript en">${esc(english)}</div>` : ""}
      <div class="meta">${now()} <span class="ticks">✓✓</span></div>
    </div>`,
    "out",
  );
}

function showLanguagePicker() {
  addNode(`<div class="day-pill">Today</div>`).className = "msg day";
  const el = addNode(
    `<div class="bubble">
      <div class="label">Saathi · Govt. Hospital Hosur</div>
      <div>வணக்கம் · ನಮಸ್ಕಾರ · నమస్కారం · नमस्ते · Hello</div>
      <div class="transcript en">Tap your language once. After that, just speak.</div>
      <div class="lang-grid">${LANGS.map((l) => `<button class="lang-tile" type="button" data-lang="${l.code}"><b>${l.native}</b><small>${l.english}</small></button>`).join("")}</div>
    </div>`,
  );
  el.querySelectorAll(".lang-tile").forEach((b) => b.addEventListener("click", () => chooseLanguage(b.dataset.lang)));
}

// ---------------- Mic + composer ----------------
const micBtn = $("#micBtn");
const micLabel = $("#micLabel");
const sampleBtn = $("#sampleBtn");
let interimEl = null;

function setMic(mode) {
  micBtn.classList.remove("listening", "busy", "invite");
  const ui = S[state.lang || "en"].ui;
  micBtn.disabled = mode === "off";
  sampleBtn.disabled = mode === "off" || mode === "busy";
  if (mode === "listening") {
    micBtn.classList.add("listening");
    micLabel.textContent = ui.listening;
  } else if (mode === "busy") {
    micBtn.classList.add("busy");
    micBtn.disabled = true;
    micLabel.textContent = ui.thinking;
  } else if (mode === "invite") {
    micBtn.classList.add("invite");
    micLabel.textContent = ui.tap;
  } else if (mode === "idle") {
    micLabel.textContent = ui.tap;
  } else {
    micLabel.textContent = state.step === "lang" ? "Choose a language" : "";
  }
}

function speechHelp(err) {
  const tail = " You can also use the ∿ sample or ⌨ keyboard buttons.";
  if (err.code === "not-allowed") return "Microphone is blocked. Allow mic access for this site in the address bar." + tail;
  if (err.code === "audio-capture") return "No microphone was found on this computer." + tail;
  if (err.code === "network") return isBrave ? "Brave doesn't provide speech recognition. Open Saathi in Google Chrome." + tail : "Chrome's speech service couldn't be reached. Check the internet connection and try again." + tail;
  if (err.code === "language-not-supported") return "This browser can't recognise that language yet." + tail;
  return "Speech recognition isn't available in this browser. Open Saathi in Google Chrome." + tail;
}

async function patientListen() {
  if (state.listening === "patient") return stopListening();
  if (state.busy || !state.lang) return;
  stopSpeaking();
  stopOtherListening();
  state.listening = "patient";
  setMic("listening");
  interimEl = addNode(`<span>…</span>`, "out");
  interimEl.className = "interim";
  try {
    const text = await listen({ lang: langInfo(state.lang).speech, onInterim: (t) => interimEl && (interimEl.textContent = t || "…") });
    interimEl?.remove();
    interimEl = null;
    if (state.listening === "patient") state.listening = null;
    await handleUtterance(text);
  } catch (err) {
    interimEl?.remove();
    interimEl = null;
    if (state.listening === "patient") state.listening = null;
    setMic("idle");
    toast(speechHelp(err), 7000);
    openTyping();
  }
}

function stopOtherListening() {
  if (state.listening) stopListening();
}

micBtn.addEventListener("click", () => (ensureDevice(), patientListen()));
sampleBtn.addEventListener("click", () => {
  ensureDevice();
  if (!state.lang || state.busy) return;
  const key = state.pending ? "confirm" : state.step;
  const line = SAMPLES[state.lang]?.[key] ?? SAMPLES.en[key];
  if (line) handleUtterance(line);
});

function openTyping() {
  if (!state.lang) return;
  $("#typeForm").hidden = false;
  $("#typeInput").focus();
}
$("#typeBtn").addEventListener("click", () => ($("#typeForm").hidden ? openTyping() : ($("#typeForm").hidden = true)));
$("#typeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = $("#typeInput").value.trim();
  $("#typeInput").value = "";
  $("#typeForm").hidden = true;
  if (v) handleUtterance(v);
});

// ---------------- Conversation flow ----------------
const L = () => S[state.lang];

async function chooseLanguage(code) {
  if (state.lang) return;
  state.lang = code;
  chat.querySelectorAll(".lang-tile").forEach((b) => {
    b.disabled = true;
    if (b.dataset.lang === code) b.style.borderColor = "var(--primary)";
  });
  addPatientBubble(langInfo(code).native);
  patient = {
    id: "live",
    live: true,
    token: "…",
    name: "New patient",
    age: "",
    lang: code,
    status: "intake",
    dept: "",
    answers: {},
    english: {},
    transcripts: {},
    confidence: {},
    log: [],
    dictation: "",
    plan: null,
  };
  patient.startedAt = Date.now();
  queue.unshift(patient);
  state.selectedId = "live";
  if (state.mode !== "claude") prepareDeviceTranslation(code);
  state.step = "consent";
  render();
  await ask("consent");
}

/** Say one of the fixed phrases in the patient's language, with its English meaning for viewers. */
function sayKey(key, vars = {}, opts = {}) {
  const lang = opts.lang || state.lang;
  return say(fill(S[lang][key], vars), { ...opts, lang, gloss: fill(S.en[key], vars) });
}

async function ask(key, vars) {
  setMic("busy");
  await sayKey(key, vars);
  setMic(["declined", "emergency"].includes(state.step) ? "off" : "invite");
}

async function handleUtterance(text) {
  if (!state.lang || state.busy) return;
  text = String(text || "").trim();
  const intaking = state.step === "consent" || INTAKE.includes(state.step);
  if (!text) {
    if (intaking) {
      bumpRetry(state.pending ? "confirm" : state.step);
      return ask("retry");
    }
    return setMic("idle");
  }
  addPatientBubble(text);
  if (isDeleteRequest(text)) return deleteMyData();
  state.busy = true;
  setMic("busy");
  try {
    if (intaking) await intakeTurn(text);
    else if (state.step === "waiting" || state.step === "done") await sayKey("waiting");
    else if (state.step === "consult") await patientToDoctor(text);
    else if (state.step === "plan") await askAboutPlan(text);
    else if (state.step === "emergency") await sayKey("emergency");
  } catch (err) {
    console.error(err);
    toast(`Something went wrong: ${err.message}`);
  } finally {
    state.busy = false;
    if (!["declined", "emergency", "deleted"].includes(state.step)) setMic(state.step === "waiting" ? "idle" : "invite");
    render();
    if (state.announceLater) setTimeout(announceQueue, 300);
  }
}

// ---------------- Patient rights: erase my data, reach a human ----------------
// Only a short command counts ("delete", "ಡಿಲೀಟ್ ಮಾಡಿ"), so a long sentence that happens to contain
// the word still goes through the normal flow, where the emergency check runs first.
function isDeleteRequest(text) {
  const t = text.toLowerCase();
  return t.split(/\s+/).length <= 5 && DELETE_WORDS.some((w) => t.includes(w));
}

async function deleteMyData() {
  stopSpeaking();
  const lang = state.lang;
  const token = patient?.token;
  // Remove every trace kept on this page: queue row, answers, transcripts, plan, alerts, chat.
  const i = queue.indexOf(patient);
  if (i >= 0) queue.splice(i, 1);
  // An active emergency alert stays: staff still have to reach this person. Everything else goes.
  document.querySelectorAll(`#alerts [data-pid="live"]:not(.acked)`).forEach((el) => (el.classList.contains("staff") || state.step !== "emergency" ? el.remove() : el.removeAttribute("data-pid")));
  patient = null;
  Object.assign(state, { step: "deleted", pending: null, selectedId: null, retries: {}, announced: {} });
  chat.innerHTML = "";
  $("#detail").innerHTML = EMPTY_DETAIL;
  render();
  toast(`Patient ${token && token !== "…" ? token + " " : ""}asked to delete their data. Their record was erased from this console.`, 6000);
  setMic("off");
  await sayKey("deleted", {}, { lang });
  setMic("off");
}

async function askForStaff() {
  if (!state.lang || state.step === "deleted") return;
  stopSpeaking();
  const el = document.createElement("div");
  el.className = "alert staff";
  el.dataset.pid = "live";
  el.innerHTML = `<div class="siren">🙋</div><div><h3>Patient asks for a staff member</h3><p class="en">${esc(patient?.name || "New patient")} · token ${esc(patient?.token || "—")} · ${esc(langInfo(state.lang).english)} speaker · ${now()}</p></div><button class="btn btn-outline btn-sm" type="button">On my way</button>`;
  $("#alerts").prepend(el);
  $("button", el).addEventListener("click", (e) => {
    el.classList.add("acked");
    e.target.textContent = "Helping";
    e.target.disabled = true;
  });
  await sayKey("staff");
}

function bumpRetry(field) {
  state.retries[field] = (state.retries[field] || 0) + 1;
  return state.retries[field];
}

async function intakeTurn(text) {
  const field = state.pending ? "confirm" : state.step;
  const res = await api("/api/intake", { lang: state.lang, field, transcript: text, context: patient.answers });
  patient.source = res.source;

  if (res.emergency?.flag) return triggerEmergency(res.emergency.reason_en, text);

  if (field === "confirm") {
    const p = state.pending;
    if (res.yes === true) {
      commit(p.field, p.res, p.text);
      state.pending = null;
      return nextQuestion();
    }
    // People answer naturally: "இல்லை, 98450 12346" or just repeat the value. Try reading the
    // reply as a fresh answer to the same question before asking for a plain yes/no.
    const canCorrect = res.yes === null || ["phone", "age", "since", "name"].includes(p.field);
    if (canCorrect) {
      const again = await api("/api/intake", { lang: state.lang, field: p.field, transcript: text, context: patient.answers });
      if (again.emergency?.flag) return triggerEmergency(again.emergency.reason_en, text);
      const usable = again.understood && again.confidence !== "low" && again.value && (p.field !== "phone" || String(again.value).length === 10);
      if (usable && String(again.value) === String(p.res.value) && res.yes !== false) {
        commit(p.field, p.res, p.text); // they repeated the same value: that's a yes
        state.pending = null;
        return nextQuestion();
      }
      if (usable && String(again.value) !== String(p.res.value)) {
        state.pending = null;
        return readBack(p.field, again, text);
      }
    }
    if (res.yes === false) {
      state.pending = null;
      return ask(p.field);
    }
    return ask("yesNo");
  }

  if (field === "consent") {
    if (res.yes === true) {
      patient.consent = true;
      state.step = "name";
      render();
      return ask("name");
    }
    if (res.yes === false) {
      state.step = "declined";
      patient.status = "declined";
      render();
      return ask("declined");
    }
    return ask("yesNo");
  }

  if (!res.understood || res.confidence === "low") {
    if (bumpRetry(field) < 2) return ask("retry");
    commit(field, { ...res, confidence: "low", value: res.value || text, english: res.english || `(unclear) ${text}` }, text);
    await sayKey("staffCheck");
    return nextQuestion();
  }

  const isNone = /^no known allergies/i.test(res.value || "");
  const needsReadback = field === "phone" || field === "since" || (field === "allergies" && !isNone) || res.confidence === "medium";
  if (needsReadback) return readBack(field, res, text);
  commit(field, res, text);
  return nextQuestion();
}

async function readBack(field, res, text) {
  state.pending = { field, res, text };
  showPending(field, res, text);
  const v = field === "phone" ? spacedPhone(res.value) : field === "since" ? `${patient.transcripts.problem || ""}, ${text}` : text;
  const line = res.readback_native || fill(field === "phone" ? L().readbackPhone : L().readbackSaid, { v });
  setMic("busy");
  const enV = field === "phone" ? spacedPhone(res.value) : field === "since" ? `${patient.english.problem || ""}, ${res.english}` : res.english;
  await say(line, { gloss: fill(field === "phone" ? S.en.readbackPhone : S.en.readbackSaid, { v: enV }) });
}

const spacedPhone = (p) => (String(p).length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : String(p).split("").join(" "));

function showPending(field, res, text) {
  patient.answers[field] = res.value;
  patient.english[field] = res.english;
  patient.transcripts[field] = text;
  patient.confidence[field] = "confirming";
  render();
}

function commit(field, res, text) {
  patient.answers[field] = res.value;
  patient.english[field] = res.english;
  patient.transcripts[field] = text;
  patient.confidence[field] = res.confidence || "high";
  if (field === "name") patient.name = res.value || text;
  if (field === "age") patient.age = res.value;
  render();
}

async function nextQuestion() {
  const i = INTAKE.indexOf(state.step);
  if (i < INTAKE.length - 1) {
    state.step = INTAKE[i + 1];
    render();
    return ask(state.step);
  }
  return finishIntake();
}

async function finishIntake() {
  state.step = "done";
  render();
  const sum = await api("/api/summary", { lang: state.lang, answers: patient.answers, transcripts: patient.transcripts });
  if (sum.priority === "emergency" || sum.department === "Casualty") return triggerEmergency("Flagged during triage", patient.transcripts.problem || "");
  Object.assign(patient, {
    summary: sum.summary_en,
    keyPoints: sum.key_points_en || [],
    priority: sum.priority,
    dept: sum.department,
    room: sum.room,
    wait: sum.wait_minutes,
    status: "waiting",
    summarySource: sum.source,
  });
  const prefix = PREFIX[sum.department] || "GM";
  counters[prefix] = (counters[prefix] || 10) + 1;
  patient.token = `${prefix}-${String(counters[prefix] - 1).padStart(3, "0")}`;
  patient.isNew = true;
  patient.arrivedAt = Date.now();
  patient.registeredMs = patient.arrivedAt - patient.startedAt; // language tap → OPD token
  patient.order = nextOrder++;
  state.deskDept = patient.dept; // the desk follows the new patient's department
  state.step = "waiting";
  render();
  addTokenCard(patient);
  await sayKey("token", { token: patient.token, dept: patient.dept, room: patient.room, wait: patient.wait });
}

function qrSvg(seedText) {
  // A decorative QR-style code (prototype): deterministic pattern from the token.
  let h = 0;
  for (const c of seedText) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = 17;
  let cells = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const finder = (x < 5 && y < 5) || (x > 11 && y < 5) || (x < 5 && y > 11);
      if (finder) continue;
      h = (h * 1103515245 + 12345) >>> 0;
      if (h & 0x10000) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
  const finder = (x, y) => `<rect x="${x}" y="${y}" width="5" height="5" fill="none" stroke="#1a2420" stroke-width="1" transform="translate(.5 .5) scale(.8)"/><rect x="${x + 1.5}" y="${y + 1.5}" width="2" height="2"/>`;
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" fill="#1a2420" aria-label="QR code">${cells}${finder(0, 0)}${finder(12, 0)}${finder(0, 12)}</svg>`;
}

function addTokenCard(p) {
  const ui = L().ui;
  addNode(
    `<div class="token-card">
      <div class="token-top"><div><small>OPD ${esc(ui.token)}</small><div class="num">${esc(p.token)}</div></div><div class="hosp">Govt. Hospital, Hosur · ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</div></div>
      <div class="token-body"><div><div class="dept">${esc(p.dept)}</div><div class="room">${esc(p.room)}</div><div class="wait">⏱ ${esc(ui.wait)} ~${esc(p.wait)} ${esc(ui.mins)}</div></div>${qrSvg(p.token)}</div>
      <div class="token-foot">🔒 ${esc(ui.privacy)}</div>
    </div>`,
  );
}

// ---------------- Emergency ----------------
async function triggerEmergency(reason, text) {
  state.step = "emergency";
  state.pending = null;
  counters.EM += 1;
  Object.assign(patient, { status: "emergency", dept: "Casualty", room: "Ground floor · Casualty", token: `EM-${String(counters.EM).padStart(3, "0")}`, emergency: { reason, text, at: now() } });
  render();
  addAlert(patient);
  addNode(
    `<div class="em-card">
      <div class="em-top">⚠ CASUALTY · ${esc(L().ui.casualty)}</div>
      <div class="em-body">${esc(L().emergency)}
        <div class="em-arrow"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="17" fill="#c0392b"/><path d="M11 18h13M19 12l6 6-6 6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>Casualty · Ground floor</div>
      </div>
    </div>`,
  );
  setMic("off");
  await sayKey("emergency");
  setMic("off");
}

async function addAlert(p) {
  const el = document.createElement("div");
  el.className = "alert";
  if (p.live) el.dataset.pid = "live";
  el.innerHTML = `
    <div class="siren"><svg viewBox="0 0 24 24"><path d="M12 3 2 20h20L12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v4M12 17h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></div>
    <div>
      <h3>EMERGENCY · ${esc(p.emergency.reason)} · send to Casualty</h3>
      <p class="en">Token ${esc(p.token)} · ${esc(langInfo(p.lang).english)} speaker · ${esc(p.emergency.at)} · <span data-en>translating…</span></p>
      <p class="orig">“${esc(p.emergency.text)}”</p>
    </div>
    <button class="btn btn-danger btn-sm" type="button">Staff on the way</button>`;
  $("#alerts").prepend(el);
  $("button", el).addEventListener("click", (e) => {
    el.classList.add("acked");
    e.target.textContent = "Acknowledged";
    e.target.disabled = true;
  });
  try {
    const t = await api("/api/translate", { text: p.emergency.text, from: p.lang, to: "en" });
    $("[data-en]", el).textContent = `Patient said: ${t.text}`;
  } catch {
    $("[data-en]", el).textContent = "";
  }
}

// ---------------- Doctor actions ----------------
// Anything the doctor does that makes the phone speak waits for the patient's turn to finish,
// and keeps the patient mic locked while Saathi is talking.
async function doctorTurn(fn) {
  if (state.listening === "patient") stopListening();
  if (state.busy) {
    // wait for Saathi to finish the current sentence instead of dropping the doctor's action
    toast("Waiting for Saathi to finish speaking…", 2500);
    for (let i = 0; i < 120 && state.busy; i++) await new Promise((r) => setTimeout(r, 250));
    if (state.busy) return toast("Saathi is still busy with the patient. Try again in a moment.");
  }
  state.busy = true;
  setMic("busy");
  try {
    await fn();
  } catch (err) {
    console.error(err);
    toast(`Something went wrong: ${err.message}`);
  } finally {
    state.busy = false;
    if (!["declined", "emergency", "deleted"].includes(state.step)) setMic(["waiting", "done"].includes(state.step) ? "idle" : "invite");
    render();
    if (state.announceLater) setTimeout(announceQueue, 300);
  }
}

// ---------------- Front desk ----------------
// Queue updates for the Saathi patient: spoken once at 5 ahead and once at 2 ahead, and only
// because the desk moved the line (never on a timer), so a voice note never talks over another.
function announceQueue() {
  state.announceLater = false;
  const p = patient;
  if (!p || state.step !== "waiting" || p.status !== "waiting") return;
  const n = aheadOf(p);
  if (n == null) return;
  const key = n <= 2 && !state.announced[2] ? "ahead2" : n <= 5 && !state.announced[5] ? "ahead5" : null;
  if (!key) return;
  if (state.busy) return void (state.announceLater = true);
  doctorTurn(async () => {
    state.announced[5] = true;
    if (key === "ahead2") state.announced[2] = true;
    await sayKey(key, { n, room: p.room });
  });
}

function callNext() {
  const dept = state.deskDept;
  const line = inLine(dept);
  if (!line.length) return toast(`No one is waiting in ${dept}.`);
  const withDoctor = queue.filter((p) => p.dept === dept && p.status === "consult");
  if (withDoctor.some((p) => p.live)) return toast("The doctor is still with the Saathi patient. Approve their care plan first.");
  withDoctor.forEach((p) => (p.status = "done")); // the doctor has finished with them
  const next = line[0];
  if (next.live) {
    state.selectedId = next.id;
    return seeNow(); // "your turn": Saathi calls her in her language
  }
  next.status = "consult";
  next.calledAt = Date.now();
  render();
  toast(`Called ${next.token} · ${next.name} to ${deptInfo(dept).room}.`);
  announceQueue();
}

function markNoShow(p) {
  p.status = "noshow";
  render();
  toast(`${p.token} · ${p.name} marked as no-show.`);
  announceQueue();
}

function togglePriority(p) {
  p.prio = p.prio ? null : prioSuggestion(p) || "staff";
  render();
  announceQueue();
}

function addWalkIn({ name, age, lang }) {
  const d = deptInfo(state.deskDept);
  counters[d.prefix] = counters[d.prefix] || 1;
  const token = `${d.prefix}-${String(counters[d.prefix]++).padStart(3, "0")}`;
  const p = { id: `w-${token}`, seeded: true, walkin: true, token, name, age, lang, status: "waiting", dept: d.name, summary: "Walk-in, registered at the counter by staff.", order: nextOrder++, arrivedAt: Date.now(), calledAt: null, prio: null };
  queue.push(p);
  render();
  toast(`Walk-in ${token} · ${name} added to ${d.name}.`);
}

const deptInfo = (name) => DEPARTMENTS.find((d) => d.name === name) || DEPARTMENTS[0];

const seeNow = () =>
  doctorTurn(async () => {
    if (!patient || patient.status === "consult") return;
    patient.status = "consult";
    patient.calledAt = Date.now();
    state.step = "consult";
    render();
    await sayKey("calling", { token: patient.token, room: patient.room });
    await sayKey("consult");
  });

const sendForVitals = () =>
  doctorTurn(async () => {
    patient.status = "vitals";
    render();
    await sayKey("vitals", { room: patient.room });
  });

function vitalsDone() {
  patient.vitals = "BP 136/84 · Temp 100.6 °F · SpO₂ 98% · Sugar (random) 142 mg/dL";
  seeNow();
}

const doctorSpeaks = (text) =>
  doctorTurn(async () => {
    text = String(text || "").trim();
    if (text) await doctorSpeaksNow(text);
  });

async function doctorSpeaksNow(text) {
  const entry = { who: "doctor", main: text, sub: "Translating…", back: "" };
  patient.log.push(entry);
  render();
  let res;
  try {
    res = await api("/api/translate", { text, from: "en", to: patient.lang });
  } catch (err) {
    entry.sub = "Translation failed. Please say it again.";
    render();
    throw err;
  }
  let out = res.text;
  let back = res.back_translation;
  if (res.source !== "claude") {
    // Demo mode: translate the doctor's whole sentence on this device; the phrase list is only a fallback.
    const local = await browserTranslate(text, "en", patient.lang);
    if (local) {
      out = local;
      back = (await browserTranslate(local, patient.lang, "en")) || "(translated on this device)";
    } else if (!res.matched) {
      out = text;
      back = device.status === "downloading" ? "The translator is still downloading. Sent in English this time; try again in a moment." : "Not translated: this browser has no on-device translator and the sentence isn't in the phrase list. Add an API key for full translation.";
    }
  }
  entry.sub = out;
  entry.back = back;
  render();
  await say(out, { label: L().doctorSays, english: text, gloss: text });
}

async function patientToDoctor(text) {
  const entry = { who: "patient", main: "Translating…", sub: text, back: "" };
  patient.log.push(entry);
  render();
  const res = await api("/api/translate", { text, from: state.lang, to: "en" });
  entry.main = res.text;
  if (res.source === "local") entry.back = res.back_translation ? `Rule check: ${res.back_translation}` : "Translated by the local model (no rule check for this sentence).";
  else if (res.source !== "claude") {
    const local = await browserTranslate(text, state.lang, "en");
    if (local) {
      entry.main = local;
      entry.back = res.matched ? res.text : "";
    }
  }
  render();
  if (res.emergency) {
    patient.emergency = { reason: "Reported during consultation", text, at: now() };
    addAlert(patient);
  }
}

// ---------------- On-device translation (Chrome Translator API) ----------------
// Without an API key, free-form doctor speech is translated on this computer by Chrome's built-in
// translator. Its language models download once, and a download must start from a tap, so we
// start both directions when the patient taps their language.
const device = { to: null, from: null, status: "off", progress: 0 };

function prepareDeviceTranslation(lang) {
  if (!lang || lang === "en" || !("Translator" in self)) {
    device.status = lang === "en" ? "off" : "unavailable";
    return renderDeviceChip();
  }
  if (device.status === "ready" || device.status === "downloading") return;
  device.status = "downloading";
  device.error = "";
  renderDeviceChip();
  const monitor = (m) =>
    m.addEventListener("downloadprogress", (e) => {
      device.progress = Math.round((e.loaded || 0) * 100);
      renderDeviceChip();
    });
  try {
    // Must run synchronously inside a tap: a model download consumes that tap,
    // so only English -> patient language starts here; the reverse follows once it is ready.
    device.to = self.Translator.create({ sourceLanguage: "en", targetLanguage: lang, monitor });
    device.to
      .then(() => {
        device.status = "ready";
        // works now only if this direction needs no download; otherwise the next tap starts it
        self.Translator.availability({ sourceLanguage: lang, targetLanguage: "en" }).then((a) => {
          if (a === "available" && !device.from) device.from = self.Translator.create({ sourceLanguage: lang, targetLanguage: "en" }).catch(() => (device.from = null));
        });
      })
      .catch((e) => {
        device.to = null;
        device.status = "unavailable";
        device.error = `${e.name}: ${e.message}`;
        console.warn("[Saathi] on-device translation:", device.error);
      })
      .finally(renderDeviceChip);
  } catch (e) {
    device.status = "unavailable";
    device.error = `${e.name}: ${e.message}`;
    renderDeviceChip();
  }
}

// Doctor taps are also user gestures: retry the download there if the first try failed.
function ensureDevice() {
  if (state.mode === "claude" || !patient?.lang || !("Translator" in self)) return;
  if (device.status === "unavailable") return prepareDeviceTranslation(patient.lang);
  // patient language -> English may need its own download, which also needs a tap
  if (device.status === "ready" && !device.from) {
    device.from = self.Translator.create({ sourceLanguage: patient.lang, targetLanguage: "en" });
    device.from.catch(() => (device.from = null));
  }
}

function renderDeviceChip() {
  const el = $("#deviceChip");
  if (!el) return;
  const show = state.mode !== "claude" && device.status !== "off";
  el.hidden = !show;
  el.className = `chip device-chip ${device.status}`;
  el.title = device.error || "";
  el.textContent =
    device.status === "ready" ? "On-device translation · ready" : device.status === "downloading" ? `On-device translation · downloading${device.progress ? ` ${device.progress}%` : "…"}` : "On-device translation · not available in this browser";
}

async function browserTranslate(text, from, to) {
  const tr = from === "en" ? device.to : to === "en" ? device.from : null;
  if (!tr || !text) return null;
  try {
    const t = await Promise.race([tr, new Promise((_, rej) => setTimeout(() => rej(new Error("still downloading")), 8000))]);
    return await t.translate(text);
  } catch {
    return null;
  }
}

async function doctorListen(kind, btn) {
  if (state.listening === kind) return stopListening();
  if (state.listening) stopListening();
  stopSpeaking();
  state.listening = kind;
  btn.classList.add("listening");
  const ta = $("#dictation");
  const before = kind === "dictation" ? ta.value.trim() : "";
  render(); // show the "Stop dictation" / listening state right away
  try {
    const text = await listen({
      lang: "en-IN",
      continuous: kind === "dictation",
      onInterim: (t) => {
        if (kind === "dictation") {
          // look the textarea up each time: a re-render may have replaced it
          patient.dictation = `${before} ${t}`.trim();
          const el = $("#dictation");
          if (el) el.value = patient.dictation;
        } else {
          const el = $("#doctorInterim");
          if (el) el.textContent = t;
        }
      },
    });
    if (state.listening === kind) state.listening = null;
    if (kind === "dictation") patient.dictation = `${before} ${text}`.trim();
    render();
    if (kind === "doctor" && text) await doctorSpeaks(text);
  } catch (err) {
    if (state.listening === kind) state.listening = null;
    toast(speechHelp(err), 7000);
    render();
  }
}

async function structurePlan() {
  if (patient.approved) return;
  if (state.listening === "dictation") stopListening();
  patient.dictation = $("#dictation").value.trim();
  if (!patient.dictation) return toast("Dictate or type the care plan first.");
  const btn = $("#structureBtn");
  btn.disabled = true;
  btn.textContent = "Structuring…";
  try {
    const body = { dictation: patient.dictation, lang: patient.lang, patient: { age: patient.age, allergies: patient.answers.allergies, problem: patient.english.problem } };
    let plan = await api("/api/careplan", body);
    if (plan.source !== "claude" && plan.to_translate?.length) {
      btn.textContent = "Translating…";
      const natives = {};
      for (const line of plan.to_translate || []) {
        const t = await browserTranslate(line, "en", patient.lang);
        if (t) natives[line] = t;
      }
      if (Object.keys(natives).length) plan = await api("/api/careplan", { ...body, natives });
    }
    patient.plan = plan;
    patient.approved = false;
  } catch (err) {
    toast(err.message);
  }
  render();
}

const approvePlan = () =>
  doctorTurn(async () => {
    if (patient.approved || !patient.plan) return;
    // Freeze exactly what the doctor approved; patient Q&A only ever reads this copy.
    patient.approvedPlan = structuredClone(patient.plan);
    patient.approved = true;
    patient.approvedAt = Date.now();
    patient.status = "done";
    state.step = "plan";
    render();
    await sayKey("planReady");
    addMedCard(patient.approvedPlan);
    await say(patient.approvedPlan.voice_script_native, { gloss: planInEnglish(patient.approvedPlan) });
    await sayKey("askHint");
  });

function planInEnglish(plan) {
  const meds = plan.medicines.map((m) => `${m.name}: ${[m.morning && "morning", m.afternoon && "afternoon", m.night && "night"].filter(Boolean).join(", ")}${m.food !== "any" ? `, ${m.food} food` : ""}${m.days ? `, ${m.days} days` : ""}.`);
  return [plan.diagnosis_en && `${plan.diagnosis_en}.`, ...meds, plan.tests?.length && `Tests: ${plan.tests.join(", ")}.`, plan.follow_up_days && `Come back in ${plan.follow_up_days} days.`, ...(plan.warnings_en || []), "Warning signs: trouble breathing, high fever or fainting, come at once."].filter(Boolean).join(" ");
}

const ICON = {
  m: '<svg viewBox="0 0 32 32"><circle cx="16" cy="18" r="6" fill="#f2a23c"/><path d="M16 5v4M6.5 9.5l2.8 2.8M25.5 9.5l-2.8 2.8M3 18h4M25 18h4" stroke="#f2a23c" stroke-width="2" stroke-linecap="round"/><path d="M4 26h24" stroke="#c98a2f" stroke-width="2" stroke-linecap="round"/></svg>',
  a: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="7" fill="#e07f1c"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M25.2 6.8l-2.8 2.8M9.6 22.4l-2.8 2.8" stroke="#e07f1c" stroke-width="2" stroke-linecap="round"/></svg>',
  n: '<svg viewBox="0 0 32 32"><path d="M21 5a11 11 0 1 0 6 18A9 9 0 0 1 21 5z" fill="#5560a8"/><circle cx="9" cy="8" r="1.2" fill="#5560a8"/><circle cx="26" cy="12" r="1" fill="#5560a8"/></svg>',
  plate: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="3.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  cal: '<svg viewBox="0 0 20 20"><rect x="3" y="4.5" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 8.5h14M7 3v3M13 3v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
};

function addMedCard(plan) {
  const ui = L().ui;
  const rows = plan.medicines
    .map(
      (m) => `<div class="mc-row">
        <div class="mc-name">${esc(m.name)}${m.name_native ? ` <span class="hint">· ${esc(m.name_native)}</span>` : ""}</div>
        <div class="mc-purpose">${esc(m.purpose_native)}</div>
        <div class="mc-times">
          ${["m", "a", "n"].map((k) => { const on = k === "m" ? m.morning : k === "a" ? m.afternoon : m.night; const lab = k === "m" ? ui.morning : k === "a" ? ui.afternoon : ui.night; return `<div class="mc-time ${k} ${on ? "on" : ""}">${ICON[k]}<span>${esc(lab)}</span><span class="pill">${on ? "1" : "–"}</span></div>`; }).join("")}
        </div>
        <div class="mc-foot">
          ${m.food !== "any" ? `<span class="tag food">${ICON.plate}${esc(m.food === "after" ? ui.after : ui.before)}</span>` : ""}
          ${m.days ? `<span class="tag days">${ICON.cal}${esc(fill(ui.days, { n: m.days }))}</span>` : ""}
        </div>
      </div>`,
    )
    .join("");
  const extra = [
    plan.tests?.length ? `<div class="mc-row"><div class="mc-purpose"><b>${esc(ui.tests)}:</b> ${esc((plan.tests_native || plan.tests).join(", "))}</div></div>` : "",
    plan.advice_native?.length ? `<div class="mc-row"><div class="mc-purpose">${plan.advice_native.map((a) => `✓ ${esc(a)}`).join("<br>")}</div></div>` : "",
    plan.follow_up_days ? `<div class="mc-row"><div class="mc-purpose"><b>${esc(ui.followUp)}:</b> ${esc(fill(ui.days, { n: plan.follow_up_days }))}</div></div>` : "",
    plan.warning_native || plan.warnings_native?.length ? `<div class="mc-row mc-warn"><div class="mc-purpose"><b>⚠ ${esc(ui.warning)}:</b> ${[...(plan.warnings_native || []), plan.warning_native].filter(Boolean).map(esc).join(" ")}</div></div>` : "",
  ].join("");
  addNode(`<div class="med-card"><div class="mc-top"><small>${esc(ui.plan)}</small><b>${esc(plan.diagnosis_native || plan.diagnosis_en)}</b></div>${rows}${extra}</div>`);
}

async function askAboutPlan(text) {
  const res = await api("/api/ask", { question: text, lang: state.lang, plan: patient.approvedPlan });
  if (res.closing) {
    patient.log.push({ who: "patient", main: "No more questions", sub: text, back: `Saathi: ${res.answer_native}` });
    render();
    return say(res.answer_native, { gloss: "Okay. Take care and get well soon. If you have a doubt, press the mic and ask." });
  }
  if (!res.grounded) {
    // Not in the approved plan: Saathi says "please ask your doctor" and the question waits here.
    if (!res.english) res.english = await api("/api/translate", { text, from: state.lang, to: "en" }).then((t) => t.text).catch(() => "");
    (patient.questions ||= []).push({ native: text, english: res.english, at: now() });
  }
  patient.log.push({ who: "patient", main: res.grounded ? `Asked about the plan (answered from approved plan)` : `Question for doctor: ${res.english || text}`, sub: text, back: res.grounded ? `Saathi: ${res.answer_native}` : "Not in the approved plan, so it was routed to the doctor." });
  render();
  if (res.emergency) {
    patient.emergency = { reason: res.emergency_reason_en || "Reported after consultation", text, at: now() };
    addAlert(patient);
  }
  await say(res.answer_native, { gloss: res.grounded ? `From the approved plan: ${planInEnglish({ ...patient.approvedPlan, tests: [], follow_up_days: 0, warnings_en: [], diagnosis_en: "" }).replace(/ Warning signs.*$/, "")}` : "I will ask the doctor and tell you." });
}

// ---------------- Console rendering ----------------
const STATUS_TEXT = { intake: "Speaking now", waiting: "Waiting", vitals: "Vitals check", consult: "With doctor", done: "Plan sent", emergency: "Casualty", declined: "Went to counter", noshow: "No-show" };

const RANK = { intake: 0, emergency: 1, consult: 2, vitals: 3, waiting: 4, done: 6, noshow: 7, declined: 8 };

function visibleQueue() {
  const line = inLine(state.deskDept);
  return queue
    .filter((p) => p.dept === state.deskDept || p.status === "intake" || p.status === "emergency" || (p.live && !p.dept))
    .sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || RANK[a.status] - RANK[b.status] || (a.status === "waiting" ? line.indexOf(a) - line.indexOf(b) : a.order - b.order));
}

function renderQueue() {
  const list = $("#queueList");
  const rows = visibleQueue();
  const line = inLine(state.deskDept);
  $("#queueCount").textContent = line.length;
  $("#queueCount").title = `${line.length} waiting in ${state.deskDept}`;
  list.innerHTML = rows
    .map((p) => {
      const pos = p.status === "waiting" ? line.indexOf(p) + 1 : 0;
      const sug = p.status === "waiting" ? prioSuggestion(p) : null;
      const q = p.questions?.length ? `<span class="q-badge" title="Questions for the doctor">❓${p.questions.length}</span>` : "";
      return `<li class="q-item ${p.id === state.selectedId ? "selected" : ""} ${p.status === "emergency" ? "emergency" : ""} ${p.status === "intake" ? "live" : ""} ${!p.live && ["done", "noshow", "declined"].includes(p.status) ? "past" : ""} ${p.isNew ? "new" : ""}" data-id="${p.id}">
        <span class="q-token">${esc(p.token)}${pos ? `<small>#${pos}</small>` : ""}</span>
        <span>
          <span class="q-name">${esc(p.name)}${p.age ? `, ${esc(p.age)}` : ""} <span class="lang-badge">${esc(p.lang.toUpperCase())}</span>${p.live ? ' <span class="lang-badge saathi">Saathi</span>' : ""}${p.walkin ? ' <span class="lang-badge">Walk-in</span>' : ""}${q}</span>
          <span class="q-sub">${esc(p.live ? p.english?.problem || p.dept || "Registering by voice…" : p.summary)}</span>
          <span class="q-foot"><span class="status ${p.status}">${STATUS_TEXT[p.status] || p.status}</span>${p.prio ? `<span class="prio on">★ ${esc(p.prio === "staff" ? "priority" : p.prio)}</span>` : ""}${sug ? `<span class="prio hint">${sug === "pregnant" ? "pregnant" : "60+"}: priority?</span>` : ""}
            ${p.status === "waiting" ? `<span class="q-acts"><button type="button" data-act="prio" title="${p.prio ? "Remove priority" : "Give priority (elderly, pregnant, disabled)"}">${p.prio ? "☆ Unprioritise" : "★ Priority"}</button>${p.live ? "" : `<button type="button" data-act="noshow">No-show</button>`}</span>` : ""}
          </span>
        </span>
      </li>`;
    })
    .join("");
  queue.forEach((p) => (p.isNew = false));
  list.querySelectorAll(".q-item").forEach((li) => {
    const p = queue.find((x) => x.id === li.dataset.id);
    li.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "prio") return togglePriority(p);
      if (act === "noshow") return markNoShow(p);
      state.selectedId = li.dataset.id;
      render();
    });
  });
}

// ---------------- View as: one screen per person ----------------
const ROLES = {
  all: { title: "Hospital console · Front desk & doctor", meta: "Dr. A. Rao · General Medicine · Room 4", desc: "The whole journey: the patient's phone and the hospital, side by side.", queue: "Today's OPD queue" },
  patient: { desc: "What the patient sees: one tap for language, then only voice notes in their own language." },
  desk: { title: "Front desk · OPD registration", meta: "Counter 1 · Ground floor", desc: "The registration counter: today's line per department, calling patients in, walk-ins, priority and alerts.", queue: "Today's line" },
  doctor: { title: "Doctor · Consultation room", meta: "Dr. A. Rao · General Medicine · Room 4", desc: "The consultation room: an English summary, a two-way interpreter, and the care plan the doctor approves.", queue: "My patients · Room 4" },
  admin: { title: "Admin · Medical superintendent", meta: "Govt. Hospital, Hosur", desc: "Today at a glance: patient volume, waiting times and no-shows by department.", queue: "" },
};
const narrow = () => matchMedia("(max-width: 1020px)").matches;

function setRole(role, { keepUrl = false } = {}) {
  if (!ROLES[role]) role = "all";
  if (role === "all" && narrow()) role = "patient"; // two screens don't fit side by side on a phone
  state.role = role;
  if (role === "doctor") {
    state.deskDept = "General Medicine"; // Dr. Rao's department
    if (patient && queue.includes(patient)) state.selectedId = patient.id;
  }
  if (!keepUrl) {
    const u = new URL(location.href);
    role === "all" ? u.searchParams.delete("view") : u.searchParams.set("view", role);
    history.replaceState(null, "", u);
  }
  render();
  window.scrollTo({ top: 0 });
}

/** Where the live patient's journey continues, when it's not on the screen you're looking at. */
function handoff() {
  const p = patient && queue.includes(patient) ? patient : null;
  const r = state.role;
  if (r === "all" || r === "admin") return null;
  if (!p) return r === "patient" ? null : { text: "No live patient yet. Register one by voice on the phone.", to: "patient", label: "View as Patient" };
  const st = p.status;
  if (r === "patient") {
    if (st === "emergency") return { text: "The hospital has a red alert for this patient.", to: "desk", label: "View as Front desk" };
    if (st === "waiting" || st === "vitals") return { text: "Next: the front desk calls her in (Call next), or the doctor taps See now.", to: "desk", label: "View as Front desk" };
    if (st === "consult" && !p.approved) return { text: "She's with the doctor. The doctor speaks and dictates the plan.", to: "doctor", label: "View as Doctor" };
    return null;
  }
  if (r === "desk") {
    if (st === "intake") return { text: `${p.name === "New patient" ? "A patient" : p.name} is registering by voice right now.`, to: "patient", label: "View as Patient" };
    if (st === "consult") return { text: `${p.token} is with the doctor now.`, to: "doctor", label: "View as Doctor" };
    if (st === "done") return { text: `${p.token} has their care plan.`, to: "patient", label: "See what the patient got" };
    return null;
  }
  if (r === "doctor") {
    if (st === "intake") return { text: "The patient is still registering by voice.", to: "patient", label: "View as Patient" };
    if (st === "emergency") return { text: "Sent to Casualty: not a Room 4 patient.", to: "desk", label: "View as Front desk" };
    if (st === "done") return { text: "Approved. The patient has the voice note and picture card.", to: "patient", label: "See what the patient got" };
    return null;
  }
  return null;
}

function renderRole() {
  const r = state.role;
  const R = ROLES[r] || ROLES.all;
  document.body.dataset.role = r;
  document.querySelectorAll(".roles [data-role]").forEach((b) => {
    const on = b.dataset.role === r;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", on);
  });
  $("#roleDesc").textContent = R.desc;
  $("#consoleTitle").textContent = R.title || ROLES.all.title;
  $("#consoleMeta").textContent = R.meta || ROLES.all.meta;
  if (R.queue) $("#queueTitle").textContent = R.queue;
  $("#deskView").hidden = r === "admin";
  $("#admin").hidden = r !== "admin";
  const h = handoff();
  const box = $("#handoff");
  box.hidden = !h;
  if (h) {
    box.innerHTML = `<span>${esc(h.text)}</span><button type="button" class="btn btn-sm btn-primary">${esc(h.label)} →</button>`;
    $("button", box).addEventListener("click", () => setRole(h.to));
  }
}

// ---------------- Admin: today at a glance ----------------
const mins = (ms) => Math.round(ms / 60_000);
const fmtDur = (ms) => { const sec = Math.round(ms / 1000); return sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)} min ${String(sec % 60).padStart(2, "0")} s`; };

function renderAdmin() {
  const box = $("#admin");
  const t = Date.now();
  const rows = DEPARTMENTS.map((d) => {
    const ps = queue.filter((p) => p.dept === d.name);
    const seen = ps.filter((p) => p.calledAt && p.arrivedAt);
    const avg = seen.length ? Math.round(seen.reduce((a, p) => a + mins(p.calledAt - p.arrivedAt), 0) / seen.length) : null;
    const waiting = ps.filter((p) => p.status === "waiting");
    const longest = waiting.length ? Math.max(...waiting.map((p) => mins(t - p.arrivedAt))) : null;
    const viaSaathi = ps.filter((p) => p.live).length;
    return { d, total: ps.length, waiting: waiting.length, seen: seen.length, avg, longest, noshow: ps.filter((p) => p.status === "noshow").length, viaSaathi, doctors: DOCTORS.filter((x) => x.dept === d.name).map((x) => x.name) };
  });
  const em = queue.filter((p) => p.status === "emergency").length;
  const all = rows.reduce((a, r) => a + r.total, 0);
  const seenAll = rows.filter((r) => r.avg != null);
  const avgAll = seenAll.length ? Math.round(seenAll.reduce((a, r) => a + r.avg * r.seen, 0) / seenAll.reduce((a, r) => a + r.seen, 0)) : "—";
  const maxTotal = Math.max(...rows.map((r) => r.total), 1);
  box.innerHTML = `
    <div class="admin-head"><h2>Today at Govt. Hospital, Hosur</h2><span class="sample-tag" title="Seeded demo patients plus whatever you do on this page. Not real hospital data.">Sample hospital data</span></div>
    <div class="admin-tiles">
      <div class="tile"><small>Patients today</small><b>${all}</b></div>
      <div class="tile"><small>Waiting now</small><b>${rows.reduce((a, r) => a + r.waiting, 0)}</b></div>
      <div class="tile"><small>Average wait to see a doctor</small><b>${avgAll}<span> min</span></b></div>
      <div class="tile ${em ? "danger" : ""}"><small>Sent to Casualty</small><b>${em}</b></div>
    </div>
    ${queue.some((p) => p.registeredMs) ? `<div class="impact-row"><b>⏱ Voice registration on this page: ${fmtDur(queue.filter((p) => p.registeredMs).at(-1).registeredMs)}</b><span>Counter queue for an OPD card today: about 45 min on average, up to 3 hours (published hospital studies).</span></div>` : ""}
    <table class="admin-table">
      <thead><tr><th>Department</th><th>Patients</th><th>Waiting</th><th>Avg wait</th><th>Longest waiting</th><th>No-shows</th><th>Doctors</th></tr></thead>
      <tbody>${rows
        .map(
          (r) => `<tr>
          <td><b>${esc(r.d.name)}</b><div class="hint">${esc(r.d.room)}</div></td>
          <td><div class="bar"><i style="width:${Math.round((r.total / maxTotal) * 100)}%"></i><span>${r.total}${r.viaSaathi ? ` · ${r.viaSaathi} via Saathi` : ""}</span></div></td>
          <td>${r.waiting}</td>
          <td>${r.avg == null ? "—" : `${r.avg} min`}</td>
          <td>${r.longest == null ? "—" : `${r.longest} min`}</td>
          <td>${r.noshow || "—"}</td>
          <td class="hint">${esc(r.doctors.join(", "))}</td>
        </tr>`,
        )
        .join("")}</tbody>
    </table>
    <p class="hint">Average wait = arrival to being called in, for patients already seen today. Prototype data: today's seeded queue plus everything done on this page.</p>`;
}

function renderDetail() {
  const box = $("#detail");
  const p = queue.find((q) => q.id === state.selectedId);
  if (!p) return; // keep the empty state
  if (p.seeded) {
    box.innerHTML = `
      <div class="d-head"><span class="d-token">${esc(p.token)}</span><div class="d-title"><h2>${esc(p.name)}, ${esc(p.age)} <span class="lang-badge">${esc(langInfo(p.lang).english)}</span></h2><p>${esc(p.dept)} · <span class="status ${p.status}">${STATUS_TEXT[p.status]}</span></p></div></div>
      <div class="d-body"><div><div class="section-title">Summary for doctor</div><div class="summary"><p>${esc(p.summary)}</p></div></div>
      <p class="hint">Example patient already in today's queue. Speak on the phone to add a live patient.</p></div>`;
    return;
  }
  box.innerHTML = liveDetail(p);
  wireDetail(p);
}

function liveDetail(p) {
  const em = p.status === "emergency";
  const folded = ["consult", "done"].includes(p.status);
  const head = `
    <div class="d-head ${em ? "emergency" : ""}">
      <span class="d-token">${esc(p.token)}</span>
      <div class="d-title">
        <h2>${esc(p.name)}${p.age ? `, ${esc(p.age)}` : ""} <span class="lang-badge">${esc(langInfo(p.lang).english)}</span></h2>
        <p>${p.dept ? `${esc(p.dept)} · ${esc(p.room || "")} · ` : ""}<span class="status ${p.status}">${STATUS_TEXT[p.status] || p.status}</span>${p.registeredMs ? ` <span class="reg-time" title="From tapping a language to getting the OPD token">⏱ Registered by voice in ${fmtDur(p.registeredMs)}</span>` : ""}</p>
      </div>
      <div class="d-actions">${actions(p)}</div>
    </div>`;

  const summary = em
    ? `<div class="summary" style="background:var(--danger-soft);border-color:#efb8ae"><p><b>Emergency: ${esc(p.emergency.reason)}.</b> Intake stopped and the patient was told, in ${esc(langInfo(p.lang).english)}, to go to Casualty now.</p><div class="quote">“${esc(p.emergency.text)}”</div></div>`
    : p.summary
      ? `<div class="summary"><p>${esc(p.summary)}</p>${p.vitals ? `<ul><li><b>Vitals:</b> ${esc(p.vitals)}</li></ul>` : ""}</div>`
      : `<div class="summary pending"><p>The English summary appears when the six questions are done. Answers fill in below as the patient speaks.</p></div>`;

  const rows = INTAKE.map((f) => {
    const c = p.confidence[f];
    const has = f in p.answers;
    const cls = !has ? "pending" : c === "low" ? "low" : "";
    const conf = c === "confirming" ? `<span class="conf medium"></span>` : c ? `<span class="conf ${c}"></span>` : "";
    return `<tr class="${cls}"><td>${FIELD_LABEL[f]}</td><td class="val">${has ? conf + esc(p.english[f] || p.answers[f]) + (c === "confirming" ? ' <span class="hint">· confirming…</span>' : "") : "—"}</td><td class="orig">${has ? esc(p.transcripts[f]) : ""}</td></tr>`;
  }).join("");
  const src = { claude: "Understood by Claude", local: "Rules + local model", "demo-fallback": "Rules (Claude unavailable)", demo: "Demo rules (no API key)" }[p.source] || "";

  const secs = [
    ["sec-summary", "Summary"],
    ["sec-intake", "Intake"],
    p.questions?.length && ["sec-questions", `Questions (${p.questions.length})`],
    !em && ["consult", "done"].includes(p.status) && ["sec-consult", "Interpreter"],
    !em && ["consult", "done"].includes(p.status) && ["sec-plan", "Care plan"],
  ].filter(Boolean);
  const nav = secs.length > 2 ? `<nav class="d-nav" aria-label="Sections">${secs.map(([id, label]) => `<button type="button" data-sec="${id}">${esc(label)}</button>`).join("")}</nav>` : "";
  let html = `${head}${nav}<div class="d-body">
    <div id="sec-summary"><div class="section-title">Summary for doctor ${p.summarySource ? `<span class="src">${p.summarySource === "claude" ? "Written by Claude" : "Built from answers"}</span>` : ""}</div>${summary}</div>
    ${em && !Object.keys(p.answers).length ? "" : `<details class="intake-fold" id="sec-intake" ${folded ? "" : "open"}><summary><div class="section-title">Spoken intake · ${Object.keys(p.answers).length}/6 answers <span class="src">${esc(src)}</span></div></summary>
      <table class="intake-table"><thead><tr><th>Field</th><th>Answer (English)</th><th>What the patient said</th></tr></thead><tbody>${rows}</tbody></table>
    </details>`}`;

  html += timeline(p);
  if (p.questions?.length)
    html += `<div class="panel questions" id="sec-questions"><div class="section-title">Questions for the doctor · not in the approved plan</div>${p.questions.map((q) => `<div class="log-item patient"><span class="who">${esc(q.at)}</span><div><div class="main">${esc(q.english || "(translation unavailable)")}</div><div class="sub">${esc(q.native)}</div></div></div>`).join("")}<p class="hint">Saathi told the patient it will ask you. Reply through the interpreter, or update the plan.</p></div>`;
  if (!em && ["consult", "done"].includes(p.status)) html += consultPanel(p) + planPanel(p);
  else if (!em && ["waiting", "vitals"].includes(p.status)) html += `<div class="panel locked"><div class="section-title">Consultation</div><p class="hint">Call the patient in with <b>See now</b> to open the two-way interpreter and the voice care plan.</p></div>`;
  return html + "</div>";
}

// The visit at a glance, for whoever picks it up: when each step happened.
function timeline(p) {
  const t = (ms) => (ms ? new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");
  const steps = p.status === "emergency"
    ? [["Spoke to Saathi", p.startedAt], [`Emergency: ${p.emergency.reason}`, p.startedAt, "danger"], ["Sent to Casualty", p.startedAt, "danger"]]
    : [
        ["Spoke to Saathi", p.startedAt],
        [p.registeredMs ? `Token ${p.token} · ${fmtDur(p.registeredMs)}` : "OPD token", p.arrivedAt],
        ["Called in", p.calledAt],
        ["Care plan sent", p.approvedAt],
      ];
  return `<div class="timeline" aria-label="Visit timeline">${steps
    .map(([label, at, tone]) => `<div class="tl-step ${at ? "done" : ""} ${tone || ""}"><i></i><b>${esc(label)}</b><small>${at ? t(at) : "—"}</small></div>`)
    .join("")}</div>`;
}

function actions(p) {
  if (p.status === "waiting") return `<button class="btn btn-outline btn-sm" id="vitalsBtn" type="button">Send for vitals first</button><button class="btn btn-primary btn-sm" id="seeBtn" type="button">See now</button>`;
  if (p.status === "vitals") return `<button class="btn btn-primary btn-sm" id="vitalsDoneBtn" type="button">Vitals done · See now</button>`;
  if (p.status === "done") return `<span class="approved">✓ Care plan sent</span>`;
  return "";
}

const MIC_SVG = '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

function consultPanel(p) {
  const lang = langInfo(p.lang);
  const log = p.log.length
    ? p.log
        .map(
          (e) => `<div class="log-item ${e.who}"><span class="who">${e.who === "doctor" ? "Doctor" : "Patient"}</span><div>
            <div class="main">${esc(e.main)}</div>
            <div class="sub">${esc(e.sub)}</div>
            ${e.back ? `<div class="back">${e.who === "doctor" && !/^\(|needs/i.test(e.back) ? `<b>Back-translation (what the patient heard):</b> ` : ""}${esc(e.back)}</div>` : ""}
          </div></div>`,
        )
        .join("")
    : `<p class="log-empty">Speak in English and the patient hears it in ${esc(lang.english)}. The patient answers with the phone mic and you read it here in English.</p>`;
  return `<div class="panel consult-panel" id="sec-consult">
    <div class="section-title">Interpreter · English ⇄ ${esc(lang.english)}</div>
    <div class="ptt-row">
      <button class="ptt ${state.listening === "doctor" ? "listening" : ""}" id="doctorPtt" type="button"><span class="ptt-ico">${MIC_SVG}</span><span><b>${state.listening === "doctor" ? "Listening… tap to send" : "Doctor: tap and speak"}</b><small id="doctorInterim">English → ${esc(lang.native)}</small></span></button>
      <button class="ptt patient" type="button" id="doctorSample"><span class="ptt-ico"><svg viewBox="0 0 24 24"><path d="M4 12h3l2-5 4 10 2-5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span><b>Try a sample question</b><small>“${esc(DOCTOR_SAMPLES.interpreter)}”</small></span></button>
    </div>
    <form class="row doctor-type" id="doctorTypeForm" style="margin-top:10px"><input id="doctorTypeInput" type="text" autocomplete="off" placeholder="…or type what the doctor says, in English" /><button class="btn btn-outline btn-sm" type="submit">Send to patient</button></form>
    <div class="log" id="log">${log}</div>
  </div>`;
}

function planPanel(p) {
  const plan = p.plan;
  let review = "";
  if (plan) {
    const allergy = String(p.answers.allergies || "").toLowerCase();
    const conflict = plan.medicines.find((m) => allergy.startsWith("allergic to") && allergy.includes(m.name.split(" ")[0].toLowerCase()));
    review = `
      ${conflict ? `<div class="summary" style="background:var(--danger-soft);border-color:#efb8ae"><p><b>Allergy check:</b> patient reported “${esc(p.answers.allergies)}”. Review ${esc(conflict.name)}.</p></div>` : ""}
      <table class="plan-table" style="margin-top:10px"><thead><tr><th>Medicine</th><th>M · A · N</th><th>Food</th><th>Days</th><th>Doctor said</th></tr></thead><tbody>
      ${plan.medicines.map((m) => `<tr><td><b>${esc(m.name)}</b><div class="hint">${esc(m.purpose_native)}</div></td><td><div class="slots"><span class="slot ${m.morning ? "on" : ""}">M</span><span class="slot ${m.afternoon ? "on" : ""}">A</span><span class="slot ${m.night ? "on" : ""}">N</span></div></td><td>${esc(m.food)}</td><td>${m.days || "—"}</td><td class="${/^CHECK/.test(m.note_en) ? "note-check" : "hint"}">${esc(m.note_en)}</td></tr>`).join("") || `<tr><td colspan="5" class="hint">No medicines recognised. Edit the dictation and try again.</td></tr>`}
      </tbody></table>
      <p class="hint" style="margin-top:8px"><b>Diagnosis:</b> ${esc(plan.diagnosis_en)}${plan.tests?.length ? ` · <b>Tests:</b> ${esc(plan.tests.join(", "))}` : ""}${plan.follow_up_days ? ` · <b>Review:</b> ${plan.follow_up_days} days` : ""}${plan.advice_en?.length ? ` · <b>Advice:</b> ${esc(plan.advice_en.join("; "))}` : ""}${plan.warnings_en?.length ? ` · <b>Warning signs:</b> ${esc(plan.warnings_en.join("; "))}` : ""} · <span>${{ claude: "Structured by Claude", "demo-fallback": "Structured by rules (Claude unavailable)" }[plan.source] || "Structured by demo rules"}</span></p>
      <div class="patient-preview"><small>The patient will hear (${esc(langInfo(p.lang).english)})</small>${esc(plan.voice_script_native)}</div>
      ${plan.untranslated?.length ? `<div class="summary" style="margin-top:10px;background:var(--marigold-soft);border-color:#f4d6a6"><p><b>Still in English:</b> ${esc(plan.untranslated.join(" · "))}</p><p class="hint">${device.status === "downloading" ? "The on-device translator is still downloading. Wait a moment and press Structure plan again." : "Reword it using the common phrases (rest, water, food, eyes…), or add an API key for full translation."}</p></div>` : ""}
      <p class="hint" style="margin-top:8px">Speech-to-text can mishear medicine names. Check the text above, edit it if needed, and press <b>Structure plan</b> again.</p>
      <div class="row end" style="margin-top:12px">${p.approved ? `<span class="approved">✓ Approved and sent to the patient</span>` : `<span class="hint">Nothing reaches the patient until you approve.</span><button class="btn btn-marigold" id="approveBtn" type="button">Approve &amp; send to patient</button>`}</div>`;
  }
  return `<div class="panel plan-panel" id="sec-plan">
    <div class="section-title">Care plan · dictate in English</div>
    <textarea class="dictation" id="dictation" ${p.approved ? "readonly" : ""} placeholder="e.g. Viral fever. Paracetamol 500 mg three times a day after food for 3 days. CBC test today. Review in 3 days.">${esc(p.dictation)}</textarea>
    <div class="row" style="margin-top:10px" ${p.approved ? "hidden" : ""}>
      <button class="btn btn-outline btn-sm ${state.listening === "dictation" ? "listening" : ""}" id="dictateBtn" type="button">${state.listening === "dictation" ? "● Stop dictation" : "🎙 Dictate plan"}</button>
      <button class="btn btn-ghost btn-sm" id="dictSample" type="button">Use sample dictation</button>
      <span style="flex:1"></span>
      <button class="btn btn-primary btn-sm" id="structureBtn" type="button">Structure plan</button>
    </div>
    ${review}
  </div>`;
}

function wireDetail(p) {
  $("#seeBtn")?.addEventListener("click", () => (ensureDevice(), seeNow()));
  $("#vitalsBtn")?.addEventListener("click", () => (ensureDevice(), sendForVitals()));
  $("#vitalsDoneBtn")?.addEventListener("click", vitalsDone);
  $("#doctorPtt")?.addEventListener("click", (e) => (ensureDevice(), doctorListen("doctor", e.currentTarget)));
  $("#doctorSample")?.addEventListener("click", () => (ensureDevice(), doctorSpeaks(DOCTOR_SAMPLES.interpreter)));
  $("#dictateBtn")?.addEventListener("click", (e) => doctorListen("dictation", e.currentTarget));
  $("#doctorTypeForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    ensureDevice();
    const v = $("#doctorTypeInput").value.trim();
    if (v) doctorSpeaks(v);
  });
  $("#dictSample")?.addEventListener("click", () => {
    p.dictation = DOCTOR_SAMPLES.dictation;
    render();
  });
  $("#dictation")?.addEventListener("input", (e) => (p.dictation = e.target.value));
  $("#structureBtn")?.addEventListener("click", () => (ensureDevice(), structurePlan()));
  $("#approveBtn")?.addEventListener("click", approvePlan);
  const log = $("#log");
  if (log) log.scrollTop = log.scrollHeight;
  document.querySelectorAll(".d-nav [data-sec]").forEach((b) =>
    b.addEventListener("click", () => {
      const el = document.getElementById(b.dataset.sec);
      if (el?.tagName === "DETAILS") el.open = true;
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }),
  );
}

function renderJourney() {
  const order = ["lang", "intake", "token", "consult", "plan"];
  const s = state.step;
  let cur = "lang";
  if (s === "consent" || INTAKE.includes(s) || s === "done" || s === "declined") cur = "intake";
  else if (s === "waiting") cur = "token";
  else if (s === "consult") cur = patient?.plan ? "plan" : "consult";
  else if (s === "plan") cur = "plan";
  else if (s === "emergency") cur = "intake";
  const ci = order.indexOf(cur);
  document.querySelectorAll("#journey li").forEach((li) => {
    const i = order.indexOf(li.dataset.step);
    li.className = s === "emergency" && li.dataset.step === "intake" ? "alert" : i < ci || (s === "plan" && patient?.approved && i <= ci) ? "done" : i === ci ? "now" : "";
  });
}

function render() {
  renderRole();
  $("#deskDept").value = state.deskDept;
  if (state.role === "admin") renderAdmin();
  renderQueue();
  // Don't rebuild the detail panel while the doctor is typing in it.
  const typing = document.activeElement && document.activeElement.id === "dictation" && state.listening !== "dictation";
  if (!typing) renderDetail();
  renderJourney();
}

// ---------------- Guided tour hook (read-only) ----------------
window.saathi = {
  get step() { return state.step; },
  get pending() { return Boolean(state.pending); },
  get busy() { return state.busy; },
  get registeredMs() { return queue.find((p) => p.live)?.registeredMs || 0; },
  get mode() { return state.mode; },
  get role() { return state.role; },
  setRole: (r) => setRole(r, { keepUrl: true }),
};

// ---------------- Boot ----------------
const EMPTY_DETAIL = $("#detail").innerHTML;
$("#deskDept").innerHTML = DEPARTMENTS.map((d) => `<option>${esc(d.name)}</option>`).join("");
$("#deskDept").addEventListener("change", (e) => {
  state.deskDept = e.target.value;
  render();
});
$("#callNextBtn").addEventListener("click", () => (ensureDevice(), callNext()));
$("#walkInBtn").addEventListener("click", () => {
  const f = $("#walkInForm");
  f.hidden = !f.hidden;
  if (!f.hidden) $("#wiName").focus();
});
$("#wiLang").innerHTML = LANGS.map((l) => `<option value="${l.code}">${l.english}</option>`).join("");
$("#walkInForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("#wiName").value.trim();
  if (!name) return;
  addWalkIn({ name, age: $("#wiAge").value.trim(), lang: $("#wiLang").value });
  e.target.reset();
  e.target.hidden = true;
});
document.querySelectorAll(".roles [data-role]").forEach((b) => b.addEventListener("click", () => setRole(b.dataset.role)));
$("#staffBtn").addEventListener("click", askForStaff);

// ---------------- Intro, guided demo, sides ----------------
$("#glossToggle").addEventListener("change", (e) => document.body.classList.toggle("gloss", e.target.checked));
$("#tourBtn").addEventListener("click", startTour);
$("#tourStop").addEventListener("click", stopTour);
$("#introTour").addEventListener("click", startTour);
$("#introSelf").addEventListener("click", () => {
  $("#intro").hidden = true;
  sessionStorage.setItem("saathi-intro", "seen");
});
$("#endSelf").addEventListener("click", () => {
  $("#tourEnd").hidden = true;
  sessionStorage.setItem("saathi-intro", "seen");
  location.reload();
});
$("#endReplay").addEventListener("click", () => {
  $("#tourEnd").hidden = true;
  sessionStorage.setItem("saathi-tour", "A");
  location.reload();
});
setInterval(() => state.role === "admin" && renderAdmin(), 30_000);

$("#resetBtn").addEventListener("click", () => {
  stopSpeaking();
  stopListening();
  location.reload();
});
setInterval(() => ($("#clock").textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })), 10000);
$("#clock").textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

if (!canListen || isBrave) $("#helperNote").innerHTML = `${isBrave ? "Brave doesn't provide speech recognition." : "This browser can't do speech recognition."} Use <b>Google Chrome</b> for voice, or tap <b>∿</b> / ⌨ to try it.`;
initLocalVoice().then(() => loadStatus()).then(renderDeviceChip);
showLanguagePicker();
setMic("off");
render();
const params = new URLSearchParams(location.search);
setRole(params.get("view") || "all", { keepUrl: true });
const syncTopbar = () => document.documentElement.style.setProperty("--topbar-h", `${$(".topbar").offsetHeight}px`);
syncTopbar();
addEventListener("resize", () => {
  syncTopbar();
  if (state.role === "all" && narrow()) setRole("patient", { keepUrl: true });
});
if (!resumeTour() && !params.has("skipintro") && !sessionStorage.getItem("saathi-intro")) $("#intro").hidden = false;
// Warm up the voice list (Chrome loads voices lazily).
voiceFor("en-IN");
