// Makes sky-data.js from gps-data.js and gps-procdata.js. Run: node tools/make_sky_data.js (then set the date in its first lines)
global.window={};const fs=require('fs'),A=require('path').join(__dirname,'..')+'/';
require(A+'gps-data.js');const G=window.ChairFlyingGPSData;
const src=fs.readFileSync(A+'gps-procdata.js','utf8');eval(src);
const Z=Object.values(window).find(v=>v&&v.awy);
const F=Z.fx.split(' ').map(t=>t.split(','));const V={};for(const n of G.nav)if(/VOR/.test(n[2]))V[n[0]]=1;
const P=new Proxy({},{get:(_,k)=>{const f=F[parseInt(k,36)];return f&&[f[1]/1e5,f[2]/1e5,V[f[0]]?'v':'f',f[0]]}});
const c=Math.cos(33.18*Math.PI/180),xy=p=>[+((p[1]+96.5888)*60*c).toFixed(1),+(-(p[0]-33.1771)*60).toFixed(1)];
const near=q=>Math.abs(q[0])<130&&Math.abs(q[1])<80,seg={},pts={};let miss=new Set;
for(const n in Z.awy)if(/^V/.test(n))for(const r of Z.awy[n]){const w=r.split('.');for(let i=1;i<w.length;i++){const a=P[w[i-1]],b=P[w[i]];if(!a||!b){miss.add(a?w[i]:w[i-1]);continue}const p=xy(a),q=xy(b);if(!near(p)&&!near(q))continue;const k=[w[i-1],w[i]].sort().join();(seg[k]=seg[k]||{p,q,n:[]}).n.push(n);pts[a[3]]=[...p,a[2]];pts[b[3]]=[...q,b[2]]}}
console.log(Object.keys(seg).length,Object.keys(pts).length,'miss',miss.size,[...miss].slice(0,8),pts.BYP);
fs.writeFileSync(A+'sky-data.js',`/* Made by tools/make_sky_data.js: don't edit by hand. The low airways round McKinney, in miles from KTKI, for the sky's faint chart lines.
   From the FAA's CIFP of 24 Dec 2026. Only a picture, never for navigation. */
`+'window.SKY_CHART='+JSON.stringify({seg:Object.values(seg),pts}));
