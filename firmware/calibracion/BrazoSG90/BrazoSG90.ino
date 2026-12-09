// Brazo Grippy Bot (SG90) - calibracion + cinematica inversa + seguimiento de trayectorias
// Arduino Uno + PCA9685. Libreria: "Adafruit PWM Servo Driver Library" (>= 2.4, Gestor de librerias).
//
// Conexion PCA9685:  VCC -> 5V del Uno, GND -> GND, SDA -> A4, SCL -> A5
//                    V+ (bornera) -> fuente EXTERNA 5V >= 3A  (NO alimentar los servos desde el Uno)
// Canales: 0 base, 1 hombro (servo en BaseSpin), 2 codo (servo en BaseArm), 3 muneca (servo en MidArm)
//
// Monitor serie a 115200, "Nueva linea". Escribe "ayuda".

#include <Wire.h>
#include <EEPROM.h>
#include <Adafruit_PWMServoDriver.h>
#include "kin.h"

Adafruit_PWMServoDriver pwm(0x40);

const uint8_t CANAL[4] = {0, 1, 2, 3};
const char *const NOMBRE[4] = {"base", "hombro", "codo", "muneca"};

// ---------- CALIBRACION ----------
// us0  = pulso (microsegundos) con la junta en la POSTURA DE CALIBRACION (q = 0)
// us90 = pulso con la junta en q = +90 (ver LEEME). Se guardan en EEPROM con "guardar".
struct Calib {
  uint16_t firma;
  int16_t us0[4];
  int16_t us90[4];
};
Calib cal = {0xCA1B, {1500, 1500, 1500, 1500}, {1500, 1500, 1500, 1500}};
bool calibrado = false;   // true cuando las 4 juntas tienen us0 y us90 distintos

const int US_MIN = 500, US_MAX = 2500;
const float VEL = 60.0f;      // grados/segundo maximos por servo
const float PASO_MM = 2.0f;   // paso de interpolacion en trayectorias (~10-15 mm/s en el Uno)

float q[4] = {0, 0, 0, 0};    // angulos actuales (grados)
float phiAct = 0.0f;          // ultima inclinacion de la punta (0 = vertical hacia arriba)
int usManual[4] = {1500, 1500, 1500, 1500};
int sel = 0;                  // junta seleccionada en calibracion

// potenciometros de realimentacion: hombro en A0, codo en A1 (divisor 0-5 V)
const uint8_t POT[2] = {A0, A1};
const unsigned long PERIODO_MS = 50;   // periodo de muestreo de la telemetria

int leerPot(uint8_t pin) {             // promedio de 20 lecturas del ADC de 10 bits
  long s = 0;
  for (int i = 0; i < 20; i++) s += analogRead(pin);
  return (int)(s / 20);
}

// Trayectoria quintica sincronizada en espacio articular desde la postura actual hasta qf,
// con duracion T (ms). Cada 50 ms envia: t_ms, q1..q4 de referencia (grados), ADC hombro, ADC codo.
// Al terminar sigue registrando 2 s para observar el asentamiento.
void quintica(const float qf[4], unsigned long T) {
  float q0[4];
  for (int j = 0; j < 4; j++) q0[j] = q[j];
  Serial.println(F("INICIO t_ms,q1,q2,q3,q4,adc_hombro,adc_codo"));
  unsigned long t0 = millis(), sig = t0;
  while (true) {
    unsigned long t = millis() - t0;
    if (t > T + 2000) break;
    float s = t >= T ? 1.0f : (float)t / T;
    float b = s * s * s * (10.0f - 15.0f * s + 6.0f * s * s);
    float r[4];
    for (int j = 0; j < 4; j++) r[j] = q0[j] + (qf[j] - q0[j]) * b;
    aplicar(r);
    if (millis() >= sig) {
      sig += PERIODO_MS;
      Serial.print(t);
      for (int j = 0; j < 4; j++) { Serial.print(','); Serial.print(r[j], 2); }
      Serial.print(','); Serial.print(leerPot(POT[0]));
      Serial.print(','); Serial.println(leerPot(POT[1]));
    }
  }
  Serial.println(F("FIN"));
  phiAct = kin::phiDe(q);
}

