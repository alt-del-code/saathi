# Saathi — Pitch Deck (Round 2, "India Runs on Voice")

> **How to turn this into a PDF (judges read text only, so keep every point as real text, not images):**
> - Fastest: open this file in VS Code (Markdown Preview), Typora or Obsidian and use Print / Export to PDF. Each "## Slide" heading becomes a section; add a page break before each heading if your tool supports it.
> - Command line: `pandoc pitch-deck.md -o pitch-deck.pdf` (or `npx @marp-team/marp-cli` after replacing each `## Slide` heading with a `---` slide separator).
> - Designed slides: paste each slide's heading and bullets into Google Slides or Canva as text boxes, then File > Download > PDF. Do not paste slides as screenshots.
> - Length: 16 slides (limit is 30 pages).

---

## Slide 1 — Saathi: Speak once. Skip the queue. Leave with clarity.

- Saathi ("companion") is a voice-first OPD helper for government hospitals.
- Theme: Healthcare access.
- A patient speaks in their own language (Tamil, Telugu, Kannada, Hindi, English, or a mix). Saathi registers them, flags emergencies, gives an OPD token, interprets with the doctor, and sends back the doctor-approved medicine plan as a voice note.
- Built for busy government and charitable hospitals in Hosur and Bengaluru first.
- Team "Doing AI": Billgill Immanuvel and Nithish Singh.
- Working prototype: a WhatsApp-style patient phone and the hospital console (front desk, doctor, admin views), with a 90-second guided demo built in. Starts with `docker compose up`, no API key needed.
- Code: https://github.com/alt-del-code/saathi

---

## Slide 2 — Why we built this: a dog bite and a 2-hour wait

- Our founder was bitten by a dog and waited about 2 hours at Hosur Government Hospital before being seen.
- Hosur is a border city where Tamil, Telugu, Kannada and Hindi speakers mix, so patients and staff often do not share a first language.
- The same pattern at St. John's Hospital, Bengaluru:
  - a long queue just to get the OPD card,
  - a language struggle with the doctor,
  - patients leaving without understanding their prescription.
- A dog bite is an emergency (rabies risk), yet nothing at the counter recognised it. That is the gap Saathi closes.

---

## Slide 3 — The problem, in numbers

- **Long waits:** patients in Indian government hospitals wait 98 to 260 minutes for a 6 to 13 minute consultation (published hospital studies).
- **The card queue alone:** registration averages about 45 minutes and can reach 3 hours.
- **Language mismatch:**
  - Hosur Taluk mother tongue (Census 2011): Tamil 42%, Telugu 32%, Kannada 17%, Urdu 6%. More than half do not speak Tamil first.
  - Bengaluru: 107 languages spoken; Kannada is the mother tongue of only about 45%.
  - Bengaluru government hospitals also receive patients from Tamil Nadu and Andhra Pradesh.
- **Leaving without understanding:** in one Delhi study only 1.8% of outpatients fully understood their prescription; in another only 40% understood how often to take each medicine.
- **Scale at one hospital:** St. John's Bengaluru OPD sees about 1,850 patients a day; a Tamil Nadu government medical college hospital about 1,750 a day.
- Result: lost workdays, emergencies that can sit unnoticed in the queue, and medicines taken the wrong way.

---

## Slide 4 — Who it is for, and how many people

**Primary users: outpatients and caregivers**
- At busy government and charitable hospitals in Hosur and Bengaluru.
- Many are elderly, low-literacy, first-time smartphone users. They send WhatsApp voice notes but rarely type. Some cannot read.
- They speak Tamil, Telugu, Kannada, Hindi, English, and often mix them.

**Secondary users**
- Doctors: 3 to 5 minutes per patient, and usually speak only 1 or 2 of these languages.
- Front-desk staff: overloaded registration counters.

**How many (conservative, approx.)**
- Beachhead (2 hospitals): about 3,600 OPD visits a day across St. John's (~1,850) and one Tamil Nadu government medical college hospital (~1,750). That is roughly 11 lakh visits a year (at about 300 OPD days).
- Region (illustrative estimate, not a survey): if 50 multilingual government and charitable hospitals in the Bengaluru, Hosur and Krishnagiri belt average 1,000 OPD visits a day, that is about 1.5 crore visits a year.
- India: public-sector OPD visits run into crores every year, so the same problem repeats far beyond our first two cities.
- Channel habit: WhatsApp is the most used messaging app in India, and our users already send voice notes on it instead of typing.

---

## Slide 5 — Why today's fixes miss these patients

