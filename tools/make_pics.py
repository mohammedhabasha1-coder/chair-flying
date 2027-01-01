"""The hills for the maps of the GPS and the G3X as pictures: gps-land/z3/0-0.webp and so on, in the web map's own tiles (Mercator), 1024 dots a side.
  z3 and z5: the world, z7: the USA and what's next to it, z9: the USA itself (without Alaska). Heights: Terrain Tiles on AWS (z: make_heights.py), land: USGS and Natural Earth.
  Colours and light as in gps.js (hue, relief). python make_pics.py <out> [z...]"""
import sys,os,io,math,time,urllib.request,numpy as np,shapely
from PIL import Image,ImageDraw
from concurrent.futures import ThreadPoolExecutor,ProcessPoolExecutor
from shapely.geometry import shape,box
import make_land as M
SRC='/home/user/navdata/'; N=1024
TOPO=[[-900,37,84,105],[-560,58,118,126],[-330,77,144,124],[-160,75,137,103],[0,72,129,81],[240,69,120,58],[430,67,113,37],[600,72,111,20],[1000,110,129,33],[1700,155,153,51],[2200,200,177,70],[3700,190,142,60],[5000,170,120,48],[6750,150,99,36],[8000,143,81,25],[10000,140,69,15],[13000,141,70,22],[19000,144,103,74],[28000,159,159,159]]
SEA=(0,0,132); EX={3:20,5:13,7:8,9:4.2}; Q={3:82,5:80,7:80,9:72}
lon=lambda x,z:x/2**z*360-180
lat=lambda y,z:math.degrees(math.atan(math.sinh(math.pi*(1-2*y/2**z))))
def get(z,x,y,path):
    f=path+'%d_%d_%d.png'%(z,x,y)
    for k in range(6):
        try:
            if not os.path.exists(f):
                b=urllib.request.urlopen('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'%(z,x%2**z,y),timeout=40).read(); open(f+'.t','wb').write(b); os.replace(f+'.t',f)
            a=np.asarray(Image.open(f).convert('RGB')).astype(np.float32); return np.round((a[...,0]*256+a[...,1]+a[...,2]/256-32768)*3.28084)
        except Exception as e: time.sleep(1+2*k); err=e
    raise err
def area(z,x0,y0,nx,ny,path=SRC+'tiles9/'):      # in tiles of 256
    os.makedirs(path,exist_ok=True); H=np.zeros((ny*256,nx*256),np.float32); n=2**z
    def one(t):
        i,j=t
        if 0<=y0+j<n: H[j*256:j*256+256,i*256:i*256+256]=get(z,(x0+i)%n,y0+j,path)
    with ThreadPoolExecutor(24) as P: list(P.map(one,[(i,j) for i in range(nx) for j in range(ny)]))
    return H
def merc(la): return (1-np.arcsinh(np.tan(np.radians(la)))/math.pi)/2
def mask(G,tree,z,px,py,w,h):                    # land on a grid that starts at dot px, py of the whole world at this zoom
    T=2**z*256; b=box(px/T*360-180-.01,lat((py+h)/256,z),(px+w)/T*360-180+.01,lat(py/256,z)); m=Image.new('L',(w,h),0); d=ImageDraw.Draw(m)
    t=lambda r:[(x,y) for x,y in zip((np.asarray(r.coords)[:,0]+180)/360*T-px,merc(np.clip(np.asarray(r.coords)[:,1],-86,86))*T-py)]
    for i in tree.query(b):
        for q in M.geoms(shapely.clip_by_rect(G[i],b.bounds[0]-.1,b.bounds[1]-.1,b.bounds[2]+.1,b.bounds[3]+.1)):
            if q.geom_type!='Polygon': continue
            d.polygon(t(q.exterior),fill=1)
            for r in q.interiors: d.polygon(t(r),fill=0)
    return np.asarray(m)>0
def paint(H,m,z,la):                            # heights into colours, with light from the north-west (H has 2 dots more all round)
    X=np.array([t[0] for t in TOPO],float); h=H[2:-2,2:-2]; cell=360/(2**z*256)*60*6076.12*np.cos(np.radians(la))[:,None]
    s=1+((H[2:-2,4:]-H[2:-2,:-4])+(H[4:,2:-2]-H[:-4,2:-2]))/4/cell*EX[z]; s=1+np.where(s>1,.42,.46)*np.tanh((s-1)*2); C=np.stack([np.interp(h,X,[t[k] for t in TOPO])*s for k in(1,2,3)],-1); C[~m]=SEA; return np.clip(np.round(C),0,255).astype(np.uint8)
