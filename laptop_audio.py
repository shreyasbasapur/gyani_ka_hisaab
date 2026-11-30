import io
import wave

try:
    import sounddevice as sd
except Exception:
    sd = None
try:
    import winsound
except ImportError:
    winsound = None

RATE = 16000
print("Laptop audio engine:", "sounddevice" if sd else ("winsound" if winsound else "NONE"))


def _wav_bytes(pcm: bytes) -> bytes:
    bio = io.BytesIO()
    with wave.open(bio, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm)
    return bio.getvalue()


class LaptopPlayer:
    """Plays 16 kHz, 16-bit, mono PCM on the laptop speaker."""

    def __init__(self):
        self.stream = None
        self.buf = bytearray()

    def open(self):
        self.buf = bytearray()
        if sd:
            self.stream = sd.RawOutputStream(samplerate=RATE, channels=1, dtype="int16")
            self.stream.start()

    def write(self, chunk: bytes):
        if self.stream:
            self.stream.write(bytes(chunk))       # waits until the speaker has room
        else:
            self.buf.extend(chunk)                # winsound plays everything at the end

    def close(self):
        if self.stream:
            self.stream.stop()                    # lets the last sound finish
            self.stream.close()
            self.stream = None
        elif self.buf and winsound:
            winsound.PlaySound(_wav_bytes(bytes(self.buf)), winsound.SND_MEMORY)
            self.buf = bytearray()