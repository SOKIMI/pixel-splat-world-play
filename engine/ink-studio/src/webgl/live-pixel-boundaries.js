import{surfaceHistory as de}from"./surface-history.js";const he=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_native,u_depth,u_taps,u_tapDepth,u_past,u_pastDepth,u_rows,u_locks;
uniform mat4 u_inverseView,u_oldView,u_oldProjection;
uniform vec4 u_camera; // tangent, aspect, orthographic, old tangent
uniform vec2 u_depthRange,u_oldDepthRange,u_oldClip;
uniform ivec4 u_region;
uniform int u_count;
uniform bool u_history,u_hasLocks;
uniform float u_temporal,u_spatial,u_depthPixels,u_maxMotion;
layout(location=0) out vec4 owner;
layout(location=1) out vec4 decision;
layout(location=2) out vec4 depth;

int rowOf(vec4 id) { return int(dot(round(id.rgb*255.),vec3(1,256,65536)))-1; }
bool inGrid(ivec2 p,ivec2 size) { return all(greaterThanEqual(p,ivec2(0)))&&all(lessThan(p,size)); }
bool inRegion(ivec2 p) { return all(greaterThanEqual(p,u_region.xy))&&all(lessThan(p,u_region.xy+u_region.zw)); }
bool locked(ivec2 p) { return u_hasLocks && texelFetch(u_locks,p,0).r>.5; }
vec4 rowData(int row) {
  return row>=0&&row<u_count ? texelFetch(u_rows,ivec2(row&511,row>>9),0) : vec4(0);
}
int labelOf(int row,vec4 packed) {
  return row>=0 ? int(rowData(row).x) : packed.a>.5 ? -1 : 0;
}
float depthOf(vec4 packed,vec2 range) {
  return mix(range.x,range.y,dot(round(packed.rgb*255.),vec3(1,256,65536))/16777215.);
}
bool reproject(vec2 position,float z,vec3 move,ivec2 size,out ivec2 q,out float expected,out float tolerance) {
  vec2 ndc=position/vec2(size)*2.-1.;
  vec3 local=vec3(ndc*u_camera.x*vec2(u_camera.y,1.)*(u_camera.z>.5?1.:z),-z);
  vec4 old=u_oldView*(u_inverseView*vec4(local,1.)+vec4(move,0.));
  vec4 clip=u_oldProjection*old;
  expected=-old.z;
  if (clip.w<=0. || expected<u_oldClip.x || expected>u_oldClip.y) return false;
  vec2 previous=(clip.xy/clip.w*.5+.5)*vec2(size);
  q=ivec2(floor(previous));
  tolerance=max(.0001,u_depthPixels*2.*u_camera.w*(u_camera.z>.5?1.:expected)/float(size.y));
  return inGrid(q,size)&&inRegion(q)&&!locked(q)&&length(previous-position)<=u_maxMotion;
}

