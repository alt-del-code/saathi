// Guided demo: plays both stories through the real app, the way a person would: it taps the
// same buttons and sends the same ∿ sample lines. Nothing is pre-rendered or faked.
// Scenario A (Tamil dog bite) ends with a page reload, so B starts clean; sessionStorage carries on.

const $ = (s) => document.querySelector(s);
const KEY = "saathi-tour";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let stopped = false;
// ?fasttour: same steps, short reading pauses (for automated tests only)
const PACE = new URLSearchParams(location.search).has("fasttour") ? 0.08 : 1;

class Stopped extends Error {}
const guard = () => {
  if (stopped) throw new Stopped();
};

/** Wait until Saathi has finished talking and the page has settled. */
async function idle(timeout = 90_000) {
  const t0 = Date.now();
  let calm = 0;
  while (Date.now() - t0 < timeout) {
    guard();
    const busy = window.saathi?.busy || $("#micBtn")?.classList.contains("busy");
    calm = busy ? 0 : calm + 1;
    if (calm >= 3) return;
    await sleep(150);
  }
}

/** Show a caption, give people time to read it (voices may be missing, so never rely on audio). */
async function caption(text, { scene = "", minMs = 0 } = {}) {
  guard();
  $("#tourText").textContent = text;
  if (scene) $("#tourScene").textContent = scene;
  const words = text.split(/\s+/).length;
  await sleep(PACE * Math.max(minMs, Math.min(7000, 1400 + words * 230)));
  guard();
}

