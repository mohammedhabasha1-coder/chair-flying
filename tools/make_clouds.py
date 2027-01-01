# Draws clouds.webp, the day sky's clouds (sky.css). Needs numpy and Pillow. Another default_rng or seed gives other clouds.
import os
import numpy as np
from PIL import Image
W,H=1600,1000
rng=np.random.default_rng(11)
def noise(x,y,s):
    g=np.random.default_rng(s).random((256,256))
    xi=np.floor(x).astype(int);yi=np.floor(y).astype(int);fx=x-xi;fy=y-yi
    fx=fx**3*(fx*(fx*6-15)+10);fy=fy**3*(fy*(fy*6-15)+10)
    a=g[yi%256,xi%256];b=g[yi%256,(xi+1)%256];c=g[(yi+1)%256,xi%256];d=g[(yi+1)%256,(xi+1)%256]
    return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy
def fbm(x,y,s,o=7):
    t=0;a=.5
    for i in range(o): t=t+a*noise(x,y,s+i);x,y=(x*1.62+y*1.18+3.1),(y*1.62-x*1.18+7.7);a*=.52
    return t
X,Y=np.meshgrid((np.arange(W)-W*.5)/H,np.arange(H)/H)
hor=.90
e=np.clip(hor-Y,.012,None)            # height above the horizon
z=.62/(e+.10);u=X*z*1.15;v=z*1.9      # a flat layer of cloud, running away to the horizon
q=fbm(u+5,v+2,40,4);d=fbm(u*1.5+q*1.1,v*1.5+q*.7,7)
den=lambda d:np.clip((d-.535)/.20,0,1)
a=den(d)
# light from the sun (upper right): thinner toward it is brighter
d2=fbm((u+.10)*1.5+q*1.1,(v-.07)*1.5+q*.7,7)
lit=np.clip(.72+(d-d2)*3.2,0,1)
far=np.clip(e/.16,0,1)
alpha=(a*a*(3-2*a))*far*.86
sh=np.array([201,219,236.]);li=np.array([255,255,255.])
rgb=sh+(li-sh)*lit[...,None]
im=np.dstack([rgb,alpha*255]).clip(0,255).astype('uint8')
Image.fromarray(im,'RGBA').save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','clouds.webp'),quality=82)
