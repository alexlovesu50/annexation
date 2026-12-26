// Four more pieces, on themes of their own: the open country (nation), the iron tide (battle), the long table
// (diplomacy) and an elegy for a fallen nation (the end, when the game is lost).
const{Piece,midi}=require('./engine.cjs');
const E8=Array.from({length:8},(_,k)=>[k*.5,.42,k%4===0?.08:k%2===0?.03:0]);

/* V. The open country: a broad three-four in D, tune in the oboe, then everybody's. */
function country(){const p=new Piece({name:'country',beats:3,bars:84,tempo:[[1,98],[4.5,95],[5,106],[36,107],[37,101],[44,104],[52,98],[53,108],[60.6,94],[61,104],[74,103],[77,92],[82,86],[85,66]],
  dyn:[[1,.52],[4,.58],[5,.63],[13,.66],[20,.67],[21,.74],[29,.79],[35,.74],[37,.65],[44,.71],[45,.73],[49,.78],[52.9,.66],[53,.66],[60.9,.9],[61,.88],[69,.92],[75,.88],[77,.66],[81,.56],[85,.38]]});
 const HA='D D/F# G A Bm Em A7sus4 A7 D D7/F# G Em7 D/A A7 D D';
 p.harmony(1,'D G/D D A7sus4');p.harmony(5,HA);p.harmony(21,HA);
 p.harmony(37,'Bm F#m/A G D/F# Em Bm/D E7/G# A F C/E Bb/D F/C Gm Bb A7sus4 A7');p.harmony(53,'G A/G F#m Bm Em7 D/F# A7sus4 A7');p.harmony(61,HA);p.harmony(77,'D G/D D Gm/D D G/D D D');
 const A1='A4:1 D5:1 E5:1 | F#5:2 E5:.5 D5:.5 | B4:1 D5:1 G5:1 | E5:3, | F#5:1.5 E5:.5 D5:1 | B4:1 G4:1 B4:1 | D5:1 E5:1 D5:1 | C#5:3,',
       A2='A4:1 D5:1 E5:1 | F#5:2 A5:1 | B5:1.5 A5:.5 G5:1 | G5:2 E5:1 | F#5:1 A5:1 F#5:1 | E5:1.5 D5:.5 C#5:1 | D5:3 | D5:2, r:1';
 const pz=[[1,.5],[2,.5]];
 // dawn: held strings, harp, a horn far off
 p.pad('vln1:F#5:D6 vln2:D5:A5 vla:A4:E5',1,4,{v:-.12});p.bass('cb',1,4,{v:-.06});p.arp(1,4,{lo:'D3',hi:'A5',v:.02});p.line('hn',1,'A3:1 D4:1 E4:1 | D4:2 B3:1 | A3:1 D4:1 F#4:1 | E4:3,',{v:.14});p.line('fl',2,'r:1 B5:.5 A5:.5 G5:1 | F#5:3 | r:3',{v:.04});
 // the tune: oboe, then flute with a clarinet under it
 p.line('ob',5,A1,{v:.18});p.line('fl',13,A2,{v:.2});p.line('cl',13,'F#4:2 A4:1 | C5:3 | D5:2 B4:1 | B4:2 G4:1 | A4:3 | G4:2 E4:1 | F#4:2 A4:1 | F#4:2, r:1',{v:.02});p.line('cl',8,'r:1 A4:1 C#5:1 | D5:3 | G4:3, | r:3',{v:-.02});
 p.pad('vln2:A4:F#5 vla:D4:B4 vc:F#3:D4',5,20,{art:'pizz',pat:pz,v:.02});p.bass('cb',5,20,{pat:[[0,1]],v:.12});p.pad('vla:F#4:B4 vc:D3:A3',5,20,{v:-.2});p.arp(5,20,{lo:'D3',hi:'F#5',v:.02});p.line('hn',11,'r:1 A3:1 D4:1 | E4:3,',{v:.02});p.line('hn',19,'r:1 A3:1 D4:1 | F#4:3,',{v:.02});
 // violins take it, cellos sing against them
 p.line('vln1',21,A1,{v:.1});p.line('vln2^-1',21,A1,{v:.06});p.line('vln1',29,A2,{v:.12});p.line('vln2^-1',29,A2,{v:.08});p.line('fl',29,A2,{v:-.04});p.line('ob',21,A1,{v:-.12});
 p.line('vc',21,'D3:2 F#3:1 | A3:3 | G3:1 B3:1 D4:1 | C#4:2 E4:1 | D4:3 | G3:2 B3:1 | D4:2 A3:1 | C#4:2 G3:1, | F#3:2 A3:1 | C4:3 | B3:2 D4:1 | E4:2 B3:1 | A3:3 | G3:2 E3:1 | F#3:3 | D3:3,',{v:.04});
 p.pad('vla:D4:B4',21,36,{v:-.04});p.pad('hn:D4:B4 hn:A3:F#4 bn:D3:A3',21,36,{v:-.2});p.bass('cb',21,36,{pat:[[0,2.8]],art:'sus',v:-.04});p.arp(21,36,{lo:'D3',hi:'A5',v:0});p.hit('timp',21,0,.5,{n:'D3'});p.hit('timp',29,0,.56,{n:'D3'});p.hit('roll',34,0,.36,{n:'A2',d:3,to:.6});p.hit('timp',35,0,.6,{n:'D3'});p.gliss('harp',36,1,2,'D4','D6',[2,4,6,9,11],{v:-.12});
 // the hills: horn and cellos in the minor, then the light changes (F major)
 const B1='F#4:2 B4:1 | C#5:2 A4:1 | B4:1.5 A4:.5 G4:1 | A4:3, | G4:2 B4:1 | D5:2 B4:1 | B4:1 D5:1 E5:1 | C#5:3,',B2='A4:2 C5:1 | E5:2 C5:1 | D5:1.5 C5:.5 Bb4:1 | C5:3, | Bb4:2 D5:1 | F5:2 D5:1 | E5:1 D5:1 E5:1 | C#5:2 E5:1';
 p.line('hn^-1',37,B1,{v:.14});p.line('vc^-1',37,B1,{v:.14});p.pad('vln2:D4:B4 vla:F#3:D4',37,44,{art:'trem',v:-.14});p.pad('vln1:F#4:D5',37,44,{v:-.2});p.bass('cb',37,44,{v:0});p.arp(37,52,{lo:'B2',hi:'F#5',v:0});
 p.line('fl',37,'r:2 D5:1 | C#5:2 F#5:1 | D5:3, | r:1 F#5:1 A5:1 | G5:3 | F#5:2 D5:1 | E5:1 G#5:1 B5:1 | A5:3,',{v:.06});
 p.line('vln1',45,B2,{v:.12});p.line('ob',45,B2,{v:.02});p.line('vln2^-1',45,B2,{v:.08});p.pad('vla:F3:C4 vc:C3:F3 bn:F3:C4',45,52,{v:-.04});p.pad('hn:C4:G4 hn:A3:E4',45,52,{v:-.16});p.bass('cb',45,52,{v:.02});p.line('cl',46,'r:1 G4:1 C5:1 | F4:3, | r:1 A4:1 F4:1 | G4:3 | Bb4:2 F4:1 | D5:2 A4:1 | G4:3,',{v:0});p.hit('timp',45,0,.44,{n:'F2'});p.hit('roll',51,0,.34,{n:'A2',d:6,to:.5});
 // climb
 p.line('vln1',53,'B4:1 D5:1 G5:1 | E5:1 A5:2 | F#5:1 A5:1 C#6:1 | B5:2 F#5:1 | G5:1.5 F#5:.5 E5:1 | F#5:1 A5:1 D6:1 | D6:2 A5:1 | C#6:1 B5:1 G5:1',{v:.08});p.line('vln2',53,'G4:1 B4:1 D5:1 | C#5:1 E5:2 | C#5:1 F#5:1 A5:1 | F#5:2 D5:1 | E5:1.5 D5:.5 B4:1 | D5:1 F#5:1 A5:1 | G5:2 E5:1 | G5:1 E5:1 C#5:1',{v:.04});
 p.pad('vla:D4:A4 vc:G3:D4',53,60,{art:'trem',v:-.04});p.bass(['cb','vc'],53,60,{v:0});p.line('hn',53,'r:3 | A3:1 C#4:1 E4:1 | F#4:3 | r:3 | B3:1 E4:1 G4:1 | A4:3 | A4:2 G4:1 | E4:1 G4:1 A4:1',{v:.02});p.line('tpt',57,'r:3 | r:1 D4:1 F#4:1 | A4:3 | A4:1 B4:1 C#5:1',{v:-.06});p.pad('tbn:A3:D4 tbn:D3:A3',57,60,{v:-.1});p.pad('ob:D5:A5 cl:A4:E5',55,60,{v:-.1});p.arp(53,59,{lo:'D3',hi:'A5',v:.02});p.hit('roll',57,0,.34,{n:'A2',d:12,to:.9});p.hit('swell',61,0,.78);p.gliss('harp',60,1,2,'A3','A6',[1,4,7,9,11],{v:0});
 // everyone
 p.line(['vln1','vln2'],61,A1,{v:.08});p.line('vln1',69,A2,{v:.1});p.line('vln2',69,A2,{v:.06});p.line('fl^1',61,A1,{v:-.04});p.line('fl',69,A2,{v:.02});p.line('ob',61,A1,{v:-.1});p.line('ob',69,A2,{v:-.1});p.line('tpt^-1',61,A1,{v:-.06});p.line('tpt^-1',69,A2,{v:-.04});
 p.pad('hn:D4:B4 hn:A3:F#4 tbn:F#3:D4 tbn:D3:A3',61,76,{v:-.1});p.pad('vla:D4:B4 cl:F#4:D5',61,76,{v:0});p.bass('vc',61,74,{pat:[[0,1],[1,1,'5'],[2,1,12]],art:'sus',v:.02});p.bass(['cb','tuba'],61,76,{v:-.02});p.bass('vc',75,76,{});p.arp(61,76,{lo:'D3',hi:'A5',v:.04});
 'D3 Gb2 G2 A2 B2 E3 A2 A2 D3 Gb2 G2 E3 A2 A2'.split(' ').forEach((n,i)=>p.hit('timp',61+i,0,.74,{n}));p.hit('crash',61,0,.86);p.hit('bd',61,0,.8);p.hit('swell',69,0,.55);p.hit('crash',69,0,.86);p.hit('roll',74,0,.6,{n:'A2',d:3,to:.92});p.hit('crash',75,0,.9);p.hit('bd',75,0,.8);p.hit('timp',75,0,.92,{n:'D3'});p.hit('roll',75,1,.7,{n:'D3',d:6,to:.36});p.line(['hn','tbn'],75,'r:1 A3:1 D4:1 | F#4:2, r:1',{v:.08});
 // dusk
 p.line('fl',77,'F#5:1 A5:1 D6:1 | B5:3 | A5:2 F#5:1 | G5:1 Bb5:1 G5:1 | F#5:3,',{v:.14});p.line('cl',81,'r:3 | D5:1 G5:1 B5:1 | A5:3 | F#5:3,',{v:.12});p.line('hn',79,'A3:1 D4:1 E4:1 | D4:3 | A3:1 D4:1 E4:1 | D4:3 | F#4:3 | D4:3,',{v:.1});p.pad('vln1:A4:F#5 vln2:F#4:D5 vla:D4:A4 vc:F#3:D4',77,83,{v:-.08});p.pad('vln1:D5:F#5 vln2:A4:D5 vla:F#4:A4 vc:D3:A3',84,84,{v:-.1,gap:.85});p.bass('cb',77,83,{v:-.02});p.bass('cb',84,84,{gap:.85,v:-.04});p.arp(77,83,{lo:'D3',hi:'F#5',v:.04});p.line('harp',84,'D3:.5 A3:.5 D4:.5 F#4:1.5',{v:.04});
 return p}

