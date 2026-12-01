# Saathi — Pitch Deck (Round 2, "India Runs on Voice")

> This is the text of `docs/Saathi-pitch-deck.pdf`, slide by slide (12 slides, 16:9). Every point is real text in the PDF.
> Sources for the numbers: published hospital studies, Census 2011, and the hospital figures we collected (see the README).

---

## Slide 1 — Saathi

- **Speak once. Skip the queue. Leave with clarity.**
- A voice-first OPD companion for government hospitals across India, in every patient's own language.
- India Runs on Voice · Healthcare access.
- Team **Doing AI**: Billgill Immanuvel · Nithish Singh.
- Visual: the working prototype (patient phone with OPD token card, hospital queue).

---

## Slide 2 — Why we built this: A dog bite. Two hours in the queue.

- Our founder was bitten by a dog and waited about 2 hours at Hosur Government Hospital. A rabies risk, and nothing at the counter noticed.
- **Queue 1 · The OPD card line:** hours just to get registered.
- **Queue 2 · The doctor line:** then a few minutes, often in a language the patient does not share.
- **After · The prescription:** written in English. Nothing spoken back.
- Same story at St. John's Hospital, Bengaluru, where the OPD sees about 1,850 patients a day.

---

## Slide 3 — The problem: Hours of waiting. Minutes of care.

- **98–260 min** waiting for a 6–13 minute consultation in Indian government hospitals.
- **~45 min** average for the registration queue alone. It can reach 3 hours.
- **1.8%** of outpatients fully understood their prescription (Delhi study).
- Sources: published hospital studies.

---

## Slide 4 — Why today's fixes miss them: QR registration works, if you can read.

- **30–40%** use the QR fast track at KC General, Bengaluru. It needs reading, typing and an app. Staff say older patients find it hard.
- Hosur Taluk mother tongue (Census 2011): **Tamil 42%, Telugu 32%, Kannada 17%**.
- Doctor and patient often do not share a first language.

---

## Slide 5 — First principles: Start from what every patient already has.

- **A voice:** even if they cannot read or type.
- **A mother tongue:** Tamil, Telugu, Kannada, Hindi, English, often mixed.
- **WhatsApp voice notes:** the habit is already there.
- So the product must work **by speaking**, **in their language**, **on the phone they use**, with **the doctor in control**.

---

## Slide 6 — The solution: One voice companion for the whole OPD visit.

1. **Speak in your language:** one tap on a language tile, then only voice.
2. **Six spoken questions:** every answer checked for emergency signs.
3. **OPD token on the phone:** department, room, wait. Read aloud.
4. **Interpreter with the doctor:** two-way voice, with back-translation.
5. **Voice care plan:** doctor-approved, with a picture medicine card.

---

## Slide 7 — Product, patient side: A phone they already know.

- **Talk, don't type.** Tap the mic and speak, like a WhatsApp voice note.
- **Token card, read aloud.** Token number, department, room and wait.
- **Picture medicine card.** Morning, afternoon, night icons, before or after food.
- Visual: prototype screenshot of the patient phone with the OPD token card and the spoken token message in Kannada.

---

## Slide 8 — Product, hospital side: Doctor reads English. Patient hears their language.

- **Live queue** with an English summary and the patient's own words.
- **Tap-to-talk interpreter** in both directions.
- **Care plan by voice.** Doctor dictates, reviews, taps Approve.
- Visual: prototype screenshot of the hospital console (queue, doctor summary, visit timeline, interpreter).

---

## Slide 9 — Safety by design: AI assists. The doctor decides.

- **Doctor approves:** nothing medical reaches the patient before Approve.
- **Read-back:** "You said fever for 3 days. Is that right?"
- **Emergency first:** dog bite or chest pain: sent to Casualty on the first sentence.
- **Own words shown:** patient's original words beside the English summary.
- We prefer a false alarm over a missed emergency.

---

## Slide 10 — Why it works for Bharat: Built for the Bharat digital fixes miss.

- Code-mixed speech · WhatsApp-first users · Elderly patients · Low-literacy patients · Crowded government OPDs · Next: 22 Indian languages.
- Bengaluru speaks 107 languages; Kannada is the mother tongue of only about 45%.
- **~3,600** OPD visits a day at our first 2 hospitals (St. John's ~1,850 and one Tamil Nadu government medical college hospital ~1,750; approx.).
- **~11 lakh** visits a year at those 2 hospitals (approx., at about 300 OPD days).
- **~1.5 crore visits a year** — illustrative: 50 multilingual hospitals in the Bengaluru–Hosur–Krishnagiri belt at 1,000 visits a day.

---

## Slide 11 — What it depends on, and cost: Cheap to run. Safe if a provider fails.

- **Today: browser speech + Claude API.** Built-in demo mode works with no API key: keyword emergency checks, scripted questions in 5 languages.
- **Next: Sarvam AI / Bhashini + WhatsApp Business API.** Indian speech for noisy wards. Each provider sits behind a swappable interface.
- **Cost per visit (approx.): Rs 8–10** pilot target, down from about Rs 30 in the prototype. Free for patients.
- If costs rise: prompt caching, cheaper model for routine steps, Bhashini as a government option, and the normal counter keeps running alongside.

---

## Slide 12 — Launch plan and our ask: One department. Four weeks. Then Bharat.

- **Pilot:** one OPD department at Hosur GH or St. John's, beside the existing counter. Baseline week, then compare after 4 weeks. Then department by department.
- **Success targets:** voice note to token in under 2 min · every emergency to Casualty within 60 s · arrival-to-consultation time halved · 80% explain back medicine timing (vs ~40%).
- **Ask:** one hospital department and a few willing doctors.
- **Speak once. Skip the queue. Leave with clarity.**
- Code: https://github.com/alt-del-code/saathi
