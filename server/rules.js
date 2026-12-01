// Demo-mode brain: rule-based understanding for 5 languages.
// Used when ANTHROPIC_API_KEY is not set, or when a Claude call fails.
// Emergency keywords are ALSO checked in Claude mode: a false alarm beats a missed one.

export const LANGS = ["ta", "kn", "te", "hi", "en"];

const norm = (s = "") => String(s).toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();
const LATIN = /^[a-z0-9 '-]+$/;
// Latin words match as whole words ("ear" must not match "year", "burn" not "burnol");
// a trailing "*" marks a stem ("vomit*" matches "vomiting"). Indic words match anywhere,
// because Indian-language speech glues suffixes onto the stem.
const latinRe = (n) => (n.endsWith("*") ? new RegExp("(^|[^a-z])" + escapeRe(n.slice(0, -1))) : new RegExp("(^|[^a-z])" + escapeRe(n) + "($|[^a-z])"));
const hasAny = (text, words) =>
  words.find((w) => {
    const n = norm(w);
    return LATIN.test(n.replace(/\*$/, "")) ? latinRe(n).test(text) : text.includes(n);
  });

// ---------- Emergencies ----------
const EMERGENCIES = [
  { reason: "Animal / dog bite", words: ["dog bite", "dog bit", "bitten", "bite", "bites", "snake", "rabies", "நாய்", "நாய் கடி", "கடிச்ச", "கடித்த", "பாம்பு", "ನಾಯಿ", "ಕಚ್ಚಿ", "ಕಚ್ಚಿದ", "ಹಾವು", "కుక్క", "కరిచ", "పాము", "कुत्ता", "कुत्ते", "काट", "सांप", "साँप"] },
  { reason: "Chest pain", words: ["chest pain", "heart attack", "நெஞ்சு வலி", "நெஞ்சுவலி", "மார்பு வலி", "ಎದೆ ನೋವು", "ಎದೆನೋವು", "ಹೃದಯ", "ఛాతీ నొప్పి", "గుండె నొప్పి", "సీనే", "सीने में दर्द", "छाती में दर्द", "सीने", "छाती"] },
  { reason: "Breathlessness", words: ["breathless", "can't breathe", "cannot breathe", "breathing problem", "short of breath", "மூச்சு திணறல்", "மூச்சு விட முடியல", "மூச்சுத்திணறல்", "ಉಸಿರಾಟ ತೊಂದರೆ", "ಉಸಿರು ಕಟ್ಟ", "ಉಸಿರಾಡಲು", "ఊపిరి ఆడ", "ఆయాసం", "सांस नहीं", "साँस नहीं", "सांस फूल", "दम घुट"] },
  { reason: "Heavy bleeding", words: ["bleeding", "bleed", "blood coming", "ரத்தம் வருது", "ரத்தம் வருகிறது", "இரத்தம் வருகிறது", "ரத்தம் கொட்ட", "ರಕ್ತ ಬರ", "ರಕ್ತಸ್ರಾವ", "రక్తం వస్త", "రక్తస్రావం", "खून बह", "खून निकल"] },
  { reason: "Unconscious / fainted", words: ["unconscious", "fainted", "faint", "not responding", "மயக்கம்", "நினைவு இல்லை", "ಪ್ರಜ್ಞೆ ತಪ್ಪ", "ಪ್ರಜ್ಞೆ ಇಲ್ಲ", "స్పృహ", "బేహోష్", "बेहोश"] },
  { reason: "Stroke signs", words: ["stroke", "paralysis", "face drooping", "slurred", "பக்கவாதம்", "வாய் கோணல்", "ಪಾರ್ಶ್ವವಾಯು", "ಲಕ್ವ", "పక్షవాతం", "लकवा"] },
  { reason: "Poisoning", words: ["poison*", "pesticide", "விஷம்", "ವಿಷ ಕುಡಿ", "ವಿಷ ತಿಂದ", "ವಿಷಪ್ರಾಶನ", "విషం", "ज़हर", "जहर"] },
  { reason: "Accident / burn", words: ["accident", "burn", "burns", "burned", "burnt", "விபத்து", "தீக்காயம்", "ಅಪಘಾತ", "ಸುಟ್ಟ", "ప్రమాదం", "కాలిన", "एक्सीडेंट", "दुर्घटना", "जल गया"] },
  { reason: "Said emergency", words: ["emergency", "urgent", "அவசரம்", "ತುರ್ತು", "అత్యవసరం", "इमरजेंसी", "आपातकाल"] },
];

export function detectEmergency(transcript) {
  const t = norm(transcript);
  if (!t) return { flag: false, reason_en: "" };
  const hits = EMERGENCIES.filter((e) => hasAny(t, e.words)).map((e) => e.reason);
  return hits.length ? { flag: true, reason_en: hits.join(" + ") } : { flag: false, reason_en: "" };
}

// ---------- Yes / No ----------
// Latin words are whole tokens; Indic words are stems so polite suffixes still match
// ("இல்லைங்க", "ಇಲ್ಲಾ", "లేదండి", "అవునండి", "ಹೌದ್ರಿ").
const YES = ["yes", "yeah", "yep", "ok", "okay", "correct", "right", "sure", "exactly", "absolutely", "true", "perfect", "fine", "haan", "ha", "ஆம்", "ஆமா", "சரி", "ஓகே", "ம்ம்", "அப்படி", "அதே", "கரெக்ட்", "ரைட்", "ಹೌದ", "ಸರಿ", "ಓಕೆ", "ಹೂಂ", "ಹಾ", "ಅದೇ", "ಕರೆಕ್ಟ್", "ಹಾಗೆ", "అవున", "సరే", "ఓకే", "హా", "అదే", "కరెక్ట్", "సరిగ్గా", "అలాగే", "हाँ", "हां", "हा", "जी", "ठीक", "सही", "बिल्कुल", "बिलकुल", "करेक्ट", "वही"];
const NO = ["no", "nope", "not", "wrong", "incorrect", "isn't", "nahi", "nahin", "இல்ல", "வேண்டா", "தப்பு", "தப்பா", "தவறு", "கிடையாது", "அல்ல", "ಅಲ್ಲ", "ತಪ್ಪಾ", "ಬೇಡ", "కాదు", "తప్పా", "ಇಲ್ಲ", "ಬೇಡ", "ತಪ್ಪು", "లేదు", "లేదం", "వద్దు", "తప్పు", "नहीं", "नही", "गलत", "ग़लत"];
const NO_TOKENS = ["ना", "न"]; // too short to match inside words

export function detectYesNo(transcript) {
  const t = norm(transcript);
  // "no" wins: "சரி இல்லைங்க" (not right) and "not right" are answers of no
  const tokens = new Set(t.split(/[\s,.!?।]+/).filter(Boolean));
  const hit = (w) => (LATIN.test(norm(w)) ? tokens.has(norm(w)) : t.includes(norm(w)));
  if (NO.some(hit) || NO_TOKENS.some((w) => tokens.has(w))) return false;
  if (YES.some(hit)) return true;
  return null;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------- Numbers ----------
const NUMBER_WORDS = {
  zero: 0, oh: 0, ಸೊನ್ನೆ: 0, ಜೀರೋ: 0, பூஜ்ஜியம்: 0, ஜீரோ: 0, సున్నా: 0, జీరో: 0, शून्य: 0, ज़ीरो: 0, जीरो: 0,
  ಒನ್: 1, ಟೂ: 2, ತ್ರೀ: 3, ಫೋರ್: 4, ಫೈವ್: 5, ಸಿಕ್ಸ್: 6, ಸೆವೆನ್: 7, ಎಯ್ಟ್: 8, ಏಟ್: 8, ನೈನ್: 9,
  ஒன்: 1, டூ: 2, த்ரீ: 3, ஃபோர்: 4, ஃபைவ்: 5, சிக்ஸ்: 6, செவன்: 7, எய்ட்: 8, நைன்: 9, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ஒன்று: 1, ஒண்ணு: 1, ரெண்டு: 2, இரண்டு: 2, மூன்று: 3, மூணு: 3, நான்கு: 4, நாலு: 4, ஐந்து: 5, அஞ்சு: 5, ஆறு: 6, ஏழு: 7, எட்டு: 8, ஒன்பது: 9, பத்து: 10,
  ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5, ಆರು: 6, ಏಳು: 7, ಎಂಟು: 8, ಒಂಬತ್ತು: 9, ಹತ್ತು: 10,
  ఒకటి: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9, పది: 10,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
};

function toAsciiDigits(s) {
  // Devanagari, Tamil, Kannada, Telugu digits -> ASCII
  return s.replace(/[०-९௦-௯೦-೯౦-౯]/g, (d) => {
    const c = d.charCodeAt(0);
    for (const base of [0x0966, 0x0be6, 0x0ce6, 0x0c66]) if (c >= base && c <= base + 9) return String(c - base);
    return d;
  });
}

const TENS_EN = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// Spoken tens (stand-alone and combining forms) for compound ages like "அறுபத்தி ரெண்டு" (62).
const TENS = {
  இருபது: 20, இருபத்தி: 20, இருபத்து: 20, முப்பது: 30, முப்பத்தி: 30, முப்பத்து: 30, நாற்பது: 40, நாற்பத்தி: 40, நாப்பத்தி: 40, நாற்பத்து: 40, ஐம்பது: 50, ஐம்பத்தி: 50, அம்பத்தி: 50, ஐம்பத்து: 50, அறுபது: 60, அறுபத்தி: 60, அறுபத்து: 60, எழுபது: 70, எழுபத்தி: 70, எழுபத்து: 70, எண்பது: 80, எண்பத்தி: 80, எண்பத்து: 80, தொண்ணூறு: 90, தொண்ணூத்தி: 90,
  ಇಪ್ಪತ್ತು: 20, ಮೂವತ್ತು: 30, ನಲವತ್ತು: 40, ಐವತ್ತು: 50, ಅರವತ್ತು: 60, ಎಪ್ಪತ್ತು: 70, ಎಂಬತ್ತು: 80, ತೊಂಬತ್ತು: 90,
  ఇరవై: 20, ముప్పై: 30, నలభై: 40, యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90,
  बीस: 20, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90,
};
// Kannada fuses tens and units into one word ("ಅರವತ್ತೆರಡು" = 62): stem + unit suffix.
const KN_TENS_STEM = { ಇಪ್ಪತ್ತ: 20, ಮೂವತ್ತ: 30, ನಲವತ್ತ: 40, ಐವತ್ತ: 50, ಅರವತ್ತ: 60, ಎಪ್ಪತ್ತ: 70, ಎಂಬತ್ತ: 80, ತೊಂಬತ್ತ: 90 };
const KN_UNIT_SUFFIX = { "ೊಂದು": 1, "ೆರಡು": 2, "ಮೂರು": 3, "ನಾಲ್ಕು": 4, "ೈದು": 5, "ಾರು": 6, "ೇಳು": 7, "ೆಂಟು": 8, "ೊಂಬತ್ತು": 9 };
// A few common spoken ages that speech engines leave as words.
const AGE_WORDS = { बासठ: 62, पैंतालीस: 45, पैंसठ: 65 }; // a few Hindi compounds (each is its own word)

export function extractNumbers(transcript) {
  const t = toAsciiDigits(norm(transcript));
  const digits = t.match(/\d+/g);
  if (digits) return digits.map(Number);
  const en = t.match(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-]?(one|two|three|four|five|six|seven|eight|nine)?\b/);
  if (en) return [TENS_EN[en[1]] + (en[2] ? NUMBER_WORDS[en[2]] : 0)];
  for (const [w, n] of Object.entries(AGE_WORDS)) if (t.includes(w)) return [n];
  const toks = t.split(/[\s,.-]+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    const stem = Object.keys(KN_TENS_STEM).find((k) => tok.startsWith(k));
    if (stem) {
      const rest = tok.slice(stem.length);
      const unit = Object.entries(KN_UNIT_SUFFIX).find(([suf]) => rest.endsWith(suf));
      const next = toks[i + 1];
      const spokenUnit = !unit && next in NUMBER_WORDS && NUMBER_WORDS[next] < 10 ? NUMBER_WORDS[next] : 0;
      out.push(KN_TENS_STEM[stem] + (unit ? unit[1] : spokenUnit));
      if (spokenUnit) i++;
      continue;
    }
    if (tok in TENS) {
      const next = toks[i + 1];
      const unit = next in NUMBER_WORDS && NUMBER_WORDS[next] < 10 ? NUMBER_WORDS[next] : 0;
      out.push(TENS[tok] + unit);
      if (unit) i++;
      continue;
    }
    if (tok in NUMBER_WORDS) out.push(NUMBER_WORDS[tok]);
  }
  return out;
}

export function extractPhone(transcript) {
  const t = toAsciiDigits(norm(transcript));
  // Walk tokens in order: "98450 one two three four five" mixes digits and spoken words.
  let digits = "";
  for (const tok of t.split(/[\s,.-]+/).filter(Boolean)) {
    if (/\d/.test(tok)) digits += tok.replace(/\D/g, "");
    else if (tok in NUMBER_WORDS && NUMBER_WORDS[tok] < 10) digits += NUMBER_WORDS[tok];
  }
  if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(-10);
  return digits;
}

// ---------- Symptoms -> English + department ----------
const SYMPTOMS = [
  { en: "fever", dept: "General Medicine", words: ["fever*", "temperature", "காய்ச்சல்", "ஜுரம்", "ಜ್ವರ", "జ్వరం", "జ్వరము", "बुखार", "बुख़ार", "ताप", "ಫೀವರ್", "ಫಿವರ್", "ஃபீவர்", "ఫీవర్", "फीवर", "फ़ीवर"] }, // "fever" written in each script by speech-to-text
  { en: "cough", dept: "General Medicine", words: ["cough*", "இருமல்", "ಕೆಮ್ಮು", "దగ్గు", "खांसी", "खाँसी"] },
  { en: "cold / runny nose", dept: "General Medicine", words: ["cold", "சளி", "ಶೀತ", "ನೆಗಡಿ", "జలుబు", "जुकाम", "ज़ुकाम", "सर्दी"] },
  { en: "headache", dept: "General Medicine", words: ["headache", "தலைவலி", "தலை வலி", "ತಲೆನೋವು", "ತಲೆ ನೋವು", "తలనొప్పి", "తల నొప్పి", "सिरदर्द", "सर दर्द", "सिर में दर्द"] },
  { en: "body pain", dept: "General Medicine", words: ["body pain", "உடம்பு வலி", "ಮೈಕೈ ನೋವು", "ಮೈ ಕೈ ನೋವು", "ಮೈ ನೋವು", "ఒళ్ళు నొప్పులు", "బదన్", "बदन दर्द", "शरीर में दर्द"] },
  { en: "stomach pain", dept: "General Medicine", words: ["stomach*", "வயிற்று வலி", "வயிறு வலி", "ಹೊಟ್ಟೆ ನೋವು", "ಹೊಟ್ಟೆ", "కడుపు నొప్పి", "కడుపు", "पेट दर्द", "पेट में दर्द", "पेट"] },
  { en: "vomiting", dept: "General Medicine", words: ["vomit*", "வாந்தி", "ವಾಂತಿ", "వాంతి", "వాంతులు", "उल्टी"] },
  { en: "loose motions", dept: "General Medicine", words: ["loose motion*", "diarrhoea", "diarrhea", "வயிற்றுப்போக்கு", "பேதி", "ಭೇದಿ", "ಬೇಧಿ", "విరేచనాలు", "दस्त", "लूज़ मोशन"] },
  { en: "diabetes / sugar", dept: "General Medicine", words: ["sugar", "diabet*", "சர்க்கரை", "சுகர்", "ಶುಗರ್", "ಸಕ್ಕರೆ", "షుగర్", "మధుమేహం", "शुगर", "मधुमेह"] },
  { en: "BP", dept: "General Medicine", words: ["bp", "blood pressure", "பிபி", "ಬಿಪಿ", "బీపీ", "बीपी"] },
  { en: "joint / knee pain", dept: "Orthopaedics", words: ["knee*", "joint*", "back pain", "fracture*", "முழங்கால்", "மூட்டு", "முதுகு வலி", "ಮಂಡಿ", "ಮೊಣಕಾಲು", "ಕೀಲು", "ಸೊಂಟ", "మోకాలి", "కీళ్ల", "నడుము", "घुटने", "जोड़", "कमर दर्द"] },
  { en: "injury / fall", dept: "Orthopaedics", words: ["injur*", "fell", "fall", "fallen", "அடிபட்ட", "விழுந்து", "ಬಿದ್ದು", "ಪೆಟ್ಟು", "దెబ్బ", "పడిపోయ", "चोट", "गिर"] },
  { en: "skin rash / itching", dept: "Dermatology", words: ["rash*", "itch*", "skin", "அரிப்பு", "தோல்", "ತುರಿಕೆ", "ಚರ್ಮ", "దురద", "చర్మం", "खुजली", "त्वचा"] },
  { en: "eye problem", dept: "Ophthalmology", words: ["eye", "eyes", "vision", "கண்", "ಕಣ್ಣು", "కన్ను", "కళ్ళు", "आंख", "आँख"] },
  { en: "tooth pain", dept: "Dental", words: ["tooth*", "teeth", "பல் வலி", "பல்", "ಹಲ್ಲು", "పంటి", "పన్ను", "दांत", "दाँत"] },
  { en: "ear / throat problem", dept: "ENT", words: ["ear", "ears", "earache", "throat", "காது", "தொண்டை", "ಕಿವಿ", "ಗಂಟಲು", "చెవి", "గొంతు", "कान", "गला"] },
  { en: "pregnancy", dept: "Obstetrics & Gynaecology", words: ["pregnan*", "period*", "கர்ப்ப", "மாதவிடாய்", "ಗರ್ಭ", "ಮುಟ್ಟು", "గర్భ", "నెలసరి", "गर्भ", "प्रेगनेंट", "मासिक"] },
  { en: "child unwell", dept: "Paediatrics", words: ["child*", "baby", "son", "daughter", "kid*", "குழந்தை", "பையன்", "பொண்ணு", "ಮಗು", "ಮಗ", "ಮಗಳು", "పిల్ల", "బిడ్డ", "బాబు", "बच्चा", "बच्ची", "बेटा", "बेटी"] },
];

export const DEPARTMENTS = {
  "General Medicine": { room: "OPD Block A · Room 4", wait: 25 },
  Paediatrics: { room: "OPD Block B · Room 7", wait: 20 },
  Orthopaedics: { room: "OPD Block A · Room 9", wait: 35 },
  ENT: { room: "OPD Block B · Room 11", wait: 15 },
  Ophthalmology: { room: "OPD Block B · Room 12", wait: 20 },
  Dental: { room: "OPD Block C · Room 14", wait: 30 },
  Dermatology: { room: "OPD Block A · Room 10", wait: 15 },
  "Obstetrics & Gynaecology": { room: "OPD Block C · Room 6", wait: 30 },
  Casualty: { room: "Ground floor · Casualty (Emergency)", wait: 0 },
};

export function symptomsOf(transcript) {
  const t = ` ${norm(transcript)} `;
  return SYMPTOMS.filter((s) => hasAny(t, s.words));
}

export function departmentFor(problemText, age) {
  const found = symptomsOf(problemText);
  if (Number(age) > 0 && Number(age) < 13) return "Paediatrics";
  const specialist = found.find((s) => s.dept !== "General Medicine");
  return specialist ? specialist.dept : "General Medicine";
}

// ---------- Duration ("since when") ----------
const DAY_WORDS = ["day", "days", "நாள்", "நாளா", "நாட்கள்", "நாளாக", "ದಿನ", "ದಿವಸ", "రోజు", "రోజులు", "रोज", "दिन"];
const WEEK_WORDS = ["week", "வாரம்", "ವಾರ", "వారం", "हफ्ते", "हफ़्ते", "सप्ताह"];
const MONTH_WORDS = ["month", "மாசம்", "மாதம்", "ತಿಂಗಳು", "నెల", "महीने", "महीना"];
const TODAY_WORDS = ["today", "this morning", "இன்று", "இன்னைக்கு", "காலையில", "ಇವತ್ತು", "ಇಂದು", "ఈరోజు", "ఈ రోజు", "आज"];
const YESTERDAY_WORDS = ["yesterday", "நேற்று", "நேத்து", "ನಿನ್ನೆ", "నిన్న", "कल"];

export function extractDuration(transcript) {
  const t = norm(transcript);
  const n = extractNumbers(t)[0];
  if (hasAny(t, WEEK_WORDS)) return `${n || 1} week${(n || 1) > 1 ? "s" : ""}`;
  if (hasAny(t, MONTH_WORDS)) return `${n || 1} month${(n || 1) > 1 ? "s" : ""}`;
  if (hasAny(t, DAY_WORDS) && n) return `${n} day${n > 1 ? "s" : ""}`;
  if (hasAny(t, YESTERDAY_WORDS)) return "since yesterday";
  if (hasAny(t, TODAY_WORDS)) return "since today";
  if (n) return `${n} days`;
  return "";
}

const NONE_WORDS = ["no", "none", "nothing", "no allergy", "இல்லை", "இல்ல", "எதுவும் இல்லை", "ಇಲ್ಲ", "ಏನೂ ಇಲ್ಲ", "లేదు", "ఏమీ లేవు", "नहीं", "कोई नहीं", "कुछ नहीं"];
export function extractAllergy(transcript) {
  const t = norm(transcript);
  if (!t) return "";
  const meds = ["penicillin", "sulpha", "sulfa", "aspirin", "ibuprofen", "paracetamol", "amoxicillin", "dust", "peanut", "egg", "milk", "பெனிசிலின்", "ಪೆನ್ಸಿಲಿನ್", "పెన్సిలిన్", "पेनिसिलिन"];
  const med = hasAny(t, meds);
  const onMeds = [hasAny(t, ["bp", "ಬಿಪಿ", "பிபி", "బీపీ", "बीपी", "blood pressure"]) && "BP", hasAny(t, ["sugar", "ಶುಗರ್", "சுகர்", "சர்க்கரை", "షుగర్", "शुगर"]) && "sugar"].filter(Boolean);
  const medsNote = onMeds.length ? `; currently on ${onMeds.join(" and ")} medication` : "";
  if (med) return `Allergic to ${med}${medsNote}`;
  if (hasAny(t, NONE_WORDS)) return `No known allergies${medsNote}`;
  return `Patient said: "${transcript.trim()}"`;
}

const NAME_PREFIXES = ["my name is", "i am", "this is", "name is", "என் பெயர்", "என் பேரு", "என்னோட பேரு", "நான்", "ನನ್ನ ಹೆಸರು", "ನಾನು", "నా పేరు", "నేను", "मेरा नाम", "मैं", "नाम"];
const NAME_SUFFIXES = ["ஆகும்", "தான்", "ಅಂತ", "ಆಗಿದೆ", "ಅಂತಾರೆ", "అండి", "है", "हूँ", "हूं"];
export function extractName(transcript) {
  let t = String(transcript || "").trim().replace(/[.,!?।]+$/g, "");
  for (const p of NAME_PREFIXES) if (norm(t).startsWith(norm(p))) t = t.slice(p.length).trim();
  for (const s of NAME_SUFFIXES) if (t.endsWith(s)) t = t.slice(0, -s.length).trim();
  return t.split(/\s+/).slice(0, 3).join(" ");
}

// ---------- Care plan: medicines ----------
const MED_INFO = [
  { keys: ["eye drops", "eye drop", "drops", "ophthalmic"], purpose: "eyedrops" },
  { keys: ["ointment", "cream", "gel"], purpose: "ointment" },
  { keys: ["paracetamol", "dolo", "crocin", "calpol"], purpose: "fever" },
  { keys: ["ibuprofen", "brufen", "diclofenac", "aceclofenac"], purpose: "pain" },
  { keys: ["cetirizine", "citrizine", "levocetirizine", "allegra", "avil", "montelukast"], purpose: "allergy" },
  { keys: ["amoxicillin", "amoxycillin", "azithromycin", "augmentin", "cefixime", "ciprofloxacin", "doxycycline", "metronidazole", "moxifloxacin", "ofloxacin", "tobramycin", "chloramphenicol"], purpose: "antibiotic" },
  { keys: ["pantoprazole", "pan 40", "pan-d", "omeprazole", "rantac", "ranitidine", "antacid", "digene", "gelusil"], purpose: "acidity" },
  { keys: ["ors", "electral", "oral rehydration"], purpose: "ors" },
  { keys: ["metformin", "glimepiride"], purpose: "sugar" },
  { keys: ["amlodipine", "telmisartan", "losartan", "atenolol"], purpose: "bp" },
  { keys: ["vitamin", "b complex", "becosules", "zinc", "iron", "calcium", "folic"], purpose: "vitamin" },
  { keys: ["cough syrup", "syrup", "benadryl", "ascoril"], purpose: "cough" },
  { keys: ["anti rabies", "anti-rabies", "rabies vaccine", "arv", "tetanus", "tt injection"], purpose: "vaccine" },
];
const FORM_WORDS = /\b(tablet|tablets|tab|capsule|capsules|cap|syrup|mg|ml|injection|drops|ointment|cream)\b/;
const NUM_WORDS_EN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, fourteen: 14, fifteen: 15 };

