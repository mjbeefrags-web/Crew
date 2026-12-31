#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2D uPrev, uHole; uniform sampler2DArray uCloth, uTall; uniform vec2 uRes; uniform int uFrame;
uniform vec4 uG[24]; uniform vec4 uGk[24]; uniform int uN; // x,z,yaw,layer | hang dy, sway, -, -
uniform vec3 uEye, uAim; uniform float uFov; uniform vec4 uArch; uniform float uShift; uniform float uMask; uniform float uWide;
out vec4 o;
uint seed; float rnd(){ seed=seed*747796405u+2891336453u; uint w=((seed>>((seed>>28u)+4u))^seed)*277803737u; w=(w>>22u)^w; return float(w)/4294967296.; }
const float PI=3.14159265; const float RY=1.93, RB=.95, RX=1.0, WALL=-3.7, AX=RX+RB,  AH=1.75;
// garments: 1320x1620 px at 0.80 m per 1200 px
const vec2 GS=vec2(.88,1.08); const float TOP=.0327; // hanger's top, from the picture's top (m)
vec2 rail(vec3 p){ // distance to the rail's line in plan, and along
  if(p.x<RX&&p.z>-RB) return vec2(abs(p.z),p.x);
  if(uArch.x>30.) return vec2(9.,0.);                     // the band: a straight length only
  if(p.z<-RB) return vec2(abs(p.x-AX),RX+RB*PI*.5-RB-p.z);
  vec2 q=p.xz-vec2(RX,-RB); return vec2(abs(length(q)-RB),RX+RB*atan(q.x,q.y)); }
float seg(vec3 p,vec3 a,vec3 b,float r){ vec3 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.))-r; }
float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
int mat;
float arch(vec2 p){ p.x=abs(p.x-uArch.x); return p.y<AH? p.x-uWide : length(p-vec2(0,AH))-uWide; }
float scene(vec3 p,bool fine){
  float d=p.y; mat=1;                                     // floor
  float a=arch(p.xy); float w=max(max(p.z-WALL,WALL-.42-p.z),-a);
  w=length(max(vec2(max(p.z-WALL,WALL-.42-p.z),-a)+.02,0.))+min(max(max(p.z-WALL,WALL-.42-p.z),-a)+.02,0.)-.02; // eased edge
  if(w<d){ d=w; mat=0; }
  vec2 r=rail(p); float bar=1e3;
  if(p.y>1.6){
    float tube=length(vec2(r.x,p.y-RY))-.0165;
    float beam=rbox(vec2(r.x,p.y-RY-.135),vec2(.021,.042),.004);
    beam=max(beam,-rbox(vec2(r.x,p.y-RY-.087),vec2(.0075,.02),.001));
    float k=.62, c=(floor(r.y/k)+.5)*k; float s=r.y-c;
    float post=max(length(vec2(r.x,s))-.0085,abs(p.y-RY-.058)-.06);             // rail held from the beam
    float col=max(length(vec2(r.x,s))-.021,abs(p.y-RY-.018)-.007);
    float k2=1.86, s2=r.y-(floor(r.y/k2)+.32)*k2; float rod=max(length(vec2(r.x,s2))-.011,RY+.15-p.y);
    float plate=max(rbox(vec2(r.x,s2),vec2(.034,.05),.008),abs(p.y-RY-.182)-.0045);
    bar=min(min(min(tube,beam),min(post,col)),min(rod,plate));
    if(bar<d){ d=bar; mat=2; }
    if(p.y<RY+.06) for(int i=0;i<uN;i++){ vec3 q=p-vec3(uG[i].x,RY,uG[i].y); if(dot(q.xz,q.xz)>.02) { d=min(d,max(length(q.xz)-.1,.02)); continue; }
      float c1=cos(uGk[i].w),s1=sin(uGk[i].w); q.xz=vec2(c1*q.x+s1*q.z,-s1*q.x+c1*q.z); // hook lies across the rail
      float R=.0205; vec2 h=vec2(q.x,q.y); float an=atan(h.x,h.y);
      float ring=(an>-1.9&&an<PI)? length(vec2(length(h)-R,q.z))-.0027 : 1e3;
      ring=min(ring,seg(q,vec3(-.0194,-.0066,0),vec3(-.0194,-.0066,0),.0034));
      ring=min(ring,seg(q,vec3(0,-R,0),vec3(0,-.09,0),.0027));
      if(ring<d){ d=ring; mat=3; } }
  }
  return d; }
