// ESTACION BRAZO - Brazo SG90 (Arduino Uno + PCA9685) programable en linea y fuera de linea
//
// Dos formas de programarlo, como un robot industrial:
//  - EN LINEA, con la consola: el joystick mueve la punta, "Guardar" guarda el punto (en EEPROM,
//    sobrevive al apagado) y "Reproducir" recorre los puntos guardados en bucle, suave.
//  - FUERA DE LINEA, con la aplicacion web (estacion_web): la trayectoria se disena y se simula en
//    la PC y se envia por USB punto a punto (comando 'tray').
//
// El movimiento es el de ParticulaLibre (probado en el robot): cinematica inversa calculada por
// adelantado, curva cubica de Hermite entre puntos, rampas de arranque y frenado.
//
// CONSOLA (todo opcional; sin consola el sketch funciona igual por USB):
//   Joystick VRx -> A2, VRy -> A3, SW -> D4, +5V -> 5V, GND -> GND
//   Pulsador GUARDAR    -> D3 y GND   (corto: guarda el punto; mantenido 1.5 s: borra todo)
//   Pulsador REPRODUCIR -> D5 y GND   (arranca / frena la reproduccion)
//   Pulsador PARO       -> D2 y GND   (paro inmediato, mantiene la postura)
//   LED plano horizontal -> D8, LED plano vertical -> D9, LED reproduciendo -> D10
//   LED de la punta (light painting) -> D11        (cada LED con resistencia de 220-330 ohm a GND)
//   El clic del joystick cambia el plano: horizontal (adelante/atras, izq/der) o vertical (subir/bajar, izq/der).
//
// PROTOCOLO SERIE (115200, "Nueva linea"). Las lineas para la web empiezan con '#' o '@':
//   #OK / #ERR texto   fin de cada comando        @ q0 q1 q2 q3   angulos en decimas de grado (10 por s)
//   #N k               durante 'tray': pide k puntos mas ("p x y z" o "fin")
//   #PUNTO i x y z     punto del programa guardado      #PLANO 0|1    #LIMITE    #FIN ok|frenado|paro|error
// Escribe "ayuda" para ver los comandos.
//
// Libreria: "Adafruit PWM Servo Driver Library" (>= 2.4).

#include <Wire.h>
#include <EEPROM.h>
#include <Adafruit_PWMServoDriver.h>
#include "consola.h"

// ---------- LARGO DE LA PUNTA ----------
// mm desde el eje de la muneca hasta la punta. 89.1 = punta del gancho de GripperArm.
// Al montar el LED, medir desde el eje del servo de la muneca hasta el LED y cambiarlo aqui.
#define L3_PUNTA 89.1f
#include "kin.h"

Adafruit_PWMServoDriver pwm(0x40);
const uint8_t CANAL[4] = {0, 1, 2, 3};   // base, hombro, codo, muneca

// ---------- CALIBRACION (medida el 8-dic-2026 con BrazoSG90.ino) ----------
// Antes (4-dic): US0 = {1520, 1580, 1400, 1480}, US90 = {2475, 550, 2400, 2430}
// Ojo: el hombro cambio de sentido (antes +90 era 550 us, ahora 2500 us).
//                          base  hombro  codo  muneca
const int16_t US0[4]  = {1520,  1500,  1450,  1600};   // pulso en q = 0 (recto y vertical)
const int16_t US90[4] = {2475,  2500,  2450,  2500};   // pulso en q = +90
const int US_MIN = 500, US_MAX = 2500;

// ---------- PINES ----------
const uint8_t PIN_PARO = 2, PIN_GUARDAR = 3, PIN_JOY_SW = 4, PIN_REPRO = 5;
const uint8_t PIN_LED_XY = 8, PIN_LED_Z = 9, PIN_LED_REPRO = 10, PIN_LED_PUNTA = 11;
const uint8_t PIN_JOY_X = A2, PIN_JOY_Y = A3;
// sentido del joystick: si al empujarlo hacia adelante la punta va hacia atras, cambiar a -1
const int8_t SIGNO_JX = 1, SIGNO_JY = 1;

// ---------- PARAMETROS DEL MOVIMIENTO ----------
float velMm = 30.0f;               // velocidad de la punta al reproducir (mm/s). "vel N" (3 a 40)
const float W_MAX = 40.0f;         // velocidad media maxima de cada servo (grados/s)
const float W_REPOS = 40.0f;       // velocidad pico al reposicionar (home, ir, q)
const float RAMPA = 1.2f;          // aceleracion de la rampa de velocidad (fraccion por segundo)
const float PASO = 8.0f;           // distancia maxima entre puntos de la curva (mm)
const float SALTO_MAX = 15.0f;     // un punto no puede mover ningun servo mas que esto (grados)
const float V_JOG = 20.0f;         // velocidad maxima con el joystick (mm/s): reducida, como al ensenar
const float A_JOG = 60.0f;         // aceleracion con el joystick (mm/s^2)
const int ZONA_MUERTA = 60;        // del joystick, en cuentas del ADC (0-1023)
const unsigned long DT_MS = 20;    // el PCA9685 refresca a 50 Hz
const float DT = DT_MS / 1000.0f;
// el joystick arranca desde aqui si el brazo esta en home (estirado, singular)
const float ZONA_TRABAJO[3] = {115.0f, 0.0f, 120.0f};

float q[4] = {0, 0, 0, 0};   // angulos actuales (grados)
bool suelto = false;          // true tras 'soltar': servos sin pulso
bool consolaOn = true;        // 'consola 0' la desactiva
bool joyOk = false;           // se detecto el joystick al arrancar
int joyC[2] = {512, 512};     // centro del joystick
uint8_t plano = 0;            // 0 = horizontal (x, y), 1 = vertical (y, z)
bool reproduciendo = false;
unsigned long tFlash = 0, tLimite = 0, ultTel = 0;
Boton bGuardar, bRepro, bSw;

