"""Saathi local voice service: open models running on this computer, no cloud.

  Ears   speech -> text   Whisper large-v3-turbo (4-bit, Apple MLX)   POST /stt?lang=kn   body: audio (webm/ogg/wav)
  Voice  text -> speech   Meta MMS-TTS (one small model per language)  POST /tts?lang=kn   body: {"text": "..."}
  Health                                                              GET  /health

The Node app proxies /api/stt and /api/tts here. If this service is not running, Saathi falls
back to the browser's own speech, so nothing breaks.

Run:  voice/.venv/bin/python -m uvicorn server:app --app-dir voice --port 8000
"""

from __future__ import annotations

import io
import os
import re
import subprocess

import threading
import time

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import Response

STT_MODEL = os.environ.get("SAATHI_STT_MODEL", "mlx-community/whisper-large-v3-turbo-q4")
# MMS-TTS models per language. Only the ones already downloaded are used (no surprise downloads).
TTS_MODELS = {"kn": "facebook/mms-tts-kan", "ta": "facebook/mms-tts-tam", "te": "facebook/mms-tts-tel", "hi": "facebook/mms-tts-hin"}
LANGS = {"ta", "kn", "te", "hi", "en"}
MAX_AUDIO = 10 * 1024 * 1024
MAX_TEXT = 1500

# A short prompt written entirely in the patient's script keeps Whisper writing that script (with a
# Latin-letter prompt it often answers in Latin letters: "Fever bandide, my kai nobu"), and keeps
# English medical words in that script too (ಫೀವರ್, ಬಿಪಿ). Tested on the demo-script lines.
PROMPTS = {
    "kn": "ನಮಸ್ಕಾರ. ನನಗೆ ಜ್ವರ ಬಂದಿದೆ, ಮೈ ಕೈ ನೋವು. ಮೂರು ದಿನ ಆಯ್ತು. ಫೀವರ್, ಬಿಪಿ, ಶುಗರ್, ಟ್ಯಾಬ್ಲೆಟ್.",
    "ta": "வணக்கம். எனக்கு ரெண்டு நாளா காய்ச்சல், தலைவலி. மூணு நாள் ஆச்சு.",
    "te": "నమస్కారం. నాకు రెండు రోజులుగా జ్వరం, తలనొప్పి. ఫీవర్, బీపీ, షుగర్, టాబ్లెట్.",
    "hi": "नमस्ते। मुझे दो दिन से बुखार और सिर दर्द है। फीवर, बीपी, शुगर, टैबलेट।",
    "en": "Patient at an Indian hospital OPD: fever, BP, sugar, tablet, paracetamol.",
}
SCRIPT = {"kn": r"[\u0C80-\u0CFF]", "ta": r"[\u0B80-\u0BFF]", "te": r"[\u0C00-\u0C7F]", "hi": r"[\u0900-\u097F]"}


def _looping(text: str) -> bool:
    """Whisper's typical failure: the same word over and over ("ಮೂರ್, ಮೂರ್, ಮೂರ್ …")."""
    words = re.findall(r"\w+", text)
    if len(words) < 6:
        return False
    return max(words.count(w) for w in set(words)) / len(words) > 0.4


def _wrong_script(text: str, lang: str) -> bool:
    """Kannada/Tamil/Telugu/Hindi answer written in Latin letters: the rules can't read it."""
    if lang not in SCRIPT or not text:
        return False
    native = len(re.findall(SCRIPT[lang], text))
    latin = len(re.findall(r"[A-Za-z]", text))
    return native < latin

app = FastAPI(title="Saathi local voice")
_lock = threading.Lock()  # MLX and torch models are not shared safely across threads
_tts: dict[str, tuple] = {}


def _cached(repo: str) -> bool:
    """True if the model is already in the local Hugging Face cache (never download at request time)."""
    from huggingface_hub import try_to_load_from_cache

    return isinstance(try_to_load_from_cache(repo, "config.json"), str)


def _audio_format(raw: bytes) -> str | None:
    """Recognise real audio from its first bytes. Anything else (a playlist, a text file) is refused,
    so ffmpeg is never asked to follow links to local files or URLs."""
    if raw[:4] == b"\x1a\x45\xdf\xa3":
        return "matroska"  # webm (Chrome, Firefox MediaRecorder)
    if raw[:4] == b"OggS":
        return "ogg"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WAVE":
        return "wav"
    if raw[4:8] == b"ftyp":
        return "mp4"  # Safari MediaRecorder
    return None


