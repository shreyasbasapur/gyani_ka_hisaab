# ज्ञानी ka Hisaab

A voice-based udhaar khata for kirana stores.
Shopkeepers hold a button on the counter hub and speak entries in Hindi, Kannada, or English mix.
The device logs the entry and speaks back the updated balance in under two seconds.

### What it does
- **Counter Hub:** ESP32 + INMP441 mic streams 16 kHz audio over Wi-Fi while the button is held.
- **LED Feedback:** Green listens, blue saves, amber warns of shop noise, and red flags credit limits.
- **Button Controls:** Tap while speaking to stop, double-press for today's total, or long-press to undo.
- **Voice Pipeline:** FastAPI backend with Prisma STT, Claude Haiku 5.5+, and Timbre TTS.
- **Smart Parsing:** Converts spoken numbers (*"teen sau chaalis"*) and dates (*kal*, *parso*) into clean entries.
- **Privacy & Limits:** SQLCipher encrypts all records, and reminders are QR opt-in only (max 2/day, never at night).

### Sample Voice Commands
- **Add credit:** *"Ramesh ka 340 udhaar"* or *"Ramesh ge 340 saala"*
- **Log payment:** *"Kal 200 diye the"*
- **Fix mistake:** *"Nahi, 250 diye the"*
- **Check balance:** *"Ramesh ka total?"*