/* VI. The iron tide: a march in D minor over a three-three-two figure, a heroic song in F in the middle. */
function tide(){const p=new Piece({name:'tide',bars:60,tempo:[[1,132],[28.5,132],[29,126],[36,128],[37,132],[60,132]],dyn:[[1,.54],[4,.64],[5,.7],[12,.76],[13,.84],[20.9,.84],[21,.52],[28,.66],[29,.72],[36.5,.86],[37,.66],[40.9,.96],[41,.93],[56,.97],[57,.84],[60.9,.7]]});
 const HT='Dm Dm Eb Dm/F Bb Gm A7 Dm';
 p.harmony(1,'Dm Dm Eb Dm');p.harmony(5,HT);p.harmony(13,HT);p.harmony(21,'Gm Dm/F Eb Bb/D Gm/Bb F/A E7/G# A7');p.harmony(29,'F C/E Dm Bb F/A Gm7 C7sus4 C7');p.harmony(37,'Gm Gm/Bb A7sus4 A7');p.harmony(41,HT);p.harmony(49,'Bb C Dm Dm/C Gm Eb A7sus4:2 A7:2 Dm');p.harmony(57,'Dm Dm Eb A7');
 const ost=(insts,a,z,v)=>{for(const inst of insts){const[n,o]=inst.split('^');for(const c of p.span(a,z)){let b=(n==='cb'?28:36)+12*(+o||0);while(b%12!==c.bass)b++;const up=pc=>b+((pc-b)%12+12)%12,t=up(c.pcs[1])===b?up(c.pcs[2]):up(c.pcs[1]),f=up(c.pcs[2])===b?b+12:up(c.pcs[2]);const s=n==='cb'?[b,b,b,b,b,b,b,b]:[b,b,b,t,b,b,f,b];for(let k=0;k<c.d*2;k++)p.add(n,c.b+k*.5,.42,s[k],{art:'spic',v:v+(k===0?.12:k===3||k===6?.1:-.03),hp:false})}}};
 const mil=(a,z,v)=>{for(let b=a;b<=z;b++)for(const[x,w]of[[0,.06],[.5,-.14],[1,-.12],[1.5,.04],[2,-.12],[2.5,-.14],[3,.04],[3.5,-.08],[3.75,-.12]])p.hit('sn',b,x,v+w)};
 const TN={D:'D3',Eb:'Eb3',F:'F2',Bb:'Bb2',G:'G2',A:'A2',C:'C3',E:'E3'};const tm=(a,s,v)=>s.split(' ').forEach((n,i)=>{p.hit('timp',a+i,0,v,{n:TN[n]});p.hit('timp',a+i,1.5,v-.14,{n:TN[n]});p.hit('timp',a+i,3,v-.1,{n:TN[n]})});
 ost(['vc','cb'],1,20,.04);ost(['vla^1'],3,20,-.04);ost(['vln2^2'],13,20,-.12);tm(1,'D D Eb D',.56);mil(3,12,.4);p.line('hn',2,'r:2 D4:.5. D4:.5. A3:1. | Bb3:3, r:1 | r:2 D4:.5. D4:.5. A3:1.',{v:.04});p.line('tpt',4,'r:2 A4:.5. A4:.5. A4:1.',{v:-.06});p.hit('roll',4,0,.46,{n:'A2',d:4,to:.76});p.hit('swell',5,0,.55);
 const T='D4:1 A4:1.5 Bb4:.5 A4:1 | F4:1 G4:.5 F4:.5 D4:2, | G4:1.5 F4:.5 Eb4:1 Bb4:1 | A4:3, r:1 | D4:1 F4:1 Bb4:1.5 A4:.5 | G4:2 Bb4:1 D5:1 | C#5:1 A4:1 G4:1 E4:1 | D4:3, r:1';
 p.line('hn',5,T,{v:.12});p.line('tbn^-1',5,T,{v:.02});p.line('bn^-1',5,T,{v:0});tm(5,'D D Eb F Bb G A D',.64);p.hit('bd',5,0,.72);p.line('cl',8,'r:1 A4:.5 Bb4:.5 C5:.5 D5:.5 E5:.5 F5:.5 | F5:1, r:3',{v:.02});p.line('ob',12,'r:1 A4:.5 B4:.5 C#5:.5 D5:.5 E5:.5 G5:.5 | A5:1, r:3',{v:.04});p.bass('tuba',9,12,{v:-.12});
 p.line('tpt',13,T,{v:.04});p.line('vln1^1',13,T,{v:.1});p.line('vln2^1',13,T,{v:.02});p.line('fl^1',13,T,{v:-.08});p.line('ob^1',13,T.replace('D4:1 A4:1.5','D4:1 A4:1.5'),{v:-.12});p.pad('hn:F4:C5 hn:D4:A4 tbn:F3:D4 tbn:D3:Bb3',13,20,{v:-.1});p.bass('tuba',13,20,{v:-.06});tm(13,'D D Eb F Bb G A D',.76);mil(13,20,.54);p.hit('crash',13,0,.86);p.hit('bd',13,0,.82);p.hit('swell',13,0,.6);p.hit('crash',17,0,.78);p.hit('roll',19,0,.56,{n:'A2',d:4,to:.86});p.hit('bd',20,0,.8);
 // no man's land
 p.pad('vln2:G4:D5 vla:D4:A4',21,28,{art:'pizz',pat:[[1.5,.4],[3,.4]],v:.1});p.bass(['cb','vc'],21,28,{pat:[[0,.8],[1.5,.4],[3,.4]],v:.1});p.pad('vln1:D5:A5 vln2:A4:D5',25,28,{art:'trem',v:-.08});
 p.line('cl',21,'D5:3 Eb5:1 | D5:2 A4:2, | Bb4:3 C5:1 | D5:2 F5:2, | G5:3 F5:1 | F5:2 C5:2, | B4:2 D5:1 E5:1 | C#5:2 E5:1 A4:1',{v:.14});p.line('bn',21,'G3:3 A3:1 | F3:2 D3:2, | G3:3 F3:1 | F3:2 Bb3:2, | Bb3:3 A3:1 | A3:2 F3:2, | G#3:2 E3:2 | A3:2 C#4:2',{v:.1});p.line('ob',25,'Bb4:3 D5:1 | C5:2 A4:2, | G#4:2 B4:1 B4:1 | A4:2 C#5:1 E5:1',{v:.02});
 p.line('hn',22,'r:2 A3:.5. A3:.5. A3:1.',{v:.06});p.line('hn',24,'r:2 Bb3:.5. Bb3:.5. Bb3:1.',{v:.06});p.line('tpt',26,'r:2 C5:.5. C5:.5. C5:1.',{v:-.08});for(const[b,n]of[[21,'G2'],[23,'Eb3'],[25,'Bb2'],[27,'E3']])p.hit('timp',b,0,.48,{n});p.hit('roll',28,0,.4,{n:'A2',d:4,to:.66});mil(27,28,.4);
 // the song
 const H='C5:2 F5:1 G5:1 | G5:2 E5:1 C5:1 | F5:1.5 G5:.5 A5:2 | Bb5:2 A5:1 F5:1, | A5:1.5 G5:.5 F5:1 C5:1 | Bb4:1 D5:1 G5:2 | F5:2 G5:1 Bb5:1 | G5:2 E5:2';
 p.line('vln1',29,H,{v:.12});p.line('vln2^-1',29,H,{v:.1});p.line('vc^-1',29,H,{v:0});p.line('fl',33,H.split(' | ').slice(4).join(' | '),{v:-.02});ost(['vla^1'],29,36,-.08);p.pad('hn:C4:A4 hn:A3:F4 bn:F3:C4',29,36,{v:-.12});p.bass('cb',29,36,{pat:[[0,1.4],[1.5,1.4],[3,.9]],art:'sus',v:.02});p.line('tpt',30,'r:2 G4:1 C5:1 | D5:3, r:1 | r:2 F4:1 Bb4:1 | C5:3, r:1',{v:-.12});p.pad('tbn:F3:C4 tbn:C3:G3',33,36,{v:-.14});p.arp(29,36,{lo:'C3',hi:'A5',v:.02});tm(29,'F E D Bb A G C C',.5);p.hit('swell',29,0,.5);p.hit('roll',35,0,.44,{n:'C3',d:8,to:.74});
 // gathering
 p.line('tbn',37,'G3:1 D4:1.5 Eb4:.5 D4:1 | Bb3:1 D4:1 G3:2 | r:4 | A3:1 C#4:1 E4:1 A3:1',{v:.06});p.line('hn',38,'r:2 G4:.5. G4:.5. D4:1. | A3:1 E4:1.5 G4:.5 E4:1 | A4:3 G4:1',{v:.06});p.line('tpt',39,'r:2 D5:.5. D5:.5. A4:1. | C#5:2 E5:2',{v:-.02});p.pad('vln1:D5:A5 vln2:G4:D5',37,40,{art:'trem',v:.02});p.line('vln1',40,'A4:.5 B4:.5 C#5:.5 E5:.5 G5:.5 A5:.5 B5:.5 C#6:.5',{v:.04});ost(['vc','cb','vla^1'],37,40,.04);mil(37,40,.46);tm(37,'G Bb A A',.62);p.hit('roll',39,0,.5,{n:'A2',d:8,to:.98});p.hit('swell',41,0,.86);
 // full tide
 const U='F5:2 Bb5:1 D6:1 | C6:2 G5:1 E5:1 | A5:1.5 G5:.5 F5:1 D5:1 | A5:3, r:1 | Bb5:2 G5:1 D5:1 | G5:1.5 Bb5:.5 Bb5:1 G5:1 | D6:2 C#6:1 A5:1 | D6:3, r:1';
 p.line('tpt',41,T,{v:.04});p.line('vln1^1',41,T,{v:.1});p.line('vln2^1',41,T,{v:.06});p.line('fl^1',41,T,{v:-.06});p.line('ob^1',41,T,{v:-.1});p.line('hn',41,T,{v:-.02});p.line(['vln1'],49,U,{v:.1});p.line('vln2',49,U,{v:.06});p.line('fl',49,U,{v:-.06});p.line('ob',49,U,{v:-.1});p.line('tpt^-1',49,U,{v:.04});
 p.pad('tbn:F3:D4 tbn:D3:Bb3',41,56,{v:-.06});p.pad('hn:F4:D5 hn:D4:A4',49,56,{v:-.06});p.bass('tuba',41,56,{v:-.02});ost(['vc','cb','vla^1'],41,56,.08);p.pad('cl:A4:F5',41,56,{v:-.1});tm(41,'D D Eb F Bb G A D Bb C D C G Eb A D',.84);mil(41,56,.58);for(const b of[41,45,49,53]){p.hit('crash',b,0,b===49?.95:.87);p.hit('bd',b,0,.86)}p.hit('swell',49,0,.76);p.hit('roll',55,0,.7,{n:'A2',d:4,to:1});p.hit('crash',56,0,.96);p.hit('bd',56,0,.94);
 // ebb
 ost(['vc','cb','vla^1'],57,60,.04);mil(57,60,.48);tm(57,'D D Eb A',.72);p.line(['hn','tbn^-1'],57,'D4:1 A4:1.5 Bb4:.5 A4:1 | F4:1 G4:.5 F4:.5 D4:2, | G4:1.5 F4:.5 Eb4:1 G4:1 | A4:1 G4:1 E4:1 C#4:1',{v:.02});p.pad('vln1:D5:A5 vln2:A4:Eb5',57,60,{art:'trem',v:-.06});
 return p}

