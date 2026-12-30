// The stone buttons, drawn on the graphics card: 1 the shape of the block and its letters, 2 plain daylight on it,
// 3 a little glow, and film. All lengths are in CSS pixels, y down.
const NOISE = `
  float h1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
  vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
  float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fb(vec3 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vn(p); p=p*2.03+vec3(17.1,9.2,4.7); a*=.5; } return r/.97; }`;
/** r height, g inside the block, b depth of the letters, a how rough the break is. */
export const SHAPE = `#version 300 es
  precision highp float; out vec4 o; uniform vec2 S,B; uniform vec4 at; uniform float K,seed,dark,fine,ruby,deep,crack; uniform sampler2D T; ${NOISE}
  float facet(vec2 p,float s){ vec2 q=p/s,i=floor(q),f=fract(q); float d=9.; vec3 id=vec3(0); vec2 at=vec2(0);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec3 r=h3(i+g+seed); vec2 v=g+r.xy-f; float l=dot(v,v); if(l<d){d=l;id=r;at=v;} }
    return dot(at,(id.yz-.5)*2.)+ (id.x-.5)*.9; }
  void main(){
    // a dressed block: edges worked by hand and worn round, with a nick here and there. Only a struck one is broken stone
    float raw=crack>.5?1.:.2, r0=mix(4.5,0.,raw);
    vec2 p=gl_FragCoord.xy/K, c=S*.5, q=abs(p-c)-(B*.5-mix(1.2,2.6,raw)-r0);
    float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r0;
    float e=-d, wob=fb(vec3(p*.045,seed))-.5;
    float chip=smoothstep(.55,.76,fb(vec3(p*.034,seed+21.)))*mix(.3,1.,raw); float f=(facet(p,11.)*(.55+2.6*chip)+facet(p+31.,5.)*(.32+.8*chip)+facet(p+77.,2.2)*.12)*mix(.5,1.,raw);
    float band=clamp(3.1+wob*3.*raw+chip*6.,1.9,9.);
    float e2=e+f*smoothstep(band*1.7,0.,e)*1.05+wob*mix(.8,1.3,raw)+mix(.3,1.5,raw)-chip*1.7;
    // a small slab is sawn and polished: a narrow even bevel, hardly a nick
    if(fine>.5){ vec2 r=abs(p-c)-(B*.5-5.); e2=5.-length(max(r,0.))-min(max(r.x,r.y),0.)+wob*.35-.5*smoothstep(.62,.8,fb(vec3(p*.16,seed+9.))); band=ruby>.5?3.2:2.; }
    float t=clamp(e2/band,0.,1.), rough=(1.-smoothstep(.80,1.,t))*(fine>.5?.12:mix(.4,1.,raw));
    float h=fine>.5?(ruby>.5?-2.6*(1.-t):-1.7*pow(1.-t,1.5)):-mix(4.6,8.5,raw)*pow(1.-t,mix(1.7,1.35,raw));
    h+=rough*(facet(p+13.,3.4)*.34+(fb(vec3(p*.45,seed+3.))-.5)*.9);
    float face=1.-rough;
    h+=face*(vn(vec3(p*.016,seed+5.))-.5)*1.1;
    if(crack>.5){   // a blow has split two corners off
      vec2 a=vec2(S.x*.66,14.),d=normalize(vec2(S.x-14.,S.y*.52)-a); float u=dot(p-a,vec2(-d.y,d.x))+(fb(vec3(p*.05,seed+40.))-.5)*34.+facet(p,8.)*1.6; h-=4.2*exp(-abs(u)/.6)+1.1*smoothstep(.4,-.4,u);
      a=vec2(14.,S.y*.60); d=normalize(vec2(S.x*.30,S.y-14.)-a); u=dot(p-a,vec2(-d.y,d.x))+(fb(vec3(p*.05,seed+61.))-.5)*30.+facet(p+9.,7.)*1.4; h-=3.4*exp(-abs(u)/.45)+.8*smoothstep(-.4,.4,u); }
    vec2 tq=(p-at.xy)/at.zw; float s=all(greaterThan(tq,vec2(0)))&&all(lessThan(tq,vec2(1)))?texture(T,tq).r:0.; if(s>0.) s+=(vn(vec3(p*.8,seed+2.3))-.5)*.07;
    float cut=0.; if(s>0.){ float q=1.-min(s/(fine>.5?.6:1.35*deep),1.); cut=(fine>.5?1.25:dark>.5?1.7:2.15)*mix(1.,deep,.6)*sqrt(max(1.-q*q,0.)); }   // the round gouge: steep walls, a hollow floor
    h-=cut;
    o=vec4(h,smoothstep(-.35,.35,e2),cut,rough);
  }`;
