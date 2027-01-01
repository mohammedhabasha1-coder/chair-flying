"""The land for gps-world/: see make_usa.py and make_pics.py. Needs shapely, pyogrio, numpy and pillow."""
import collections, json, math, os, warnings, sys
import numpy as np, shapely, pyogrio
from shapely.geometry import shape, box
from shapely.strtree import STRtree
warnings.filterwarnings('ignore')
SRC=os.path.join(os.environ.get('NAVDATA','/home/user/navdata'),''); OUT=''; LOCAL=box(-98.95,31.3,-94.25,35.05); LON=-96.588766
from make_usa import enc
J=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'))
def geoms(g): return [] if g is None or g.is_empty else [g] if g.geom_type in('LineString','Polygon') else [x for q in g.geoms for x in geoms(q)] if hasattr(g,'geoms') else []
def read(p,geom=True,**k):
    m,_,g,d=pyogrio.raw.read(SRC+'usgs/x_'+p,read_geometry=geom,**k); return dict(zip(m['fields'],d)),(shapely.force_2d(shapely.from_wkb(g)) if geom else None)
def ne(n): return json.load(open(SRC+('ne/' if os.path.exists(SRC+'ne/'+n+'.json') else '')+n+'.json',encoding='utf8'))['features']
def sq(g): c=g.centroid; return g.area*3600*math.cos(math.radians(c.y))      # square miles (nautical)
def ln(g): c=g.centroid; a=shapely.get_coordinates(g); d=np.diff(a,axis=0); return float(np.hypot(d[:,0]*math.cos(math.radians(c.y)),d[:,1]).sum()*60)
def rings(p,small): return [enc(p.exterior.coords)]+[enc(i.coords) for i in p.interiors if sq(shapely.Polygon(i))>small]
def merge(L): return sorted(geoms(shapely.line_merge(shapely.union_all(L))),key=lambda g:-g.length)
def usa():
    d,g=read('statesp010g/statesp010g.shp'); g=[shapely.make_valid(x) for x in g]; land=shapely.union_all([x for x,t in zip(g,d['TYPE']) if t=='Land']); full=collections.defaultdict(list)
    for x,n in zip(g,d['NAME']): full[n].append(x)
    full={n:shapely.union_all(l) for n,l in full.items()}; return land,full
def squares(land): 
    o=[]
    for la in range(10,75,5):
        for lo in range(-180,180,5):
            b=box(lo,la,lo+5,la+5)
            if land.intersects(b): o.append((la,lo,b))
    return o
def name(la,lo): return ('N%02d'%la)+('W%03d'%-lo if lo<0 else 'E%03d'%lo)
def cut(tree,G,b,ix=None):
    for i in tree.query(b,predicate='intersects'):
        g=G[i]; 
        if not shapely.contains(b,g): g=g.intersection(b)
        for q in geoms(g): yield i,q
