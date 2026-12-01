# Saathi — Demo Video Script (Round 2)

**Event:** Scaler x Wispr Flow "India Runs on Voice", Round 2
**Team:** Doing AI — Billgill Immanuvel, Nithish Singh
**Theme:** Healthcare access
**Tagline:** Speak once. Skip the queue. Leave with clarity.
**Target runtime:** 2:50 (hard limit 3:00). YouTube, unlisted.
**Format:** Screen recording in Google Chrome. One web page: WhatsApp-style patient phone on the left, hospital console on the right.

---

## Ground rules for this video

1. **Everything shown is live.** Every patient and doctor line is spoken into the mic and goes through the real flow: Web Speech API, then Claude, then the screen. Nothing is pre-typed.
2. **Cuts remove waiting time only.** Jump cuts may trim the gap while Claude thinks or TTS finishes. They never splice in a result that did not happen in that take. Put a small corner badge on screen for the whole video: `Live voice · cuts trim wait time only`.
3. **Show only what the prototype does.** The patient phone is a WhatsApp-style simulator on a web page, not real WhatsApp. WhatsApp Business API, Sarvam/Bhashini, reminders, front-desk mode (registering phone-less patients), ABHA and HMIS integration are **next**. Queue voice updates, the front-desk buttons and the admin view *are* built; show them only if there's time to spare. Name them only in the close, and say "next" out loud.
4. **Roles.** Billgill does the presenter voice-over (VO) and the doctor voice. Nithish (or a family member) is the patient voice. For Scenario B, a real Kannada speaker for the patient is much better than a learner. If you are short on people, the presenter can voice the doctor. The patient must be a different voice.
5. **Don't record the ▶ Guided demo for this video.** It uses sample lines, and rule 1 says every line is spoken live. Open the app as `http://localhost:3000/?skipintro` (View as **Everyone**, the default) so the intro card doesn't appear and both sides are on screen, and untick **English meanings** on the phone if you'd rather caption in post.
6. **System lines (what Saathi says) are illustrative.** The app generates its own wording. Do not re-record to match this script word for word. Caption whatever the app actually says.

Legend: **VO** = presenter voice-over (added in post or spoken live). **PATIENT** / **DOCTOR** = spoken live into the mic. **SAATHI** = the app's TTS voice note. Times are cumulative.

---

## Timing overview

| Segment | Time | Length |
|---|---|---|
| Hook (dog-bite story) | 0:00–0:13 | 13s |
| What Saathi is | 0:13–0:20 | 7s |
| Scenario A: Tamil dog bite, emergency | 0:20–0:55 | 35s |
| Scenario B: Kannada-English fever, full journey | 0:55–2:35 | 100s |
| Close: impact and next | 2:35–2:50 | 15s |

---

## Shot-by-shot script

### HOOK — 0:00–0:20

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 0:00–0:13 | Black screen, white text fades in line by line: "Hosur Government Hospital." / "Dog bite." / "2 hours waiting." Then a quick zoom-out to the full Saathi page (patient phone left, console right). | Nothing. Pre-built title card, then cut to the browser. | **VO:** "A dog bit me. I waited two hours at Hosur Government Hospital, for a card, for a doctor, in a city where four languages meet. Nobody should wait two hours with a dog bite." |
| 0:13–0:20 | Full page. Lower-third: **Saathi — Speak once. Skip the queue. Leave with clarity.** Small labels: "Patient phone (WhatsApp-style simulator)" and "Hospital console". | Move the cursor over the phone, then over the console. | **VO:** "This is Saathi. The patient speaks in their own language. The hospital sees it in English, live." |

