// PRUEBA DE MOVIMIENTO SUAVE - Brazo SG90 (Arduino Uno + PCA9685)
// Usa la MISMA calibracion guardada en EEPROM por BrazoSG90.ino (no hay que recalibrar).
//
// Idea: el sketch principal mueve con velocidad constante (arranca y frena de golpe).
// Ese frenazo brusco hace que el servo se pase y rebote. Aqui se usan perfiles en "S"
// que arrancan y frenan con velocidad y aceleracion cero, para comparar.
//
// Monitor serie a 115200, "Nueva linea". Escribe "ayuda".

#include <Wire.h>
#include <EEPROM.h>
#include <Adafruit_PWMServoDriver.h>
#include "kin.h"

Adafruit_PWMServoDriver pwm(0x40);

const uint8_t CANAL[4] = {0, 1, 2, 3};
const char *const NOMBRE[4] = {"base", "hombro", "codo", "muneca"};

struct Calib {
  uint16_t firma;
  int16_t us0[4];
  int16_t us90[4];
};
Calib cal;
bool calibrado = false;

const int US_MIN = 500, US_MAX = 2500;
const unsigned long DT_MS = 20;   // el PCA9685 refresca a 50 Hz: actualizar mas rapido no sirve

// ---------- parametros ajustables por comando ----------
float vel = 40.0f;        // velocidad MAXIMA de la junta que mas se mueve (grados/s)
uint8_t perfil = 2;       // 0 lineal (como el sketch principal), 1 coseno, 2 quintico
unsigned long pausaMs = 400;  // pausa entre idas y vueltas en 'vaiven'

float q[4] = {0, 0, 0, 0};    // angulos actuales (grados)

// ---------- salida a servos ----------
int usDeAngulo(int j, float a) {
  float us = cal.us0[j] + (cal.us90[j] - cal.us0[j]) * a / 90.0f;
  return constrain((int)(us + 0.5f), US_MIN, US_MAX);
}

void aplicar(const float t[4]) {
  for (int j = 0; j < 4; j++) {
    pwm.writeMicroseconds(CANAL[j], usDeAngulo(j, t[j]));
    q[j] = t[j];
  }
}

// s en [0,1] -> avance en [0,1] segun el perfil
float forma(float s) {
  switch (perfil) {
    case 0: return s;                                          // lineal: frenazo brusco
    case 1: return 0.5f - 0.5f * cosf(PI * s);                 // coseno: velocidad 0 en extremos
    default: return s * s * s * (10.0f - 15.0f * s + 6.0f * s * s);  // quintico: vel y acel 0
  }
}

// velocidad pico / velocidad media de cada perfil (para que el pico no pase de 'vel')
float factorPico() {
  switch (perfil) {
    case 0: return 1.0f;
    case 1: return PI / 2.0f;   // 1.571
    default: return 1.875f;
  }
}

// mueve todas las juntas a la vez; todas empiezan y terminan juntas
void mover(const float dest[4]) {
  float ini[4], maxd = 0;
  for (int j = 0; j < 4; j++) {
    ini[j] = q[j];
    maxd = max(maxd, fabs(dest[j] - ini[j]));
  }
  if (maxd < 0.05f) return;
  unsigned long T = (unsigned long)(1000.0f * maxd * factorPico() / vel);
  if (T < 200) T = 200;

  unsigned long t0 = millis(), sig = t0;
  while (true) {
    unsigned long t = millis() - t0;
    float s = t >= T ? 1.0f : (float)t / T;
    float b = forma(s);
    float r[4];
    for (int j = 0; j < 4; j++) r[j] = ini[j] + (dest[j] - ini[j]) * b;
    aplicar(r);
    if (s >= 1.0f) break;
    sig += DT_MS;
    while ((long)(millis() - sig) < 0) {}   // ritmo fijo de 20 ms, sin acumular retraso
  }
  Serial.print(F("  ")); Serial.print(maxd, 1); Serial.print(F(" grados en "));
  Serial.print(T); Serial.println(F(" ms"));
}

bool moverSeguro(const float dest[4]) {
  if (!kin::seguro(dest)) { Serial.println(F("Postura NO segura (limite o choque). No se mueve.")); return false; }
  if (!kin::caminoSeguro(q, dest)) { Serial.println(F("El camino pasa por una postura NO segura. Usa 'home' primero.")); return false; }
  mover(dest);
  return true;
}

// ---------- utilidades ----------
const char *nombrePerfil() {
  return perfil == 0 ? "lineal" : perfil == 1 ? "coseno" : "quintico";
}

void estado() {
  Serial.print(F("perfil ")); Serial.print(perfil); Serial.print(F(" (")); Serial.print(nombrePerfil());
  Serial.print(F(")   vel ")); Serial.print(vel, 0); Serial.print(F(" grados/s   pausa "));
  Serial.print(pausaMs); Serial.println(F(" ms"));
}

