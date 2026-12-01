// End-to-end check in headless Chrome over the DevTools protocol. No mic: uses the app's ∿ sample lines.
// Start the app first (npm start), then: npm run e2e [screenshot-dir]
// Set CHROME_PATH if Chrome isn't at the default macOS location.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
const shot = async (name) => { if (!process.argv[2]) return; const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(process.argv[2], name + ".png"), Buffer.from(r.data, "base64")); };

const SCRATCH = process.argv[2];
const PORT = 9333;
const chrome = spawn(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(SCRATCH || tmpdir(), "chrome-"))}`,
  "--no-first-run", "--window-size=1920,1080", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0;
const pending = new Map();
const errors = [];
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
}
async function connect() {
  for (let t = 0; t < 40; t++) {
    try {
      const list = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json());
      const page = list.find((x) => x.type === "page");
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r) => (ws.onopen = r));
        ws.onmessage = (m) => {
          const d = JSON.parse(m.data);
          if (d.id && pending.has(d.id)) {
            const p = pending.get(d.id);
            pending.delete(d.id);
            d.error ? p.rej(new Error(d.error.message)) : p.res(d.result);
          }
          if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
          if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
        };
        return;
      }
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome did not start");
}
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
// helpers injected into the page
const H = `
  window.$q = (s) => document.querySelector(s);
  window.$$q = (s) => [...document.querySelectorAll(s)];
  window.sleep = (ms) => new Promise(r => setTimeout(r, ms));
  window.idle = async () => { for (let i=0;i<120;i++){ await sleep(150); const m=$q('#micBtn'); if(!m.classList.contains('busy')) { await sleep(150); if(!$q('#micBtn').classList.contains('busy')) return true; } } return false; };
  window.lastBubbles = (n=3) => $$q('#chat .msg.in .transcript:not(.gloss)').slice(-n).map(e=>e.textContent);
  window.rows = () => $$q('#queueList .q-item').map(li => li.querySelector('.q-token').textContent.trim() + ' ' + li.querySelector('.status').textContent);
  window.sample = async () => { $q('#sampleBtn').click(); await sleep(100); return idle(); };
  window.typeLine = async (t) => { $q('#typeBtn').click(); $q('#typeInput').value = t; $q('#typeForm').requestSubmit(); await sleep(100); return idle(); };
  window.toastText = () => $q('#toast').hidden ? '' : $q('#toast').textContent;
