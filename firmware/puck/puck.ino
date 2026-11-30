#include <WiFi.h>
#include <WebSocketsClient.h>
#include <driver/i2s.h>
#include <math.h>

// ===== CHANGE THESE =====
const char* WIFI_SSID   = "Pothur's M56";
const char* WIFI_PASS   = "12345678";
const char* SERVER_HOST = "10.168.68.102";   // your laptop IPv4 address
const uint16_t SERVER_PORT = 8000;
const char* SERVER_PATH = "/puck";

// ===== TUNING =====
#define MIC_SHIFT 14       // lower = louder mic (12), higher = quieter (14)
#define MIC_CHANNEL I2S_CHANNEL_FMT_ONLY_LEFT   // use ONLY_RIGHT if your test showed RIGHT
#define AMP_IDLE_MS 800     // amp switches off after this much silence

// ===== PINS =====
#define MIC_SCK  33
#define MIC_WS   25
#define MIC_SD   32
#define AMP_BCLK 26
#define AMP_LRC  27
#define AMP_DIN  14         // change to 14 only if your DIN wire is on GPIO14
#define AMP_SD   23         // amp shutdown pin: LOW = off, HIGH = on
#define BTN_PIN  4
#define LED_GREEN  18       // listening
#define LED_YELLOW 19       // processing / saved
#define LED_RED    17       // over limit / error

#define SAMPLE_RATE 16000
#define MIC_PORT I2S_NUM_0
#define AMP_PORT I2S_NUM_1
#define CHUNK 256
#define MAX_RECORD_MS 15000

WebSocketsClient ws;
int32_t micBuf[CHUNK];
int16_t pcmBuf[CHUNK];
bool connected = false;
bool recording = false;
bool ampOn = false;
unsigned long recStart = 0;
unsigned long ledUntil = 0;
unsigned long lastAudioMs = 0;

// ---------- LEDs ----------
void leds(bool g, bool y, bool r) {
  digitalWrite(LED_GREEN, g);
  digitalWrite(LED_YELLOW, y);
  digitalWrite(LED_RED, r);
}

// ---------- Microphone ----------
void setupMic() {
  i2s_config_t cfg = {
    .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
    .sample_rate = SAMPLE_RATE,
    .bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT,
    .channel_format = MIC_CHANNEL,
    .communication_format = I2S_COMM_FORMAT_STAND_I2S,
    .intr_alloc_flags = 0,
    .dma_buf_count = 8,
    .dma_buf_len = CHUNK,
    .use_apll = false
  };
  i2s_pin_config_t pins = {
    .bck_io_num = MIC_SCK, .ws_io_num = MIC_WS,
    .data_out_num = I2S_PIN_NO_CHANGE, .data_in_num = MIC_SD
  };
  i2s_driver_install(MIC_PORT, &cfg, 0, NULL);
  i2s_set_pin(MIC_PORT, &pins);
}

// ---------- Amplifier ----------
void setupAmp() {
  i2s_config_t cfg = {
    .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_TX),
    .sample_rate = SAMPLE_RATE,
    .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT,
    .channel_format = I2S_CHANNEL_FMT_RIGHT_LEFT,
    .communication_format = I2S_COMM_FORMAT_STAND_I2S,
    .intr_alloc_flags = 0,
    .dma_buf_count = 8,
    .dma_buf_len = 256,
    .use_apll = false,
    .tx_desc_auto_clear = true
  };
  i2s_pin_config_t pins = {
    .bck_io_num = AMP_BCLK, .ws_io_num = AMP_LRC,
    .data_out_num = AMP_DIN, .data_in_num = I2S_PIN_NO_CHANGE
  };
  i2s_driver_install(AMP_PORT, &cfg, 0, NULL);
  i2s_set_pin(AMP_PORT, &pins);
}

// Write a short stretch of silence to the amp (used to avoid pops)
void writeSilence(int ms) {
  static int16_t zeros[512];                 // 256 stereo frames of silence
  int total = SAMPLE_RATE * ms / 1000;
  while (total > 0) {
    int m = min(256, total);
    size_t w;
    i2s_write(AMP_PORT, zeros, m * 4, &w, portMAX_DELAY);
    total -= m;
  }
}

// Switch the amp on or off through its SD pin
void ampEnable(bool on) {
  if (on == ampOn) return;
  if (on) {
    digitalWrite(AMP_SD, HIGH);
    ampOn = true;
    writeSilence(15);                        // let it settle before any sound
  } else {
    writeSilence(15);                        // fade into silence, then mute
    digitalWrite(AMP_SD, LOW);
    ampOn = false;
  }
}

