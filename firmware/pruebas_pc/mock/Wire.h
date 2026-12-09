#pragma once
#include "Arduino.h"
struct SimWire { void begin() {} void setClock(long) {} };
extern SimWire Wire;