- QR and app registration work: they cut queues from 30-40 minutes to 5-10 minutes.
- But they assume the patient can read, type and navigate an app:
  - At KC General Hospital, Bengaluru, only 30-40% of patients use the QR fast track. Staff say older patients find it hard.
  - Tamil Nadu had issued fewer than 1,000 such tokens by late 2024.
- Digital OPD registration is being pushed nationally (for example ABDM "Scan and Share" QR registration), yet the patients who most need help are left in the slow line.
- Hospital interpreters are rare; family members or other patients translate.
- Prescriptions are written or printed in English; nothing is spoken back in the patient's language.
- **Gap:** no tool lets a patient who cannot read get registered, understood and clearly instructed using only their voice.

---

## Slide 6 — The solution: one voice companion for the whole OPD visit

Saathi covers the three moments where patients get stuck:

1. **Before the doctor: spoken registration and triage**
   - Patient taps the mic and speaks. Saathi asks at most 6 short questions, checks every answer for emergency signs, suggests a department and issues an OPD token card, also read aloud.
2. **With the doctor: two-way voice interpreter**
   - Doctor speaks English, patient hears their language. Patient speaks, doctor reads English. The doctor also sees a back-translation of what the patient heard.
3. **After the doctor: a care plan the patient can hear and follow**
   - Doctor dictates the plan by voice. Saathi structures it into a medicine schedule. The doctor approves. The patient gets a voice note and a picture medicine card in their language, and can ask follow-up questions by voice.

- Nothing medical reaches the patient without the doctor's approval.

---

## Slide 7 — Patient journey (working in the prototype today)

1. **Pick language once:** one tap on a tile written in the patient's own script (Tamil, Kannada, Telugu, Hindi, English). After this, everything is voice.
2. **Consent by voice:** Saathi asks; the patient says yes.
3. **Spoken intake, max 6 questions, one at a time:** name, age, phone number, main problem, since when, allergies.
   - Claude extracts each answer with a confidence level.
   - Critical answers are read back: "You said fever for 3 days. Is that right?"
   - Unclear or empty audio gets a polite request to speak again, closer to the phone.
   - Code-mixed speech and numbers spoken in any language are accepted.
4. **Emergency check on every answer:** dog or animal bite, chest pain, breathlessness, heavy bleeding, stroke signs, unconsciousness, or the word "emergency".
   - Intake stops, the patient is told in their language to go to Casualty now, and the hospital console shows a red alert.
   - We prefer a false alarm over a missed emergency.
5. **OPD token card:** large token number, department, room, estimated wait and a QR code, also sent as a voice note.
6. **After the consultation:** a voice note of the care plan plus a picture medicine card: morning / afternoon / night icons, before or after food tied to meals, number of days, and a simple description of what each medicine is for, such as "the fever and pain tablet".
7. **Ask by voice:** answers come only from the approved plan; otherwise Saathi says "I will ask your doctor".

---

## Slide 8 — Hospital and doctor side (working in the prototype today)

**Hospital console**
- Live queue of patients registered through Saathi.
- Each patient shows: an English summary, the original-language transcript, and low-confidence answers highlighted for checking.
- Emergency cases appear as a red alert for Casualty.
- Doctor chooses "See now" or "Send for vitals first".

**Consultation**
- Tap-to-talk interpreter in both directions.
- Back-translation shows the doctor what the patient actually heard.

**Care plan by voice (pilot target: under 60 seconds)**
- Doctor dictates in English: diagnosis, medicines, tests, follow-up.
- Claude structures it into a medicine schedule.
- Doctor reviews and taps Approve. Only then is it sent to the patient.

---

## Slide 9 — Why voice comes first

- **Patient side has one tap:** the language tile. After that the patient only taps the mic and speaks, or listens.
- Questions are asked by voice, answers are given by voice, confirmations are read back by voice.
- The OPD token and the care plan arrive as voice notes, the same format patients already use on WhatsApp.
- The picture medicine card uses icons and simple words so a patient who cannot read can still follow it.
- **Doctor side is voice too:** the doctor speaks to the patient through the interpreter and dictates the care plan instead of typing.
- Voice is not a feature added to a form. Without voice, the people we serve could not use the product at all.

---

## Slide 10 — Safety by design

- **Doctor in the loop:** nothing medical reaches the patient until the doctor taps Approve.
- **Read-back:** critical answers (for example "fever for 3 days") are repeated to the patient for a yes or no.
- **Confidence flags:** low-confidence answers are highlighted on the console for staff to check.
- **Emergency bias:** every utterance is checked; when in doubt, Saathi sends the patient to Casualty and alerts staff. A false alarm is better than a missed one.
- **Grounded answers:** patient questions are answered only from the approved care plan; anything else goes back to the doctor.
- **Back-translation:** the doctor can see what the patient heard and correct it.
- **Consent first:** Saathi asks for spoken consent before collecting any details.
- **Fallback:** without an AI key the app runs in a clearly labelled demo mode with keyword emergency detection and scripted questions in 5 languages.