void imprimirPos() {
  float p[3];
  kin::fk(q, p);
  Serial.print(F("q = "));
  for (int j = 0; j < 4; j++) { Serial.print(q[j], 1); Serial.print(' '); }
  Serial.print(F("  punta x,y,z = "));
  Serial.print(p[0], 1); Serial.print(", "); Serial.print(p[1], 1); Serial.print(", "); Serial.println(p[2], 1);
}

void ayuda() {
  Serial.println(F("--- PRUEBA DE MOVIMIENTO SUAVE ---"));
  Serial.println(F("q b h c m          mover a angulos (grados) con el perfil actual"));
  Serial.println(F("home               volver a la postura recta y vertical"));
  Serial.println(F("perfil N           0 lineal (el de siempre), 1 coseno, 2 quintico (el mas suave)"));
  Serial.println(F("vel N              velocidad maxima en grados/s (5 a 120). Prueba 20, 40, 60"));
  Serial.println(F("vaiven b h c m N   ir y volver entre home y (b h c m), N veces"));
  Serial.println(F("pausa N            pausa entre idas y vueltas (ms)"));
  Serial.println(F("pos / estado       posicion actual / parametros actuales"));
  Serial.println(F("Ejemplo para comparar:"));
  Serial.println(F("  perfil 0   vaiven 0 30 30 0 3     <- como el sketch principal"));
  Serial.println(F("  perfil 2   vaiven 0 30 30 0 3     <- suave"));
}

// ---------- setup / loop ----------
void setup() {
  Serial.begin(115200);
  pwm.begin();
  pwm.setOscillatorFrequency(27000000);  // igual que en BrazoSG90.ino
  pwm.setPWMFreq(50);
  delay(10);

  EEPROM.get(0, cal);
  calibrado = (cal.firma == 0xCA1B);
  for (int j = 0; j < 4 && calibrado; j++) {
    int d = abs(cal.us90[j] - cal.us0[j]);
    if (d < 600 || d > 1300) calibrado = false;
  }
  if (!calibrado) {
    Serial.println(F("No hay calibracion valida en EEPROM. Carga BrazoSG90.ino, calibra y 'guardar'."));
    return;   // no se envia ningun pulso
  }
  for (int j = 0; j < 4; j++) pwm.writeMicroseconds(CANAL[j], cal.us0[j]);  // arranca en home
  Serial.println(F("Prueba de movimiento suave lista. Escribe 'ayuda'."));
  estado();
}

char buf[48];
uint8_t nbuf = 0;

void comando(char *s) {
  char *cmd = strtok(s, " ");
  if (!cmd) return;
  float a[5] = {0, 0, 0, 0, 0};
  int na = 0;
  char *t;
  while (na < 5 && (t = strtok(NULL, " ")) != NULL) a[na++] = atof(t);

  if (!strcmp(cmd, "ayuda")) { ayuda(); return; }
  if (!strcmp(cmd, "estado")) { estado(); return; }
  if (!strcmp(cmd, "perfil") && na == 1) { perfil = constrain((int)a[0], 0, 2); estado(); return; }
  if (!strcmp(cmd, "vel") && na == 1) { vel = constrain(a[0], 5.0f, 120.0f); estado(); return; }
  if (!strcmp(cmd, "pausa") && na == 1) { pausaMs = (unsigned long)constrain(a[0], 0.0f, 5000.0f); estado(); return; }

  if (!calibrado) { Serial.println(F("Sin calibracion: no se mueve.")); return; }

  if (!strcmp(cmd, "pos")) imprimirPos();
  else if (!strcmp(cmd, "home")) { const float h[4] = {0, 0, 0, 0}; mover(h); imprimirPos(); }
  else if (!strcmp(cmd, "q") && na == 4) { if (moverSeguro(a)) imprimirPos(); }
  else if (!strcmp(cmd, "vaiven") && na == 5) {
    const float h[4] = {0, 0, 0, 0};
    int n = constrain((int)a[4], 1, 20);
    if (!kin::seguro(a) || !kin::caminoSeguro(h, a)) { Serial.println(F("Postura NO segura. No se mueve.")); return; }
    if (!kin::caminoSeguro(q, h)) { Serial.println(F("No se puede volver a home de forma segura.")); return; }
    estado();
    mover(h); delay(pausaMs);
    for (int i = 0; i < n; i++) {
      mover(a); delay(pausaMs);
      mover(h); delay(pausaMs);
    }
    imprimirPos();
  }
  else Serial.println(F("Comando no reconocido. Escribe 'ayuda'."));
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r') continue;
    if (c != '\n' && nbuf < sizeof(buf) - 1) { buf[nbuf++] = c; continue; }
    buf[nbuf] = 0;
    nbuf = 0;
    if (buf[0]) comando(buf);
  }
}
