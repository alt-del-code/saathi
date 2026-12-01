// Saathi AI layer. Each task has a Claude path and a rule-based demo path.
// Claude is used only when ANTHROPIC_API_KEY is set; any Claude error falls back to rules,
// so the app always answers and never blocks a patient.
import Anthropic from "@anthropic-ai/sdk";
import * as R from "./rules.js";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const EFFORT = EFFORTS.includes(process.env.CLAUDE_EFFORT) ? process.env.CLAUDE_EFFORT : "low"; // voice UX: keep turns fast
const hasKey = Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim() && !/^(sk-ant-\.\.\.|your|changeme)/i.test(process.env.ANTHROPIC_API_KEY.trim()));
const client = hasKey ? new Anthropic({ timeout: 25_000, maxRetries: 0 }) : null;
// Optional small open model on this computer (Ollama), used only when there is no Claude key,
// and only to fill gaps the rules can't: an answer they didn't understand, a sentence not in the
// phrasebook. Safety checks (emergencies) and the care plan always stay on rules or Claude.
const LOCAL_MODEL = (process.env.LOCAL_LLM_MODEL || "").trim();
const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
const useLocal = () => !client && Boolean(LOCAL_MODEL);

const LANG_NAMES = { ta: "Tamil", kn: "Kannada", te: "Telugu", hi: "Hindi", en: "English" };
const FIELDS = ["consent", "name", "age", "phone", "problem", "since", "allergies", "confirm"];

export function status() {
  return { mode: hasKey ? "claude" : LOCAL_MODEL ? "local" : "demo", model: hasKey ? MODEL : LOCAL_MODEL || null, languages: R.LANGS };
}

const SYSTEM = `You are Saathi, the voice assistant of a busy Indian government hospital OPD (Hosur and Bengaluru).
Patients are often elderly, low-literacy, first-time smartphone users. They speak Tamil, Kannada, Telugu, Hindi or English and often mix languages (e.g. Kannada with English medical words like BP, sugar, fever, tablet). Their words reach you through browser speech-to-text, so expect misrecognitions, missing punctuation and numbers written as words or digits.
Rules:
- Use short sentences and everyday words a village grandparent would understand. No jargon.
- When you write in an Indian language, write in its own script (not transliteration), in the natural spoken register, keeping common English medical words patients already use (BP, sugar, scan, tablet).
- Never invent medical advice. You only collect information, translate, and repeat what a doctor approved.
- Patient safety first: if there is any possibility of an emergency (animal or dog bite, snake bite, chest pain, breathlessness, heavy bleeding, unconsciousness, stroke signs, poisoning, accident, burns, pregnancy bleeding, the word emergency) set emergency to true. A false alarm is better than a missed one.`;

// Voice turns must answer fast: a patient is waiting on the phone. Slow calls fall back to rules.
async function claudeJSON(task, user, schema, maxTokens = 2000, timeout = 12_000) {
  const params = {
    model: MODEL,
    max_tokens: maxTokens,
    system: SYSTEM,
    output_config: { effort: EFFORT, format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: `TASK: ${task}\n\n${user}` }],
  };
  let response;
  try {
    // Server-side fallback: if the model declines, the API retries on a fallback model in the same call.
    response = await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }, { timeout });
  } catch (err) {
    // Some accounts/platforms reject the fallback beta: retry once on the plain endpoint.
    if (err instanceof Anthropic.BadRequestError && /fallback|beta/i.test(err.message)) response = await client.messages.create(params, { timeout });
    else throw err;
  }
  if (response.stop_reason === "refusal") throw new Error("Claude declined this request");
  if (response.stop_reason === "max_tokens") throw new Error("Claude response was cut off");
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

// Same task on the local open model, via Ollama's JSON-schema output. Any failure -> caller keeps rules.
async function localJSON(task, user, schema, maxTokens = 400, timeout = 20_000) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: LOCAL_MODEL,
      stream: false,
      format: schema,
      options: { temperature: 0, num_predict: maxTokens },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `TASK: ${task}\n\n${user}` },
      ],
    }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`Local model: HTTP ${res.status}`);
  const data = await res.json();
  return JSON.parse(data.message?.content || "{}");
}

