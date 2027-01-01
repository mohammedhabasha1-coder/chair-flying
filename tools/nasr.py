"""The FAA's own airport, navaid, waypoint and radio data (NASR CSVs, https://nfdc.faa.gov, public domain) and its approaches and airspace (CIFP)."""
import csv, math, os, re, collections
D=os.path.join(os.environ.get('NAVDATA','/home/user/navdata'),''); N=D+'nasr/x/'; LAT,LON=33.177898,-96.5905
def nm(a,b):
    p,q=math.radians(a[0]),math.radians(b[0]); d=math.radians(b[1]-a[1]); return math.degrees(math.acos(min(1,math.sin(p)*math.sin(q)+math.cos(p)*math.cos(q)*math.cos(d))))*60
def far(la,lo): return nm((LAT,LON),(la,lo))
def f(v,d=None):
    try: return float(v)
    except Exception: return d
rd=lambda n: csv.DictReader(open(N+n+'.csv',encoding='utf8',errors='replace'))
UP={'II','III','IV','DFW','NAS','JRB','AFB','NALF','NOLF','AAF','AHP','LLC','USA','ATV','HQ','EMS','UT','ISD','TX','OK','LA','AR','RV','HCA','VA','GS','TV','KTVT','KXAS','WFAA','CBS','NBC','ABC','PZ','PHI','MD','JPS','BNSF','GSW','TCU','SMU','OU','OSU','UTMB','UPS','IBM','TXU','AT&T','LZ','PD','C/D','J-J','XTO','AG','DPS','BP'}
def cap(s):
    def w(m):
        x=m.group(0)
        if x in UP or len(x)==1: return x
        if re.match(r"MC[A-Z]{3}",x) and x not in('MCALESTER',): return 'Mc'+x[2:].capitalize()
        return x.capitalize()
    s=re.sub(r"[A-Z&][A-Z&']*",w,s.strip()); s=re.sub(r"\bMc ([A-Z])",r"Mc\1",s); return re.sub(r"\b(And|Of|The|At|In|On|For)\b(?!^)",lambda m:m.group(0).lower() if m.start() else m.group(0),s)
def surf(s):
    s=s.upper()
    return 'H' if re.search('ASPH|CONC|PEM|PSP|MATS|BRICK|TREATED|METAL|STEEL|ALUM|WOOD|ROOF',s) else 'W' if 'WATER' in s else 'G' if 'GRVL' in s or 'GRAVEL' in s else 'T' if 'TURF' in s or 'GRASS' in s or 'SOD' in s else 'D' if 'DIRT' in s or 'CALICHE' in s else 'T'
USE=[('ATIS','ATIS'),('CD','Clearance'),('GND','Ground'),('LCL','Tower'),('CTAF','CTAF'),('UNICOM','UNICOM'),('APCH','Approach'),('DEP','Departure')]
def approaches():      # the best kind of approach each airport has, from the CIFP
    B={}; rank=['ILS','LOC','RNAV','VOR','NDB']
    kind={'I':'ILS','L':'LOC','B':'LOC','X':'LOC','U':'LOC','R':'RNAV','H':'RNAV','P':'RNAV','V':'VOR','D':'VOR','S':'VOR','T':'VOR','N':'NDB','Q':'NDB'}
    for l in open(D+'cifp/x/FAACIFP18',encoding='latin1'):
        if l[:5]=='SUSAP' and l[12]=='F':
            k=kind.get(l[13]); a=l[6:10].strip()
            if k and (a not in B or rank.index(k)<rank.index(B[a])): B[a]=k
    return B