// ---------- LEDs y telemetria ----------
void leds() {
  unsigned long t = millis();
  bool lim = (long)(tLimite - t) > 0, on = (t / 100) % 2;
  digitalWrite(PIN_LED_XY, plano == 0 && (!lim || on));
  digitalWrite(PIN_LED_Z, plano == 1 && (!lim || on));
  digitalWrite(PIN_LED_REPRO, reproduciendo != ((long)(tFlash - t) > 0));
}

void ledPunta(bool on) { digitalWrite(PIN_LED_PUNTA, on); }

void enviarAngulos() {
  ultTel = millis();
  Serial.print('@');
  for (int j = 0; j < 4; j++) { Serial.print(' '); Serial.print((int)lroundf(q[j] * 10.0f)); }
  Serial.println();
}

void telemetria() {
  if (millis() - ultTel >= 100) enviarAngulos();
}

// ---------- paro ----------
// 0 = nada, 1 = pidio frenar suave (texto), 2 = PARO INMEDIATO (boton o 'x')
uint8_t revisarParo() {
  uint8_t r = digitalRead(PIN_PARO) == LOW ? 2 : 0;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 'x' || c == 'X') r = 2;
    else if (c != '\r' && c != '\n' && r == 0) r = 1;
  }
  return r;
}

void avisarParo() {
  Serial.println(F("PARO INMEDIATO."));
}

// ---------- salida a servos ----------
// la base no carga peso: quieta se deja sin pulso para que no zumbe (aplicar() la reactiva)
void soltarBase() { pwm.setPWM(CANAL[0], 0, 4096); }

int usDeAngulo(int j, float a) {
  float us = US0[j] + (US90[j] - US0[j]) * a / 90.0f;
  return constrain((int)floorf(us + 0.5f), US_MIN, US_MAX);
}

// ---------- compensacion de gravedad (8-dic-2026) ----------
// El SG90 cede en el sentido del peso: con carga necesita un error para sostenerla y se traba.
// Con el modelo del informe de dinamica (parametros_robot.py: masa y centro de masa de BaseArm,
// MidArm y GripperArm) se calcula el torque de gravedad de hombro, codo y muneca (g*mm) y se le
// pide al servo compK grados de mas por kg*cm, en contra del peso. Solo cambia el pulso: q, la
// telemetria y la simulacion siguen siendo la postura deseada. 'comp N' (0 = apagada).
float compK = 0.0f;
const float G_HOMBRO = 2517.5f, G_CODO = 1354.8f, G_MUNECA = 488.5f;   // g*mm

// ---------- vibracion (dither) contra el "pega y salta" (8-dic-2026) ----------
// Con carga, el SG90 no responde a cambios chicos (empuja poco y no vence el rozamiento): se
// queda atras, acumula ~6 grados y salta. Mientras se mueve, a hombro, codo y muneca se les suma
// +-vibA grados alternando en cada cuadro (25 Hz), para que nunca queden pegados. Hombro y muneca
// van en fase y el codo al reves, asi la punta casi no vibra. Al quedar quieto se asienta sin
// vibracion (asentar). 'vib N' (grados, 0 = apagada).
float vibA = 1.5f;   // probado en el robot el 8-dic-2026 (con comp 0)
bool vibPos = false, sinVib = false;
const int8_t VIB_SIGNO[4] = {0, 1, -1, 1};

void aplicar(const float t[4]) {
  float d[4] = {0, 0, 0, 0};
  if (compK > 0) {
    float a1 = t[1] * kin::D2R, a12 = a1 + t[2] * kin::D2R, a123 = a12 + t[3] * kin::D2R;
    d[3] = G_MUNECA * sinf(a123);
    d[2] = G_CODO * sinf(a12) + d[3];
    d[1] = G_HOMBRO * sinf(a1) + d[2];
    for (int j = 1; j < 4; j++) d[j] = constrain(-compK * d[j] * 1e-4f, -10.0f, 10.0f);   // g*mm -> kg*cm
  }
  if (vibA > 0 && !sinVib) {
    vibPos = !vibPos;
    float v = vibPos ? vibA : -vibA;
    for (int j = 1; j < 4; j++) d[j] += VIB_SIGNO[j] * v;
  }
  for (int j = 0; j < 4; j++) {
    pwm.writeMicroseconds(CANAL[j], usDeAngulo(j, t[j] + d[j]));
    q[j] = t[j];
  }
}

// quieto: la postura exacta, sin vibracion, y la base sin pulso
void quieto() {
  if (vibA > 0) { sinVib = true; aplicar(q); sinVib = false; }
  soltarBase();
}

// espera hasta el siguiente cuadro de 20 ms sin acumular retraso
void esperarCuadro(unsigned long &sig) {
  sig += DT_MS;
  if ((long)(millis() - sig) > (long)(3 * DT_MS)) sig = millis();   // si se atraso mucho, resincroniza
  while ((long)(millis() - sig) < 0) {}
}