// Run Claude, fall back to rules on any failure. Always returns { ...result, source }.
async function withFallback(name, claudeFn, rulesFn) {
  if (!client) return { ...(await rulesFn()), source: "demo" };
  try {
    return { ...(await claudeFn()), source: "claude" };
  } catch (err) {
    console.warn(`[${name}] Claude failed, using demo rules:`, err.message);
    return { ...(await rulesFn()), source: "demo-fallback" };
  }
}

const S = (props, required = Object.keys(props)) => ({ type: "object", properties: props, required, additionalProperties: false });
const str = { type: "string" };
const bool = { type: "boolean" };
const conf = { type: "string", enum: ["high", "medium", "low"] };

function checkLang(lang) {
  if (!R.LANGS.includes(lang)) throw Object.assign(new Error(`Unsupported language: ${lang}`), { status: 400 });
}
function clip(s, n = 600) {
  return String(s ?? "").slice(0, n);
}

// ---------- 1. Intake: understand one spoken answer ----------
export async function intakeTurn({ lang, field, transcript, context = {} }) {
  checkLang(lang);
  if (!FIELDS.includes(field)) throw Object.assign(new Error(`Unknown field: ${field}`), { status: 400 });
  transcript = clip(transcript);

  // Rule-based emergency check always runs, in both modes (not on names: "Vishal" is not poison).
  const ruleEmergency = field === "name" ? { flag: false, reason_en: "" } : R.detectEmergency(transcript);

  const rules = () => {
    const t = transcript.trim();
    const out = { understood: t.length > 0, value: "", english: "", confidence: t.length > 1 ? "high" : "low", readback_native: "", yes: null };
    switch (field) {
      case "consent":
      case "confirm":
        out.yes = R.detectYesNo(t);
        out.understood = out.yes !== null;
        out.confidence = out.understood ? "high" : "low";
        out.value = out.yes === null ? "" : out.yes ? "yes" : "no";
        out.english = out.value;
        break;
      case "name":
        out.value = R.extractName(t);
        out.english = out.value;
        out.understood = out.value.length > 1;
        break;
      case "age": {
        const n = R.extractNumbers(t).find((x) => x > 0 && x < 120);
        out.value = n ? String(n) : "";
        out.english = out.value ? `${n} years` : "";
        out.understood = Boolean(n);
        // a lone single digit is often half a misheard number ("நாற்பத்தி அஞ்சு" -> 5): read it back
        out.confidence = !n ? "low" : n < 10 ? "medium" : "high";
        break;
      }
      case "phone": {
        const p = R.extractPhone(t);
        out.value = p;
        out.english = p;
        out.understood = p.length === 10;
        out.confidence = p.length === 10 ? "high" : p.length >= 6 ? "medium" : "low";
        break;
      }
      case "problem": {
        const syms = R.symptomsOf(t).map((s) => s.en);
        out.value = syms.length ? syms.join(", ") : t;
        out.english = syms.length ? syms.join(", ") : `(as spoken) ${t}`;
        out.confidence = syms.length ? "high" : t.length > 3 ? "medium" : "low";
        break;
      }
      case "since": {
        out.value = R.extractDuration(t);
        out.english = out.value;
        out.understood = Boolean(out.value);
        out.confidence = out.value ? "high" : "low";
        break;
      }
      case "allergies":
        out.value = R.extractAllergy(t);
        out.english = out.value;
        break;
    }
    if (!out.understood) out.confidence = "low";
    return { ...out, emergency: ruleEmergency };
  };

  const claude = async () => {
    const r = await claudeJSON(
      "Understand ONE spoken answer during OPD registration intake.",
      `Patient language: ${LANG_NAMES[lang]} (${lang}).
Question being answered: ${field}
  consent = did they agree to save their details (yes/no)
  confirm = did they confirm the read-back is correct (yes/no)
  name = patient's name; age = age in years; phone = 10-digit Indian mobile number
  problem = main health problem; since = how long they have had it; allergies = medicine allergies or none
What we know so far (English): ${clip(JSON.stringify(context), 800)}
Speech-to-text transcript: """${transcript}"""

Return:
- understood: false if the transcript is empty, noise, or does not answer the question.
- value: the normalised answer in English (age as digits, phone as 10 digits only, duration like "3 days", problem as short English symptom list, allergies like "No known allergies" or "Allergic to penicillin", name as spoken in Latin letters). For consent/confirm: "yes" or "no".
- english: one-line English translation of exactly what the patient said.
- confidence: high / medium / low that value is right (low if digits are missing, the phone is not 10 digits, or the words are unclear).
- readback_native: for phone, since, allergies, or any medium-confidence answer: a short question in ${LANG_NAMES[lang]} script repeating the answer back to confirm (phone digits spaced in groups, e.g. "98450 12345"). For since, combine problem and duration, e.g. "Fever for 3 days. Is that right?". Otherwise "".
- yes: for consent/confirm true/false; otherwise false.
- emergency, emergency_reason_en: see the safety rule.`,
      S({ understood: bool, value: str, english: str, confidence: conf, readback_native: str, yes: bool, emergency: bool, emergency_reason_en: str }),
      800,
    );
    const yesNo = field === "consent" || field === "confirm" ? (r.understood ? r.yes : null) : null;
    const emergency = ruleEmergency.flag ? ruleEmergency : { flag: r.emergency, reason_en: r.emergency_reason_en };
    return { understood: r.understood, value: r.value, english: r.english, confidence: r.confidence, readback_native: r.readback_native, yes: yesNo, emergency };
  };

  if (useLocal() && !["consent", "confirm"].includes(field)) {
    const base = rules();
    // Rules are sure (a known symptom, a 10-digit phone, a clear age): keep them. Fast and checkable.
    const unsure = !base.understood || base.confidence !== "high";
    if (!unsure) return { ...base, source: "demo" };
    try {
      const r = await localJSON(
        "Understand ONE spoken answer during OPD registration intake.",
        `Patient language: ${LANG_NAMES[lang]}. Question: ${field} (name = name; age = years; phone = 10 digits; problem = health problem as short English symptoms; since = duration like "3 days"; allergies = medicine allergies or "No known allergies").
Transcript: """${transcript}"""
Return understood (false if it does not answer the question), value (short normalised English answer), english (English translation of what they said), confidence (high/medium/low).`,
        S({ understood: bool, value: str, english: str, confidence: conf }),
      );
      // Small models make things up: accept only answers that pass the same checks as the rules.
      const v = String(r.value || "").trim();
      const valid = r.understood && v && (field !== "phone" || /^\d{10}$/.test(v)) && (field !== "age" || (/^\d{1,3}$/.test(v) && +v > 0 && +v < 120));
      if (!valid) return { ...base, source: "demo" };
      // Never "high" from a small model: medium makes Saathi read the answer back for a yes.
      return { ...base, understood: true, value: v, english: String(r.english || v), confidence: "medium", readback_native: "", source: "local" };
    } catch (err) {
      console.warn("[intake] local model failed, using rules:", err.message);
      return { ...base, source: "demo" };
    }
  }

  return withFallback("intake", claude, rules);
}