export const LIGHT = `#version 300 es
  precision highp float; out vec4 o; uniform vec2 S,B; uniform float K,seed,dark,fine,ruby,vein; uniform vec3 L; uniform sampler2D H; ${NOISE}
  float ht(vec2 p){ return textureLod(H,p/S,0.).r; }
  vec3 nrm(vec2 p,float e,float l){ vec2 a=vec2(e,0); return normalize(vec3(textureLod(H,(p-a)/S,l).r-textureLod(H,(p+a)/S,l).r,textureLod(H,(p-a.yx)/S,l).r-textureLod(H,(p+a.yx)/S,l).r,2.*e)); }
  float line(vec3 q,vec2 dir,float gap,float warp,float w,out float id){ float u=dot(q.xy,dir)/gap+(fb(q*.013+seed)-.5)*warp+(fb(q*.05+seed+4.)-.5)*.26+q.z*.02;
    float k=floor(u+.5); id=h1(vec3(k,seed,dir.x*9.)); float x=(u-k)*gap; return smoothstep(.5,.36,abs(u-k))*exp(-abs(x)/(w*(.25+1.7*fb(q*.03+k*3.)))); }
  vec3 marble(vec3 q,float calm){ float a,b,c; float cloud=fb(q*vec3(.012,.02,.02)+seed+fb(q*.02)*1.3);
    float v1=line(q,normalize(vec2(.62,1.)),74.,2.6,3.4,a)*smoothstep(.12,.5,a), v2=line(q+40.,normalize(vec2(-.35,1.)),47.,3.2,.8,b)*smoothstep(.35,.8,b), v3=line(q-70.,normalize(vec2(1.,.55)),31.,3.6,.42,c)*smoothstep(.5,.9,c);
    float halo=line(q+vec3(2,3,0),normalize(vec2(.62,1.)),74.,2.6,15.,a)*smoothstep(.12,.5,a);
    v1*=calm; v2*=calm; v3*=calm; halo*=mix(1.,calm,.6); vec3 col;
    if(dark<.5){ col=mix(vec3(.80,.785,.755),vec3(.55,.55,.555),smoothstep(.36,.70,cloud)); col=mix(col,vec3(.52,.52,.53),halo*.62); col=mix(col,vec3(.27,.275,.29),min(v1*2.3*fb(q*.05+2.),.95)); col=mix(col,vec3(.25,.25,.26),v2*.7); col=mix(col,vec3(.47,.35,.20),v3*.6); }
    else { col=mix(vec3(.008,.009,.012),vec3(.022,.025,.032),smoothstep(.35,.75,cloud)); col=mix(col,vec3(.045,.05,.058),halo*.25); col=mix(col,vec3(.42,.42,.43),pow(v1,2.4)*(vein<.7?.26:.55)*smoothstep(.3,.65,fb(q*.05+2.))); col=mix(col,vec3(.55,.55,.55),v2*(vein<.7?.22:.5)); col=mix(col,vec3(.34,.25,.13),v3*.4); }
    return col; }
  vec3 env(vec3 r,float ro){   // open daylight: a pale sky above, brighter around the sun, the ground below
    vec3 c=mix(vec3(.10,.095,.085),mix(vec3(.62,.68,.74),vec3(.30,.44,.66),smoothstep(.1,.95,-r.y)),smoothstep(-.35,.25,-r.y+.1));
    float s=max(dot(r,normalize(vec3(-.55,-.62,.56))),0.); return c+vec3(1.,.96,.90)*(pow(s,mix(26.,5.,ro))*.75); }
  float ggx(vec3 n,vec3 l,vec3 v,float ro){ vec3 h=normalize(l+v); float a=ro*ro,nh=max(dot(n,h),0.),nl=max(dot(n,l),0.),nv=max(dot(n,v),.05); float d=nh*nh*(a*a-1.)+1.; float D=a*a/(3.1416*d*d),k=a*.5; return D*nl/(4.*mix(nl,1.,k)*mix(nv,1.,k))*(.04+.96*pow(1.-max(dot(h,v),0.),5.)); }
  void main(){
    vec2 p=gl_FragCoord.xy/K; vec4 g=textureLod(H,p/S,0.); if(g.g<.003){ o=vec4(0); return; }
    float z=g.r, cut=clamp(g.b/2.2,0.,1.), rough=g.a, px=1./K;
    vec3 n=nrm(p,px*1.2,0.), ns=nrm(p,1.6,log2(K)+.8), v=normalize(vec3(S.x*.5-p.x,-60.+S.y*.5-p.y,430.));
    float gr=max(rough,cut*.8); vec3 j=h3(floor(p*K*.5))-.5; n=normalize(n+vec3(j.xy,0)*((fine>.5?.004:.012)+.26*gr*mix(1.,.3,cut))*vec2(1).xyx);
    // how much of the lamp reaches this point past the edges around it
    vec2 ld=normalize(L.xy); float sl=L.z/length(L.xy), sh=1., jit=h3(gl_FragCoord.xy).x;
    for(int i=0;i<30;i++){ float t=(float(i)+jit)*.42+.25; float dz=ht(p+ld*t)-(z+sl*t); sh=min(sh,1.-smoothstep(-.10*t-.05,.13*t+.05,dz)); }
    float ao=0.; for(int i=0;i<14;i++){ float a=(float(i)+jit)*.4488; for(int k=1;k<=3;k++){ float r=float(k*k)*.62; ao+=clamp((ht(p+vec2(cos(a),sin(a))*r)-z)/r,0.,1.6)/float(k); } } ao=exp(-ao/14.*1.5);
    vec3 q=vec3(p*vein,z)+vec3(seed*37.,seed*11.,0.); vec3 al=marble(q,(fine>.5?.9:1.)-.8*smoothstep(.03,.45,textureLod(H,p/S,log2(K*7.)).b));
    float gem=0.; if(ruby>.5){ float cl=fb(q*.035+seed); al=mix(vec3(.045,.0006,.004),vec3(.12,.002,.010),cl)+vec3(.05,.004,.009)*pow(max(1.-abs(fb(q*vec3(.02,.05,.02)+9.)-.5)*9.,0.),2.);
      // planes inside the crystal, each throwing the light its own way
      float a=dot(p,vec2(.83,.56))/41.+seed*.31,b=dot(p,vec2(-.45,.89))/29.+seed*.17; float pl=.62+.38*h1(vec3(floor(a),7.,seed))+.34*h1(vec3(floor(b),3.,seed))+.25*smoothstep(.93,1.,fract(a))+.2*smoothstep(.94,1.,fract(b));
      vec2 w=(p-S*.5)/B; gem=(.10+.50*pow(clamp(.5-dot(w,normalize(L.xy))*.95,0.,1.),2.4))*(.7+.6*cl)*pl; }   // the light leaves a gem on its far side
    // a fresh break is paler and sugary, a cut holds the dust of years (pale on black stone)
    al=mix(al,dark<.5?al*1.04+.02:al*1.8+.018,rough*.8);
    bool gilt=dark<.5||ruby>.5; al=mix(al,gilt?mix(vec3(.075,.042,.014),vec3(.40,.225,.045),smoothstep(.12,.55,cut)):vec3(.80,.79,.75),smoothstep(.04,gilt?.22:.5,cut));
    float pool=1.05-.16*smoothstep(0.,1.,p.x/S.x);   // the sun reaches all of it, a shade less at the far end
    vec3 key=vec3(1.,.955,.885)*(dark<.5?2.35:2.9)*pool, sky=vec3(.50,.58,.70);
    float nl=dot(n,L), nls=dot(ns,L);
    vec3 dif=vec3(max(nl,0.))*sh;
    vec3 sss=clamp((nls+vec3(.36,.31,.26))/(1.+vec3(.36,.31,.26)),0.,1.)*mix(vec3(sh),vec3(1.),vec3(.34,.24,.17)); // light that wandered inside the stone
    dif=mix(dif,sss,dark<.5?.40*(1.-cut*.9):.10);
    vec3 inner=vec3(.30,.0015,.012)*(fine>.5?.62:1.)*gem*(1.-.6*smoothstep(.02,.35,textureLod(H,p/S,log2(K*6.)).b))*(1.-smoothstep(.04,.3,cut))*mix(1.,.55,ao<.6?1.:0.);
    vec3 col=al*(dif*key/3.1416*1.5+sky*(.5-.5*n.y)*.62*ao+vec3(.10,.09,.085)*ao);
    float ro=mix(.12+.10*fb(vec3(p*.05,seed)),.62,gr); vec3 r=reflect(-v,n); float fr=(ruby>.5?.085:.04)+.96*pow(1.-max(dot(n,v),0.),5.);
    col+=ggx(n,L,v,ro)*key*sh*1.25+env(r,ro)*fr*mix(1.,.25,gr)*ao*(dark<.5?1.7:.85);
    if(fine>.5) col+=(1.-gr)*(ruby>.5?vec3(.85,.60,.66):vec3(.62,.70,.82))*(dark<.5?.4:1.)*(.012+.075*smoothstep(1.05,.0,(p.y-14.)/B.y+.25*(p.x-14.)/B.x));   // the sky lying in the polish
    col+=inner; float lf=smoothstep(.16,.6,cut); if(gilt){ vec3 gd=ruby>.5?vec3(1.,.74,.32):vec3(1.,.64,.19); col+=lf*gd*(ruby>.5?vec3(.30,.27,.22)*(fine>.5?1.7:1.)*(.4+.6*ao):vec3(0.)); col+=lf*gd*(ggx(n,L,v,.36)*15.*key*sh+env(r,.30)*.34*ao+vec3(.10,.085,.06)*ao); } else col+=lf*vec3(.33,.32,.28)*(.45+.55*ao);
    vec3 cr=h3(floor(p*K*.62)+5.); float sp=pow(max(dot(normalize(vec3(cr.xy-.5,.55)),normalize(L+v)),0.),90.)*step(.86,cr.z); col+=sp*sh*key*(.02+.5*rough)*(dark<.5?.5:.35);
    o=vec4(col*g.g,g.g);
  }`;