// ---------- reposicionar (movimiento quintico en juntas, todas llegan a la vez) ----------
// cualquier texto o el boton de paro lo detienen de golpe (devuelve false)
bool moverSuave(const float dest[4]) {
  float ini[4], maxd = 0;
  for (int j = 0; j < 4; j++) {
    ini[j] = q[j];
    maxd = max(maxd, fabs(dest[j] - ini[j]));
  }
  if (maxd < 0.05f) return true;
  while (Serial.available()) Serial.read();
  unsigned long T = (unsigned long)(1000.0f * 1.875f * maxd / W_REPOS);   // 1.875 = pico/medio del quintico
  if (T < 400) T = 400;
  unsigned long t0 = millis(), sig = t0;
  while (true) {
    unsigned long t = millis() - t0;
    float s = t >= T ? 1.0f : (float)t / T;
    float b = s * s * s * (10.0f - 15.0f * s + 6.0f * s * s);
    float r[4];
    for (int j = 0; j < 4; j++) r[j] = ini[j] + (dest[j] - ini[j]) * b;
    aplicar(r);
    telemetria();
    leds();
    if (s >= 1.0f) break;
    if (revisarParo()) { avisarParo(); return false; }
    esperarCuadro(sig);
  }
  enviarAngulos();
  return true;
}

// va a la postura dest; si el camino directo no es seguro, pasa por home
bool irPostura(const float dest[4]) {
  const float h[4] = {0, 0, 0, 0};
  if (!kin::seguro(dest)) { Serial.println(F("Postura NO segura. No se mueve.")); return false; }
  if (!kin::caminoSeguro(q, dest)) {
    if (!kin::caminoSeguro(q, h) || !kin::caminoSeguro(h, dest)) { Serial.println(F("No hay camino seguro.")); return false; }
    if (!moverSuave(h)) return false;
  }
  return moverSuave(dest);
}

bool irPunto(const float p[3]) {
  float t[4], ph;
  if (!kin::ikCentrado(p[0], p[1], p[2], t, ph)) { Serial.println(F("Punto fuera de alcance.")); return false; }
  return irPostura(t);
}

// ---------- programa guardado en EEPROM ----------
// byte 0: marca, byte 1: cantidad, luego x, y, z de cada punto en decimas de mm (int16)
const uint8_t MARCA = 0xA7;
const int NPROG_MAX = 100;

int nProg() { return EEPROM.read(0) == MARCA ? min((int)EEPROM.read(1), NPROG_MAX) : 0; }

void leerPunto(int i, float p[3]) {
  int16_t v[3];
  EEPROM.get(2 + 6 * i, v);
  for (int k = 0; k < 3; k++) p[k] = v[k] / 10.0f;
}

void imprimirPunto(int i, const float p[3]) {
  Serial.print(F("#PUNTO ")); Serial.print(i);
  for (int k = 0; k < 3; k++) { Serial.print(' '); Serial.print(p[k], 1); }
  Serial.println();
}

bool agregarPunto(const float p[3]) {
  int n = nProg();
  if (n >= NPROG_MAX) { Serial.println(F("Programa lleno (100 puntos).")); return false; }
  int16_t v[3];
  for (int k = 0; k < 3; k++) v[k] = (int16_t)lroundf(constrain(p[k], -320.0f, 320.0f) * 10.0f);
  EEPROM.put(2 + 6 * n, v);
  EEPROM.update(0, MARCA);
  EEPROM.update(1, n + 1);
  float r[3];
  leerPunto(n, r);
  imprimirPunto(n, r);
  return true;
}

void borrarPrograma() {
  EEPROM.update(0, MARCA);
  EEPROM.update(1, 0);
  Serial.println(F("#PROG 0"));
}

void listarPrograma() {
  int n = nProg();
  float p[3];
  for (int i = 0; i < n; i++) { leerPunto(i, p); imprimirPunto(i, p); }
  Serial.print(F("#PROG ")); Serial.println(n);
}

// la consola guarda la posicion actual de la punta
void guardarPuntoActual() {
  float p[3];
  kin::fk(q, p);
  if (agregarPunto(p)) tFlash = millis() + 250;
}

void borrarDesdeConsola() {
  borrarPrograma();
  tFlash = millis() + 1200;
}

// ---------- trayectoria: puntos (nodos) en un buffer circular ----------
// 12 y no 16 (8-dic-2026): con 16 la RAM no alcanzaba para 'ir' (pila) y el Arduino se reiniciaba
const uint8_t NB = 12;              // puntos calculados por adelantado (~2-3 s de recorrido)
struct Nodo {
  float q[4];   // postura
  float m[4];   // velocidad de cada junta en el nodo (grados/s)
  float t;      // instante en que se pasa por el nodo (s, reloj de la trayectoria)
};
Nodo nodos[NB];
long nNodos = 0;   // nodos creados
long iSeg = 0;     // segmento en curso: del nodo iSeg al iSeg+1
// macro (no funcion): el Arduino IDE declara las funciones arriba de todo, antes de 'Nodo'
#define nodo(i) (nodos[(i) % NB])

// velocidad en el nodo k (necesita k-1 y k+1): la de Catmull-Rom, que da velocidad pareja.
// Cerca del limite de una junta (|q| > 70) se usa la version monotona, que nunca se pasa del nodo.
void calcularTangente(long k) {
  Nodo &a = nodo(k - 1), &b = nodo(k), &c = nodo(k + 1);
  float hl = b.t - a.t, hr = c.t - b.t;
  for (int j = 0; j < 4; j++) {
    float dl = (b.q[j] - a.q[j]) / hl, dr = (c.q[j] - b.q[j]) / hr;
    float m = (c.q[j] - a.q[j]) / (hl + hr);
    if (fabs(b.q[j]) > 70.0f) {
      if (dl * dr <= 0) m = 0;
      else {
        float lim = 3.0f * min(fabs(dl), fabs(dr));
        m = constrain(m, -lim, lim);
      }
    }
    b.m[j] = m;
  }
}