// ---------- salida a servos ----------
void escribirUs(int j, int us) {
  us = constrain(us, US_MIN, US_MAX);
  usManual[j] = us;
  pwm.writeMicroseconds(CANAL[j], us);
}

int usDeAngulo(int j, float a) {
  float us = cal.us0[j] + (cal.us90[j] - cal.us0[j]) * a / 90.0f;
  return (int)(us + (us >= 0 ? 0.5f : -0.5f));
}

void aplicar(const float t[4]) {
  for (int j = 0; j < 4; j++) {
    escribirUs(j, usDeAngulo(j, t[j]));
    q[j] = t[j];
  }
}

// movimiento suave en espacio de juntas (todas llegan a la vez)
void moverJuntas(const float dest[4]) {
  float maxd = 0;
  for (int j = 0; j < 4; j++) {
    float d = fabs(dest[j] - q[j]);
    if (d > maxd) maxd = d;
  }
  int pasos = max(1, (int)(maxd / VEL * 50.0f));  // 50 actualizaciones por segundo
  float ini[4];
  for (int j = 0; j < 4; j++) ini[j] = q[j];
  for (int k = 1; k <= pasos; k++) {
    float t[4], f = (float)k / pasos;
    for (int j = 0; j < 4; j++) t[j] = ini[j] + (dest[j] - ini[j]) * f;
    aplicar(t);
    delay(20);
  }
}

bool requiereCalib() {
  if (calibrado) return false;
  Serial.println(F("Primero calibra las 4 juntas (cero / noventa / guardar)."));
  return true;
}

// Reposicionar: va por juntas a la postura mas centrada que alcanza (x,y,z).
// Si el camino directo no es seguro, pasa por la postura de calibracion.
bool irA(float x, float y, float z) {
  float t[4], ph;
  if (!kin::ikCentrado(x, y, z, t, ph)) { Serial.println(F("Punto fuera de alcance.")); return false; }
  if (!kin::caminoSeguro(q, t)) {
    const float h[4] = {0, 0, 0, 0};
    if (!kin::caminoSeguro(q, h) || !kin::caminoSeguro(h, t)) { Serial.println(F("No hay camino seguro.")); return false; }
    moverJuntas(h);
  }
  moverJuntas(t);
  phiAct = ph;
  return true;
}

// Trazar: linea recta de la punta hasta (x,y,z), interpolada cada PASO_MM.
// Cada paso se verifica antes de moverse; si el siguiente no es seguro, se detiene ahi.
bool lineaA(float x, float y, float z) {
  float p0[3];
  kin::fk(q, p0);
  float dx = x - p0[0], dy = y - p0[1], dz = z - p0[2];
  int n = max(1, (int)ceilf(sqrtf(dx * dx + dy * dy + dz * dz) / PASO_MM));
  for (int k = 1; k <= n; k++) {
    float f = (float)k / n, t[4], ph;
    if (!kin::ikSeguir(p0[0] + dx * f, p0[1] + dy * f, p0[2] + dz * f, q, phiAct, t, ph) ||
        (kin::salto(t, q) >= 8.0f && !kin::caminoSeguro(q, t))) {
      Serial.print(F("Detenido: paso ")); Serial.print(k); Serial.println(F(" fuera de alcance."));
      return false;
    }
    moverJuntas(t);   // si el paso cambia de postura, lo hace suave
    phiAct = ph;
  }
  return true;
}

