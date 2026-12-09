import json, numpy as np
from lib import *
import sg90, modify, kin
from check import HOLD, yoke_to_servo
P = modify.build()
for k, m in P.items(): save(m, f'fc/{k}.stl')
save(sg90.servo_body(), 'fc/SG90.stl')
for name, th in [('horn0', 0.0), ('hornA', kin.HOME['A']), ('hornB', kin.HOME['B']), ('hornC', kin.HOME['C'])]:
    save(sg90.horn(th), f'fc/{name}.stl')
H = kin.H
d = {
 'T_world_Base': kin.T_world_Base, 'T_world_S0': kin.T_world_Base @ kin.T_Base_S0,
 'T_S0_BS': kin.T_S0_BS, 'T_BS_S1': H(HOLD['BaseSpin']),
 'T_S1_BA': H(yoke_to_servo(kin.HOME['A'], kin.SEAT['BaseArm'])), 'T_BA_S2': H(HOLD['BaseArm']),
 'T_S2_MA': H(yoke_to_servo(kin.HOME['B'], kin.SEAT['MidArm'])), 'T_MA_S3': H(HOLD['MidArm']),
 'T_S3_GA': H(yoke_to_servo(kin.HOME['C'], kin.SEAT['GripperArm'])),
}
d = {k: np.asarray(v).tolist() for k, v in d.items()}
d['tip_local'] = kin.TIP_LOCAL[:3].tolist()
json.dump(d, open('fc/frames.json', 'w'), indent=1)
print('ok', list(d))