void agregarNodo(const float qn[4], float dist) {
  Nodo &n = nodo(nNodos);
  for (int j = 0; j < 4; j++) { n.q[j] = qn[j]; n.m[j] = 0; }
  if (nNodos == 0) n.t = 0;
  else {
    Nodo &p = nodo(nNodos - 1);
    float h = max(dist / velMm, kin::salto(qn, p.q) / W_MAX);
    n.t = p.t + max(h, 0.15f);
  }
  if (nNodos >= 2) calcularTangente(nNodos - 1);
  nNodos++;
}

// interpolacion cubica de Hermite en el segmento i, en el instante tau
void evaluar(long i, float tau, float r[4]) {
  Nodo &a = nodo(i), &b = nodo(i + 1);
  float h = b.t - a.t;
  float s = constrain((tau - a.t) / h, 0.0f, 1.0f);
  float s2 = s * s, s3 = s2 * s;
  float h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  for (int j = 0; j < 4; j++) r[j] = h00 * a.q[j] + h10 * h * a.m[j] + h01 * b.q[j] + h11 * h * b.m[j];
}

// ---------- de donde salen los puntos de paso ----------
enum { F_PROGRAMA = 1, F_SERIE = 2 };
uint8_t fuente = F_PROGRAMA;
long wIdx = 0;       // proximo punto de paso
long wTotal = 0;     // ultimo indice del programa; -1 = sin fin
int nProgCache = 0;

// puntos que llegan por serie (comando 'tray')
const uint8_t NFIFO = 8;
const uint8_t PEDIDO = 2;          // puntos por pedido: 2 lineas caben en el buffer de 64 bytes
float fifo[NFIFO][3];
uint8_t fifoIni = 0, fifoN = 0;
uint8_t esperando = 0;             // lineas pedidas que todavia no llegaron
bool finSerie = false;
char lin[32];
uint8_t nlin = 0;

// el siguiente punto de paso, sin consumirlo. false si no hay (todavia, o ya no hay mas)
bool puntoPaso(float w[3]) {
  if (fuente == F_SERIE) {
    if (fifoN == 0) return false;
    for (int k = 0; k < 3; k++) w[k] = fifo[fifoIni][k];
    return true;
  }
  if (wTotal >= 0 && wIdx > wTotal) return false;
  leerPunto((int)(wIdx % nProgCache), w);
  return true;
}

void consumirPaso() {
  if (fuente == F_SERIE) {
    if (fifoN) { fifoIni = (fifoIni + 1) % NFIFO; fifoN--; }
  } else wIdx++;
}

bool fuenteAgotada() {
  if (fuente == F_SERIE) return finSerie && fifoN == 0;
  return wTotal >= 0 && wIdx > wTotal;
}

// ---------- generador de la curva (trabaja de a poco entre cuadros) ----------
// Eleccion de phi (8-dic-2026): se prefiere la postura que MENOS mueve las juntas, no la mas
// centrada. Con "la mas centrada" las juntas iban y venian en cada paso de 8 mm y el juego de
// los engranajes del SG90 hacia que la punta retrocediera y volviera. Igual en js/simulador.js.
float gp[3], gphi, gdphi;          // posicion, phi y ultimo cambio de phi del ultimo nodo
float pc[3];                       // candidato a siguiente punto
bool ultimoDelTramo;               // el candidato es el punto de paso (no uno intermedio)
bool buscando = false;
int8_t kPhi, kMax;                 // la busqueda de phi va de -kMax a +kMax
float centroPhi, pasoPhi;          // phi = centroPhi + pasoPhi * kPhi
const float PHI_PASO = 1.0f;       // busqueda fina: pasos de 1 grado alrededor de la prediccion
const float PHI_PRED = 3.0f;       // la prediccion sigue el giro anterior, como mucho 3 grados por paso
const float COSTO_LIM = 70.0f;     // posturas con algun servo pasado de esto solo si no hay otra
bool anchoPhi = false;             // segunda busqueda, con phi en +-45 grados
bool hayRespaldo = false;          // la busqueda de cerca dio una postura valida (pegada al limite)
float respQ[4], respPhi;
bool terminado = false;            // ya no hay mas puntos (o no se pudo seguir)
bool fallo = false;                // un punto no se pudo alcanzar
bool hayMejor;
float mejorC, mejorQ[4], mejorPhi;

// arma el siguiente candidato: el punto de paso, o un punto intermedio en la recta hacia el
void elegirCandidato() {
  float w[3];
  while (true) {
    if (!puntoPaso(w)) {
      if (fuenteAgotada()) terminado = true;
      return;                                  // serie: espera a que lleguen mas puntos
    }
    float d = sqrtf(sq(w[0] - gp[0]) + sq(w[1] - gp[1]) + sq(w[2] - gp[2]));
    if (d < 0.5f) { consumirPaso(); continue; }   // repetido: se salta
    int n = (int)ceilf(d / PASO);
    for (int i = 0; i < 3; i++) pc[i] = gp[i] + (w[i] - gp[i]) / n;
    ultimoDelTramo = n == 1;
    break;
  }
  kMax = 3; kPhi = -kMax;
  centroPhi = gphi + gdphi;
  pasoPhi = PHI_PASO;
  anchoPhi = false;
  hayRespaldo = false;
  hayMejor = false;
  mejorC = 1e9f;
  buscando = true;
}