// ---------- utilidades ----------
void imprimirPos() {
  float p[3];
  kin::fk(q, p);
  Serial.print(F("q = "));
  for (int j = 0; j < 4; j++) { Serial.print(q[j], 1); Serial.print(' '); }
  Serial.print(F("  punta x,y,z = "));
  Serial.print(p[0], 1); Serial.print(", "); Serial.print(p[1], 1); Serial.print(", "); Serial.print(p[2], 1);
  Serial.print(F("  phi = ")); Serial.println(phiAct, 0);
}

void imprimirTabla() {
  Serial.println(F("junta    us0   us90   (us por grado)"));
  for (int j = 0; j < 4; j++) {
    Serial.print(NOMBRE[j]); Serial.print('\t');
    Serial.print(cal.us0[j]); Serial.print('\t'); Serial.print(cal.us90[j]); Serial.print('\t');
    Serial.println((cal.us90[j] - cal.us0[j]) / 90.0f, 2);
  }
  Serial.println(calibrado ? F("Estado: CALIBRADO") : F("Estado: sin calibrar"));
}

void revisarCalib() {
  calibrado = true;
  for (int j = 0; j < 4; j++) {
    int d = abs(cal.us90[j] - cal.us0[j]);
    if (d < 600 || d > 1300) calibrado = false;   // ~10 us/grado esperado en SG90
  }
}

void ayuda() {
  Serial.println(F("--- CALIBRACION ---"));
  Serial.println(F("centro            todos los servos a 1500 us (para montar los horns)"));
  Serial.println(F("j N               selecciona junta N (0 base,1 hombro,2 codo,3 muneca)"));
  Serial.println(F("+ / -             +-10 us     ] / [   +-1 us     u 1520  pulso exacto"));
  Serial.println(F("cero              guarda pulso actual como q=0 de la junta"));
  Serial.println(F("noventa           guarda pulso actual como q=+90 de la junta"));
  Serial.println(F("tabla / guardar   ver tabla / grabar en EEPROM"));
  Serial.println(F("--- USO ---"));
  Serial.println(F("home              postura de calibracion (todo recto y vertical)"));
  Serial.println(F("q b h c m         mover a angulos (grados)"));
  Serial.println(F("ir x y z          ir a (x,y,z) mm por la postura mas comoda"));
  Serial.println(F("linea x y z       linea recta de la punta hasta (x,y,z) mm (para trazar)"));
  Serial.println(F("demo              circulo horizontal R40 en (110,0,130)"));
  Serial.println(F("pos               posicion actual"));
  Serial.println(F("quintica b h c m T  trayectoria quintica de T ms con telemetria"));
  Serial.println(F("adc               lectura promediada de los potenciometros (A0, A1)"));
}

// ---------- setup / loop ----------
void setup() {
  Serial.begin(115200);
  pwm.begin();
  pwm.setOscillatorFrequency(27000000);  // NO cambiar despues de calibrar
  pwm.setPWMFreq(50);
  delay(10);
  Calib e;
  EEPROM.get(0, e);
  if (e.firma == 0xCA1B) cal = e;
  revisarCalib();
  Serial.println(F("Brazo SG90 listo. Escribe 'ayuda'."));
  imprimirTabla();
  if (calibrado) {
    for (int j = 0; j < 4; j++) escribirUs(j, cal.us0[j]);  // arranca en postura de calibracion
  }
  // sin calibrar no se envia ningun pulso: los servos quedan sueltos hasta 'centro'
}

char buf[48];
uint8_t nbuf = 0;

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

