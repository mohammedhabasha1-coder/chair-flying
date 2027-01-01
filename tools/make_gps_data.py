#!/usr/bin/env python3
"""Makes gps-data.js and gps-terrain*.webp for the GNX 375 (gps.js) from the downloads in SRC (the folder in NAVDATA). Run: NAVDATA=downloads python make_gps_data.py appfolder
   For a new FAA cycle, unpack the new NASR "28 Day Subscription" CSVs into nasr/x and the CIFP into cifp/x.
   Airports, runways, frequencies, navaids, waypoints, airspace: the FAA (nasr.py). airports() and navaids() below are the older way, from OurAirports.
   Lakes, rivers, roads, railroads, towns: Overture Maps / OpenStreetMap (ODbL). Far-away lines: Natural Earth.
   Heights: the Terrain Tiles on AWS (USGS 3DEP and others)."""
import csv, json, math, os, sys, collections
import numpy as np, shapely, shapely.ops
from shapely.geometry import shape, box, Point, LineString
import pyarrow.parquet as pq
from PIL import Image
SRC=os.path.join(os.environ.get('NAVDATA','/home/user/navdata'),''); OUT=os.path.join(sys.argv[1],'') if len(sys.argv)>1 else '/home/user/work/'
LAT,LON=33.177898,-96.5905; K=math.cos(math.radians(LAT))
def nm(a,b): # a,b (lat,lon)
    p,q=math.radians(a[0]),math.radians(b[0]); d=math.radians(b[1]-a[1])
    return math.degrees(math.acos(min(1,math.sin(p)*math.sin(q)+math.cos(p)*math.cos(q)*math.cos(d))))*60
def f(v,d=None):
    try: return float(v)
    except Exception: return d
rd=lambda n: csv.DictReader(open(SRC+n,encoding='utf8'))

# ---- lines as short text: Google's polyline code, 1e-4 degree steps ----
def enc(pts,p=1e4):
    o=[]; a=b=0
    for x,y in pts:
        X,Y=round(x*p),round(y*p)
        for v in (Y-b,X-a):
            v=~(v<<1) if v<0 else v<<1
            while v>=32: o.append(chr((32|(v&31))+63)); v>>=5
            o.append(chr(v+63))
        a,b=X,Y
    return ''.join(o)

