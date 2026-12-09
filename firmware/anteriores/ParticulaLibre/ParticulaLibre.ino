// PARTICULA LIBRE - Brazo SG90 (Arduino Uno + PCA9685)
// La punta del brazo se mueve como una particula libre: recorre una trayectoria 3D aleatoria,
// continua, dentro de una zona segura frente al robot. No hay que calibrar: la
// calibracion ya esta escrita abajo (tabla medida el 4-dic-2026).
//
// Por que es suave:
//  - La trayectoria se calcula ANTES de recorrerla (varios puntos de adelanto). Mientras el brazo
//    se mueve, el Arduino solo interpola; asi no hay pausas de ~100 ms para calcular cada paso.
//  - Entre puntos se usa una curva cubica (Hermite) con velocidad continua: no hay frenazos.
//  - Arranca y frena con rampa de ~1.5 s. Si el calculo se atrasa, baja la velocidad suavemente.
//  - La direccion cambia poco a poco (maximo ~20 grados por punto), como una particula que deriva.
//
// ZUMBIDO AL ESTAR QUIETO: es el SG90 corrigiendo contra el peso. Para reducirlo:
//  - Al frenar suave, el brazo vuelve solo a home (vertical): ahi el peso casi no hace fuerza.
//  - Quieto, la base queda sin pulso (no carga peso y el roce la sostiene).
//
// PARADAS:
//  - Cualquier texto + Enter durante 'libre': frena SUAVE (~1.5 s) y se queda quieto.
//  - "x" + Enter, o el boton de paro: frena DE GOLPE y mantiene la postura.
//  - "soltar": apaga los pulsos (servos sueltos, sin fuerza). El brazo puede caer: sostenlo.
//  - Boton de paro (opcional): pulsador entre el pin D2 y GND. Sin boton no pasa nada.
//  - Lo mas seguro siempre es desenchufar la fuente de 5 V de los servos.
//
// Monitor serie a 115200, "Nueva linea". Escribe "ayuda".
// Libreria: "Adafruit PWM Servo Driver Library" (>= 2.4).

#include <Wire.h>
#include <Adafruit_PWMServoDriver.h>
#include "kin.h"

Adafruit_PWMServoDriver pwm(0x40);
const uint8_t CANAL[4] = {0, 1, 2, 3};   // base, hombro, codo, muneca

// ---------- CALIBRACION (salida de 'tabla' de BrazoSG90.ino) ----------
//                          base  hombro  codo  muneca
const int16_t US0[4]  = {1520,  1580,  1400,  1480};   // pulso en q = 0 (recto y vertical)
const int16_t US90[4] = {2475,   550,  2400,  2430};   // pulso en q = +90
const int US_MIN = 500, US_MAX = 2500;

// ---------- PARAMETROS DEL MOVIMIENTO ----------
float velMm = 40.0f;               // velocidad de la punta (mm/s). Cambia con "vel N" (3 a 40)
const float W_MAX = 40.0f;         // velocidad media maxima de cada servo (grados/s)
const float W_REPOS = 40.0f;       // velocidad pico al reposicionar (home, ir, q)
const float RAMPA = 1.2f;          // aceleracion de la rampa de velocidad (fraccion por segundo)
// distancia entre puntos: mas larga a mas velocidad, para que el Uno alcance a calcular
float paso = 12.5f;                // mm, se fija al empezar 'libre' (8 a 16)
float giro = 0.55f;                // cuanto puede girar la direccion en cada punto (~20 grados por 8 mm)
float saltoMax = 15.6f;            // un punto no puede mover ningun servo mas que esto (grados)
const unsigned long DT_MS = 20;    // el PCA9685 refresca a 50 Hz
const float DT = DT_MS / 1000.0f;

// zona donde se mueve la particula: elipsoide frente al robot (mm)
const float CEN[3] = {115.0f, 0.0f, 120.0f};
const float EJE[3] = {40.0f, 70.0f, 45.0f};

float q[4] = {0, 0, 0, 0};   // angulos actuales (grados)
bool suelto = false;          // true tras 'soltar': servos sin pulso