---

## Slide 11 — What works today vs what comes next

**Working in the prototype today (shown in our video and code)**
- One web page: WhatsApp-style patient phone simulator plus hospital console, with "View as" screens for the patient, front desk, doctor and admin.
- A 90-second guided demo that plays both stories through the real app with English captions, so anyone can see it without a microphone.
- Language tiles in 5 scripts; voice consent; spoken intake of up to 6 questions with confidence scores and read-back.
- Emergency detection on every utterance with Casualty instruction and red console alert.
- Department suggestion and OPD token card, read aloud.
- Live queue with English summary, original transcript, low-confidence highlights, "See now" / "Send for vitals first".
- Front desk per department: Call next, No-show, Walk-in, and Priority (suggested for patients over 60 or pregnant; staff decide).
- Queue voice updates in the patient's language ("5 people before you", "2 people before you", "your turn").
- Admin view: patient volume, average wait and no-shows per department.
- Patient can ask to hear the doctor again slower or in simpler words, tap to reach a staff member, and say "delete" to erase their data.
- Off-plan questions are logged for the doctor; warning signs appear on the medicine card.
- Two-way tap-to-talk interpreter with back-translation.
- Voice-dictated care plan, structured by Claude, doctor approval, then voice note and picture medicine card.
- Voice Q&A answered only from the approved plan.
- Demo mode without an API key (rule-based fallbacks).

**Next: Round 3 and pilot (not in the prototype yet)**
- Real WhatsApp Business (Cloud) API number instead of the web simulator.
- Indian speech models (Sarvam AI / Bhashini) for 22 languages, noisy hospital audio and automatic language detection.
- Medicine reminders.
- Front-desk mode so staff can register patients without smartphones on the same screen.
- ABHA and hospital HMIS integration (for example NextGen eHospital).
- Deeper analytics for hospital administrators (trends across days, per-doctor load).

---

## Slide 12 — What Saathi depends on

| Layer | Used in the prototype today | Role |
|---|---|---|
| Speech to text and text to speech | Browser Web Speech API (works in Chrome; uses Google or Apple speech engines) | Hears the patient and doctor; speaks questions, tokens and care plans in Indian languages |
| Language AI | Anthropic Claude API, model claude-opus-5-5 at low effort for speed | Understands answers and extracts them with confidence; detects emergencies; translates; writes the English doctor summary; structures the care plan; answers questions only from the approved plan |
| Server | Node.js, started with `docker compose up` | Runs the conversation flow, queue and console |
| Fallback | Built-in demo mode | Keyword emergency detection and scripted questions in 5 languages when no AI key is set |
| Messaging (Next) | WhatsApp Business (Cloud) API | Real patient channel instead of the simulator |
| Indian speech (Next) | Sarvam AI and/or Bhashini | 22 languages, noisy audio, language auto-detect |

- Design choice: speech and language AI sit behind simple interfaces in our server, so each provider can be swapped without changing the patient experience.

---

## Slide 13 — Rough cost per patient visit (with assumptions)

**Assumptions (approx.)**
- About 28 AI calls per full visit: consent and 6-question intake with read-backs (~10), emergency checks (built into intake calls), department and token (1), doctor summary (1), interpreter turns (~12), care plan structuring (1), patient care-plan message (1), voice Q&A (~2).
- About 1,500 input tokens and 300 output tokens per call.
- Claude prices (Anthropic, 2026): Opus 5.5 $4 input / $20 output per million tokens (cached input $0.20); Haiku 5.5 $0.10 / $0.50.
- Exchange rate about Rs 88 per US dollar.

**Prototype as built (all calls on Claude Opus 5.5)**
- About 42,000 input + 8,400 output tokens = about $0.34, roughly **Rs 30 per visit**.
- Speech: Rs 0 to us (browser speech engines).

**Pilot target setup (planned optimisation, not in the prototype yet)**
- Prompt caching of fixed instructions; safety-critical steps (care plan, doctor summary, emergency review) stay on Opus; routine steps on a cheaper model: about **Rs 5 to 6** for AI.
- Indian speech model: about 4 minutes of audio per visit at about Rs 30 per hour (Sarvam AI published pricing; to confirm for the pilot) = about **Rs 2**. Bhashini offers free API access for registered developers (terms to confirm).
- WhatsApp: patient starts the chat, so replies inside the 24-hour window are mostly free; budget about 3 utility messages at about Rs 0.12 to 0.25 each (Meta per-message pricing, 2026) = about **Rs 0.5**.
- Hosting: about **Rs 0.5** per visit at pilot scale (approx.).
- **Total: about Rs 8 to 10 per OPD visit** in the pilot setup.

