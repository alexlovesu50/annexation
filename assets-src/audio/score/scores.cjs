const{Piece}=require('./engine.cjs');
const WALTZLESS=[[0,.9],[2,.9]],Q4=[[0,.45,.05],[1,.45],[2,.45,.03],[3,.45]],E8=Array.from({length:8},(_,k)=>[k*.5,.42,k%4===0?.08:k%2===0?.03:0]),P2=[[0,1.6],[2,1.6]];
const S16=Array.from({length:16},(_,k)=>[k*.25,.22,k%4===0?.1:0]);

/* I. The nation: horn motto (Eb-Bb-F-G), a broad song on it, then the old track's own tune over Cm-Gm-F-Bb. */
function nation(){const p=new Piece({name:'nation',bars:68,tempo:[[1,70],[4.5,68],[5,78],[20,80],[21,82],[36.5,80],[37,86],[43,86],[45,74],[58,76],[60.8,68],[61,72],[66,66],[69,54]],
  dyn:[[1,.34],[3,.42],[4.8,.5],[5,.5],[11,.6],[13,.62],[17,.74],[19,.72],[21,.42],[28.5,.5],[29,.6],[33,.7],[35,.74],[36.9,.66],[37,.55],[41,.7],[44.9,.9],[45,.9],[52,.86],[57,.96],[59,.95],[60.9,.7],[61,.52],[65,.4],[69,.26]]});
 p.harmony(1,'Eb Eb/G F F:2 Bb/D:2');
 p.harmony(5,'Eb Eb Dm Dm/F Cm F Bb Bb:2 Bb/D:2 Eb Eb/G Dm7/A Gm Cm F7 Bb Bb');
 p.harmony(21,'Cm Gm/Bb F/A Bb Cm Gm/D F Bb');p.harmony(29,'Cm Gm/Bb F/A Bb Cm/Eb Gm/D F7/C Bb');
 p.harmony(37,'Gm Gm/Bb Cm Cm/Eb Ab Ab/C F7sus4 F7/Eb');
 p.harmony(45,'Eb Eb/D Dm Dm/F Cm F/A Bb Bb:2 Bb/D:2 Eb Eb/G Dm7/A Gm Cm:2 Cm/Eb:2 F7sus4:2 F7:2 Bb Bb');
 p.harmony(61,'Eb Ebm/Gb Bb/F Gm Eb Ebm Bb Bb');
 // intro
 p.pad('vln1:D5:Bb5 vln2:G4:F5 vla:Bb3:D4',1,4,{art:'trem',v:-.06});p.bass(['vc','cb'],1,4,{v:-.02});
 p.line('hn',1,'Eb4:2 Bb3:1 F4:1 | G4:3, r:1',{v:.16});p.line('tpt',3,'F4:2 C4:1 G4:1 | A4:2 Bb4:2,',{v:.02});p.line('hn',3,'C4:2 A3:1 C4:1 | C4:2 D4:2,',{v:.05});p.line('cl',4,'F4:2 F4:2',{v:0});
 p.hit('roll',1,0,.3,{n:'Eb3',d:8,to:.42});p.hit('roll',3,0,.36,{n:'F2',d:7.5,to:.55});p.hit('swell',5,0,.5);p.arp(4,4,{lo:'F2',hi:'F5'});
 // theme A, first time: violins alone, horn answering
 const A1='Eb5:2 Bb4:1 F5:1 | G5:3 F5:.5 Eb5:.5 | F5:2 D5:1 A4:1 | D5:3, C5:.5 D5:.5 | Eb5:1.5 D5:.5 C5:1 G4:1 | C5:2 Bb4:1 A4:1 | Bb4:2 D5:1 F5:1 | D5:2, C5:1 D5:1',
       A2='Eb5:2 Bb4:1 F5:1 | G5:2 Bb5:2 | A5:2 F5:1 D5:1 | G5:3 A5:.5 Bb5:.5 | C6:1.5 Bb5:.5 G5:1 Eb5:1 | F5:2 G5:.5 A5:.5 C6:1 | Bb5:4 | Bb5:3, r:1';
 p.line('vln1',5,A1,{v:.1});p.pad('vln2:G4:D5 vla:C4:G4 vc:F3:C4',5,12,{v:-.08});p.bass('cb',5,12,{pat:P2.map(([x,d],i)=>[x,d,i?'5':0]),v:.04});p.bass('vc',5,12,{pat:[[0,3.6]],art:'sus',v:-.14});
 p.arp(5,20,{lo:'Bb2',hi:'G5',v:-.02});
 p.line('hn',8,'r:1 D4:1 F4:1 A4:1 | G4:4,',{v:-.02});p.line('hn',11,'F4:3, r:1 | r:1 Bb3:1 C4:1 D4:1',{v:0});p.line('cl',6,'r:2 Bb4:1 G4:1 | A4:4,',{v:-.08});p.line('ob',11,'r:2 F5:1 Bb5:1 | A5:1 Bb5:2, r:1',{v:-.06});
 // second time: octaves, winds and horns under it
 p.line('vln1',13,A2,{v:.1});p.line('vln2^-1',13,A2,{v:.08});p.line('fl',13,A2,{v:-.02});p.pad('vla:C4:A4 vc:G3:D4',13,20,{v:-.06});p.pad('hn:D4:A4 hn:Bb3:F4 bn:F3:C4',13,20,{v:-.18});p.bass(['cb'],13,20,{v:.02});p.bass('vc',13,20,{v:-.06});
 p.line('ob',14,'r:2 G5:1 F5:1 | F5:3 r:1 | D5:2 Bb5:2 | G5:4 | A5:2 C6:2 | D6:4,',{v:-.1});
 p.line('tpt',19,'r:1 F4:1 Bb4:1 D5:1 | F5:2, r:2',{v:-.12});p.hit('roll',18,0,.35,{n:'F2',d:4,to:.6});p.hit('timp',19,0,.62,{n:'Bb2'});p.hit('timp',20,0,.5,{n:'Bb2'});p.gliss('harp',20,2,2,'Bb3','Bb6',[10,0,2,5,7],{v:-.1});
 // theme B: the tune of the old track, oboe then flute with clarinet
 const B1='D5:.5 Eb5:1.5 D5:.5 Eb5:1.5 | F5:.5 D5:1.5 C5:.5 Bb4:1, F4:.5 | G4:.5 A4:1.5 G4:.5 A4:.5 Bb4:.5 C5:.5 | F5:.5 D5:1.5 Eb5:.5 D5:1.5,',
       B2='C5:.5 Eb5:1.5 D5:.5 Eb5:1.5 | F5:.5 D5:1.5 Bb4:.5 D5:1.5, | F5:.5 A5:1.5 C5:.5 Bb5:.5 A5:.5 Bb5:.5 | C6:.5 Bb5:3.5,';
 p.line('ob',21,B1,{v:.16});p.line('fl',25,B2,{v:.18});p.line('cl',25,'G4:2 G4:2 | Bb4:2 G4:2, | A4:2 F4:1 Eb5:1 | D5:4,',{v:.02});p.line('bn',21,'Eb4:2 G3:2 | D4:2 G3:2 | C4:4 | Bb3:2 F3:2,',{v:-.02});
 p.pad('vln2:G4:F5 vla:C4:A4 vc:F3:C4',21,28,{art:'pizz',pat:[[1,.5],[2,.5],[3,.5]],v:.02});p.bass(['cb'],21,28,{pat:[[0,1]],v:.1});p.arp(21,28,{lo:'C3',hi:'G5',v:.03});p.pad('vln1:C5:Bb5 vla:D4:Bb4',25,28,{v:-.12});
 // B again: strings in octaves, cello line against it
 p.line('vln1^1',29,B1,{v:.08});p.line('vln2',29,B1,{v:.08});p.line('vln1',33,B2,{v:.12});p.line('vln2^-1',33,B2,{v:.1});p.line('fl^1',33,B2,{v:-.06});
 p.line('vc',29,'C4:3 D4:1 | Bb3:2 G3:1 Bb3:1 | C4:2 F3:1 A3:1 | D4:3 Bb3:1 | G3:1 C4:1 Eb4:2 | D4:2 Bb3:1 G3:1 | A3:2 C4:1 Eb4:1 | D4:4,',{v:.08});
 p.pad('hn:Eb4:Bb4 hn:C4:G4 vla:C4:A4 bn:G3:Eb4',29,36,{v:-.12});p.bass('cb',29,36,{v:.04});p.bass('vc^0',33,36,{pat:[[0,.5],[2,.5]],v:-.05});p.arp(29,36,{lo:'Bb2',hi:'Bb5',v:0});
 p.hit('timp',33,0,.5,{n:'Eb3'});p.hit('roll',35,0,.4,{n:'F2',d:4,to:.62});p.hit('timp',36,0,.6,{n:'Bb2'});
 // the motto in the minor, passed upward
 p.line(['tbn','bn'],37,'G3:2 D3:1 A3:1 | Bb3:3, r:1',{v:.06});p.line('hn',39,'C4:2 G3:1 D4:1 | Eb4:3, r:1',{v:.12});p.line('tpt',41,'Ab4:2 Eb4:1 Bb4:1 | C5:3, r:1',{v:.02});p.line('hn',41,'Eb4:2 C4:1 G4:1 | Ab4:3, r:1',{v:.02});
 p.line('hn',38,'r:3 D4:1 ',{v:-.1});p.line('ob',38,'r:1 D5:1 G5:1 F5:1 | Eb5:2, r:2',{v:-.02});p.line('cl',40,'r:1 G4:1 C5:1 Bb4:1 | Ab4:3, r:1',{v:-.02});
 p.pad('vln2:G4:D5 vla:C4:G4',37,42,{art:'spic',pat:E8,v:-.02});p.pad('vln1:G4:D5',37,38,{art:'spic',pat:E8,v:-.02});p.line('vln1',39,'r:.5 C5:.5 D5:.5 Eb5:.5 F5:1 Eb5:.5 D5:.5 | Eb5:.5 F5:.5 G5:.5 Ab5:.5 Bb5:1 Ab5:.5 G5:.5 | Ab5:2 C6:2 | Bb5:.5 Ab5:.5 G5:.5 Ab5:.5 C6:2',{v:.06});
 p.bass(['vc','cb'],37,42,{pat:[[0,.9],[1.5,.4],[2,.9],[3,.9,'5']],art:'spic',v:.04});
 p.line(['tpt','hn'],43,'F4:2 C4:1 G4:1 | A4:2 C5:1 Eb5:1',{v:0});p.pad('vln1:Bb5:D6 vln2:Eb5:Bb5 vla:F4:C5',43,44,{art:'trem',v:0});p.line('vln1',44,'F5:.5 G5:.5 A5:.5 Bb5:.5 C6:.5 D6:.5 C6:.5 A5:.5',{v:.04});p.pad('tbn:C4:F4 tbn:F3:C4',43,44,{v:-.08});p.bass(['vc','cb','tuba'],43,44,{v:-.02});
 p.hit('timp',37,0,.52,{n:'G2'});p.hit('timp',39,0,.55,{n:'C3'});p.hit('timp',41,0,.6,{n:'Ab2'});p.hit('roll',43,0,.45,{n:'F2',d:8,to:.92});p.hit('swell',45,0,.8);
 // theme A, everyone
 p.hit('crash',45,0,.88);for(const b of[45,47,49,50,51,53,55,57,58])p.hit('timp',b,0,.82,{n:{45:'Eb3',47:'D3',49:'C3',50:'F2',51:'Bb2',53:'Eb3',55:'A2',57:'C3',58:'F2'}[b]});for(const b of[45,51,53,59])p.hit('bd',b,0,.78);
 p.line(['vln1'],45,A1,{v:.06,tr:0});p.line('vln2',45,A1,{v:.04});p.line('fl^1',45,A1,{v:0});p.line('vln1',53,A2,{v:.08});p.line('fl',53,A2,{v:-.08});p.line('ob',45,A1,{v:-.16});p.line('ob',53,A2,{v:-.14});p.line('vln2',53,A2,{v:.04});
 p.line('tpt^-1',45,A1,{v:-.08});p.line('tpt^-1',53,A2,{v:-.06});p.pad('hn:Eb4:C5 hn:Bb3:G4 tbn:F3:D4 tbn:Bb2:G3',45,60,{v:-.1});p.pad('cl:G4:D5 cl:Eb4:Bb4',45,60,{v:-.26});p.pad('vla:C4:A4',45,60,{v:0});
 p.bass(['cb','tuba'],45,58,{v:-.04});p.bass('vc',45,58,{pat:[[0,1],[1,1,'5'],[2,1,12],[3,1,'5']],art:'sus',v:.02});p.bass(['vc','cb','tuba'],59,60,{v:-.04});p.arp(45,58,{lo:'Bb2',hi:'Bb5',v:.02});
 p.line('hn',52,'r:1 F4:1 Bb4:1 D5:1',{v:.06});p.hit('roll',58,2,.55,{n:'F2',d:2,to:.9});p.hit('swell',53,0,.6);p.hit('crash',53,0,.86);p.hit('crash',59,0,.92);p.hit('timp',59,0,.95,{n:'Bb2'});p.hit('roll',59,1,.8,{n:'Bb2',d:7,to:.4});
 p.line(['hn','tbn'],59,'r:1 Bb3:1 F3:1 C4:1 | D4:3, r:1',{v:.04});
 // coda
 p.line('cl',61,'Eb5:2 Bb4:1 F5:1 | Gb5:3 F5:1 | D5:3 C5:1 | Bb4:4,',{v:.14});p.line('hn',65,'Eb4:2 Bb3:1 F4:1 | Gb4:3 F4:1 | D4:4 | D4:3,',{v:.14});p.pad('vln1:Bb4:G5 vln2:G4:Eb5 vla:Bb3:G4 vc:Eb3:Bb3',61,67,{v:-.06});p.bass('cb',61,67,{v:0});p.arp(61,66,{lo:'Bb2',hi:'F5',v:.02});
 p.pad('vln1:Bb4:F5 vln2:F4:D5 vla:D4:Bb4 vc:Bb2:F3',68,68,{gap:.8,v:-.08});p.bass('cb',68,68,{gap:.8,v:-.04});p.line('fl',67,'r:2 Bb5:1 C6:1 | D6:3,',{v:.06});p.line('harp',68,'Bb2:.5 F3:.5 Bb3:.5 D4:.5 F4:2',{v:.05});p.hit('roll',67,0,.32,{n:'Bb2',d:6,to:.18});
 return p}