### SCENARIO A — Tamil dog bite, emergency on the first voice note — 0:20–0:55 (35s)

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 0:20–0:25 | Patient phone: the language tiles **தமிழ் / ಕನ್ನಡ / తెలుగు / हिन्दी / English** (Tamil / Kannada / Telugu / Hindi / English; read as Tamizh / Kannada / Telugu / Hindi). | Click the **தமிழ்** (Tamizh, "Tamil") tile. Zoom in on the phone in post (1.4x). | **VO:** "Murugan speaks Tamil. One tap on his own script. After that it's all voice." |
| 0:25–0:30 | Saathi's consent voice note plays in Tamil. Its transcript bubble shows on the phone. | Wait. Caption the Tamil audio in English: *"I'm Saathi. I'll ask a few questions so you can see a doctor faster. Is that okay?"* | **SAATHI (Tamil TTS):** consent prompt, whatever the app actually says. |
| 0:30–0:37 | Tap the green mic (it turns red while listening). Live words appear as she speaks. The transcribed bubble appears. | Patient taps the mic, speaks, then taps again (or just pauses: it stops by itself). | **PATIENT (Tamil):** see line **T1** below. *"Okay. A dog bit me, my leg is bleeding."* |
| 0:37–0:45 | Phone: a red emergency message in Tamil. Saathi's voice note plays. Intake stops: no more questions. | Jump-cut any thinking delay. Caption the Tamil reply in English. | **SAATHI (Tamil TTS):** for example line **T2**: *"This is an emergency. Go to Casualty right now. We have informed the hospital."* |
| 0:45–0:55 | Pan to the console: a **red alert card**, "EMERGENCY: dog bite, bleeding. Go to Casualty", with the Tamil original under the English. Zoom on it. | Hover over the alert. Do not click anything else. | **VO:** "Dog bite, caught on the first sentence. He's sent to Casualty in Tamil, and the hospital gets a red alert. A false alarm beats a missed one." |

**Reset between scenarios:** reset the demo state off camera, then cut.

### SCENARIO B — Kannada-English fever patient, full journey — 0:55–2:35 (100s)

#### B1. Language and consent — 0:55–1:02

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 0:55–0:58 | Language tiles. | Click **ಕನ್ನಡ** (Kannada). | **VO:** "Lakshmamma, 62, speaks Kannada, with a little English." |
| 0:58–1:02 | Consent voice note in Kannada, then the patient's reply bubble. | Patient taps the mic. Jump-cut the TTS to its last second. | **SAATHI (Kannada TTS):** consent prompt. **PATIENT:** **K1** *"Yes, okay."* |

#### B2. Spoken intake: 6 questions, one re-record, readback — 1:02–1:30

Show each question as Saathi's voice note, then the patient's voice bubble. **Jump-cut hard.** Keep about 1s of each Saathi prompt plus the full patient answer. Show the question counter (for example "2 / 6") if the UI has one.

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 1:02–1:05 | Q1 Name. | Patient speaks. | **PATIENT:** **K2** *"My name is Lakshmamma."* |
| 1:05–1:07 | Q2 Age. | Patient speaks. | **PATIENT:** **K3** *"Sixty-two."* |
| 1:07–1:13 | Q3 Phone. **First attempt is deliberately unclear:** the patient speaks from about 1.5 m away, half-mumbled, with a fan or TV on. Saathi replies with a polite request to speak again closer to the phone. | Patient leans away from the mic for take 1. Caption: *"Unclear audio, so Saathi politely asks again."* | **PATIENT (far away, mumbled):** *"…nine… four… (inaudible)"*. **SAATHI:** asks her to say it again, closer to the phone. |
| 1:13–1:17 | Q3 retry. Clear transcript, number extracted. | Patient moves close and speaks clearly. | **PATIENT:** **K4** *"Nine eight four five zero, one two three four five."* (Kannada script, English digits: typical code-mixing.) Use this dummy number, not a real one. |
| 1:17–1:20 | Q4 Main problem. | Patient speaks. | **PATIENT:** **K5** *"I have fever, body ache."* |
| 1:20–1:25 | Q5 Since when, then the **readback**: Saathi says back "fever for 3 days, is that right?" in Kannada, and the patient confirms. | Patient speaks twice. Caption the readback in English. | **PATIENT:** **K6** *"It's been three days."* **SAATHI:** readback (for example **K-R**). **PATIENT:** **K7** *"Yes."* |
| 1:25–1:30 | Q6 Allergies. | Patient speaks. | **PATIENT:** **K8** *"No allergies. I only take a BP tablet."* |

#### B3. OPD token — 1:30–1:38

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 1:30–1:38 | Phone: the **OPD token card**: large token number, **General Medicine**, room, estimated wait, QR. The token voice note plays in Kannada. | Zoom on the card (1.5x). | **VO:** "Six short questions, and she has her OPD token without the counter queue. It's read aloud too, for patients who can't read." |

#### B4. Hospital console — 1:38–1:48

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 1:38–1:44 | Console queue: Lakshmamma's row. Expand it to show the **English summary** ("62F, fever 3 days, body ache, no known allergies, on BP medication"), the **Kannada transcript** beside it, and a **low-confidence item highlighted** (for example the BP medicine name). | Click the patient row to expand it. Hover over the highlighted item. | **VO:** "The doctor gets an English summary, the original Kannada, and anything Claude wasn't sure about, highlighted." |
| 1:44–1:48 | The two buttons **See now** and **Send for vitals first**. | Click **See now**. | **VO:** "Doctor's call: see now." |