def _to_wav16k(raw: bytes) -> np.ndarray:
    """Decode browser audio to 16 kHz mono float32. ffmpeg reads only stdin, only the detected format."""
    fmt = _audio_format(raw)
    if not fmt:
        raise HTTPException(415, "Unsupported audio format")
    try:
        out = subprocess.run(
            ["ffmpeg", "-nostdin", "-loglevel", "error", "-protocol_whitelist", "pipe", "-f", fmt, "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"],
            input=raw,
            capture_output=True,
            timeout=30,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(400, "Could not decode audio")
    if out.returncode != 0:
        print("[stt] ffmpeg:", out.stderr.decode(errors="replace")[:300])  # log only, never to the client
        raise HTTPException(400, "Could not decode audio")
    return np.frombuffer(out.stdout, dtype=np.float32)


@app.get("/health")
def health():
    return {
        "stt": STT_MODEL if _cached(STT_MODEL) else None,
        "tts": sorted(lang for lang, repo in TTS_MODELS.items() if _cached(repo)),
    }


@app.post("/stt")
async def stt(request: Request, lang: str = Query(...)):
    if lang not in LANGS:
        raise HTTPException(400, "Unsupported language")
    raw = await request.body()
    if not raw:
        return {"text": "", "ms": 0}
    if len(raw) > MAX_AUDIO:
        raise HTTPException(413, "Audio too long")
    audio = _to_wav16k(raw)
    if audio.size < 16000 * 0.3:  # under 0.3 s: nothing said
        return {"text": "", "ms": 0}
    import mlx_whisper

    t0 = time.time()

    def run(prompt):
        with _lock:
            r = mlx_whisper.transcribe(
                audio,
                path_or_hf_repo=STT_MODEL,
                language=lang,
                task="transcribe",
                initial_prompt=prompt,
                condition_on_previous_text=False,
                temperature=(0.0, 0.2, 0.4),
                compression_ratio_threshold=2.0,
                no_speech_threshold=0.6,
            )
        t = " ".join(s["text"].strip() for s in r.get("segments", []) if s.get("no_speech_prob", 0) < 0.6).strip()
        return "" if t and t in (prompt or "") else t  # an echo of the prompt is not the patient's words

    # Native-script prompt first; if that loops or comes out in Latin letters, try without a prompt.
    # Still bad -> return nothing, so Saathi asks the patient to say it again instead of guessing.
    tries = []
    for prompt in (PROMPTS.get(lang), None):
        text = run(prompt)
        tries.append(text)
        if text and not _looping(text) and not _wrong_script(text, lang):
            return {"text": text, "ms": int((time.time() - t0) * 1000)}
    print(f"[stt] {lang}: no usable transcript, asking to repeat. Tried: {tries}")
    return {"text": "", "ms": int((time.time() - t0) * 1000), "rejected": tries}


def _tts_model(lang: str):
    if lang not in _tts:
        from transformers import AutoTokenizer, VitsModel

        repo = TTS_MODELS[lang]
        _tts[lang] = (VitsModel.from_pretrained(repo).eval(), AutoTokenizer.from_pretrained(repo))
    return _tts[lang]


@app.post("/tts")
async def tts(request: Request, lang: str = Query(...)):
    if lang not in TTS_MODELS or not _cached(TTS_MODELS[lang]):
        raise HTTPException(404, f"No local voice for {lang}")
    body = await request.json()
    text = str(body.get("text", ""))[:MAX_TEXT].strip()
    if not text:
        raise HTTPException(400, "Empty text")
    import torch

    model, tok = _tts_model(lang)
    rate = model.config.sampling_rate
    gap = np.zeros(int(rate * 0.25), dtype=np.float32)
    parts = []
    # One sentence at a time: MMS is trained on short utterances and drifts on long ones.
    for sentence in [s.strip() for s in re.split(r"(?<=[.!?।:])\s+", text) if s.strip()]:
        inputs = tok(sentence, return_tensors="pt")
        if inputs["input_ids"].shape[-1] == 0:
            continue  # e.g. only Latin letters, which this language's model can't say
        with _lock, torch.no_grad():
            wave = model(**inputs).waveform[0].numpy().astype(np.float32)
        parts += [wave, gap]
    if not parts:
        raise HTTPException(422, "Nothing this voice can say")
    buf = io.BytesIO()
    sf.write(buf, np.concatenate(parts), rate, format="WAV", subtype="PCM_16")
    return Response(buf.getvalue(), media_type="audio/wav")
