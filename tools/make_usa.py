#!/usr/bin/env python3
"""Makes the folder gps-usa/ for the GNX 375 and the G3X (gps-usa.js): the whole USA, and the rest of the world in outline.
   The app as it is now (detail only round McKinney):  NAVDATA=downloads python make_usa.py appfolder near world wide   ->  gps-near.js and gps-world/
   The whole country in detail, for later:             NAVDATA=downloads python make_usa.py appfolder points air land world hills   ->  gps-usa/ (needs the older gps-usa.js to read it)
   points.txt  every airport, station and named fix; airways       the FAA (NASR and CIFP), as nasr.py reads them
   air.txt     the airspace                                        the FAA's CIFP
   v/*.json    land in squares of 5 degrees: coast, lakes, rivers, roads, railroads, towns       the USGS's 1:1,000,000 maps (public domain)
   h/*.webp    heights in the same squares                         the Terrain Tiles on AWS (USGS 3DEP and others)
   world.json  coasts, countries, lakes, big cities                Natural Earth (public domain) and the USGS
   The square round McKinney has its own, finer land in gps-data.js, so it's left out of v/ (LOCAL)."""
import collections, csv, json, math, os, re, sys
import nasr
from nasr import D, f, rd, cap, surf
OUT=os.path.join(sys.argv[1],'gps-usa','') if len(sys.argv)>1 else '/home/user/work/gps-usa/'
LOCAL=(-98.95,31.3,-94.25,35.05)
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

# ---- airports, stations and fixes ----
FQ={'ATIS':'A','AWOS':'W','ASOS':'S','Clearance':'C','Ground':'G','Tower':'T','CTAF':'F','UNICOM':'U','Approach':'P','Departure':'D'}
def size(a): r=a[10][0][2] if a[10] else 0; return 'P' if a[7] else 'L' if a[8] and r>=6000 else 'M' if a[8] or a[9] and r>=4000 else 'S'
# its time zone, as a letter: how far behind UTC in winter (negative: ahead of it), and small where they have no daylight saving time
def zones():
    from timezonefinder import TimezoneFinder; from zoneinfo import ZoneInfo; import datetime as dt
    T=TimezoneFinder()
    def z(la,lo):
        n=T.timezone_at(lat=la,lng=lo); 
        if not n: return 'G'
        o=[-ZoneInfo(n).utcoffset(dt.datetime(2027,m,15,12)).total_seconds()/3600 for m in(1,7)]; h=round(o[0]); c='ABCDEFGHIJKLMNOP'[h+1] if 0<=h+1<16 else 'X'; return c if o[0]!=o[1] else c.lower()
    return z
def airports():
    out=[]; zone=zones()
    for a in nasr.airports(1e9):
        rw=[]
        for q in a[10]:
            e=''
            if len(q)>=10: e=','.join(str(v) for v in (q[6]-a[4],q[7]-a[5],q[8]-a[4],q[9]-a[5]))+(','+q[10].replace(' / ','') if len(q)>10 else '')
            rw.append('%s/%s,%d,%d,%s%d%s'%(q[0],q[1],q[2],q[3],q[4],q[5],','+e if e else ''))
        m=a[12] if len(a)>12 else {}
        out.append('|'.join([a[0],str(a[4]),str(a[5]),size(a)+str(a[7])+str(a[8])+str(a[9])+zone(a[4]/1e5,a[5]/1e5),a[3],str(a[6]),a[1],a[2],';'.join(rw),' '.join(FQ[q[0]]+str(q[1]) for q in a[11]),m.get('fuel',''),m.get('ap','')]))
    return out
def navaids():
    return ['|'.join([n[0],str(n[3]),str(n[4]),n[2].replace('VOR/DME','VOR-DME'),str(n[5]),str(n[6]),n[7],str(n[8]),n[9],n[1],n[10]]) for n in nasr.navaids(1e9)]
def fixes():
    S=collections.defaultdict(list); n=0
    for r in rd('FIX_BASE'):
        la,lo,u=f(r['LAT_DECIMAL']),f(r['LONG_DECIMAL']),r['FIX_USE_CODE'].strip()
        if la is None or not re.fullmatch('[A-Z]{5}',r['FIX_ID']) or u not in('WP','RP','MR','MW','VFR'): continue
        if not close(la,lo) and not on(EXTRA,r['FIX_ID'],la,lo): continue
        c=r['CHARTS'].split(','); S[r['STATE_CODE'] or '--'].append((r['FIX_ID'],la,lo,('ENROUTE LOW' in c)+2*('ENROUTE HIGH' in c)+4*(u=='VFR'))); n+=1
    out=[]
    for s in sorted(S):                                             # in strips, there and back, so that the steps between them are small
        l=sorted(S[s],key=lambda q:(math.floor(q[1]*3),(q[2] if math.floor(q[1]*3)%2 else -q[2]))); a=b=0; t=''
        for i,la,lo,fl in l: X,Y=round(lo*1e5),round(la*1e5); t+=i+'0123456789'[fl]+enc([(X-a,Y-b)],1); a,b=X,Y
        out.append(s+t)
    print('fixes',n); return out
