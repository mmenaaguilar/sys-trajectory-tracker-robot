#pragma once
#include "Arduino.h"
extern int sim_servo_us[16];   // 0 = sin pulso
struct Adafruit_PWMServoDriver {
  Adafruit_PWMServoDriver(uint8_t = 0x40) {}
  bool begin() { return true; }
  void setOscillatorFrequency(long) {}
  void setPWMFreq(float) {}
  void setPWM(uint8_t ch, uint16_t on, uint16_t off) { sim_us += 250; if (off == 4096) sim_servo_us[ch] = 0; }
  void writeMicroseconds(uint8_t ch, uint16_t us) { sim_us += 250; sim_servo_us[ch] = us; }
};
