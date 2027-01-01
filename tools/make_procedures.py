"""Writes gps-procdata.js: the approaches, departures, arrivals and airways the GPS knows, from the FAA's CIFP (public domain).
   Needs tools/nasr.py and its data folder (NAVDATA). Run: python3 make_procedures.py out.js"""
import collections,json,math,re,sys
import nasr
from nasr import D,far
R=130
F=D+'cifp/x/FAACIFP18'
B36='0123456789abcdefghijklmnopqrstuvwxyz'
def b36(n):
    s=''
    while True:
        s=B36[n%36]+s; n//=36
        if not n: return s
def ll(s):
    n=2 if s[0] in 'NS' else 3; d=int(s[1:1+n])+int(s[1+n:3+n])/60+int(s[3+n:])/360000; return -d if s[0] in 'SW' else d
def num(s,k=10):
    s=s.strip(); return '' if not s or not s.lstrip('-').isdigit() else ('%g'%(int(s)/k))
AP={a[0]:a for a in nasr.airports() if far(a[4]/1e5,a[5]/1e5)<=R}
# every fix by (ident, region, section, airport for terminal ones)
FX={}; PP={}; LOC={}
L=open(F,encoding='latin1').read().split('\n')
for l in L:
    if len(l)<123 or l[:4]!='SUSA': continue
    k=l[4:6]
    if k=='EA' and l[21] in ' 01': FX[l[13:18].strip(),l[19:21],'EA','']=(ll(l[32:41]),ll(l[41:51]),'I')
    elif l[4]=='D' and l[21] in ' 01':
        q=l[32:41]+l[41:51]; dm=l[55:64]+l[64:74]; p=q if q.strip() else dm
        if p.strip(): FX[l[13:17].strip(),l[19:21],'D'+l[5],l[6:10].strip()]=FX[l[13:17].strip(),l[19:21],'D'+l[5],'']=(ll(p[:9]),ll(p[9:]),'N' if l[5]=='B' else 'V')
    elif l[4]=='P' and l[12] in 'CN' and l[21] in ' 01': FX[l[13:18].strip(),l[19:21],'P'+l[12],l[6:10].strip()]=(ll(l[32:41]),ll(l[41:51]),'I' if l[12]=='C' else 'N')
    elif l[4]=='P' and l[12]=='G' and l[21] in ' 01' and l[32:51].strip(): FX[l[13:18].strip(),l[10:12],'PG',l[6:10].strip()]=(ll(l[32:41]),ll(l[41:51]),'R',int(l[66:71]) if l[66:71].strip() else 0,int(l[75:77]) if l[75:77].strip() else 50)
    elif l[4]=='P' and l[12]=='A' and l[21] in ' 01' and l[32:51].strip(): FX[l[6:10].strip(),l[10:12],'PA',l[6:10].strip()]=(ll(l[32:41]),ll(l[41:51]),'A')
    elif l[4]=='P' and l[12]=='P':
        k2=(l[6:10].strip(),l[13:19].strip()); q=PP.setdefault(k2,{})
        if l[26]=='0' or l[26:27]=='0': pass
        if re.match(r'\d{4}W',l[28:33]): q.update(id=l[32:36],gpa=int(l[66:70])/100 if l[66:70].strip().isdigit() else None,tch=round(int(l[102:108])/10) if l[102:108].strip().isdigit() and l[108]=='F' else None)
        else:
            m=re.search(r'\s(\d{5})\s{20,}',l[45:]); 
            if m: q['ch']=int(m.group(1))
pool=[]; idx={}
def fix(ident,reg,sec,apt):
    i=ident.strip()
    if not i: return ''
    sec=sec if sec!='D ' else 'D '
    for k in ((i,reg,sec,apt),(i,reg,sec,''),(i,reg,'PC',apt),(i,reg,'EA',''),(i,reg,'DB','')):
        if k in FX: v=FX[k]; break
    else: raise KeyError((ident,reg,sec,apt))
    key=(i,round(v[0]*1e5),round(v[1]*1e5))
    if key not in idx: idx[key]=len(pool); pool.append([i,key[1],key[2],v[2]]+list(v[3:]))
    return b36(idx[key])
def leg(l):
    a=l[6:10].strip(); p=l[47:49]; d=l[39:43]; al=l[82]; 
    def alt(s): s=s.strip(); return '' if not s else str(int(s[2:])*100) if s.startswith('FL') else str(int(s))
    a1,a2=alt(l[84:89]),alt(l[89:94])
    role=''.join(c for c in (d[1] if d[1] in 'YB' else '',{'S':'S','M':'m'}.get(d[2],'') ,d[3] if d[3] in 'ACDFIMHB' else '') if c)
    role=role.replace('B','B') if d[3]=='B' else role
    dist=l[74:78]; dist=('T'+num(dist[1:])) if dist[:1]=='T' else num(dist)
    c=''; r=''
    if p=='AF': c=fix(l[50:54],l[54:56],l[78:80],a); r=num(l[66:70]); 
    elif p=='RF': c=fix(l[106:111],l[112:114],l[114:116],a); r=num(l[56:62],1000)
    crs=num(l[70:74])
    if p=='PI': c=''
    out=[p,fix(l[29:34],l[34:36],l[36:38],a),role,l[43].strip(),crs,dist,al.strip()+a1+('/'+a2 if a2 else ''),l[99:102].strip().lstrip('0'),num(l[102:106],100),c,r]
    if p=='AF': out[4]=num(l[62:66])      # where on the arc it ends (radial); the start's the fix before it
    while out and out[-1]=='': out.pop()
    return ','.join(out)