def land():
    L,full=usa(); shapely.prepare(L); T=squares(L); print('squares',len(T)); os.makedirs(OUT+'v',exist_ok=True)
    US=shapely.union_all(list(full.values())); near=box(-180,10,-50,75)
    lakes=shapely.union_all([shapely.make_valid(shape(F['geometry'])) for F in ne('ne_10m_lakes') if F['geometry'] and shape(F['geometry']).area>.03]); other=shapely.union_all([shapely.make_valid(shape(F['geometry'])) for F in ne('ne_10m_land')+ne('ne_10m_minor_islands')]).difference(lakes)
    # (only where another country is near: along our own coasts Natural Earth's rougher line would make land of the water)
    other=other.intersection(shapely.union_all([shapely.make_valid(shape(F['geometry'])).buffer(.12) for F in ne('ne_50m_admin_0_countries') if F['properties']['ADM0_A3'] not in('USA','PRI','VIR') and shape(F['geometry']).intersects(box(-180,10,-50,75))]))
    names=list(full); st=[]
    for i,a in enumerate(names):
        for b in names[i+1:]:
            if full[a].intersects(full[b]): st+=[q for q in geoms(shapely.line_merge(full[a].boundary.intersection(full[b].boundary))) if q.geom_type=='LineString']
    edge=US.boundary
    # roads: interstates, US and state routes
    d,g=read('roadtrl010g/roadtrl010g.shp'); G=collections.defaultdict(list)
    for x,i,u,s in zip(g,d['INTERSTATE'],d['US_ROUTE'],d['ST_ROUTE']):
        k=(0,'I',i) if i else (1,'U',u) if u else (2,'S',s) if s else (2,'',''); r=(k[2] or '').split()[0] if (k[2] or '').split() else ''; G[k[0],k[1],r].append(x)
    RD=[]; RK=[]
    for k,l in G.items():
        for q in merge(l): RD.append(q); RK.append(k)
    d,g=read('railrdl010g/railrdl010g.shp'); RL=merge(list(g))
    d,g=read('streaml010g/streaml010g.shp',where="Strahler >= 3 AND Name IS NOT NULL"); G=collections.defaultdict(list)
    for x,n,r in zip(g,d['Name'],d['Region']): G[n,r].append(x)
    RV=[]; RN=[]
    for (n,r),l in G.items():
        for q in merge(l):
            z=ln(q)
            if z>=8: RV.append(q); RN.append((n,round(z)))
    d,g=read('wtrbdyp010g/wtrbdyp010g.shp'); LK=[]; LN=[]
    for x,n,k,a in zip(g,d['Name'],d['Feature'],d['Area_sq_mi']):
        if k not in('Lake','Reservoir','Stream','Canal') or float(a)<.3 or n in('Lake Superior','Lake Michigan','Lake Huron','Lake Erie','Lake Ontario','Lake Saint Clair'): continue
        for q in geoms(shapely.make_valid(x)):
            if q.geom_type=='Polygon' and sq(q)>.2: LK.append(q); LN.append((n or '') if k!='Stream' else '')
    d,g=read('citiesx010g/citiesx010g.shp') if os.path.exists(SRC+'usgs/x_citiesx010g') else read('citiesx010g_shp_nt00962/citiesx010g.shp'); C={}
    for n,p,x,y,s in zip(d['NAME'],d['POP_2010'],d['LONGITUDE'],d['LATITUDE'],d['STATE']):
        if p>=300 and (n,s) not in C or (n,s) in C and p>C[n,s][3]: C[n,s]=(n,y,x,int(p))
    C=list(C.values()); tr={k:STRtree(v) for k,v in dict(road=RD,rail=RL,river=RV,lake=LK,st=st).items()}; tot=collections.Counter(); big=[]
    for la,lo,b in T:
        far=la>=50; e=.004 if far else .0018; o={}
        seas=b.difference(L.intersection(b)).difference(other.intersection(b).difference(US.intersection(b))); S=[]
        for q in geoms(seas):
            if q.geom_type!='Polygon' or sq(q)<(.5 if far else .06): continue
            for z in geoms(shapely.make_valid(q.simplify(e))):
                if z.geom_type=='Polygon' and sq(z)>.05: S.append(rings(z,.3 if far else .03))
        o['sea']=S; bb=b.buffer(.004).difference(LOCAL) if b.intersects(LOCAL) else b.buffer(.004)
        by=collections.defaultdict(list); 
        for i,q in cut(tr['road'],RD,bb): by[RK[i]].append(q)
        o['road']=[[k[0],k[1],k[2],enc(q.simplify(e).coords)] for k in sorted(by,key=lambda k:(-k[0],k[2])) for q in by[k] if q.length>.004]
        o['rail']=[enc(q.simplify(e).coords) for i,q in cut(tr['rail'],RL,bb) if q.length>.02]
        o['river']=[[RN[i][0],RN[i][1],enc(q.simplify(e).coords)] for i,q in cut(tr['river'],RV,bb) if q.length>.02]
        K=[]
        for i,q in cut(tr['lake'],LK,bb):
            a=sq(q); 
            if a<(.6 if far else .2): continue
            c=LK[i].representative_point()
            for z in geoms(shapely.make_valid(q.simplify(e*.8))):
                if z.geom_type=='Polygon' and sq(z)>.1: K.append([round(a,2),LN[i] if a>.5 and b.contains(c) else '',round(c.y*1e4),round(c.x*1e4)]+rings(z,.05)); LN_=''
        o['lake']=sorted(K,key=lambda r:-r[0]); o['state']=[enc(q.simplify(e).coords) for i,q in cut(tr['st'],st,bb)]
        o['bord']=[enc(q.simplify(e).coords) for q in geoms(edge.intersection(b).difference(seas.buffer(2e-4))) if q.geom_type=='LineString' and q.length>.02]
        o['town']=[[c[0].upper(),round(c[1]*1e4),round(c[2]*1e4),c[3]] for c in sorted(C,key=lambda c:-c[3]) if lo<=c[2]<lo+5 and la<=c[1]<la+5 and not (LOCAL.bounds[0]<c[2]<LOCAL.bounds[2] and LOCAL.bounds[1]<c[1]<LOCAL.bounds[3])]
        for k,v in o.items(): tot[k]+=len(J(v))
        s=J({k:v for k,v in o.items() if v}); open(OUT+'v/%s.json'%name(la,lo),'w',encoding='utf8').write(s); big.append((len(s.encode()),name(la,lo)))
    print(dict(tot),'total',sum(x[0] for x in big),'largest',sorted(big)[-5:])