vec3 nrm(vec3 p){ vec2 e=vec2(6e-4,0); return normalize(vec3(scene(p+e.xyy,true)-scene(p-e.xyy,true),scene(p+e.yxy,true)-scene(p-e.yxy,true),scene(p+e.yyx,true)-scene(p-e.yyx,true))); }
float tall(vec2 uv,float l){ return texture(uTall,vec3(uv,l)).r; }
float solid(vec2 uv,float l){ return texture(uCloth,vec3(uv,l)).a; }
bool garment(int i,vec3 ro,vec3 rd,inout float best,out vec3 n,out vec3 alb){
  float yaw=uG[i].z,l=uG[i].w; float c=cos(yaw),s=sin(yaw); vec3 base=vec3(uG[i].x,RY-uGk[i].x,uG[i].y);
  vec3 p=ro-base,q=vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z),d=vec3(c*rd.x-s*rd.z,rd.y,s*rd.x+c*rd.z);
  float sw=uGk[i].y; q.z-=0.; // box: x +-.44 about the hanger, y from +TOP down
  float hx=uGk[i].z; vec3 lo=vec3(-hx,TOP-GS.y,-.1),hi=vec3(GS.x-hx,TOP,.1); vec3 iv=1./d,t0=(lo-q)*iv,t1=(hi-q)*iv,a=min(t0,t1),b=max(t0,t1);
  float tn=max(max(a.x,a.y),max(a.z,0.)),tf=min(min(b.x,b.y),min(b.z,best)); if(tn>=tf) return false;
  const int N=56; float dt=(tf-tn)/float(N),t=tn+dt*rnd()*.9,last=tn;
  for(int k=0;k<N;k++,last=t,t+=dt){ if(t>tf) break; vec3 h=q+d*t; vec2 uv=vec2((h.x+hx)/GS.x,(TOP-h.y)/GS.y);
    float bend=sw*sin(uv.y*3.+uv.x*2.)*uv.y; float T=tall(uv,l);
    if(abs(h.z-bend)<T&&solid(uv,l)>.5){ float x0=last,x1=t; for(int m=0;m<9;m++){ float x=(x0+x1)*.5; vec3 g=q+d*x; vec2 u=vec2((g.x+hx)/GS.x,(TOP-g.y)/GS.y); float bb=sw*sin(u.y*3.+u.x*2.)*u.y; if(abs(g.z-bb)<tall(u,l)&&solid(u,l)>.5) x1=x; else x0=x; }
      h=q+d*x1; uv=vec2((h.x+hx)/GS.x,(TOP-h.y)/GS.y); bend=sw*sin(uv.y*3.+uv.x*2.)*uv.y; float side=sign(h.z-bend); vec2 e=vec2(1./330.,0);
      vec2 g=vec2(tall(uv+e.xy,l)-tall(uv-e.xy,l),tall(uv+e.yx,l)-tall(uv-e.yx,l))/(2.*e.x*GS); g=clamp(g,-3.,3.);
      vec3 m=normalize(vec3(-g.x,g.y,side)); if(dot(m,d)>0.) m=normalize(m-d*(dot(m,d)+.02));
      n=vec3(c*m.x+s*m.z,m.y,-s*m.x+c*m.z);
      float edge=smoothstep(.22,.85,1.-abs(m.z)); bool wood=uv.y<.128;
      alb=pow(textureLod(uCloth,vec3(uv,l),0.).rgb,vec3(2.2));
      if(!wood){ vec2 cc=vec2(.5,clamp(uv.y,.2,.85)); vec2 iu=uv+normalize(cc-uv)*.03; vec4 w4=textureLod(uCloth,vec3(iu,l),5.); vec3 far=pow(w4.rgb,vec3(2.2))*(.95+.1*fract(sin(dot(floor(vec2(h.y,h.z)*900.),vec2(12.9,78.2)))*43758.5));
        if(side<0.) alb=mix(pow(textureLod(uCloth,vec3(.16,.62,l),5.).rgb,vec3(2.2)),far,smoothstep(.05,.03,tall(uv,l))); else alb=mix(alb,far,edge); }
      best=x1; return true; } }
  return false; }
