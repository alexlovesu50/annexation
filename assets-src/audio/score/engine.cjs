// Orchestra: a score object of notes -> sampled instruments -> hall -> master.
const fs=require('fs'),W=require('./wav.cjs');const SR=44100;
let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296},gs=()=>(rnd()+rnd()+rnd()-1.5)/1.5;
const S='Strings/',V='VSCO 1 Percussion/';
// [folders by articulation], level dB, pan -1..1, hall send, how many players are layered
const I={
 vln1:{sus:S+'Violin Section/susVib',spic:S+'Violin Section/Spic',pizz:S+'Violin Section/Pizz',trem:S+'Violin Section/Trem',db:2.6,pan:-.5,send:.5,n:2},
 vln2:{sus:S+'Violin Section/susVib',spic:S+'Violin Section/Spic',pizz:S+'Violin Section/Pizz',trem:S+'Violin Section/Trem',db:-1.2,pan:-.2,send:.55,n:1,off:1},
 vla:{sus:S+'Viola Section/susvib',spic:S+'Viola Section/spic',pizz:S+'Viola Section/pizz',trem:S+'Violin Section/Trem',db:-2.2,pan:.2,send:.55,n:1},
 vc:{sus:S+'Cello Section/susvib',spic:S+'Cello Section/spic',pizz:S+'Cello Section/pizzT',db:-2.6,pan:.42,send:.5,n:1},
 cb:{sus:S+'Solo Contrabass/SusVib',spic:S+'Solo Contrabass/Spic',pizz:S+'Solo Contrabass/Pizz',db:-4.2,pan:.55,send:.45,n:2},
 harp:{sus:S+'Harp',db:-7.5,pan:-.6,send:.6,n:1,pluck:1},
 hn:{sus:'Brass/F Horn/sus',spic:'Brass/F Horn/stac',db:-1.5,pan:-.3,send:.85,n:2,dark:1},
 tpt:{sus:'Brass/Trumpet/sus',spic:'Brass/Trumpet/stac',db:-3,pan:.18,send:.75,n:2},
 tbn:{sus:'Brass/Tenor Trombone/sus',spic:'Brass/Tenor Trombone/stac',db:-3.2,pan:.32,send:.75,n:2},
 tuba:{sus:'Brass/Tuba/sus',spic:'Brass/Tuba/sus',db:-5.5,pan:.4,send:.7,n:1},
 fl:{sus:'Woodwinds/Flute/susvib',db:-1.5,pan:-.12,send:.65,n:1},
 ob:{sus:'Woodwinds/Oboe/Vib',db:-0.8,pan:.06,send:.65,n:1},
 cl:{sus:'Woodwinds/Clarinet/susLong',db:-1.2,pan:-.06,send:.65,n:1},
 bn:{sus:'Woodwinds/Bassoon/vib',db:-2.5,pan:.14,send:.65,n:1},
 glk:{sus:'Percussion/Glock',db:-17,pan:-.4,send:.7,n:1,pluck:1},
};
const ALL=JSON.parse(fs.readFileSync(__dirname+'/samples.json'));const HARP=S+'Harp';
for(const s of ALL)if(s.name!=null&&s.midi!=null){const want=s.name+(s.dir===HARP?0:12);if(s.midi!==want){s.midi=want;s.cents=0}if(Math.abs(s.cents)>50)s.cents=0}
const byDir={};for(const s of ALL)(byDir[s.dir]??=[]).push(s);
const cache=new Map();const wav=s=>{let w=cache.get(s.path);if(!w){w=W.read(__dirname+'/../vsco-samples/'+s.path);cache.set(s.path,w)}return w};
const PC={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11,Cb:11};
const midi=n=>{const m=n.match(/^([A-G][#b]?)(\d)$/);if(!m)throw new Error('note '+n);return PC[m[1]]+12*(+m[2]+1)+(m[1]==='Cb'?-0:0)};
const Q={'':[0,4,7],m:[0,3,7],7:[0,4,7,10],m7:[0,3,7,10],maj7:[0,4,7,11],sus4:[0,5,7],'7sus4':[0,5,7,10],dim:[0,3,6],dim7:[0,3,6,9],m7b5:[0,3,6,10],m6:[0,3,7,9],6:[0,4,7,9],add9:[0,2,4,7],aug:[0,4,8],5:[0,7]};
const chord=s=>{const m=s.match(/^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/);if(!m||!Q[m[2]])throw new Error('chord '+s);const r=PC[m[1]];return{r,q:m[2],pcs:Q[m[2]].map(i=>(r+i)%12),bass:m[3]?PC[m[3]]:r}};
class Piece{
 constructor(o){Object.assign(this,{beats:4,notes:[],perc:[],chords:[]},o);
  // tempo map [[bar,bpm]...] linear between points -> time of every 1/16 beat
  const tot=(o.bars+1)*this.beats,st=16;this.tm=[0];for(let i=0;i<tot*st;i++){const bar=1+i/st/this.beats;this.tm.push(this.tm[i]+60/lerp(o.tempo,bar)/st)}this.st=st}
 time(b){const x=b*this.st,i=Math.min(this.tm.length-2,Math.floor(x));return this.tm[i]+(this.tm[i+1]-this.tm[i])*(x-i)}
 at(bar,beat=0){return(bar-1)*this.beats+beat}
 vol(b){return lerp(this.dyn,1+b/this.beats)}
 add(inst,b,d,m,o={}){this.notes.push({inst,b,d,m,art:o.art||'sus',v:o.v||0,leg:o.leg,hp:o.hp??true,acc:o.acc||0})}
 // "Eb5:2 r:1 [C4 Eb4]:1 G4:.5." ; '.' short, '>' accent, ',' breath after the note
 line(insts,bar,str,o={}){for(const inst of [].concat(insts)){let b=this.at(bar,o.beat||0),tied=false,last=null;const[name,oct]=inst.split('^');for(const tk of str.trim().split(/\s+(?![^[]*\])/)){if(tk==='|')continue;const m=tk.match(/^(\[[^\]]+\]|[A-Za-z#b]+\d?):([\d.]*\d)([.>,]*)$/);if(!m)throw new Error('token '+tk);const d=+m[2],fl=m[3];if(m[1]!=='r'){const ps=m[1][0]==='['?m[1].slice(1,-1).split(' '):[m[1]];for(const p of ps){const mi=midi(p)+(o.tr||0)+12*(+oct||0);const short=fl.includes('.');this.add(name,b,d*(short?.5:fl.includes(',')?.86:1),mi,{art:short?(o.short||'spic'):o.art,v:o.v,leg:tied&&last!==mi&&!short,acc:fl.includes('>')?.12:0,hp:o.hp});last=mi}tied=!fl}else tied=false;b+=d}this.end=b}}
 parse(str,bar){let b=this.at(bar);return str.trim().split(/\s+/).filter(x=>x!=='|').map(t=>{const[c,d]=t.split(':');const o={...chord(c),sym:c,b,d:d?+d:this.beats};b+=o.d;return o})}
 harmony(bar,str){this.chords.push(...this.parse(str,bar))}
 span(a,z){const A=this.at(a),Z=this.at(z+1);return this.chords.filter(c=>c.b>=A-1e-6&&c.b<Z-1e-6).sort((x,y)=>x.b-y.b)}
 bass(insts,a,z,o={}){const ch=this.span(a,z);for(const inst of[].concat(insts)){const[name,oct]=inst.split('^');let prev=null;const lo=(name==='cb'?28:name==='tuba'?29:name==='tbn'?36:36)+12*(+oct||0);for(let i=0;i<ch.length;i++){const c=ch[i];let best=null;for(let m=lo;m<lo+17;m++)if(m%12===c.bass){const k=prev==null?Math.abs(m-lo-7):Math.abs(m-prev)+Math.max(0,m-lo-12)*.6;if(best==null||k<best[1])best=[m,k]}const m=best[0];prev=m;
   const pat=o.pat;if(!pat)this.add(name,c.b,c.d*(o.gap||1),m,{v:o.v,leg:i>0&&!o.gap,art:o.art});else for(const[x,d,dm=0,acc=0]of pat)if(x<c.d)this.add(name,c.b+x,Math.min(d,c.d-x),dm==='5'?(()=>{const u=[7,6,8,5,9].find(q=>c.pcs.includes((m+q)%12))||12;return m+u-lo>17?m+u-12:m+u})():m+dm,{v:o.v,art:o.art||'pizz',acc})}}}
 // inner parts led by least movement; voices "inst:lo:hi"
 pad(voices,a,z,o={}){const vs=voices.split(' ').map(s=>{const[i,l,h]=s.split(':');return{i,lo:midi(l),hi:midi(h)}});const ch=this.span(a,z);let prev=o.from||null,out=vs.map(()=>[]);
  for(const c of ch){let best=[1e9];const cand=vs.map(v=>{const r=[];for(let m=v.lo;m<=v.hi;m++)if(c.pcs.includes(m%12))r.push(m);return r});const pick=[];const go=(k)=>{if(k===vs.length){let s=0;const have=new Set(pick.map(m=>m%12));
     const third=c.pcs[1];if(!have.has(third))s+=9;if(!have.has(c.r)&&c.bass!==c.r)s+=5;if(c.pcs[3]!==undefined&&!have.has(c.pcs[3]))s+=5;if(vs.length>2&&!have.has(c.pcs[2]))s+=1.5;
     if(third===c.bass&&pick.some(m=>m%12===third))s+=2;if(pick.filter(m=>m%12===third).length>1)s+=3;const lead=(c.r+11)%12;
     for(let i=0;i<pick.length;i++){if(prev)s+=Math.abs(pick[i]-prev[i])*(1+.25*(Math.abs(pick[i]-prev[i])>4));else s+=Math.abs(pick[i]-(vs[i].lo+vs[i].hi)/2)*.4;s+=Math.abs(pick[i]-(vs[i].lo+vs[i].hi)/2)*.08;for(let j=i+1;j<pick.length;j++){const g=pick[i]-pick[j];if(g<0)s+=8;if(g===0)s+=4;if(j===i+1&&g>12)s+=3;if(g>0&&g<3&&pick[j]<52)s+=4;if(prev){const g0=prev[i]-prev[j];if(pick[i]!==prev[i]&&((g%12===7&&g0%12===7)||(g%12===0&&g0%12===0)))s+=5}}}
     if(s<best[0])best=[s,[...pick]];return}for(const m of cand[k]){pick[k]=m;go(k+1)}};go(0);prev=best[1];prev.forEach((m,i)=>out[i].push({m,b:c.b,d:c.d}))}
  this.last=prev;
  out.forEach((ns,i)=>{const inst=vs[i].i;if(o.pat){for(const n of ns)for(const[x,d,acc=0]of o.pat)if(x<n.d-1e-6)this.add(inst,n.b+x,Math.min(d,n.d-x),n.m,{v:o.v,art:o.art||'spic',acc,hp:false})}else{const t=[];for(const n of ns){const l=t[t.length-1];if(l&&l.m===n.m&&l.d+n.d<=8&&(o.tie??true))l.d+=n.d;else t.push({...n})}t.forEach((n,k)=>this.add(inst,n.b,n.d*(o.gap||1),n.m,{v:o.v,art:o.art,leg:k>0&&!o.gap,hp:o.hp}))}})}
 // harp: broken chords up and down
 arp(a,z,o={}){const step=o.step||.5,lo=midi(o.lo||'Bb2'),hi=midi(o.hi||'F5');for(const c of this.span(a,z)){const t=[];for(let m=lo;m<=hi;m++)if(c.pcs.includes(m%12))t.push(m);let s=t.findIndex(m=>m%12===c.bass);if(s<0)s=0;const n=Math.round(c.d/step),up=o.up||Math.ceil(n*.62);for(let k=0;k<n;k++){const j=k<up?k:up*2-2-k;const m=t[Math.min(t.length-1,Math.max(0,s+j))];this.add('harp',c.b+k*step,Math.min(o.ring||2,c.d-k*step),m,{v:(o.v||0)+(k===0?.05:0),hp:false})}}}
 gliss(inst,bar,beat,d,from,to,pcs,o={}){const a=midi(from),z=midi(to),t=[];for(let m=Math.min(a,z);m<=Math.max(a,z);m++)if(pcs.includes(m%12))t.push(m);if(z<a)t.reverse();const b=this.at(bar,beat);t.forEach((m,k)=>this.add(inst,b+k*d/t.length,inst==='harp'?Math.max(.1,d-k*d/t.length):d/t.length*1.1,m,{v:(o.v||0)+.12*k/t.length-.06,art:o.art,leg:k>0&&inst!=='harp',hp:false}))}
 riff(insts,a,z,o={}){for(const c of this.span(a,z)){for(const inst of[].concat(insts)){const[n,oct]=inst.split('^');const base=48+12*(+oct||0);const up=pc=>{let m=base+((pc-base)%12+12)%12;return m};const R=up(c.r);let T=up(c.pcs[1]),F=up(c.pcs[2]);if(T<R)T+=12;if(F<T)F+=12;let r=R,t=T,f=F;if(f>base+17){r-=12;t-=12;f-=12}const pass=f-2,p=[f,t,f,t,f,pass,f,r];for(let k=0;k<c.d*2;k++)this.add(n,c.b+k*.5,.45,p[k%8],{v:o.v,art:'spic',acc:k%8===0?.1:k%4===0?.05:0,hp:false})}}}
 hit(kind,bar,beat,v,o={}){this.perc.push({kind,b:this.at(bar,beat),v,...o})}
}
function lerp(p,x){if(x<=p[0][0])return p[0][1];for(let i=1;i<p.length;i++)if(x<=p[i][0]){const[a,u]=p[i-1],[b,w]=p[i];return b===a?w:u+(w-u)*(x-a)/(b-a)}return p[p.length-1][1]}
// ---- rendering
function hall(){const n=Math.round(SR*3.2),L=new Float64Array(n),R=new Float64Array(n);const bands=[[120,2.7,1],[300,2.6,1],[800,2.3,.95],[2000,1.9,.8],[4500,1.35,.55],[9000,.8,.3]];
 for(const X of[L,R]){for(const[fc,rt,g]of bands){const r=.55;const w=2*Math.PI*fc/SR,q=.8,al=Math.sin(w)/(2*q),a0=1+al,b0=al/a0,b2=-al/a0,a1=-2*Math.cos(w)/a0,a2=(1-al)/a0;let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<n;i++){const x=gs(),y=b0*x+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;const t=i/SR;X[i]+=y*g*Math.pow(10,-3*t/rt)*Math.min(1,Math.max(0,(t-.018)/.05))*Math.sqrt(2000/(fc+500))}}
  for(let k=0;k<14;k++){const t=.011+.075*Math.pow(rnd(),1.3);X[Math.floor(t*SR)]+=(rnd()<.5?-1:1)*.55*Math.exp(-t*18)}}
 let e=0;for(let i=0;i<n;i++)e+=L[i]**2+R[i]**2;const g=1/Math.sqrt(e/2);for(let i=0;i<n;i++){L[i]*=g;R[i]*=g}return[L,R]}
function conv(x,h){const B=1<<17,N=B*2,hr=new Float64Array(N),hi=new Float64Array(N);hr.set(h);W.fft(hr,hi);const y=new Float32Array(x.length+h.length);const step=N-h.length;for(let s=0;s<x.length;s+=step){const re=new Float64Array(N),im=new Float64Array(N);re.set(x.subarray(s,Math.min(x.length,s+step)));W.fft(re,im);for(let k=0;k<N;k++){const a=re[k]*hr[k]-im[k]*hi[k];im[k]=-(re[k]*hi[k]+im[k]*hr[k]);re[k]=a}W.fft(re,im);for(let k=0;k<N&&s+k<y.length;k++)y[s+k]+=re[k]/N}return y}
const TIMP=JSON.parse(fs.readFileSync(__dirname+'/timp.json'));
function render(P,only){seed=11;const len=P.time(P.at(P.bars+1)),n=Math.ceil((len+4)*SR);const dL=new Float32Array(n),dR=new Float32Array(n),sL=new Float32Array(n),sR=new Float32Array(n);
 const put=(s,t0,dur,ratio,gain,o)=>{const w=wav(s),L=w.L,R=w.R;const i0=Math.round(t0*SR);const rel=o.rel*SR,att=Math.max(16,o.att*SR),hold=dur*SR,tot=Math.min(Math.floor(hold+rel),Math.floor((s.end-o.from)/ratio)-4);if(tot<=0)return;const fadeEnd=Math.min(tot,hold+rel);const pan=o.pan,gl=Math.cos((pan+1)*Math.PI/4)*1.414,gr=Math.sin((pan+1)*Math.PI/4)*1.414;const k=1-Math.exp(-2*Math.PI*o.lp/SR);let zl=0,zr=0;const natural=tot<hold+rel*.5;const tl=Math.min(SR*.25,tot*.3);
  for(let i=0;i<tot;i++){const p=o.from+i*ratio,q=p|0,f=p-q;if(q<1||q+2>=L.length)continue;const c=(X)=>{const a=X[q-1],b=X[q],d=X[q+1],e=X[q+2];const c1=.5*(d-a),c2=a-2.5*b+2*d-.5*e,c3=.5*(e-a)+1.5*(b-d);return((c3*f+c2)*f+c1)*f+b};let l=c(L),r=c(R);const m=(l+r)*.5;l=l*.55+m*.45;r=r*.55+m*.45;
   let e=1;if(i<att){const u=i/att;e=u*u*(3-2*u)}if(i>hold){const u=Math.max(0,1-(i-hold)/rel);e*=u*u}if(natural&&i>tot-tl)e*=(tot-i)/tl;if(o.shape){const u=i/hold;e*=u<1?1+o.shape*(Math.sin(Math.PI*Math.min(1,u))-.6):1-.6*o.shape}
   zl+=k*(l-zl);zr+=k*(r-zr);const j=i0+i;if(j<0||j>=n)continue;const a=zl*e*gain*gl,b=zr*e*gain*gr;dL[j]+=a*o.dry;dR[j]+=b*o.dry;const z=j+Math.round(.012*SR);if(z<n){sL[z]+=(a*.8+b*.2)*o.send;sR[z]+=(b*.8+a*.2)*o.send}}};
 const notes=[...P.notes].sort((a,b)=>a.b-b.b);let ct=0;
 for(const N of notes){if(only&&!only.includes(N.inst))continue;const D=I[N.inst];if(!D)throw new Error('inst '+N.inst);const art=D[N.art]?N.art:'sus';const list=byDir[D[art]];const t=P.time(N.b),d=P.time(N.b+N.d)-t;let v=Math.max(.05,Math.min(1.05,P.vol(N.b+.01)+N.v+N.acc+gs()*.018));
  const layers=[...new Set(list.map(s=>s.layer))].sort();
  for(let c=0;c<D.n;c++){const li=Math.min(layers.length-1,Math.floor(v*layers.length*.98));let pool=list.filter(s=>s.layer===layers[li]&&s.midi!=null);const near=p=>p.map(s=>[Math.abs(s.midi-N.m)+(s.midi>N.m?.2:0),s]).sort((a,b)=>a[0]-b[0]);let o=near(pool);const q=near(list.filter(s=>s.midi!=null));if(o[0][0]>q[0][0]+3)o=q;const s=o[Math.min(o.length-1,c+(D.off||0)&&o[1]&&o[1][0]<5.5?1:0)][1];
   const det=(gs()*3.5+(c?(c%2?5:-5):0)*(D.n>1?1:0));const ratio=2**((N.m-s.midi+(det-s.cents)/100)/12);const sh=art==='spic'||art==='pizz'||D.pluck;const db=D.db+(c?-3:0)-(D.n>1?1.6:0)+(v-.8)*23+(art==='pizz'?1:art==='spic'?1.5:art==='trem'?-1:0);
   const gain=10**(db/20)*.09/Math.max(.0012,s.lev);const jit=gs()*(sh?.006:.011)+(c?.012:0);let from=s.on,t0=t+jit,att=.004,rel=sh?(D.pluck?.45:.18):.24;
   if(!sh){const lag=(s.atk-s.on)/SR/ratio;if(N.leg){from=s.on+Math.min(s.atk-s.on,.5*SR);att=.07;t0-=.035;rel=.2}else{const keep=Math.min(lag,art==='trem'?.05:v>.65?.07:.13);from=Math.round(s.atk-keep*SR*ratio);if(from<s.on)from=s.on;att=from>s.on+400?.045:.012;t0-=keep*.75}}else if(!D.pluck){const lag=Math.min(.05,(s.atk-s.on)/SR/ratio);t0-=lag*.8}
   const lp=Math.min(18000,(D.dark?1800:2600)+Math.pow(v,1.5)*(D.dark?6500:13000)+N.m*20);
   put(s,t0,sh&&!D.pluck?Math.max(d,.12):D.pluck?Math.max(d,.25):d+(N.leg?.03:0),ratio,gain,{from,att,rel,pan:D.pan+(c?.12:0),send:D.send,dry:1-D.send*.35,lp,shape:!sh&&N.hp&&d>.9?.16:0});ct++}}
 const find=re=>ALL.filter(s=>re.test(s.path));
 for(const h of P.perc){if(only&&!only.includes('perc'))continue;const t=P.time(h.b);const g0=10**((h.v-.8)*27/20);
  const one=(s,ratio,db,o={})=>put(s,t-(o.pre||0),o.d||9,ratio,g0*10**(db/20)/Math.max(.004,s.pk),{from:o.from??s.on,att:.002,rel:o.rel||.5,pan:o.pan||0,send:o.send??.6,dry:.75,lp:18000});
  if(h.kind==='timp'){const m=midi(h.n);const lay=h.v>.72?4:3;let p=TIMP.hits.filter(s=>s.layer>=3).map(s=>[Math.abs(s.midi-m)+(s.layer===lay?0:.9),s]).sort((a,b)=>a[0]-b[0])[0][1];const s=ALL.find(x=>x.path===p.path);one(s,2**((m-p.midi)/12),-9,{pan:.1})}
  else if(h.kind==='roll'){const m=midi(h.n);let p=TIMP.rolls.map(s=>[Math.abs(s.midi-m)+(h.v>.6===(s.layer>=4)?0:1.5),s]).sort((a,b)=>a[0]-b[0])[0][1];const s=ALL.find(x=>x.path===p.path);const d=P.time(h.b+h.d)-t;const w=.25;for(let k=0;k*w<d;k++){const u=k*w/d,vv=h.v+(h.to-h.v)*u;put(s,t+k*w,w,2**((m-p.midi)/12),10**((vv-.8)*27/20)*10**(-12/20)/s.pk,{from:Math.min(s.on+k*w*SR*2**((m-p.midi)/12),s.end-SR),att:k?.05:.01,rel:k*w+w>=d?.4:.05,pan:.1,send:.6,dry:.75,lp:16000})}}
  else if(h.kind==='crash'){const s=find(h.v>.85?/crash_hit_fff_loose\.wav/:h.v>.6?/crash_hit_ff_loose/:/crash_hit_mp_loose/)[0];one(s,1,-9.5,{pan:.2,pre:(s.atk-s.on)/SR})}
  else if(h.kind==='swell'){const s=find(/roll3_ff/)[0];const pre=(s.atk-s.on)/SR;one(s,1,-13,{pan:-.15,pre:pre+.02,d:pre+.05,rel:1.2})}
  else if(h.kind==='bd'){const s=find(h.v>.85?/bdrum_fff_1/:h.v>.65?/bdrum_f_1/:/bdrum_p_1/)[0];one(s,1,-10,{pan:-.05,pre:Math.min(.05,(s.atk-s.on)/SR*.6)})}
  else if(h.kind==='sn'){const l=find(h.v>.8?/snare1_ff_[12]/:h.v>.6?/snare1_f_[123]/:h.v>.45?/snare1_mp_[12]\./:/snare1_p+_1/);one(l[Math.floor(rnd()*l.length)],1,-17,{pan:-.25,pre:.012,rel:.1})}}
 const[hl,hr]=hall();const rl=conv(sL,hl),rr=conv(sR,hr);const L=new Float32Array(n),R=new Float32Array(n);const wet=.62;
 let xl=0,yl=0,xr=0,yr=0;const hp=Math.exp(-2*Math.PI*28/SR);for(let i=0;i<n;i++){const a=dL[i]+wet*rl[i],b=dR[i]+wet*rr[i];yl=hp*(yl+a-xl);xl=a;yr=hp*(yr+b-xr);xr=b;L[i]=yl;R[i]=yr}
 return{L,R,len,ct}}
// K-weighted loudness (gated), true enough for matching files
function lufs(L,R){const f=x=>{const y=new Float32Array(x.length);let a1=-1.69065929318241,a2=.73248077421585,b0=1.53512485958697,b1=-2.69169618940638,b2=1.19839281085285,x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const v=b0*x[i]+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v}a1=-1.99004745483398;a2=.99007225036621;x1=x2=y1=y2=0;for(let i=0;i<y.length;i++){const v=y[i]-2*x1+x2-a1*y1-a2*y2;x2=x1;x1=y[i];y2=y1;y1=v;y[i]=v}return y};const l=f(L),r=f(R),w=17640,z=[];for(let i=0;i+w<=l.length;i+=w>>2){let s=0;for(let k=i;k<i+w;k++)s+=l[k]*l[k]+r[k]*r[k];z.push(s/w)}const db=v=>-.691+10*Math.log10(v+1e-12);const m=a=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length);const g=z.filter(v=>db(v)>-70),t=db(m(g))-10;return db(m(g.filter(v=>db(v)>t)))}
function master(L,R,target,ceil=.89){const g=10**((target-lufs(L,R))/20);const n=L.length,look=220;let env=1;const pk=new Float32Array(n);for(let i=0;i<n;i++)pk[i]=Math.max(Math.abs(L[i]),Math.abs(R[i]))*g;
 // look-ahead limiter with slow release
 const need=new Float32Array(n).fill(1);for(let i=0;i<n;i++)if(pk[i]>ceil)need[i]=ceil/pk[i];const mn=new Float32Array(n);const dq=[];let h=0;for(let i=n-1;i>=0;i--){while(dq.length>h&&need[dq[dq.length-1]]>=need[i])dq.pop();dq.push(i);while(dq[h]>i+look)h++;mn[i]=need[dq[h]]}
 let red=0;for(let i=0;i<n;i++){env=mn[i]<env?env+(mn[i]-env)*.03:env+(1-env)*.000045;const e=Math.min(env,need[i]);red=Math.max(red,1-e);L[i]*=g*e;R[i]*=g*e}return{gain:20*Math.log10(g),limit:20*Math.log10(1-red)}}
module.exports={Piece,render,lufs,master,midi,chord,SR,I};