void main() {
  ivec2 p=ivec2(gl_FragCoord.xy), size=textureSize(u_native,0);
  owner=texelFetch(u_native,p,0); depth=texelFetch(u_depth,p,0);
  decision=vec4(0);
  if (!inRegion(p)) return;
  int center=labelOf(rowOf(owner),depth);
  decision.ba=vec2(max(0,center))/255.;
  if (locked(p)) return;
  int labels[4], rows[4], votes[4];
  vec4 ids[4], depths[4];
  bool selected=center>0, differs=false;
  for (int i=0;i<4;i++) {
    ivec2 tap=p*2+ivec2(i&1,i>>1);
    ids[i]=texelFetch(u_taps,tap,0); depths[i]=texelFetch(u_tapDepth,tap,0);
    rows[i]=rowOf(ids[i]); labels[i]=labelOf(rows[i],depths[i]);
    selected=selected||labels[i]>0; differs=differs||labels[i]!=center;
  }
  if (!selected||!differs) return;
  for (int i=0;i<4;i++) {
    votes[i]=0;
    for (int j=0;j<4;j++) if (labels[i]==labels[j]) votes[i]++;
  }

  // A 3:1 or 4:0 result is new evidence. In particular, a newly covered
  // pixel or a newly exposed gap can take effect without waiting for history.
  for (int i=0;i<4;i++) if (votes[i]>=3) {
    if (labels[i]!=center) {
      owner=ids[i]; depth=depths[i]; decision.rg=vec2(float(i+1),4.)/255.;
      decision.a=float(max(0,labels[i]))/255.;
    }
    return;
  }

  ivec4 neighbors=ivec4(999999);
  for (int i=0;i<4;i++) {
    ivec2 q=p+ivec2(i==0?-1:i==1?1:0,i==2?-1:i==3?1:0);
    if (inGrid(q,size)) neighbors[i]=labelOf(rowOf(texelFetch(u_native,q,0)),texelFetch(u_depth,q,0));
  }
  // The nearest visible patch provides one shared motion anchor for both
  // sides. Giving every tap its own history vote can find both old owners and
  // cancel the hold at exactly the edges that need it.
  int favored=-999999;
  if (u_history && u_temporal>0.) {
    int anchor=-1;
    for (int i=0;i<4;i++) if (rows[i]>=0&&depths[i].a>.5) {
      if (anchor<0||depthOf(depths[i],u_depthRange)<depthOf(depths[anchor],u_depthRange)) anchor=i;
    }
    ivec2 q;
    float expected,tolerance;
    vec2 position=vec2(p)+.5;
    if (anchor>=0 && reproject(position,depthOf(depths[anchor],u_depthRange),rowData(rows[anchor]).yzw,size,q,expected,tolerance)) {
      vec4 oldDepth=texelFetch(u_pastDepth,q,0);
      int old=labelOf(rowOf(texelFetch(u_past,q,0)),oldDepth);
      if (old==0 && oldDepth.a<.5) favored=0;
      else for (int i=0;i<4;i++) if (rows[i]>=0 && labels[i]==old && depths[i].a>.5 && oldDepth.a>.5) {
        ivec2 projected;
        if (reproject(position,depthOf(depths[i],u_depthRange),rowData(rows[i]).yzw,size,projected,expected,tolerance) &&
            all(equal(projected,q)) && abs(depthOf(oldDepth,u_oldDepthRange)-expected)<=tolerance) favored=old;
      }
    }
  }
  int best=0,fresh=0;
  float score=-1.,freshScore=-1.;
  for (int i=0;i<4;i++) {
    float adjacent=dot(vec4(equal(neighbors,ivec4(labels[i]))),vec4(1.));
    float base=float(votes[i])+u_spatial*adjacent+(labels[i]==center?.20:0.);
    if (base>freshScore) {freshScore=base;fresh=i;}
    float cost=base+(labels[i]==favored?u_temporal:0.);
    if (cost>score) {score=cost;best=i;}
  }
  if (labels[best]==center) { decision.g=1./255.; return; }
  owner=ids[best]; depth=depths[best];
  decision.rg=vec2(float(best+1),labels[best]!=labels[fresh] ? 3. : 2.)/255.;
  decision.a=float(max(0,labels[best]))/255.;
}
`,fe=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_decision,u_color,u_aux,u_tapColor,u_tapAux;
uniform bool u_high;
layout(location=0) out vec4 color;
layout(location=1) out vec4 aux;
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  ivec2 native=u_high?p/2:p;
  int tap=int(round(texelFetch(u_decision,native,0).r*255.))-1;
  if (tap<0) {
    color=texelFetch(u_color,p,0); aux=texelFetch(u_aux,p,0);
  } else {
    ivec2 q=native*2+ivec2(tap&1,tap>>1);
    color=texelFetch(u_tapColor,q,0); aux=texelFetch(u_tapAux,q,0);
  }
}
`;function _e(e,{api:Q,kit:T,target:p,table:W,program:B,textureUnit:s,fullscreen:M,maxSize:Z,resources:$}){const P=p(2),q=p(3),D=p(2);let g;const G=[p(3),p(3)],U=B(he),ee=B(fe),te=W(512,8,Z),oe=$.texture(),S=["untouched","ambiguous","spatial","temporal","decisive"];let d,F=0,z,E,O,C,I,R,h,_;function ie(n,u){return(C!==n.renderMetadata||I!==u.key||R!==n.count)&&(O=Q.memberships(n,u),z=new Float32Array(n.count*4),E=[new Float32Array(n.count*3),new Float32Array(n.count*3)],C=n.renderMetadata,I=u.key,R=n.count,d=void 0),O.selected.some(Boolean)}function ae(n,u,L,k,f,re,se,ce,{cut:ne,locks:N,capture:H,highColor:x}){const{w:t,h:o,camera:b}=k,m=de.resets(d,k,f,ne)??(d.output!==k.output?"view":null),v=m?b:d.camera,le=T.splatFrames.create(L,ce,T.M),j=1-F,A=E[j],ue=E[F],{data:V}=L;for(let i=0,c=0,l=0;i<R;i++,c+=4,l+=3){z[c]=O.groups[i];const y=i*16,a=Math.round(V[y+11])&15;if(a&&a!==1&&a!==4&&a!==7)A.set(le(i).position(),l);else for(let r=0;r<3;r++)A[l+r]=V[y+r];for(let r=0;r<3;r++)z[c+1+r]=m?0:ue[l+r]-A[l+r]}te.upload(z);const Y=!!N?.size;if(Y){_?.length!==t*o*4?_=new Uint8Array(t*o*4):_.fill(0);for(const[i,c]of N.values())_[((o-1-c)*t+i)*4]=255;s(10,oe),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,t,o,0,e.RGBA,e.UNSIGNED_BYTE,_)}else s(10,u.textures[0]);const w=G[j],K=m?u:G[F],X=x??P;w.resize(t,o),D.resize(t,o),x&&(g??=p(2),g.resize(t*2,o*2)),s(1,u.textures[0]),s(2,u.textures[2]),s(3,q.textures[0]),s(4,q.textures[2]),s(5,K.textures[0]),s(6,K.textures[2]),e.disable(e.BLEND),e.disable(e.DEPTH_TEST);const pe=e.isEnabled(e.DITHER);e.disable(e.DITHER),M(U,w.framebuffer,t,o,{u_native:1,u_depth:2,u_taps:3,u_tapDepth:4,u_past:5,u_pastDepth:6,u_rows:8,u_locks:10,u_hasLocks:Y,u_count:R,u_region:re,u_history:!m,u_inverseView:se,u_oldView:v.view,u_oldProjection:v.projection,u_camera:[b.tangent,b.aspect,+b.ortho,v.tangent],u_oldClip:[v.clipNear,v.clipFar],u_depthRange:b.depthRange,u_oldDepthRange:v.depthRange,u_temporal:f.temporal,u_spatial:f.spatial,u_depthPixels:f.depthPixels,u_maxMotion:f.maxMotion}),s(1,w.textures[1]),s(4,X.textures[0]),s(5,X.textures[1]);const J=(i,c,l)=>{s(2,c.textures[0]),s(3,c.textures[1]),M(ee,i.framebuffer,i.width,i.height,{u_decision:1,u_color:2,u_aux:3,u_tapColor:4,u_tapAux:5,u_high:l})};if(J(D,n,!1),x&&J(g,x,!0),pe&&e.enable(e.DITHER),d={...k,key:f.key},F=j,H){h?.length!==t*o*4&&(h=new Uint8Array(t*o*4)),e.bindFramebuffer(e.READ_FRAMEBUFFER,w.framebuffer),e.readBuffer(e.COLOR_ATTACHMENT1),e.readPixels(0,0,t,o,e.RGBA,e.UNSIGNED_BYTE,h);const i=Object.fromEntries(S.map(a=>[a,0])),c=new Uint8Array(t*o),l=new Uint8Array(t*o),y=new Uint8Array(t*o);for(let a=0;a<c.length;a++){const r=((o-1-Math.floor(a/t))*t+a%t)*4;i[S[c[a]=h[r+1]]]++,l[a]=h[r+2],y[a]=h[r+3]}H({w:t,h:o,reset:m,counts:i,mask:c,nativeFeature:l,resolvedFeature:y})}return{geometry:x?g:D,contours:D,owner:w}}return{sampleColor:P,sampleOwner:q,prepare:ie,resolve:ae,clear(){d=void 0}}}export{_e as createLivePixelBoundaries};