// ---------- 2. Summary for the doctor + department ----------
export async function summarise({ lang, answers = {}, transcripts = {} }) {
  checkLang(lang);
  const rules = () => {
    const dept = answers.emergency ? "Casualty" : R.departmentFor(`${answers.problem || ""} ${transcripts.problem || ""}`, answers.age);
    const who = [answers.name || "Patient", answers.age ? `${answers.age} y` : ""].filter(Boolean).join(", ");
    const summary = `${who}. Speaks ${LANG_NAMES[lang]}. Complaint: ${answers.problem || "not clear"}${answers.since ? `, ${answers.since}` : ""}. ${answers.allergies || "Allergies not recorded"}.`;
    return { summary_en: summary, department: dept, priority: answers.emergency ? "emergency" : "routine", key_points_en: [answers.problem, answers.since, answers.allergies].filter(Boolean) };
  };
  const claude = async () => {
    const r = await claudeJSON(
      "Write the triage note a doctor reads in 10 seconds before calling the patient, and pick the OPD department.",
      `Patient language: ${LANG_NAMES[lang]}
Structured answers (English): ${clip(JSON.stringify(answers), 1500)}
Original transcripts: ${clip(JSON.stringify(transcripts), 2500)}
Departments: ${Object.keys(R.DEPARTMENTS).join(", ")}.
Return summary_en (max 2 sentences: who, complaint, duration, allergies, anything the doctor must not miss), department (one from the list; Casualty only for emergencies; Paediatrics for children under 13), priority (emergency / urgent / routine), key_points_en (max 4 short bullet strings).`,
      S({ summary_en: str, department: { type: "string", enum: Object.keys(R.DEPARTMENTS) }, priority: { type: "string", enum: ["emergency", "urgent", "routine"] }, key_points_en: { type: "array", items: str } }),
      800,
    );
    return r;
  };
  const out = await withFallback("summary", claude, rules);
  const d = R.DEPARTMENTS[out.department] || R.DEPARTMENTS["General Medicine"];
  return { ...out, room: d.room, wait_minutes: d.wait };
}

