import*as F from"../surface-history.js";const k=F.default??globalThis[Symbol.for("ink-studio.surface-history")],H=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_current,u_currentOwner,u_currentDepth,u_previous,u_previousOwner,u_previousDepth;
uniform mat4 u_inverseView,u_oldView,u_oldProjection;
uniform vec2 u_depthRange,u_oldDepthRange,u_oldClip;
uniform vec4 u_camera; // tangent, aspect, orthographic, previous tangent
uniform float u_weight,u_tolerance;
uniform bool u_valid,u_hold;
layout(location=0) out vec4 color;
layout(location=1) out vec4 owner;
layout(location=2) out vec4 depth;
layout(location=3) out vec4 receipt;
bool validDepth(vec4 packed){
  float sum=packed.r+packed.g+packed.b;
  return packed.a>.5&&sum>0.&&sum<3.;
}
float unpackDepth(vec4 p,vec2 range){
  return mix(range.x,range.y,dot(round(p.rgb*255.),vec3(1,256,65536))/16777215.);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(u_current,0);
  color=texelFetch(u_current,p,0);
  owner=texelFetch(u_currentOwner,p,0);
  depth=texelFetch(u_currentDepth,p,0);
  receipt=u_hold?color:vec4(0,0,0,1);
  if(!u_valid)return;
  if(owner.a<.5||!validDepth(depth)){receipt.r=2./255.;return;}
  float z=unpackDepth(depth,u_depthRange);
  vec2 ndc=(vec2(p)+.5)/vec2(size)*2.-1.;
  vec3 local=vec3(ndc*u_camera.x*vec2(u_camera.y,1.)*(u_camera.z>.5?1.:z),-z);
  vec4 old=u_oldView*(u_inverseView*vec4(local,1.)), clip=u_oldProjection*old;
  float expected=-old.z;
  if(expected<u_oldClip.x||expected>u_oldClip.y||clip.w<=0.){receipt.r=3./255.;return;}
  ivec2 q=ivec2(floor((clip.xy/clip.w*.5+.5)*vec2(size)));
  if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,size))){receipt.r=3./255.;return;}
  vec4 priorOwner=texelFetch(u_previousOwner,q,0);
  if(priorOwner.a<.5||any(notEqual(round(priorOwner.rgb*255.),round(owner.rgb*255.)))){receipt.r=4./255.;return;}
  vec4 past=texelFetch(u_previousDepth,q,0);
  float units=2.*u_camera.w*(u_camera.z>.5?1.:expected)/float(size.y);
  if(!validDepth(past)||abs(unpackDepth(past,u_oldDepthRange)-expected)>max(.0001,u_tolerance*units)){
    receipt.r=5./255.;return;
  }
  vec4 prior=texelFetch(u_previous,q,0);
  color=u_hold?vec4(prior.rgb,color.a):mix(color,prior,u_weight);
  if(!u_hold)receipt.r=1./255.;
}`;function I(e,{target:m,program:R,textureUnit:a,fullscreen:z}){const y=[m(4),m(4)],E=R(H);let p,_=0,h,x=new WeakMap,l=1,b;return{clear(){p=void 0},labels(c){return(b!==c||l>12582912)&&(p=void 0,b=c,x=new WeakMap,l=c+1),t=>{const o=t.vertices.length/15,i=x.get(t);if(i?.triangles===o)return i.first;if(l+o>16777215)throw new RangeError("Surface history exceeds its 24-bit owner budget");const f=l;return x.set(t,{first:f,triangles:o}),l+=o,f}},resolve(c,t,o,i,f,{cut:T=!1,capture:O=!1,hold:g=!1}={}){const{w:r,h:u,camera:s}=o,d=k.resets(p,o,i,T),n=p?.camera??s,v=y[1-_],w=y[_];v.resize(r,u),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),a(1,c),a(2,t.textures[1]),a(3,t.textures[2]),a(5,d?c:w.textures[g?3:0]),a(6,d?t.textures[1]:w.textures[1]),a(7,d?t.textures[2]:w.textures[2]);const q=e.isEnabled(e.DITHER);if(e.disable(e.DITHER),z(E,v.framebuffer,r,u,{u_current:1,u_currentOwner:2,u_currentDepth:3,u_previous:5,u_previousOwner:6,u_previousDepth:7,u_inverseView:f,u_oldView:n.view,u_oldProjection:n.projection,u_depthRange:s.depthRange,u_oldDepthRange:n.depthRange,u_oldClip:[n.clipNear,n.clipFar],u_camera:[s.tangent,s.aspect,+s.ortho,n.tangent],u_valid:!d,u_hold:g,u_weight:i.weight,u_tolerance:i.depthPixels}),q&&e.enable(e.DITHER),p={...o,key:i.key},_=1-_,!O)return{texture:v.textures[0]};h?.length!==r*u*4&&(h=new Uint8Array(r*u*4)),e.readBuffer(e.COLOR_ATTACHMENT3),e.readPixels(0,0,r,u,e.RGBA,e.UNSIGNED_BYTE,h);const C=Uint8Array.from({length:r*u},(S,D)=>h[((u-1-Math.floor(D/r))*r+D%r)*4]);return{texture:v.textures[0],report:k.summary(C,r,u,d)}}}}export{I as createSurfaceHistory,k as surfaceHistory};