G=None
def setup():
    global G,TREE,US
    if G is not None: return
    L,full=M.usa(); US=L; l=[shapely.make_valid(x) for x in M.geoms(L)]+[shapely.make_valid(shape(F['geometry'])) for F in M.ne('ne_10m_land')+M.ne('ne_10m_minor_islands')]; G=[q for g in l for q in M.geoms(g) if q.geom_type=='Polygon']; TREE=shapely.STRtree(G)
def save(H,z,tx,ty,out):                         # H: its heights with 2 dots more all round
    px,py=tx*N,ty*N; g=8; m=M.grow(mask(G,TREE,z,px-g,py-g,N+2*g,N+2*g),6)[g:-g,g:-g]
    if not m.any(): return 0
    la=np.degrees(np.arctan(np.sinh(math.pi*(1-2*(py+np.arange(N)+.5)/(2**z*256))))); H=np.where(H<-1400,0,H); H=np.clip(H,-300,29000); os.makedirs(out+'z%d'%z,exist_ok=True)
    f=out+'z%d/%d-%d.webp'%(z,tx,ty); Image.fromarray(paint(H,m,z,la)).save(f,quality=Q[z],method=6); return os.path.getsize(f)
def med(H): return M.med(H)
def job(a):
    z,tx,ty,out=a; setup(); n=2**z; X0,Y0=tx*4,ty*4
    if z==9:
        b=box(lon(X0,9),lat(Y0+4,9),lon(X0+4,9),lat(Y0,9)); F=np.load(SRC+'us9.npy',mmap_mode='r'); E=np.load(SRC+'us8.npy',mmap_mode='r')
        if X0>=77 and Y0+4<=221:                               # the 48 states: where z9 wasn't fetched (zeros), z8 twice as large
            fx,fy=(X0-77)*256-2,(Y0-173)*256-2; W=N+4; A=np.zeros((W,W),np.float32); y0,x0=max(0,fy),max(0,fx); q=np.asarray(F[y0:fy+W,x0:fx+W]).astype(np.float32); A[y0-fy:y0-fy+q.shape[0],x0-fx:x0-fx+q.shape[1]]=q
            ex,ey=(X0*128-1-38*256),(Y0*128-1-86*256); w2=W//2+1; B=np.zeros((w2,w2),np.float32); y1,x1=max(0,ey),max(0,ex); q=np.asarray(E[y1:ey+w2,x1:ex+w2]).astype(np.float32); B[y1-ey:y1-ey+q.shape[0],x1-ex:x1-ex+q.shape[1]]=q
            B=np.asarray(Image.fromarray(B).resize((w2*2,w2*2),Image.BILINEAR))[:W,:W]; H=np.where(A==0,B,A)
        else: H=area(9,X0-1,Y0-1,6,6)[254:254+N+4,254:254+N+4]
    else:
        H=area(z,X0-1,Y0-1,6,6)[254:254+N+4,254:254+N+4]
    return z,tx,ty,save(med(H),z,tx,ty,out)
def tiles(z):
    setup(); n=2**z//4; o=[]; near=US.simplify(.03).buffer(.05 if z==9 else .3); shapely.prepare(near)
    for x in range(n):
        for y in range(n):
            b=box(lon(x*4,z),lat(y*4+4,z),lon(x*4+4,z),lat(y*4,z))
            if z<=5 or near.intersects(b) and not (z==9 and b.bounds[3]>50.9): o.append((x,y))
    return o
if __name__=='__main__':
    out=sys.argv[1]; zs=[int(v) for v in sys.argv[2:]] or [3,5,7,9]; setup()
    for z in zs:
        t0=time.time(); T=tiles(z)
        if os.environ.get('ONLY'): T=[t for t in T if '%d-%d'%t in os.environ['ONLY'].split(',')]
        with ProcessPoolExecutor(4) as P: R=[r for r in P.map(job,[(z,x,y,out) for x,y in T],chunksize=1)]
        R=[r for r in R if r[3]]; print('z%d'%z,len(R),'files',round(sum(r[3] for r in R)/1e6,2),'MB, largest',max(r[3] for r in R)//1000,'KB',round(time.time()-t0),'s',flush=True)