/* II. Battle: the old track's driving figure (G-Eb-G-Eb-G-F-G) as an ostinato, the motto turned to C minor in the brass. */
function battle(){const p=new Piece({name:'battle',bars:60,tempo:[[1,144],[60,144]],dyn:[[1,.5],[4,.6],[5,.68],[12,.74],[13,.82],[20.9,.86],[21,.48],[27,.66],[28.9,.74],[29,.68],[36.9,.92],[37,.93],[52,.96],[53,.88],[56,.78],[57,.86],[60.9,.7]]});
 p.harmony(1,'Cm Cm Cm Cm');p.harmony(5,'Cm Cm Ab G Cm Fm G7 Cm');p.harmony(13,'Cm Cm Ab Fm Db G/B G7 Cm');p.harmony(21,'Cm Cm Db/C Db/C Eb Eb/G F/A G');
 p.harmony(29,'Fm Bb7 Eb Ab Dm7b5 G7 Cm/G G7');p.harmony(37,'Cm Cm Ab Fm Db G/B G7 Cm Ab Eb/G Fm Cm/Eb Db G7sus4 G7 Cm');p.harmony(53,'Cm Cm Ab Ab Fm Fm G G7');
 p.riff(['vc','vla'],1,20,{v:.02});p.riff('vln2^1',5,12,{v:-.12});p.riff(['vln2^1'],13,20,{v:-.06});p.bass('cb',1,20,{pat:[[0,.9,0,.08],[1,.45],[1.5,.45],[2,.9,0,.05],[3,.45],[3.5,.45]],art:'spic',v:.06});
 const mil=(a,z,v,n)=>{for(let b=a;b<=z;b++){for(const[x,w]of[[0,.06],[1,-.06],[1.5,-.08],[2,.02],[2.75,-.12],[3,-.04],[3.25,-.12],[3.5,-.08]])p.hit('sn',b,x,v+w)}};
 const T={C:'C3',Ab:'Ab2',G:'G2',F:'F2',Db:'Db3',B:'B2',Eb:'Eb3'};const tm=(b,n,v)=>{p.hit('timp',b,0,v,{n:T[n]});p.hit('timp',b,2,v-.12,{n:T[n]})};
 mil(3,12,.42);for(let b=1;b<=4;b++)p.hit('timp',b,0,.6+.04*b,{n:'C3'});'C C Ab G C F G C'.split(' ').forEach((n,i)=>tm(5+i,n,.66));'C C Ab F Db B G C'.split(' ').forEach((n,i)=>tm(13+i,n,.78));mil(13,20,.55);
 p.hit('roll',4,0,.5,{n:'G2',d:4,to:.78});p.hit('swell',5,0,.55);p.hit('bd',5,0,.7);p.hit('crash',13,0,.86);p.hit('bd',13,0,.8);p.hit('swell',13,0,.6);
 const M1='C4:2 G3:1 D4:1 | Eb4:3 D4:.5 C4:.5 | C4:2 Ab3:1 Eb4:1 | D4:3, r:1 | C4:2 G3:1 D4:1 | F4:2 Ab4:2 | G4:1.5 F4:.5 D4:1 B3:1 | C4:3, r:1';
 p.line('hn',5,M1,{v:.1});p.line('tbn^-1',5,M1,{v:.02});p.line('bn^0',5,M1,{v:0});p.line('ob',8,'r:1 D5:.5 Eb5:.5 F5:.5 G5:.5 Ab5:.5 B5:.5 | C6:1, r:3',{v:0});p.line('cl',8,'r:1 B4:.5 C5:.5 D5:.5 Eb5:.5 F5:.5 G5:.5 | G5:1, r:3',{v:0});p.bass('tuba',9,12,{v:-.12});
 const M2='C5:2 G4:1 D5:1 | Eb5:3 D5:.5 C5:.5 | C5:1.5 Eb5:.5 Ab5:2 | G5:1 F5:1 C5:2 | Db5:2 F5:1 Ab5:1 | G5:3 F5:.5 D5:.5 | D5:1.5 Eb5:.5 F5:1 B4:1 | C5:3, r:1';
 p.line('tpt',13,M2,{v:0});p.line('vln1',13,M2,{v:.1});p.line('ob',13,M2,{v:-.12});p.line('fl^1',13,M2,{v:-.14});p.pad('hn:Eb4:Bb4 hn:C4:G4 tbn:F3:C4 tbn:C3:G3',13,20,{v:-.1});p.bass('tuba',13,20,{v:-.08});
 // held breath
 p.pad('vln2:G4:D5 vla:C4:G4',21,28,{art:'pizz',pat:[[.5,.4],[1.5,.4],[2.5,.4],[3.5,.4]],v:.06});p.bass(['cb','vc'],21,28,{pat:[[0,.8],[2,.8]],v:.12});p.pad('vln1:G5:C6 vln2:C5:G5',25,28,{art:'trem',v:-.06});
 p.line('cl',21,'G4:3 Ab4:1 | G4:2 Eb4:2, | Ab4:3 Bb4:1 | Ab4:2 F4:2, | Bb4:3 C5:1 | Bb4:2 G4:2, | C5:2 A4:1 C5:1 | D5:2 B4:1 G4:1',{v:.14});p.line('bn',21,'Eb3:3 F3:1 | Eb3:2 C3:2, | F3:3 G3:1 | F3:2 Db3:2, | G3:3 Ab3:1 | G3:2 Eb3:2, | A3:2 F3:1 A3:1 | B3:2 G3:2',{v:.1});
 p.line('hn',24,'r:2 Ab3:.5. Ab3:.5. Ab3:1.',{v:.06});p.line('hn',22,'r:2 G3:.5. G3:.5. G3:1.',{v:.06});p.line('tpt',26,'r:2 Bb4:.5. Bb4:.5. Bb4:1.',{v:-.06});for(const b of[21,23,25,27])p.hit('timp',b,0,.46,{n:{21:'C3',23:'Db3',25:'Eb3',27:'F2'}[b]});p.hit('roll',27,0,.4,{n:'G2',d:8,to:.72});mil(27,28,.44);
 // sequence round the fifths, strings answer the horns
 p.line(['hn','tbn^-1'],29,'F4:2 C4:1 G4:1 | Ab4:3 F4:1 | Eb4:2 Bb3:1 F4:1 | G4:1 Ab4:2 C5:1 | Ab4:2 F4:1 D4:1 | G4:2 B3:1 D4:1 | Eb4:2 D4:1 C4:1 | B3:2 D4:1 G4:1',{v:.02});
 p.line('vln1',29,'r:2 F5:.5 G5:.5 Ab5:.5 C6:.5 | Bb5:1 D5:.5 F5:.5 Ab5:.5 G5:.5 F5:.5 D5:.5 | Eb5:1 r:1 Eb5:.5 F5:.5 G5:.5 Bb5:.5 | C6:1 Eb5:.5 Ab5:.5 C6:.5 Bb5:.5 Ab5:.5 Eb5:.5 | F5:.5 Ab5:.5 C6:.5 D6:.5 C6:.5 Ab5:.5 F5:.5 D5:.5 | F5:.5 G5:.5 B5:.5 D6:.5 B5:.5 G5:.5 F5:.5 D5:.5 | Eb5:.5 G5:.5 C6:.5 D6:.5 C6:.5 G5:.5 Eb5:.5 C5:.5 | D5:.5 G5:.5 B5:.5 D6:.5 B5:1 G5:1',{v:.1,art:'sus'});
 p.riff(['vla','vc'],29,36,{v:0});p.pad('vln2:C5:G5',29,36,{art:'trem',v:-.02});p.bass('cb',29,36,{pat:[[0,.9,0,.08],[1,.45],[1.5,.45],[2,.9,0,.05],[3,.45],[3.5,.45]],art:'spic',v:.06});'F Bb Eb Ab D G G G'.split(' ').forEach((n,i)=>p.hit('timp',29+i,0,.66+.02*i,{n:{F:'F2',Bb:'Bb2',Eb:'Eb3',Ab:'Ab2',D:'D3',G:'G2'}[n]}));mil(29,36,.5);p.pad('cl:C5:G5 ob:F5:C6',33,36,{v:-.08});p.hit('roll',35,0,.6,{n:'G2',d:8,to:.98});p.hit('swell',37,0,.85);
 // full battle
 const M3='Ab5:2 C6:1 Bb5:1 | Bb5:3 Ab5:.5 G5:.5 | Ab5:2 F5:1 C5:1 | G5:3 F5:.5 Eb5:.5 | F5:2 Ab5:1 Db6:1 | C6:3, C6:1 | B5:2 D6:1 B5:1 | C6:3, r:1';
 p.line('tpt',37,M2,{v:.02});p.line(['vln1','vln2'],37,M2,{v:.08,tr:0});p.line('fl^1',37,M2,{v:-.1});p.line('ob',37,M2,{v:-.1});p.line('vln1',45,M3,{v:.1});p.line('fl',45,M3,{v:-.08});p.line('vln2',45,M3,{v:.06});p.line('tpt^-1',45,M3,{v:.02});p.line('ob',45,M3,{v:-.1});
 p.pad('hn:Eb4:C5 hn:C4:G4 tbn:F3:D4 tbn:C3:Ab3',37,52,{v:-.06});p.bass(['tuba'],37,52,{v:-.04});p.riff(['vc','vla^0'],37,52,{v:.06});p.bass('cb',37,52,{pat:[[0,.9,0,.08],[1,.45],[1.5,.45],[2,.9,0,.05],[3,.45],[3.5,.45]],art:'spic',v:.08});
 'C C Ab F Db B G C Ab G F Eb Db G G C'.split(' ').forEach((n,i)=>tm(37+i,n,.86));mil(37,52,.6);for(const b of[37,41,45,49]){p.hit('crash',b,0,b===45?.95:.88);p.hit('bd',b,0,.88)}p.hit('swell',45,0,.8);p.hit('roll',50,0,.7,{n:'G2',d:8,to:1});p.hit('crash',52,0,.98);p.hit('bd',52,0,.95);
 // hammer strokes, then back to the figure
 const st='x:1> x:.5. r:1 x:.5. x:1.';const stab=(b,ns,v=0)=>{for(const[i,s]of Object.entries(ns))for(const[x,d,a]of[[0,.8,.1],[1,.4,0],[2.5,.4,0],[3,.6,.05]])for(const n of s.split(' '))p.add(i,p.at(b,x),d,require('./engine.cjs').midi(n),{art:'spic',v:v+a})};
 [[53,'C4 Eb4','C3 G3','G4'],[54,'C4 Eb4','C3 G3','C5'],[55,'C4 Eb4','Ab2 Eb3','Ab4'],[56,'C4 Eb4','Ab2 Eb3','C5'],[57,'C4 F4','F2 C3','Ab4'],[58,'C4 F4','F2 C3','C5'],[59,'D4 G4','G2 D3','B4'],[60,'D4 F4','G2 B2','G4']].forEach(([b,h,t,c])=>{stab(b,{hn:h,tbn:t,tpt:c},b>58?-.04:0);p.hit('timp',b,0,.84,{n:{53:'C3',54:'C3',55:'Ab2',56:'Ab2',57:'F2',58:'F2',59:'G2',60:'G2'}[b]});p.hit('timp',b,2.5,.7,{n:{53:'C3',54:'C3',55:'Ab2',56:'Ab2',57:'F2',58:'F2',59:'G2',60:'G2'}[b]})});
 p.riff(['vla','vc','vln2^1'],53,60,{v:.02});p.riff('vln1^1',53,58,{v:.02});p.bass('cb',53,60,{pat:[[0,.9,0,.08],[1,.45],[1.5,.45],[2,.9,0,.05],[3,.45],[3.5,.45]],art:'spic',v:.06});mil(53,60,.52);p.hit('crash',53,0,.84);p.hit('bd',53,0,.84);p.hit('crash',57,0,.8);
 return p}

