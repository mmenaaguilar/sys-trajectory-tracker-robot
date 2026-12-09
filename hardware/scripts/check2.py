from lib import *
import sg90, modify
from check import mat, HOLD
mod=modify.build(); orig={k:load(k) for k in mod}
E=sg90.EAR_Z0
frames={
 # Base: shaft +y, axis (x 37.4, z 37.5), ear underside y=22.58, body +x ; local x->+x, local z->+y, local y-> -z
 'Base':mat([[1,0,0],[0,0,1],[0,-1,0]],[42.9-sg90.A_OFF,22.58-E,37.5]),
 'BaseSpin':HOLD['BaseSpin'],'BaseArm':HOLD['BaseArm'],'MidArm':HOLD['MidArm'],
 # GripperArm: shaft +z, ears on top face z=16, body toward +y or -y
 'GripperArm(+y)':mat([[0,-1,0],[1,0,0],[0,0,1]],[25.84,53-sg90.A_OFF,16-E]),
 'GripperArm(-y)':mat([[0,1,0],[-1,0,0],[0,0,1]],[25.84,53+sg90.A_OFF,16-E]),
}
for k,T in frames.items():
    p=k.split('(')[0]
    for cab in (False,True):
        s=sg90.servo_body(cable=cab).transform(T)
        print(f'{k:16s} cable={cab!s:5s} interference orig {(orig[p]^s).volume():7.2f}  mod {(mod[p]^s).volume():7.2f}')
