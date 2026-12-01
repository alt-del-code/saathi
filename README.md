# Saathi — speak once, skip the queue, leave with clarity

Saathi is a voice-first OPD helper for Indian government hospitals. It started at Hosur Government Hospital, where one of us waited two hours after a dog bite, in a border city where Tamil, Telugu, Kannada and Hindi speakers share one queue.

A patient sends **voice notes** in their own language. Saathi registers them, catches emergencies on the first sentence, issues an OPD token, interprets between doctor and patient, and sends the **doctor-approved care plan back as a voice note** plus a picture medicine card. The patient never has to type or read.

**Theme:** Healthcare access · **Team:** Doing AI (Billgill Immanuvel, Nithish Singh) · Scaler × Wispr Flow, *India Runs on Voice*, Round 2

---

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Google Chrome**.

First-time visitors get a short intro and a **▶ Guided demo**: both stories (Tamil dog bite → Casualty; Kannada fever patient → token → interpreter → approved voice care plan) play through the real app with sample voice lines and English captions. No microphone needed, works on phones too (Patient | Hospital tabs). Add `?skipintro` to the URL to go straight to the app (for recordings and tests).

**View as** (bar under the header) gives each person their own screen, and a link to it:

| View | URL | What it shows |
|---|---|---|
| 👥 Everyone | `/` | Patient phone and hospital side by side (the demo view) |
| 📱 Patient | `/?view=patient` | Only the phone: what the patient sees and hears |
| 🗂 Front desk | `/?view=desk` | The line per department: Call next, walk-ins, priority, no-shows, alerts |
| 🩺 Doctor | `/?view=doctor` | Room 4: summary, intake, questions, interpreter, care plan (section bar to jump between them) |
| 📊 Admin | `/?view=admin` | Volume, waits and no-shows by department (sample hospital data) |

When the next step belongs to someone else, a hint shows where the journey continues ("Next: the front desk calls her in → View as Front desk"). On phones the views become tabs.

- It starts with **no API key** in *Offline mode*: built-in rules for Tamil, Kannada, Telugu, Hindi and English. The full flow works.
- In offline mode, anything the doctor says that isn't in the built-in phrase list is translated **on the computer** by Chrome's built-in translator (Translator API). The language model downloads once when the patient taps their language; the console shows *On-device translation · ready*. Nothing the doctor says reaches the patient in English without a warning on the console.
- For free-form understanding and translation, add an Anthropic key and restart:

  ```bash
  cp .env.example .env    # then put your key in ANTHROPIC_API_KEY
  docker compose up --build
  ```

  The top bar switches from **Offline mode** to **Claude AI · live**.

Without Docker (Node 20+):

```bash
npm install
npm start          # http://localhost:3000
npm test           # checks on the demo-video lines, no key needed
npm run e2e        # with the app running: both demo scenarios + front desk in headless Chrome (40 checks)
```

### Browser and voice notes

- **Speech-to-text** uses the browser's Web Speech API, so use **Chrome**. Brave and Firefox don't provide it; there the app explains this and you can type, or tap **∿** to send a sample line.
- **Text-to-speech** uses the voices installed on the computer. On macOS add Tamil/Kannada/Telugu/Hindi voices in *System Settings → Accessibility → Spoken Content → System voice → Manage voices*. If a voice is missing, Saathi shows the reply as text and says so.
- **No microphone?** Tap **∿** under the phone (or the sample buttons on the console). Sample lines go through exactly the same pipeline as speech.

### Local open models (optional, no cloud)

Saathi can run its ears, voice and a small brain **on your own computer** with open-weight models. Everything is **off by default**: `docker compose up` and `npm start` behave exactly as above until you start these.

| Part | Open model | Size | What it replaces |
|---|---|---|---|
| 👂 Ears (speech → text) | Whisper large-v3-turbo, 4-bit (`mlx-community/whisper-large-v3-turbo-q4`) | 464 MB | Chrome's online speech recognition. Better with Kannada/Tamil speech mixed with English. |
| 🗣 Voice (text → speech) | Meta MMS-TTS (`facebook/mms-tts-kan`, `facebook/mms-tts-tam`) | ~150–290 MB each | Voices installed on the device, so Saathi speaks on any phone or laptop |
| 🧠 Brain (gap-filler) | Gemma 3 1B via Ollama (`gemma3:1b`) | ~0.8 GB | Used **only** when the built-in rules didn't understand an answer, or a doctor's sentence isn't in the phrasebook |

**Status: experimental.** Tested on 1 Dec 2026 with 9 demo-script lines recorded by macOS's Kannada and Tamil voices (`npm run test:local`):

