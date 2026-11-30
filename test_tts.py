# voice.py
import asyncio
from gnani.tts import GnaniTTSClient

TTS_MODEL = "timbre-v3.0"
TTS_VOICE = "Shivani"   # must be a timbre-v3.0 voice

_client = GnaniTTSClient()   # reads GNANI_API_KEY from the environment

async def speak(text: str) -> bytes:
    # synthesize() blocks, so run it in a thread to keep the server responsive
    audio = await asyncio.to_thread(
        _client.synthesize, text, voice=TTS_VOICE, model=TTS_MODEL
    )
    print(f"[TTS] bytes={len(audio) if audio else 0}")
    return audio