// Hace UNA unidad de trabajo (~8 ms). Devuelve false si no hay nada que hacer.
bool trabajarGenerador() {
  if (terminado || nNodos >= iSeg + NB) return false;   // terminado o buffer lleno
  if (!buscando) {
    elegirCandidato();
    return buscando || terminado;
  }
  const float *qu = nodo(nNodos - 1).q;
  float sols[4][4];
  float phi = centroPhi + pasoPhi * kPhi;
  int n = kin::todas(pc[0], pc[1], pc[2], phi, sols);
  for (int s = 0; s < n; s++) {
    float sj = kin::salto(sols[s], qu);
    if (sj >= SALTO_MAX) continue;
    float c = sj + (kin::costo(sols[s]) > COSTO_LIM ? 100.0f : 0.0f);   // la que menos mueve
    if (c < mejorC) {
      mejorC = c;
      hayMejor = true;
      mejorPhi = phi;
      for (int j = 0; j < 4; j++) mejorQ[j] = sols[s][j];
    }
  }
  if (++kPhi <= kMax) return true;
  bool ok = hayMejor && kin::caminoSeguro(qu, mejorQ, 4);
  // nada cerca, o solo posturas pegadas al limite: busca con phi en +-45 grados, en pasos de 3
  // (si lo de cerca era valido, queda como opcion)
  if ((!ok || mejorC >= 100.0f) && !anchoPhi) {
    anchoPhi = true;
    kPhi = -15; kMax = 15;
    centroPhi = gphi;
    pasoPhi = 3.0f;
    hayRespaldo = ok;
    if (ok) { respPhi = mejorPhi; for (int j = 0; j < 4; j++) respQ[j] = mejorQ[j]; }
    else { hayMejor = false; mejorC = 1e9f; }
    return true;
  }
  if (!ok && anchoPhi && hayRespaldo) {   // lo de lejos no tiene camino seguro: vale lo de cerca
    ok = true;
    mejorPhi = respPhi;
    for (int j = 0; j < 4; j++) mejorQ[j] = respQ[j];
  }
  buscando = false;
  if (!ok) {                             // no se puede seguir: termina ahi, suave
    Serial.print(F("No alcanzo el punto "));
    Serial.print(pc[0], 0); Serial.print(' '); Serial.print(pc[1], 0); Serial.print(' '); Serial.print(pc[2], 0);
    Serial.println(F(": termino aqui."));
    terminado = true;
    fallo = true;
    return true;
  }
  float d = sqrtf(sq(pc[0] - gp[0]) + sq(pc[1] - gp[1]) + sq(pc[2] - gp[2]));
  agregarNodo(mejorQ, d);
  if (ultimoDelTramo) consumirPaso();
  for (int i = 0; i < 3; i++) gp[i] = pc[i];
  gdphi = constrain(mejorPhi - gphi, -PHI_PRED, PHI_PRED);
  gphi = mejorPhi;
  return true;
}

// ---------- entrada durante el recorrido ----------
// lee la serie (puntos de 'tray', 'x', otro texto), el boton de paro y el de reproducir.
// 0 = nada, 1 = frenar suave, 2 = PARO INMEDIATO
uint8_t revisarEntrada() {
  uint8_t r = digitalRead(PIN_PARO) == LOW ? 2 : 0;
  if (leerBoton(bRepro, 1500) == B_APRETO && r == 0) r = 1;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r') continue;
    if (c != '\n') { if (nlin < sizeof(lin) - 1) lin[nlin++] = c; continue; }
    lin[nlin] = 0;
    nlin = 0;
    if (fuente == F_SERIE && lin[0] == 'p' && lin[1] == ' ') {
      char *s = lin + 2, *fin;
      float p[3];
      bool ok = true;
      for (int k = 0; k < 3 && ok; k++) { p[k] = strtod(s, &fin); ok = fin != s; s = fin; }
      if (esperando) esperando--;
      if (ok && fifoN < NFIFO) {
        uint8_t i = (fifoIni + fifoN) % NFIFO;
        for (int k = 0; k < 3; k++) fifo[i][k] = p[k];
        fifoN++;
      }
    } else if (fuente == F_SERIE && !strcmp(lin, "fin")) {
      finSerie = true;
      esperando = 0;
    } else if (!strcmp(lin, "x") || !strcmp(lin, "X")) r = 2;
    else if (lin[0] && r == 0) r = 1;
  }
  return r;
}