- 🗣 **Voice (MMS): works** for Kannada and Tamil.
- 👂 **Ears (Whisper 4-bit): mixed.** Tamil was good (the dog bite was caught as an emergency; "fever, headache" was understood), but some Kannada lines came back empty and Saathi asked the patient to repeat. Answers took 2–15 s. Saathi never passes on repeated-word "hallucinations" or Kannada written in English letters; it asks again instead.
- 🧠 **Brain (gemma3:1b): not recommended.** It added nothing over the rules, and in testing it mistranslated medical speech, so it is **never used for translation**. A larger local model (or Claude) is needed for free-form understanding.
- For production-quality Indian-language speech, the plan is AI4Bharat IndicConformer / Bhashini (see the deck).

**Safety:** emergencies and care plans never go to the small model; they stay on the rules (or Claude). Answers the small model gives are always read back to the patient for a yes, and a phone number or age that fails the rule checks is thrown away. If the voice service stops, the browser's own speech takes over.

**Run it** (Apple Silicon Mac; needs Python 3.12, `ffmpeg`, [uv](https://docs.astral.sh/uv/) and [Ollama](https://ollama.com)):

```bash
# 1. Voice service: Whisper ears + MMS voice  (one-time setup, ~2 GB with packages)
uv venv --python 3.12 voice/.venv
uv pip install --python voice/.venv/bin/python mlx-whisper torch transformers fastapi uvicorn soundfile numpy
voice/.venv/bin/hf download mlx-community/whisper-large-v3-turbo-q4
voice/.venv/bin/hf download facebook/mms-tts-kan
voice/.venv/bin/hf download facebook/mms-tts-tam
voice/.venv/bin/python -m uvicorn server:app --app-dir voice --port 8000

# 2. Small local brain (optional, another terminal)
ollama pull gemma3:1b

# 3. Saathi with both (another terminal)
LOCAL_LLM_MODEL=gemma3:1b npm start
```

The top bar shows **Local open models · gemma3:1b** and, on hover, which local voices are running. With Docker, run the voice service and Ollama on the host and start with `VOICE_URL=http://host.docker.internal:8000 LOCAL_LLM_MODEL=gemma3:1b docker compose up`.

**Test it** (with steps 1–3 running):

```bash
sh test/make-test-audio.sh /tmp/saathi-audio     # records the demo lines with macOS's Kannada and Tamil voices
npm run test:local -- /tmp/saathi-audio          # speech -> Whisper -> Saathi, rules vs gemma3:1b, MMS voice, emergency safety
```

---

## What works in this prototype

One page: a **WhatsApp-style patient phone** (simulator) on the left, the **hospital console** on the right.

| # | Step | What happens |
|---|---|---|
| 1 | **Language** | One tap on a tile written in the patient's own script. After that, everything is voice. |
| 2 | **Consent + spoken intake** | Max 6 short questions, one at a time: name, age, phone, problem, since when, allergies. Numbers work as digits, Kannada/Tamil words or English words ("nine eight four…"). Code-mixed speech is fine. |
| 3 | **Read-back** | Phone number, problem + duration, and allergies are read back ("Fever for 3 days. Is that right?"). Unclear audio gets a polite "please say it again, closer to the phone"; after two tries the field is marked *check* for staff. |
| 4 | **Emergency check** | Every sentence is checked (dog/animal bite, chest pain, breathlessness, bleeding, stroke, poisoning, unconsciousness, accident/burn, the word *emergency*). Intake stops, the patient is sent to Casualty in their language, and the console shows a red alert with the original words. A false alarm beats a missed one, so the keyword check runs even when Claude is on. |
| 5 | **OPD token** | Department and room are picked from the complaint. A token card (large number, room, wait, QR) appears and is read aloud. |
| 6 | **Console** | Live queue, English summary for the doctor, every answer beside the patient's own words, low-confidence answers highlighted. **See now** or **Send for vitals first**. |
| 6a | **Front desk** | Queue per department (6 departments, 8 doctors, 30 seeded patients in 5 languages). **Call next**, **No-show**, **+ Walk-in**, and **★ Priority**: Saathi *suggests* priority for patients aged 60+ or pregnant, and staff decide. |
| 6b | **Queue voice updates** | When the desk moves the line, the Saathi patient hears "5 people before you" and "2 people before you" once each, then "your turn", in their language. |
| 6c | **Admin** | Patients, waiting, average wait (arrival → called in), longest wait and no-shows per department, plus Casualty count. |
| 7 | **Interpreter** | Doctor speaks English, the patient hears their language. The patient answers on the phone, the doctor reads English. The doctor also sees a back-translation of what the patient heard. |
| 8 | **Care plan** | Doctor dictates in English. It is structured into a medicine schedule, with an allergy cross-check. **Nothing reaches the patient until the doctor taps Approve.** |
| 9 | **Voice care plan** | The patient gets a voice note in their language and a picture card (morning/afternoon/night, before/after food, days). Medicine timings come from fixed templates, never paraphrased. |
| 10 | **Questions** | The patient can ask by voice. Answers come only from the approved plan; anything else gets "I'll ask your doctor" and is **logged for the doctor** (❓ badge on the queue, English beside the original). |
| 11 | **Hear it again** | Under every doctor message: **🐢 Slower** replays it slowly; **💬 Simpler** re-says it in simpler words (needs Claude). |
| 12 | **Warning signs** | Warning signs the doctor dictates ("if the fever goes above 102, come immediately") plus a fixed safety line from a template appear on the card and in the voice note. The AI never adds its own. |
| 13 | **Reach a human / delete my data** | 🙋 on the phone alerts the console and tells the patient where the help desk is. Saying **"delete"** (ಡಿಲೀಟ್, டெலீட், డిలీట్, डिलीट) erases the patient from this console and confirms in their language (DPDP right to erasure). |

### Not in the prototype yet (Round 3 / pilot)

Real WhatsApp Business number; Sarvam AI / Bhashini speech models (22 languages, noisy wards, automatic language detection); medicine reminders; front-desk mode for registering patients without phones by voice; ABHA / HMIS integration; a gender question and optional ABHA number in intake (the prototype asks about allergies instead); a database (everything lives in the browser tab today).

---

## How it is built

```
Browser (Chrome)                          Node.js server (no framework)
┌───────────────────────────────┐         ┌─────────────────────────────────────┐
│ Web Speech API  ── speech-to-text ──▶   │ POST /api/intake    understand 1 answer
│ (ta/kn/te/hi/en-IN)            │  JSON   │ POST /api/summary   doctor note + dept
│ speechSynthesis ◀─ voice notes ─│ ◀────▶ │ POST /api/translate interpreter
│ Patient phone + hospital console│         │ POST /api/careplan  dictation → schedule
└───────────────────────────────┘         │ POST /api/ask       grounded Q&A
                                          │   ├─ Claude (claude-opus-5-5, structured JSON)
                                          │   └─ demo rules (server/rules.js) if no key / on error
                                          └─────────────────────────────────────┘
```

| File | What it does |
|---|---|
| `server/index.js` | Static files + JSON API, body limits, per-client rate limit, no secrets needed |
| `server/client-key.js` | Rate-limit key per client (IPv4 address or IPv6 /64) |
| `server/ai.js` | One function per task. Claude with JSON-schema structured output and server-side refusal fallback; any failure falls back to rules |
| `server/rules.js` | Demo brain: multilingual emergency keywords, yes/no, numbers in 5 scripts, symptoms → department, dictation parser, patient-language care-plan templates, phrasebook interpreter |
| `public/js/app.js` | Conversation state machine, phone UI, console, interpreter, care plan |
| `public/js/seed.js` | Sample hospital: 6 departments, 8 doctors, 30 patients in 5 languages |
| `public/js/tour.js` | ▶ Guided demo: plays both stories through the real app with captions |
| `public/js/i18n.js` | Every patient-facing sentence in Tamil, Kannada, Telugu, Hindi and English |
| `public/js/speech.js` | Speech-to-text and text-to-speech wrappers |
| `test/rules.test.js` | Unit checks on the exact demo lines (`npm test`) |
| `voice/server.py` | Optional local voice service: Whisper (ears) and MMS-TTS (voice) on this computer |
| `test/local-models.mjs` | Local-model checks (`npm run test:local`); `test/make-test-audio.sh` records the test lines |
| `test/e2e.mjs` | Both stories, every view and the guided demo in headless Chrome (`npm run e2e`) |
| `docs/` | Pitch deck (text + `Saathi-pitch-deck.pdf`) and demo video script |

### Environment variables

| Variable | Default | |
|---|---|---|
| `ANTHROPIC_API_KEY` | *(empty)* | Optional. Empty means offline mode (built-in rules). |
| `CLAUDE_MODEL` | `claude-opus-5-5` | |
| `CLAUDE_EFFORT` | `low` | Kept low so voice turns stay quick |
| `PORT` | `3000` | |
| `LOCAL_LLM_MODEL` | *(empty)* | Optional small Ollama model (e.g. `gemma3:1b`) that fills gaps the rules miss. Empty = off. |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama runs |
| `VOICE_URL` | `http://127.0.0.1:8000` | Local voice service (`voice/server.py`). Not running = browser speech. |
| `RATE_LIMIT_PER_MIN` | `120` | API calls per client per minute (protects a deployed key) |

### Safety choices

- The doctor approves every care plan before the patient sees or hears it.
- Medicine timings, food instructions and days are rendered from fixed templates in each language, not free text.
- Critical answers are read back and confirmed; low-confidence answers are flagged for staff.
- The emergency check is biased towards false alarms and runs in both modes.
- The patient's own words are always shown next to the English, so staff can check.

This is a prototype for a hackathon. It is not a medical device and stores nothing: all patient data lives in the browser tab and disappears on reload.
