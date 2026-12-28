// Three quiet pieces for running the nation in peace (settings: "Peaceful"): a harbour with no wind, a lamp in the
// window and the first light over the fields. Harp, woodwinds and soft strings; no brass above a murmur, no drums.
const{Piece}=require('./engine.cjs');

/* IX. Still harbour: F major, slow four. Harp waves, a clarinet, then a flute, then the cellos. */
function harbour(){const p=new Piece({name:'harbour',bars:40,tempo:[[1,60],[4.5,60],[5,64],[20.5,63],[21,66],[27.5,64],[28.8,56],[29,62],[36.5,60],[41,44]],
  dyn:[[1,.36],[4,.42],[5,.46],[13,.5],[20,.48],[21,.52],[26,.6],[28.9,.48],[29,.5],[33,.54],[37,.42],[41,.28]]});
 p.harmony(1,'F Bb/F F Bb/F');p.harmony(5,'F Bb/F F/A Bb Dm7 Gm7 C7sus4 F');p.harmony(13,'F Bb/F F/A Bb Dm7 Gm7 C7sus4:2 C7:2 F');
 p.harmony(21,'Dm7 Am7 Bbmaj7 F/A Gm7 Dm Eb C7sus4:2 C7:2');p.harmony(29,'F Bb/F F/A Bb Dm7 Gm7 C7sus4:2 C7:2 F');p.harmony(37,'Bb/F F Bbm6/F F');
 const A1='A4:2 C5:1.5 D5:.5 | D5:2 Bb4:1 C5:1 | A4:3 C5:1 | D5:1.5 C5:.5 Bb4:2, | A4:1 D5:1 F5:2 | G5:1.5 F5:.5 D5:2 | F5:1.5 D5:.5 C5:2 | C5:3, r:1',
       A2='A4:2 C5:1.5 D5:.5 | D5:2 Bb4:1 C5:1 | A4:1 C5:1 F5:2 | F5:1.5 D5:.5 Bb4:2, | A4:1 D5:1 F5:2 | G5:1.5 F5:.5 D5:1 Bb4:1 | C5:2 Bb4:1 G4:1 | F4:3, r:1',
       B='F5:2 E5:1 D5:1 | E5:1 G5:1 C5:2, | D5:1 F5:1 A5:2 | A5:1.5 G5:.5 F5:2, | Bb5:1.5 A5:.5 G5:1 D5:1 | F5:2 A5:1 D5:1 | G5:2 Bb5:1 G5:1 | F5:2 E5:2,';
 p.arp(1,36,{lo:'F2',hi:'C5',v:.16,ring:3});p.arp(37,39,{lo:'F2',hi:'F5',v:.16,ring:3});p.line('harp',40,'F2:.5 C3:.5 A3:.5 C4:.5 F4:.5 A4:1.5',{v:.16});
 p.pad('vln2:C4:G4 vla:F3:C4',1,4,{v:-.04});p.bass('cb',1,36,{v:-.02});p.line('fl',3,'r:2 C5:1 F5:1 | D5:3, r:1',{v:.02});
 p.line('cl',5,A1,{v:.2});p.pad('vln1:A4:F5 vln2:E4:C5 vla:C4:F4 vc:F3:C4',5,12,{v:-.08});p.line('fl',12,'r:2 F5:1 G5:1 | A5:3,',{v:.02});
 p.line('fl',13,A2.replace('A4:2','r:1 A4:1'),{v:.22});p.line('cl',14,'F4:2 G4:1 Bb4:1 | F4:3, r:1 | F4:2 D4:2 | F4:3 A4:1 | Bb4:2 G4:2 | F4:2 E4:2 | C4:3,',{v:.06});p.pad('vln1:A4:F5 vln2:E4:C5 vla:C4:F4 vc:F3:C4',13,20,{v:-.06});p.line('hn^-1',19,'r:2 C5:2 | A4:3,',{v:0});
 p.line('vln1',21,B,{v:.12});p.line('fl',25,B.split(' | ').slice(4).join(' | '),{v:-.02});p.pad('vln2:D4:A4 vla:A3:E4 vc:D3:A3',21,28,{v:0});p.line('cl',22,'r:2 E4:1 G4:1 | F4:3, r:1 | C5:2 A4:2 | Bb4:3, r:1',{v:.06});p.pad('hn:D4:A4 hn:A3:F4',25,28,{v:-.14});
 p.line('vc',29,A2.replace(/([A-G]b?)(\d)/g,(m,n,o)=>n+(o-1)),{v:.2});p.pad('vln1:C5:F5 vln2:F4:C5 vla:C4:G4',29,36,{v:-.06});p.line('ob',30,'r:2 F5:1 G5:1 | F5:3, r:1 | r:2 D5:1 F5:1 | A5:3, r:1 | r:2 G5:1 F5:1 | F5:2 E5:2 | C5:3,',{v:.02});
 p.line('cl',37,'r:1 F4:1 Bb4:1 D5:1 | C5:4 | r:1 F4:1 Bb4:1 Db5:1 | C5:3,',{v:.16});p.pad('vln1:A4:F5 vln2:F4:C5 vla:C4:G4 vc:A3:D4',37,40,{v:-.02,gap:.97});p.bass('cb',37,40,{v:0});
 return p}

