// Checks the local open models end to end, against a running Saathi (default http://localhost:3000):
//   1. Ears:  recorded speech -> Whisper (via /api/stt) -> what Saathi understood (/api/intake)
//   2. Brain: lines the built-in rules don't know -> does gemma3:1b (LOCAL_LLM_MODEL) do better?
//   3. Voice: MMS speaks Kannada and Tamil (/api/tts returns audio)
// Usage: npm run test:local -- <dir from test/make-test-audio.sh>
import { readFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE || "http://localhost:3000";
const dir = process.argv[2];
const post = (p, body, type = "application/json") =>
  fetch(BASE + p, { method: "POST", headers: { "Content-Type": type }, body: type === "application/json" ? JSON.stringify(body) : body });
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);

const status = await fetch(BASE + "/api/status").then((r) => r.json());
console.log(`Server: mode=${status.mode} model=${status.model} voice=${JSON.stringify(status.voice)}\n`);

// ---------- 1. Ears: speech -> Whisper -> Saathi understanding ----------
// field each line answers, and what Saathi should understand from it
const EXPECT = [
  ["consent", (r) => r.yes === true, "yes"],
  ["name", (r) => /ಲಕ್ಷ್ಮ|laksh/i.test(r.value), "Lakshmamma"],
  ["age", (r) => r.value === "62", "62"],
  ["problem", (r) => /fever/.test(r.value) && /pain|ache/.test(r.value), "fever + body pain"],
  ["since", (r) => r.value === "3 days", "3 days"],
  ["@translate", (tr) => /water/i.test(tr.text) && /cough/i.test(tr.text), "doctor reads: no cough, no vomiting, less water"],
  ["@transcript", (s) => s.text === "" || (/ಊಟ/.test(s.text) && !/(\S+)(\s+\1){3}/.test(s.text)), "a real sentence, or empty (= ask again), never a loop"],
  ["consent", (r) => r.emergency?.flag === true, "EMERGENCY (dog bite)"],
  ["problem", (r) => /fever/.test(r.value) && /head/.test(r.value), "fever + headache"],
];
if (dir) {
  const lines = readFileSync(join(dir, "lines.txt"), "utf8").trim().split("\n").map((l) => l.split("|"));
  for (const [i, [file, lang, spoken]] of lines.entries()) {
    const t0 = Date.now();
    const s = await post(`/api/stt?lang=${lang}`, readFileSync(join(dir, `${file}.wav`)), "audio/wav").then((r) => r.json());
    const ms = Date.now() - t0;
    const [field, ok, want] = EXPECT[i] || [];
    if (field === "@translate") {
      const tr = await post("/api/translate", { text: s.text, from: lang, to: "en" }).then((r) => r.json());
      check(`Ears ${file}: “${spoken}”`, ok(tr), `heard “${s.text}” (${ms} ms) → doctor reads: ${tr.text} [${tr.source}] (want ${want})`);
      continue;
    }
    if (field === "@transcript") {
      check(`Ears ${file}: “${spoken}”`, ok(s), `heard “${s.text || "(nothing usable → Saathi asks again)"}” (${ms} ms) (want ${want})`);
      continue;
    }
    const r = await post("/api/intake", { lang, field, transcript: s.text }).then((r) => r.json());
    check(`Ears ${file}: “${spoken}”`, ok(r), `heard “${s.text}” (${ms} ms) → understood ${JSON.stringify(field === "consent" && r.emergency?.flag ? "EMERGENCY" : r.value)} [${r.source}] (want ${want})`);
  }
}

// ---------- 2. Brain: rules vs local model on lines the rules don't know ----------
// Each: a line, the field, a test for a good answer. Run once through /api/intake (local mode).
const HARD = [
  ["kn", "problem", "ನನ್ನ ಮಗನಿಗೆ ರಾತ್ರಿ ಇಡೀ ನಿದ್ದೆ ಬರ್ತಿಲ್ಲ", (v) => /sleep|insomnia/i.test(v), "can't sleep"],
  ["ta", "problem", "காலையில இருந்து கண்ணு சிவந்து இருக்கு", (v) => /eye/i.test(v) && /red/i.test(v), "red eye"],
  ["hi", "problem", "पेशाब में जलन हो रही है", (v) => /urin|burn/i.test(v), "burning urination"],
  ["te", "problem", "నడుము నొప్పి బాగా ఉంది", (v) => /back|waist|lower/i.test(v), "back pain"],
  ["en", "problem", "my sugar has been very high and I feel dizzy", (v) => /sugar|diabet|glucose/i.test(v) && /dizz/i.test(v), "high sugar + dizzy"],
  ["kn", "since", "ಒಂದೂವರೆ ತಿಂಗಳಿಂದ", (v) => /1\.5|one and a half|6 weeks|45 days|month/i.test(v), "1.5 months"],
];
for (const [lang, field, text, good, want] of HARD) {
  const t0 = Date.now();
  const r = await post("/api/intake", { lang, field, transcript: text }).then((r) => r.json());
  check(`Brain ${lang}/${field}: “${text}”`, good(r.value || ""), `→ ${JSON.stringify(r.value)} conf=${r.confidence} [${r.source}] ${Date.now() - t0} ms (want ${want})`);
}
// Safety: the local model must never be able to hide an emergency the rules catch.
const em = await post("/api/intake", { lang: "kn", field: "problem", transcript: "ನಾಯಿ ಕಚ್ಚಿದೆ, ರಕ್ತ ಬರ್ತಿದೆ" }).then((r) => r.json());
check("Safety: dog bite still an emergency in local mode", em.emergency?.flag === true, em.emergency?.reason_en);
// Translation of a doctor sentence that isn't in the phrasebook
const tr = await post("/api/translate", { text: "Please avoid oily food and sleep early for one week.", from: "en", to: "kn" }).then((r) => r.json());
check("Safety: the small local model never translates medical speech", tr.source !== "local", `[${tr.source}] ${tr.text}`);

// ---------- 3. Voice ----------
for (const lang of ["kn", "ta"]) {
  const t0 = Date.now();
  const r = await post(`/api/tts?lang=${lang}`, { text: lang === "kn" ? "ನಿಮ್ಮ OPD ಟೋಕನ್ GM-030. ಕುಳಿತು ಕಾಯಿರಿ." : "உடனே Casualty-க்கு போங்க." });
  const buf = Buffer.from(await r.arrayBuffer());
  check(`Voice ${lang}: MMS speaks`, r.ok && buf.subarray(0, 4).toString() === "RIFF" && buf.length > 20_000, `${(buf.length / 1024).toFixed(0)} KB wav in ${Date.now() - t0} ms`);
}

console.log(results.join("\n"));
const fails = results.filter((r) => !r.startsWith("PASS")).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