**What that means for one pilot department**
- About 200 patients a day x 26 days = about 5,200 visits a month, so about Rs 40,000 to 52,000 a month. Free for patients.

---

## Slide 14 — Dependency and risk table: what if it gets costly or stops working?

| Dependency or risk | What could go wrong | Mitigation |
|---|---|---|
| Claude API cost | Per-visit cost too high at hospital scale | Prompt caching; keep only safety-critical steps on the top model; short prompts; low effort setting; per-visit cost tracked from day one |
| Claude API availability | Outage or slow responses during OPD hours | Demo-mode fallbacks already built: keyword emergency detection and scripted questions in 5 languages; patient can always use the normal counter, which keeps running alongside |
| Browser speech engines (Google / Apple) | Weak in noisy wards, uneven across languages, only reliable in Chrome, terms can change | Move to Sarvam AI or Bhashini (Indian languages, noisy audio); speech is behind a swappable interface |
| Sarvam / Bhashini | Price change or capacity limits | Keep both as options; Bhashini is a government platform; can self-host open Indian speech models later |
| WhatsApp Business API pricing | Meta changes per-message rates (it moved to per-message pricing in 2025) | Patient-started chats keep most replies in the free window; keep messages few; front-desk mode as a non-WhatsApp path |
| AI mishearing or mistranslating medical information | Wrong symptom, dose or timing | Doctor approves everything; critical details read back and confirmed; low-confidence items highlighted; back-translation for the doctor; answers only from the approved plan |
| Missed emergency | A serious case waits in the queue | Check on every utterance; bias to false alarms; red alert on console; "go to Casualty now" spoken in the patient's language |
| Adoption by short-staffed hospitals | Staff see it as extra work | Runs alongside the existing counter; start with a few willing doctors; front-desk mode next |
| Patient data and consent | Privacy concerns | Spoken consent first; minimum data (6 questions); hospital-controlled deployment; ABHA-aligned integration later |

---

## Slide 15 — Launch plan: how we reach first users and grow

**Step 1: Get one hospital to say yes (now to Round 3)**
- Demo the working prototype to the medical superintendent at Hosur Government Hospital and the OPD and community health team at St. John's, Bengaluru.
- Ask for one OPD department and 2 to 3 champion doctors.

**Step 2: Reach patients where they already are, at the hospital gate**
- Patients do not need to find us: they are already in the queue.
- Posters at the entrance and the card counter in Tamil, Telugu, Kannada, Hindi and English: "Speak to Saathi, skip the line", with the WhatsApp number (once the real number is live in the pilot).
- Volunteers and front-desk staff show patients the one action: tap the green mic and speak.
- Caregivers forward the number to family on WhatsApp.

**Step 3: Prove it with numbers (4-week pilot, next slide)**
- Publish before-and-after results to the hospital and the state health department.

**Step 4: Grow department by department, then hospital by hospital**
- More departments in the same hospital, then other multilingual government and charitable hospitals in the Bengaluru, Hosur and Krishnagiri belt.
- Partners to approach: state health missions (Karnataka and Tamil Nadu), medical colleges, charitable hospital networks, and hospitals already using HMIS such as NextGen eHospital.

**Who pays (plan)**
- Always free for patients.
- Pilots: CSR or philanthropic grants.
- Scale: per-visit or annual fee paid by the hospital or state health programme, priced against the Rs 8 to 10 per visit running cost.

---

## Slide 16 — Pilot design, success targets, and our ask

**Pilot**
- One OPD department at one hospital (Hosur GH or St. John's), running alongside the existing counter.
- Baseline week first, then compare after 4 weeks.

**Success targets**
- Voice note to OPD token in under 2 minutes.
- Intake in 6 questions or fewer.
- Doctor care plan in under 60 seconds.
- Every emergency alerted to Casualty within 60 seconds.
- Arrival-to-consultation time halved.
- Digital registration share above the 30-40% seen with QR, including patients over 50.
- 80% of patients correctly explain back their medicine timing (vs about 40% in studies).
- No increase in doctor time per patient.

**Our ask**
- One hospital department and a few willing doctors for a 4-week pilot.
- Support for a WhatsApp Business number and Indian speech model credits for the pilot.

**Team "Doing AI":** Billgill Immanuvel and Nithish Singh.

**Saathi: Speak once. Skip the queue. Leave with clarity.**