`;
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);

async function load() {
  await send("Page.navigate", { url: "http://localhost:3000/?skipintro" });
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    try { if (await ev(`return !!document.querySelector('.lang-tile')`)) break; } catch {}
  }
  await ev(H + "return true");
}

try {
  await connect();
  await send("Runtime.enable");
  await send("Page.enable");

  // ---------- Scenario A: Tamil dog bite ----------
  await load();
  await ev(`$q('.lang-tile[data-lang="ta"]').click(); await idle(); await sample(); return true`);
  const a = await ev(`return { em: !!$q('.em-card'), alert: $q('#alerts .alert h3')?.textContent || '', step: rows()[0] }`);
  check("A: dog bite → Casualty card on phone", a.em);
  check("A: red alert on console", /EMERGENCY/.test(a.alert), a.alert);

  // ---------- Scenario B: Kannada fever, through the new desk features ----------
  await load();
  const start = await ev(`return { rows: rows().length, count: $q('#queueCount').textContent, dept: $q('#deskDept').value, opts: $$q('#deskDept option').length }`);
  check("Seed: 6 departments in desk selector", start.opts === 6, `${start.opts}`);
  check("Seed: General Medicine line shows waiting count", start.count === "6", `count=${start.count}, rows=${start.rows}`);

  await ev(`$q('.lang-tile[data-lang="kn"]').click(); await idle(); return true`);
  // consent, name, age, phone, (readback yes), problem, since, (readback yes), allergies, (readback yes)
  for (let i = 0; i < 11; i++) {
    const done = await ev(`if ($q('.token-card')) return true; await sample(); return !!$q('.token-card')`);
    if (done) break;
  }
  const top = await ev(`return $$q('#queueList .q-item')[0]?.dataset.id`);
  check("B: Saathi patient pinned at top of queue", top === "live", top);
  const tok = await ev(`return { token: $q('.token-card .num')?.textContent, foot: $q('.token-foot')?.textContent, live: rows().find(r => r.startsWith('GM-030')), pos: $$q('#queueList .q-item').find(li=>li.dataset.id==='live')?.querySelector('.q-token small')?.textContent }`);
  check("B: token issued", tok.token === "GM-030", tok.token);
  check("B: patient is #7 in line (6 ahead)", tok.pos === "#7", tok.pos);
  check("B: privacy hint on token card (Kannada)", /ಡಿಲೀಟ್/.test(tok.foot || ""), tok.foot);
  const hoWait = await ev(`$q('.roles [data-role=patient]').click(); await sleep(150); const t = $q('#handoff').hidden ? '' : $q('#handoff').textContent; $q('.roles [data-role=all]').click(); await sleep(100); return t`);
  check("Hand-off: after the token, Patient view points to the front desk", /front desk/i.test(hoWait), hoWait.trim().slice(0, 90));
  const sug = await ev(`return $$q('#queueList .q-item').find(li=>li.dataset.id==='live')?.querySelector('.prio.hint')?.textContent || ''`);
  await shot("1-token");
  check("B: 62-year-old gets a priority *suggestion*, not auto-applied", /60\+/.test(sug), sug);

  // Call next once → 5 ahead announcement
  await ev(`$q('#callNextBtn').click(); await sleep(300); await idle(); return true`);
  let b = await ev(`return lastBubbles(1)[0]`);
  check("B: 'Call next' → spoken '5 ahead' update in Kannada", /5 ಜನ/.test(b), b);
  // three more → 2 ahead
  for (let i = 0; i < 3; i++) await ev(`$q('#callNextBtn').click(); await sleep(300); await idle(); return true`);
  b = await ev(`return lastBubbles(1)[0]`);
  check("B: 3 more calls → spoken '2 ahead' update", /2 ಜನ/.test(b), b);
  const bubblesBefore = await ev(`return $$q('#chat .msg.in').length`);
  await ev(`$q('#callNextBtn').click(); await sleep(300); await idle(); return true`);
  const bubblesAfter = await ev(`return $$q('#chat .msg.in').length`);
  check("B: no repeat announcement at 1 ahead", bubblesAfter === bubblesBefore, `${bubblesBefore}→${bubblesAfter}`);
  // no-show the last person ahead instead of calling them
  const ns = await ev(`const li = $$q('#queueList .q-item').find(li => li.querySelector('.status').textContent==='Waiting' && li.dataset.id!=='live'); li.querySelector('[data-act=noshow]').click(); await sleep(200); return rows().filter(r=>/No-show/.test(r)).length`);
  check("Desk: No-show button", ns >= 1);
  await ev(`$q('#callNextBtn').click(); await sleep(300); await idle(); return true`);
  const called = await ev(`return { st: rows().find(r=>r.startsWith('GM-030')), msg: lastBubbles(2).join(' | ') }`);
  check("B: her turn → called in, in Kannada", /With doctor/.test(called.st) && /ಟೋಕನ್ GM-030/.test(called.msg), called.st);

  // interpreter: doctor sample → Slower / Simpler buttons
  await ev(`$q('#doctorSample').click(); await sleep(300); await idle(); return true`);
  const rs = await ev(`const b = $$q('#chat .re-say').pop(); return b ? { slow: !!b.querySelector('[data-re=slow]'), simpleDisabled: b.querySelector('[data-re=simple]').disabled } : null`);
  check("B: doctor's words have Slower / Simpler buttons", rs && rs.slow, JSON.stringify(rs));
  check("B: Simpler disabled in demo mode (needs Claude)", rs && rs.simpleDisabled);
  await ev(`await sample(); await sleep(500); return true`);
  const k9 = await ev(`return $$q('#log .log-item.patient .main').pop()?.textContent || ''`);
  await shot("2-consult");
  check("B: K9 reaches doctor incl. 'drinking less water'", /drinking less water/.test(k9), k9);

  // care plan with a dictated warning sign
  await ev(`$q('#dictSample').click(); await sleep(100); const t=$q('#dictation'); t.value = t.value + ' If the fever goes above 102 come immediately.'; t.dispatchEvent(new Event('input')); $q('#structureBtn').click(); for (let i=0;i<40 && !$q('#approveBtn');i++) await sleep(150); return true`);
  const rev = await ev(`return $q('.plan-table')?.parentElement.textContent.includes('Warning signs') || $q('#detail').textContent.includes('Warning signs:')`);
  check("Plan: doctor sees dictated warning sign before approving", rev);
  await ev(`$q('#approveBtn').click(); await sleep(300); await idle(); return true`);
  const card = await ev(`return $q('.med-card .mc-warn')?.textContent || ''`);
  check("Plan: picture card has a ⚠ warning-signs row (Kannada template)", /ಎಚ್ಚರಿಕೆ/.test(card) && /ತಕ್ಷಣ ಆಸ್ಪತ್ರೆಗೆ/.test(card), card.slice(0, 120));

  // grounded question, then an off-plan one that must be logged for the doctor
  await ev(`await sample(); return true`);
  const g = await ev(`return lastBubbles(1)[0]`);
  check("Q&A: K10 answered from the plan", /ಊಟದ ನಂತರ/.test(g), g);
  await ev(`await typeLine('ನಾನು ಮೊಸರು ತಿನ್ನಬಹುದಾ?'); await sleep(300); return true`);
  const q = await ev(`return { badge: $$q('#queueList .q-badge').map(e=>e.textContent).join(), panel: $q('.panel.questions')?.textContent.slice(0,160) || '' }`);
  check("Q&A: off-plan question logged for doctor (badge + panel)", /❓1/.test(q.badge) && /Questions for the doctor/.test(q.panel), q.panel);

  // desk: priority, walk-in, admin
  const pr = await ev(`$q('#deskDept').value='Orthopaedics'; $q('#deskDept').dispatchEvent(new Event('change')); await sleep(100);
    const before = rows().filter(r=>/Waiting/.test(r)).map(r=>r.split(' ')[0].replace(/#\\d+/,''));
    const li = $$q('#queueList .q-item').find(l => /Meenakshi/.test(l.textContent)); li.querySelector('[data-act=prio]').click(); await sleep(100);
    const after = rows().filter(r=>/Waiting/.test(r)).map(r=>r.split(' ')[0].replace(/#\\d+/,''));
    return { before, after, star: !!$$q('#queueList .prio.on').length }`);
  check("Desk: ★ Priority moves 69-year-old to the front of Orthopaedics", pr.after[0] === "OR-034" && pr.star, `${pr.before.join(",")} → ${pr.after.join(",")}`);
  await ev(`$q('#walkInBtn').click(); $q('#wiName').value='Test Walkin'; return true`); await shot("4-walkin"); await ev(`$q('#walkInBtn').click(); return true`);
  const wi = await ev(`$q('#walkInBtn').click(); $q('#wiName').value='Test Walkin'; $q('#wiAge').value='50'; $q('#walkInForm').requestSubmit(); await sleep(150); return rows().find(r=>r.startsWith('OR-036')) || ''`);
  check("Desk: walk-in added with next token", /OR-036/.test(wi), wi);
  const ad = await ev(`$q('.roles [data-role=admin]').click(); await sleep(100); return { tiles: $$q('.admin .tile b').map(b=>b.textContent), rows: $$q('.admin-table tbody tr').length, gm: $$q('.admin-table tbody tr')[0].textContent.replace(/\\s+/g,' ').trim() }`);
  await shot("3-admin");
  check("Admin: 6 departments with volume + avg wait", ad.rows === 6, `tiles=${ad.tiles.join(" / ")} · GM: ${ad.gm.slice(0, 110)}`);
  await ev(`$q('.roles [data-role=all]').click(); return true`);

  // ---------- View as: each person sees their own screen, and state carries across ----------
  const vis = (sel) => `(()=>{const e=$q('${sel}'); return !!e && e.offsetParent !== null})()`;
  const roleView = await ev(`
    const out = {};
    const go = async (r) => { $q('.roles [data-role='+r+']').click(); await sleep(150); };
    await go('patient'); out.patient = { phone: ${vis(".phone")}, console: ${vis(".console")}, url: location.search };
    await go('desk');    out.desk = { phone: ${vis(".phone")}, callNext: ${vis("#callNextBtn")}, walkIn: ${vis("#walkInBtn")}, plan: ${vis("#sec-plan")}, title: $q('#consoleTitle').textContent };
    await go('doctor');  out.doctor = { phone: ${vis(".phone")}, walkIn: ${vis("#walkInBtn")}, plan: ${vis("#sec-plan")}, nav: $$q('.d-nav button').map(b=>b.textContent), title: $q('#consoleTitle').textContent };
    await go('admin');   out.admin = { table: ${vis(".admin-table")}, queue: ${vis("#queueList")}, sample: ${vis(".sample-tag")} };
    await go('all');     out.all = { phone: ${vis(".phone")}, console: ${vis(".console")}, url: location.search };
    return out;`);
  check("View as Patient: phone only, URL ?view=patient", roleView.patient.phone && !roleView.patient.console && /view=patient/.test(roleView.patient.url));
  check("View as Front desk: queue tools, no phone, no care-plan tools", !roleView.desk.phone && roleView.desk.callNext && roleView.desk.walkIn && !roleView.desk.plan, roleView.desk.title);
  check("View as Doctor: care plan + section bar, no walk-in", !roleView.doctor.phone && roleView.doctor.plan && !roleView.doctor.walkIn && roleView.doctor.nav.length >= 4, roleView.doctor.nav.join(" · "));
  check("View as Admin: dashboard (marked sample data), no queue", roleView.admin.table && !roleView.admin.queue && roleView.admin.sample);
  check("View as Everyone: both sides, clean URL", roleView.all.phone && roleView.all.console && !/view=/.test(roleView.all.url), roleView.all.url);
  if (process.argv[2]) {
    await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    for (const r of ["patient", "desk", "doctor", "admin"]) { await ev(`$q('.roles [data-role=${r}]').click(); await sleep(250); return true`); await shot(`role-${r}`); }
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const r of ["patient", "doctor"]) { await ev(`$q('.roles [data-role=${r}]').click(); await sleep(250); return true`); await shot(`m-role-${r}`); }
    await send("Emulation.clearDeviceMetricsOverride");
    await ev(`$q('.roles [data-role=all]').click(); await sleep(150); return true`);
  }
  const ho = await ev(`$q('.roles [data-role=doctor]').click(); await sleep(150); const h = $q('#handoff'); const r = { shown: !h.hidden, text: h.textContent }; $q('.roles [data-role=all]').click(); return r`);
  check("Hand-off cue points to the next person", ho.shown, ho.text.trim().slice(0, 90));

  // staff help, then delete-my-data
  await ev(`$q('#staffBtn').click(); await sleep(200); await idle(); return true`);
  const st = await ev(`return { alert: !!$q('#alerts .alert.staff'), msg: lastBubbles(1)[0] }`);
  check("Patient: 🙋 staff button → console alert + Kannada reply", st.alert && /ಸಿಬ್ಬಂದಿ/.test(st.msg), st.msg);
  await ev(`await typeLine('ಡಿಲೀಟ್ ಮಾಡಿ'); await sleep(400); return true`);
  const del = await ev(`return { live: queue_has_live = $$q('#queueList .q-item').some(li=>li.dataset.id==='live'), chat: $q('#chat').textContent, alerts: $$q('#alerts [data-pid=live]').length, mic: $q('#micBtn').disabled }`);
  check("Delete: patient removed from queue + alerts", !del.live && del.alerts === 0);
  check("Delete: chat cleared, confirmation in Kannada, mic off", /ಅಳಿಸಲಾಗಿದೆ/.test(del.chat) && del.chat.length < 200 && del.mic, del.chat.slice(0, 80));

  // ---------- Investor view: intro + guided demo end to end ----------
  await ev(`sessionStorage.clear(); return true`);
  await send("Page.navigate", { url: "http://localhost:3000/?fasttour" });
  for (let i = 0; i < 60; i++) { await sleep(250); try { if (await ev(`return !!document.querySelector('.lang-tile')`)) break; } catch {} }
  await ev(H + "return true");
  const intro = await ev(`return !$q('#intro').hidden`);
  check("Intro: shown on a first visit", intro);
  await shot("5-intro");
  await ev(`$q('#introTour').click(); return true`);
  // Scenario A runs, the page reloads, Scenario B runs; poll for the end card
  let end = false, sawAlert = false, tourErr = "";
  for (let i = 0; i < 400 && !end; i++) {
    await sleep(500);
    try {
      const st = await ev(`return { end: !document.querySelector('#tourEnd').hidden, alert: !!document.querySelector('#alerts .alert:not(.staff)'), text: document.querySelector('#tourText')?.textContent || '' }`);
      end = st.end; sawAlert ||= st.alert;
      if (/The demo stopped/.test(st.text)) { tourErr = st.text; break; }
      if (i === 30) await shot("6-tour");
    } catch {}
  }
  check("Tour: Scenario A showed the Casualty alert", sawAlert);
  check("Tour: ran both stories to the end card", end, tourErr);
  const fin = await ev(`return { card: !!document.querySelector('.med-card'), reg: document.querySelector('#endReg').textContent, touring: document.body.classList.contains('touring') }`);
  check("Tour: approved medicine card reached the patient", fin.card);
  check("Tour: end card shows measured registration time", /seconds/.test(fin.reg), fin.reg);
  check("Tour: page interactive again after the tour", !fin.touring);
  await shot("7-end");
} catch (e) {
  results.push(`ERROR ${e.message}`);
} finally {
  console.log(results.join("\n"));
  console.log(`\nJS errors on page: ${errors.length ? "\n  " + errors.join("\n  ") : "none"}`);
  process.exitCode = results.some((r) => !r.startsWith("PASS")) || errors.length ? 1 : 0;
  try { ws?.close(); } catch {}
  chrome.kill();
}