# ---- airports ----
def airports():
    RW=collections.defaultdict(list); FQ=collections.defaultdict(list); out=[]
    for r in rd('runways.csv'): RW[r['airport_ident']].append(r)
    for r in rd('airport-frequencies.csv'): FQ[r['airport_ident']].append(r)
    FT={'CTAF':'CTAF','UNIC':'UNICOM','UNICOM':'UNICOM','TWR':'Tower','GND':'Ground','ATIS':'ATIS','AWOS':'AWOS','ASOS':'ASOS','APP':'Approach','DEP':'Departure','A/D':'Approach','CLD':'Clearance','CLNC DEL':'Clearance','DEL':'Clearance','MULTICOM':'MULTICOM'}
    for r in rd('airports.csv'):
        if r['iso_country']!='US' or r['type'] in('closed','balloonport','seaplane_base'): continue
        la,lo=f(r['latitude_deg']),f(r['longitude_deg'])
        if abs(la-LAT)>3.6 or abs(lo-LON)>4.3: continue
        d=nm((LAT,LON),(la,lo))
        if d>200: continue
        lid=r['local_code'] or r['gps_code'] or r['ident']; icao=r['icao_code'] or (r['gps_code'] if len(r['gps_code'])==4 and r['gps_code'][0]=='K' and r['gps_code'][1:].isalpha() else '')
        if not lid or '-' in lid: continue
        ident=icao or lid; heli=r['type']=='heliport'
        pub=not(len(lid)==4 and not icao) and not heli
        fq=[]; seen=set()
        for q in FQ[r['ident']]:
            t=FT.get(q['type'].upper()); m=f(q['frequency_mhz'])
            if t and m and 118<=m<137 and (t,m) not in seen: seen.add((t,m)); fq.append([t,round(m*1000)])
        order=['ATIS','AWOS','ASOS','Clearance','Ground','Tower','CTAF','MULTICOM','UNICOM','Approach','Departure']; fq.sort(key=lambda q:order.index(q[0]))
        twr=any(q[0]=='Tower' for q in fq); rw=[]
        for q in RW[r['ident']]:
            L,W=f(q['length_ft'],0),f(q['width_ft'],0)
            if q['closed']=='1' or not L: continue
            s=q['surface'].upper(); hard=s.startswith(('ASP','CON','PEM','BIT','PAV','MAC')) or 'ASPH' in s or 'CONC' in s
            su='H' if hard else 'W' if s.startswith('WAT') else 'G' if s.startswith('GR') and 'GRS' not in s and 'GRASS' not in s and 'GRE' not in s else 'D' if s.startswith('DIRT') else 'T'
            a,b,c,e=(f(q[k]) for k in('le_latitude_deg','le_longitude_deg','he_latitude_deg','he_longitude_deg'))
            if None in(a,b,c,e):
                h=f(q['le_heading_degT'])
                if h is None: 
                    n=''.join(ch for ch in q['le_ident'] if ch.isdigit()); h=int(n)*10+3 if n and int(n)<=36 else None
                if h is None or heli: a=b=c=e=None
                else:
                    x=L/2/6076.12/60; dn,de=x*math.cos(math.radians(h)),x*math.sin(math.radians(h))/math.cos(math.radians(la)); a,b,c,e=la-dn,lo-de,la+dn,lo+de
            rw.append([q['le_ident'],q['he_ident'],round(L),round(W),su,1 if q['lighted']=='1' else 0]+([round(v*1e5) for v in(a,b,c,e)] if a is not None else []))
        rw.sort(key=lambda q:-q[2])
        if not pub and d>45: rw=rw[:1]; rw=[q[:6] if len(q)<10 else q for q in rw]
        nam=r['name']
        for a,b in((' International Airport',' Intl'),(' Regional Airport',' Rgnl'),(' Municipal Airport',' Muni'),(' National Airport',' Natl'),(' County Airport',' Co'),(' Executive Airport',' Exec'),(' Field Airport',' Fld'),(' Airport',''),(' Heliport',''),(' Airfield','')): 
            if nam.endswith(a): nam=nam[:-len(a)]+b; break
        nam=nam.replace(' / ','/')
        kind=2 if heli else 0 if pub else 1
        svc=1 if pub and (twr or any(q[4]=='H' and q[2]>=3000 for q in rw)) else 0
        out.append([ident,nam[:30],r['municipality'] or '',r['iso_region'][3:],round(la*1e5),round(lo*1e5),round(f(r['elevation_ft'],0)),kind,1 if twr else 0,svc,rw if not heli else [],fq])
    out.sort(key=lambda a:nm((LAT,LON),(a[4]/1e5,a[5]/1e5))); return out

def navaids():
    out=[]
    for r in rd('navaids.csv'):
        if r['iso_country']!='US': continue
        la,lo=f(r['latitude_deg']),f(r['longitude_deg']); d=nm((LAT,LON),(la,lo))
        if d>200: continue
        t=r['type']; k=f(r['frequency_khz'],0)
        out.append([r['ident'],r['name'].title(),t,round(la*1e5),round(lo*1e5),round(k/1000,2) if t[:3]!='NDB' else round(k),round(f(r['slaved_variation_deg'],f(r['magnetic_variation_deg'],0))),r['usageType'],round(f(r['elevation_ft'],0))])
    out.sort(key=lambda a:nm((LAT,LON),(a[3]/1e5,a[4]/1e5))); return out

# ---- the land ----
def geoms(g):
    return [] if g.is_empty else [g] if g.geom_type in('LineString','Polygon') else [x for q in g.geoms for x in geoms(q)] if hasattr(g,'geoms') else []
MX,MY=60*K,60           # degrees -> nm, near enough here
def near(g): 
    c=g.centroid if g.geom_type!='LineString' else g.interpolate(.5,normalized=True); return math.hypot((c.x-LON)*MX,(c.y-LAT)*MY)
def lenm(g): return shapely.transform(g,lambda a:a*np.array([MX,MY])).length
def aream(g): return g.area*MX*MY
def merge(L):
    m=shapely.line_merge(shapely.union_all([shapely.force_2d(g) for g in L])); return sorted(geoms(m),key=lambda g:-g.length)
def thin(L,buf):                                                    # one line for the two sides of a divided road
    keep=[]; cover=None
    for g in sorted(L,key=lambda g:-g.length):
        rest=[g] if cover is None else [x for x in geoms(g.difference(cover)) if x.length>buf*4]
        if not rest: continue
        keep+=rest; b=shapely.union_all([x.buffer(buf,quad_segs=2) for x in rest]); cover=b if cover is None else cover.union(b)
    return keep