/* VII. The long table: a slow sarabande in G minor for a solo line, harp and strings, with a door opened to G major. */
function table(){const p=new Piece({name:'table',beats:3,bars:58,tempo:[[1,66],[5,70],[19.5,68],[21,76],[35,74],[36.7,62],[37,70],[51,66],[53,64],[59,46]],dyn:[[1,.4],[5,.5],[13,.58],[19,.5],[21,.56],[29,.68],[33,.74],[36.9,.52],[37,.56],[45,.68],[49,.66],[53,.46],[59,.28]]});
 const HG='Gm Cm/Eb D7/F# Gm Eb Bb/D Cm D Gm Gm/F Eb Cm7 Gm/D D7 Gm Gm';
 p.harmony(1,'Gm Cm/G D7/F# Gm');p.harmony(5,HG);p.harmony(21,'G D/F# Em C G/B Am7 D7sus4 D7 G B7/D# Em Cm/Eb G/D D7 G D7');p.harmony(37,HG);p.harmony(53,'Eb Cm Gm/D D7 G G');
 const S1='D5:1.5 Eb5:.5 D5:1 | C5:2 G4:1 | A4:1 C5:1 D5:1 | Bb4:3, | G4:1 Bb4:1 Eb5:1 | F5:2 D5:1 | Eb5:1 D5:.5 C5:.5 G4:1 | A4:3,',S2='D5:1.5 Eb5:.5 D5:1 | G5:2 D5:1 | Eb5:1.5 F5:.5 G5:1 | G5:2 Eb5:1, | D5:1.5 C5:.5 Bb4:1 | A4:1 C5:1 F#4:1 | G4:3 | G4:2, r:1';
 p.arp(1,20,{lo:'G2',hi:'D5',v:.08});p.pad('vln2:G4:D5 vla:D4:A4 vc:G3:D4',1,4,{v:-.1});p.bass('cb',1,4,{v:-.04});p.line('cl',3,'r:1 A4:1 C5:1 | Bb4:2, r:1',{v:.02});
 p.line('vc^-1',5,S1,{v:.28});p.line('vc^-1',13,S2,{v:.28});p.pad('vln1:D5:Bb5 vln2:G4:D5 vla:D4:A4',5,20,{v:-.2});p.bass('cb',5,20,{pat:[[0,1.8]],v:.1});p.line('ob',8,'r:1 D5:1 G5:1 | G5:3, | r:3 | r:1 G5:1 Eb5:1 | F#5:3,',{v:.02});p.line('fl',16,'r:1 G5:1 Bb5:1 | Bb5:2 G5:1 | F#5:2 A5:1 | G5:3, ',{v:.02});
 // the door opens
 const M1='B4:1 D5:1 G5:1 | F#5:2 D5:1 | E5:1 G5:1 B5:1 | G5:2 E5:1, | D5:1.5 E5:.5 G5:1 | E5:1 C5:1 A4:1 | C5:1 D5:1 G5:1 | F#5:2, r:1',M2='D5:1 G5:1 B5:1 | B5:2 A5:1 | G5:1 B5:1 E5:1 | Eb5:1 G5:1 C6:1 | B5:2 G5:1 | A5:1 F#5:1 D5:1 | G5:3 | F#5:1 D5:1 C5:1,';
 p.line('fl',21,M1,{v:.16});p.line('vln1',21,M1,{v:0});p.line('vln1',29,M2,{v:.14});p.line('vln2^-1',29,M2,{v:.1});p.line('fl',29,M2,{v:-.06});p.pad('vln2:D4:B4 vla:B3:G4 vc:G3:D4',21,28,{v:-.08});p.pad('vla:B3:G4',29,36,{v:-.02});p.line('vc',29,'G3:2 B3:1 | D#4:2 B3:1 | E4:3 | C4:2 G3:1 | D4:2 B3:1 | C4:2 A3:1 | B3:2 G3:1 | A3:3,',{v:.06});p.pad('hn:D4:A4 hn:B3:F#4 bn:G3:D4',29,36,{v:-.18});p.bass('cb',21,36,{v:.02});p.arp(21,36,{lo:'B2',hi:'B5',v:.06});p.line('cl',22,'r:1 A4:1 D5:1 | B4:3 | r:1 E4:1 G4:1 | B4:3, | A4:2 G4:1 | A4:3 | C5:2 A4:1,',{v:.02});p.hit('timp',29,0,.38,{n:'G2'});p.hit('roll',32,0,.3,{n:'C3',d:3,to:.46});
 // the song again, oboe, then all the strings
 p.line('ob',37,S1,{v:.2});p.line('vln1',45,S2,{v:.16});p.line('vln2^-1',45,S2.replace('F#4:1','A4:1'),{v:.1});p.line('ob',45,S2,{v:-.06});p.pad('vln1:G4:D5 vln2:D4:Bb4',37,44,{v:-.14});p.pad('vla:D4:A4 vc:G3:D4',37,52,{v:-.08});p.bass('cb',37,52,{v:.02});p.arp(37,52,{lo:'G2',hi:'D5',v:.06});p.line('hn',40,'r:1 G3:1 Bb3:1 | Eb4:3 | D4:2 Bb3:1 | C4:3 | D4:3,',{v:.04});p.pad('hn:D4:Bb4 bn:G3:D4',45,52,{v:-.16});p.line('cl',38,'r:1 G4:1 Eb4:1 | F#4:3 | G4:3,',{v:0});
 // left open
 p.line('vc',53,'G3:1 Bb3:1 Eb4:1 | Eb4:2 C4:1 | Bb3:2 D4:1 | C4:2 A3:1 | B3:3 | B3:3,',{v:.18});p.line('fl',55,'r:1 D5:1 G5:1 | F#5:3 | D5:1 G5:1 B5:1 | D6:3,',{v:.1});p.pad('vln1:G4:D5 vln2:D4:Bb4 vla:Bb3:G4',53,57,{v:-.08});p.pad('vln1:D5:G5 vln2:B4:D5 vla:G4:B4',58,58,{v:-.1,gap:.85});p.bass('cb',53,57,{v:0});p.bass('cb',58,58,{gap:.85});p.arp(53,57,{lo:'G2',hi:'D5',v:.06});p.line('harp',58,'G2:.5 D3:.5 B3:.5 D4:.5 G4:1',{v:.06});
 return p}