void comando(char *s) {
  char *cmd = strtok(s, " ");
  if (!cmd) return;
  float a[5] = {0, 0, 0, 0, 0};
  int na = 0;
  char *t;
  while (na < 5 && (t = strtok(NULL, " ")) != NULL) a[na++] = atof(t);

  if (!strcmp(cmd, "ayuda")) ayuda();
  else if (!strcmp(cmd, "centro")) { for (int j = 0; j < 4; j++) escribirUs(j, 1500); Serial.println(F("Todos a 1500 us")); }
  else if (!strcmp(cmd, "j") && na == 1) {
    sel = constrain((int)a[0], 0, 3);
    Serial.print(F("Junta ")); Serial.print(NOMBRE[sel]); Serial.print(F(" pulso ")); Serial.println(usManual[sel]);
  }
  else if (!strcmp(cmd, "+") || !strcmp(cmd, "-") || !strcmp(cmd, "]") || !strcmp(cmd, "[") || (!strcmp(cmd, "u") && na == 1)) {
    int us = usManual[sel];
    if (cmd[0] == '+') us += 10; else if (cmd[0] == '-') us -= 10;
    else if (cmd[0] == ']') us += 1; else if (cmd[0] == '[') us -= 1; else us = (int)a[0];
    escribirUs(sel, us);
    Serial.print(NOMBRE[sel]); Serial.print(F(" = ")); Serial.print(usManual[sel]); Serial.println(F(" us"));
  }
  else if (!strcmp(cmd, "cero")) { cal.us0[sel] = usManual[sel]; revisarCalib(); imprimirTabla(); }
  else if (!strcmp(cmd, "noventa")) {
    cal.us90[sel] = usManual[sel];
    revisarCalib();
    imprimirTabla();
    delay(500);
    escribirUs(sel, cal.us0[sel]);   // vuelve a su cero para calibrar la siguiente junta con seguridad
    Serial.println(F("La junta volvio a su cero."));
  }
  else if (!strcmp(cmd, "tabla")) imprimirTabla();
  else if (!strcmp(cmd, "guardar")) { EEPROM.put(0, cal); Serial.println(F("Guardado en EEPROM")); }
  else if (!strcmp(cmd, "pos")) imprimirPos();
  else if (!strcmp(cmd, "home")) {
    if (requiereCalib()) return;
    float z[4] = {0, 0, 0, 0};
    moverJuntas(z); phiAct = 0; imprimirPos();
  }
  else if (!strcmp(cmd, "q") && na == 4) {
    if (requiereCalib()) return;
    if (!kin::seguro(a)) { Serial.println(F("Postura NO segura (limite o choque). No se mueve.")); return; }
    if (!kin::caminoSeguro(q, a)) { Serial.println(F("El camino pasa por una postura NO segura. Usa 'home' primero.")); return; }
    moverJuntas(a);
    phiAct = kin::phiDe(a);
    imprimirPos();
  }
  else if (!strcmp(cmd, "ir") && na == 3) {
    if (requiereCalib()) return;
    if (irA(a[0], a[1], a[2])) imprimirPos();
  }
  else if (!strcmp(cmd, "linea") && na == 3) {
    if (requiereCalib()) return;
    if (lineaA(a[0], a[1], a[2])) imprimirPos();
  }
  else if (!strcmp(cmd, "quintica") && na == 5) {
    if (requiereCalib()) return;
    if (!kin::seguro(a) || !kin::caminoSeguro(q, a)) { Serial.println(F("Trayectoria NO segura. No se mueve.")); return; }
    quintica(a, (unsigned long)a[4]);
  }
  else if (!strcmp(cmd, "adc")) {
    Serial.print(F("adc_hombro ")); Serial.print(leerPot(POT[0]));
    Serial.print(F("  adc_codo ")); Serial.println(leerPot(POT[1]));
  }
  else if (!strcmp(cmd, "demo")) {
    if (requiereCalib()) return;
    const float cx = 110, cy = 0, cz = 130, R = 40;
    if (!irA(cx + R, cy, cz)) return;
    for (int i = 1; i <= 120; i++) {   // 3 grados por punto
      float ang = i * 3.0f * kin::D2R;
      if (!lineaA(cx + R * cosf(ang), cy + R * sinf(ang), cz)) return;
    }
    imprimirPos();
  }
  else Serial.println(F("Comando no reconocido. Escribe 'ayuda'."));
}
