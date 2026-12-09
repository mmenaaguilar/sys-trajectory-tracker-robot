"""Renderiza las ecuaciones del informe (mathtext, fuente Computer Modern)."""
import os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
matplotlib.rcParams['mathtext.fontset'] = 'cm'
OUT = os.path.join(os.path.dirname(__file__), 'figuras', 'ecuaciones')   # se generan al correr el script (no van al repositorio)
EQ = {
 'eq_lagrange': r'$M(q)\,\ddot{q}+C(q,\dot{q})\,\dot{q}+G(q)=\tau,\qquad q,\ \tau\in\mathbb{R}^{n}$',
 'eq_M': r'$M(q)=\sum_{i=1}^{n}\left[m_i\,J_{v_i}^{T}J_{v_i}+J_{\omega_i}^{T}R_i\,I_i\,R_i^{T}J_{\omega_i}\right]$',
 'eq_G': r'$G(q)=-\sum_{i=1}^{n}J_{v_i}^{T}\,m_i\,\mathbf{g},\qquad \mathbf{g}=(0,\ 0,\ -9{,}81)\ \mathrm{m/s^2}$',
 'eq_C': r'$c_{ijk}=\frac{1}{2}\left(\frac{\partial M_{ij}}{\partial q_k}+\frac{\partial M_{ik}}{\partial q_j}-\frac{\partial M_{jk}}{\partial q_i}\right),\qquad C_{ij}=\sum_{k}c_{ijk}\,\dot{q}_k$',
 'eq_DH': r'$A_i=R_z(\theta_i)\,T_z(d_i)\,T_x(a_i)\,R_x(\alpha_i),\qquad \theta_i=q_i+\mathrm{offset}_i$',
 'eq_q': r'$q_i(t)=q_{i0}+(q_{if}-q_{i0})\,(10s^{3}-15s^{4}+6s^{5}),\qquad s=t/T$',
 'eq_qd': r'$\dot{q}_i(t)=\frac{q_{if}-q_{i0}}{T}\,(30s^{2}-60s^{3}+30s^{4})$',
 'eq_qdd': r'$\ddot{q}_i(t)=\frac{q_{if}-q_{i0}}{T^{2}}\,(60s-180s^{2}+120s^{3})$',
 'eq_err': r'$e_i[k]=q_{\mathrm{ref},i}[k]-q_{\mathrm{med},i}[k],\qquad \mathrm{RMSE}_i=\sqrt{\frac{1}{N}\sum_{k=1}^{N}e_i[k]^{2}},\qquad e_{\max,i}=\max_k\,|e_i[k]|$',
 'eq_pulso': r'$u_i=u_{0,i}+\left(u_{90,i}-u_{0,i}\right)\,\frac{q_i}{90^{\circ}}\qquad [\mu\mathrm{s}]$',
 'eq_cal': r'$q=90^{\circ}\;\frac{\mathrm{ADC}-\mathrm{ADC}_{0}}{\mathrm{ADC}_{90}-\mathrm{ADC}_{0}}$',
 'eq_pid': r'$u(t)=K_p\,e(t)+K_i\int_{0}^{t}e(\lambda)\,d\lambda+K_d\,\frac{de(t)}{dt}$',
}
for name, tex in EQ.items():
    fig = plt.figure(figsize=(0.01, 0.01))
    fig.text(0, 0, tex, fontsize=15)
    fig.savefig(os.path.join(OUT, name + '.png'), dpi=300, bbox_inches='tight', pad_inches=0.04, facecolor='white')
    plt.close(fig)
print('ok', len(EQ))