/* VIII. Elegy: the strings alone in C minor, a climb, and a chorale in C major. */
function elegy(){const p=new Piece({name:'elegy',bars:28,tempo:[[1,60],[3,62],[10.5,60],[11,66],[17,64],[18.7,54],[19,60],[25,56],[29,40]],dyn:[[1,.44],[3,.5],[7,.64],[10.9,.54],[11,.6],[15,.8],[17,.88],[18.9,.92],[19,.9],[23,.84],[25,.66],[27,.54],[29,.32]]});
 p.harmony(1,'Cm Cm');p.harmony(3,'Cm Ab Fm G7 Cm/Eb Ab Dm7b5 G7');p.harmony(11,'Ab Eb/G Fm7 Bb7 Eb Fm/Ab G7sus4 G7');p.harmony(19,'C Am F G C/E F Fm C C C');
 p.hit('timp',1,0,.44,{n:'C3'});p.hit('timp',1,3,.34,{n:'C3'});p.hit('timp',2,0,.44,{n:'C3'});p.hit('timp',2,3,.36,{n:'G2'});p.line('hn',1,'r:2 G3:1 C4:1 | D4:2 Eb4:1, r:1'.replace('D4:2 Eb4:1','Eb4:2 D4:1'),{v:.12});p.bass(['cb','vc'],1,2,{v:-.04});
 const L1='G4:2 C5:1 D5:1 | Eb5:3 C5:1 | F5:1.5 Eb5:.5 C5:1 Ab4:1 | B4:2 D5:1 G4:1, | G5:2 Eb5:1 C5:1 | Ab5:2 G5:1 Eb5:1 | F5:1.5 Eb5:.5 D5:1 C5:1 | D5:2 B4:2,';
 p.line('vln1',3,L1,{v:.16});p.pad('vln2:C4:G4 vla:C4:F4 vc:F3:C4',3,10,{v:-.02});p.bass('cb',3,10,{v:.04});p.line('ob',6,'r:2 G5:1 F5:1 | Eb5:2, r:2',{v:.06});p.line('cl',7,'r:2 G4:1 C5:1 | C5:3 Ab4:1 | Ab4:2 F4:2 | G4:4,',{v:.02});p.hit('roll',10,0,.3,{n:'G2',d:4,to:.44});
 const L2='C5:1 Eb5:1 Ab5:2 | G5:2 Eb5:1 Bb4:1 | Ab4:1 C5:1 Eb5:1 F5:1 | D5:2 F5:1 Ab5:1, | G5:2 Bb5:1 Eb5:1 | Ab5:2 C6:1 Ab5:1 | G5:2 F5:1 C5:1 | B4:1 D5:1 G5:2,';
 p.line('vln1',11,L2,{v:.12});p.line('vln2^-1',11,L2,{v:.1});p.line('fl',15,L2.split(' | ').slice(4).join(' | '),{v:0});p.line('vc',11,'Ab3:3 C4:1 | Bb3:2 G3:2 | F3:2 Ab3:2 | Bb3:2 Ab3:2 | G3:2 Bb3:2 | C4:2 F3:2 | G3:2 C4:2 | D4:2 B3:2,',{v:.08});p.pad('vla:C4:Ab4 hn:Eb4:Bb4 hn:Ab3:F4 bn:Ab3:Eb4',11,18,{v:-.1});p.bass('cb',11,18,{v:.04});p.arp(11,17,{lo:'Bb2',hi:'Bb5',v:0});p.pad('tbn:F3:D4 tbn:D3:Bb3',15,18,{v:-.14});p.bass('tuba',15,18,{v:-.12});p.hit('roll',17,0,.4,{n:'G2',d:8,to:.88});p.hit('swell',19,0,.7);
 // chorale
 const L3='G4:2 C5:1 D5:1 | E5:3 C5:1 | F5:1.5 E5:.5 C5:1 A4:1 | D5:2 B4:1 G4:1, | G5:2 E5:1 C5:1 | A5:3 F5:1 | Ab5:2 F5:1 C5:1 | G5:4 | E5:4 | E5:3,';
 p.line('vln1',19,L3,{v:.1});p.line('vln2^0',19,L3.split(' | ').slice(0,6).join(' | '),{v:.02});p.line('tpt',19,L3.split(' | ').slice(0,6).join(' | '),{v:-.1});p.line('fl',23,L3.split(' | ').slice(4).join(' | '),{v:-.02});p.pad('hn:E4:C5 hn:C4:G4 tbn:G3:D4 tbn:C3:G3',19,25,{v:-.08});p.pad('vla:C4:A4 vc:G3:D4 cl:E4:C5',19,27,{v:-.04});p.pad('vln2:C4:G4',25,27,{v:-.04});p.bass(['cb'],19,27,{v:.04});p.bass('tuba',19,25,{v:-.1});p.arp(19,27,{lo:'C3',hi:'C6',v:.04});
 p.hit('timp',19,0,.78,{n:'C3'});p.hit('crash',19,0,.7);p.hit('timp',20,0,.56,{n:'A2'});p.hit('timp',21,0,.6,{n:'F2'});p.hit('timp',22,0,.62,{n:'G2'});p.hit('timp',23,0,.62,{n:'E3'});p.hit('timp',24,0,.62,{n:'F2'});p.hit('roll',25,0,.44,{n:'F2',d:4,to:.3});p.hit('roll',26,0,.34,{n:'C3',d:7,to:.16});
 p.line('hn',26,'r:2 G3:1 C4:1 | D4:2 E4:2 | G4:3,'.replace('D4:2 E4:2','E4:2 G4:2'),{v:.1});p.pad('vln2:G4:C5 vla:E4:G4 vc:C3:G3',28,28,{v:-.06,gap:.8});p.bass('cb',28,28,{gap:.8});p.line('harp',28,'C3:.5 G3:.5 C4:.5 E4:.5 G4:.5 C5:1.5',{v:.04});
 return p}
module.exports={country,tide,table,elegy};
