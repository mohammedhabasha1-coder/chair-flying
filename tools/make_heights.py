"""z9 heights (Terrain Tiles on AWS, terrarium) for the 48 states, as one int16 array: us9.npy. Only the tiles within a little of US land."""
import io,os,sys,math,time,urllib.request,numpy as np,shapely
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import make_land as M
Z=9; X=lambda lo:int((lo+180)/360*2**Z); Y=lambda la:int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**Z)
x0,x1,y0,y1=X(-125.5),X(-66),Y(50),Y(24); L,_=M.usa(); L=L.buffer(.35); shapely.prepare(L)
lon=lambda x:x/2**Z*360-180; lat=lambda y:math.degrees(math.atan(math.sinh(math.pi*(1-2*y/2**Z))))
T=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1) if L.intersects(shapely.box(lon(x),lat(y+1),lon(x+1),lat(y)))]
print('tiles',len(T),'of',(x1-x0+1)*(y1-y0+1),'from',x0,y0,flush=True)
H=np.lib.format.open_memmap('/home/user/navdata/us9.npy',mode='w+',dtype=np.int16,shape=((y1-y0+1)*256,(x1-x0+1)*256)); n=[0,0]
def one(t):
    x,y=t
    for k in range(6):
        try:
            b=urllib.request.urlopen('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'%(Z,x,y),timeout=40).read(); a=np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float32)
            h=(a[...,0]*256+a[...,1]+a[...,2]/256-32768)*3.28084; H[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=np.clip(np.round(h),-32000,32000); n[0]+=1; return
        except Exception as e: time.sleep(1+k*2); err=e
    n[1]+=1; print('failed',t,err,flush=True)
t0=time.time()
with ThreadPoolExecutor(24) as P:
    for i,_ in enumerate(P.map(one,T)):
        if i%500==0: print(i,round(time.time()-t0),flush=True)
H.flush(); print('done',n,round(time.time()-t0),flush=True)