function enNumber(s) {
  if (!s) return 0;
  return /^\d+$/.test(s) ? Number(s) : NUM_WORDS_EN[s] || 0;
}

// Browser speech-to-text gives no punctuation, so start a new clause before each medicine,
// test, follow-up or advice word ("viral fever paracetamol 500 mg ... cbc test today review in 3 days").
const CLAUSE_STARTS = () => [
  // drug names start a clause; dosage forms ("eye drops", "ointment") belong to the word before them
  ...MED_INFO.filter((m) => !["eyedrops", "ointment"].includes(m.purpose)).flatMap((m) => m.keys),
  "cbc", "blood test", "urine test", "x-ray", "xray", "scan", "ecg", "ultrasound",
  "review", "follow up", "follow-up", "come back", "revisit",
  "drink", "take rest", "take a break", "avoid", "plenty of", "don't", "do not", "dont", "wear", "wash", "use less",
];
function splitClauses(text) {
  const keys = CLAUSE_STARTS().sort((a, b) => b.length - a.length).map(escapeRe).join("|");
  return text
    .replace(new RegExp(`([^.;!?\\s])\\s+(?=(?:${keys})\\b)`, "gi"), "$1. ")
    .replace(/([^.;!?\s])\s+(?=(?!(?:the|use|apply|put|your|both|each|left|right)\b)[a-z]{4,}\s+(?:eye drops?|ointment|cream|gel)\b)/gi, "$1. ");
}