def roads():
    T=pq.read_table(SRC+'ov_roads.parquet').to_pylist(); G=collections.defaultdict(list)
    for r in T:
        ref=('','')
        for x in r['routes'] or []:
            n,v=x['network'] or '',x['ref'] or ''; s='I' if n=='US:I' else 'U' if n=='US:US' else 'S' if n in('US:TX','US:OK','US:AR','US:LA') else ''
            if s and v and (not ref[0] or 'IUS'.index(s)<'IUS'.index(ref[0])): ref=(s,v.split(';')[0])
        g=shapely.from_wkb(r['geometry']); d=near(g)
        if r['class']=='primary' and d>45 or r['class']=='trunk' and d>110: continue
        nme=(r['names'] or {}).get('primary') or ''
        if not ref[0] and r['class']!='motorway' and not nme: continue
        G[({'motorway':0,'trunk':1,'primary':2}[r['class']],)+ref+((nme,) if not ref[0] else ('',))].append(g)
    out=[]
    for k,L in G.items():
        L=thin(merge(L),.0011 if k[0]<2 else .0006)
        for g in merge(L):
            if lenm(g)<(1.2 if k[0]<2 else 2): continue
            s=g.simplify(.0009 if k[0]<2 and near(g)<60 else .0005 if near(g)<20 else .002); out.append([k[0],k[1],k[2] if len(k[2])<5 else '',enc(s.coords)])
    out.sort(key=lambda r:-r[0]); print('roads',len(out),sum(len(r[3]) for r in out)); return out
def rails():
    T=pq.read_table(SRC+'ov_rail.parquet').to_pylist(); L=[g for g in(shapely.from_wkb(r['geometry']) for r in T) if near(g)<75]
    L=[g for g in merge(L) if lenm(g)>.5]; L=[g for g in merge(thin(L,.0012)) if lenm(g)>4]; out=[enc(g.simplify(.0015).coords) for g in L]
    print('rail',len(out),sum(map(len,out))); return out
def water():
    T=pq.read_table(SRC+'ov_water.parquet').to_pylist(); lakes=collections.defaultdict(list); riv=collections.defaultdict(list)
    for r in T:
        g=shapely.force_2d(shapely.from_wkb(r['geometry'])); n=(r['names'] or {}).get('primary') or ''
        if g.geom_type in('Polygon','MultiPolygon'):
            for p in geoms(g):
                a=aream(p); d=near(p)
                if r['subtype']=='river' and a<.12: continue
                if a>(.012 if d<15 else .05 if d<45 else .35): lakes[n if r['subtype']!='river' else '~'+n].append(p)
        elif r['subtype']=='river' and n: riv[n].append(g)
    L=[]
    for n,ps in lakes.items():
        for p in geoms(shapely.union_all([q.buffer(0) for q in ps]) if n else shapely.geometry.MultiPolygon(ps) if False else shapely.union_all([q.buffer(0) for q in ps])):
            a=aream(p); d=near(p); s=p.simplify(.0004 if d<25 else .0008 if d<60 else .002)
            for q in geoms(s):
                if q.geom_type!='Polygon' or len(q.exterior.coords)<4: continue
                c=q.representative_point(); L.append([round(a,2),n if a>.5 and n and n[0]!='~' else '',round(c.y*1e4),round(c.x*1e4),enc(q.exterior.coords)]+[enc(i.coords) for i in q.interiors if aream(shapely.Polygon(i))>.02])
    L.sort(key=lambda r:-r[0]); R=[]
    for n,gs in riv.items():
        m=[g for g in merge(gs)]; tot=sum(map(lenm,m))
        for g in m:
            if lenm(g)<3 or tot<(12 if near(g)<60 else 30): continue
            R.append([n,round(tot),enc(g.simplify(.0008 if near(g)<30 else .002).coords)])
    print('lakes',len(L),sum(len(x) for r in L for x in r[4:]),'rivers',len(R),sum(len(r[2]) for r in R)); return L,R