// ---------- recorrido suave por los puntos de la fuente ----------
// 0 = completo, 1 = frenado a pedido, 2 = paro inmediato, 3 = punto inalcanzable o postura no segura
uint8_t recorrer(bool volverHome) {
  float p[3];
  kin::fk(q, p);
  nNodos = 0; iSeg = 0; buscando = false; terminado = false; fallo = false;
  fifoIni = fifoN = 0; esperando = 0; finSerie = false; nlin = 0;
  agregarNodo(q, 0);
  for (int i = 0; i < 3; i++) gp[i] = p[i];
  gphi = kin::phiDe(q);
  gdphi = 0;

  Serial.println(F("En marcha. x = PARO."));
  float tau = 0, kObj = 0, kLimS = 0, meta = 1;
  uint8_t res = 0;
  unsigned long sig = millis();
  while (Serial.available()) Serial.read();
  ledPunta(true);

  while (true) {
    uint8_t paro = revisarEntrada();
    if (paro == 2) { avisarParo(); res = 2; break; }
    if (paro == 1) {
      if (meta > 0) Serial.println(F("Frenando..."));
      meta = 0;
      res = 1;
    }
    // pedir mas puntos a la PC
    if (fuente == F_SERIE && !finSerie && esperando == 0 && NFIFO - fifoN >= PEDIDO && meta > 0) {
      esperando = PEDIDO;
      Serial.print(F("#N ")); Serial.println(PEDIDO);
    }
    kObj += constrain(meta - kObj, -RAMPA * DT, RAMPA * DT);
    // hasta donde la curva ya es definitiva (al terminar, el ultimo nodo: ahi llega con velocidad 0)
    long ultimo = terminado ? nNodos - 1 : nNodos - 2;
    float tMax = ultimo >= 0 ? nodo(ultimo).t : 0;
    float kLim = terminado ? 1.0f : constrain((tMax - tau - 0.3f) / 1.2f, 0.0f, 1.0f);
    kLimS = kLim > kLimS ? min(kLim, kLimS + RAMPA * DT) : kLim;
    float k = min(kObj, kLimS);
    tau = min(tau + k * DT, tMax);
    while (iSeg + 1 < ultimo && tau > nodo(iSeg + 1).t) iSeg++;
    if (terminado && tau >= tMax) meta = 0, kObj = 0;   // recorrido completo

    if (nNodos >= 2) {
      float r[4];
      evaluar(iSeg, tau, r);
      if (!kin::seguro(r)) { Serial.println(F("ALTO: postura no segura.")); res = 3; break; }
      aplicar(r);
    }
    telemetria();
    leds();
    if (meta == 0 && kObj <= 0) break;

    // usar el tiempo libre del cuadro para calcular los puntos siguientes
    while ((long)(sig + DT_MS - millis()) > 12) {
      if (!trabajarGenerador()) break;
    }
    esperarCuadro(sig);
  }
  ledPunta(false);
  enviarAngulos();
  if (res == 0 && fallo) res = 3;
  // la PC puede seguir mandando puntos un momento: se descartan
  unsigned long t0 = millis();
  while (millis() - t0 < 50) { while (Serial.available()) Serial.read(); }
  Serial.print(F("#FIN "));
  Serial.println(res == 0 ? F("ok") : res == 1 ? F("frenado") : res == 2 ? F("paro") : F("error"));
  if (volverHome && res != 2) {
    Serial.println(F("Volviendo a home..."));
    const float h[4] = {0, 0, 0, 0};
    irPostura(h);
  }
  return res;
}

// ---------- reproducir el programa guardado ----------
bool reproducir(int vueltas) {
  int n = nProg();
  if (n < 2) { Serial.println(F("Faltan puntos (min 2).")); tLimite = millis() + 600; return false; }
  float p[3];
  leerPunto(0, p);
  reproduciendo = true;
  leds();
  Serial.println(F("Yendo al primer punto..."));
  bool ok = irPunto(p);
  if (ok) {
    fuente = F_PROGRAMA;
    nProgCache = n;
    wIdx = 1;
    wTotal = vueltas > 0 ? (long)vueltas * n : -1;   // cierra la vuelta en el primer punto
    ok = recorrer(true) <= 1;
  }
  reproduciendo = false;
  return ok;
}

// ---------- joystick ----------
void calibrarJoystick() {
  // con pull-up: un joystick desconectado lee 1023 y queda desactivado
  pinMode(PIN_JOY_X, INPUT_PULLUP);
  pinMode(PIN_JOY_Y, INPUT_PULLUP);
  long s[2] = {0, 0};
  for (int i = 0; i < 16; i++) { s[0] += analogRead(PIN_JOY_X); s[1] += analogRead(PIN_JOY_Y); delay(2); }
  joyOk = true;
  for (int i = 0; i < 2; i++) {
    joyC[i] = s[i] / 16;
    if (joyC[i] < 300 || joyC[i] > 723) joyOk = false;
  }
}

// -1..1 con zona muerta y curva cuadratica (fino cerca del centro)
float ejeJoy(uint8_t i) {
  int v = analogRead(i == 0 ? PIN_JOY_X : PIN_JOY_Y) - joyC[i];
  if (abs(v) < ZONA_MUERTA) return 0;
  float f = (v > 0 ? v - ZONA_MUERTA : v + ZONA_MUERTA) / (float)(500 - ZONA_MUERTA);
  f = constrain(f, -1.0f, 1.0f);
  return f * fabs(f);
}

bool joyMovido() { return joyOk && (ejeJoy(0) != 0 || ejeJoy(1) != 0); }

void cambiarPlano() {
  plano ^= 1;
  Serial.print(F("#PLANO ")); Serial.println(plano);
}

// Que tan buena es la postura para llegar a c con la punta inclinada phi, en la misma rama que la
// postura actual (brazo adelante/atras, codo a un lado u otro). Mas bajo = mas lejos de los limites.
// Penaliza el codo casi recto: ahi el brazo esta estirado (singular) y ya no puede seguir avanzando.
// Es barato (sin revisar choques): sirve para ir ajustando phi mientras se mueve el joystick.
float costoPhi(const float c[3], float phi, bool atras) {
  float rho2 = c[0] * c[0] + c[1] * c[1];
  if (rho2 <= kin::DLAT * kin::DLAT) return 1e9f;
  float r = sqrtf(rho2 - kin::DLAT * kin::DLAT), ph = phi * kin::D2R;
  if (atras) { r = -r; ph = -ph; }
  float u = r - kin::A0 - kin::L3 * sinf(ph), v = c[2] - kin::H0 - kin::L3 * cosf(ph);
  float c2 = (u * u + v * v - kin::L1 * kin::L1 - kin::L2 * kin::L2) / (2.0f * kin::L1 * kin::L2);
  if (c2 > 1.0f || c2 < -1.0f) return 1e9f;
  float b2 = acosf(c2) * (q[2] >= 0 ? 1.0f : -1.0f);
  float b1 = atan2f(u, v) - atan2f(kin::L2 * sinf(b2), kin::L1 + kin::L2 * cosf(b2));
  float t1 = fabs(b1 * kin::R2D), t2 = fabs(b2 * kin::R2D), t3 = fabs(ph * kin::R2D - b1 * kin::R2D - b2 * kin::R2D);
  float cst = t1 > t2 ? t1 : t2;
  if (t3 > cst) cst = t3;
  if (t2 < 20.0f) cst += 2.0f * (20.0f - t2);
  return cst;
}