/* X. Lamplight: A major, a lullaby in three for an oboe, harp and strings that hardly move. */
function lamp(){const p=new Piece({name:'lamp',beats:3,bars:50,tempo:[[1,70],[4.6,68],[5,75],[20.6,73],[21,77],[27.5,74],[28.9,62],[29,73],[43,72],[47,66],[51,46]],
  dyn:[[1,.34],[4,.4],[5,.46],[13,.5],[20,.46],[21,.52],[26,.62],[28.9,.5],[29,.52],[37,.58],[42,.52],[45,.42],[51,.26]]});
 const HA='A E/G# F#m7 D A/C# Bm7 E7sus4 E7',HB='A E/G# F#m7 D A/E E7 A A';
 p.harmony(1,'A D/A A D/A');p.harmony(5,HA);p.harmony(13,HB);p.harmony(21,'F#m C#m7 D A/C# Bm7 D/F# E7sus4 E7');p.harmony(29,HA);p.harmony(37,HB);p.harmony(45,'D/A A Dm6/A A A A');
 const A1='E5:2 C#5:1 | B4:2 E5:1 | C#5:1.5 B4:.5 A4:1 | F#4:3, | A4:1 C#5:1 E5:1 | D5:2 B4:1 | A4:1 B4:1 D5:1 | B4:3,'.replace('F#4:3,','A4:3,'),
       A2='E5:2 C#5:1 | B4:2 G#5:1 | F#5:1.5 E5:.5 C#5:1 | D5:2 F#5:1, | E5:1 C#5:1 A4:1 | B4:1 D5:1 G#4:1 | A4:3 | A4:2, r:1',
       B='C#5:2 F#5:1 | E5:2 G#5:1 | F#5:1.5 E5:.5 D5:1 | C#5:3, | D5:1 F#5:1 B5:1 | A5:2 F#5:1 | E5:1 A5:1 B5:1 | G#5:3,';
 p.arp(1,48,{lo:'A2',hi:'E5',v:.16,ring:2.5});p.line('harp',49,'A2:.5 E3:.5 A3:.5 C#4:.5 E4:.5 A4:.5 | C#5:1 E5:1 A5:1',{v:.14});
 p.pad('vln2:C#4:A4 vla:A3:F#4',1,4,{v:-.04});p.bass('cb',1,48,{v:-.02});p.line('cl',3,'r:1 E4:1 A4:1 | F#4:2, r:1',{v:.06});
 p.line('ob',5,A1,{v:.16});p.pad('vln1:A4:E5 vln2:E4:C#5 vla:C#4:F#4 vc:F#3:C#4',5,20,{v:-.1});p.line('ob',13,A2,{v:.14});p.line('cl',13,'C#5:2 A4:1 | G#4:2 B4:1 | A4:2 F#4:1 | F#4:2 A4:1, | C#5:1 A4:1 E4:1 | G#4:1 B4:1 E4:1 | C#4:3 | E4:2, r:1',{v:.02});
 p.line('vln1',21,B,{v:.12});p.line('fl',25,B.split(' | ').slice(4).join(' | '),{v:.02});p.pad('vln2:C#4:A4 vla:A3:E4 vc:D3:A3',21,28,{v:0});p.line('cl',22,'r:1 E4:1 G#4:1 | A4:2 F#4:1 | E4:1 A4:1 C#5:1 | B4:3, | r:1 F#4:1 A4:1 | B4:2 A4:1 | B4:3,',{v:.04});
 p.line('fl',29,A1,{v:.2});p.line('vc',29,'A3:2 C#4:1 | B3:2 G#3:1 | A3:2 C#4:1 | D4:2 A3:1 | C#4:3 | B3:2 D4:1 | D4:2 B3:1 | G#3:2 B3:1,',{v:.1});p.pad('vln1:A4:E5 vln2:E4:C#5 vla:C#4:F#4',29,36,{v:-.08});
 p.line('vln1',37,A2,{v:.12});p.line('ob',37,A2,{v:.02});p.pad('vln2:E4:B4 vla:C#4:F#4 vc:F#3:C#4',37,44,{v:-.02});p.pad('hn:C#4:G#4 hn:A3:E4',37,44,{v:-.16});p.line('fl',40,'r:1 A5:1 F#5:1 | C#5:3 | r:1 B5:1 D5:1 | E5:3 | C#5:2, r:1',{v:0});
 p.line('cl',45,'A4:1 D5:1 F#5:1 | E5:3 | A4:1 D5:1 F5:1 | E5:2 C#5:1 | A4:3 | A4:2, r:1',{v:.14});p.pad('vln1:A4:E5 vln2:E4:B4 vla:C#4:F#4 vc:A3:D4',45,49,{v:-.02});p.pad('vln1:A4:E5 vln2:E4:B4 vla:C#4:F#4 vc:A3:D4',50,50,{v:-.04,gap:.85});p.bass('cb',49,49,{v:-.02});p.bass('cb',50,50,{gap:.85,v:-.04});
 return p}