def towns():
    T=pq.read_table(SRC+'ov_places.parquet').to_pylist(); out=[]; seen=set()
    for r in T:
        if r['subtype']!='locality' or not r['names']: continue
        g=shapely.from_wkb(r['geometry']); p=r['population'] or {'city':30000,'town':8000,'village':1200}.get(r['class'],0); n=r['names']['primary']
        if p<(300 if near(g)<40 else 2500 if near(g)<90 else 9000) or (n in seen): continue
        seen.add(n); out.append([n.upper(),round(g.y*1e4),round(g.x*1e4),p])
    have=[(o[1]/1e4,o[2]/1e4) for o in out]
    for F in json.load(open(SRC+'ne_10m_populated_places_simple.json'))['features']:
        q=F['properties']; x,y=F['geometry']['coordinates']
        if q['adm0_a3']!='USA' or not(-116<x<-75 and 24<y<46) or q['pop_max']<150000 or -98.95<x<-94.25 and 31.3<y<35.05: continue
        out.append([q['name'].upper(),round(y*1e4),round(x*1e4),int(q['pop_max'])])
    out.sort(key=lambda t:-t[3]); print('towns',len(out)); return out
def far():                                                          # state lines and big lakes, for the wide views
    B=box(-116,23,-76,46); S=[]; W=[]
    for F in json.load(open(SRC+'ne_10m_admin_1_states_provinces_lines.json'))['features']:
        if not F['geometry']: continue
        g=shape(F['geometry']).intersection(B)
        for q in geoms(g):
            n=q.distance(Point(LON,LAT))
            if q.geom_type=='LineString' and q.length>.1: S.append(enc(q.simplify(.002 if n<3 else .02).coords))
    for F in json.load(open(SRC+'ne_10m_lakes.json'))['features']:
        g=shape(F['geometry']).intersection(B)
        for q in geoms(g):
            if q.geom_type=='Polygon' and q.area>.08 and not box(-98.95,31.3,-94.25,35.05).contains(q): W.append(enc(q.simplify(.015).exterior.coords))
    I=[]
    for F in json.load(open(SRC+'roads.json'))['features']:
        p=F['properties']
        if not F['geometry'] or p['type']!='Major Highway' or p.get('sov_a3')!='USA': continue
        g=shape(F['geometry']).intersection(B).difference(box(-98.95,31.3,-94.25,35.05))
        for q in geoms(g):
            if q.geom_type=='LineString' and q.length>.15: I.append(enc(q.simplify(.02).coords))
    print('states',len(S),sum(map(len,S)),'far lakes',len(W),sum(map(len,W)),'far roads',len(I),sum(map(len,I))); return S,W,I

# ---- heights: red and green hold the feet above -1000, in steps (one step = q ft) ----
def med(H):                                                         # single bad readings out
    P=np.pad(H,1,mode='edge'); S=np.stack([P[1+a:P.shape[0]-1+a,1+b:P.shape[1]-1+b] for a in(-1,0,1) for b in(-1,0,1)]); M=np.median(S,0); return np.where(abs(H-M)>150,M,H)
def terrain():
    out=[]
    for n,z,x0,y0,q in(('t0',5,5,10,20),('t1',8,57,101,8),('t2',10,235,409,4)):
        H=np.load(SRC+n+'.npy'); 
        for _ in range(3 if n!='t0' else 1): H=med(H)
        if n=='t1': H=np.clip(H,-20,3500)
        if n=='t2': H=np.clip(H,300,1300)
        if n=='t0': H=np.where(H<0,-400,H)
        v=np.clip(np.round((H+1000)/q),0,65535).astype(np.uint16); A=np.zeros(H.shape+(3,),np.uint8); A[...,0]=v>>8; A[...,1]=v&255
        p=f'gps-terrain{n[1]}.webp'; Image.fromarray(A).save(OUT+p,lossless=True,quality=100,method=6); print(p,H.shape,os.path.getsize(OUT+p),H.min(),H.max()); out.append([p,z,x0,y0,q])
    return out