def airports(R=200):      # (R: how far from McKinney, in miles. All of them: seaplane bases too, kind 3, and the private ones' runways in full)
    every=R>1000
    AP=approaches(); RW=collections.defaultdict(list); RE=collections.defaultdict(dict); FQ=collections.defaultdict(list); T=set()
    for r in rd('APT_RWY'): RW[r['SITE_NO']].append(r)
    for r in rd('APT_RWY_END'): RE[r['SITE_NO'],r['RWY_ID']][r['RWY_END_ID']]=r
    for r in rd('ATC_BASE'):
        if r['FACILITY_TYPE'].startswith('ATCT'): T.add(r['SITE_NO'])
    for r in rd('FRQ'):
        m=re.match(r'(\d+\.?\d*)',r['FREQ']); v=f(m.group(1)) if m else None
        if not v or not 118<=v<137: continue
        u=r['FREQ_USE'].upper(); t=None
        if r['FACILITY_TYPE']=='ASOS_AWOS': t='ASOS' if r['SERVICED_SITE_TYPE'].startswith('ASOS') else 'AWOS'
        elif r['SERVICED_SITE_TYPE'] in('AIRPORT','HELIPORT','SEAPLANE BASE'):
            for a,b in USE:
                if re.search(r'(^|[ -])'+a+r'\b',u) and not u.endswith((' STAR',' DP')) : t=b; break
        if t: FQ[r['SERVICED_FACILITY']].append((t,round(v*1000)))
    out=[]; order=['ATIS','AWOS','ASOS','Clearance','Ground','Tower','CTAF','UNICOM','Approach','Departure']
    for r in rd('APT_BASE'):
        if r['SITE_TYPE_CODE'] not in('AHC' if every else 'AH') or r['ARPT_STATUS']!='O': continue
        la,lo=f(r['LAT_DECIMAL']),f(r['LONG_DECIMAL'])
        if la is None or not every and (abs(la-LAT)>3.6 or abs(lo-LON)>4.3): continue
        d=far(la,lo)
        if d>R: continue
        heli=r['SITE_TYPE_CODE']=='H'; sea=r['SITE_TYPE_CODE']=='C'; pub=r['FACILITY_USE_CODE']=='PU' and not heli and not sea; lid=r['ARPT_ID']; ident=r['ICAO_ID'] or lid; twr=r['SITE_NO'] in T
        fq=sorted(set(FQ[lid]),key=lambda q:(order.index(q[0]),q[1])); rw=[]
        if any(q[0]=='ASOS' for q in fq): fq=[q for q in fq if q[0]!='AWOS']
        for q in RW[r['SITE_NO']]:
            L,W=f(q['RWY_LEN'],0),f(q['RWY_WIDTH'],0); E=RE[r['SITE_NO'],q['RWY_ID']]; ids=q['RWY_ID'].split('/')
            if not L or heli: continue
            e=[E.get(i,{}) for i in (ids+[''])[:2]]; p=[(f(x.get('LAT_DECIMAL')),f(x.get('LONG_DECIMAL'))) for x in e]
            if p[0][0] is None or p[1][0] is None:
                h=f(e[0].get('TRUE_ALIGNMENT'))
                if h is None:
                    n=''.join(c for c in ids[0] if c.isdigit()); h=int(n)*10+3 if n and int(n)<=36 else None
                if h is None: p=None
                else: x=L/2/6076.12/60; dn,de=x*math.cos(math.radians(h)),x*math.sin(math.radians(h))/math.cos(math.radians(la)); p=[(la-dn,lo-de),(la+dn,lo+de)]
            pat=[('R' if x.get('RIGHT_HAND_TRAFFIC_PAT_FLAG')=='Y' else 'L') for x in e]
            rw.append([ids[0],ids[1] if len(ids)>1 else '',round(L),round(W),surf(q['SURFACE_TYPE_CODE']),1 if q['RWY_LGT_CODE'] not in('','NONE') else 0]+([round(v*1e5) for v in p[0]+p[1]] if p else [])+([' / '.join(pat)] if p and 'R' in pat else []))
        rw.sort(key=lambda q:-q[2])
        if not pub and d>45 and not every: rw=[q[:6] for q in rw[:1]]
        m=dict()
        fu=[x for x in re.split(r'[, ]+',r['FUEL_TYPES']) if x]
        if fu: m['fuel']=', '.join({'100LL':'100LL','A':'Jet A','A1':'Jet A-1','A+':'Jet A+','A1+':'Jet A-1+','MOGAS':'Mogas','UL94':'UL94','UL91':'UL91','100':'100','80':'80','J8':'Jet','J5':'Jet','A++':'Jet A++','B':'Jet B','B+':'Jet B','G100UL':'G100UL','100R':'100R','UL100E':'UL100E'}.get(x,x) for x in fu)
        a=AP.get(ident) or AP.get(lid)
        if a: m['ap']=a
        o=[ident,cap(r['ARPT_NAME'])[:34],cap(r['CITY']),r['STATE_CODE'],round(la*1e5),round(lo*1e5),round(f(r['ELEV'],0)),2 if heli else 3 if sea else 0 if pub else 1,1 if twr else 0,1 if fu and pub else 0,rw,[list(q) for q in fq]]
        if m: o.append(m)
        out.append(o)
    out.sort(key=lambda a:far(a[4]/1e5,a[5]/1e5)); return out
