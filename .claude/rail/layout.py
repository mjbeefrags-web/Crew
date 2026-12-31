import json,math,random
# where the hanger's crook meets the picture, metres from its left edge (x px+60)/1500
S='C:/Users/BEAST/AppData/Local/Temp/claude/s/583001013794/scratchpad/rail/'
import numpy as np; from PIL import Image
hook=[]
for i in range(1,6):
    a=np.array(Image.open(S+f'mind-0{i}.png'))[...,3]>200; top=np.nonzero(a.any(1))[0][0]; xs=np.nonzero(a[top+3])[0]; hook.append((xs.mean()/1500,top/1500))
print(hook)
random.seed(4); g=[]; TOP=.0327
def add(x,z,yaw,l,across,sway=0): g.append([x,z,yaw,l,.075+TOP-hook[l][1],sway,hook[l][0],across])
D=math.radians; RX,RB=1.0,.95
add(-.12,.12,D(5),1,D(90),.004)
for k,l in enumerate([3,0,4,2,1,3,0,4]): add(-.70-.15*k-random.uniform(-.012,.012),0,D(66+random.uniform(-6,6)),l,D(90),random.uniform(-.012,.012))
def at(s,l):  # along the rail, from where it starts to turn
    if s<RB*math.pi/2: t=s/RB; x,z=RX+RB*math.sin(t),-RB+RB*math.cos(t); turn=math.degrees(t)
    else: x,z,turn=RX+RB,-RB-(s-RB*math.pi/2),90
    add(x,z,D(-66+turn*.56+random.uniform(-5,5)),l,D(90-turn),random.uniform(-.012,.012))
for k,l in enumerate([4,2,0,3,1,2,4,0,3,1,2,4,0]): at(.12+.2*k,l)
json.dump(dict(g=g[:24],eye=[.1,1.5,3.35],aim=[.16,1.44,0],fov=.62),open(S+'wide.json','w'))