def world():
    """All of it in degrees, cut open at the meridian opposite McKinney, so that the map can lie round it"""
    seam=LON+180
    def turn(g): 
        a=g.intersection(box(-180,-90,seam-.002,90)); b=shapely.transform(g.intersection(box(seam+.002,-90,180,90)),lambda c:c-np.array([360,0])); return geoms(a)+geoms(b)
    def lines(F,e,m=.2): return [enc(q.simplify(e).coords,1e3) for f in F if f['geometry'] for q in turn(shape(f['geometry'])) if q.geom_type=='LineString' and q.length>m]
    # the water, in pieces of 20 degrees that lie a little over each other: finer round North America. What's left is land
    L,full=usa(); NA=box(-172,5,-48,73); cells=[box(x,y,x+20,y+20) for x in range(-280,100,20) for y in range(-86,86,20)]; span=box(seam-360,-86,seam,86.5); o={}; S=[]
    def land(big):
        l=[shapely.make_valid(shape(f['geometry'])) for f in ne('ne_10m_land' if big else 'ne_50m_land')]; w=[shapely.make_valid(shape(f['geometry'])) for f in ne('ne_10m_lakes' if big else 'ne_50m_lakes') if f['geometry']]
        q=[p for g in l+w for p in geoms(g)]; n=sum(len(geoms(g)) for g in l); m=.012 if big else .03; keep=lambda p,k:p.geom_type=='Polygon' and p.area>k
        l=[p for g in l for p in geoms(g) if keep(p,.002 if big else .03)]; w=[p for g in w for p in geoms(g) if keep(p,.012 if big else .1)]; return shapely.union_all(l).difference(shapely.union_all(w))
    fine,rough=land(True),land(False); shift=lambda g:shapely.transform(g,lambda c:c-np.array([360,0]))
    for c in cells:
        c=c.intersection(span)
        if c.is_empty: continue
        big=NA.intersects(c) and c.intersection(NA).area>0; e=.012 if big else .03; x0,y0,x1,y1=c.bounds; b=box(max(x0-.4,seam-359.9988),y0-.4,min(x1+.4,seam-.0012),y1+.4); src=fine if big else rough
        l=shapely.union_all([shapely.clip_by_rect(src,*b.bounds),shift(shapely.clip_by_rect(src,b.bounds[0]+360,b.bounds[1],b.bounds[2]+360,b.bounds[3]))])
        for q in geoms(shapely.make_valid(b.difference(l).simplify(e))):
            if q.geom_type=='Polygon' and q.area>(.004 if big else .03): S.append([enc(q.exterior.coords,1e3)]+[enc(i.coords,1e3) for i in q.interiors if shapely.Polygon(i).area>(.002 if big else .03)])
    o['sea']=S
    # lakes of ours that the world's list leaves out: from 10 square miles
    d,g=read('wtrbdyp010g/wtrbdyp010g.shp'); K=[]; dry=lambda q:fine.contains(q.representative_point())
    for x,n,k,v in zip(g,d['Name'],d['Feature'],d['Area_sq_mi']):
        if k not in('Lake','Reservoir') or float(v)<10: continue
        for q in geoms(shapely.make_valid(x)):
            if q.geom_type=='Polygon' and sq(q)>8 and dry(q) and not q.simplify(.008).is_empty: K.append([round(sq(q))]+rings3(q.simplify(.008)))
    o['lake']=sorted(K,key=lambda r:-r[0])
    o['bord']=lines(ne('ne_50m_admin_0_boundary_lines_land'),.03)
    names=list(full); st=[]
    for i,a in enumerate(names):
        for b in names[i+1:]:
            if full[a].intersects(full[b]): st+=[q for q in geoms(shapely.line_merge(full[a].boundary.intersection(full[b].boundary))) if q.geom_type=='LineString']
    o['state']=[enc(q.simplify(.01).coords,1e3) for q in merge(st) if q.length>.03]
    o['prov']=[enc(q.simplify(.03).coords,1e3) for f in ne('ne_50m_admin_1_states_provinces_lines') if f['geometry'] and f['properties'].get('ADM0_A3',f['properties'].get('adm0_a3'))=='CAN' for q in turn(shape(f['geometry'])) if q.geom_type=='LineString']
    d,g=read('roadtrl010g/roadtrl010g.shp'); G=collections.defaultdict(list)
    for x,i in zip(g,d['INTERSTATE']):
        if i: G[i.split()[0]].append(x)
    o['faroad']=[enc(q.simplify(.015).coords,1e3) for l in G.values() for q in merge(l) if q.length>.3]
    # the big rivers: ours by how many run into them (7 and up, and longer than 80 miles), the world's from Natural Earth
    d,g=read('streaml010g/streaml010g.shp',where="Strahler >= 6 AND Name IS NOT NULL"); G=collections.defaultdict(list); R=collections.defaultdict(float)
    for x,n,k in zip(g,d['Name'],d['Strahler']): G[n].append(x); R[n]=max(R[n],int(k))
    V=[]
    for n,l in G.items():
        for q in merge(l):
            if ln(q)>(60 if R[n]>6 else 110): V.append([1 if R[n]>7 else 2,enc(q.simplify(.015).coords,1e3)])
    for f in ne('ne_50m_rivers_lake_centerlines'):
        if not f['geometry'] or f['properties'].get('scalerank',9)>5: continue
        x=shape(f['geometry']).difference(shapely.box(-125.5,24.5,-66.5,49)) 
        for q in turn(x):
            if q.geom_type=='LineString' and q.length>.8: V.append([1 if f['properties']['scalerank']<4 else 2,enc(q.simplify(.03).coords,1e3)])
    o['river']=V
    o['sname']=[]
    for n,g in full.items():
        p=max(geoms(g),key=lambda q:q.area).simplify(.02); c=shapely.get_coordinates(shapely.maximum_inscribed_circle(p,tolerance=.02))[0]; o['sname'].append([n.upper(),round(c[1]*100),round(c[0]*100),round(sum(sq(q) for q in geoms(g)))])
    o['name']=[[f['properties']['NAME'].upper() if len(f['properties']['NAME'])<22 else (f['properties'].get('ABBREV') or '').upper(),round(f['properties']['LABEL_Y']*100),round(f['properties']['LABEL_X']*100),int(f['properties']['LABELRANK'])] for f in ne('ne_50m_admin_0_countries') if f['properties']['LABELRANK']<=6]
    C=[]                                                            # places of 100,000 and more, and the capitals of countries and states (with a 1 at the end: a country's)
    for f in ne('ne_10m_populated_places_simple'):
        p=f['properties']; x,y=f['geometry']['coordinates']; cap=p.get('adm0cap')==1
        if p['pop_max']<100000 and not cap and not (p['adm0_a3']=='USA' and p['featurecla']=='Admin-1 capital'): continue
        n=' '.join((p['name'] if all(ord(c)<256 for c in p['name']) else p['nameascii']).split()).upper(); C.append([n,round(y*100),round(x*100),int(p['pop_max'])]+[1]*cap)
    o['town']=sorted(C,key=lambda c:-c[3]); o['sq']=' '.join(sorted(f[:-5] for f in os.listdir(OUT+'v'))) if os.path.isdir(OUT+'v') else ''; o['pics']={z:' '.join(sorted(f[:-5] for f in os.listdir(OUT+'z%d'%z))) for z in(3,5,7,9) if os.path.isdir(OUT+'z%d'%z)}; s=J(o); open(OUT+'world.json','w',encoding='utf8').write(s); print('world',{k:(len(v),len(J(v))) for k,v in o.items()},len(s.encode()))
