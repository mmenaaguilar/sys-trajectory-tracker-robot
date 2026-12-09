"""Genera los resultados numericos (resultados.json) y las figuras del informe."""
import json, os
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import parametros_robot as P
import dinamica_4gdl as D
from trayectorias_4gdl import quintica, dinamica_inversa
from seguridad import segura
import seguidor_trayectoria as ST
import simulacion_ensayo as SE
from analisis_experimental import calibrar, errores

FIG = os.path.join(os.path.dirname(__file__), 'figuras')   # se generan al correr el script (no van al repositorio)
os.makedirs(FIG, exist_ok=True)
r = np.radians
R = {}
COL = ['tab:blue', 'tab:orange', 'tab:green', 'tab:red']
ETQ = ['q1 base', 'q2 hombro', 'q3 codo', 'q4 muñeca']

# ---- configuraciones y torque gravitacional --------------------------------------------
CONF = {'A': [0, 0, 0, 0], 'B': [0, 10, 80, 0], 'C': [0, 80, 10, 0]}
R['G'] = {k: D.G(r(v)).tolist() for k, v in CONF.items()}
R['tcp'] = {k: (D.tcp(r(v)) * 1000).tolist() for k, v in CONF.items()}
R['segura'] = {k: bool(segura(r(v))) for k, v in CONF.items()}
R['carga_C'] = {str(m): D.G(r(CONF['C']), m).tolist() for m in (0.01, 0.02, 0.05)}

# ---- verificacion del modelo en 200 posturas seguras -----------------------------------
rng = np.random.default_rng(1)
qs = []
while len(qs) < 200:
    q = rng.uniform(P.Q_MIN, P.Q_MAX)
    if segura(q):
        qs.append(q)
z = np.zeros(4)
R['verif'] = dict(
    asim=max(float(np.abs(D.M(q) - D.M(q).T).max()) for q in qs),
    eig_min=min(float(np.linalg.eigvalsh(D.M(q)).min()) for q in qs),
    tau_G=max(float(np.abs(D.tau(q, z, z) - D.G(q)).max()) for q in qs),
    diagM_A=np.diag(D.M(np.zeros(4))).tolist())

# ---- trayectoria quintica A -> F --------------------------------------------------------
QF = [45, 60, 30, -45]
R['QF'] = QF
R['tcpF'] = (D.tcp(r(QF)) * 1000).tolist()
R['camino_seguro'] = bool(all(segura(r(QF) * s) for s in np.linspace(0, 1, 201)))
R['tray'] = {}
for T in (8.0, 4.0):
    t, q, qd, qdd = quintica(r(CONF['A']), r(QF), T)
    for carga in (0.0, 0.05):
        tau = dinamica_inversa(q, qd, qdd, carga)
        g = np.array([D.G(a, carga) for a in q])
        clave = f'T{int(T)}_m{int(carga*1000)}'
        R['tray'][clave] = dict(qd=np.degrees(np.abs(qd).max(0)).tolist(), qdd=np.degrees(np.abs(qdd).max(0)).tolist(),
                                tau=np.abs(tau).max(0).tolist(), din=np.abs(tau - g).max(0).tolist())
        if (T, carga) in ((8.0, 0.0), (4.0, 0.05)):
            fig, ax = plt.subplots(4, 1, figsize=(7, 9), sharex=True)
            datos = (np.degrees(q), np.degrees(qd), np.degrees(qdd), tau)
            ylab = ('Posición (°)', 'Velocidad (°/s)', 'Aceleración (°/s²)', 'Torque (N·m)')
            for a_, d_, yl in zip(ax, datos, ylab):
                for j in range(4):
                    a_.plot(t, d_[:, j], color=COL[j], label=ETQ[j])
                a_.set_ylabel(yl); a_.grid(alpha=0.3)
            ax[0].legend(ncol=4, fontsize=8, loc='upper center', bbox_to_anchor=(0.5, 1.22))
            ax[-1].set_xlabel('Tiempo (s)')
            fig.tight_layout()
            fig.savefig(os.path.join(FIG, f'trayectoria_{clave}.png'), dpi=150); plt.close(fig)
    if T == 8.0:
        import csv
        with open(os.path.join(os.path.dirname(__file__), 'simulacion_4gdl.csv'), 'w', newline='') as f:
            w = csv.writer(f); w.writerow(['t_s'] + [f'q{j+1}_deg' for j in range(4)] + [f'tau{j+1}_Nm' for j in range(4)])
            tau0 = dinamica_inversa(q, qd, qdd, 0.0)
            for k in range(len(t)):
                w.writerow([round(t[k], 3)] + list(np.round(np.degrees(q[k]), 4)) + list(np.round(tau0[k], 6)))