// mueve la punta con el joystick mientras lo inclinen. Devuelve true si piden reproducir.
bool moverJoystick() {
  float p[3];
  kin::fk(q, p);
  if (p[2] > 200.0f) {   // brazo estirado (home): primero a la zona de trabajo
    Serial.println(F("Primero a la zona de trabajo..."));
    if (!irPunto(ZONA_TRABAJO)) return false;
    kin::fk(q, p);
  }
  float phi = kin::phiDe(q), v[3] = {0, 0, 0}, obj[3] = {p[0], p[1], p[2]};
  bool impar = false;
  unsigned long ultAviso = 0;
  bool atras = kin::phiDe(q) != q[1] + q[2] + q[3];   // brazo inclinado hacia atras (no cambia de rama)
  unsigned long sig = millis(), ultMov = millis();
  bool repro = false;
  Serial.println(F("#JOG"));

  while (true) {
    if (digitalRead(PIN_PARO) == LOW) { avisarParo(); break; }
    if (Serial.available()) break;   // llego un comando: lo atiende loop()
    if (leerBoton(bSw, 1500) == B_APRETO) cambiarPlano();
    uint8_t eg = leerBoton(bGuardar, 1500);
    if (eg == B_CORTO) guardarPuntoActual();
    else if (eg == B_LARGO) borrarDesdeConsola();
    if (leerBoton(bRepro, 1500) == B_APRETO) { repro = true; break; }

    float jx = SIGNO_JX * ejeJoy(0), jy = SIGNO_JY * ejeJoy(1), vd[3];
    if (plano == 0) { vd[0] = jy * V_JOG; vd[1] = -jx * V_JOG; vd[2] = 0; }   // adelante/atras, izq/der
    else            { vd[0] = 0;          vd[1] = -jx * V_JOG; vd[2] = jy * V_JOG; }   // subir/bajar, izq/der
    float rap = 0;
    for (int i = 0; i < 3; i++) {
      v[i] += constrain(vd[i] - v[i], -A_JOG * DT, A_JOG * DT);
      rap += v[i] * v[i];
    }
    if (rap > 0.01f || jx != 0 || jy != 0) ultMov = millis();
    if (millis() - ultMov > 400) break;   // soltaron el joystick

    if (rap > 0.01f) {
      float c[3], sols[4][4], mejor = 1e9f, mq[4];
      // con el codo casi recto (brazo estirado) va mas lento: ahi la postura cambia rapido
      float fs = constrain((fabs(q[2]) - 8.0f) / 15.0f, 0.15f, 1.0f);
      for (int i = 0; i < 3; i++) c[i] = obj[i] + v[i] * fs * DT;
      // ajusta phi de a poco (0.2 grados por cuadro) hacia la postura mas centrada
      impar = !impar;
      float d = impar ? 1.0f : -1.0f;
      if (costoPhi(c, phi + d, atras) < costoPhi(c, phi, atras) - 0.05f) phi += 0.2f * d;
      int n = kin::todas(c[0], c[1], c[2], phi, sols);
      for (int s = 0; s < n; s++) {
        // no deja estirar el codo del todo: brazo recto = singular, de ahi ya no podria salir
        float c2 = fabs(sols[s][2]);
        if (c2 < 8.0f && c2 < fabs(q[2])) continue;
        float sj = kin::salto(sols[s], q);
        if (sj < mejor) { mejor = sj; for (int j = 0; j < 4; j++) mq[j] = sols[s][j]; }
      }
      if (mejor < 2.0f) {   // se puede, sin saltos de postura: avanza
        aplicar(mq);
        for (int i = 0; i < 3; i++) obj[i] = c[i];
      } else {              // borde de la zona segura: no avanza
        for (int i = 0; i < 3; i++) v[i] = 0;
        tLimite = millis() + 600;
        if (millis() - ultAviso > 1000) { Serial.println(F("#LIMITE")); ultAviso = millis(); }
      }
    }
    telemetria();
    leds();
    esperarCuadro(sig);
  }
  enviarAngulos();
  return repro;
}

// ---------- utilidades ----------
void imprimirPos() {
  float p[3];
  kin::fk(q, p);
  Serial.print(F("q = "));
  for (int j = 0; j < 4; j++) { Serial.print(q[j], 1); Serial.print(' '); }
  Serial.print(F("  punta x,y,z = "));
  Serial.print(p[0], 1); Serial.print(", "); Serial.print(p[1], 1); Serial.print(", "); Serial.println(p[2], 1);
}

void info() {
  Serial.print(F("#INFO L3 ")); Serial.print(kin::L3, 1);
  Serial.print(F(" vel ")); Serial.print(velMm, 0);
  Serial.print(F(" prog ")); Serial.print(nProg());
  Serial.print(F(" joy ")); Serial.print(joyOk && consolaOn ? 1 : 0);
  Serial.print(F(" plano ")); Serial.print(plano);
  Serial.print(F(" suelto ")); Serial.println(suelto ? 1 : 0);
  enviarAngulos();
}

