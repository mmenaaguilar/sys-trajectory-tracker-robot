#pragma once
#include "Arduino.h"
struct SimEEPROM {
  uint8_t mem[1024];
  SimEEPROM() { memset(mem, 0xFF, sizeof mem); }
  uint8_t read(int a) { return mem[a]; }
  void write(int a, uint8_t v) { mem[a] = v; sim_us += 3300; }
  void update(int a, uint8_t v) { if (mem[a] != v) write(a, v); }
  template <class T> T &get(int a, T &t) { memcpy(&t, mem + a, sizeof(T)); return t; }
  template <class T> const T &put(int a, const T &t) {
    const uint8_t *p = (const uint8_t *)&t;
    for (size_t i = 0; i < sizeof(T); i++) update(a + i, p[i]);
    return t;
  }
};
extern SimEEPROM EEPROM;