/* XI. First light: C major at a walk, plucked strings and bells under a flute. The brightest of the three. */
function light(){const p=new Piece({name:'light',bars:48,tempo:[[1,80],[4.7,80],[5,86],[20.7,85],[21,82],[28.8,76],[29,86],[43,85],[45,80],[49,54]],
  dyn:[[1,.38],[4,.44],[5,.48],[13,.54],[20,.5],[21,.5],[26,.6],[28.9,.52],[29,.6],[37,.64],[43,.56],[45,.46],[49,.3]]});
 const HA='C G/B Am7 Em7 Fmaj7 C/E Dm7 G7sus4',HB='C G/B Am7 Em7 Fmaj7 C/E Dm7:2 G7:2 C';
 p.harmony(1,'C Fmaj7 C Fmaj7');p.harmony(5,HA);p.harmony(13,HB);p.harmony(21,'F G/F Em7 Am7 Dm7 Em7 Fmaj7 G7sus4:2 G7:2');p.harmony(29,HA);p.harmony(37,HB);p.harmony(45,'Fmaj7 C/E Fm6 C');
 const A1='E5:1 G5:1.5 E5:.5 D5:1 | D5:1 B4:1 G4:2, | C5:1 E5:1.5 D5:.5 C5:1 | B4:3, r:1 | A4:1 C5:1 E5:1.5 D5:.5 | E5:1 C5:1 G4:2, | F4:1 A4:1 D5:1 C5:1 | C5:2 D5:2,',
       A2='E5:1 G5:1.5 E5:.5 D5:1 | D5:1 B4:1 G4:2, | C5:1 E5:1.5 D5:.5 C5:1 | B4:3, r:1 | A4:1 C5:1 F5:1.5 E5:.5 | E5:1 G5:1 C5:2, | D5:1 F5:1 D5:1 B4:1 | C5:3, r:1',
       B='A4:2 C5:1 F5:1 | D5:3 B4:1 | G4:1 B4:1 E5:2 | C5:3, r:1 | D5:1 F5:1 A5:2 | G5:2 E5:1 B4:1 | C5:1 E5:1 A5:1 G5:1 | F5:2 D5:2,';
 const pz=[[0,.5],[1,.5],[2,.5],[3,.5]],off=[[.5,.4],[1.5,.4],[2.5,.4],[3.5,.4]];
 p.arp(1,47,{lo:'C3',hi:'G5',v:.12,ring:2});p.line('harp',48,'C3:.5 G3:.5 C4:.5 E4:.5 G4:.5 C5:1.5',{v:.14});
 p.line('glk',1,'r:2 G6:1 E6:1 | r:4 | r:2 G6:1 C7:1 | A6:2, r:2',{v:.02});p.pad('vln2:C4:A4 vla:G3:E4',1,4,{v:-.06});p.bass('cb',1,4,{v:-.04});
 p.line('fl',5,A1,{v:.2});p.pad('vln2:C4:G4 vla:G3:D4',5,12,{art:'pizz',pat:off,v:.02});p.bass('vc',5,20,{pat:[[0,1],[2,1,'5']],v:.08});p.bass('cb',5,20,{pat:[[0,1.8]],art:'sus',v:-.06});p.pad('vln1:G4:D5 vla:E4:B4',5,12,{v:-.16});
 p.line('cl',13,A2,{v:.16});p.line('fl',14,'r:2 B5:1 G5:1 | E5:3, r:1 | r:2 G5:1 B5:1 | A5:3, r:1 | r:2 E5:1 G5:1 | A5:2 F5:2 | E5:3,',{v:.04});p.pad('vln2:C4:G4 vla:G3:D4',13,20,{art:'pizz',pat:off,v:.02});p.pad('vln1:G4:D5 vla:E4:B4',13,20,{v:-.14});p.line('glk',20,'r:1 G6:1 C7:1, r:1',{v:0});
 p.line('ob',21,B,{v:.14});p.line('vln1',25,B.split(' | ').slice(4).join(' | '),{v:.04});p.pad('vln2:C4:A4 vla:A3:E4 vc:D3:B3',21,28,{v:-.02});p.bass('cb',21,28,{v:0});p.line('cl',22,'r:2 G4:1 B4:1 | B4:2 G4:2 | E4:3, r:1 | F4:2 A4:2 | B4:2 G4:2 | A4:2 C5:2 | C5:2 B4:2,',{v:.02});p.pad('hn:C4:G4 hn:A3:E4',25,28,{v:-.18});
 p.line('vln1',29,A1,{v:.08});p.line('fl',29,A1,{v:.02});p.line('vln1',37,A2,{v:.08});p.line('fl',37,A2,{v:.02});p.line('vc',29,'C4:2 G3:2 | B3:3 D4:1 | C4:2 A3:2 | G3:3 B3:1 | A3:2 C4:2 | G3:3 C4:1 | A3:2 F3:2 | G3:2 C4:2 | C4:2 G3:2 | B3:3 D4:1 | C4:2 A3:2 | G3:3 B3:1 | A3:2 C4:2 | G3:2 E3:2 | F3:2 G3:2 | C4:3,',{v:.06});
 p.pad('vln2:E4:B4 vla:C4:G4',29,44,{v:-.06});p.pad('vln2:C4:G4 vla:G3:D4',29,44,{art:'pizz',pat:pz,v:-.04});p.bass('cb',29,44,{pat:[[0,3.6]],art:'sus',v:0});p.pad('cl:G4:D5 bn:G3:D4',29,44,{v:-.12});p.line('glk',36,'r:2 C7:1 D7:1 | E7:2, r:2',{v:-.02});p.line('glk',44,'r:1 G6:1 C7:1, r:1',{v:0});
 p.line('fl',45,'r:1 A4:1 C5:1 E5:1 | G5:3, r:1 | r:1 Ab4:1 C5:1 F5:1 | E5:3,',{v:.14});p.pad('vln1:G4:E5 vln2:E4:C5 vla:C4:G4 vc:G3:D4',45,47,{v:-.02});p.pad('vln1:G4:E5 vln2:E4:C5 vla:C4:G4 vc:G3:D4',48,48,{v:-.04,gap:.85});p.bass('cb',45,47,{v:0});p.bass('cb',48,48,{gap:.85});
 return p}
module.exports={harbour,lamp,light};
