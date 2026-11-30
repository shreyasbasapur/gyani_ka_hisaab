import os
import json
import time
import wave
import asyncio
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from pydantic import BaseModel

from ledger import Ledger
from dialogue import Dialogue, DISCLOSURE
from voice import SttSession, synthesize, to_roman
from laptop_audio import LaptopPlayer

AUDIO_OUT = os.getenv("AUDIO_OUT", "laptop").lower()     # laptop, puck or both
DEBUG_AUDIO = os.getenv("DEBUG_AUDIO", "1") == "1"

app = FastAPI(title="Voice Khata")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

ledger = Ledger()
bot = Dialogue(ledger)
ui_clients = set()
puck_ws = None                      # the currently connected puck (if any)


class Say(BaseModel):
    text: str


# ---------- helpers ----------
async def broadcast(msg: dict):
    for ws in list(ui_clients):
        try:
            await ws.send_text(json.dumps(msg, default=str))
        except Exception:
            ui_clients.discard(ws)


async def process_text(text: str):
    await broadcast({"type": "transcript", "text": text})
    reply, status, events = bot.handle(text)
    for e in events:
        await broadcast(e)
    await broadcast({"type": "reply", "text": reply, "status": status})
    await broadcast({"type": "ledger", "data": ledger.snapshot()})
    return reply, status


def save_wav(path, pcm):
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(bytes(pcm))


async def speak(ws, text, t0=None):
    """Speaks text on the laptop speaker, the puck speaker, or both (AUDIO_OUT)."""
    to_laptop = AUDIO_OUT in ("laptop", "both")
    to_puck = AUDIO_OUT in ("puck", "both") and ws is not None
    player = LaptopPlayer() if to_laptop else None
    pcm = bytearray()
    first = True
    try:
        if player:
            await asyncio.to_thread(player.open)
        async for chunk in synthesize(text):
            if first and t0 is not None:
                print(f"First audio {time.time() - t0:.2f}s after button release")
            first = False
            pcm.extend(chunk)
            if player:
                await asyncio.to_thread(player.write, chunk)
            if to_puck:
                await ws.send_bytes(chunk)
    except Exception as e:
        print("TTS or speaker error:", e)
    finally:
        if player:
            try:
                await asyncio.to_thread(player.close)
            except Exception as e:
                print("Speaker close error:", e)
    if DEBUG_AUDIO and pcm:
        save_wav("last_sent.wav", pcm)


# ---------- startup ----------
@app.on_event("startup")
async def warm_up():
    print("Routes:", [getattr(r, "path", "") for r in app.routes])
    print("Audio output:", AUDIO_OUT)
    try:
        async for _ in synthesize(DISCLOSURE):      # prepares the disclosure audio
            pass
        print("Disclosure audio ready")
    except Exception as e:
        print("Warm-up failed (check TTS_VOICE in .env):", e)


# ---------- typed test doors ----------
@app.post("/say")                   # type a sentence, get the reply as text
async def say(body: Say):
    reply, status = await process_text(body.text)
    return {"reply": reply, "status": status}


@app.post("/say_to_puck")           # type a sentence, hear the reply (on the AUDIO_OUT speaker)
async def say_to_puck(body: Say):
    reply, status = await process_text(body.text)
    if puck_ws is not None:
        await puck_ws.send_text("speaking")
    await speak(puck_ws, reply)
    if puck_ws is not None and status in ("saved", "limit", "error"):
        await puck_ws.send_text(status)
    return {"reply": reply, "status": status, "puck": "connected" if puck_ws else "not connected"}


@app.get("/ledger")
async def get_ledger():
    return ledger.snapshot()


@app.post("/reset")                 # clears the demo data
async def reset():
    ledger.reset()
    bot.pending = None
    bot.first_turn = True
    return {"ok": True}


# ---------- dashboard (your friend's frontend) ----------
@app.websocket("/ui")
async def ui(ws: WebSocket):
    await ws.accept()
    ui_clients.add(ws)
    try:
        await ws.send_text(json.dumps({"type": "ledger", "data": ledger.snapshot()}, default=str))
        while True:
            await ws.receive_text()
    except Exception:
        ui_clients.discard(ws)


