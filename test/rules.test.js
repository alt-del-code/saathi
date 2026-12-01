// Demo-mode checks for the exact lines used in the demo video. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../server/rules.js";
import * as ai from "../server/ai.js";

test("emergencies are caught on the first sentence, in any language", () => {
  assert.equal(R.detectEmergency("சரிங்க. நாய் கடிச்சிருச்சு, கால்ல ரத்தம் வருது.").flag, true);
  assert.match(R.detectEmergency("சரிங்க. நாய் கடிச்சிருச்சு, கால்ல ரத்தம் வருது.").reason_en, /bite.*bleeding/i);
  assert.equal(R.detectEmergency("ಎದೆ ನೋವು ಇದೆ").flag, true);
  assert.equal(R.detectEmergency("मुझे सांस नहीं आ रही").flag, true);
  assert.equal(R.detectEmergency("Fever ಬಂದಿದೆ, ಮೈ ಕೈ ನೋವು.").flag, false);
});

test("yes / no in five languages", () => {
  assert.equal(R.detectYesNo("ಹೌದು, ಸರಿ."), true);
  assert.equal(R.detectYesNo("ஆமா"), true);
  assert.equal(R.detectYesNo("இல்லை"), false);
  assert.equal(R.detectYesNo("नहीं"), false);
  assert.equal(R.detectYesNo("what"), null); // "ha" inside a word is not a yes
});

test("numbers spoken as digits, words, or English words in Kannada script", () => {
  assert.equal(R.extractNumbers("ಅರವತ್ತೆರಡು")[0], 62);
  assert.equal(R.extractNumbers("sixty two")[0], 62);
  assert.equal(R.extractPhone("ನೈನ್ ಎಯ್ಟ್ ಫೋರ್ ಫೈವ್ ಜೀರೋ, ಒನ್ ಟೂ ತ್ರೀ ಫೋರ್ ಫೈವ್"), "9845012345");
  assert.equal(R.extractPhone("ಒಂಬತ್ತು ಎಂಟು ನಾಲ್ಕು ಐದು ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು"), "9845012345");
  assert.equal(R.extractPhone("+91 98450 12345"), "9845012345");
});

test("symptoms, duration, allergies", () => {
  assert.deepEqual(R.symptomsOf("Fever ಬಂದಿದೆ, ಮೈ ಕೈ ನೋವು.").map((s) => s.en), ["fever", "body pain"]);
  assert.equal(R.extractDuration("ಮೂರು ದಿನ ಆಯ್ತು."), "3 days");
  assert.equal(R.extractAllergy("ಅಲರ್ಜಿ ಏನೂ ಇಲ್ಲ. BP ಮಾತ್ರೆ ಮಾತ್ರ ತಗೋತೀನಿ."), "No known allergies; currently on BP medication");
  assert.equal(R.departmentFor("45 years old, fever"), "General Medicine"); // "ear" must not match "years"
});

test("doctor dictation becomes a medicine schedule, rendered in the patient's language", () => {
  const plan = R.renderPlan(R.parseDictation("Viral fever. Paracetamol 500 milligrams, three times a day after food, for three days. CBC test today. Review in three days."), "kn");
  assert.equal(plan.diagnosis_native, "ವೈರಲ್ ಜ್ವರ");
  assert.equal(plan.medicines.length, 1);
  const m = plan.medicines[0];
  assert.equal(m.name, "Paracetamol 500 mg");
  assert.deepEqual([m.morning, m.afternoon, m.night, m.food, m.days], [true, true, true, "after", 3]);
  assert.equal(plan.follow_up_days, 3);
  assert.match(plan.voice_script_native, /ಊಟದ ನಂತರ/);
});

test("patient questions are answered only from the approved plan", () => {
  const plan = R.renderPlan(R.parseDictation("Paracetamol 500 mg three times a day after food for 3 days."), "kn");
  assert.equal(R.answerFromPlan("ಈ ಜ್ವರದ ಮಾತ್ರೆ ಊಟದ ಮೊದಲು ತಗೋಬೇಕಾ, ನಂತರನಾ?", plan, "kn").grounded, true);
  assert.equal(R.answerFromPlan("ನನಗೆ ತಲೆ ಸುತ್ತುತ್ತಿದೆ, ಬೇರೆ ಮಾತ್ರೆ ಬೇಕಾ?", plan, "kn").grounded, false);
});

test("interpreter phrasebook handles negation and multiple sentences", () => {
  assert.equal(R.phrasebookTranslate("ಕೆಮ್ಮು ಇಲ್ಲ, ವಾಂತಿ ಇಲ್ಲ.", "kn", "en").text, "Key words: no cough, no vomiting");
  assert.equal(R.phrasebookTranslate("Any cough or vomiting? Are you drinking enough water?", "en", "kn").text.split("?").length, 3);
});

test("API layer runs without a key (demo mode) and rejects bad input", async () => {
  assert.equal(ai.status().mode, process.env.ANTHROPIC_API_KEY ? "claude" : "demo");
  const r = await ai.intakeTurn({ lang: "kn", field: "age", transcript: "ಅರವತ್ತೆರಡು" });
  assert.equal(r.value, "62");
  await assert.rejects(() => ai.intakeTurn({ lang: "xx", field: "age", transcript: "1" }), /Unsupported language/);
  await assert.rejects(() => ai.carePlan({ lang: "kn", dictation: "  " }), /empty/);
});