/* III. Diplomacy: the motto as a slow song for clarinet, cello and strings with harp. */
function diplomacy(){const p=new Piece({name:'diplomacy',bars:38,tempo:[[1,64],[3,68],[17.5,66],[19,72],[26,68],[27,64],[34,64],[35,60],[39,48]],dyn:[[1,.36],[3,.42],[7,.52],[10.9,.42],[11,.48],[15,.58],[18.9,.5],[19,.52],[24,.68],[26.9,.6],[27,.62],[31,.74],[33,.66],[35,.46],[39,.26]]});
 p.harmony(1,'Eb Eb');p.harmony(3,'Eb Eb/G Ab Eb/G Fm7 Bb Cm Bb7sus4:2 Bb7:2');p.harmony(11,'Eb Eb/G Gm F7/A Bb Eb/G Fm7:2 Bb7:2 Eb');p.harmony(19,'Fm Cm/Eb Bb/D Eb Fm/Ab Cm/G Bb/F Eb:2 Bb7/D:2');p.harmony(27,'Eb Eb/G Ab Eb/G Fm7 Bb7 Cm Abm/Cb:2 Bb7:2');p.harmony(35,'Eb Ab/Eb Eb Eb');
 p.arp(1,18,{lo:'Bb2',hi:'G5',v:.08});p.pad('vln2:G4:Eb5 vla:Eb4:Bb4 vc:Bb2:G3',1,2,{v:-.08});p.bass('cb',1,2,{v:-.04});
 const S1='Eb5:2 Bb4:1 F5:1 | G5:3 F5:.5 Eb5:.5 | C5:2 Eb5:1 Ab5:1 | G5:2 F5:1 Eb5:1, | F5:1.5 Eb5:.5 C5:1 Ab4:1 | Bb4:2 D5:1 F5:1 | Eb5:1.5 F5:.5 G5:2 | F5:3, r:1';
 p.line('cl',3,S1,{v:.2});p.pad('vln1:G4:Eb5 vln2:Eb4:Bb4 vla:C4:G4 vc:Ab2:Eb3',3,10,{v:-.08});p.bass('cb',3,10,{v:0});p.line('hn',6,'r:2 Bb3:1 C4:1 | C4:3, r:1',{v:-.04});p.line('fl',10,'r:1 F5:1 Ab5:1 Bb5:1 | G5:3, r:1',{v:.04});
 p.line('vc',11,'Eb4:2 Bb3:1 F4:1 | G4:3 F4:.5 Eb4:.5 | D4:2 G4:1 Bb4:1 | A4:2 G4:1 F4:1, | F4:2 D4:1 Bb3:1 | Eb4:2 G4:1 Bb4:1 | Ab4:1.5 G4:.5 F4:1 D4:1 | Eb4:4,',{v:.26});p.line('ob',12,'r:2 Bb5:1 G5:1 | Bb5:3, r:1 | r:1 C5:1 Eb5:1 C5:1 | D5:3, r:1 | r:2 Eb5:1 G5:1 | F5:2 Ab5:1 F5:1 | G5:3, r:1',{v:.04});
 p.pad('vln1:Bb4:G5 vln2:G4:D5 vla:C4:G4',11,18,{v:-.24});p.bass('cb',11,18,{pat:[[0,1.5],[2,1.5,'5']],v:.1});p.pad('bn:Bb2:G3',11,18,{v:-.1});
 // the old tune, a fourth up, violins
 const B='G5:.5 Ab5:1.5 G5:.5 Ab5:1.5 | Bb5:.5 G5:1.5 F5:.5 Eb5:1, Bb4:.5 | C5:.5 D5:1.5 C5:.5 D5:.5 Eb5:.5 F5:.5 | Bb5:.5 G5:1.5 Ab5:.5 G5:1.5,',B_2='F5:.5 Ab5:1.5 G5:.5 Ab5:1.5 | Bb5:.5 G5:1.5 Eb5:.5 G5:1.5, | Bb5:.5 D6:1.5 F5:.5 Eb5:.5 D5:.5 F5:.5 | G5:2 F5:1 D5:1,';
 p.line('vln1',19,B,{v:.12});p.line('vln1',23,B_2,{v:.12});p.line('vln2^-1',23,B_2,{v:.08});p.pad('vln2:F4:C5',19,22,{v:-.08});p.pad('vla:C4:Ab4 vc:F3:C4',19,26,{v:-.04});p.bass('cb',19,26,{v:.02});p.arp(19,26,{lo:'C3',hi:'Bb5',v:.05});p.line('cl',20,'r:2 G4:1 C5:1 | Bb4:3, r:1 | r:2 Bb4:1 Eb5:1 | C5:3, r:1',{v:.02});p.line('hn',23,'C4:3 F4:1 | Eb4:3, r:1 | D4:2 F4:2 | Eb4:2 Bb3:2,',{v:-.02});p.line('fl',25,'r:2 Bb5:1 Bb5:1 | Bb5:2, r:2',{v:-.04});
 // the song, full strings
 const S3='Eb5:2 Bb4:1 F5:1 | G5:3 F5:.5 Eb5:.5 | C5:2 Eb5:1 Ab5:1 | Bb5:2 Ab5:1 G5:1, | Ab5:1.5 G5:.5 F5:1 C5:1 | D5:2 F5:1 Ab5:1 | G5:1.5 Ab5:.5 Bb5:1 C6:1 | Cb6:2 Bb5:1 Ab5:1';
 p.line('vln1',27,S3.replace('Cb6','B5'),{v:.12});p.line('vln2^-1',27,S3.replace('Cb6','B5'),{v:.1});p.line('fl',27,S3.replace('Cb6','B5'),{v:-.06});p.pad('hn:Eb4:Bb4 hn:Bb3:G4',27,34,{v:-.22});p.pad('vla:C4:Ab4',27,34,{v:-.04});p.line('vc',27,'G3:2 Bb3:1 D4:1 | Eb4:3 D4:1 | C4:2 Ab3:2 | Bb3:2 C4:1 Eb4:1 | C4:2 Ab3:1 F3:1 | F3:2 Ab3:1 D4:1 | Eb4:2 G3:2 | Ab3:2 F3:2',{v:.06});p.bass('cb',27,34,{v:.04});p.arp(27,34,{lo:'Bb2',hi:'Bb5',v:.05});p.pad('bn:Eb3:C4',27,34,{v:-.08});p.hit('roll',32,0,.3,{n:'Bb2',d:4,to:.45});p.hit('timp',33,0,.42,{n:'C3'});
 p.line('hn',35,'Eb4:2 Bb3:1 F4:1 | Eb4:3, r:1',{v:.12});p.line('fl',36,'r:1 Eb5:1 Ab5:1 C6:1 | Bb5:4 | G5:3,',{v:.12});p.line('cl',37,'Eb5:2 Bb4:1 F4:1 | G4:3,',{v:.12});p.pad('vln1:G4:Eb5 vln2:Eb4:C5 vla:C4:G4 vc:Eb3:Bb3',35,37,{v:-.06});p.pad('vln1:G4:Eb5 vln2:Eb4:Bb4 vla:Bb3:G4 vc:Eb3:Bb3',38,38,{v:-.08,gap:.8});p.bass('cb',35,37,{v:0});p.bass('cb',38,38,{v:0,gap:.8});p.arp(35,37,{lo:'Bb2',hi:'G5',v:.06});p.line('harp',38,'Eb3:.5 Bb3:.5 Eb4:.5 G4:.5 Bb4:.5 Eb5:1.5',{v:.08});
 return p}