export function parseDictation(dictation) {
  const text = splitClauses(String(dictation || "").replace(/\s+/g, " ").trim());
  const sentences = text
    .split(/(?<=[.;!?])\s+|\bthen\b|\band also\b|\balso\b/i)
    .map((s) => s.replace(/[.;!?]+$/, "").trim())
    .filter(Boolean);
  const plan = { diagnosis_en: "", medicines: [], tests: [], advice_en: [], warnings_en: [], follow_up_days: 0, follow_up_en: "" };

  for (const raw of sentences) {
    const s = raw.toLowerCase();
    const info = MED_INFO.find((m) => m.keys.some((k) => s.includes(k)));
    if (info || FORM_WORDS.test(s)) {
      plan.medicines.push(parseMedicine(raw, info));
      continue;
    }
    // "If the fever goes above 102, come immediately" is a warning sign, not general advice.
    if (/^(if|in case|warning|danger sign)/.test(s) && /\b(come|return|rush|hospital|casualty|immediately|at once|straight away)\b/.test(s)) {
      plan.warnings_en.push(cap(raw));
      continue;
    }
    if (/\b(test|scan|x-ray|xray|cbc|urine|blood|ecg|ultrasound)\b/.test(s)) {
      plan.tests.push(cap(raw));
      continue;
    }
    if (/\b(review|follow up|follow-up|come back|revisit|see me)\b/.test(s)) {
      const m = s.match(/(\d+|one|two|three|four|five|seven|ten|fourteen|fifteen)\s*(day|days|week|weeks)/);
      plan.follow_up_days = m ? enNumber(m[1]) * (m[2].startsWith("week") ? 7 : 1) : 3;
      plan.follow_up_en = cap(raw);
      continue;
    }
    // The first short clause before any medicine is the diagnosis ("Viral fever", "Conjunctivitis").
    // Long or advice-like clauses ("you have to drink more water…") are advice, not a diagnosis.
    const isDx = /^(diagnosis|it is|it's|this is|looks like|patient has)\b/i.test(raw) || Object.keys(DIAGNOSES).some((k) => s.includes(k)) || (raw.split(/\s+/).length <= 5 && !adviceMatches(raw).length && !/^(you|please|do|don't|dont|have|use|avoid|take)\b/i.test(raw));
    if (!plan.diagnosis_en && plan.medicines.length === 0 && isDx) {
      plan.diagnosis_en = cap(raw.replace(/^(diagnosis( is)?|it is|it's|this is|looks like|patient has)\s*/i, ""));
      continue;
    }
    // drop filler left over from unpunctuated speech ("you have to", "so", "please")
    if (/^(you (have to|should|must|need to)|please|and|so|also|then|ok|okay|i will|i'll)\.?$/i.test(raw.trim())) continue;
    plan.advice_en.push(cap(raw));
  }
  return plan;
}

function parseMedicine(raw, info) {
  const s = raw.toLowerCase();
  let morning = false, afternoon = false, night = false;
  let perDay = 0;
  if (/(four times|4 times|\bqid\b|every 6 hours)/.test(s)) {
    morning = afternoon = night = true;
    perDay = 4;
  } else if (/(three times|3 times|thrice|\btds\b|1-1-1|every 8 hours)/.test(s)) morning = afternoon = night = true;
  else if (/(twice|two times|2 times|\bbd\b|1-0-1|morning and night|morning and evening)/.test(s)) morning = night = true;
  else {
    if (/morning|breakfast/.test(s)) morning = true;
    if (/afternoon|lunch/.test(s)) afternoon = true;
    if (/night|bedtime|bed time|dinner|evening/.test(s)) night = true;
    if (!morning && !afternoon && !night) morning = true; // "once a day"
  }
  let food = "any";
  if (/(after food|after meal|after eating|after breakfast|after lunch|after dinner|after food)/.test(s)) food = "after";
  else if (/(before food|before meal|empty stomach|before breakfast)/.test(s)) food = "before";
  const d = s.match(/for\s+(\d+|one|two|three|four|five|six|seven|ten|fourteen|fifteen)\s*(day|days|week|weeks)/);
  const days = d ? enNumber(d[1]) * (d[2].startsWith("week") ? 7 : 1) : 0;
  const dose = ((s.match(/(\d+)\s*(mg|milligrams?|ml)\b/) || []).slice(1, 3).join(" ").replace(/milligrams?/, "mg")) || "";
  const form = s.match(/([a-z]+)\s+(eye drops?|drops|ointment|cream|gel)\b/);
  const nameMatch =
    info && ["eyedrops", "ointment"].includes(info.purpose) && form && !/^(the|use|apply|put|of|an?|eye)$/.test(form[1])
      ? `${form[1]} ${form[2]}`
      : info
        ? info.keys.find((k) => s.includes(k))
        : (s.match(/(?:tablet|tab|capsule|syrup)\s+([a-z]+)/) || [])[1] || "medicine";
  const name = cap(nameMatch) + (dose ? ` ${dose.replace(/\s+/, " ")}` : "");
  return { name, purpose: info ? info.purpose : "general", morning, afternoon, night, per_day: perDay, food, days, note_en: cap(raw) };
}

function cap(s) {
  s = String(s || "").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// ---------- Care plan: patient-language rendering (templates, no AI) ----------
export const T = {
  ta: {
    purpose: { eyedrops: "கண் சொட்டு மருந்து", ointment: "தடவும் களிம்பு", fever: "காய்ச்சல், வலிக்கான மாத்திரை", pain: "வலி மாத்திரை", allergy: "சளி, அலர்ஜி மாத்திரை", antibiotic: "கிருமி நாசினி மாத்திரை, முழுசா சாப்பிடுங்க", acidity: "வயிற்று எரிச்சல் மாத்திரை", ors: "உப்பு சர்க்கரை கரைசல்", sugar: "சர்க்கரை மாத்திரை", bp: "பிபி மாத்திரை", vitamin: "சத்து மாத்திரை", cough: "இருமல் மருந்து", vaccine: "தடுப்பூசி", general: "மருந்து" },
    morning: "காலை", afternoon: "மதியம்", night: "இரவு", fourTimes: "தினமும் 4 முறை (காலை, மதியம், மாலை, இரவு)",
    food: { after: "சாப்பிட்ட பிறகு", before: "சாப்பிடுவதற்கு முன்", any: "" },
    days: (n) => `${n} நாட்கள்`,
    intro: "டாக்டர் அறிவுரை.",
    diagnosis: (d) => `உங்களுக்கு ${d}.`,
    med: (i, name, purpose, times, food, days, unit) => `மருந்து ${i}: ${name}, ${purpose}. ${times} ${food} ${unit}.${days ? ` ${days}.` : ""}`,
    tests: (t) => `பரிசோதனை: ${t}.`,
    followUp: (n) => `${n} நாள் கழித்து மீண்டும் வாருங்கள்.`,
    danger: "மூச்சு திணறல், அதிக காய்ச்சல் அல்லது மயக்கம் வந்தால் உடனே மருத்துவமனைக்கு வாருங்கள்.",
    units: { eyedrops: "இரண்டு சொட்டு", ointment: "தடவவும்", tablet: "ஒரு மாத்திரை", none: "" },
    adviceLabel: "செய்ய வேண்டியவை",
    closing: "சரி. உடம்பைப் பார்த்துக்கொள்ளுங்கள், சீக்கிரம் குணமாகுங்கள். ஏதாவது சந்தேகம் வந்தால் மைக்கை அழுத்திக் கேளுங்கள்.",
    unknown: "இதை டாக்டரிடம் கேட்டு சொல்கிறேன்.",
  },
  kn: {
    purpose: { eyedrops: "ಕಣ್ಣಿನ ಡ್ರಾಪ್ಸ್", ointment: "ಹಚ್ಚುವ ಮುಲಾಮು", fever: "ಜ್ವರ ಮತ್ತು ನೋವಿನ ಮಾತ್ರೆ", pain: "ನೋವಿನ ಮಾತ್ರೆ", allergy: "ನೆಗಡಿ, ಅಲರ್ಜಿ ಮಾತ್ರೆ", antibiotic: "ಸೋಂಕಿನ ಮಾತ್ರೆ, ಪೂರ್ತಿ ಕೋರ್ಸ್ ಮುಗಿಸಿ", acidity: "ಹೊಟ್ಟೆ ಉರಿ ಮಾತ್ರೆ", ors: "ಉಪ್ಪು ಸಕ್ಕರೆ ನೀರು", sugar: "ಶುಗರ್ ಮಾತ್ರೆ", bp: "ಬಿಪಿ ಮಾತ್ರೆ", vitamin: "ವಿಟಮಿನ್ ಮಾತ್ರೆ", cough: "ಕೆಮ್ಮಿನ ಔಷಧಿ", vaccine: "ಲಸಿಕೆ", general: "ಔಷಧಿ" },
    morning: "ಬೆಳಿಗ್ಗೆ", afternoon: "ಮಧ್ಯಾಹ್ನ", night: "ರಾತ್ರಿ", fourTimes: "ದಿನಕ್ಕೆ 4 ಬಾರಿ (ಬೆಳಿಗ್ಗೆ, ಮಧ್ಯಾಹ್ನ, ಸಂಜೆ, ರಾತ್ರಿ)",
    food: { after: "ಊಟದ ನಂತರ", before: "ಊಟದ ಮೊದಲು", any: "" },
    days: (n) => `${n} ದಿನ`,
    intro: "ಡಾಕ್ಟರ್ ಸಲಹೆ.",
    diagnosis: (d) => `ನಿಮಗೆ ${d} ಇದೆ.`,
    med: (i, name, purpose, times, food, days, unit) => `ಔಷಧಿ ${i}: ${name}, ${purpose}. ${times} ${food} ${unit}.${days ? ` ${days}.` : ""}`,
    tests: (t) => `ಪರೀಕ್ಷೆ: ${t}.`,
    followUp: (n) => `${n} ದಿನದ ನಂತರ ಮತ್ತೆ ಬನ್ನಿ.`,
    danger: "ಉಸಿರಾಟ ತೊಂದರೆ, ಹೆಚ್ಚು ಜ್ವರ ಅಥವಾ ತಲೆ ಸುತ್ತು ಬಂದರೆ ತಕ್ಷಣ ಆಸ್ಪತ್ರೆಗೆ ಬನ್ನಿ.",
    units: { eyedrops: "ಎರಡು ಹನಿ", ointment: "ಹಚ್ಚಿ", tablet: "ಒಂದು ಮಾತ್ರೆ", none: "" },
    adviceLabel: "ಮಾಡಬೇಕಾದದ್ದು",
    closing: "ಸರಿ. ಆರೋಗ್ಯ ನೋಡಿಕೊಳ್ಳಿ, ಬೇಗ ಗುಣವಾಗಿ. ಸಂಶಯ ಬಂದರೆ ಮೈಕ್ ಒತ್ತಿ ಕೇಳಿ.",
    unknown: "ಇದನ್ನು ಡಾಕ್ಟರ್ ಹತ್ತಿರ ಕೇಳಿ ಹೇಳುತ್ತೇನೆ.",
  },
  te: {
    purpose: { eyedrops: "కంటి చుక్కల మందు", ointment: "రాసే ఆయింట్‌మెంట్", fever: "జ్వరం, నొప్పి మాత్ర", pain: "నొప్పి మాత్ర", allergy: "జలుబు, అలర్జీ మాత్ర", antibiotic: "ఇన్ఫెక్షన్ మాత్ర, కోర్సు పూర్తిగా వేసుకోండి", acidity: "కడుపు మంట మాత్ర", ors: "ఉప్పు చక్కెర నీళ్ళు", sugar: "షుగర్ మాత్ర", bp: "బీపీ మాత్ర", vitamin: "విటమిన్ మాత్ర", cough: "దగ్గు మందు", vaccine: "టీకా", general: "మందు" },
    morning: "ఉదయం", afternoon: "మధ్యాహ్నం", night: "రాత్రి", fourTimes: "రోజుకు 4 సార్లు (ఉదయం, మధ్యాహ్నం, సాయంత్రం, రాత్రి)",
    food: { after: "భోజనం తర్వాత", before: "భోజనానికి ముందు", any: "" },
    days: (n) => `${n} రోజులు`,
    intro: "డాక్టర్ సలహా.",
    diagnosis: (d) => `మీకు ${d} ఉంది.`,
    med: (i, name, purpose, times, food, days, unit) => `మందు ${i}: ${name}, ${purpose}. ${times} ${food} ${unit}.${days ? ` ${days}.` : ""}`,
    tests: (t) => `పరీక్ష: ${t}.`,
    followUp: (n) => `${n} రోజుల తర్వాత మళ్ళీ రండి.`,
    danger: "ఊపిరి ఆడకపోతే, ఎక్కువ జ్వరం లేదా కళ్ళు తిరిగితే వెంటనే ఆసుపత్రికి రండి.",
    units: { eyedrops: "రెండు చుక్కలు", ointment: "రాయండి", tablet: "ఒక మాత్ర", none: "" },
    adviceLabel: "చేయాల్సినవి",
    closing: "సరే. ఆరోగ్యం జాగ్రత్త, త్వరగా కోలుకోండి. సందేహం వస్తే మైక్ నొక్కి అడగండి.",
    unknown: "ఇది డాక్టర్‌ని అడిగి చెబుతాను.",
  },
  hi: {
    purpose: { eyedrops: "आँख की बूँदें", ointment: "लगाने वाली मरहम", fever: "बुखार और दर्द की गोली", pain: "दर्द की गोली", allergy: "सर्दी, एलर्जी की गोली", antibiotic: "इन्फेक्शन की गोली, पूरा कोर्स करें", acidity: "पेट की जलन की गोली", ors: "नमक चीनी का घोल", sugar: "शुगर की गोली", bp: "बीपी की गोली", vitamin: "विटामिन की गोली", cough: "खांसी की दवा", vaccine: "टीका", general: "दवा" },
    morning: "सुबह", afternoon: "दोपहर", night: "रात", fourTimes: "दिन में 4 बार (सुबह, दोपहर, शाम, रात)",
    food: { after: "खाने के बाद", before: "खाने से पहले", any: "" },
    days: (n) => `${n} दिन`,
    intro: "डॉक्टर की सलाह।",
    diagnosis: (d) => `आपको ${d} है।`,
    med: (i, name, purpose, times, food, days, unit) => `दवा ${i}: ${name}, ${purpose}। ${times} ${food} ${unit}।${days ? ` ${days}।` : ""}`,
    tests: (t) => `जाँच: ${t}।`,
    followUp: (n) => `${n} दिन बाद फिर से आइए।`,
    danger: "सांस फूले, तेज़ बुखार हो या चक्कर आए तो तुरंत अस्पताल आइए।",
    units: { eyedrops: "दो बूँद", ointment: "लगाएँ", tablet: "एक गोली", none: "" },
    adviceLabel: "क्या करें",
    closing: "ठीक है। अपना ध्यान रखिए, जल्दी ठीक हो जाइए। कोई सवाल हो तो माइक दबाकर पूछिए।",
    unknown: "यह मैं डॉक्टर से पूछकर बताऊँगा।",
  },
  en: {
    purpose: { eyedrops: "eye drops", ointment: "ointment to apply", fever: "fever and pain tablet", pain: "pain tablet", allergy: "cold and allergy tablet", antibiotic: "infection tablet, finish the full course", acidity: "acidity tablet", ors: "salt and sugar drink", sugar: "sugar tablet", bp: "BP tablet", vitamin: "vitamin tablet", cough: "cough medicine", vaccine: "vaccine", general: "medicine" },
    morning: "morning", afternoon: "afternoon", night: "night", fourTimes: "4 times a day (morning, afternoon, evening, night)",
    food: { after: "after food", before: "before food", any: "" },
    days: (n) => `for ${n} days`,
    intro: "Doctor's advice.",
    diagnosis: (d) => `You have ${d}.`,
    med: (i, name, purpose, times, food, days, unit) => `Medicine ${i}: ${name}, ${purpose}. ${unit ? unit[0].toUpperCase() + unit.slice(1) + ", " : ""}${times}${food ? ", " + food : ""}.${days ? ` ${days}.` : ""}`,
    tests: (t) => `Tests: ${t}.`,
    followUp: (n) => `Come back after ${n} days.`,
    danger: "If you have trouble breathing, high fever or fainting, come to the hospital at once.",
    units: { eyedrops: "two drops", ointment: "apply", tablet: "one tablet", none: "" },
    adviceLabel: "What to do",
    closing: "Okay. Take care and get well soon. If you have a doubt, press the mic and ask.",
    unknown: "I will ask your doctor and tell you.",
  },
};

// Common advice, written for patients in plain spoken words (no AI needed, never paraphrased).
const ADVICE = [
  { keys: ["drink", "fluids", "water more", "more water", "plenty of water"], en: "Drink more water.", ta: "நிறைய தண்ணீர் குடியுங்கள்.", kn: "ಹೆಚ್ಚು ನೀರು ಕುಡಿಯಿರಿ.", te: "నీళ్ళు ఎక్కువగా తాగండి.", hi: "ज़्यादा पानी पीजिए।" },
  { keys: ["rest", "take rest"], en: "Take good rest.", ta: "நன்றாக ஓய்வு எடுங்கள்.", kn: "ಚೆನ್ನಾಗಿ ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ.", te: "బాగా విశ్రాంతి తీసుకోండి.", hi: "अच्छे से आराम कीजिए।" },
  { keys: ["mobile", "phone", "phones", "screen", "screens", "tv", "television"], en: "Use the mobile phone and TV less, to rest your eyes.", ta: "கண்களுக்கு ஓய்வு கொடுக்க, மொபைல் போன், டிவி பார்ப்பதைக் குறையுங்கள்.", kn: "ಕಣ್ಣಿಗೆ ವಿಶ್ರಾಂತಿ ಸಿಗಲು ಮೊಬೈಲ್, ಟಿವಿ ನೋಡುವುದನ್ನು ಕಡಿಮೆ ಮಾಡಿ.", te: "కళ్ళకు విశ్రాంతి కోసం మొబైల్, టీవీ చూడటం తగ్గించండి.", hi: "आँखों को आराम देने के लिए मोबाइल और टीवी कम देखिए।" },
  { keys: ["computer", "laptop", "take a break", "20 minutes"], en: "Every 20 minutes, look away from the screen and rest your eyes.", ta: "ஒவ்வொரு 20 நிமிடத்துக்கும் கணினியிலிருந்து கண்களை விலக்கி ஓய்வு கொடுங்கள்.", kn: "ಪ್ರತಿ 20 ನಿಮಿಷಕ್ಕೊಮ್ಮೆ ಕಂಪ್ಯೂಟರ್‌ನಿಂದ ಕಣ್ಣು ತೆಗೆದು ವಿಶ್ರಾಂತಿ ಕೊಡಿ.", te: "ప్రతి 20 నిమిషాలకు కంప్యూటర్ నుండి చూపు తిప్పి కళ్ళకు విశ్రాంతి ఇవ్వండి.", hi: "हर 20 मिनट पर कंप्यूटर से नज़र हटाकर आँखों को आराम दीजिए।" },
  { keys: ["rub"], en: "Do not rub your eyes.", ta: "கண்களைக் கசக்காதீர்கள்.", kn: "ಕಣ್ಣುಗಳನ್ನು ಉಜ್ಜಬೇಡಿ.", te: "కళ్ళను నలపకండి.", hi: "आँखें मत मलिए।" },
  { keys: ["oily", "spicy", "fried", "outside food", "junk"], en: "Avoid oily, spicy and outside food.", ta: "எண்ணெய், காரம், வெளி உணவு தவிர்க்கவும்.", kn: "ಎಣ್ಣೆ, ಖಾರ, ಹೊರಗಿನ ಊಟ ಬೇಡ.", te: "నూనె, కారం, బయటి ఆహారం తినకండి.", hi: "तेल, मिर्च-मसाले और बाहर का खाना मत खाइए।" },
  { keys: ["less salt", "reduce salt", "avoid salt", "low salt"], en: "Eat less salt.", ta: "உப்பைக் குறைத்துச் சாப்பிடுங்கள்.", kn: "ಉಪ್ಪು ಕಡಿಮೆ ತಿನ್ನಿ.", te: "ఉప్పు తక్కువగా తినండి.", hi: "नमक कम खाइए।" },
  { keys: ["sweets", "sweet", "sugar intake"], en: "Avoid sweets.", ta: "இனிப்பு சாப்பிட வேண்டாம்.", kn: "ಸಿಹಿ ತಿನ್ನಬೇಡಿ.", te: "తీపి తినకండి.", hi: "मीठा मत खाइए।" },
  { keys: ["wash"], en: "Wash your hands often.", ta: "அடிக்கடி கைகளைக் கழுவுங்கள்.", kn: "ಆಗಾಗ ಕೈ ತೊಳೆಯಿರಿ.", te: "తరచుగా చేతులు కడుక్కోండి.", hi: "बार-बार हाथ धोइए।" },
  { keys: ["mask"], en: "Wear a mask.", ta: "மாஸ்க் அணியுங்கள்.", kn: "ಮಾಸ್ಕ್ ಧರಿಸಿ.", te: "మాస్క్ పెట్టుకోండి.", hi: "मास्क पहनिए।" },
  { keys: ["cold water", "cold drinks", "cold drink", "ice", "fridge"], en: "Avoid cold water and cold drinks.", ta: "குளிர்ந்த தண்ணீர், கூல் டிரிங்க்ஸ் வேண்டாம்.", kn: "ತಣ್ಣೀರು, ಕೂಲ್ ಡ್ರಿಂಕ್ಸ್ ಬೇಡ.", te: "చల్లని నీళ్ళు, కూల్ డ్రింక్స్ వద్దు.", hi: "ठंडा पानी और कोल्ड ड्रिंक मत पीजिए।" },
  { keys: ["walk", "walking", "exercise"], en: "Walk for half an hour every day.", ta: "தினமும் அரை மணி நேரம் நடங்கள்.", kn: "ದಿನಾ ಅರ್ಧ ಗಂಟೆ ನಡೆಯಿರಿ.", te: "రోజూ అరగంట నడవండి.", hi: "रोज़ आधा घंटा पैदल चलिए।" },
  { keys: ["sleep"], en: "Sleep well at night.", ta: "இரவில் நன்றாகத் தூங்குங்கள்.", kn: "ರಾತ್ರಿ ಚೆನ್ನಾಗಿ ನಿದ್ದೆ ಮಾಡಿ.", te: "రాత్రి బాగా నిద్రపోండి.", hi: "रात को अच्छी नींद लीजिए।" },
  { keys: ["dust", "sunlight", "goggles", "dark glasses", "sun"], en: "Protect your eyes from dust and sun; wear dark glasses outside.", ta: "தூசு, வெயிலில் இருந்து கண்களைக் காக்க வெளியே கண்ணாடி அணியுங்கள்.", kn: "ಧೂಳು, ಬಿಸಿಲಿನಿಂದ ಕಣ್ಣು ರಕ್ಷಿಸಲು ಹೊರಗೆ ಕನ್ನಡಕ ಹಾಕಿ.", te: "దుమ్ము, ఎండ నుండి కళ్ళను కాపాడుకోవడానికి బయట కళ్ళద్దాలు పెట్టుకోండి.", hi: "धूल और धूप से आँखें बचाने के लिए बाहर चश्मा पहनिए।" },
  { keys: ["gargle"], en: "Gargle with warm salt water.", ta: "வெதுவெதுப்பான உப்பு நீரில் வாய் கொப்பளியுங்கள்.", kn: "ಉಗುರು ಬೆಚ್ಚಗಿನ ಉಪ್ಪು ನೀರಿನಲ್ಲಿ ಬಾಯಿ ಮುಕ್ಕಳಿಸಿ.", te: "గోరువెచ్చని ఉప్పు నీటితో పుక్కిలించండి.", hi: "गुनगुने नमक के पानी से गरारे कीजिए।" },
  { keys: ["light food", "soft food", "easy to digest"], en: "Eat light, soft food.", ta: "எளிதில் செரிக்கும் லேசான உணவு சாப்பிடுங்கள்.", kn: "ಹಗುರವಾದ, ಮೆತ್ತಗಿನ ಊಟ ಮಾಡಿ.", te: "తేలికగా అరిగే మెత్తని ఆహారం తినండి.", hi: "हल्का, नरम खाना खाइए।" },
];
export function adviceMatches(sentence) {
  const t = norm(sentence);
  return ADVICE.filter((a) => hasAny(t, a.keys));
}
const TESTS_NATIVE = [
  { keys: ["cbc", "blood"], ta: "ரத்த பரிசோதனை (CBC)", kn: "ರಕ್ತ ಪರೀಕ್ಷೆ (CBC)", te: "రక్త పరీక్ష (CBC)", hi: "खून की जाँच (CBC)" },
  { keys: ["urine"], ta: "சிறுநீர் பரிசோதனை", kn: "ಮೂತ್ರ ಪರೀಕ್ಷೆ", te: "మూత్ర పరీక్ష", hi: "पेशाब की जाँच" },
  { keys: ["x-ray", "xray"], ta: "எக்ஸ்-ரே", kn: "ಎಕ್ಸ್-ರೇ", te: "ఎక్స్-రే", hi: "एक्स-रे" },
  { keys: ["ecg"], ta: "ECG (இதய பரிசோதனை)", kn: "ECG (ಹೃದಯ ಪರೀಕ್ಷೆ)", te: "ECG (గుండె పరీక్ష)", hi: "ECG (दिल की जाँच)" },
  { keys: ["scan", "ultrasound"], ta: "ஸ்கேன்", kn: "ಸ್ಕ್ಯಾನ್", te: "స్కాన్", hi: "स्कैन" },
];
const testNative = (t, lang) => (lang === "en" ? t : (TESTS_NATIVE.find((x) => hasAny(norm(t), x.keys)) || {})[lang] || null);

// Common diagnoses patients recognise. Anything else stays in English (code-mixing is normal).
const DIAGNOSES = {
  "viral fever": { ta: "வைரல் காய்ச்சல்", kn: "ವೈರಲ್ ಜ್ವರ", te: "వైరల్ జ్వరం", hi: "वायरल बुखार" },
  fever: { ta: "காய்ச்சல்", kn: "ಜ್ವರ", te: "జ్వరం", hi: "बुखार" },
  "common cold": { ta: "சளி", kn: "ನೆಗಡಿ", te: "జలుబు", hi: "सर्दी-जुकाम" },
  gastritis: { ta: "வயிற்று எரிச்சல் (கேஸ்ட்ரைடிஸ்)", kn: "ಹೊಟ್ಟೆ ಉರಿ (ಗ್ಯಾಸ್ಟ್ರೈಟಿಸ್)", te: "కడుపు మంట (గ్యాస్ట్రైటిస్)", hi: "पेट में जलन (गैस्ट्राइटिस)" },
  acidity: { ta: "அசிடிட்டி", kn: "ಅಸಿಡಿಟಿ", te: "ఎసిడిటీ", hi: "एसिडिटी" },
  conjunctivitis: { ta: "கண் நோய் (மெட்ராஸ் ஐ)", kn: "ಕೆಂಗಣ್ಣು (ಕಣ್ಣಿನ ಸೋಂಕು)", te: "కళ్ళ కలక", hi: "आँख आना (आँख का इन्फेक्शन)" },
  "eye strain": { ta: "கண் சோர்வு", kn: "ಕಣ್ಣಿನ ಆಯಾಸ", te: "కంటి అలసట", hi: "आँखों में थकान" },
  "dry eye": { ta: "கண் வறட்சி", kn: "ಕಣ್ಣು ಒಣಗುವುದು", te: "కళ్ళు పొడిబారడం", hi: "आँखों का सूखापन" },
  migraine: { ta: "ஒற்றைத் தலைவலி", kn: "ಮೈಗ್ರೇನ್ ತಲೆನೋವು", te: "మైగ్రేన్ తలనొప్పి", hi: "माइग्रेन (आधासीसी)" },
  "urinary infection": { ta: "சிறுநீர் தொற்று", kn: "ಮೂತ್ರದ ಸೋಂಕು", te: "మూత్ర ఇన్ఫెక్షన్", hi: "पेशाब का इन्फेक्शन" },
  uti: { ta: "சிறுநீர் தொற்று", kn: "ಮೂತ್ರದ ಸೋಂಕು", te: "మూత్ర ఇన్ఫెక్షన్", hi: "पेशाब का इन्फेक्शन" },
  hypertension: { ta: "ரத்த அழுத்தம் (BP)", kn: "ಬಿಪಿ (ರಕ್ತದೊತ್ತಡ)", te: "బీపీ (రక్తపోటు)", hi: "बीपी (हाई ब्लड प्रेशर)" },
  diabetes: { ta: "சர்க்கரை நோய்", kn: "ಶುಗರ್ (ಮಧುಮೇಹ)", te: "షుగర్ (మధుమేహం)", hi: "शुगर (मधुमेह)" },
  "dog bite": { ta: "நாய் கடி", kn: "ನಾಯಿ ಕಡಿತ", te: "కుక్క కాటు", hi: "कुत्ते का काटना" },
  dengue: { ta: "டெங்கு", kn: "ಡೆಂಗ್ಯೂ", te: "డెంగ్యూ", hi: "डेंगू" },
  typhoid: { ta: "டைபாய்டு", kn: "ಟೈಫಾಯ್ಡ್", te: "టైఫాయిడ్", hi: "टाइफाइड" },
  "throat infection": { ta: "தொண்டை தொற்று", kn: "ಗಂಟಲು ಸೋಂಕು", te: "గొంతు ఇన్ఫెక్షన్", hi: "गले का इन्फेक्शन" },
};

export function diagnosisNative(diagnosisEn, lang) {
  if (lang === "en") return diagnosisEn;
  const d = norm(diagnosisEn);
  const key = Object.keys(DIAGNOSES).find((k) => d.includes(k));
  return key ? DIAGNOSES[key][lang] : diagnosisEn;
}

/**
 * Build everything the patient hears and sees, in their language.
 * natives: optional { englishText: nativeText } from on-device translation (demo mode).
 * Anything still in English is listed in `untranslated` so the doctor sees it before approving.
 */
export function renderPlan(plan, lang, natives = {}) {
  const L = T[lang] || T.en;
  const untranslated = [];
  const soft = []; // has a simple fallback line, but a faithful translation is better
  const nat = (en) => (lang === "en" ? en : natives[en] || null);
  const medicines = plan.medicines.map((m) => {
    const times = m.per_day === 4 ? L.fourTimes : [m.morning && L.morning, m.afternoon && L.afternoon, m.night && L.night].filter(Boolean).join(", ");
    return {
      ...m,
      purpose_native: m.purpose_native || L.purpose[m.purpose] || L.purpose.general,
      times_native: times,
      food_native: L.food[m.food] || "",
      days_native: m.days ? L.days(m.days) : "",
    };
  });
  const tablets = ["fever", "pain", "allergy", "antibiotic", "acidity", "sugar", "bp", "vitamin", "general"];
  const unitOf = (m) => (m.purpose === "eyedrops" ? L.units.eyedrops : m.purpose === "ointment" ? L.units.ointment : tablets.includes(m.purpose) ? L.units.tablet : L.units.none);

  let diag = "";
  if (plan.diagnosis_en) {
    const known = diagnosisNative(plan.diagnosis_en, lang);
    diag = plan.diagnosis_native || nat(plan.diagnosis_en) || (known !== plan.diagnosis_en || lang === "en" ? known : "");
    if (!diag) {
      diag = plan.diagnosis_en;
      untranslated.push(plan.diagnosis_en);
    }
  }
  const tests_native = (plan.tests || []).map((t, i) => plan.tests_native?.[i] || testNative(t, lang) || nat(t) || (untranslated.push(t), t));
  // The browser translator needs whole sentences for context: offer the doctor's advice as one
  // paragraph. Hand-written simple lines are used only when they cover every clause.
  const adviceEn = plan.advice_en || [];
  const adviceParagraph = adviceEn.length ? adviceEn.map((a) => a.replace(/[.!?]+$/, "")).join(". ") + "." : "";
  const allCovered = adviceEn.every((a) => {
    const hits = adviceMatches(a);
    return hits.length && a.split(/\s+/).length <= 5 + hits.length * 5;
  });
  const paragraphNative = !plan.advice_native?.length && adviceParagraph && !allCovered ? nat(adviceParagraph) : null;
  if (lang !== "en" && adviceParagraph && !allCovered && !paragraphNative && !plan.advice_native?.length) soft.push(adviceParagraph);
  const advice_native = plan.advice_native?.length
    ? plan.advice_native
    : paragraphNative
      ? [paragraphNative]
      : adviceEn.flatMap((a) => {
        const hits = adviceMatches(a);
        const words = a.split(/\s+/).length;
        const covered = hits.length && words <= 5 + hits.length * 5;
        if (covered) return hits.map((h) => h[lang] || h.en);
        const n = nat(a);
        if (n) return [n];
        if (hits.length) return hits.map((h) => h[lang] || h.en); // until then, the closest simple lines
        untranslated.push(a);
        return [a];
      });

  medicines.forEach((m) => (m.name_native = lang === "en" ? "" : m.name_native || natives[m.name] || ""));
  const untranslated_names = lang === "en" ? [] : medicines.filter((m) => !m.name_native).map((m) => m.name);
  const parts = [L.intro];
  if (diag) parts.push(L.diagnosis(diag));
  medicines.forEach((m, i) => parts.push(L.med(i + 1, m.name_native || m.name, m.purpose_native, m.times_native, m.food_native, m.days_native, unitOf(m)).replace(/\s+/g, " ").replace(/ \./g, ".")));
  if (tests_native.length) parts.push(L.tests(tests_native.join(", ")));
  const stop = (x) => (/[.!?।]$/.test(x.trim()) ? x.trim() : `${x.trim()}${lang === "hi" ? "।" : "."}`);
  if (advice_native.length) parts.push(`${L.adviceLabel}: ${[...new Set(advice_native)].map(stop).join(" ")}`);
  // Warning signs: the doctor's own words (translated like advice), then the fixed safety line.
  // The fixed line comes from a template, never from the AI, so it is always there and always the same.
  const warnings_native = (plan.warnings_en || []).map((w, i) => plan.warnings_native?.[i] || nat(w) || (untranslated.push(w), w));
  if (plan.follow_up_days) parts.push(L.followUp(plan.follow_up_days));
  warnings_native.forEach((w) => parts.push(stop(w)));
  parts.push(L.danger);
  return { ...plan, warnings_en: plan.warnings_en || [], diagnosis_native: diag, medicines, tests_native, advice_native: [...new Set(advice_native)], warnings_native, warning_native: L.danger, untranslated: lang === "en" ? [] : untranslated, untranslated_names, to_translate: lang === "en" ? [] : [...new Set([...untranslated, ...untranslated_names, ...soft])], voice_script_native: parts.join(" ") };
}

// ---------- Grounded Q&A over the approved plan ----------
const Q_TIME = ["when", "time", "how many times", "எப்போ", "எப்போது", "எத்தனை தடவை", "ಯಾವಾಗ", "ಎಷ್ಟು ಸಲ", "ಎಷ್ಟು ಸಾರಿ", "ఎప్పుడు", "ఎన్ని సార్లు", "कब", "कितनी बार"];
const Q_FOOD = ["food", "eat", "meal", "சாப்பா", "சாப்பிட", "ಊಟ", "ತಿಂಡಿ", "భోజనం", "తిన", "खाना", "खाने"];
const Q_DAYS = ["how many days", "how long", "எத்தனை நாள்", "ಎಷ್ಟು ದಿನ", "ఎన్ని రోజులు", "कितने दिन"];
const Q_BACK = ["come back", "again", "follow", "மீண்டும்", "திரும்ப", "ಮತ್ತೆ", "ಮರಳಿ", "మళ్ళీ", "फिर", "दोबारा"];

// "எதுவும் இல்லை", "nothing", "thanks", "ok": the patient has no more questions.
const QUESTION_MARKERS = ["?", "when", "what", "how", "why", "which", "can i", "should", "எப்போ", "எப்படி", "ஏன்", "என்ன", "எத்தனை", "எவ்வளவு", "ಯಾವಾಗ", "ಹೇಗೆ", "ಯಾಕೆ", "ಏನು", "ಎಷ್ಟು", "ఎప్పుడు", "ఎలా", "ఎందుకు", "ఏమి", "ఎన్ని", "कब", "कैसे", "क्यों", "क्या", "कितन"];
const CLOSING = ["nothing", "no questions", "thanks", "thank you", "ok", "okay", "no", "எதுவும் இல்லை", "ஒன்னும் இல்ல", "ஒன்றும் இல்லை", "நன்றி", "சரி", "இல்ல", "ಏನೂ ಇಲ್ಲ", "ಏನಿಲ್ಲ", "ಧನ್ಯವಾದ", "ಸರಿ", "ಇಲ್ಲ", "ఏమీ లేదు", "ఏం లేదు", "ధన్యవాద", "సరే", "లేదు", "कुछ नहीं", "धन्यवाद", "शुक्रिया", "ठीक", "नहीं"];
export function isClosing(question) {
  // Closing only if the reply is made of closing words and fillers. "இந்த மாத்திரை சாப்பிடலாமா இல்லையா"
  // contains "இல்ல" but is a real question, so what is left after removing them must be (almost) nothing.
  const raw = norm(question);
  if (!raw || raw.includes("?")) return false;
  if (QUESTION_MARKERS.some((m) => m !== "?" && !LATIN.test(m) && raw.includes(m))) return false;
  if (QUESTION_MARKERS.some((m) => LATIN.test(m) && new RegExp("(^|[^a-z])" + escapeRe(m) + "($|[^a-z])").test(raw))) return false;
  let t = raw.replace(/[.!,।]/g, " ");
  const FILLER = ["ங்க", "ங்", "sir", "madam", "doctor", "டாக்டர்", "அவ்வளவு தான்", "அவ்ளோ தான்", "that's all", "that is all", "ಅಷ್ಟೇ", "అంతే", "बस", "डॉक्टर", "ಡಾಕ್ಟರ್", "డాక్టర్", "ji", "जी", "ರಿ", "అండి"];
  for (const w of [...CLOSING, ...FILLER].sort((a, b) => b.length - a.length)) t = t.split(norm(w)).join(" ");
  return t.replace(/\s+/g, "").length <= 3;
}

export function answerFromPlan(question, plan, lang) {
  const L = T[lang] || T.en;
  const q = norm(question);
  const meds = plan.medicines || [];
  const line = (m) => `${m.name}: ${[m.times_native, m.food_native].filter(Boolean).join(" ")}${m.days_native ? `, ${m.days_native}` : ""}.`;
  if (meds.length && hasAny(q, Q_DAYS)) return { answer_native: meds.map((m) => `${m.name}: ${m.days_native || "-"}.`).join(" "), grounded: true };
  if (meds.length && (hasAny(q, Q_TIME) || hasAny(q, Q_FOOD))) return { answer_native: meds.map(line).join(" "), grounded: true };
  if (plan.follow_up_days && hasAny(q, Q_BACK)) return { answer_native: L.followUp(plan.follow_up_days), grounded: true };
  return { answer_native: L.unknown, grounded: false };
}

// ---------- Interpreter phrasebook (demo mode only) ----------
const PHRASES = [
  { en: "Any cough or vomiting?", keys: ["cough", "vomit", "any"], ta: "இருமல் அல்லது வாந்தி ஏதாவது இருக்கா?", kn: "ಕೆಮ್ಮು ಅಥವಾ ವಾಂತಿ ಏನಾದ್ರೂ ಇದೆಯಾ?", te: "దగ్గు లేదా వాంతులు ఏమైనా ఉన్నాయా?", hi: "खांसी या उल्टी है क्या?" },
  { en: "Are you drinking enough water?", keys: ["drinking", "enough water", "water"], ta: "போதுமான தண்ணீர் குடிக்கிறீங்களா?", kn: "ಸಾಕಷ್ಟು ನೀರು ಕುಡಿಯುತ್ತಿದ್ದೀರಾ?", te: "సరిపడా నీళ్ళు తాగుతున్నారా?", hi: "पानी पर्याप्त पी रहे हैं?" },
  { en: "How many days have you had fever?", keys: ["how many days", "fever"], ta: "எத்தனை நாளா காய்ச்சல் இருக்கு?", kn: "ಎಷ್ಟು ದಿನದಿಂದ ಜ್ವರ ಇದೆ?", te: "ఎన్ని రోజులుగా జ్వరం ఉంది?", hi: "कितने दिनों से बुखार है?" },
  { en: "Do you have cough or cold?", keys: ["cough", "cold"], ta: "இருமல் அல்லது சளி இருக்கா?", kn: "ಕೆಮ್ಮು ಅಥವಾ ನೆಗಡಿ ಇದೆಯಾ?", te: "దగ్గు లేదా జలుబు ఉందా?", hi: "खांसी या जुकाम है?" },
  { en: "Any vomiting or loose motions?", keys: ["vomit", "loose"], ta: "வாந்தி அல்லது வயிற்றுப்போக்கு இருக்கா?", kn: "ವಾಂತಿ ಅಥವಾ ಭೇದಿ ಆಗ್ತಿದೆಯಾ?", te: "వాంతులు లేదా విరేచనాలు ఉన్నాయా?", hi: "उल्टी या दस्त हो रहे हैं?" },
  { en: "Where is the pain?", keys: ["where", "pain"], ta: "எங்கே வலிக்குது?", kn: "ಎಲ್ಲಿ ನೋವಾಗ್ತಿದೆ?", te: "ఎక్కడ నొప్పిగా ఉంది?", hi: "दर्द कहाँ है?" },
  { en: "Take a deep breath.", keys: ["deep breath", "breathe"], ta: "நல்லா மூச்சு இழுத்து விடுங்க.", kn: "ಜೋರಾಗಿ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ.", te: "గట్టిగా ఊపిరి పీల్చుకోండి.", hi: "गहरी सांस लीजिए।" },
  { en: "Open your mouth.", keys: ["open", "mouth"], ta: "வாயைத் திறங்க.", kn: "ಬಾಯಿ ತೆರೆಯಿರಿ.", te: "నోరు తెరవండి.", hi: "मुँह खोलिए।" },
  { en: "Are you allergic to any medicine?", keys: ["allergic", "allergy"], ta: "ஏதாவது மருந்து அலர்ஜி இருக்கா?", kn: "ಯಾವುದಾದರೂ ಔಷಧಿ ಅಲರ್ಜಿ ಇದೆಯಾ?", te: "ఏదైనా మందు అలర్జీ ఉందా?", hi: "किसी दवा से एलर्जी है?" },
  { en: "Don't worry, it is a viral fever. You will be fine in three days.", keys: ["don't worry", "viral", "fine"], ta: "கவலைப்படாதீங்க, இது வைரல் காய்ச்சல். மூணு நாள்ல சரியாயிடும்.", kn: "ಚಿಂತೆ ಮಾಡಬೇಡಿ, ಇದು ವೈರಲ್ ಜ್ವರ. ಮೂರು ದಿನದಲ್ಲಿ ಸರಿಯಾಗುತ್ತೆ.", te: "భయపడకండి, ఇది వైరల్ జ్వరం. మూడు రోజుల్లో తగ్గిపోతుంది.", hi: "चिंता मत कीजिए, यह वायरल बुखार है। तीन दिन में ठीक हो जाएंगे।" },
  { en: "Drink plenty of water and take rest.", keys: ["water", "rest"], ta: "நிறைய தண்ணீர் குடிங்க, ஓய்வு எடுங்க.", kn: "ಹೆಚ್ಚು ನೀರು ಕುಡಿಯಿರಿ, ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ.", te: "నీళ్ళు బాగా తాగండి, విశ్రాంతి తీసుకోండి.", hi: "खूब पानी पीजिए और आराम कीजिए।" },
  { en: "Please get a blood test done.", keys: ["blood test", "test"], ta: "ரத்த பரிசோதனை செய்யுங்க.", kn: "ರಕ್ತ ಪರೀಕ್ಷೆ ಮಾಡಿಸಿ.", te: "రక్త పరీక్ష చేయించుకోండి.", hi: "खून की जाँच करवाइए।" },
  { en: "Is there any other problem?", keys: ["other problem", "anything else"], ta: "வேற ஏதாவது பிரச்சனை இருக்கா?", kn: "ಬೇರೆ ಏನಾದರೂ ತೊಂದರೆ ಇದೆಯಾ?", te: "ఇంకా ఏమైనా సమస్య ఉందా?", hi: "और कोई तकलीफ़ है?" },
];

// Things patients report that aren't symptoms but matter to the doctor (dehydration, not eating).
// Both a "what" word and a "how" word must be present: "ನೀರು" + "ಕಮ್ಮಿ" = drinking less water.
// Latin-script words must match whole words ("eat" must not match "great"); the "how" word must sit
// within a few words of the "what" word, so "no breathing problem, I eat well" isn't "eating less".
function wordAt(text, w) {
  if (!LATIN.test(w)) return text.indexOf(w);
  const m = new RegExp(`\\b${escapeRe(w.trim())}\\b`).exec(text);
  return m ? m.index : -1;
}
function reportIn(text, r) {
  for (const w of r.what) {
    const at = wordAt(text, w);
    if (at < 0) continue;
    const win = text.slice(Math.max(0, at - 24), at + w.length + 24);
    if (r.how.some((h) => wordAt(win, h) >= 0)) return true;
  }
  return false;
}
const PATIENT_REPORTS = [
  { en: "drinking less water", what: ["water", "தண்ணீர்", "தண்ணி", "ನೀರು", "నీళ్ళు", "నీరు", "पानी"], how: ["less", "little", "கம்மி", "குறைவா", "குறைவாக", "ಕಮ್ಮಿ", "ಕಡಿಮೆ", "తక్కువ", "कम"] },
  { en: "eating less", what: ["eat", "eating", "food", "appetite", "சாப்பிட", "சாப்பாடு", "ಊಟ", "ತಿನ್ನ", "తిన", "భోజనం", "खाना", "भूख"], how: ["less", "not", "no", "கம்மி", "குறைவா", "இல்லை", "ಕಮ್ಮಿ", "ಕಡಿಮೆ", "ಆಗ್ತಿಲ್ಲ", "తక్కువ", "లేదు", "कम", "नहीं"] },
];

export function phrasebookTranslate(text, from, to) {
  const t = norm(text);
  if (from === "en") {
    const parts = String(text)
      .split(/(?<=[.?!])\s+|\s+(?=(?:are you|do you|did you|have you|is there|any |how many|where|take a|open your|drink|don't worry|please)\b)/i)
      .filter((p) => p && p.trim());
    if (parts.length > 1) {
      const outs = parts.map((p) => phrasebookTranslate(p, from, to));
      // all-or-nothing: a half-translated sentence (or a wrong stock phrase) is worse than none
      if (!outs.every((o) => o.matched)) return { text, back_translation: text, matched: false };
      return { text: outs.map((o) => o.text).join(" "), back_translation: outs.map((o) => o.back_translation).join(" "), matched: true };
    }
    let best = null, bestScore = 0;
    for (const p of PHRASES) {
      const score = p.keys.filter((k) => t.includes(k)).length;
      if (score > bestScore) { best = p; bestScore = score; }
    }
    // strong match only: every key of the phrase is present, and the sentence is not much longer than the phrase
    const strong = best && bestScore === best.keys.length && t.split(" ").length <= best.en.split(" ").length + 4;
    if (strong && to in best) return { text: best[to], back_translation: best.en, matched: true };
    return { text, back_translation: text, matched: false };
  }
  // patient language -> English: report the medical keywords we recognised
  const NEG = ["no", "not", "இல்லை", "இல்ல", "ಇಲ್ಲ", "లేదు", "లేవు", "नहीं", "ना"];
  const lower = norm(text);
  // Negation sits right after the symptom in Dravidian languages and Hindi ("ಕೆಮ್ಮು ಇಲ್ಲ"),
  // and right before it in English ("no cough"). Look only at that small window.
  const found = symptomsOf(text).map((s) => {
    const w = s.words.map((x) => norm(x).replace(/\*$/, "")).find((x) => lower.includes(x));
    const at = w ? lower.indexOf(w) : -1;
    const after = at >= 0 ? lower.slice(at + w.length, at + w.length + 14) : "";
    const before = at >= 0 ? lower.slice(Math.max(0, at - 8), at) : "";
    const neg = Boolean(hasAny(after, NEG.filter((n) => !LATIN.test(n)))) || /\b(no|not|without)\s*$/.test(before);
    return neg ? `no ${s.en}` : s.en;
  });
  const reports = PATIENT_REPORTS.filter((r) => reportIn(lower, r)).map((r) => r.en);
  const dur = extractDuration(text);
  const em = detectEmergency(text);
  const bits = [em.flag ? `EMERGENCY: ${em.reason_en.toLowerCase()}` : "", ...found, ...reports, dur].filter(Boolean);
  const yn = detectYesNo(text);
  if (!bits.length && yn !== null) bits.push(yn ? "Yes" : "No");
  return { text: bits.length ? `Key words: ${bits.join(", ")}` : `(original) ${text}`, back_translation: text, matched: bits.length > 0 };
}