# ---- airways: low (V, T) and high (J, Q), from the CIFP ----
def ll(s): n=2 if s[0] in 'NS' else 3; d=int(s[1:1+n])+int(s[1+n:3+n])/60+int(s[3+n:])/360000; return -d if s[0] in 'SW' else d
def airways():
    FX={}; AW=collections.OrderedDict(); L=open(D+'cifp/x/FAACIFP18',encoding='latin1').read().split('\n')
    for l in L:
        if len(l)<123 or l[0]!='S': continue
        if l[4:6]=='EA' and l[21] in ' 01': FX[l[13:18].strip(),l[19:21],'EA']=(ll(l[32:41]),ll(l[41:51]),'I')
        elif l[4]=='D' and l[21] in ' 01':
            q=l[32:41]+l[41:51]; q=q if q.strip() else l[55:74]
            if q.strip(): FX[l[13:17].strip(),l[19:21],'D'+l[5]]=(ll(q[:9]),ll(q[9:]),'N' if l[5]=='B' else 'V')
        elif l[4:6]=='PN' or l[4]=='P' and l[12]=='N':
            if l[32:51].strip(): FX[l[13:17].strip(),l[19:21],'PN']=(ll(l[32:41]),ll(l[41:51]),'N')
    miss=0; ME={}      # (the lowest altitude for each stretch, in hundreds of feet: from the NASR)
    for r in csv.DictReader(open(D+'nasr/x/AWY_SEG_ALT.csv',encoding='latin1')):
        a=[int(r[q]) for q in('MIN_ENROUTE_ALT','MIN_ENROUTE_ALT_OPPOSITE') if r[q]] or [int(r[q]) for q in('GPS_MIN_ENROUTE_ALT','GPS_MIN_ENROUTE_ALT_OPPOSITE') if r[q]]
        if a: ME[r['AWY_ID'],r['FROM_POINT'].strip(),r['TO_POINT'].strip()]=ME[r['AWY_ID'],r['TO_POINT'].strip(),r['FROM_POINT'].strip()]=math.ceil(max(a)/100)
    for l in L:
        if l[4:6]!='ER' or len(l)<123 or l[38] not in '01': continue
        n=l[13:18].strip()
        if not re.fullmatch(r'[VTJQ]\d+',n): continue
        v=FX.get((l[29:34].strip(),l[34:36],l[36:38]))
        if v is None: miss+=1
        AW.setdefault((n,l[1:4]),[]).append((l[29:34].strip(),v,l[40]=='E'))
    if AREA:                                                        # (a stretch counts when one of its ends is near)
        for q,p in list(AW.items()):
            n=[bool(v) and close(v[0],v[1]) for i,v,e in p]; l=[]
            for j,(i,v,e) in enumerate(p):
                on=n[j] or j and n[j-1] and not p[j-1][2] or j+1<len(p) and n[j+1] and not e; l.append((i,v if on else None,e or on and not n[j] and (j+1<len(p) and not n[j+1])))
            AW[q]=l
    pool={}; out=[]
    def k(i,v): 
        q=(i,round(v[0]*1e5),round(v[1]*1e5),v[2]); pool.setdefault(q,len(pool)); return pool[q]
    for (n,_),p in AW.items():
        run=[]
        for i,v,end in p:
            if v: run.append(k(i,v))
            if (v is None or end) and run:
                if len(run)>1: out.append((n,run))
                run=[]
        if len(run)>1: out.append((n,run))
    nm=[q[0] for q in pool]; seg=[(n,nm[a],nm[b]) in ME for n,r in out for a,b in zip(r,r[1:])]; print('airways',len(out),'points',len(pool),'without a place',miss,'stretches',len(seg),'with an altitude',sum(seg)); return [' '.join('%s,%d,%d%s'%(q[0],q[1],q[2],{'I':'','V':',V','N':',N'}[q[3]]) for q in pool),' '.join(n+':'+'.'.join(map(str,r))+':'+'.'.join(str(ME.get((n,nm[a],nm[b]),'')) for a,b in zip(r,r[1:])) for n,r in out)]