// ---------- paro ----------
const uint8_t PIN_PARO = 2;   // pulsador a GND (opcional)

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
  Serial.println(F("PARO INMEDIATO. El brazo se queda quieto. 'soltar' quita la fuerza a los servos."));
}

// ---------- salida a servos ----------
// la base no carga peso: quieta se deja sin pulso para que no zumbe (aplicar() la reactiva)
void soltarBase() { pwm.setPWM(CANAL[0], 0, 4096); }

int usDeAngulo(int j, float a) {
  float us = US0[j] + (US90[j] - US0[j]) * a / 90.0f;
  return constrain((int)floorf(us + 0.5f), US_MIN, US_MAX);
}

void aplicar(const float t[4]) {
  for (int j = 0; j < 4; j++) {
    pwm.writeMicroseconds(CANAL[j], usDeAngulo(j, t[j]));
    q[j] = t[j];
  }
}

// espera hasta el siguiente cuadro de 20 ms sin acumular retraso
void esperarCuadro(unsigned long &sig) {
  sig += DT_MS;
  if ((long)(millis() - sig) > (long)(3 * DT_MS)) sig = millis();   // si se atraso mucho, resincroniza
  while ((long)(millis() - sig) < 0) {}
}

// ---------- reposicionar (movimiento quintico en juntas, todas llegan a la vez) ----------
// cualquier texto o el boton lo detienen de golpe (devuelve false)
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
    if (s >= 1.0f) break;
    if (revisarParo()) { avisarParo(); return false; }
    esperarCuadro(sig);
  }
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

bool irPunto(float x, float y, float z) {
  float t[4], ph;
  Serial.println(F("Calculando postura..."));
  if (!kin::ikCentrado(x, y, z, t, ph)) { Serial.println(F("Punto fuera de alcance.")); return false; }
  return irPostura(t);
}

// ---------- trayectoria: puntos (nodos) en un buffer circular ----------
const uint8_t NB = 8;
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

// ---------- generador de la particula (trabaja de a poco entre cuadros) ----------
float gp[3], gd[3], gphi;          // posicion, direccion y phi del ultimo nodo
float pc[3], dc[3];                // candidato a siguiente punto
bool buscando = false;
int8_t kPhi;
int intentos = 0;
int fallos = 0;                    // intentos fallidos seguidos (para detectar si se atasca)
bool hayMejor;
float mejorC, mejorQ[4], mejorPhi;
int8_t kMax;                       // la busqueda de phi va de -kMax a +kMax (pasos de 3 grados)

// ---------- figuras fijas ----------
uint8_t modo = 0;                  // 0 = particula libre, 1 = corazon
int fi, fTotal;                    // punto de la figura que se busca / ultimo punto
bool terminado = false;            // ya no hay mas puntos (o no se pudo seguir)
bool anchoPhi = false;             // segunda busqueda, con phi en +-45 grados
// corazon parado frente al robot: ~80 mm de ancho y ~72 mm de alto, en el plano x = CORA_X
const int NF = 36;                 // puntos por vuelta
const float CORA_S = 2.5f, CORA_X = 130.0f, CORA_Z = 125.0f;

void puntoCorazon(int i, float p[3]) {
  float t = 2.0f * PI * (i % NF) / NF, st = sinf(t);
  p[0] = CORA_X;
  p[1] = CORA_S * 16.0f * st * st * st;
  p[2] = CORA_Z + CORA_S * (13.0f * cosf(t) - 5.0f * cosf(2 * t) - 2.0f * cosf(3 * t) - cosf(4 * t));
}

float azar() { return random(-1000, 1001) / 1000.0f; }