def rings3(p): return [enc(p.exterior.coords,1e3)]+[enc(i.coords,1e3) for i in p.interiors if len(i.coords)>3]
# ---- heights: red and green hold the feet above -1000 in steps of q, on a grid that's even in latitude and longitude. The sea is 400 feet deep. ----
def med(H):                                                         # single bad readings out
    P=np.pad(H,1,mode='edge'); S=np.stack([P[1+a:P.shape[0]-1+a,1+b:P.shape[1]-1+b] for a in(-1,0,1) for b in(-1,0,1)]); M=np.median(S,0); return np.where(abs(H-M)>300,M,H)
class Grid:
    def __init__(s,n,z,x0,y0): s.H=np.load(SRC+n+'.npy',mmap_mode='r'); s.z,s.x0,s.y0=z,x0,y0
    def at(s,la,lo):                                                # la (rows) and lo (columns), degrees: between the readings
        n=2**s.z*256; x=(lo+180)/360*n-s.x0*256-.5; y=(1-np.arcsinh(np.tan(np.radians(la)))/math.pi)/2*n-s.y0*256-.5; h,w=s.H.shape
        x=np.clip(x,0,w-1.001); y=np.clip(y,0,h-1.001); a,b=int(y.min()),int(y.max())+2; Q=med(np.asarray(s.H[a:b],dtype=np.float32)[:,int(x.min()):int(x.max())+2]); x=x-int(x.min()); y=y-a
        i,j=y.astype(int),x.astype(int); fy,fx=(y-i)[:,None],(x-j)[None]; i1,j1=np.minimum(i+1,Q.shape[0]-1),np.minimum(j+1,Q.shape[1]-1)
        return Q[np.ix_(i,j)]*(1-fy)*(1-fx)+Q[np.ix_(i1,j)]*fy*(1-fx)+Q[np.ix_(i,j1)]*(1-fy)*fx+Q[np.ix_(i1,j1)]*fy*fx
