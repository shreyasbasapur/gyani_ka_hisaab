import math
import struct
from laptop_audio import LaptopPlayer

p = LaptopPlayer()
p.open()
tone = b"".join(struct.pack("<h", int(9000 * math.sin(2 * math.pi * 440 * i / 16000)))
                for i in range(16000 * 2))          # 2 seconds of 440 Hz
for i in range(0, len(tone), 2048):
    p.write(tone[i:i + 2048])
p.close()
print("Done")