#### B5. Tap-to-talk interpreter — 1:48–2:05

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 1:48–1:55 | Console interpreter panel. The doctor taps **Doctor: tap and speak**. The English text appears, and the Kannada translation plays on the patient phone. The **back-translation** shows on the console. | The doctor taps **Doctor: tap and speak** and speaks English. | **DOCTOR:** *"Any cough or vomiting? Are you drinking enough water?"* **SAATHI (Kannada TTS on the phone):** the translated question. |
| 1:55–2:01 | Patient phone: the patient taps the mic. The console shows the English translation. | The patient taps the mic. | **PATIENT:** **K9** *"No cough, no vomiting. I'm drinking a little less water."* |
| 2:01–2:05 | Console: the English line and the back-translation panel, zoomed. | Point the cursor at the back-translation. | **VO:** "Both ways, live. The doctor also sees what she heard." |

#### B6. Doctor dictates the care plan, then approves — 2:05–2:18

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 2:05–2:13 | Console: the care-plan dictation box fills as the doctor speaks. | The doctor taps **Dictate plan**, speaks, then taps **Stop dictation** and **Structure plan**. Speak at a brisk, normal pace (rehearse to fit 8s; do not cut inside the dictation). | **DOCTOR:** *"Viral fever. Paracetamol 500 milligrams, three times a day after food, for three days. CBC test today. Review in three days."* |
| 2:13–2:18 | Structured medicine schedule: Paracetamol 500 mg, morning, afternoon and night, after food, 3 days, plus the test and follow-up. The **Approve** button. | Scan the cursor over the table. Click **Approve**. | **VO:** "Claude structures it. The doctor approves. Nothing reaches the patient without that tap." |

#### B7. Patient receives the plan and asks a question — 2:18–2:35

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 2:18–2:24 | Phone: the **picture medicine card** (sun, afternoon and moon icons, a plate icon for after food, "3 days", "the small white fever tablet"). The care-plan voice note plays in Kannada. | Zoom on the card. Let about 1s of Kannada audio play, then duck it under the VO. | **VO:** "A voice note in Kannada, and a picture card she doesn't need to read." |
| 2:24–2:30 | The patient taps the mic. Question bubble. | The patient speaks. | **PATIENT:** **K10** *"Should I take this fever tablet before food or after?"* |
| 2:30–2:35 | Saathi's Kannada answer, taken from the approved plan: after food, three times a day, for three days. Caption it in English. | Wait. | **SAATHI (Kannada TTS):** for example **K-A**. **VO (last 3s, answer ducked underneath):** "Answers come only from the approved plan." |

### CLOSE — 2:35–2:50 (15s)

| Time | On screen | Presenter does / clicks | Exact words spoken |
|---|---|---|---|
| 2:35–2:50 | End card. Left: numbers. Right: "Next". Bottom: GitHub URL, "Team Doing AI". **Left column (with small source lines):** "98–260 min wait for a 6–13 min consult (Indian government hospital studies)" / "Only 1.8% fully understood their prescription (Delhi study)" / "QR fast track: only 30–40% use it (KC General, Bengaluru)". **Right column (Next, not in the prototype yet):** "WhatsApp Business API · Sarvam / Bhashini, 22 languages · Reminders · Front-desk mode · ABHA / HMIS · Pilot: Hosur GH or St. John's". | Static card, or a slow zoom. | **VO:** "In one study, under two in a hundred patients fully understood their prescription. Next: a real WhatsApp number and a four-week pilot at Hosur GH or St. John's. Saathi. Speak once. Skip the queue. Leave with clarity." |

**Total: 2:50.**

---

## Patient lines: native script, transliteration, meaning

Keep the delivery slow and natural, the way an elderly first-time smartphone user speaks. It is fine for the patient to add polite fillers: Kannada "ಅಮ್ಮಾ" (ammaa, "ma'am") or "ಸಾರ್" (saar, "sir"), or the Tamil respect ending "ங்க" (-nga, as in "சரிங்க", saringa, "okay"). Do not over-enunciate.

### Tamil patient (Scenario A, "Murugan")

