// Thin wrappers around the browser's Web Speech API (speech-to-text and text-to-speech).
// Chrome sends audio to its speech service; Brave and Firefox do not support recognition,
// so callers get a clear error and the UI offers typing or sample lines instead.

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// Local open models (voice/server.py via /api/stt, /api/tts): Whisper ears, MMS voice.
// When present they replace the browser's speech; when absent, nothing changes.
export const local = { stt: false, tts: [] };
export async function initLocalVoice() {
  try {
    const v = await fetch("/api/voice").then((r) => r.json());
    local.stt = Boolean(v.stt) && "MediaRecorder" in window && Boolean(navigator.mediaDevices?.getUserMedia);
    local.tts = Array.isArray(v.tts) ? v.tts : [];
  } catch {
    /* no local service: browser speech */
  }
  return local;
}

export const canListen = Boolean(Recognition) || ("MediaRecorder" in window && Boolean(navigator.mediaDevices?.getUserMedia));
export const canSpeak = "speechSynthesis" in window;
export const isBrave = Boolean(navigator.brave);

let active = null;

/**
 * Listen once. Resolves with the final transcript ("" if nothing was heard).
 * opts: { lang: "kn-IN", continuous: false, onInterim(text) }
 * Call stopListening() to finish early (tap-to-stop).
 */
export function listen({ lang, continuous = false, onInterim } = {}) {
  if (local.stt) return listenLocal({ lang, continuous, onInterim });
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

// ---------- Local ears: record, then Whisper on this computer ----------
let recorder = null;

async function listenLocal({ lang, continuous, onInterim }) {
  stopListening();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  } catch (err) {
    throw Object.assign(new Error(err.name), { code: err.name === "NotAllowedError" ? "not-allowed" : "audio-capture" });
  }
  const chunks = [];
  const rec = new MediaRecorder(stream);
  recorder = rec;
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  // Stop by itself after a pause once the person has spoken (tap-to-stop also works).
  // Dictation (continuous) only stops on tap, or after 90 s.
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  ctx.createMediaStreamSource(stream).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const started = Date.now();
  let lastLoud = 0;
  let spoke = false;
  const tick = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    const rms = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length);
    const t = Date.now();
    if (rms > 0.02) {
      lastLoud = t;
      spoke = true;
    }
    onInterim?.(spoke ? "🎙 Listening… (on this computer)" : "🎙 Speak now…");
    const quiet = spoke && t - lastLoud > 1400;
    const tooLong = t - started > (continuous ? 90_000 : 20_000);
    const nothing = !spoke && t - started > 8000;
    if ((!continuous && (quiet || nothing)) || tooLong) stopListening();
  }, 100);

  const audio = await new Promise((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    rec.start(250);
  });
  clearInterval(tick);
  stream.getTracks().forEach((tr) => tr.stop());
  ctx.close();
  if (recorder === rec) recorder = null;
  if (!spoke || audio.size < 2000) return "";
  onInterim?.("✍️ Writing down what you said…");
  const res = await fetch(`/api/stt?lang=${encodeURIComponent(lang.split("-")[0])}`, { method: "POST", headers: { "Content-Type": audio.type }, body: audio });
  if (!res.ok) throw Object.assign(new Error("local-stt"), { code: "network" });
  return String((await res.json()).text || "").trim();
}

export function stopListening() {
  if (recorder && recorder.state !== "inactive") {
    try {
      recorder.stop();
    } catch {
      /* already stopped */
    }
  }
  if (active) {
    try {
      active.stop();
    } catch {
      /* already stopped */
    }
  }
}

export const isListening = () => Boolean(active || recorder);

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
// ---------- Local voice: MMS on this computer ----------
let playing = null;

async function speakLocal(text, lang, rate, mine) {
  const res = await fetch(`/api/tts?lang=${lang}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
  if (!res.ok) throw new Error(`tts ${res.status}`);
  const url = URL.createObjectURL(await res.blob());
  if (mine !== generation) return URL.revokeObjectURL(url), { spoken: false, reason: "interrupted" };
  const audio = new Audio(url);
  audio.playbackRate = Math.max(0.6, rate / 0.92); // "Slower" = 0.68 -> about 0.74x
  playing = audio;
  await new Promise((resolve) => {
    audio.onended = audio.onerror = audio.onpause = resolve;
    audio.play().catch(resolve);
  });
  if (playing === audio) playing = null;
  URL.revokeObjectURL(url);
  return { spoken: mine === generation, voice: "local" };
}

export async function speak(text, bcp47, { rate = 0.92 } = {}) {
  if (!text) return { spoken: false };
  const lang = bcp47.split("-")[0];
  if (local.tts.includes(lang)) {
    const mine = ++generation;
    if (canSpeak) speechSynthesis.cancel();
    try {
      return await speakLocal(text, lang, rate, mine);
    } catch {
      /* local voice failed: fall through to the browser's voice */
    }
  }
  if (!canSpeak) return { spoken: false };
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
  if (playing) playing.pause();
  if (canSpeak) speechSynthesis.cancel();
}