export const FILM = `#version 300 es
  precision highp float; out vec4 o; uniform vec2 S,B; uniform float K,F,dark; uniform sampler2D C,H; ${NOISE}
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  void main(){ vec2 p=gl_FragCoord.xy/F; p.y=S.y-p.y; vec2 uv=p/S; vec4 c=vec4(0); float s=.25/F;
    for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2) c+=textureLod(C,(p+vec2(x,y)*s)/S,0.); c*=.25;
    vec3 b=vec3(0); float w=0.; for(int i=0;i<36;i++){ float a=float(i)*2.39996,r=sqrt(float(i)+.5)*1.25; float k=exp(-r*r/22.); b+=max(textureLod(C,(p+vec2(cos(a),sin(a))*r)/S,2.6).rgb-.95,0.)*k; w+=k; } b/=w;
    vec3 col=c.rgb; float al=c.a;
    col+=b*(dark>.5?.25:.5)*vec3(1.,.96,.90);
    col=aces(col*.80); float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(col*vec3(.985,.995,1.025),col*vec3(1.01,1.,.985),smoothstep(.12,.7,l)); col=mix(vec3(l),col,1.06);
    col=pow(max(col,0.),vec3(1./2.2)); col+=(h3(gl_FragCoord.xy).x-.5)/255.*2.5;
    float sh=0.; for(int i=0;i<28;i++){ float a=float(i)*2.39996,r=sqrt((float(i)+.5)/28.)*8.; sh+=textureLod(H,(p+vec2(-1.8,-4.2)+vec2(cos(a),sin(a))*r)/S,1.).g; } sh=sh/28.*.72;
    float ba=clamp(dot(b,vec3(.33))*.5,0.,.35)*(1.-al);
    o=vec4(col*al+vec3(1.,.96,.9)*ba,al+(1.-al)*max(sh,ba)); }`;
export const SCREEN = `#version 300 es
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,0,1); }`;