function spot(el) {
  document.querySelectorAll(".tour-spot").forEach((e) => e.classList.remove("tour-spot"));
  if (!el) return;
  el.classList.add("tour-spot");
  el.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// On a laptop the tour shows everyone side by side. On a phone it switches the "View as"
// screen to whoever is acting: the patient, the front desk or the doctor.
const narrow = () => matchMedia("(max-width: 1020px)").matches;
function side(role) {
  const want = narrow() ? role : "all";
  if (window.saathi?.role !== want) window.saathi?.setRole(want);
}

async function click(sel) {
  guard();
  const el = typeof sel === "string" ? $(sel) : sel;
  if (!el) throw new Error(`Tour: ${sel} not found`);
  el.click();
  await sleep(150);
  await idle();
}

async function waitFor(sel, timeout = 20_000) {
  const t0 = Date.now();
  while (!$(sel)) {
    guard();
    if (Date.now() - t0 > timeout) throw new Error(`Tour: ${sel} never appeared`);
    await sleep(150);
  }
  return $(sel);
}

function begin() {
  stopped = false;
  if (!sessionStorage.getItem("saathi-tour-role")) sessionStorage.setItem("saathi-tour-role", window.saathi?.role || "all");
  document.body.classList.add("touring", "gloss");
  $("#glossToggle").checked = true;
  $("#tourBar").hidden = false;
  $("#intro").hidden = true;
}

function restoreRole() {
  const r = sessionStorage.getItem("saathi-tour-role");
  sessionStorage.removeItem("saathi-tour-role");
  if (r && window.saathi?.role !== r) window.saathi?.setRole(r);
}

export function stopTour() {
  stopped = true;
  sessionStorage.removeItem(KEY);
  restoreRole();
  document.body.classList.remove("touring");
  $("#tourBar").hidden = true;
  spot(null);
}

// ---------------- Scenario A: Tamil dog bite ----------------
async function scenarioA() {
  side("patient");
  await caption("Hosur, a border city: Tamil, Telugu, Kannada and Hindi speakers share one OPD queue. Murugan speaks Tamil.", { scene: "1 / 2 · Emergency on the first sentence" });
  spot($('.lang-tile[data-lang="ta"]'));
  await caption("One tap on his own script. After that, everything is voice.");
  await click('.lang-tile[data-lang="ta"]');
  spot($(".msg.in:last-child"));
  await caption("Saathi asks for consent in Tamil. He answers with one voice note: “Okay. A dog bit me, my leg is bleeding.”");
  await click("#sampleBtn");
  spot($(".em-card"));
  await caption("Caught on the first sentence. Intake stops and he's told, in Tamil, to go to Casualty now.");
  side("desk");
  spot($("#alerts .alert"));
  await caption("The hospital gets a red alert with his own words. A false alarm beats a missed one: this check runs on every sentence.", { minMs: 4500 });
  sessionStorage.setItem(KEY, "B");
  location.reload(); // a clean page for the second story
  await sleep(10_000); // the reload ends this script
}

// ---------------- Scenario B: Kannada fever, the full journey ----------------
const INTAKE_CAPTIONS = {
  consent: "Spoken consent comes first, before anything is stored (India's DPDP Act). She says “haudu, sari”: yes, okay.",
  name: "Six short questions, one at a time. Her name…",
  age: "…her age, in Kannada words: “aravatteradu” becomes 62…",
  phone: "…her phone number, English digits spoken in Kannada, the way people actually say it…",
  problem: "…the problem, Kannada mixed with English: “Fever bandide, mai kai novu” (fever, body ache)…",
  since: "…since when: “mooru dina”, three days…",
  allergies: "…and allergies. She mentions she takes a BP tablet.",
  confirm: "Critical answers are read back for a yes, so a mishearing can't slip through.",
};

async function scenarioB() {
  side("patient");
  await caption("Lakshmamma, 62, speaks Kannada with a little English. She has never used an app to book anything.", { scene: "2 / 2 · Registered, queued, interpreted, sent home with a plan" });
  await click('.lang-tile[data-lang="kn"]');
  for (let i = 0; i < 14 && !$(".token-card"); i++) {
    const s = window.saathi;
    const key = s.pending ? "confirm" : s.step;
    if (INTAKE_CAPTIONS[key]) await caption(INTAKE_CAPTIONS[key], { minMs: 1800 });
    await click("#sampleBtn");
  }
  await waitFor(".token-card");
  spot($(".token-card"));
  const reg = window.saathi.registeredMs;
  await caption(`Done. Her OPD token, room and wait time, as a card and a voice note. No counter queue.${reg ? ` (Registration took ${Math.round(reg / 1000)} s here, with sample lines.)` : ""}`, { minMs: 4000 });

  side("desk");
  spot($("#detail .summary"));
  await caption("On the hospital side: an English summary for the doctor, with every answer beside her own Kannada words.", { minMs: 4000 });

  spot($("#callNextBtn"));
  await caption("The front desk calls patients in. Saathi keeps her updated in Kannada, so she can sit instead of crowding the door.");
  for (let n = 1; n <= 7; n++) {
    await click("#callNextBtn");
    if (n === 1) {
      side("patient");
      spot($(".msg.in:last-child"));
      await caption("“5 people before you. Please come and sit near Room 4.”", { minMs: 2500 });
      side("desk");
    } else if (n === 4) {
      side("patient");
      spot($(".msg.in:last-child"));
      await caption("“Only 2 people before you now.”", { minMs: 2200 });
      side("desk");
    } else if (n < 7) await sleep(700);
  }
  side("patient");
  await caption("Her turn. She's called in by her token number, in Kannada.", { minMs: 2500 });

  side("doctor");
  await waitFor("#doctorSample");
  spot($("#doctorSample"));
  await caption("In the consultation the doctor speaks English. She hears Kannada.");
  await click("#doctorSample");
  side("patient");
  spot($(".msg.in:last-child"));
  await caption("She can replay it slower, or ask for simpler words.", { minMs: 2500 });
  await caption("She answers in Kannada: “No cough, no vomiting. I'm drinking a little less water.”");
  await click("#sampleBtn");
  side("doctor");
  spot($("#log .log-item.patient:last-child"));
  await caption("The doctor reads it in English, and also sees exactly what she heard (the back-translation).", { minMs: 3500 });

  spot($("#dictSample"));
  await caption("The doctor dictates the care plan in English, in about 10 seconds.");
  await click("#dictSample");
  await click("#structureBtn");
  await waitFor("#approveBtn");
  spot($(".plan-table"));
  await caption("Saathi turns it into a schedule: medicine, morning / afternoon / night, after food, 3 days, test, follow-up.", { minMs: 3500 });
  spot($("#approveBtn"));
  await caption("Nothing reaches the patient until the doctor taps Approve.");
  await click("#approveBtn");

  side("patient");
  spot($(".med-card"));
  await caption("She gets a picture card she doesn't need to read, and the plan as a voice note in Kannada, warning signs included.", { minMs: 4500 });
  await caption("She asks: “Should I take this tablet before food or after?”");
  await click("#sampleBtn");
  spot($(".msg.in:last-child"));
  await caption("Answered only from the plan the doctor approved. Anything else goes back to the doctor.", { minMs: 3500 });
  spot(null);
  finish();
}

function finish() {
  sessionStorage.removeItem(KEY);
  restoreRole();
  document.body.classList.remove("touring");
  $("#tourBar").hidden = true;
  const reg = window.saathi.registeredMs;
  $("#endReg").textContent = reg ? `${Math.round(reg / 1000)} seconds` : "—";
  $("#tourEnd").hidden = false;
}

async function run(part) {
  begin();
  try {
    if (part === "B") await scenarioB();
    else await scenarioA();
  } catch (e) {
    if (!(e instanceof Stopped)) {
      console.error(e);
      $("#tourText").textContent = `The demo stopped: ${e.message}. Press Start over and try again.`;
      sessionStorage.removeItem(KEY);
    }
  }
}

export function startTour() {
  sessionStorage.removeItem(KEY);
  // always start from a clean page
  if (window.saathi?.step !== "lang") {
    sessionStorage.setItem(KEY, "A");
    location.reload();
    return;
  }
  run("A");
}

// Continue a tour across the reload between the two stories.
export function resumeTour() {
  const part = sessionStorage.getItem(KEY);
  if (!part) return false;
  run(part);
  return true;
}
