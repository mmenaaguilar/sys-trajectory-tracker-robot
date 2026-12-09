// Simulacion minima del entorno Arduino para correr el sketch en la PC.
#pragma once
#include <cstdint>
#include <cmath>
#include <cstring>
#include <cstdlib>
#include <cstdio>
#include <string>
#include <deque>
#include <vector>
#include <functional>

typedef uint8_t byte;
typedef bool boolean;
class __FlashStringHelper;
#define F(x) (reinterpret_cast<const __FlashStringHelper *>(x))
#define PI 3.1415926535897932384626433832795f
#define LOW 0
#define HIGH 1
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
static const uint8_t A0 = 14;
static const uint8_t A1 = 15;
static const uint8_t A2 = 16;
static const uint8_t A3 = 17;
static const uint8_t A4 = 18;
static const uint8_t A5 = 19;
#define constrain(amt, low, high) ((amt) < (low) ? (low) : ((amt) > (high) ? (high) : (amt)))
#define min(a, b) ((a) < (b) ? (a) : (b))
#define max(a, b) ((a) > (b) ? (a) : (b))
#define sq(x) ((x) * (x))

using std::fabs;
using std::lroundf;

// --- estado simulado (definido en sim_main.cpp) ---
extern uint64_t sim_us;
void sim_tick();                    // avanza el reloj y procesa eventos
extern int sim_pin[20];             // nivel de cada pin de entrada (1 = alto)
extern int sim_analog[20];          // valor ADC
extern int sim_out[20];             // salidas digitales
extern int sim_mode[20];

inline unsigned long millis() { sim_tick(); return (unsigned long)(sim_us / 1000); }
inline unsigned long micros() { sim_tick(); return (unsigned long)sim_us; }
void delay(unsigned long ms);
inline void pinMode(uint8_t p, uint8_t m) { sim_mode[p] = m; }
inline int digitalRead(uint8_t p) { sim_tick(); return sim_pin[p]; }
inline void digitalWrite(uint8_t p, int v) { sim_out[p] = v ? 1 : 0; }
inline int analogRead(uint8_t p) {
  sim_us += 110;   // un analogRead tarda ~110 us en el Uno
  int v = sim_analog[p];
  if (v < 0) return sim_mode[p] == INPUT_PULLUP ? 1023 : 300 + (rand() % 400);   // desconectado
  return v;
}
inline long random(long a, long b) { return a + rand() % (b - a); }
inline void randomSeed(unsigned long s) { srand(s); }

class SimSerial {
 public:
  std::deque<char> rx;          // buffer de recepcion (63 bytes como el Uno)
  std::string txLine;
  void begin(long) {}
  int available() { sim_tick(); return (int)rx.size(); }
  int read() {
    sim_tick();
    if (rx.empty()) return -1;
    char c = rx.front(); rx.pop_front(); return (unsigned char)c;
  }
  int peek() { return rx.empty() ? -1 : (unsigned char)rx.front(); }
  void put(const std::string &s);
  void print(const char *s) { put(s); }
  void print(const __FlashStringHelper *s) { put((const char *)s); }
  void print(char c) { put(std::string(1, c)); }
  void print(int v) { put(std::to_string(v)); }
  void print(long v) { put(std::to_string(v)); }
  void print(unsigned int v) { put(std::to_string(v)); }
  void print(unsigned long v) { put(std::to_string(v)); }
  void print(double v, int d = 2) { char b[40]; snprintf(b, 40, "%.*f", d, v); put(b); }
  void print(uint8_t v) { put(std::to_string((int)v)); }
  template <class T> void println(T v) { print(v); put("\n"); }
  void println(double v, int d) { print(v, d); put("\n"); }
  void println() { put("\n"); }
};
extern SimSerial Serial;
