const ce=`
uniform highp sampler2D u_eData,u_eCookies;
uniform highp sampler3D u_eShadow;
uniform int u_eCount,u_eFogCount,u_ePick,u_eCutoutCount;
uniform vec3 u_eShadowMin,u_eShadowSize;
uniform float u_eShadowStep,u_eAmbient;
uniform vec4 u_eSun;
uniform vec3 u_eSunColor;
vec4 eRow(int light,int row){return texelFetch(u_eData,ivec2(light*11+row,0),0);}
vec3 eLinear(vec3 s){return mix(s/12.92,pow((s+.055)/1.055,vec3(2.4)),step(vec3(.04045),s));}
vec3 eSRGB(vec3 s){s=max(s,vec3(0));return mix(s*12.92,1.055*pow(s,vec3(1.0/2.4))-.055,step(vec3(.0031308),s));}
float eShadow(vec3 p,vec3 toLight,float stop,float bias){
  if(u_eShadowStep<=0.0)return 1.0;
  float t=max(bias,u_eShadowStep*.12);
  for(int k=0;k<40;k++){
    if(t>=stop-bias)return 1.0;
    vec3 uv=((p+toLight*t-u_eShadowMin)/u_eShadowStep+.5)/u_eShadowSize;
    if(any(lessThan(uv,vec3(0)))||any(greaterThan(uv,vec3(1)))){t+=u_eShadowStep;continue;}
    float d=texture(u_eShadow,uv).r;
    if(d<max(.0015,u_eShadowStep*.025))return 0.0;
    t+=max(u_eShadowStep*.12,d*.8);
  }
  return 1.0;
}
vec4 eCutoutRow(int i,int row){return texelFetch(u_eData,ivec2(i*6+row,1),0);}
bool eShellSlab(inout vec2 time,float p,float d,float low,float high){
  if(abs(d)<=1e-8)return p>=low&&p<=high;
  float a=(low-p)/d,b=(high-p)/d;
  time=vec2(max(time.x,min(a,b)),min(time.y,max(a,b)));
  return time.x<=time.y;
}
bool eShellHit(vec3 p,vec3 dir,float stop,vec2 depth,vec4 region,vec4 map,float cutoff){
  vec2 time=vec2(1e-5,stop);
  if(!eShellSlab(time,p.x,dir.x,0.0,1.0)||!eShellSlab(time,p.y,dir.y,0.0,1.0)||
     !eShellSlab(time,p.z,dir.z,depth.x,depth.y)||time.x>=stop)return false;
  vec2 base=map.xy+p.xy*map.zw,speed=dir.xy*map.zw;
  ivec2 stride=ivec2(sign(speed)*step(vec2(1e-8),abs(speed)));
  vec2 grid=base+speed*time.x;
  ivec2 size=ivec2(region.zw),cell=clamp(ivec2(
    stride.x<0?ceil(grid.x)-1.0:floor(grid.x),stride.y<0?ceil(grid.y)-1.0:floor(grid.y)),ivec2(0),size-1);
  int count=size.x+size.y+1;
  for(int k=0;k<count;k++){
    ivec2 next=cell+stride;
    float tx=stride.x!=0&&next.x>=0&&next.x<size.x?(float(cell.x+int(stride.x>0))-base.x)/speed.x:1e30;
    float ty=stride.y!=0&&next.y>=0&&next.y<size.y?(float(cell.y+int(stride.y>0))-base.y)/speed.y:1e30;
    float tail=min(time.y,min(tx,ty));
    vec4 texel=round(255.0*texelFetch(u_eCookies,ivec2(region.xy)+cell,0));
    if(tail>=time.x&&texel.a>=cutoff){
      ivec3 bytes=ivec3(texel.rgb);
      int packed=bytes.r+256*bytes.g+65536*bytes.b;
      float back=mix(depth.x,depth.y,float(packed>>12)/4095.0);
      float front=mix(depth.x,depth.y,float(packed&4095)/4095.0);
      vec2 cellTime=vec2(time.x,tail);
      if(eShellSlab(cellTime,p.z,dir.z,back,front)&&cellTime.x<stop)return true;
    }
    if(tail>=time.y)break;
    if(tx<=ty)cell.x=next.x;
    if(ty<=tx)cell.y=next.y;
    time.x=max(time.x,tail);
  }
  return false;
}
float eCutoutShadow(vec3 p,vec3 sampleAt,float endBias){
  if(u_eCutoutCount==0)return 1.0;
  vec3 ray=sampleAt-p;float stop=length(ray);
  if(stop<=endBias+1e-5)return 1.0;
  vec3 dir=ray/stop;
  for(int i=0;i<16;i++){
    if(i>=u_eCutoutCount)break;
    vec4 at=eCutoutRow(i,0),n=eCutoutRow(i,1),u=eCutoutRow(i,2),v=eCutoutRow(i,3);
    vec3 offset=at.xyz-p;
    float facing=dot(dir,n.xyz),axial=dot(offset,n.xyz);
    vec4 region=eCutoutRow(i,4),mapping=eCutoutRow(i,5);
    if(v.w>.5){
      vec3 o=vec3(-dot(offset,u.xyz),-dot(offset,v.xyz),axial);
      vec3 d=vec3(dot(dir,u.xyz),dot(dir,v.xyz),-facing);
      if(eShellHit(o,d,stop-endBias,vec2(n.w,u.w),region,mapping,at.w))return 0.0;
      continue;
    }
    if(abs(facing)<=1e-8)continue;
    float hit=axial/facing;if(hit<=1e-5||hit>=stop-endBias)continue;
    vec3 local=dir*hit-offset;
    vec2 uv=vec2(dot(local,u.xyz),dot(local,v.xyz));
    if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))continue;
    ivec2 texel=ivec2(region.xy+clamp(floor(mapping.xy+uv*mapping.zw),vec2(0),region.zw-1.0));
    if(round(255.0*texelFetch(u_eCookies,texel,0).a)>=at.w)return 0.0;
  }
  return 1.0;
}
vec3 eCookie(int i,vec3 p){
  vec4 region=eRow(i,6);if(region.z<=0.0)return vec3(1);
  vec4 at=eRow(i,0),n=eRow(i,1),u=eRow(i,7),v=eRow(i,8),move=eRow(i,9);
  vec3 delta=at.xyz-p;float forward=-dot(delta,n.xyz);if(forward<=0.0)return vec3(0);
  vec2 uv=vec2(.5-dot(delta,u.xyz)/forward,.5-dot(delta,v.xyz)/forward);
  if(any(lessThan(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(1))))return vec3(0);
  uv=(uv-.5)*move.zw+.5+move.xy;if(v.w>.5)uv=fract(uv);
  if(any(lessThan(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(1))))return vec3(0);
  if(u.w<.5)return texelFetch(u_eCookies,ivec2(region.xy+floor(uv*region.zw)),0).rgb;
  vec2 q=uv*region.zw-.5,f=fract(q);ivec2 a=ivec2(floor(q)),lo=ivec2(region.xy),hi=ivec2(region.zw)-1;
  return mix(mix(texelFetch(u_eCookies,lo+clamp(a,ivec2(0),hi),0).rgb,texelFetch(u_eCookies,lo+clamp(a+ivec2(1,0),ivec2(0),hi),0).rgb,f.x),mix(texelFetch(u_eCookies,lo+clamp(a+ivec2(0,1),ivec2(0),hi),0).rgb,texelFetch(u_eCookies,lo+clamp(a+ivec2(1),ivec2(0),hi),0).rgb,f.x),f.y);
}
vec2 eDisk(vec2 a){if(a.x==0.0&&a.y==0.0)return vec2(0);bool wide=abs(a.x)>abs(a.y);float r=wide?a.x:a.y,angle=.78539816339*(wide?a.y/a.x:2.0-a.x/a.y);return r*vec2(cos(angle),sin(angle));}
vec3 eSurfaceLighting(vec3 p,vec3 normal,bool fog,vec3 viewRay,vec3 biasNormal,
  vec3 observer,float roughness,float sheen,out vec3 specular){
  vec3 sum=vec3(0);
  specular=vec3(0);
  float gloss=1.0-roughness;
  bool shiny=sheen>0.0&&gloss>0.0&&dot(normal,observer)>0.0;
  for(int i=0;i<32;i++){
    if(i>=u_eCount||(fog&&i>=u_eFogCount))break;if(u_ePick>0&&i!=u_ePick-1)continue;
    vec4 c=eRow(i,4),params=eRow(i,5);float power=fog?c.w:params.x;if(power<=0.0)continue;
    vec4 at=eRow(i,0),n=eRow(i,1),u=eRow(i,2),v=eRow(i,3);
    if(distance(p,at.xyz)>at.w+length(vec2(u.w,v.w)))continue;
    vec3 transmission=eCookie(i,p);if(max(transmission.r,max(transmission.g,transmission.b))<=0.0)continue;
    int type=int(n.w),grid=fog?1:int(params.y);float total=0.0,lit=0.0,shine=0.0;
    for(int j=0;j<64;j++){
      int count=type==2?grid:type>=3?1:grid*grid;if(j>=count)break;
      vec2 q=vec2(2.0*(float(j%grid)+.5)/float(grid)-1.0,2.0*(float(j/grid)+.5)/float(grid)-1.0);
      if(type==1)q=eDisk(q);if(type==2)q.y=0.0;
      vec3 sampleAt=at.xyz+(type<3?q.x*(type==2?max(0.0,u.w-v.w):u.w)*u.xyz+q.y*v.w*v.xyz:vec3(0));
      vec3 delta=sampleAt-p;float d=length(delta);if(d<=params.w||d>=at.w)continue;vec3 dir=delta/d;
      float facing=-dot(dir,n.xyz),receive=fog?1.0:max(0.0,dot(normal,dir));
      float angular=type>=3?1.0:type==2?1.0:max(0.0,params.z>=2.0?abs(facing):facing);
      if(type==3){float outer=u.w,inner=v.w;if(facing<outer)continue;float edge=inner==outer?1.0:clamp((facing-outer)/(inner-outer),0.0,1.0);angular*=edge*edge*(3.0-2.0*edge);}
      float amount=receive*angular*pow(1.0-d/at.w,2.0);total+=amount;
      bool shadows=mod(params.z,2.0)>.5&&(!fog||eRow(i,10).y>.5);
      vec3 origin=p+(fog?vec3(0):biasNormal*params.w);
      float visible=shadows?eShadow(origin,dir,d,params.w)*eCutoutShadow(origin,sampleAt,fog&&type>=3?0.0:params.w):1.0;
      lit+=amount*visible;
      if(shiny){
        vec3 h=dir+observer;
        h*=inversesqrt(max(dot(h,h),1e-16));
        shine+=amount*visible*sheen*gloss*pow(max(0.0,dot(normal,h)),4.0+96.0*gloss*gloss);
      }
    }
    float count=float(type==2?grid:type>=3?1:grid*grid),visibility=total>0.0?lit/total:0.0;
    float steps=eRow(i,10).x;
    if(steps>1.0){
      float resolved=total*floor(visibility*(steps-1.0)+.5)/(steps-1.0);
      shine*=resolved/max(lit,1e-8);
      lit=resolved;
    }
    if(shiny)specular+=c.rgb*transmission*(power*shine/max(count,1.0));
    sum+=(fog?eSRGB(c.rgb):c.rgb)*transmission*(power*lit/max(count,1.0));
  }
  return sum;
}
vec3 eLighting(vec3 p,vec3 normal,bool fog,vec3 viewRay,vec3 biasNormal){
  vec3 unused;
  return eSurfaceLighting(p,normal,fog,viewRay,biasNormal,vec3(0),1.0,0.0,unused);
}
vec3 eLighting(vec3 p,vec3 normal,bool fog,vec3 viewRay){return eLighting(p,normal,fog,viewRay,normal);}
vec3 ePaint(vec3 rgb,vec3 p,vec3 n){return eSRGB(min(vec3(1),eLinear(rgb)*(vec3(1)+eLighting(p,n,false,vec3(0)))));}
`,b=(e,x)=>e?.length===x.length&&x.every((q,C)=>q===e[C]),ze=[1,1,1];function We(e,x,{table:q,textureUnit:C},U,K){const z=K.KIT,H=K.AreaLights??z?.areaLights,fe=K.LightCookies??z?.lightCookies,ve=z?.shadowCutouts;if(!H||!fe)return{prepare:()=>null,compose:(i,o,S,M,d)=>d,fog:()=>{}};const Be=q(352,26,U),Ue=q(1024,28,U),he=x.texture();C(25,he),e.texImage2D(e.TEXTURE_2D,0,e.RGBA32F,1,1,0,e.RGBA,e.FLOAT,new Float32Array([1,1,1,0]));const Ie=x.texture(),$=x.allocate("Texture"),I=x.texture(),J=x.allocate("Framebuffer"),Q=x.allocate("VertexArray"),Z=x.allocate("Texture");let j,me=[];e.activeTexture(e.TEXTURE0+30),e.bindTexture(e.TEXTURE_2D_ARRAY,Z);for(const i of[e.TEXTURE_MIN_FILTER,e.TEXTURE_MAG_FILTER])e.texParameteri(e.TEXTURE_2D_ARRAY,i,e.NEAREST);let ee,pe,de,te,le=[],W,xe=[],g,X,Re,ie,oe,Te,_e,ye,Ee,we=0;const ae=x.allocate("Texture"),Xe=x.allocate("Framebuffer");let V,be=[],ge,Se;e.activeTexture(e.TEXTURE0+25),e.bindTexture(e.TEXTURE_3D,ae);for(const i of[e.TEXTURE_MIN_FILTER,e.TEXTURE_MAG_FILTER])e.texParameteri(e.TEXTURE_3D,i,e.LINEAR);for(const i of[e.TEXTURE_WRAP_S,e.TEXTURE_WRAP_T,e.TEXTURE_WRAP_R])e.texParameteri(e.TEXTURE_3D,i,e.CLAMP_TO_EDGE);e.texImage3D(e.TEXTURE_3D,0,e.RGBA16F,1,1,1,0,e.RGBA,e.FLOAT,new Float32Array([.35,.35,.35,1]));const Fe=new WeakMap,re=new WeakMap;let Ne=1,Ae,Ce,Me,N=!1,ne,se;e.activeTexture(e.TEXTURE0+29),e.bindTexture(e.TEXTURE_3D,$);for(const i of[e.TEXTURE_MIN_FILTER,e.TEXTURE_MAG_FILTER])e.texParameteri(e.TEXTURE_3D,i,e.LINEAR);for(const i of[e.TEXTURE_WRAP_S,e.TEXTURE_WRAP_T,e.TEXTURE_WRAP_R])e.texParameteri(e.TEXTURE_3D,i,e.CLAMP_TO_EDGE);e.texImage3D(e.TEXTURE_3D,0,e.R16F,1,1,1,0,e.RED,e.FLOAT,new Float32Array([1e3]));function Pe(i,o,S,M=!1,d,k=[]){const p=H.prepare(o.areaLights===!0?i.areaLights:o.areaLights??i.areaLights,{time:S}),E=o.volumeLighting??i.volumeLighting,v=E?z.atmosphere.lighting(E,i.pal,{time:S}):null,P=[...v?.point?[v.point]:[],...v?.locals??[]],f=[...p.map(t=>({...t,type:t.shape==="rectangle"?0:t.shape==="disk"?1:2,surface:t.intensity,volume:o.volumeLocalLights===!1?0:t.volumeIntensity})),...P.filter(t=>t.intensity||t.surfaceIntensity).map(t=>({...t,type:t.direction?3:4,normal:t.direction??[0,0,1],half:[0,0],u:[1,0,0],v:[0,1,0],linearRGB:t.rgb.map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4),surface:t.surfaceIntensity??0,volume:o.volumeLocalLights===!1?0:t.intensity,sampleGrid:1,shadows:t.castsShadow,bias:.025,cookie:t.cookie?.projection}))];if(f.sort((t,n)=>+(n.volume>0)-+(t.volume>0)),f.length>32)throw new RangeError("Native emitter lighting supports up to 32 active shaped/volume lights");if(!f.length&&!E?.sun&&!i.atmosphere?.some(t=>t.lit))return null;if(!e.getExtension("EXT_color_buffer_float"))throw new Error("Native emitter lighting needs EXT_color_buffer_float");const m=f.some(t=>t.shadows)&&ve?ve.prepare(i,{time:S,interfaceTime:o.interfaceTime,enabled:o.cutoutShadows!==!1,shadowShells:o.shadowShells,surfaces:o.spriteSurfaces===!1?!1:i.spriteSurfaces,sprites:o.spriteAtlases===!0?i.spriteAtlases:o.spriteAtlases??i.spriteAtlases,atlasMode:o.spriteAtlasMode}):[],F=m.map(t=>t.image),a=[...new Set([...f.map(t=>t.cookie?.image).filter(Boolean),...F])],r=new Map;let R=0,u=0,_=0;const L=Math.min(U,1024);for(const t of a){if(t.width>L||t.height>U)throw new RangeError("Light cookie or cutout exceeds native atlas limits");if(R+t.width>L&&(R=0,u+=_,_=0),u+t.height>U)throw new RangeError("Light cookie and cutout atlas is full");r.set(t,[R,u,t.width,t.height]),R+=t.width,_=Math.max(_,t.height)}const O=Math.max(1,u+_);if(C(27,Ie),!b(W,a)){const t=new Uint8Array(L*O*4);for(const[n,[h,c]]of r)for(let s=0;s<n.height;s++){const D=((c+s)*L+h)*4;if(n.alpha)for(let y=0;y<n.width;y++){const T=s*n.width+y,w=D+y*4,l=n.shell?.data;l&&(t[w]=l[T*3],t[w+1]=l[T*3+1],t[w+2]=l[T*3+2]),t[w+3]=n.alpha[T]}else t.set(n.data.subarray(s*n.width*4,(s+1)*n.width*4),D)}e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,L,O,0,e.RGBA,e.UNSIGNED_BYTE,t),W=a}const B=f.some(t=>t.shadows)?H.staticSources(i,void 0,void 0,k):[];if(v?.shadow?.field){const t=i.radius??10,n={min:[-t,-t,-t],max:[t,t,t]};let h=Fe.get(v.shadow.field);h||(h={distance:v.shadow.field,bounds:n},Fe.set(v.shadow.field,h)),B.push(h)}(!b(xe,B)||Te!==(o.emitterShadowResolution??48)||_e!==o.emitterShadowRevision)&&(g=H.shadowField(B,{resolution:o.emitterShadowResolution??48}),xe=B,Te=o.emitterShadowResolution??48,_e=o.emitterShadowRevision,e.activeTexture(e.TEXTURE0+29),e.bindTexture(e.TEXTURE_3D,$),e.texImage3D(e.TEXTURE_3D,0,e.R16F,...g?.size??[1,1,1],0,e.RED,e.FLOAT,g?.data??new Float32Array([1e3]))),e.activeTexture(e.TEXTURE0+29),e.bindTexture(e.TEXTURE_3D,$);const Y=352*4,A=new Float32Array(Y*(m.length?2:1));f.forEach((t,n)=>{const h=n*44,c=t.cookie;A.set([...t.at,t.radius,...t.normal,t.type,...t.u,t.type===3?t.outerCos:t.half[0],...t.v,t.type===3?t.innerCos:t.half[1],...t.linearRGB??t.rgb,t.volume,t.surface,t.points?t.shape==="line"?t.points.length:Math.sqrt(t.points.length):1,(t.twoSided?2:0)+(t.shadows?1:0),t.bias??.025],h),c&&!re.has(c.image)&&re.set(c.image,Ne++),c&&(A.set(r.get(c.image),h+24),A.set([...c.u,+(c.image.filter==="linear"),...c.v,+!!c.wrap],h+28),A.set([...c.offset,...c.repeat],h+36)),A.set([t.shadowSteps??0,+(o.volumeLocalShadows!==!1),c?re.get(c.image):0,0],h+40)}),m.forEach(({origin:t,normal:n,u:h,v:c,image:s,mapping:D,cutoff:y,shellScale:T=1},w)=>{const{shell:l}=s;A.set([...t,y,...n,(l?.min??0)*T,...h,(l?.max??0)*T,...c,+!!l,...r.get(s),...D],Y+w*24)});const Le=A.subarray(Y,Y+m.length*24);(!b(ye,Le)||!b(Ee,F))&&(ye=Le,Ee=F,we++),Be.upload(A);const qe={u_eData:26,u_eCookies:27,u_eShadow:29,u_eCount:f.length,u_eCutoutCount:m.length,u_ePick:0,u_eFogCount:f.filter(t=>t.volume>0).length,u_eShadowMin:g?.min??[0,0,0],u_eShadowSize:g?.size??[1,1,1],u_eShadowStep:g?.step??0,u_eAmbient:v?.ambient??.35,u_eSun:[...v?.sun?.direction??[0,1,0],v?.sun?.intensity??0],u_eSunColor:v?.sun?.rgb??ze},ue=p.filter(t=>t.intensity&&(M?t.reflection:t.visible)&&(t.twoSided||!d||t.normal.reduce((n,h,c)=>n+h*(d.eye[c]-t.at[c]),0)>0)),ke=JSON.stringify(ue.map(t=>[t.at,t.normal,t.u,t.v,t.half,t.rgb,t.intensity,t.shape,t.cookie?.image&&a.indexOf(t.cookie.image)]));if(ke!==pe||de!==W){const n=Math.max(1,ue.length*64),h=new Uint8Array(n*64*4),c=[];ue.forEach((s,D)=>{for(let y=0;y<64;y++)for(let T=0;T<64;T++){const w=2*(T+.5)/64-1,l=1-2*(y+.5)/64;if(s.shape==="disk"?w*w+l*l>1:s.shape==="line"?Math.hypot(Math.max(0,Math.abs(w)*s.half[0]-Math.max(0,s.half[0]-s.half[1])),l*s.half[1])>s.half[1]:!1)continue;const He=s.cookie?fe.sample(s.cookie.image,(w+1)/2,(1-l)/2):ze,De=(y*n+D*64+T)*4;for(let G=0;G<3;G++)h[De+G]=Math.round(255*s.rgb[G]*Math.min(1,s.intensity)*He[G]);h[De+3]=255}for(const[y,T]of[[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]])c.push(...s.at.map((w,l)=>w+s.u[l]*(y*2-1)*s.half[0]+s.v[l]*(1-T*2)*s.half[1]),D*64+.5+y*63,.5+T*63)}),ee={width:n,height:64,pixels:h,vertices:Float32Array.from(c)},pe=ke,de=W}return{areas:p,count:f.length,shadow:g,cutoutRevision:we,active:!0,surface:f.some(t=>t.surface>0),uniforms:qe,areas:p,rows:A,world:i,frame:o,time:S,capture:M,display:ee?.vertices.length?ee:null}}function Oe(i,o,S){if(!i)return;const M=S.atmosphere===!1?[]:(o.atmosphere??[]).filter(a=>a.lit);if(!M.length)return;const d=[1/0,1/0,1/0],k=[-1/0,-1/0,-1/0],p=o.radius??10;for(const a of M){let r=a.min,R=a.max;!r&&a.type==="sphere"&&(r=a.at.map(u=>u-a.radius),R=a.at.map(u=>u+a.radius)),!r&&a.type==="shaft"&&(r=a.from.map((u,_)=>Math.min(u,a.to[_])-a.radius),R=a.from.map((u,_)=>Math.max(u,a.to[_])+a.radius)),r||(r=[-p,a.bottom??-p,-p],R=[p,a.top??p,p]);for(let u=0;u<3;u++)d[u]=Math.min(d[u],r[u]),k[u]=Math.max(k[u],R[u])}const E=S.emitterFogResolution??48;if(!Number.isSafeInteger(E)||E<8||E>128)throw new RangeError("Emitter fog resolution must be 8..128");const v=k.map((a,r)=>a-d[r]),P=Math.max(...v)/(E-1),f=v.map(a=>Math.max(2,Math.ceil(a/P-1e-9)+1));e.activeTexture(e.TEXTURE0+25),e.bindTexture(e.TEXTURE_3D,ae);const m=[...d,...v,E,i.shadow,i.cutoutRevision,...i.uniforms.u_eSun,...i.uniforms.u_eSunColor,i.uniforms.u_eAmbient],F=i.rows.subarray(0,i.uniforms.u_eFogCount*44);if(!b(ge,m)||!b(Se,F)){ge=m,Se=F.slice(),b(be,f)||(e.texImage3D(e.TEXTURE_3D,0,e.RGBA16F,...f,0,e.RGBA,e.FLOAT,null),be=f),V??=x.program(`#version 300 es
precision highp float;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}`,`#version 300 es
precision highp float;${ce}
uniform vec3 u_fogMin,u_fogExtent,u_fogSize;uniform int u_fogSlice;out vec4 color;void main(){vec3 p=u_fogMin+vec3(gl_FragCoord.xy-.5,float(u_fogSlice))/(u_fogSize-1.0)*u_fogExtent;vec3 light=vec3(u_eAmbient)+eLighting(p,vec3(0),true,vec3(0));if(u_eSun.w>0.0)light+=u_eSunColor*u_eSun.w*eShadow(p,u_eSun.xyz,20.0,.025);color=vec4(light,1);}`),e.bindFramebuffer(e.FRAMEBUFFER,Xe),e.drawBuffers([e.COLOR_ATTACHMENT0]),e.viewport(0,0,f[0],f[1]),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),e.disable(e.SCISSOR_TEST),e.useProgram(V.p),V.set({...i.uniforms,u_fogMin:d,u_fogExtent:v,u_fogSize:f}),e.bindVertexArray(Q);for(let a=0;a<f[2];a++)e.framebufferTextureLayer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,ae,0,a),V.set({u_fogSlice:a}),e.drawArrays(e.TRIANGLES,0,3);e.bindFramebuffer(e.FRAMEBUFFER,null)}Object.assign(i.uniforms,{u_eFogField:25,u_eFogMin:d,u_eFogExtent:v,u_eFogSize:f})}function Ge(i,o,S,M,d){if(!i?.surface||!o.count)return d;if(Ae!==o||Ce!==o.data||Me!==o.renderMetadata){X=null,Ce=o.data,N=!o.anim;for(let r=0;r<o.count&&N;r++)N=(Math.round(o.data[r*16+11])&15)===0;Ae=o,Me=o.renderMetadata}const k=N&&!o.anim&&X?.length===o.count*8&&i.frame.changedRows?.length===0,p=X?.length===o.count*8?X:new Float32Array(o.count*8);if(!k){const r=z.splatFrames.create(o,S,z.M);for(let R=0;R<o.count;R++){const u=R*8,_=R*16,L=r(R),O=L.normal,B=L.position();(Math.round(o.data[_+11])&15)!==0&&(N=!1),p.set([...B,o.data[_+3],...O??[0,0,0],o.data[_+7]],u),(Math.round(o.data[_+11])&352||!O)&&(p[u+3]=0)}}X=p;const E=!b(Re,p),v=d?M:null;if(!E&&b(ie,i.rows)&&(v===null?oe===null:b(oe,v))&&ne===g&&se===i.cutoutRevision)return C(21,I),!0;E&&(Ue.upload(p),Re=p.slice());const P=ie,f=E||ne!==g||se!==i.cutoutRevision;ie=i.rows.slice(),oe=v?.slice()??null,ne=g,se=i.cutoutRevision,d||C(21,he);const m=[512,Math.max(1,Math.ceil(o.count/512))],F=`#version 300 es
precision highp float;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}`;j??=x.program(F,`#version 300 es
precision highp float;${ce}
uniform highp sampler2D u_eReceivers;uniform int u_eReceiverCount;out vec4 color;void main(){ivec2 p=ivec2(gl_FragCoord.xy);int i=p.x+p.y*512;if(i>=u_eReceiverCount){color=vec4(0);return;}vec4 at=texelFetch(u_eReceivers,ivec2(p.x*2,p.y),0),n=texelFetch(u_eReceivers,ivec2(p.x*2+1,p.y),0);color=vec4(at.w>0.0?eLighting(at.xyz,normalize(n.xyz),false,vec3(0)):vec3(0),1);}`),te??=x.program(F,`#version 300 es
precision highp float;${ce}
uniform highp sampler2D u_eReceivers,u_eBase;uniform highp sampler2DArray u_eBaked;uniform bool u_eHasBase;uniform int u_eReceiverCount;out vec4 color;void main(){ivec2 p=ivec2(gl_FragCoord.xy);int i=p.x+p.y*512;if(i>=u_eReceiverCount){color=vec4(0);return;}vec4 n=texelFetch(u_eReceivers,ivec2(p.x*2+1,p.y),0),base=u_eHasBase?texelFetch(u_eBase,p,0):vec4(1,1,1,0);vec3 light=vec3(0);for(int j=0;j<32;j++){if(j>=u_eCount)break;light+=texelFetch(u_eBaked,ivec3(p,j),0).rgb;}vec3 rgb=vec3(mod(n.w,256.0),mod(floor(n.w/256.0),256.0),floor(n.w/65536.0))/255.0,lit=eSRGB(min(vec3(1),eLinear(rgb)*(vec3(1)+light)));color=vec4(lit/max(rgb,vec3(.00001))*(base.w>0.0?base.rgb:vec3(1)),1);}`);let a=f;if(e.activeTexture(e.TEXTURE0+30),e.bindTexture(e.TEXTURE_2D_ARRAY,Z),!b(me,[...m,i.count])){if(m[0]*m[1]*i.count>16777216)throw new RangeError("Emitter receiver lighting exceeds its texel budget");e.texImage3D(e.TEXTURE_2D_ARRAY,0,e.RGBA16F,...m,Math.max(1,i.count),0,e.RGBA,e.FLOAT,null),me=[...m,i.count],a=!0}e.bindFramebuffer(e.FRAMEBUFFER,J),e.drawBuffers([e.COLOR_ATTACHMENT0]),e.viewport(0,0,...m),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.disable(e.SCISSOR_TEST),e.colorMask(!0,!0,!0,!0),e.bindVertexArray(Q),e.useProgram(j.p),j.set({...i.uniforms,u_eReceivers:28,u_eReceiverCount:o.count});for(let r=0;r<i.count;r++)!a&&b(P?.subarray(r*44,r*44+44),i.rows.subarray(r*44,r*44+44))||(e.framebufferTextureLayer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,Z,0,r),j.set({u_ePick:r+1}),e.drawArrays(e.TRIANGLES,0,3));if(!b(le,m)){if(C(30,I),e.texImage2D(e.TEXTURE_2D,0,e.RGBA32F,...m,0,e.RGBA,e.FLOAT,null),e.bindFramebuffer(e.FRAMEBUFFER,J),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,I,0),e.drawBuffers([e.COLOR_ATTACHMENT0]),e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE)throw new Error("Emitter lighting target is incomplete");le=m}return e.bindFramebuffer(e.FRAMEBUFFER,J),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,I,0),e.viewport(0,0,...m),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.disable(e.SCISSOR_TEST),e.colorMask(!0,!0,!0,!0),e.useProgram(te.p),te.set({...i.uniforms,u_eReceivers:28,u_eBaked:30,u_eBase:21,u_eHasBase:+d,u_eReceiverCount:o.count}),e.bindVertexArray(Q),e.drawArrays(e.TRIANGLES,0,3),C(21,I),e.bindFramebuffer(e.FRAMEBUFFER,null),!0}return{prepare:Pe,compose:Ge,fog:Oe}}export{We as createLightEmitters,ce as emitterGLSL};