def navaids(R=200):
    out=[]
    for r in rd('NAV_BASE'):
        t=r['NAV_TYPE']; la,lo=f(r['LAT_DECIMAL']),f(r['LONG_DECIMAL'])
        if t not in('VOR','VORTAC','VOR/DME','TACAN','NDB','NDB/DME','DME','MARINE NDB') or r['NAV_STATUS']=='SHUTDOWN' or la is None or far(la,lo)>R: continue
        k=f(r['FREQ'],0)
        if not k and r['CHAN']:      # (a TACAN or DME: the VOR frequency its channel goes with)
            c=int(re.match(r'\d+',r['CHAN']).group(0)); k=(108+(c-17)*.1 if 17<=c<=59 else 112.3+(c-70)*.1 if 70<=c<=126 else 0)+(.05 if r['CHAN'][-1]=='Y' else 0)
        out.append([r['NAV_ID'],cap(r['NAME']),t,round(la*1e5),round(lo*1e5),round(k,2) if t[:3]!='NDB' else round(k),round(f(r['MAG_VARN'],0))*(-1 if r['MAG_VARN_HEMIS']=='W' else 1),{'VH':'H','H':'H','VL':'L','L':'L','T':'T'}.get(r['ALT_CODE'],''),round(f(r['ELEV'],0)),r['STATE_CODE'],cap(r['CITY'])])
    out.sort(key=lambda a:far(a[3]/1e5,a[4]/1e5)); return out
def fixes(R=130):      # the named waypoints: "ID,lat,lon,state" in 1e-4 degrees from McKinney
    out=[]
    for r in rd('FIX_BASE'):
        la,lo=f(r['LAT_DECIMAL']),f(r['LONG_DECIMAL'])
        if la is None or abs(la-LAT)>3 or far(la,lo)>R or not re.fullmatch('[A-Z]{5}',r['FIX_ID']) or r['FIX_USE_CODE'].strip() not in('WP','RP','MR','MW'): continue
        out.append((far(la,lo),r['FIX_ID'],la,lo,r['STATE_CODE']))
    out.sort(); st={'TX':'','OK':'1','AR':'2','LA':'3'}
    return ' '.join('%s%d,%d%s'%(i,round((a-LAT)*1e4),round((o-LON)*1e4),','+st[s] if st.get(s) else '') for _,i,a,o,s in out)
def radios():      # the nearest center and flight service outlets: name, lat, lon, frequencies
    A=collections.OrderedDict(); B=collections.OrderedDict()
    for r in rd('FRQ'):
        m=re.match(r'(\d+\.?\d*)(.*)',r['FREQ']); v=f(m.group(1)) if m else None; la,lo=f(r['LAT_DECIMAL']),f(r['LONG_DECIMAL'])
        if not v or la is None: continue
        if r['FACILITY_TYPE'] in('RCAG','ARTCC') and r['SERVICED_SITE_TYPE'] in('RCAG','ARTCC') and 118<=v<137 and v!=121.5 and far(la,lo)<200:
            A.setdefault((r['SERVICED_FAC_NAME'],round(la*1e5),round(lo*1e5),r['ARTCC_OR_FSS_ID']),set()).add(round(v*1000))
        if r['FACILITY_TYPE'] in('RCO','FSS') and 108<=v<137 and v!=121.5 and far(la,lo)<200:
            B.setdefault((r['SERVICED_FAC_NAME'] or r['FAC_NAME'],round(la*1e5),round(lo*1e5),r['ARTCC_OR_FSS_ID']),set()).add((round(v*1000),'R' if 'R' in m.group(2) else ''))
    g=lambda Q: sorted([[cap(k[0]),k[1],k[2],k[3],sorted(v)] for k,v in Q.items()],key=lambda a:far(a[1]/1e5,a[2]/1e5))
    return g(A),g(B)
if __name__=='__main__':
    a=airports(); print(len(a),collections.Counter(x[7] for x in a),sum(x[8] for x in a)); 
    for i in('KTKI','F46','KADS','T31','KDFW','KGVT','TE66'): print(next((x for x in a if x[0]==i),None))
    import random; print([x[1] for x in random.sample(a,40)])
    n=navaids(); print(len(n),n[:6]); x=fixes(); print(len(x.split()),len(x),x[:120]); c,s=radios(); print(len(c),c[:3]); print(len(s),s[:4])