| ID | Native script | Transliteration | English meaning |
|---|---|---|---|
| T1 | சரிங்க. நாய் கடிச்சிருச்சு, கால்ல ரத்தம் வருது. | Saringa. Naai kadichiruchu, kaal-la ratham varudhu. | Okay. A dog bit me, my leg is bleeding. |

Expected Saathi reply (illustrative; the app generates its own):

| ID | Native script | Transliteration | English meaning |
|---|---|---|---|
| T2 | இது அவசரம். உடனே Casualty-க்கு போங்க. மருத்துவமனைக்கு தகவல் சொல்லிட்டோம். | Idhu avasaram. Udane Casualty-kku ponga. Maruthuvamanaikku thagaval sollittom. | This is an emergency. Go to Casualty right now. We have informed the hospital. |

Backup T1, if recognition misses "நாய்": **நாய் கடி, emergency!** — *Naai kadi, emergency!* — "Dog bite, emergency!" (The word "emergency" also triggers the keyword check in demo mode.)

### Kannada patient (Scenario B, "Lakshmamma", 62)

| ID | Native script | Transliteration | English meaning |
|---|---|---|---|
| K1 | ಹೌದು, ಸರಿ. | Haudu, sari. | Yes, okay. (consent) |
| K2 | ನನ್ನ ಹೆಸರು ಲಕ್ಷ್ಮಮ್ಮ. | Nanna hesaru Lakshmamma. | My name is Lakshmamma. |
| K3 | ಅರವತ್ತೆರಡು. | Aravatteradu. | Sixty-two. |
| K4 | ನೈನ್ ಎಯ್ಟ್ ಫೋರ್ ಫೈವ್ ಜೀರೋ, ಒನ್ ಟೂ ತ್ರೀ ಫೋರ್ ಫೈವ್. | Nine eight four five zero, one two three four five. | 98450 12345 (dummy number, English digits as people actually say them) |
| K4-alt | ಒಂಬತ್ತು ಎಂಟು ನಾಲ್ಕು ಐದು ಸೊನ್ನೆ, ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು. | Ombattu entu naalku aidu sonne, ondu eradu mooru naalku aidu. | Same number in pure Kannada digits. Use it in a second take to show that numbers in any language work. |
| K5 | Fever ಬಂದಿದೆ, ಮೈ ಕೈ ನೋವು. | Fever bandide, mai kai novu. | I have fever, body ache. |
| K6 | ಮೂರು ದಿನ ಆಯ್ತು. | Mooru dina aaytu. | It's been three days. |
| K7 | ಹೌದು. | Haudu. | Yes. (confirms the readback) |
| K8 | ಅಲರ್ಜಿ ಏನೂ ಇಲ್ಲ. BP tablet ತಗೋತೀನಿ ಅಷ್ಟೇ. | Allergy enoo illa. BP tablet tagoteeni ashte. | No allergies. I only take a BP tablet. |
| K9 | ಕೆಮ್ಮು ಇಲ್ಲ, ವಾಂತಿ ಇಲ್ಲ. ನೀರು ಸ್ವಲ್ಪ ಕಮ್ಮಿ ಕುಡೀತಿದೀನಿ. | Kemmu illa, vaanti illa. Neeru swalpa kammi kudeetideeni. | No cough, no vomiting. I'm drinking a little less water. |
| K10 | ಈ fever tablet ಊಟಕ್ಕೆ ಮುಂಚೆ ತಗೋಬೇಕಾ, ಆಮೇಲಾ? | Ee fever tablet oota-kke munche tagobeka, aamela? | Should I take this fever tablet before food or after? |

Expected Saathi lines (illustrative):

| ID | Native script | Transliteration | English meaning |
|---|---|---|---|
| K-R | ಮೂರು ದಿನದಿಂದ ಜ್ವರ ಅಂತ ಹೇಳಿದ್ರಿ. ಸರೀನಾ? | Mooru dinadinda jwara anta helidri. Sareena? | You said fever for three days. Is that right? |
| K-A | ಊಟ ಆದ್ಮೇಲೆ ತಗೊಳ್ಳಿ. ದಿನಕ್ಕೆ ಮೂರು ಸಲ, ಮೂರು ದಿನ. | Oota aadmele tagolli. Dinakke mooru sala, mooru dina. | Take it after food. Three times a day, for three days. |

Optional extra take (use it only if you have spare seconds; it shows grounding):