# ---- seguidor de trayectorias cartesianas: circulo horizontal ----------------------------
cx, cz, Rc = 110.0, 130.0, 40.0
pts = [np.array((cx + Rc * np.cos(a), Rc * np.sin(a), cz)) for a in np.radians(np.arange(0, 361, 3))]
Qc, Xc = ST.trazar(pts)
R['circulo'] = dict(pasos=len(Qc), salto=float(np.abs(np.diff(Qc, axis=0)).max()),
                    err_r=float(np.abs(np.hypot(Xc[:, 0] - cx, Xc[:, 1]) - Rc).max()),
                    err_z=float(np.abs(Xc[:, 2] - cz).max()), q_ini=Qc[0].tolist(), qmax=np.abs(Qc).max(0).tolist())
fig = plt.figure(figsize=(11, 5))
gs = fig.add_gridspec(1, 2, width_ratios=[1.25, 1])
ax = fig.add_subplot(gs[0], projection='3d')
ax.plot(Xc[:, 0], Xc[:, 1], Xc[:, 2], color='tab:red', lw=2, label='Punta (TCP)')
for k in range(0, len(Qc), 30):
    Ts = D.marcos(r(Qc[k]))
    pts3 = np.array([Ts[i][:3, 3] * 1000 for i in range(5)])
    ax.plot(pts3[:, 0], pts3[:, 1], pts3[:, 2], color='0.4', lw=1.2, marker='o', ms=2.5)
ax.set_xlabel('X (mm)'); ax.set_ylabel('Y (mm)'); ax.set_zlabel('Z (mm)'); ax.set_zlim(0, 250)
ax.set_box_aspect((1, 1, 1.1), zoom=1.15); ax.set_xlim(-30, 170); ax.set_ylim(-100, 100); ax.view_init(20, -62); ax.legend(fontsize=9, loc='upper left')
ax2 = fig.add_subplot(gs[1])
s = np.arange(len(Qc)) * 2.0
for j in range(4):
    ax2.plot(s, Qc[:, j], color=COL[j], label=ETQ[j])
ax2.set_xlabel('Recorrido de la punta (mm)'); ax2.set_ylabel('Ángulo articular (°)'); ax2.grid(alpha=0.3); ax2.legend(fontsize=8)
fig.tight_layout(); fig.savefig(os.path.join(FIG, 'seguidor_circulo.png'), dpi=150); plt.close(fig)

# ---- ensayo de seguimiento (hombro y codo) ----------------------------------------------
cal = SE.calibracion('hombro')
cal_c = SE.calibracion('codo', 2)
R['cal'] = dict(hombro=[float(cal[0.0]), float(cal[90.0])], codo=[float(cal_c[0.0]), float(cal_c[90.0])])
rng = np.random.default_rng(5)
filas = []
for nombre, c, sen in (('Hombro', cal, 'hombro'), ('Codo', cal_c, 'codo')):
    for qv in (30.0, 45.0, 60.0):
        adc = SE.adc_pot(qv, rng, sen)
        est = float(calibrar(adc, c[0.0], c[90.0]))
        filas.append([nombre, qv, float(adc), est, est - qv])
R['verif_cal'] = filas
R['ensayos'] = {}
for T in (8.0, 4.0):
    for carga in (0.0, 0.01):
        reg = SE.ensayo(CONF['A'], QF, T, carga, semilla=int(T * 10 + carga * 1000))
        t = reg[:, 0] / 1000
        qh = calibrar(reg[:, 5], *R['cal']['hombro']); qc = calibrar(reg[:, 6], *R['cal']['codo'])
        _, rh, mh = errores(reg[:, 2], qh); _, rc, mc = errores(reg[:, 3], qc)
        R['ensayos'][f'T{int(T)}_m{int(carga*1000)}'] = dict(rmse_h=rh, max_h=mh, rmse_c=rc, max_c=mc)
        np.savetxt(os.path.join(os.path.dirname(__file__), f'ensayo_modelo_T{int(T)}_m{int(carga*1000)}.csv'), reg, delimiter=',',
                   header='t_ms,q1_ref,q2_ref,q3_ref,q4_ref,adc_hombro,adc_codo', comments='', fmt='%.2f')
        if T == 4.0 and carga == 0.0:
            for nom, ref, med, arch in (('Hombro', reg[:, 2], qh, 'error_hombro.png'), ('Codo', reg[:, 3], qc, 'error_codo.png')):
                f2, a2 = plt.subplots(2, 1, figsize=(7, 5), sharex=True)
                a2[0].plot(t, ref, label='Referencia'); a2[0].plot(t, med, label='Medición')
                a2[0].set_ylabel('Ángulo q (°)'); a2[0].legend(); a2[0].grid(alpha=0.3)
                a2[1].plot(t, ref - med, color='tab:red'); a2[1].set_ylabel('Error (°)'); a2[1].set_xlabel('Tiempo (s)')
                a2[1].grid(alpha=0.3); f2.tight_layout(); f2.savefig(os.path.join(FIG, arch), dpi=150); plt.close(f2)

json.dump(R, open(os.path.join(os.path.dirname(__file__), 'resultados.json'), 'w'), indent=1)
print(json.dumps({k: R[k] for k in ('G','tcp','segura','carga_C','verif','QF','tcpF','camino_seguro','cal','verif_cal','ensayos')}, indent=None))
for k,v in R['tray'].items(): print(k, {a: np.round(b,5).tolist() for a,b in v.items()})