// night: a long soft lamp over the rail, out of frame, and the hole through the opening
const vec3 LC=vec3(-.4,3.75,WALL+.62), LU=vec3(4.6,0,0), LV=vec3(0,.05,.07); const vec3 LE=vec3(.88,.80,1.)*19.;
vec3 glow(vec2 q){ float a=atan(q.y,q.x); vec3 c=mix(vec3(1.,.10,.42),vec3(.42,.12,1.),.5+.5*sin(a*1.+.6)); c=mix(c,vec3(.05,.62,.85),smoothstep(.35,1.,sin(a*2.+2.2))*.75); return mix(c,vec3(1.,.42,.10),smoothstep(.55,1.,sin(a*3.-.4))*.6); }
vec3 sky(vec3 d){ return vec3(.030,.022,.050)*(.7+.5*max(d.y,0.))+vec3(.30,.28,.33)*smoothstep(.35,.95,d.z)*smoothstep(-.35,.25,d.y); }
struct Hit{ float t; int m; vec3 n; vec3 a; };
Hit trace(vec3 ro,vec3 rd,float far,bool shadow){
  Hit h; h.t=far; h.m=-1; h.n=vec3(0,1,0); h.a=vec3(0); vec3 n,a;
  for(int i=0;i<uN;i++) if(garment(i,ro,rd,h.t,n,a)){ h.m=4; h.n=n; h.a=a; if(shadow) return h; }
  float t=.0008; for(int k=0;k<320;k++){ vec3 p=ro+rd*t; float d=scene(p,false); if(d<.00035+t*5e-5){ h.t=t; h.m=mat; return h; } t+=d*.8; if(t>h.t||p.z<WALL-7.) break; }
  return h; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*ns(p); p=p*2.03+7.; a*=.5; } return s; }