EXTRA={}       # (the ends of the airways that stick out)
def on(E,i,la,lo): return i in E and any(abs(a-la)<.01 and abs(o-lo)<.01 for a,o in E[i])
AREA=None      # only what's so many miles round McKinney
def close(la,lo): return AREA is None or nasr.far(la,lo)<=AREA
def points():
    A,N,F,W=airports(),navaids(),fixes(),airways();
    if AREA: A,N=[[l for l in Q if close(int(l.split('|')[a])/1e5,int(l.split('|')[a+1])/1e5)] for Q,a in((A,1),(N,1))]
    os.makedirs(OUT,exist_ok=True)
    open(OUT+'points.txt','w',encoding='utf8').write('\n\n'.join('\n'.join(x) for x in(A,N,F,W))+'\n')
    print('airports',len(A),sum(map(len,A)),'stations',len(N),sum(map(len,N)),'fixes',sum(map(len,F)),'airways',sum(map(len,W)),'file',os.path.getsize(OUT+'points.txt'))
def air():
    S=[a for a in nasr.airspace(1e9) if a[3]>a[2] and (AREA is None or min(nasr.far(*q) for q in a[5])<=AREA)];     # (from the ground to the ground: a piece that's left out of the area round it)
    o=['|'.join([a[0],a[1],str(a[2]),str(a[3]),a[4],a[6],enc([(q[1],q[0]) for q in a[5]])]) for a in S]
    assert not any('|' in ''.join(a[1:5:3]) for a in S); open(OUT+'air.txt','w',encoding='utf8').write('\n'.join(o)); print('airspace',len(o),collections.Counter(a[0] for a in S),os.path.getsize(OUT+'air.txt'))
# ---- only McKinney's surroundings, for the app as it is now: python3 make_usa.py <app folder> near  ->  gps-near.js, what gps-data.js doesn't say ----
def near():
    global AREA; app=os.path.dirname(OUT.rstrip('/')); old=open(app+'/gps-data.js',encoding='utf8').read()
    AREA=200; A=[l for l in airports() if close(int(l.split('|')[1])/1e5,int(l.split('|')[2])/1e5)]; n=len(A)
    A=[l for l in A if l.split('|')[3][1]!='0' and (l.split('|')[3][1]=='3' or any(len(q.split(','))>4 for q in l.split('|')[8].split(';')))]; N=[]      # (seaplane bases, and where the runways of the private ones are)
    AREA=160; W=airways(); EXTRA.clear()
    for q in W[0].split(' '): q=q.split(','); EXTRA.setdefault(q[0],[]).append((int(q[1])/1e5,int(q[2])/1e5))
    F=fixes(); N=[l for l in navaids() if nasr.far(*[int(v)/1e5 for v in l.split('|')[1:3]])>199 and on(EXTRA,l.split('|')[0],*[int(v)/1e5 for v in l.split('|')[1:3]])]
                                                                   # (160: so far that every airway of gps-procdata.js is whole)
    S=[a for a in nasr.airspace(1e9) if a[3]>a[2] and min(nasr.far(*q) for q in a[5])<=150]; R=[]
    for a in S:
        e=enc([(q[1],q[0]) for q in a[5]])
        if json.dumps(e,ensure_ascii=False)[1:-1] not in old: R.append('|'.join([a[0],a[1],str(a[2]),str(a[3]),a[4],a[6],e]))
    o='/*\n  CHAIR FLYING - more about the places round McKinney that are in gps-data.js: which chart a fix is on, the lowest altitudes of the airways, seaplane bases, private runways.\n  Made by tools/make_usa.py from the FAA\'s files (NASR and CIFP, 24 Dec 2026). For practice only, not for navigation.\n*/\n'
    o+='window.ChairFlyingGPSNear = {\n  points: '+json.dumps('\n\n'.join('\n'.join(x) for x in(A,N,F,W)),ensure_ascii=False)+',\n  air: '+json.dumps('\n'.join(R),ensure_ascii=False)+'\n};\n'
    open(app+'/gps-near.js','w',encoding='utf8').write(o); print('near: airports',len(A),'of',n,'stations',[l.split('|')[0] for l in N],'airspace',len(S),'new',[r.split('|')[1] for r in R],len(o.encode()))
if __name__=='__main__':
    W=sys.argv[2:]; AREA=next((float(w[5:]) for w in W if w.startswith('area=')),None); W=[w for w in W if w[:5]!='area='] or ['points','air','land','world','hills']
    if 'near' in W: near()
    if 'points' in W: points()
    if 'air' in W: air()
    if {'land','world','hills','wide'}&set(W):
        import make_land as M; M.OUT=os.path.join(os.path.dirname(OUT.rstrip('/')),'gps-world','') if set(W)<={'near','world','wide'} else OUT; os.makedirs(M.OUT,exist_ok=True)
        for n in ('world','land','hills'):
            if n in W: getattr(M,n)()
        if 'wide' in W: M.hills(wide=True)