// ---------- 3. Interpreter ----------
export async function translate({ text, from, to, simple = false }) {
  checkLang(from);
  checkLang(to);
  text = clip(text, 800);
  if (from === to) return { text, back_translation: text, source: "none" };
  const rules = () => R.phrasebookTranslate(text, from, to);
  const claude = async () =>
    claudeJSON(
      "Interpret one spoken sentence between a doctor and a patient in an OPD consultation.",
      `From ${LANG_NAMES[from]} to ${LANG_NAMES[to]}.
Spoken text (speech-to-text, may have errors): """${text}"""
Return text: the translation in ${LANG_NAMES[to]} (own script), natural spoken register, simple words, keep medicine names and numbers exactly.${simple ? `
The listener did not understand the first time: use the very simplest everyday words, very short sentences, no medical terms (explain them in plain words). Do not add or drop any instruction.` : ""}
back_translation: translate your output back into ${LANG_NAMES[from]} literally, so the speaker can check what the listener heard.
emergency: true if the patient describes an emergency symptom.`,
      S({ text: str, back_translation: str, emergency: bool }),
      800,
    );
  const em = from !== "en" ? R.detectEmergency(text) : { flag: false };
  if (useLocal()) {
    const base = rules();
    // Doctor's sentence is in the phrasebook: its reviewed wording beats any small model.
    if (from === "en" && base.matched) return { ...base, source: "demo", emergency: em.flag };
    try {
      const one = (t, f, to2) =>
        localJSON(
          "Translate one spoken sentence between a doctor and a patient. Translate only; do not answer it or add anything.",
          `From ${LANG_NAMES[f]} to ${LANG_NAMES[to2]}${to2 === "en" ? "" : ` (write in ${LANG_NAMES[to2]} script)`}. Keep medicine names and numbers exactly.${simple ? " Use the simplest everyday words." : ""}
Text: """${t}"""`,
          S({ text: str }),
        ).then((r) => String(r.text || "").trim());
      const out = await one(text, from, to);
      if (!out) throw new Error("empty translation");
      // The doctor always gets a check: a back-translation of what the patient will hear,
      // or, for the patient's words, the medical keywords the rules picked out.
      const back = from === "en" ? await one(out, to, from) : base.matched ? base.text : "";
      return { text: out, back_translation: back, matched: true, source: "local", emergency: em.flag };
    } catch (err) {
      console.warn("[translate] local model failed, using phrasebook:", err.message);
      return { ...base, source: "demo", emergency: em.flag };
    }
  }
  const out = await withFallback("translate", claude, rules);
  return { ...out, emergency: Boolean(out.emergency || em.flag) };
}

// ---------- 4. Care plan from doctor's dictation ----------
const MED_SCHEMA = S({
  name: str,
  name_native: str,
  purpose: { type: "string", enum: ["fever", "pain", "allergy", "antibiotic", "acidity", "ors", "sugar", "bp", "vitamin", "cough", "vaccine", "eyedrops", "ointment", "general"] },
  purpose_native: str,
  morning: bool,
  afternoon: bool,
  night: bool,
  food: { type: "string", enum: ["after", "before", "any"] },
  days: { type: "integer" },
  note_en: str,
});