def mask(g,lo0,la1,dx,dy,w,h):                                      # which spots of the grid are on this land
    from PIL import Image,ImageDraw
    m=Image.new('L',(w,h),0); d=ImageDraw.Draw(m)
    for q in geoms(g):
        if q.geom_type!='Polygon': continue
        t=lambda r:[((x-lo0)/dx-.5,(la1-y)/dy-.5) for x,y in r.coords]; d.polygon(t(q.exterior),fill=1)
        for r in q.interiors: d.polygon(t(r),fill=0)
    return np.asarray(m)>0
def grow(m,n):
    for _ in range(n): m=m.copy(); a=m.copy(); a[1:]|=m[:-1]; a[:-1]|=m[1:]; a[:,1:]|=m[:,:-1]; a[:,:-1]|=m[:,1:]; m=a
    return m
def save(H,q,p):
    from PIL import Image
    v=np.clip(np.round((H+1000)/q),0,65535).astype(np.uint16); A=np.zeros(H.shape+(3,),np.uint8); A[...,0]=v>>8; A[...,1]=v&255; Image.fromarray(A).save(p,lossless=True,quality=100,method=6); return os.path.getsize(p)
def hills(N=480,G='us7',Z=7,q=20,only=None,wide=False):      # (wide: only the ones for the wide views)
    """h/N30W100.webp: a square of 5 degrees, N spots a side and 3 more all round. h/world.webp, h/usa.webp and h/alaska.webp for the wide views"""
    os.makedirs(OUT+'h',exist_ok=True); L,full=usa(); near=shapely.union_all([L.buffer(0)]+[shapely.make_valid(shape(F['geometry'])).intersection(box(-180,10,-50,75)) for F in ne('ne_10m_land')])
    X=lambda lon,z:int((lon+180)/360*2**z); Y=lambda la,z:int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**z)
    B={'us7':(7,19,43),'us8':(8,38,86),'hi7':(7,6,55),'pr7':(7,39,57),'ak6':(6,0,13)}; tot=0; big=[]
    from concurrent.futures import ProcessPoolExecutor
    jobs=[]
    for la,lo,b in ([] if wide else squares(L)):
        if only and name(la,lo) not in only: continue
        g=G if 20<=la<50 and lo>=-130 else 'hi7' if 15<=la<25 and lo<-150 else 'pr7' if la==15 and -70<=lo<-60 else 'ak6' if la>=50 and lo<-125 else None
        if g is None or (g=='us7' or g=='us8') and la>=50: print('no heights for',name(la,lo)); continue
        n=N if g not in('ak6',) else 240
        jobs.append((g,B[g],la,lo,n,q if g!='ak6' else 40,shapely.to_wkb(near.intersection(b.buffer(.2)))))
    with ProcessPoolExecutor(4) as P: S=list(P.map(square,jobs,chunksize=2))
    if S: print('squares',len(S),sum(S),'largest',max(S))
    if only: return
    o=[]; 
    for n,g,(z,x0,y0),(w,s,e,t),step,q in (('world','w3',(3,0,0),(-180,-84.0234375,180,84),360/2048,100),('usa','us7',(7,19,43),(-125.5,24,-66,50),1/24,25),('alaska','ak6',(6,0,13),(-180,51,-129.5,71.6),1/16,50)):
        W,H_=round((e-w)/step),round((t-s)/step); lo=w+(np.arange(W)+.5)*step; la=t-(np.arange(H_)+.5)*step; H=Grid(g,z,x0,y0).at(la,lo); A=near if n!='world' else shapely.union_all([shapely.make_valid(shape(F['geometry'])) for F in ne('ne_50m_land')])
        m=mask(A,w,t,step,step,W,H_); H=np.where(m,np.clip(H,-300,29000),np.where(grow(m,1 if n=='world' else 4),np.clip(H,0,29000),-400));      # (a little past the coast: the map cuts it off there)
        o.append((n,w,s,e,t,W,H_,q,save(H,q,OUT+('%s.webp' if wide else 'h/%s.webp')%n)))
    print(o)
def square(j):
    g,(z,x0,y0),la0,lo0,n,q,wkb=j; d=5/n; lo=lo0+(np.arange(-3,n+3)+.5)*d; la=la0+5-(np.arange(-3,n+3)+.5)*d; H=Grid(g,z,x0,y0).at(la,lo)
    m=grow(mask(shapely.from_wkb(wkb),lo0-3*d,la0+5+3*d,d,d,n+6,n+6),2); H=np.where(m,np.clip(H,-300,20500),-400); return save(H,q,OUT+'h/%s.webp'%name(la0,lo0))