# ---------- the ESP32 puck ----------
@app.websocket("/puck")
async def puck(ws: WebSocket):
    global puck_ws
    await ws.accept()
    puck_ws = ws
    print("Puck connected")
    bot.first_turn = True
    stt = None
    try:
        while True:
            m = await ws.receive()
            if m.get("type") == "websocket.disconnect":
                break

            if m.get("text") == "hello":                     # first press: AI disclosure
                bot.first_turn = False
                await ws.send_text("speaking")
                await speak(ws, DISCLOSURE)
                await ws.send_text("ready")

            elif m.get("text") == "start":
                if stt:
                    await stt.abort()
                stt = SttSession(keywords=[n.title() for n in bot.known()])
                await stt.start()
                await broadcast({"type": "status", "state": "listening"})

            elif m.get("bytes") is not None and stt:
                await stt.feed(m["bytes"])

            elif m.get("text") == "end" and stt:
                t0 = time.time()
                await ws.send_text("processing")
                await broadcast({"type": "status", "state": "processing"})
                raw = await stt.finish()
                rms, peak, stt = stt.rms(), stt.peak, None
                text = to_roman(raw)
                print(f"STT {time.time() - t0:.2f}s | peak {peak} | rms {rms} | raw={raw!r} -> {text!r}")

                if not text:
                    msg = "ठीक से सुनाई नहीं दिया, कृपया दोबारा बोलें।"
                    if bot.first_turn:
                        msg = DISCLOSURE + " " + msg
                        bot.first_turn = False
                    await ws.send_text("speaking")
                    await speak(ws, msg)
                    await ws.send_text("error")
                    continue

                reply, status = await process_text(text)
                await ws.send_text("speaking")
                await speak(ws, reply, t0)
                if status in ("saved", "limit", "error"):
                    await ws.send_text(status)
    except Exception as e:
        print("Puck error:", e)
    finally:
        if puck_ws is ws:
            puck_ws = None
        if stt:
            await stt.abort()
        print("Puck disconnected")
# ---------- the website (must stay at the very end of the file) ----------
class SPAFiles(StaticFiles):
    """Serves the built frontend. Unknown page paths fall back to index.html."""
    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as ex:
            if ex.status_code == 404:
                return await super().get_response("index.html", scope)
            raise


FALLBACK_HTML = """<!doctype html><html><head><meta charset="utf-8"><title>Voice Khata</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem}
#note{background:#fff3cd;padding:.6rem;border-radius:6px;display:none}
input{width:70%;padding:.5rem}button{padding:.5rem 1rem}pre{background:#f4f4f4;padding:1rem;overflow:auto}</style>
</head><body><h1>Voice Khata</h1><div id="note"></div>
<p>Type an entry, for example: <i>Suresh ka 200 udhaar</i></p>
<input id="t" placeholder="Ramesh Sharma ka 340 udhaar"><button onclick="send()">Send</button>
<p id="reply"></p><h3>Ledger</h3><pre id="ledger"></pre>
<script>
async function load(){
  const h=await (await fetch('/health')).json();
  if(!h.gnani_key_set){const n=document.getElementById('note');n.style.display='block';
    n.textContent='Gnani API key not set. Typed entries work, voice is turned off.';}
  document.getElementById('ledger').textContent=JSON.stringify(await (await fetch('/ledger')).json(),null,2);
}
async function send(){
  const t=document.getElementById('t').value;if(!t)return;
  const r=await (await fetch('/say',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t})})).json();
  document.getElementById('reply').textContent=r.reply;load();
}
load();
</script></body></html>"""

if os.path.exists(os.path.join("frontend_dist", "index.html")):
    app.mount("/", SPAFiles(directory="frontend_dist", html=True), name="frontend")
else:
    @app.get("/", response_class=HTMLResponse)
    async def home():
        return FALLBACK_HTML