test("review fixes: unpunctuated dictation, polite yes/no, compound ages, mixed phone digits", () => {
  const p = R.parseDictation("viral fever paracetamol 500 milligrams three times a day after food for three days CBC test today review in three days");
  assert.equal(p.diagnosis_en, "Viral fever");
  assert.deepEqual(p.tests, ["CBC test today"]);
  assert.equal(p.follow_up_days, 3);
  assert.equal(R.detectYesNo("சரி இல்லைங்க"), false);
  assert.equal(R.detectYesNo("not right"), false);
  assert.equal(R.detectYesNo("అవునండి"), true);
  assert.equal(R.extractNumbers("நாற்பத்தி அஞ்சு")[0], 45);
  assert.equal(R.extractNumbers("అరవై రెండు")[0], 62);
  assert.equal(R.extractPhone("98450 one two three four five"), "9845012345");
  assert.equal(R.detectEmergency("burnol cream").flag, false);
  assert.equal(R.detectEmergency("ವಿಷಯ ಏನು ಅಂದ್ರೆ").flag, false);
  assert.equal(R.phrasebookTranslate("ಕೆಮ್ಮು ಇಲ್ಲ ಜ್ವರ ಇದೆ", "kn", "en").text, "Key words: fever, no cough");
});

test("doctor's words reach the patient in their language (no API key)", () => {
  const p = R.renderPlan(R.parseDictation("you have to drink water more and don't use mobile phones"), "ta");
  assert.deepEqual(p.untranslated, []);
  assert.match(p.voice_script_native, /தண்ணீர்/);
  assert.match(p.voice_script_native, /மொபைல்/);
  assert.doesNotMatch(p.voice_script_native, /You have to/);
  const q = R.renderPlan(R.parseDictation("conjunctivitis moxifloxacin eye drops two times a day for 5 days don't rub your eyes review in 5 days"), "kn");
  assert.equal(q.diagnosis_native, "ಕೆಂಗಣ್ಣು (ಕಣ್ಣಿನ ಸೋಂಕು)");
  assert.equal(q.medicines[0].name, "Moxifloxacin eye drops");
  assert.match(q.voice_script_native, /ಎರಡು ಹನಿ/); // "two drops", not "one tablet"
  const r = R.renderPlan(R.parseDictation("Eye strain. The pressure in your eye is slightly high."), "kn", { "The pressure in your eye is slightly high": "ನಿಮ್ಮ ಕಣ್ಣಿನ ಒತ್ತಡ ಸ್ವಲ್ಪ ಹೆಚ್ಚಾಗಿದೆ" });
  assert.deepEqual(r.untranslated, []);
  assert.match(r.voice_script_native, /ಒತ್ತಡ ಸ್ವಲ್ಪ ಹೆಚ್ಚಾಗಿದೆ\./);
});

test("patient reports reach the doctor, without false 'eating less' hits", () => {
  const k9 = R.phrasebookTranslate("ಕೆಮ್ಮು ಇಲ್ಲ, ವಾಂತಿ ಇಲ್ಲ. ನೀರು ಸ್ವಲ್ಪ ಕಮ್ಮಿ ಕುಡೀತಿದೀನಿ.", "kn", "en").text;
  assert.match(k9, /drinking less water/);
  assert.match(k9, /no cough/);
  assert.match(R.phrasebookTranslate("I am not eating much", "kn", "en").text, /eating less/);
  for (const line of ["I am not feeling great", "no breathing problem", "I sweat a lot, no fever"]) {
    assert.doesNotMatch(R.phrasebookTranslate(line, "kn", "en").text, /eating less/, line);
  }
});

test("doctor's warning signs are kept apart from advice and never invented", () => {
  const p = R.parseDictation("Viral fever. Paracetamol 500 mg three times a day after food for 3 days. If the fever goes above 102 come immediately. Drink plenty of water.");
  assert.deepEqual(p.warnings_en, ["If the fever goes above 102 come immediately"]);
  assert.ok(!p.advice_en.some((a) => /102/.test(a)));
  const none = R.renderPlan(R.parseDictation("Paracetamol 500 mg twice a day for 3 days."), "kn");
  assert.deepEqual(none.warnings_native, []);
  assert.ok(none.warning_native.length > 0, "the fixed safety line is always there");
});

test("rate-limit key: one key per IPv4 address or IPv6 /64, however it is written", async () => {
  const { clientKey } = await import("../server/client-key.js");
  assert.equal(clientKey("::ffff:10.0.0.7"), "10.0.0.7");
  assert.equal(clientKey("192.168.1.5"), "192.168.1.5");
  const same = ["2001:db8::1", "2001:db8:0:0::2", "2001:0db8:0000:0000:1:2:3:4", "2001:db8::ffff:1.2.3.4", "2001:db8::1%en0"];
  assert.equal(new Set(same.map(clientKey)).size, 1, same.map(clientKey).join(" "));
  assert.notEqual(clientKey("2001:db8:0:1::1"), clientKey("2001:db8::1"));
  assert.equal(clientKey("::1"), "0:0:0:0::/64");
  assert.equal(clientKey(undefined), "?");
});