# ---- the airports' own ground, for SafeTaxi: taxiways, ramps and the field round them ----
def ground():
    T=pq.read_table(SRC+'ov_airport.parquet').to_pylist(); tw=collections.defaultdict(list); ap=[]; pr=[]; hp=[]
    AX=math.radians(2.12); la0,lo0=33.177065,-96.588766; k0=math.cos(math.radians(la0)); ft=6076.12*60
    def un(x,y):                                                    # the app's feet along and across McKinney's runway -> lon, lat
        e=x*math.sin(AX)+y*math.cos(AX); n=x*math.cos(AX)-y*math.sin(AX); return lo0+e/ft/k0,la0+n/ft
    def lo(x,y): e=(x-lo0)*ft*k0; n=(y-la0)*ft; return n*math.cos(AX)+e*math.sin(AX),e*math.cos(AX)-n*math.sin(AX)
    for r in T:
        g=shapely.force_2d(shapely.from_wkb(r['geometry'])); d=near(g) if not g.is_empty else 999
        if d>85 or g.geom_type=='Point': continue
        t=dict(r['source_tags'] or []); ref=t.get('ref') or (r['names'] or {}).get('primary') or ''; c=r['class']
        if c in('taxiway','taxilane') and g.geom_type=='LineString':
            x,y=lo(g.centroid.x,g.centroid.y)
            if abs(x)<4600 and abs(y)<2600 and ref[:1]=='B' and len(ref)==2:   # McKinney: the names on the FAA's diagram (06644AD, 21 Jan 2027)
                ref=min({'B7':-3972,'B6':-3464,'B5':-1349,'B4':-56,'B3':1260,'B2':3463,'B1':3995}.items(),key=lambda q:abs(q[1]-lo(*g.interpolate(.8,normalized=True).coords[0])[0]))[0]
            if len(ref)>4: ref=''
            tw[(ref,1 if c=='taxilane' else 0,round(g.centroid.x*12),round(g.centroid.y*12))].append(g)
        elif c=='apron': ap+=[enc(q.simplify(3e-5).exterior.coords,1e5) for q in geoms(g)]
        elif 'airport' in c and g.geom_type in('Polygon','MultiPolygon'): pr+=[enc(q.simplify(8e-5).exterior.coords,1e5) for q in geoms(g)]
    X=[('B',[(3707,-552),(4000,-549)]),('B1',[(3995,-549),(3995,0)])]
    for n,l in X: tw[(n,0,0,0)].append(LineString([un(*p) for p in l]))
    out=[]
    for (n,l,_,_),L in tw.items():
        for g in merge(L): out.append([n,l,enc(g.simplify(1.5e-5).coords,1e5)])
    over=[enc([un(*p) for p in q],1e5) for q in([(3500,-75),(4035,-75),(4035,75),(3500,75)],[(-4030,-75),(-3500,-75),(-3500,75),(-4030,75)])]
    print('taxiways',len(out),sum(len(r[2]) for r in out),'ramps',len(ap),sum(map(len,ap)),'fields',len(pr),sum(map(len,pr))); return out,ap,pr,over

if __name__=='__main__':
    import nasr; A=nasr.airports(); N=[n[:2]+[n[2].replace('VOR/DME','VOR-DME')]+n[3:] for n in nasr.navaids()]; C,F=nasr.radios(); SP=nasr.airspace(); L,R=water(); S,W,I=far(); TW,AP,PR,OV=ground()
    D={'src':'the FAA (NASR and CIFP, 24 Dec 2026)','apt':A,'nav':N,'fix':nasr.fixes(),'ctr':C,'fss':F,'asp':[a[:5]+[enc([(q[1],q[0]) for q in a[5]])]+([a[6]] if a[6] else []) for a in SP],'road':roads(),'rail':rails(),'lake':L,'river':R,'town':towns(),'state':S,'far':W,'faroad':I,'twy':TW,'ramp':AP,'field':PR,'over':OV,'terr':terrain()}
    J=lambda v:json.dumps(v,ensure_ascii=False,separators=(',',':'))
    with open(OUT+'gps-data.js','w',encoding='utf8') as h:
        h.write('/* Made by tools/make_gps_data.py: don\'t edit by hand. What the GNX 375 (gps.js) knows about the world round McKinney.\n   Airports, runways, frequencies and navaids: '+D['src']+'. Roads, railroads, water and towns: (c) OpenStreetMap contributors, Overture Maps Foundation (ODbL).\n   State lines and far lakes: Natural Earth. For practice only, not for navigation. */\nwindow.ChairFlyingGPSData = {\n'+',\n'.join(f'"{k}":'+J(v) for k,v in D.items())+'\n};\n')
    print({k:len(J(v)) for k,v in D.items()}, os.path.getsize(OUT+'gps-data.js'))
    print(A[0]); print(collections.Counter(a[7] for a in A)); print(N[:6])