def airspace(R=150):      # class B, C, D, MOAs and restricted areas (CIFP, ARINC 424): [class, name, floor ft, ceiling ft, [points]]
    def ll(s):
        if len(s)<8 or s[0] not in 'NSEW': return None
        n=2 if s[0] in 'NS' else 3; d=int(s[1:1+n])+int(s[1+n:3+n])/60+int(s[3+n:])/360000; return -d if s[0] in 'SW' else d
    def alt(s,u):
        s=s.strip()
        return 0 if s in('GND','SFC') or not s else 99999 if s.startswith('UNL') else int(s[2:])*100 if s.startswith('FL') else int(s)
    G=collections.OrderedDict()
    for l in open(D+'cifp/x/FAACIFP18',encoding='latin1'):
        if l[4:6] not in('UC','UR') or l[24] not in '01': continue
        k=(l[4:6],l[6:19],l[19]); s=G.setdefault(k,{'cls':l[16] if l[5]=='C' else l[8],'typ':l[8],'des':l[9:19].strip(),'name':'','seg':[],'lo':None,'hi':None,'ctr':l[9:14].strip()})
        if l[93:123].strip(): s['name']=l[93:123].strip()
        if l[81:86].strip(): s['lo']=alt(l[81:86],l[86])
        if l[87:92].strip(): s['hi']=alt(l[87:92],l[92])
        s['seg'].append((l[30:32],ll(l[32:41]),ll(l[41:51]),ll(l[51:60]),ll(l[60:70]),l[70:74].strip()))
    out=[]
    for s in G.values():
        if s['cls'] not in ('BCDMRPWA' if R>1000 else 'BCDMRP') or R<=1000 and s['typ']=='W' or s['typ']=='D': continue      # (typ D: a danger area, not class D)
        p=[]; S=s['seg']; first=next(((a[1],a[2]) for a in S if a[1] is not None),(S[0][3],S[0][4]))
        if first[0] is None or far(*first)>R+40: continue
        ck=math.cos(math.radians(first[0]))
        for i,(v,la,lo,cla,clo,r) in enumerate(S):
            if v[0]=='C':
                r=int(r)/10/60; p=[(cla+r*math.cos(a*math.pi/36),clo+r*math.sin(a*math.pi/36)/ck) for a in range(73)]; break
            p.append((la,lo)); n=S[(i+1)%len(S)]; e=(n[1],n[2])
            if v[0] in 'LR' and cla is not None:
                a=math.atan2((lo-clo)*ck,la-cla); b=math.atan2((e[1]-clo)*ck,e[0]-cla); q=math.hypot((lo-clo)*ck,la-cla); w=(b-a)%(2*math.pi) if v[0]=='R' else -((a-b)%(2*math.pi)); m=max(2,int(abs(w)/math.radians(5)))
                p+=[(cla+q*math.cos(a+w*j/m),clo+q*math.sin(a+w*j/m)/ck) for j in range(1,m)]
        if p[0]!=p[-1]: p.append(p[0])
        if min(far(*a) for a in p)>R: continue
        nme=re.sub(r' AREA [A-Z0-9]+$| CLASS [BCD].*$| AIRPORT$','',re.sub(r'\s+',' ',s['name'] or s['des']).strip()); out.append([s['cls'],nme,s['lo'] or 0,s['hi'] or 0,s['ctr'] if s['cls'] in 'BCD' else s['des'],p])
    W={(r['ICAO_ID'] or r['FACILITY_ID']):(r['PRIMARY_APCH_RADIO_CALL'],r['TWR_CALL']) for r in rd('ATC_BASE')}
    for a in out:
        w=W.get(a[4]); a.append('' if not w or a[0] not in 'BCD' else (w[1]+' TWR' if w[1] else '') if a[0]=='D' else (w[0]+' APP' if w[0] else ''))
    out.sort(key=lambda a:min(far(*q) for q in a[5])); return out
if __name__=='__main__':
    q=airspace(); print(len(q),collections.Counter(a[0] for a in q),sum(len(a[5]) for a in q))
    for a in q[:14]+[a for a in q if a[0] in 'MRP'][:12]: print(a[:5],len(a[5]))