// Play mono 16-bit audio (each sample is copied to left and right)
void playMono(const int16_t* mono, size_t n) {
  ampEnable(true);
  static int16_t stereo[512];
  size_t i = 0;
  while (i < n) {
    size_t m = min((size_t)256, n - i);
    for (size_t k = 0; k < m; k++) {
      stereo[2 * k] = mono[i + k];
      stereo[2 * k + 1] = mono[i + k];
    }
    size_t written;
    i2s_write(AMP_PORT, stereo, m * 4, &written, portMAX_DELAY);
    i += m;
  }
  lastAudioMs = millis();
}

// Soft startup beep, so you know the speaker works
void beep() {
  int16_t tone[160];                         // 1 kHz sine wave
  for (int i = 0; i < 160; i++)
    tone[i] = (int16_t)(sinf(2.0f * PI * 1000.0f * i / SAMPLE_RATE) * 2500);
  for (int r = 0; r < 20; r++) playMono(tone, 160);
}

// ---------- Messages from the backend ----------
void onWsEvent(WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_CONNECTED:
      connected = true;
      Serial.println("Backend connected");
      leds(0, 0, 0);
      break;

    case WStype_DISCONNECTED:
      connected = false;
      recording = false;
      Serial.println("Backend disconnected");
      leds(0, 0, 1);
      break;

    case WStype_TEXT: {
      String msg = String((char*)payload);
      Serial.println("Status: " + msg);
      if (msg == "processing")    leds(0, 1, 0);
      else if (msg == "speaking") leds(0, 0, 0);
      else if (msg == "saved")  { leds(0, 1, 0); ledUntil = millis() + 1500; }
      else if (msg == "limit")  { leds(0, 0, 1); ledUntil = millis() + 3000; }
      else if (msg == "error")  { leds(0, 0, 1); ledUntil = millis() + 2000; }
      break;
    }

    case WStype_BIN:                         // reply audio: 16 kHz, 16-bit, mono
      playMono((const int16_t*)payload, length / 2);
      break;

    default: break;
  }
}

// ---------- Setup ----------
void setup() {
  pinMode(AMP_SD, OUTPUT);
  digitalWrite(AMP_SD, LOW);                 // amp muted from the very first moment

  Serial.begin(115200);
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  leds(1, 1, 1); delay(400); leds(0, 0, 0);  // LED self-test

  setupMic();
  setupAmp();
  beep();                                    // speaker self-test

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);                      // steadier power use, less buzz
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) { delay(400); Serial.print("."); }
  Serial.println("\nWiFi OK, IP: " + WiFi.localIP().toString());

  ws.begin(SERVER_HOST, SERVER_PORT, SERVER_PATH);
  ws.onEvent(onWsEvent);
  ws.setReconnectInterval(3000);
  ws.enableHeartbeat(15000, 3000, 2);
}

// ---------- Main loop ----------
void loop() {
  ws.loop();
  bool pressed = (digitalRead(BTN_PIN) == LOW);

  if (pressed && !recording && connected) {  // button pressed
    recording = true;
    recStart = millis();
    ws.sendTXT("start");
    leds(1, 0, 0);
    size_t d; i2s_read(MIC_PORT, micBuf, sizeof(micBuf), &d, 0);   // drop old audio
    Serial.println("Recording...");
  }

  if (recording) {
    size_t bytes = 0;
    i2s_read(MIC_PORT, micBuf, sizeof(micBuf), &bytes, portMAX_DELAY);
    int n = bytes / 4;
    for (int i = 0; i < n; i++) {
      int32_t v = micBuf[i] >> MIC_SHIFT;
      if (v > 32767) v = 32767;
      if (v < -32768) v = -32768;
      pcmBuf[i] = (int16_t)v;
    }
    ws.sendBIN((uint8_t*)pcmBuf, n * 2);

    if (!pressed || millis() - recStart > MAX_RECORD_MS) {         // button released
      recording = false;
      ws.sendTXT("end");
      leds(0, 1, 0);
      Serial.println("Sent end of speech");
    }
  } else if (ledUntil && millis() > ledUntil) {  // clear the result LED
    ledUntil = 0;
    leds(0, 0, 0);
  }

  // Mute the amp when nothing has played for a while (no idle hiss)
  if (ampOn && !recording && millis() - lastAudioMs > AMP_IDLE_MS) ampEnable(false);
}