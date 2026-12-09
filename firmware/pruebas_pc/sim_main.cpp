// Corre EstacionBrazo.ino en la PC con reloj simulado.
// Uso: sim guion.txt salida.csv
// guion: lineas "t_ms comando ...":  serial <texto> | pin N V | analog N V | tray archivo | end
#include <fstream>
#include <sstream>
#include <iostream>
#include <array>
#include <algorithm>
#include <thread>
#include <mutex>
#include <chrono>
#include "Arduino.h"
#include "Wire.h"
#include "EEPROM.h"
#include "Adafruit_PWMServoDriver.h"

uint64_t sim_us = 0;
int sim_pin[20], sim_analog[20], sim_out[20], sim_mode[20], sim_servo_us[16];
SimSerial Serial;
SimWire Wire;
SimEEPROM EEPROM;
#define SIM_COSTO(us) (sim_us += (us))

#include "EstacionBrazo.ino"

struct Evento { uint64_t t; std::string cmd, arg; };
static std::vector<Evento> guion;
static size_t iEv = 0;
static std::deque<std::pair<uint64_t, char>> pendRx;   // bytes por llegar (instante)
static uint64_t ultByte = 0;
static std::vector<std::array<float, 3>> trayPts;
static size_t iTray = 0;
static FILE *csv;
static uint64_t sigFrame = 0, fin_us = 0;
static int perdidos = 0;
static bool enTick = false;
// modo vivo: reloj real, stdin/stdout hacen de puerto serie (para probar la web contra el firmware)
static bool vivo = false;
static std::mutex mtx;
static std::deque<std::string> entrada;
static std::chrono::steady_clock::time_point t0;
static uint64_t sigPausa = 0;

static void enviar(const std::string &s, uint64_t cuando) {
  // 115200 baudios: ~87 us por byte
  uint64_t t = cuando > ultByte ? cuando : ultByte;
  for (char c : s) { t += 87; pendRx.push_back({t, c}); }
  ultByte = t;
}

void SimSerial::put(const std::string &s) {
  sim_us += 87 * s.size() / 4;   // escribir en el buffer de salida cuesta algo
  for (char c : s) {
    if (c == '\n') {
      if (vivo) { printf("%s\n", txLine.c_str()); fflush(stdout); txLine.clear(); continue; }
      printf("[%9.3f] %s\n", sim_us / 1e6, txLine.c_str());
      if (txLine.rfind("#N ", 0) == 0) {   // la "web" responde con puntos
        int k = atoi(txLine.c_str() + 3);
        std::string r;
        for (int i = 0; i < k; i++) {
          if (iTray < trayPts.size()) {
            char b[64];
            snprintf(b, 64, "p %.1f %.1f %.1f\n", trayPts[iTray][0], trayPts[iTray][1], trayPts[iTray][2]);
            r += b;
            iTray++;
          } else { r += "fin\n"; break; }
        }
        enviar(r, sim_us + 4000);   // latencia USB + navegador
      }
      txLine.clear();
    } else txLine += c;
  }
}

void delay(unsigned long ms) {
  uint64_t f = sim_us + ms * 1000ULL;
  while (sim_us < f) { sim_us += 50; sim_tick(); }
}

void sim_tick() {
  if (enTick) return;
  enTick = true;
  sim_us += 4;
  if (vivo) {
    { std::lock_guard<std::mutex> l(mtx); while (!entrada.empty()) { enviar(entrada.front(), sim_us); entrada.pop_front(); } }
    if (sim_us >= sigPausa) {   // no adelantarse al reloj real
      sigPausa = sim_us + 1000;
      auto real = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now() - t0).count();
      if ((int64_t)sim_us > real) std::this_thread::sleep_for(std::chrono::microseconds((int64_t)sim_us - real));
    }
  }
  while (iEv < guion.size() && guion[iEv].t <= sim_us) {
    Evento &e = guion[iEv++];
    std::istringstream is(e.arg);
    if (e.cmd == "serial") enviar(e.arg + "\n", sim_us);
    else if (e.cmd == "pin") { int n, v; is >> n >> v; sim_pin[n] = v; }
    else if (e.cmd == "analog") { int n, v; is >> n >> v; sim_analog[n] = v; }
    else if (e.cmd == "tray") {
      std::ifstream f(e.arg); float x, y, z; trayPts.clear(); iTray = 0;
      while (f >> x >> y >> z) trayPts.push_back({x, y, z});
      printf("[sim] %zu puntos de trayectoria cargados\n", trayPts.size());
    } else if (e.cmd == "end") fin_us = sim_us;
  }
  while (!pendRx.empty() && pendRx.front().first <= sim_us) {
    if (Serial.rx.size() < 63) Serial.rx.push_back(pendRx.front().second);
    else perdidos++;
    pendRx.pop_front();
  }
  if (!vivo && sim_us >= sigFrame) {
    sigFrame += 20000;
    fprintf(csv, "%.3f,%.3f,%.3f,%.3f,%.3f,%d,%d,%d,%d,%d,%d,%d,%d\n", sim_us / 1e6, q[0], q[1], q[2], q[3],
            sim_servo_us[0], sim_servo_us[1], sim_servo_us[2], sim_servo_us[3],
            sim_out[8], sim_out[9], sim_out[10], sim_out[11]);
  }
  if (fin_us && sim_us > fin_us) {
    fclose(csv);
    printf("[sim] fin. bytes perdidos en la recepcion: %d\n", perdidos);
    exit(0);
  }
  enTick = false;
}

int main(int argc, char **argv) {
  for (int i = 0; i < 20; i++) { sim_pin[i] = 1; sim_analog[i] = -1; }
  if (argc > 1 && std::string(argv[1]) == "--vivo") {
    vivo = true; t0 = std::chrono::steady_clock::now();
    std::thread([] {
      std::string l;
      while (std::getline(std::cin, l)) { if (!l.empty() && l.back() == '\r') l.pop_back(); std::lock_guard<std::mutex> g(mtx); entrada.push_back(l + "\n"); }
      exit(0);
    }).detach();
    setup();
    while (true) loop();
  }
  std::ifstream g(argv[1]);
  std::string linea;
  while (std::getline(g, linea)) {
    if (linea.empty() || linea[0] == '/') continue;
    std::istringstream is(linea);
    double t; std::string c, a;
    is >> t >> c; std::getline(is, a);
    if (!a.empty() && a[0] == ' ') a.erase(0, 1);
    guion.push_back({(uint64_t)(t * 1000), c, a});
  }
  csv = fopen(argv[2], "w");
  fprintf(csv, "t,q0,q1,q2,q3,us0,us1,us2,us3,led_xy,led_z,led_repro,led_punta\n");
  setup();
  while (true) loop();
}
