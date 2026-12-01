// Thin wrappers around the browser's Web Speech API (speech-to-text and text-to-speech).
// Chrome sends audio to its speech service; Brave and Firefox do not support recognition,
// so callers get a clear error and the UI offers typing or sample lines instead.

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export const canListen = Boolean(Recognition);
export const canSpeak = "speechSynthesis" in window;
export const isBrave = Boolean(navigator.brave);

let active = null;

/**
 * Listen once. Resolves with the final transcript ("" if nothing was heard).
 * opts: { lang: "kn-IN", continuous: false, onInterim(text) }
 * Call stopListening() to finish early (tap-to-stop).
 */
export function listen({ lang, continuous = false, onInterim } = {}) {
  if (!Recognition) return Promise.reject(Object.assign(new Error("unsupported"), { code: "unsupported" }));
  stopListening();
  return new Promise((resolve, reject) => {
    const rec = new Recognition();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = continuous;
    rec.maxAlternatives = 1;
    // Chrome returns English dictation without punctuation; join finished phrases with ". "
    // in continuous mode so each pause becomes a sentence boundary.
    const joiner = continuous ? ". " : " ";
    let finalText = "";
    let interimText = "";
    let failed = null;

    rec.onresult = (e) => {
      interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += (finalText ? joiner : "") + r[0].transcript.trim();
        else interimText += r[0].transcript;
      }
      onInterim?.(`${finalText}${interimText ? (finalText ? joiner : "") + interimText : ""}`.trim());
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return; // treat as silence
      failed = Object.assign(new Error(e.error), { code: e.error });
    };
    rec.onend = () => {
      // Only clear the shared handle if it is still ours: a newer recognizer may have started.
      if (active === rec) active = null;
      if (failed) reject(failed);
      else resolve(`${finalText}${interimText ? (finalText ? joiner : "") + interimText : ""}`.trim());
    };
    active = rec;
    try {
      rec.start();
    } catch (err) {
      if (active === rec) active = null;
      reject(err);
    }
  });
}

export function stopListening() {
  if (active) {
    try {
      active.stop();
    } catch {
      /* already stopped */
    }
  }
}

export const isListening = () => Boolean(active);

// ---------- Text to speech ----------
let voices = [];
function loadVoices() {
  voices = canSpeak ? speechSynthesis.getVoices() : [];
}
if (canSpeak) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

export function voiceFor(bcp47) {
  const base = bcp47.split("-")[0];
  const matches = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(base));
  return (
    matches.find((v) => v.lang.replace("_", "-") === bcp47 && /google/i.test(v.name)) ||
    matches.find((v) => v.lang.replace("_", "-") === bcp47) ||
    matches[0] ||
    null
  );
}

let generation = 0; // bumps on every new speak() or stopSpeaking(), cancelling older chains

function speakChunk(text, bcp47, voice, rate) {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = bcp47;
    if (voice) u.voice = voice;
    u.rate = rate;
    // Chrome sometimes never fires onend; cap the wait generously for this one sentence.
    const cap = setTimeout(() => resolve(false), 4000 + text.length * 160);
    u.onend = () => {
      clearTimeout(cap);
      resolve(true);
    };
    u.onerror = () => {
      clearTimeout(cap);
      resolve(false);
    };
    speechSynthesis.speak(u);
  });
}

/**
 * Speak text sentence by sentence (Chrome's online voices stop after ~15 s of one utterance).
 * Resolves when finished; resolves { spoken: false, reason: "no-voice" } if no voice is installed.
 */
export async function speak(text, bcp47, { rate = 0.92 } = {}) {
  if (!canSpeak || !text) return { spoken: false };
  const voice = voiceFor(bcp47);
  if (!voice && !bcp47.startsWith("en")) return { spoken: false, reason: "no-voice" };
  const mine = ++generation;
  speechSynthesis.cancel();
  const chunks = String(text)
    .split(/(?<=[.!?।:])\s+/)
    .map((c) => c.trim())
    .filter(Boolean);
  for (const chunk of chunks) {
    if (mine !== generation) return { spoken: false, reason: "interrupted" };
    await speakChunk(chunk, bcp47, voice, rate); // a little slower: many listeners are elderly
  }
  return { spoken: true };
}

export function stopSpeaking() {
  generation++;
  if (canSpeak) speechSynthesis.cancel();
}