P=collections.OrderedDict(); LV={}
for l in L:
    if l[:5]!='SUSAP' or len(l)<123 or l[12] not in 'DEF': continue
    a=l[6:10].strip()
    if a not in AP: continue
    k=(a,l[12],l[13:19].strip())
    if l[38] not in '01':
        if l[12]=='F' and l[39]=='W':      # which minimums it has: LPV, LP, LNAV/VNAV, LNAV
            s=l[40:80]; LV.setdefault(k,[]); 
            for q in re.findall(r'(?<=A)(LPV|LP(?!V)|LNAV/VNAV|LNAV(?!/))',s): LV[k].append(q)
        continue
    P.setdefault(k,collections.OrderedDict()).setdefault((l[19],l[20:25].strip()),[]).append(l)
# a leg with nothing to go on: leave the procedure out and say so
out={'F':collections.OrderedDict(),'D':collections.OrderedDict(),'E':collections.OrderedDict()}; bad=[]; share={}
for (a,t,n),R_ in P.items():
    try: g=[[k[0],k[1],';'.join(leg(x) for x in v)] for k,v in R_.items()]
    except KeyError as e: bad.append((a,t,n,str(e))); continue
    e=[n,g]
    if t=='F':
        q=next(iter([k for k in R_ if k[0] not in 'A']),None); lv=LV.get((a,t,n),[]); pp=PP.get((a,n),{})
        e.append({k:v for k,v in dict(lv=lv or None,ch=pp.get('ch'),id=pp.get('id'),gpa=pp.get('gpa'),tch=pp.get('tch')).items() if v})
        # the final course's reference and the glide angle, from the leg to the missed approach point
    s=json.dumps(e,separators=(',',':'))
    if s in share: out[t].setdefault(a,[]).append(share[s])
    else:
        share[s]=(a,t,len(out[t].get(a,[]))); out[t].setdefault(a,[]).append(e)
# airways: low (V, T) and high (J, Q); the runs of points within reach
AW=collections.OrderedDict(); cur={}
for l in L:
    if l[:6]!='SUSAER' or l[38] not in '01': continue
    n=l[13:18].strip()
    if n[0] not in 'VTJQ' or not n[1:].isdigit(): continue
    k=(l[29:34].strip(),l[34:36],l[36:38]); v=FX.get(k+('',))
    ok=v is not None and far(v[0],v[1])<=R+25
    AW.setdefault(n,[]).append((k,ok,l[40]=='E'))
aw={}
for n,p in AW.items():
    runs=[]; run=[]
    for k,ok,end in p:
        if ok: run.append(k)
        if (not ok or end) and run:
            if len(run)>1: runs.append(run)
            run=[]
    if len(run)>1: runs.append(run)
    if runs: aw[n]=['.'.join(fix(k[0],k[1],k[2],'') for k in r) for r in runs]
def clean(d):
    o={}
    for a,l in d.items(): o[a]=[('=%s,%d'%(e[0],e[2]) if isinstance(e,tuple) else e) for e in l]
    return o
VR={}      # (magnetic north at each airport as its procedures are made for, where that isn't McKinney's 3 degrees east)
for l in L:
    if l[:5]=='SUSAP' and l[12]=='A' and any(l[6:10].strip() in out[t] for t in 'FDE') and l[51] in 'EWT':
        v=int(l[52:56] or 0)/10*(-1 if l[51]=='W' else 1)
        if v!=3: VR[l[6:10].strip()]=round(v,1)
near={(n[0],'N' if n[2][:3] in('NDB','MAR') else 'V'):n for n in nasr.navaids(200)}; fars={}      # (what the GPS's own data doesn't have: the stations further out)
for n in nasr.navaids(700):
    k=(n[0],'N' if n[2][:3] in('NDB','MAR') else 'V')
    if k in near or not any(p[0]==n[0] and p[3]==k[1] and nasr.nm((p[1]/1e5,p[2]/1e5),(n[3]/1e5,n[4]/1e5))<0.3 for p in pool): continue
    fars[n[0]]=[n[1],n[2],n[5],n[6],n[7],n[9],n[10]]
js='''/* Made by tools/make_procedures.py: don't edit by hand. The approaches, departures, arrivals and airways the GNX 375 (gps-proc.js) knows,
   within %d miles of McKinney. From the FAA's CIFP of 24 Dec 2026 (public domain). For practice only, not for navigation. */
window.ChairFlyingGPSProc = {
"fx":"%s",
"nav":%s,
"var":%s,
"apr":%s,
"dep":%s,
"arr":%s,
"awy":%s
};
'''%(R,' '.join(','.join(str(x) for x in p) for p in pool),json.dumps(fars,separators=(',',':')),json.dumps(VR,separators=(',',':')),*(json.dumps(clean(out[t]),separators=(',',':')).replace('"KT','\n"KT') for t in 'FDE'),json.dumps(aw,separators=(',',':')))
open(sys.argv[1],'w').write(js)
print(len(js),'bytes;',len(pool),'fixes;',{t:sum(len(v) for v in out[t].values()) for t in out},'airways',len(aw)); print('left out:',bad[:20],len(bad))
if __name__=='__main__':
    for e in out['F']['KTKI']: print(e)
    print(sorted(aw)[:60])