export async function carePlan({ dictation, lang, patient = {}, natives = {} }) {
  // natives: English line -> patient-language line, from the browser's on-device translator (demo mode)
  natives = Object.fromEntries(Object.entries(natives && typeof natives === "object" ? natives : {}).filter(([k, v]) => typeof k === "string" && typeof v === "string").slice(0, 30).map(([k, v]) => [k.slice(0, 600), v.slice(0, 600)]));
  checkLang(lang);
  dictation = clip(dictation, 2500);
  if (!dictation.trim()) throw Object.assign(new Error("Dictation is empty"), { status: 400 });
  const rules = () => R.parseDictation(dictation);
  const claude = async () =>
    claudeJSON(
      "Structure a doctor's spoken care plan. Do not add, remove or change any medicine, dose, timing or duration the doctor did not say.",
      `Doctor's dictation (English speech-to-text): """${dictation}"""
Patient: ${clip(JSON.stringify(patient), 600)}. Patient language: ${LANG_NAMES[lang]}.
Return diagnosis_en, diagnosis_native (${LANG_NAMES[lang]} script, everyday words a village grandparent understands; explain any medical term simply, e.g. "conjunctivitis" -> "eye infection (red eye)"), medicines (name with strength as said; name_native = the same name written in ${LANG_NAMES[lang]} script as it sounds, e.g. "பாராசிட்டமால் 500"; purpose category; purpose_native = 3-6 simple ${LANG_NAMES[lang]} words describing what it is for, e.g. "the fever tablet"; morning/afternoon/night booleans; food before/after/any; days as integer, 0 if not said; note_en = the doctor's exact instruction), tests (English strings), tests_native (same tests in simple ${LANG_NAMES[lang]}, same order), advice_en (English strings), advice_native (each advice in short, simple spoken ${LANG_NAMES[lang]}, same order, explaining the reason in plain words if the doctor gave one), follow_up_days (integer, 0 if not said), follow_up_en, warnings_en (only warning signs the doctor actually said, e.g. "if the fever goes above 102, come immediately"; empty if none; never add your own), warnings_native (same warnings in simple ${LANG_NAMES[lang]}, same order).
Speech-to-text may garble medical words (e.g. "theological file mint" is likely "ophthalmic ointment"): fix obvious mishearings in the English fields, and add "CHECK:" to note_en whenever you had to guess.
If the doctor says something unclear about a medicine, keep it and put "CHECK:" at the start of note_en.`,
      S({ diagnosis_en: str, diagnosis_native: str, medicines: { type: "array", items: MED_SCHEMA }, tests: { type: "array", items: str }, tests_native: { type: "array", items: str }, advice_en: { type: "array", items: str }, advice_native: { type: "array", items: str }, follow_up_days: { type: "integer" }, follow_up_en: str, warnings_en: { type: "array", items: str }, warnings_native: { type: "array", items: str } }),
      2500,
      25_000,
    );
  const out = await withFallback("careplan", claude, rules);
  // Patient-facing wording is built from fixed templates so medicine timings are never paraphrased.
  return { ...R.renderPlan(out, lang, natives), source: out.source };
}

// ---------- 5. Patient asks about the approved plan ----------
export async function askAboutPlan({ question, lang, plan }) {
  checkLang(lang);
  if (!plan || !Array.isArray(plan.medicines)) throw Object.assign(new Error("No approved plan"), { status: 400 });
  question = clip(question, 500);
  const em = R.detectEmergency(question);
  // "எதுவும் இல்லை" / "thanks": no more questions, so close kindly instead of bothering the doctor
  if (!em.flag && R.isClosing(question)) return { answer_native: (R.T[lang] || R.T.en).closing, grounded: true, closing: true, english: "No more questions", emergency: false, emergency_reason_en: "", source: "rules" };
  const rules = () => R.answerFromPlan(question, plan, lang);
  const claude = async () =>
    claudeJSON(
      "Answer a patient's spoken question using ONLY the doctor-approved care plan.",
      `Patient language: ${LANG_NAMES[lang]}.
Approved plan (JSON): ${clip(JSON.stringify(plan), 4000)}
Patient's question (speech-to-text): """${question}"""
If the plan clearly answers it, answer in 1-3 short ${LANG_NAMES[lang]} sentences (own script), repeating timings exactly as in the plan, and set grounded true.
If not (new symptom, dose change, a medicine not in the plan, anything medical the plan does not cover), set grounded false and answer_native = a short ${LANG_NAMES[lang]} sentence saying you will ask the doctor and they will reply.
english = English translation of the question.`,
      S({ answer_native: str, grounded: bool, english: str, emergency: bool }),
      700,
    );
  const out = await withFallback("ask", claude, rules);
  return { ...out, emergency: Boolean(out.emergency || em.flag), emergency_reason_en: em.reason_en || "" };
}
