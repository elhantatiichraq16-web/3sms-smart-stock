/*
 * Smart Stock & Storage Monitoring System
 * Firmware ESP32 — Module IoT
 * Capteurs : DHT22 (temp/hum) + BMP280 (pression)
 * Alertes  : LED rouge + Buzzer
 * Comms    : HTTP POST vers n8n
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <Adafruit_BMP280.h>

// ── WiFi ──────────────────────────────────────────────────────────────
const char* WIFI_SSID     = "VOTRE_SSID";
const char* WIFI_PASSWORD = "VOTRE_MOT_DE_PASSE";

// ── n8n Webhook ───────────────────────────────────────────────────────
const char* N8N_WEBHOOK_URL = "http://VOTRE_N8N_HOST:5678/webhook/iot-sensor";

// ── Pins ──────────────────────────────────────────────────────────────
#define DHT_PIN       4
#define DHT_TYPE      DHT22
#define LED_PIN       2
#define BUZZER_PIN    15
#define RESET_BTN_PIN 18

// ── Seuils ────────────────────────────────────────────────────────────
const float TEMP_MIN  = 15.0;
const float TEMP_MAX  = 25.0;
const float HUM_MIN   = 30.0;
const float HUM_MAX   = 60.0;

// ── Intervalle lecture (ms) ───────────────────────────────────────────
const unsigned long READ_INTERVAL = 10000;  // 10 secondes

DHT            dht(DHT_PIN, DHT_TYPE);
Adafruit_BMP280 bmp;
unsigned long  lastRead = 0;
bool           alarmActive = false;

// ─────────────────────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN,       OUTPUT);
  pinMode(BUZZER_PIN,    OUTPUT);
  pinMode(RESET_BTN_PIN, INPUT_PULLUP);

  dht.begin();
  if (!bmp.begin(0x76)) {
    Serial.println("[ERREUR] BMP280 non détecté !");
  }

  connectWiFi();
  Serial.println("[OK] Système démarré");
}

// ─────────────────────────────────────────────────────────────────────
void loop() {
  // Bouton reset alarme
  if (digitalRead(RESET_BTN_PIN) == LOW) {
    resetAlarm();
    delay(300);
  }

  // Lecture périodique
  if (millis() - lastRead >= READ_INTERVAL) {
    lastRead = millis();
    readAndProcess();
  }
}

// ─────────────────────────────────────────────────────────────────────
void readAndProcess() {
  float temp     = dht.readTemperature();
  float humidity = dht.readHumidity();
  float pressure = bmp.readPressure() / 100.0F;  // hPa

  if (isnan(temp) || isnan(humidity)) {
    Serial.println("[ERREUR] Lecture DHT22 échouée");
    return;
  }

  Serial.printf("[MESURE] Temp: %.1f°C | Hum: %.1f%% | Pression: %.1f hPa\n",
                temp, humidity, pressure);

  bool outOfRange = (temp < TEMP_MIN || temp > TEMP_MAX ||
                     humidity < HUM_MIN || humidity > HUM_MAX);

  if (outOfRange) {
    triggerAlarm();
  }

  sendToN8n(temp, humidity, pressure, outOfRange);
}

// ─────────────────────────────────────────────────────────────────────
void triggerAlarm() {
  alarmActive = true;
  digitalWrite(LED_PIN, HIGH);
  tone(BUZZER_PIN, 1000, 500);
  Serial.println("[ALERTE] Conditions hors seuils !");
}

void resetAlarm() {
  alarmActive = false;
  digitalWrite(LED_PIN, LOW);
  noTone(BUZZER_PIN);
  Serial.println("[RESET] Alarme acquittée");
}

// ─────────────────────────────────────────────────────────────────────
void sendToN8n(float temp, float hum, float pres, bool alert) {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    return;
  }

  HTTPClient http;
  http.begin(N8N_WEBHOOK_URL);
  http.addHeader("Content-Type", "application/json");

  StaticJsonDocument<256> doc;
  doc["temperature"] = temp;
  doc["humidity"]    = hum;
  doc["pressure"]    = pres;
  doc["alert"]       = alert;
  doc["timestamp"]   = millis();

  String payload;
  serializeJson(doc, payload);

  int code = http.POST(payload);
  Serial.printf("[HTTP] POST → %d\n", code);
  http.end();
}

// ─────────────────────────────────────────────────────────────────────
void connectWiFi() {
  Serial.print("[WiFi] Connexion à ");
  Serial.println(WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n[WiFi] Connecté — IP: %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("\n[WiFi] Échec connexion");
  }
}