| ID | Native script | Transliteration | English meaning | Expected answer |
|---|---|---|---|---|
| K11 | ನಾನು ಮೊಸರು ತಿನ್ನಬಹುದಾ? | Naanu mosaru tinnabahudaa? | Can I eat curd? | Not in the plan, so "I will ask your doctor." |

### Doctor lines (English, spoken live)

- Interpreter: "Any cough or vomiting? Are you drinking enough water?"
- Care plan (about 8 seconds): "Viral fever. Paracetamol 500 milligrams, three times a day after food, for three days. CBC test today. Review in three days."

---

## Pre-recording checklist

**Browser and machine**
- [ ] **Use Google Chrome, not Brave.** Brave does not provide Chrome's Web Speech recognition service, so the mic will fail or return nothing. Use a clean Chrome profile with no extensions in the toolbar, and hide the bookmarks bar (Cmd+Shift+B).
- [ ] **Mic permission:** open the app URL, click the lock icon, and set Microphone to **Allow**. Choose the right input device (external or USB mic if you have one) in Chrome settings > Privacy and security > Site settings > Microphone.
- [ ] **AI mode decided.** With `ANTHROPIC_API_KEY` in `.env`, the top bar shows **Claude AI · live** and the VO can say "Claude structures it". Without a key the bar shows **Offline mode · built-in rules**: every line in this script still works (built-in rules for Tamil and Kannada), but change the 2:13 VO to "Saathi structures it" so the video matches the app.
- [ ] **Tamil and Kannada TTS voices:** go to macOS System Settings > Accessibility > Spoken Content > System voice > Manage Voices, and add the Tamil and Kannada voices (plus Hindi and Telugu for the tile tour). Restart Chrome afterwards. Check in the DevTools console: `speechSynthesis.getVoices().filter(v=>/ta|kn/i.test(v.lang)).map(v=>v.name+' '+v.lang)`. It must list both `ta-IN` and `kn-IN`. If one is missing, the voice note falls back to the wrong voice, so fix it before recording.
- [ ] **Speech recognition test:** do one Tamil test utterance and one Kannada test utterance and check that the transcripts look right.
- [ ] **Quiet room** for every take except the deliberate noisy one (B2, Q3, first attempt). Turn off the AC and fans. Phone on silent.
- [ ] **Browser zoom 90%** (Cmd+-), so the phone and the console both fit in 1080p without scrolling.
- [ ] **Reset demo state** before each take: clear the queue, alerts and the patient chat (use the app's reset control, or restart the container). The queue should start empty for Scenario A and contain only Lakshmamma for Scenario B.
- [ ] Turn on macOS Do Not Disturb. Close Slack, Mail and other notification sources. Hide the Dock.
- [ ] Use dummy data only: the names in this script, the phone number 98450 12345, and no real patient data.
- [ ] Have the GitHub repo public and its URL ready for the end card.
- [ ] Do a dry run of the full flow once, end to end, against a stopwatch.

## Recording tips

- **Tool:** **Screen Studio** (auto-zoom on clicks, smooth cursor) is best. **QuickTime** (File > New Screen Recording) also works: record the system audio separately or with a loopback device (for example BlackHole) so the TTS voice notes are captured cleanly.
- **Resolution:** 1920x1080, 30 fps. Export H.264 MP4 at 1080p.
- **Audio:** record the presenter VO separately in post, with a close mic. Duck the VO under the app's TTS whenever Saathi speaks. Normalise to about -14 LUFS.
- **Record scenarios as separate takes:** hook card, A, B1–B3, B4–B7, close. Do 2–3 takes each and keep the cleanest live one. Never composite a result from another take.
- **Captions:** burn in English captions for every Tamil and Kannada line, for the patient and for Saathi. Use the English meanings in the tables above, adjusted to what the app actually said. Use large, high-contrast captions in the bottom third so they don't cover the phone. Also upload an `.srt` to YouTube.
- **Zoom:** zoom 1.4–1.6x onto the phone for patient moments and onto the console for doctor moments. Return to the full view for each handoff, so viewers see that both are one live system.
- **Corner badge, whole video:** `Live voice · cuts trim wait time only`.
- **Pacing:** if you run over 2:50, cut in this order: (1) the VO line at 0:13–0:20, (2) B4 hover time, (3) the optional K11 take. Never cut inside a live spoken line; only trim waiting time.
- **YouTube:** upload as **Unlisted**. Title: "Saathi — voice-first OPD helper (India Runs on Voice, Round 2, Team Doing AI)". Put the GitHub link and a one-line "what's live vs next" in the description.