/* IV. The end: the motto as a fanfare, the climb Fm-Gm-Ab-Bb of the old track, a long plagal close. */
function ending(){const p=new Piece({name:'ending',bars:26,tempo:[[1,72],[6.5,70],[7,78],[14.5,76],[15,74],[18.8,62],[19,68],[24,64],[27,44]],dyn:[[1,.8],[2.9,.86],[3,.84],[6,.8],[6.9,.88],[7,.82],[12,.86],[15,.7],[18.9,.98],[19,.98],[22,.92],[23,.84],[24.5,.9],[25,.98],[27,.9]]});
 p.harmony(1,'Eb Eb C C/E Bb7sus4 Bb7');p.harmony(7,'Eb Eb/G Ab Bb/D Cm Ab Fm7 Bb7');p.harmony(15,'Fm Gm Ab Bb7');p.harmony(19,'Eb Cb Abm/Cb Eb/Bb Ab:2 Abm:2 Bb7sus4:2 Bb7:2 Eb Eb');
 p.hit('roll',1,0,.6,{n:'Eb3',d:8,to:.8});p.hit('crash',1,0,.86);p.hit('bd',1,0,.8);
 p.line('tpt',1,'Eb4:2 Bb3:1 F4:1 | G4:3, r:1 | C5:2 G4:1 D5:1 | E5:3, r:1 | F5:2 Bb4:1 C5:1 | D5:2 F5:2',{v:.02});p.line(['hn','tbn'],1,'Eb4:2 Bb3:1 F4:1 | G4:3, r:1',{v:.02});p.line(['hn'],3,'E4:2 C4:1 G4:1 | G4:3, r:1 | Eb4:2 F4:2 | Ab4:4',{v:0});p.pad('tbn:E3:C4 tbn:C3:G3',3,6,{v:-.06});p.bass(['tuba','cb','vc'],1,6,{v:-.02});
 p.pad('vln1:G5:C6 vln2:C5:G5 vla:Eb4:C5',1,6,{art:'trem',v:-.06});p.hit('timp',3,0,.8,{n:'C3'});p.hit('roll',5,0,.55,{n:'Bb2',d:8,to:.95});p.hit('swell',7,0,.8);p.hit('crash',7,0,.9);p.hit('bd',7,0,.84);p.gliss('harp',6,2,2,'Bb3','Bb6',[10,0,2,5,8],{v:0});
 const E='Eb5:2 Bb4:1 F5:1 | G5:3 F5:.5 Eb5:.5 | C5:2 Eb5:1 Ab5:1 | F5:2 D5:1 Bb4:1 | Eb5:1.5 F5:.5 G5:1 C6:1 | C6:2 Bb5:1 Ab5:1 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | D5:2 F5:1 Bb5:1';
 p.line(['vln1','vln2'],7,E,{v:.08});p.line('fl^1',7,E.replace('C6:1 | C6:2','C6:1 | C6:2'),{v:-.1});p.line('ob',7,E,{v:-.12});p.line('tpt^-1',7,E,{v:-.06});p.pad('hn:Eb4:C5 hn:C4:G4 tbn:F3:D4 tbn:Bb2:Ab3',7,14,{v:-.08});p.pad('vla:C4:Ab4 cl:G4:Eb5',7,18,{v:-.04});p.bass(['cb','tuba'],7,14,{v:-.04});p.bass('vc',7,14,{pat:[[0,1],[1,1,'5'],[2,1,12],[3,1,'5']],art:'sus',v:.02});p.arp(7,14,{lo:'Bb2',hi:'Bb5',v:.04});
 'Eb3 G2 Ab2 D3 C3 Ab2 F2 Bb2'.split(' ').forEach((n,i)=>p.hit('timp',7+i,0,.76,{n}));
 p.line(['vln1','vln2'],15,'Ab5:2 F5:1 C5:1 | Bb5:2 G5:1 D5:1 | C6:2 Ab5:1 Eb5:1 | D6:2 Bb5:1 F5:1',{v:.1});p.line('fl',15,'Ab5:2 F5:1 C6:1 | Bb5:2 G5:1 D6:1 | C6:2 Ab5:1 Eb6:1 | D6:2 Bb5:1 F6:1',{v:.02});p.line(['hn','tpt^0'],15,'F4:3 G4:1 | G4:3 Ab4:1 | Ab4:3 Bb4:1 | Bb4:2 D5:2',{v:0});p.pad('tbn:C3:Bb3 tbn:F2:D3',15,18,{v:-.06});p.bass(['cb','vc','tuba'],15,18,{v:0});p.hit('roll',15,0,.4,{n:'F2',d:4,to:.5});p.hit('roll',16,0,.5,{n:'G2',d:4,to:.6});p.hit('roll',17,0,.6,{n:'Ab2',d:4,to:.75});p.hit('roll',18,0,.7,{n:'Bb2',d:4,to:1});p.hit('swell',19,0,.92);
 p.hit('crash',19,0,1);p.hit('bd',19,0,.95);p.hit('timp',19,0,1,{n:'Eb3'});
 p.line(['tpt'],19,'Eb5:4 | Eb5:2 Gb5:2 | Eb5:4 | Eb5:3, r:1',{v:0});p.line(['tbn','hn'],19,'Eb4:2 Bb3:1 F4:1 | Gb4:3 F4:1 | Eb4:2 Cb4:1 Ab3:1 | Bb3:3, r:1'.replace('Cb4','B3'),{v:.06});p.line(['vln1','fl'],19,'G5:4 | Gb5:2 B5:2 | Ab5:2 B5:1 Ab5:1 | G5:4',{v:.06});p.pad('vln2:Eb5:Bb5 vla:G4:Eb5 ob:Eb5:B5 cl:Bb4:Gb5',19,22,{v:0});p.bass(['cb','vc','tuba'],19,24,{v:0});p.arp(19,22,{lo:'Bb2',hi:'Bb5',v:.05});p.hit('timp',20,0,.8,{n:'B2'});p.hit('roll',22,0,.6,{n:'Bb2',d:4,to:.7});
 p.line(['vln1','ob'],23,'C6:2 B5:2 | Bb5:3 Ab5:1',{v:.04});p.line('tpt',23,'Eb5:2 Eb5:2 | Eb5:2 D5:2',{v:-.06});p.pad('hn:Eb4:C5 hn:C4:Ab4 tbn:F3:C4 tbn:Ab2:F3 vln2:Eb5:Ab5 vla:Ab4:Eb5',23,24,{v:-.04});p.hit('roll',24,0,.6,{n:'Bb2',d:4,to:1});p.hit('swell',25,0,.9);p.hit('crash',25,0,.98);p.hit('bd',25,0,.95);p.hit('timp',25,0,1,{n:'Eb3'});p.hit('roll',25,.5,.75,{n:'Eb3',d:5.5,to:1});
 p.line(['vln1','fl'],25,'G5:2 Bb5:2 | Eb6:3,'.replace('Eb6','D6').replace('D6:3','Bb5:3'),{v:.06});p.line('tpt',25,'G4:2 Bb4:2 | Eb5:3,',{v:.04});p.line('hn',25,'Eb4:2 G4:2 | Bb4:3,',{v:.04});p.line('tbn',25,'[Bb3 G3]:4 | [Bb3 G3]:3,',{v:0});p.pad('vln2:G4:Eb5 vla:Eb4:Bb4 ob:G5:Eb6 cl:Eb5:Bb5',25,26,{v:0,gap:.88,tie:false});p.bass(['tuba','cb','vc'],25,26,{v:0,gap:.88});p.gliss('harp',25,2,2,'Eb3','Eb6',[3,7,10],{v:.05});p.hit('crash',26,0,.9);p.hit('bd',26,0,.9);
 return p}
module.exports={nation,battle,diplomacy,ending,...require('./scores2.cjs'),...require('./scores3.cjs')};