void ayuda() {
  Serial.println(F("--- ESTACION BRAZO ---"));
  Serial.println(F("home | pos | info | ir x y z | q b h c m | vel N (3-40 mm/s)"));
  Serial.println(F("comp N           compensa el peso (0 = no)"));
  Serial.println(F("vib N            vibra +-N grados al moverse (0-3, 0 = no)"));
  Serial.println(F("repro [N]        reproduce el programa N vueltas"));
  Serial.println(F("prog | borrar | agregar x y z"));
  Serial.println(F("tray [1]         puntos 'p x y z' ... 'fin'"));
  Serial.println(F("consola 0|1      joystick y botones"));
  Serial.println(F("x = PARO | soltar = servos sin fuerza"));
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_PARO, INPUT_PULLUP);
  iniciarBoton(bGuardar, PIN_GUARDAR);
  iniciarBoton(bRepro, PIN_REPRO);
  iniciarBoton(bSw, PIN_JOY_SW);
  pinMode(PIN_LED_XY, OUTPUT);
  pinMode(PIN_LED_Z, OUTPUT);
  pinMode(PIN_LED_REPRO, OUTPUT);
  pinMode(PIN_LED_PUNTA, OUTPUT);
  ledPunta(false);
  pwm.begin();
  pwm.setOscillatorFrequency(27000000);   // igual que al calibrar
  pwm.setPWMFreq(50);
  Wire.setClock(400000);
  delay(10);
  calibrarJoystick();

  aplicar(q);   // arranca en home
  delay(500);
  soltarBase();
  Serial.println(joyOk ? F("Joystick OK.") : F("Sin joystick."));
  Serial.println(F("Estacion lista. Escribe 'ayuda'."));
  Serial.println(F("#LISTO"));
  info();
}

char buf[48];
uint8_t nbuf = 0;

// devuelve true si el comando salio bien
bool comando(char *s) {
  char *cmd = strtok(s, " ");
  if (!cmd) return true;
  float a[4] = {0, 0, 0, 0};
  int na = 0;
  char *t;
  while (na < 4 && (t = strtok(NULL, " ")) != NULL) a[na++] = atof(t);

  if (!strcmp(cmd, "ayuda")) { ayuda(); return true; }
  if (!strcmp(cmd, "info")) { info(); return true; }
  if (!strcmp(cmd, "prog")) { listarPrograma(); return true; }
  if (!strcmp(cmd, "borrar")) { borrarPrograma(); return true; }
  if (!strcmp(cmd, "agregar") && na == 3) return agregarPunto(a);
  if (!strcmp(cmd, "consola") && na == 1) { consolaOn = a[0] != 0; return true; }
  if (!strcmp(cmd, "vel") && na == 1) {
    velMm = constrain(a[0], 3.0f, 40.0f);
    Serial.print(F("vel = ")); Serial.print(velMm, 0); Serial.println(F(" mm/s"));
    return true;
  }
  if (!strcmp(cmd, "comp") && na == 1) {
    compK = constrain(a[0], 0.0f, 60.0f);
    if (!suelto) aplicar(q);   // se nota al instante, quieto
    Serial.print(F("comp = ")); Serial.println(compK, 1);
    return true;
  }
  if (!strcmp(cmd, "vib") && na == 1) {
    vibA = constrain(a[0], 0.0f, 3.0f);
    Serial.print(F("vib = ")); Serial.println(vibA, 1);
    return true;
  }
  if (!strcmp(cmd, "soltar")) {
    for (int j = 0; j < 4; j++) pwm.setPWM(CANAL[j], 0, 4096);   // salida apagada del todo
    suelto = true;
    Serial.println(F("Sueltos. Brazo vertical y home."));
    return true;
  }
  if (suelto) {
    if (!strcmp(cmd, "home")) {
      const float h[4] = {0, 0, 0, 0};
      aplicar(h);   // salta directo a home: el brazo debe estar ya cerca
      suelto = false;
      imprimirPos();
      enviarAngulos();
      return true;
    }
    Serial.println(F("Sueltos: home."));
    return false;
  }
  if (!strcmp(cmd, "x")) { Serial.println(F("Ya esta quieto.")); return true; }
  if (!strcmp(cmd, "pos")) { imprimirPos(); enviarAngulos(); return true; }
  if (!strcmp(cmd, "home")) { const float h[4] = {0, 0, 0, 0}; return irPostura(h); }
  if (!strcmp(cmd, "ir") && na == 3) return irPunto(a);
  if (!strcmp(cmd, "q") && na == 4) return irPostura(a);
  if (!strcmp(cmd, "repro")) return reproducir(na >= 1 ? constrain((int)a[0], 0, 100) : 0);
  if (!strcmp(cmd, "tray")) {
    fuente = F_SERIE;
    return recorrer(na >= 1 && a[0] != 0) <= 1;
  }
  Serial.println(F("No entiendo. Escribe 'ayuda'."));
  return false;
}

void loop() {
  leds();
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r') continue;
    if (c != '\n' && nbuf < sizeof(buf) - 1) { buf[nbuf++] = c; continue; }
    buf[nbuf] = 0;
    nbuf = 0;
    if (buf[0]) {
      bool ok = comando(buf);
      Serial.println(ok ? F("#OK") : F("#ERR"));
      if (!suelto) quieto();   // sin vibracion y base sin pulso
    }
  }
  if (suelto || !consolaOn) return;
  // consola
  if (leerBoton(bSw, 1500) == B_APRETO) cambiarPlano();
  uint8_t eg = leerBoton(bGuardar, 1500);
  if (eg == B_CORTO) guardarPuntoActual();
  else if (eg == B_LARGO) borrarDesdeConsola();
  bool repro = leerBoton(bRepro, 1500) == B_APRETO;
  if (!repro && joyMovido()) {
    repro = moverJoystick();
    quieto();
  }
  if (repro) {
    Serial.println(F("#REPRO"));
    reproducir(0);
    quieto();
    Serial.println(F("#OK"));
  }
}
