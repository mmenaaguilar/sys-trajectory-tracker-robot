// Cinematica del brazo (Grippy Bot adaptado a SG90). Sin dependencias de Arduino:
// se puede compilar tambien en la PC para probar.
//
// Ejes del mundo: origen en la mesa bajo el eje del servo de la base, Z hacia arriba,
// X hacia el frente del robot. Unidades: mm y grados.
//
// Angulos q (grados), todos 0 en la POSTURA DE CALIBRACION (brazo recto y vertical, mirando al frente):
//   q[0] base   : + gira a la izquierda (antihorario visto desde arriba)
//   q[1] hombro : + inclina el brazo hacia adelante
//   q[2] codo   : + dobla hacia adelante
//   q[3] muneca : + dobla hacia adelante
// phi = q1+q2+q3 = inclinacion de la punta respecto a la vertical (0 = arriba, 90 = horizontal, 180 = abajo)
#pragma once
#include <math.h>

namespace kin {

// medidas sacadas del modelo (cambiar H0 si al medir el eje del hombro queda a otra altura)
const float A0 = 5.57f;    // eje del hombro, adelante del eje de la base
const float H0 = 49.95f;   // altura del eje del hombro sobre la mesa
const float L1 = 55.2f;    // hombro -> codo
const float L2 = 50.2f;    // codo -> muneca
// L3: muneca -> punta. Se define en el sketch (L3_PUNTA) para cambiarlo al montar el LED.
#ifndef L3_PUNTA
#define L3_PUNTA 89.1f
#endif
const float L3 = L3_PUNTA;
const float DLAT = -3.4f;  // desplazamiento lateral de la punta respecto al plano del brazo

const float QMIN = -80.0f, QMAX = 80.0f;   // servo de 10 a 170 grados
// zona segura (validada contra el modelo 3D): todo el brazo >= ZMIN sobre la mesa, y sin
// bajar de ZBASE dentro de RBASE alrededor de la base
const float ZMIN = 12.0f, RBASE = 45.0f, ZBASE = 50.0f;

const float D2R = 0.017453292519943f, R2D = 57.29577951308232f;

inline void fk(const float q[4], float p[3]) {
  float a1 = q[1] * D2R, a12 = (q[1] + q[2]) * D2R, a123 = (q[1] + q[2] + q[3]) * D2R;
  float r = A0 + L1 * sinf(a1) + L2 * sinf(a12) + L3 * sinf(a123);
  float z = H0 + L1 * cosf(a1) + L2 * cosf(a12) + L3 * cosf(a123);
  float c = cosf(q[0] * D2R), s = sinf(q[0] * D2R);
  p[0] = r * c - DLAT * s;
  p[1] = r * s + DLAT * c;
  p[2] = z;
}

// comprueba limites de cada servo y que el brazo no toque la mesa ni la base
inline bool seguro(const float q[4]) {
  for (int i = 0; i < 4; i++)
    if (q[i] < QMIN - 0.01f || q[i] > QMAX + 0.01f) return false;
  float a[3] = {q[1] * D2R, (q[1] + q[2]) * D2R, (q[1] + q[2] + q[3]) * D2R};
  const float L[3] = {L1, L2, L3};
  float x = A0, z = H0;
  for (int k = 0; k < 3; k++) {
    for (int f = 1; f <= 2; f++) {  // mitad y extremo de cada eslabon
      float xx = x + 0.5f * f * L[k] * sinf(a[k]);
      float zz = z + 0.5f * f * L[k] * cosf(a[k]);
      if (zz < ZMIN) return false;
      if (fabsf(xx) < RBASE && zz < ZBASE) return false;
    }
    x += L[k] * sinf(a[k]);
    z += L[k] * cosf(a[k]);
  }
  return true;
}

inline float norm180(float a) {
  while (a > 180.0f) a -= 360.0f;
  while (a < -180.0f) a += 360.0f;
  return a;
}

// Todas las soluciones SEGURAS para el punto (x,y,z) con la punta inclinada phi grados respecto
// a la vertical, medido hacia AFUERA de la base (0 = arriba, 90 = horizontal, 180 = abajo).
// Ramas: brazo hacia adelante o inclinado hacia atras por encima de la base, codo a un lado u otro.
// Escribe hasta 4 soluciones en sols y devuelve cuantas hay.
inline int todas(float x, float y, float z, float phi, float sols[4][4]) {
  int n = 0;
  float rho2 = x * x + y * y;
  if (rho2 <= DLAT * DLAT) return 0;
  float rabs = sqrtf(rho2 - DLAT * DLAT);
  for (int lado = 0; lado < 2; lado++) {
    float r = lado == 0 ? rabs : -rabs;            // radio en el plano del brazo
    float ph = (lado == 0 ? phi : -phi) * D2R;     // la punta sigue apuntando hacia afuera
    float q0 = norm180((atan2f(y, x) - atan2f(DLAT, r)) * R2D);
    float u = r - A0 - L3 * sinf(ph);   // muneca relativa al hombro (horizontal)
    float v = z - H0 - L3 * cosf(ph);   // (vertical)
    float c2 = (u * u + v * v - L1 * L1 - L2 * L2) / (2.0f * L1 * L2);
    if (c2 > 1.0f || c2 < -1.0f) continue;
    float beta = atan2f(u, v);
    for (int sol = 0; sol < 2; sol++) {
      float a2 = acosf(c2) * (sol == 0 ? 1.0f : -1.0f);
      float a1 = beta - atan2f(L2 * sinf(a2), L1 + L2 * cosf(a2));
      float t[4] = {q0, a1 * R2D, a2 * R2D, 0};
      t[3] = ph * R2D - t[1] - t[2];
      if (seguro(t)) {
        for (int i = 0; i < 4; i++) sols[n][i] = t[i];
        n++;
      }
    }
  }
  return n;
}

// que tan lejos de los limites esta una postura (mas chico = mas centrado)
inline float costo(const float t[4]) {
  float c = 0;
  for (int i = 1; i < 4; i++) {
    float d = fabsf(t[i]);
    if (d > c) c = d;
  }
  return c;
}

inline float salto(const float a[4], const float b[4]) {
  float s = 0;
  for (int i = 0; i < 4; i++) {
    float d = fabsf(a[i] - b[i]);
    if (d > s) s = d;
  }
  return s;
}

// inclinacion de la punta (hacia afuera) de una postura
inline float phiDe(const float t[4]) {
  float a1 = t[1] * D2R, a12 = (t[1] + t[2]) * D2R, a123 = (t[1] + t[2] + t[3]) * D2R;
  float r = A0 + L1 * sinf(a1) + L2 * sinf(a12) + L3 * sinf(a123);
  float s = t[1] + t[2] + t[3];
  return r >= 0 ? s : -s;
}

// Para ir a un punto (reposicionar): la solucion mas centrada de todas (phi de -180 a 180).
inline bool ikCentrado(float x, float y, float z, float q[4], float &phiOut) {
  float sols[4][4], mejor = 1e9f;
  bool hay = false;
  for (int k = -60; k <= 60; k++) {
    float phi = 3.0f * k;
    int n = todas(x, y, z, phi, sols);
    for (int s = 0; s < n; s++) {
      float c = costo(sols[s]);
      if (c < mejor) {
        mejor = c;
        hay = true;
        phiOut = phi;
        for (int i = 0; i < 4; i++) q[i] = sols[s][i];
      }
    }
  }
  return hay;
}

// Para seguir una trayectoria: entre las soluciones con phi cerca del anterior (+-15 grados) y que
// no muevan ningun servo mas de pasoMax, elige la mas centrada. Si no hay ninguna (la rama llego
// a un limite), toma la de menor salto en todo el rango.
inline bool ikSeguir(float x, float y, float z, const float qPrev[4], float phiPrev,
                     float q[4], float &phiOut, float pasoMax = 8.0f) {
  float sols[4][4], mejor = 1e9f;
  bool hay = false;
  for (int k = -5; k <= 5; k++) {
    float phi = phiPrev + 3.0f * k;
    int n = todas(x, y, z, phi, sols);
    for (int s = 0; s < n; s++) {
      if (salto(sols[s], qPrev) >= pasoMax) continue;
      float c = costo(sols[s]);
      if (c < mejor) {
        mejor = c;
        hay = true;
        phiOut = phi;
        for (int i = 0; i < 4; i++) q[i] = sols[s][i];
      }
    }
  }
  if (hay) return true;
  for (int k = -60; k <= 60; k++) {
    float phi = 3.0f * k;
    int n = todas(x, y, z, phi, sols);
    for (int s = 0; s < n; s++) {
      float j = salto(sols[s], qPrev);
      if (j < mejor) {
        mejor = j;
        hay = true;
        phiOut = phi;
        for (int i = 0; i < 4; i++) q[i] = sols[s][i];
      }
    }
  }
  return hay;
}

// comprueba que el movimiento en linea recta de juntas de qa a qb no pase por posturas inseguras
inline bool caminoSeguro(const float qa[4], const float qb[4], int n = 20) {
  for (int k = 0; k <= n; k++) {
    float t[4], f = (float)k / n;
    for (int i = 0; i < 4; i++) t[i] = qa[i] + (qb[i] - qa[i]) * f;
    if (!seguro(t)) return false;
  }
  return true;
}

}  // namespace kin
