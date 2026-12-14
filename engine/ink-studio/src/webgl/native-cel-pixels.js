const y=`#version 300 es
precision highp float;
layout(location=0) in vec3 a_pixel;
layout(location=1) in vec3 a_rgb;
uniform vec2 u_size;
flat out vec3 v_rgb;
flat out float v_depth;
void main() {
  vec2 uv = (a_pixel.xy + .5) / u_size;
  gl_Position = vec4(2.0 * uv.x - 1.0, 1.0 - 2.0 * uv.y, 0.0, 1.0);
  gl_PointSize = 1.0;
  v_depth = a_pixel.z;
  v_rgb = a_rgb;
}`,B=`#version 300 es
precision highp float;
uniform sampler2D u_ownerDepth;
uniform vec2 u_depthRange;
flat in vec3 v_rgb;
flat in float v_depth;
out vec4 color;
void main() {
  vec4 owner = texelFetch(u_ownerDepth, ivec2(gl_FragCoord.xy), 0);
  float z = dot(round(owner.rgb * 255.0), vec3(1.0, 256.0, 65536.0)) / 16777215.0;
  if (owner.a > .5 && v_depth > mix(u_depthRange.x, u_depthRange.y, z) + .0001) discard;
  color = vec4(v_rgb, 1.0);
}`;function T(e,i,R,h){const m=i.program(y,B),f=i.allocate("VertexArray"),u=i.allocate("Buffer");e.bindVertexArray(f),e.bindBuffer(e.ARRAY_BUFFER,u);for(let a=0;a<2;a++)e.enableVertexAttribArray(a),e.vertexAttribPointer(a,3,e.FLOAT,!1,24,a*12);return function(d,b,o,x,v,n,s=[]){const r=[],p=(t,D,A,E,_,F)=>r.push(t,D,A,E/255,_/255,F/255);h(d,b,o,p);for(const t of s)p(...t);if(!r.length)return;e.bindFramebuffer(e.FRAMEBUFFER,x),e.viewport(0,0,b,o),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.bindVertexArray(f),e.bindBuffer(e.ARRAY_BUFFER,u),e.bufferData(e.ARRAY_BUFFER,Float32Array.from(r),e.DYNAMIC_DRAW),R(3,v),e.useProgram(m.p),m.set({u_size:[b,o],u_ownerDepth:3,u_depthRange:n});const c=e.isEnabled(e.DITHER);e.disable(e.DITHER),e.drawArrays(e.POINTS,0,r.length/6),c&&e.enable(e.DITHER)}}function l(e,i,R,h){const f=i.allocate("Buffer"),u=i.allocate("VertexArray"),a=R(),d=i.program(`#version 300 es
precision highp float;
layout(location=0) in vec2 a_sample;
uniform vec2 u_size;
flat out vec2 v_sample;
void main(){
  ivec2 at=ivec2(gl_VertexID&255,gl_VertexID>>8);
  gl_Position=vec4((vec2(at)+.5)/u_size*2.-1.,0.,1.);
  gl_PointSize=1.;
  v_sample=a_sample;
}`,`#version 300 es
precision highp float;
uniform highp sampler2D u_depth;
flat in vec2 v_sample;
out vec4 packedDepth;
void main(){
  ivec2 at=ivec2(v_sample);
  packedDepth=texelFetch(u_depth,ivec2(at.x,textureSize(u_depth,0).y-1-at.y),0);
}`);return e.bindVertexArray(u),e.bindBuffer(e.ARRAY_BUFFER,f),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,8,0),function(o,x,v){const n=o.size;if(!n)return new Map;const s=Math.min(256,n),r=Math.ceil(n/256),p=new Float32Array(n*2),c=new Uint8Array(s*r*4);let t=0;for(const _ of o.values())p.set(_,t),t+=2;a.resize(s,r),e.bindFramebuffer(e.FRAMEBUFFER,a.framebuffer),e.viewport(0,0,s,r),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),e.bindVertexArray(u),e.bindBuffer(e.ARRAY_BUFFER,f),e.bufferData(e.ARRAY_BUFFER,p,e.STREAM_DRAW),h(3,x),e.useProgram(d.p),d.set({u_depth:3,u_size:[s,r]});const D=e.isEnabled(e.DITHER);e.disable(e.DITHER),e.drawArrays(e.POINTS,0,n),D&&e.enable(e.DITHER),e.readPixels(0,0,s,r,e.RGBA,e.UNSIGNED_BYTE,c);const A=new Map,E=(v[1]-v[0])/16777215;t=0;for(const _ of o.keys())c[t+3]&&A.set(_,v[0]+E*(c[t]+256*c[t+1]+65536*c[t+2])),t+=4;return A}}export{T as createNativeCelDraw,l as createNativeDepthProbe};
