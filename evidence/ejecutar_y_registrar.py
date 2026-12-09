"""Envia una trayectoria quintica al Arduino y guarda la telemetria en CSV.

Uso:  python ejecutar_y_registrar.py PUERTO q1 q2 q3 q4 T_ms salida.csv
      (angulos articulares en grados respecto a la postura de calibracion)
"""
import sys
import csv
import time
import serial  # pyserial


def main():
    puerto, *qs, T, salida = sys.argv[1:]
    q = [float(v) for v in qs]
    if len(q) != 4:
        sys.exit('Se requieren 4 angulos articulares.')
    con = serial.Serial(puerto, 115200, timeout=1)
    time.sleep(2.0)                       # el Uno se reinicia al abrir el puerto
    con.reset_input_buffer()
    print(f'Trayectoria a q = {q} en {T} ms. Zona despejada y corte de energia a mano? [s/N] ', end='')
    if input().strip().lower() != 's':
        sys.exit('Cancelado.')
    con.write(f'quintica {q[0]} {q[1]} {q[2]} {q[3]} {T}\n'.encode())
    filas = []
    while True:
        linea = con.readline().decode(errors='ignore').strip()
        if not linea:
            continue
        if linea.startswith('INICIO'):
            continue
        if linea.startswith('FIN'):
            break
        if 'NO segura' in linea or 'calibra' in linea:
            sys.exit(linea)
        partes = linea.split(',')
        if len(partes) == 7:
            filas.append([float(p) for p in partes])
    with open(salida, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['t_ms', 'q1_ref', 'q2_ref', 'q3_ref', 'q4_ref', 'adc_hombro', 'adc_codo'])
        w.writerows(filas)
    print(f'{len(filas)} muestras guardadas en {salida}')


if __name__ == '__main__':
    main()