vec3 cosine(vec3 n){ float u=rnd()*2.*PI,v=rnd()*2.-1.; float r=sqrt(1.-v*v); return normalize(n*1.0001+vec3(r*cos(u),r*sin(u),v)); }
void main(){
  seed=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uFrame)*26699u|1u; rnd();
  vec2 uv=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5-uRes*.5)/uRes.y; vec3 f=normalize(uAim-uEye),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);
  vec3 ro=uEye,rd=normalize(f+uFov*uv.x*r+(uFov*uv.y+uShift)*u); 
  float fd=length(uAim-uEye); vec3 fp=ro+rd*fd/dot(rd,f); float an=rnd()*6.2832,rr=sqrt(rnd())*.007; ro+=(r*cos(an)+u*sin(an))*rr; rd=normalize(fp-ro);
  vec3 L=vec3(0),T=vec3(1); if(uMask>.5){ Hit h=trace(ro,rd,40.,false); o=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0)+vec4(vec3(h.m<0&&rd.z<0.?0.:1.),1); return; } bool spec=true,dif=false;
  for(int b=0;b<5;b++){
    // the window itself, when a shiny thing looks at it
    if(spec&&b>0){ vec3 ln=normalize(cross(LU,LV)); float dn=dot(rd,ln); float t=dot(LC-ro,ln)/dn; if(t>0.){ vec3 q=ro+rd*t-LC; if(abs(dot(q,LU))/dot(LU,LU)<1.&&abs(q.y)/LV.y<1.) { if(!dif) L+=T*LE; break; } } }
    Hit h=trace(ro,rd,40.,false);
    if(h.m<0){
      if(rd.z<0.&&ro.z+rd.z*40.<WALL){ // out through the arch: space, and the hole
        vec3 p=ro+rd*((WALL-9.-ro.z)/rd.z); vec2 q=(p.xy-uArch.yz)/uArch.w; vec3 c=abs(q.x)<.5&&abs(q.y)<.5? pow(texture(uHole,q+.5).rgb,vec3(2.2)) : vec3(.0033,.0024,.006); float edge=smoothstep(.5,.3,max(abs(q.x),abs(q.y))); c=mix(vec3(.0045,.003,.010),c,edge);
        float st=step(.9965,hash(floor(p.xy*26.))); c+=st*.35*hash(floor(p.xy*26.)+3.)*step(.24,length(q)); L+=T*c*(b==0?0.:5.)*smoothstep(-17.,-5.,ro.z); }
      else L+=(ro.z<WALL?vec3(0):T*sky(rd))*(b==0?1.6:1.);
      break; }
    vec3 p=ro+rd*h.t,n=h.n; vec3 alb=h.a; bool metal=false; float rough=.2;
    if(h.m!=4){ n=nrm(p);
      if(h.m==0){ float a=fbm(p.xy*vec2(1.3,1.)+p.z),bb=fbm(p.xy*9.); alb=vec3(.105,.088,.128)*(.80+.34*a+.08*bb); n=normalize(n+.05*(vec3(fbm(p.xy*14.+3.),fbm(p.xy*14.+30.),.47)-.47)); }
      else if(h.m==1){ float a=fbm(p.xz*1.1),bb=fbm(p.xz*7.+4.); alb=vec3(.030,.025,.040)*(.8+.28*a+.12*bb);
        float fr=.10+.55*pow(1.-max(dot(-rd,n),0.),5.); if(rnd()<fr){ metal=true; rough=.10+.13*a; alb=vec3(1); } }
      else { if(h.m==2&&p.y>RY+.06&&p.y<RY+.112&&rail(p).x<.0085){ L+=T*vec3(1.,.90,.76)*(b==0?4.5:4.2); break; } metal=true; rough=h.m==3?.1:.17; alb=vec3(.60,.605,.615); if(h.m==2){ vec2 rl=rail(p); n=normalize(n+vec3(0,1,0)*(hash(vec2(floor(p.y*5200.),floor(rl.x*4000.)))-.5)*.16); } } }
    if(metal){ vec3 m=normalize(n+rough*rough*2.2*(cosine(n)-n*.6)); rd=reflect(rd,m); if(dot(rd,n)<=0.) rd=reflect(rd,n); T*=alb; ro=p+n*.0012; spec=true; continue; }
    ro=p+n*.0016;
    // cloth photographs already hold their folds: a little of the light is carried straight through
    vec3 lp=LC+LU*(rnd()*2.-1.)+LV*(rnd()*2.-1.),ld=lp-ro; float l2=dot(ld,ld),ll=sqrt(l2); ld/=ll; vec3 ln=normalize(cross(LU,LV)); float cl=abs(dot(ld,ln)),cs=dot(n,ld); if(h.m==4) alb*=.93; if(h.m==4) cs=(cs+.18)/1.18;
    if(cs>0.){ Hit s=trace(ro,ld,ll-.01,true); if(s.m<0) L+=T*alb*LE*cs*cl/l2*(4.*length(LU)*length(LV))/PI; }
    if(uArch.x<30.&&ro.z>WALL){ vec2 q=vec2(rnd()*2.-1.,rnd()*2.-1.); vec3 ap=vec3(uArch.x+q.x*uWide*.8,1.35+q.y*1.0,WALL-.45),ad=ap-ro; float a2=dot(ad,ad),al=sqrt(a2); ad/=al; float ca=dot(n,ad); if(ca>0.&&ad.z<0.){ Hit s=trace(ro,ad,al,true); if(s.m<0) L+=T*alb*glow(q)*26.*ca*(-ad.z)/a2*(4.*uWide*.8)/PI; } }
    T*=alb; dif=true; if(h.m==4) T*=1.02; rd=cosine(n); spec=false; if(b>2){ float k=max(T.r,max(T.g,T.b)); if(rnd()>k) break; T/=k; } }
  if(any(isnan(L))||any(isinf(L))) L=vec3(0); L=min(L,vec3(12.));
  o=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0)+vec4(L,1); }
