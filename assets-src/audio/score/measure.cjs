const fs=require('fs'),W=require('./wav.cjs');const D={C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
const L=JSON.parse(fs.readFileSync(__dirname+'/../files.json'));const out=[];
for(const f of L){const w=W.read(__dirname+'/../vsco-samples/'+f.path),n=w.n,m=new Float32Array(n);for(let i=0;i<n;i++)m[i]=(w.L[i]+w.R[i])/2;
 const h=441,E=[];for(let i=0;i+h<=n;i+=h){let s=0;for(let k=0;k<h;k++)s+=m[i+k]**2;E.push(Math.sqrt(s/h))}
 const pk=Math.max(...E);const sm=E.map((_,i)=>{let s=0,c=0;for(let k=Math.max(0,i-2);k<=Math.min(E.length-1,i+2);k++){s+=E[k]**2;c++}return Math.sqrt(s/c)});
 const on=Math.max(0,E.findIndex(v=>v>pk*.03)-1);const nm=f.path.split('/').pop();const mt=nm.match(/[_ ]([A-G]#?)(-?\d)(?=[_.])/);let name=mt?D[mt[1]]+12*(+mt[2]+1):null;
 // body level: median of loud frames within the first 2 s
 const body=sm.slice(on,on+200).filter(v=>v>pk*.2).sort((a,b)=>a-b);const lev=body[Math.floor(body.length*.6)]||pk;let atk=on;while(atk<sm.length&&sm[atk]<lev*.7)atk++;
 let end=E.length-1;while(end>on&&E[end]<pk*.04)end--;
 let midi=null,cents=0;if(name!=null){const N=32768,re=new Float64Array(N),im=new Float64Array(N),s0=Math.min(n,(atk+8)*h),len=Math.min(N,n-s0);for(let i=0;i<len;i++)re[i]=m[s0+i]*(.5-.5*Math.cos(2*Math.PI*i/len));W.fft(re,im);const mg=k=>Math.hypot(re[k],im[k]);
  // choose octave and fine tune by harmonic sum
  let best=-1;for(const oc of[0,12,24])for(let c=-70;c<=70;c+=2){const f0=440*2**((name+oc+c/100-69)/12);let s=0,od=0;for(let k=1;k<=10;k++){const q=f0*k*N/44100;if(q>N/2-2)break;const i=Math.round(q);const v=Math.max(mg(i),mg(i-1)*.9,mg(i+1)*.9);s+=Math.log1p(v)/k**.5;}const sub=f0/2*N/44100;for(const k of[1,3,5]){const i=Math.round(sub*k);od+=Math.log1p(Math.max(mg(i),mg(i-1),mg(i+1)))/k**.5}s-=od*.75;if(s>best){best=s;midi=name+oc;cents=c}}
  // refine with the strongest low partial
  let num=0,den=0;for(let k=1;k<=6;k++){const f0=440*2**((midi+cents/100-69)/12)*k,q=f0*N/44100;let bi=Math.round(q);for(let i=bi-3;i<=bi+3;i++)if(mg(i)>mg(bi))bi=i;const a=mg(bi-1),b=mg(bi),c=mg(bi+1),d=(a-c)/(2*(a-2*b+c)||1);const ce=1200*Math.log2((bi+d)*44100/N/(440*2**((midi-69)/12)*k));if(Math.abs(ce)<80){num+=ce*b;den+=b}}if(den)cents=num/den}
 const v=nm.match(/_v(\d)/);out.push({path:f.path,dir:f.path.split('/').slice(0,-1).join('/'),name,midi,cents:+(cents||0).toFixed(1),layer:v?+v[1]:1,on:on*h,atk:atk*h,lev:+lev.toFixed(5),pk:+pk.toFixed(4),end:(end+1)*h,n})}
fs.writeFileSync(__dirname+'/samples.json',JSON.stringify(out));
const g={};for(const s of out)(g[s.dir]??=[]).push(s);for(const d in g){const a=g[d];const oc={};a.forEach(s=>{if(s.name!=null){const k=s.midi-s.name;oc[k]=(oc[k]||0)+1}});const c=a.filter(s=>s.name!=null);console.log(d,'| oct',JSON.stringify(oc),'midi',Math.min(...c.map(s=>s.midi)),Math.max(...c.map(s=>s.midi)),'| cents',c.length?Math.min(...c.map(s=>s.cents))+'..'+Math.max(...c.map(s=>s.cents)):'','| atk ms',a.map(s=>Math.round((s.atk-s.on)/44.1)).sort((x,y)=>x-y).filter((_,i,z)=>i===0||i===z.length>>1||i===z.length-1).join('/'),'| len s',(a.reduce((q,s)=>q+(s.end-s.on)/44100,0)/a.length).toFixed(1),'| lev',Math.min(...a.map(s=>s.lev)).toFixed(3),Math.max(...a.map(s=>s.lev)).toFixed(3),'layers',[...new Set(a.map(s=>s.layer))].join(''))}
for(const s of out.filter(s=>/Timpani|Cymb|drums/.test(s.dir)))console.log(s.path.split('/').pop(),s.midi,'len',((s.end-s.on)/44100).toFixed(1),'atk',Math.round(s.atk/44.1),'pk',s.pk);