float normalizar(float v[3]) {
  float n = sqrtf(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (n < 1e-6f) { v[0] = 1; v[1] = v[2] = 0; return 0; }
  for (int i = 0; i < 3; i++) v[i] /= n;
  return n;
}

float enZona(const float p[3]) {   // < 1 dentro del elipsoide
  float s = 0;
  for (int i = 0; i < 3; i++) { float d = (p[i] - CEN[i]) / EJE[i]; s += d * d; }
  return s;
}

void elegirCandidato() {
  if (modo == 1) {                     // figura: el siguiente punto de la curva
    if (fi > fTotal) { terminado = true; return; }
    puntoCorazon(fi, pc);
    kPhi = -3; kMax = 3;
    anchoPhi = false;
    hayMejor = false;
    mejorC = 1e9f;
    buscando = true;
    return;
  }
  float c[3] = {CEN[0] - gp[0], CEN[1] - gp[1], CEN[2] - gp[2]};
  normalizar(c);
  if (intentos == 0) {                 // sigue casi derecho, con un pequeno giro al azar
    for (int i = 0; i < 3; i++) dc[i] = gd[i] + giro * azar();
  } else if (intentos < 12) {          // no se pudo: prueba otra direccion, con tendencia al centro
    for (int i = 0; i < 3; i++) dc[i] = gd[i] + 0.25f * intentos * (azar() + c[i]);
  } else {                             // atascado: da media vuelta
    for (int i = 0; i < 3; i++) dc[i] = -gd[i] + 0.3f * azar();
    intentos = 1;
  }
  float e = enZona(gp);                // cerca del borde: lo empuja de a poco hacia adentro
  if (e > 0.5f) for (int i = 0; i < 3; i++) dc[i] += 1.5f * (e - 0.5f) * c[i];
  normalizar(dc);
  for (int i = 0; i < 3; i++) pc[i] = gp[i] + paso * dc[i];
  if (enZona(pc) > 1.0f) { intentos++; fallos++; return; }
  kPhi = -5; kMax = 5;
  hayMejor = false;
  mejorC = 1e9f;
  buscando = true;
}

// Hace UNA unidad de trabajo (~8 ms). Devuelve false si no hay nada que hacer.
bool trabajarGenerador() {
  if (terminado || nNodos >= iSeg + NB) return false;   // terminado o buffer lleno
  if (!buscando) { elegirCandidato(); return true; }
  const float *qu = nodo(nNodos - 1).q;
  float sols[4][4];
  int n = kin::todas(pc[0], pc[1], pc[2], gphi + 3.0f * kPhi, sols);
  for (int s = 0; s < n; s++) {
    float sj = kin::salto(sols[s], qu);
    if (sj >= saltoMax) continue;
    float c = kin::costo(sols[s]) + 0.5f * sj;   // centrada y sin saltos
    if (c < mejorC) {
      mejorC = c;
      hayMejor = true;
      mejorPhi = gphi + 3.0f * kPhi;
      for (int j = 0; j < 4; j++) mejorQ[j] = sols[s][j];
    }
  }
  if (++kPhi <= kMax) return true;
  bool ok = hayMejor && kin::caminoSeguro(qu, mejorQ, 4);
  if (!ok && modo == 1 && !anchoPhi) {   // figura: reintenta con phi en +-45 grados
    anchoPhi = true;
    kPhi = -15; kMax = 15;
    hayMejor = false;
    mejorC = 1e9f;
    return true;
  }
  buscando = false;
  if (!ok && modo == 1) {               // no se puede seguir la figura: termina ahi, suave
    Serial.println(F("No alcanzo a seguir la figura: termino aqui."));
    terminado = true;
    return true;
  }
  if (ok) {
    float d = sqrtf(sq(pc[0] - gp[0]) + sq(pc[1] - gp[1]) + sq(pc[2] - gp[2]));
    agregarNodo(mejorQ, d);
    fi++;
    for (int i = 0; i < 3; i++) { gp[i] = pc[i]; gd[i] = dc[i]; }
    gphi = mejorPhi;
    intentos = 0;
    fallos = 0;
  } else { intentos++; fallos++; }
  return true;
}

// ---------- movimiento libre ----------
void imprimirPos();

void recorrer(float segundos);

void libre(float segundos) {
  // llevar la punta a la zona, si no esta
  float p[3];
  kin::fk(q, p);
  if (enZona(p) > 0.8f) {
    Serial.println(F("Llevando la punta a la zona de trabajo..."));
    if (!irPunto(CEN[0], CEN[1], CEN[2])) return;
  }
  modo = 0;
  paso = constrain(velMm * 0.5f, 8.0f, 16.0f);
  giro = 0.35f * paso / 8.0f;
  saltoMax = 1.25f * paso;
  recorrer(segundos);
}

void corazon(int vueltas) {
  float p[3];
  puntoCorazon(0, p);
  Serial.println(F("Yendo al inicio del corazon..."));
  if (!irPunto(p[0], p[1], p[2])) return;
  modo = 1;
  fi = 1;
  fTotal = NF * vueltas;   // termina donde empezo
  saltoMax = 15.0f;
  recorrer(0);
}

// recorre la trayectoria que arma el generador (libre o figura), con movimiento suave
void recorrer(float segundos) {
  float p[3];
  kin::fk(q, p);
  nNodos = 0; iSeg = 0; buscando = false; intentos = 0; fallos = 0; terminado = false;
  agregarNodo(q, 0);
  for (int i = 0; i < 3; i++) gp[i] = p[i];
  gphi = kin::phiDe(q);
  gd[0] = azar(); gd[1] = azar(); gd[2] = 0.5f * azar();
  normalizar(gd);

  Serial.println(F("En marcha. Texto + Enter = frenar suave.  x + Enter o boton = PARO."));
  float tau = 0, kObj = 0, kLimS = 0, meta = 1;
  unsigned long t0 = millis(), sig = t0, ultImp = t0;
  while (Serial.available()) Serial.read();

  while (true) {
    uint8_t paro = revisarParo();
    if (paro == 2) { avisarParo(); break; }
    // velocidad: rampa de arranque/frenado y freno si el calculo va atrasado
    if (paro == 1 || (segundos > 0 && millis() - t0 > (unsigned long)(segundos * 1000.0f))) {
      if (meta > 0) Serial.println(F("Frenando... ('x' + Enter para parar de golpe)"));
      meta = 0;
    }
    if (fallos > 60) {
      if (meta > 0) Serial.println(F("No encuentro como seguir. Frenando..."));
      meta = 0;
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
    if (terminado && nNodos >= 2 && tau >= tMax) meta = 0, kObj = 0;   // figura completa

    if (nNodos >= 2) {
      float r[4];
      evaluar(iSeg, tau, r);
      if (!kin::seguro(r)) { Serial.println(F("ALTO: postura no segura. Se queda quieto.")); break; }
      aplicar(r);
    }
    if (meta == 0 && kObj <= 0) {
      imprimirPos();
      Serial.println(F("Volviendo a home (ahi los servos casi no hacen fuerza)..."));
      const float h[4] = {0, 0, 0, 0};
      irPostura(h);
      break;
    }

    if (millis() - ultImp > 1000) {   // telemetria corta, 1 vez por segundo
      ultImp = millis();
      kin::fk(q, p);
      Serial.print(p[0], 0); Serial.print(' '); Serial.print(p[1], 0); Serial.print(' '); Serial.println(p[2], 0);
    }
    // usar el tiempo libre del cuadro para calcular los puntos siguientes
    while ((long)(sig + DT_MS - millis()) > 12) {
      if (!trabajarGenerador()) break;
    }
    esperarCuadro(sig);
  }
  imprimirPos();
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

void ayuda() {
  Serial.println(F("--- PARTICULA LIBRE ---"));
  Serial.println(F("libre             la punta deambula hasta que escribas algo + Enter"));
  Serial.println(F("libre S           igual, durante S segundos"));
  Serial.println(F("corazon           dibuja un corazon (2 vueltas) frente al robot"));
  Serial.println(F("corazon N         igual, N vueltas"));
  Serial.println(F("vel N             velocidad de la punta en mm/s (3 a 40, inicial 40)"));
  Serial.println(F("home              volver a la postura recta y vertical"));
  Serial.println(F("ir x y z          llevar la punta a (x,y,z) mm"));
  Serial.println(F("q b h c m         mover a angulos (grados)"));
  Serial.println(F("pos               posicion actual"));
  Serial.println(F("--- PARADAS ---"));
  Serial.println(F("texto + Enter     (durante libre) frena suave"));
  Serial.println(F("x + Enter / boton D2   PARO INMEDIATO, mantiene la postura"));
  Serial.println(F("soltar            servos sin fuerza (sostener el brazo)"));
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_PARO, INPUT_PULLUP);
  pwm.begin();
  pwm.setOscillatorFrequency(27000000);   // igual que al calibrar
  pwm.setPWMFreq(50);
  Wire.setClock(400000);
  delay(10);
  randomSeed(analogRead(A2) ^ (analogRead(A3) << 5) ^ micros());

  // los +-80 grados de cada junta deben caber en 500-2500 us
  for (int j = 0; j < 4; j++) {
    float a = US0[j] + (US90[j] - US0[j]) * 80.0f / 90.0f, b = 2.0f * US0[j] - a;
    if (min(a, b) < US_MIN || max(a, b) > US_MAX) {
      Serial.print(F("AVISO: la junta ")); Serial.print(j);
      Serial.println(F(" no llega a +-80 grados dentro de 500-2500 us."));
    }
  }
  aplicar(q);   // arranca en home
  delay(500);
  soltarBase();
  Serial.println(F("Particula libre lista. Escribe 'ayuda'."));
}

char buf[48];
uint8_t nbuf = 0;

void comando(char *s) {
  char *cmd = strtok(s, " ");
  if (!cmd) return;
  float a[4] = {0, 0, 0, 0};
  int na = 0;
  char *t;
  while (na < 4 && (t = strtok(NULL, " ")) != NULL) a[na++] = atof(t);

  if (!strcmp(cmd, "ayuda")) { ayuda(); return; }
  if (!strcmp(cmd, "soltar")) {
    for (int j = 0; j < 4; j++) pwm.setPWM(CANAL[j], 0, 4096);   // salida apagada del todo
    suelto = true;
    Serial.println(F("Servos SUELTOS. Para retomar: pon el brazo recto y vertical con la mano y escribe 'home'."));
    return;
  }
  if (suelto) {
    if (!strcmp(cmd, "home")) {
      const float h[4] = {0, 0, 0, 0};
      aplicar(h);   // salta directo a home: el brazo debe estar ya cerca
      suelto = false;
      imprimirPos();
    } else Serial.println(F("Servos sueltos: pon el brazo recto y vertical y escribe 'home'."));
    return;
  }
  if (!strcmp(cmd, "x")) Serial.println(F("Ya esta quieto."));
  else if (!strcmp(cmd, "libre")) libre(na >= 1 ? a[0] : 0);
  else if (!strcmp(cmd, "corazon")) corazon(na >= 1 ? constrain((int)a[0], 1, 20) : 2);
  else if (!strcmp(cmd, "vel") && na == 1) {
    velMm = constrain(a[0], 3.0f, 40.0f);
    Serial.print(F("vel = ")); Serial.print(velMm, 0); Serial.println(F(" mm/s"));
  }
  else if (!strcmp(cmd, "home")) { const float h[4] = {0, 0, 0, 0}; if (irPostura(h)) imprimirPos(); }
  else if (!strcmp(cmd, "ir") && na == 3) { if (irPunto(a[0], a[1], a[2])) imprimirPos(); }
  else if (!strcmp(cmd, "q") && na == 4) { if (irPostura(a)) imprimirPos(); }
  else if (!strcmp(cmd, "pos")) imprimirPos();
  else Serial.println(F("Comando no reconocido. Escribe 'ayuda'."));
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r') continue;
    if (c != '\n' && nbuf < sizeof(buf) - 1) { buf[nbuf++] = c; continue; }
    buf[nbuf] = 0;
    nbuf = 0;
    if (buf[0]) {
      comando(buf);
      if (!suelto) soltarBase();   // quieto: base sin pulso
    }
  }
}
