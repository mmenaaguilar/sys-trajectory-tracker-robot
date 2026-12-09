// Botones de la consola, con antirrebote. Va en un .h aparte porque el Arduino IDE declara
// las funciones del .ino arriba de todo, antes de los struct definidos en el .ino.
#pragma once
#include <Arduino.h>

struct Boton {
  uint8_t pin;
  bool abajo;           // estado estable (true = apretado)
  bool crudo;           // ultima lectura
  bool largoAvisado;    // ya se aviso la presion larga
  unsigned long tCambio, tAbajo;
};

enum { B_NADA = 0, B_APRETO = 1, B_CORTO = 2, B_LARGO = 3 };

inline void iniciarBoton(Boton &b, uint8_t pin) {
  b.pin = pin;
  pinMode(pin, INPUT_PULLUP);   // pulsador entre el pin y GND: no necesita resistencia
  b.abajo = b.crudo = digitalRead(pin) == LOW;
  b.largoAvisado = true;        // si arranca apretado, no cuenta como presion
  b.tCambio = b.tAbajo = millis();
}

// B_APRETO al apretar, B_CORTO al soltar (si no fue larga), B_LARGO una vez tras largoMs apretado
inline uint8_t leerBoton(Boton &b, unsigned long largoMs) {
  bool c = digitalRead(b.pin) == LOW;
  unsigned long t = millis();
  if (c != b.crudo) { b.crudo = c; b.tCambio = t; }
  uint8_t ev = B_NADA;
  if (c != b.abajo && t - b.tCambio >= 25) {
    b.abajo = c;
    if (c) { b.tAbajo = t; b.largoAvisado = false; ev = B_APRETO; }
    else if (!b.largoAvisado) ev = B_CORTO;
  }
  if (b.abajo && !b.largoAvisado && t - b.tAbajo >= largoMs) { b.largoAvisado = true; ev = B_LARGO; }
  return ev;
}
