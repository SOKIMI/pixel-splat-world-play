import{glassSurfaceOutputs as L}from"./hybrid-depth.js";import{gaussianHarmonicGLSL as M}from"./gaussian-harmonics.js";const B=new WeakMap,C=512,D=26,U=27,S={replace:1,silhouette:2,depth:3,normals:4},G=e=>Number.isInteger(e)&&e>=0&&e<=16777215,j=e=>[e>>16,e>>8&255,e&255].map(a=>a/255),F=(e,a)=>e?.length===a&&Array.from(e).every(Number.isFinite),H=e=>Array.isArray(e)&&e.length>=2&&e.length<=8192&&Array.from(e).every(a=>F(a,3));function Z(e,a){if(!e?.gaussianHarmonics||!Array.isArray(a)||!a.length||a.length>8)throw new TypeError("Gaussian part proxies need an imported live cloud and 1–8 parts");const{count:l,data:A}=e,y=new Float32Array(l),h=Array.from(a,(w,g)=>{const{mask:x,shape:f,mode:E="replace",color:p,light:v}=w??{},R=S[E];if(!Number.isInteger(R)||x?.count!==l||!x.indices?.length||!(Array.isArray(x.indices)||x.indices instanceof Uint32Array))throw new TypeError("A part proxy needs a nonempty painted mask and a valid mode");const r=new Set(x.indices);for(const o of x.indices){if(!Number.isInteger(o)||o<0||o>=l||y[o])throw new RangeError("Proxy masks must have unique, non-overlapping splat IDs");y[o]=R===1?-1:g+1+R*16}const n=x.indices[0];if(p!==void 0&&!G(p)||v!==void 0&&(!F(v.direction,3)||Math.hypot(...v.direction)<1e-6||!Number.isFinite(v.strength)||v.strength<0||v.strength>1))throw new TypeError("Proxy color or directional lighting is invalid");if(E==="normals"&&!v)throw new TypeError("A normals proxy needs a light");const s=v?[...v.direction,v.strength]:[0,1,0,0],t=f?.points;if(!H(t))throw new TypeError("A proxy needs finite XYZ points");const m=f.samples??t.map(()=>n);if(m.length!==t.length||Array.from(m).some(o=>!Number.isInteger(o)||o<0||o>=l||!r.has(o)))throw new RangeError("Each color sample must belong to its proxy mask");const u=[],_=o=>{const i=m[o],c=A[i*16+7];return[i,...p===void 0?[c&255,c>>8&255,c>>16].map(z=>z/255):j(p)]};let d,T=0;if(f.type==="mesh"){const{triangles:o,normals:i}=f;if(t.length<3||!(Array.isArray(o)||o instanceof Uint32Array||o instanceof Uint16Array)||!o.length||o.length%3||o.length>98304||Array.from(o).some(c=>!Number.isInteger(c)||c<0||c>=t.length)||i!=null&&(!Array.isArray(i)||i.length!==t.length||Array.from(i).some(c=>!F(c,3)||Math.hypot(...c)<1e-6)))throw new TypeError("A mesh proxy needs triangle indices and optional vertex normals");for(const c of o)u.push(...t[c],...i?.[c]??[0,0,0],..._(c));d=10}else if(f.type==="stroke"){const{radii:o}=f;if(T=f.minPixels??1,E==="normals"||v||!F(o,t.length)||Array.from(o).some(i=>i<=0)||!Number.isFinite(T)||T<0||T>16)throw new TypeError("A stroke proxy needs positive radii and a minimum width from 0 to 16 art pixels");for(let i=0;i<t.length-1;i++)u.push(...t[i],o[i],...t[i+1],o[i+1],..._(i),..._(i+1));d=16}else throw new TypeError("Use a mesh or stroke for a part proxy");return{vertices:Float32Array.from(u),size:d,stroke:f.type==="stroke",role:R,owner:n,minPixels:T,live:p===void 0,light:s}}),b=Object.freeze({count:l,parts:h.length});return B.set(b,{data:A,membership:y,entries:h,hasMetadata:h.some(w=>w.role!==1)}),b}function V(e,a){if(!a)return null;const l=B.get(a);if(l?.data!==e.data)throw new TypeError("Compile Gaussian part proxies for this imported world");return l}const q=`
uniform highp sampler2D u_gaussianProxyRows;
uniform int u_gaussianProxyCount;
flat out int v_gaussianProxy;
`,W=`
uniform highp sampler2DArray u_gaussianProxyLayers;
uniform vec2 u_proxyGrid;
uniform vec4 u_proxyLights[8];
uniform vec2 u_proxyDepthRange;
uniform mat4 u_proxyProjection;
flat in int v_gaussianProxy;
vec3 proxyNormal(vec2 encoded) {
  vec2 oct = (encoded*255.0-1.0)/127.0-1.0;
  vec3 n = vec3(oct, 1.0-abs(oct.x)-abs(oct.y));
  if (n.z < 0.0) n.xy = (1.0-abs(n.yx))*mix(vec2(-1),vec2(1),greaterThanEqual(n.xy,vec2(0)));
  return normalize(n);
}
float proxyLighting(vec3 n, vec4 light) {
  return mix(1.0, max(0.0, dot(n, normalize(light.xyz))), light.w);
}
`,k=`
uniform mat4 u_view, u_proj;
uniform vec3 u_eye;
uniform bool u_ortho, u_live;
uniform vec4 u_clip, u_plane;
uniform vec2 u_viewport;
uniform float u_minRadius;
`,$=`
vec3 proxyColor(vec3 pos, vec4 source) {
  #ifdef SH
  vec3 ray = u_ortho ? -vec3(u_view[0].z,u_view[1].z,u_view[2].z) : pos-u_eye;
  if (u_live) return gaussianRgb(int(source.x),ray);
  #endif
  return source.yzw;
}
`;function O(e,a,l,A){const y=a===void 0?"":`#define SH
`+M(a),h=e?`
layout(location=0) in vec4 a_start;
layout(location=1) in vec4 a_end;
layout(location=2) in vec4 a_colorA;
layout(location=3) in vec4 a_colorB;
flat out vec4 v_line, v_widthAndZ, v_axial;
flat out vec3 v_colorA,v_colorB,v_worldA,v_worldB;
`:`
layout(location=0) in vec3 a_position;
layout(location=1) in vec3 a_normal;
layout(location=2) in vec4 a_color;
out vec3 v_world,v_ink,v_normal;
out float v_z;
`,b=e?`
  vec3 a = a_start.xyz, b = a_end.xyz;
  vec4 av = u_view*vec4(a,1), bv = u_view*vec4(b,1);
  float da = -av.z-u_near, db = -bv.z-u_near;
  if (max(da,db) <= 0.0) { gl_Position=vec4(2,2,2,1); return; }
  float blendA = da < 0.0 ? da/(da-db) : 0.0;
  float blendB = db < 0.0 ? db/(db-da) : 0.0;
  vec4 ac = u_proj*mix(av,bv,blendA), bc = u_proj*mix(bv,av,blendB);
  vec2 ap = (ac.xy/ac.w*0.5+0.5)*u_viewport, bp = (bc.xy/bc.w*0.5+0.5)*u_viewport;
  float focal = u_proj[1][1]*u_viewport.y*0.5;
  vec2 rad = max(vec2(u_minRadius), focal*vec2(mix(a_start.w,a_end.w,blendA)/ac.w,
    mix(a_end.w,a_start.w,blendB)/bc.w));
  vec2 corner = vec2(gl_VertexID & 1,gl_VertexID >> 1);
  vec2 low = min(ap-rad.x,bp-rad.y), hi = max(ap+rad.x,bp+rad.y);
  gl_Position=vec4(mix(low,hi,corner)/u_viewport*2.0-1.0,0,1);
  v_line=vec4(ap,bp);
  v_widthAndZ=vec4(rad,ac.z/ac.w,bc.z/bc.w);
  v_axial=vec4(-mix(av,bv,blendA).z,-mix(bv,av,blendB).z,1.0/ac.w,1.0/bc.w);
  v_worldA=mix(a,b,blendA); v_worldB=mix(b,a,blendB);
  vec3 colorA=proxyColor(a,a_colorA), colorB=proxyColor(b,a_colorB);
  v_colorA=mix(colorA,colorB,blendA);v_colorB=mix(colorB,colorA,blendB);
`:`
  v_world=a_position; v_normal=a_normal; v_ink=proxyColor(a_position,a_color);
  vec4 view = u_view*vec4(a_position,1); v_z=-view.z;
  gl_Position=u_proj*view;
`,w=e?`
  vec2 axis=v_line.zw-v_line.xy, from=gl_FragCoord.xy-v_line.xy;
  float span=dot(axis,axis);
  float t=span<1e-8 ? float(v_widthAndZ.w<v_widthAndZ.z) : clamp(dot(from,axis)/span,0.0,1.0);
  if (length(from-axis*t)>mix(v_widthAndZ.x,v_widthAndZ.y,t)) discard;
  float w = t*v_axial.w/max(1e-8,mix(v_axial.z,v_axial.w,t));
  vec3 world=mix(v_worldA,v_worldB,w), ink=mix(v_colorA,v_colorB,w), normal=vec3(0,1,0);
  float z=mix(v_axial.x,v_axial.y,w);
  gl_FragDepth=mix(v_widthAndZ.z,v_widthAndZ.w,t)*0.5+0.5;
`:`
  vec3 world=v_world, ink=v_ink;
  vec3 normal=dot(v_normal,v_normal)>1e-8 ? normalize(v_normal) :
    normalize(cross(dFdx(v_world),dFdy(v_world)))*(gl_FrontFacing?1.0:-1.0);
  float z=v_z;
  gl_FragDepth=gl_FragCoord.z;
`;return[`#version 300 es
precision highp float;precision highp int;
${y}
${k}
${h}
uniform float u_near;
${$}
void main(){${b}}`,`#version 300 es
precision highp float;precision highp int;
${k}
${h.replace(/^layout.*\n/gm,"").replace(/\bout /g,"in ")}
uniform int u_pass, u_owner;
uniform vec4 u_range,u_light;
uniform vec3 u_fog;
layout(location=0) out vec4 color;
layout(location=1) out vec4 depth;
${l&&!A?"vec4 aux;":"layout(location=2) out vec4 aux;"}
${l?L(A):""}
vec4 encode(int value) {
  return vec4(value&255,(value>>8)&255,(value>>16)&255,255)/255.0;
}
void main(){
  ${w}
  vec4 point=vec4(world,1);
  if (dot(point,u_plane)<0.0 || dot(u_view*point,u_clip)<0.0 || gl_FragDepth<0.0 || gl_FragDepth>1.0) discard;
  float linear=clamp((z-u_range.x)/(u_range.y-u_range.x),0.0,1.0);
  depth=vec4(linear,0,0,1); aux=vec4(0,0,0,1);
  if (u_pass==4) {
    normal/=dot(abs(normal),vec3(1));
    vec2 oct=normal.xy;
    if (normal.z<0.0) oct=(1.0-abs(oct.yx))*mix(vec2(-1),vec2(1),greaterThanEqual(oct,vec2(0)));
    float d=round(linear*65535.0);
    color=vec4(round((oct*0.5+0.5)*254.0)+1.0,floor(d/256.0),mod(d,256.0))/255.0;
  } else if (u_pass==1) {
    color=encode(u_owner+1); aux=encode(int(round(linear*16777215.0)));
  } else if (u_pass==2) {
    color=vec4(1);
  } else if (u_pass==3) {
    color=vec4(0);
  } else {
    ink*=mix(1.0,max(0.0,dot(normal,normalize(u_light.xyz))),u_light.w);
    float haze=u_range.z<1.0?smoothstep(u_range.z,1.0,linear)*u_range.w:0.0;
    color=vec4(mix(ink,u_fog,haze),1);
    ${l?"splitOpaqueSurface(color,gl_FragDepth);":""}
  }
}`]}function Q(e,a,l,A){const y=l(C,D,A),h=new Map;let b,w,g,x,f,E,p=[];function v(r){if(b===r){y.bind();return}for(const{vao:n,buffer:s}of p)a.free(n),a.free(s);p=r.entries.map(n=>{const s=a.allocate("VertexArray"),t=a.allocate("Buffer");e.bindVertexArray(s),e.bindBuffer(e.ARRAY_BUFFER,t),e.bufferData(e.ARRAY_BUFFER,n.vertices,e.STATIC_DRAW);let m=0;for(const[u,_]of(n.stroke?[4,4,4,4]:[3,3,4]).entries())e.enableVertexAttribArray(u),e.vertexAttribPointer(u,_,e.FLOAT,!1,n.size*4,m*4),n.stroke&&e.vertexAttribDivisor(u,1),m+=_;return{...n,vao:s,buffer:t}}),e.bindVertexArray(null),e.bindBuffer(e.ARRAY_BUFFER,null),y.upload(r.membership),b=r,w={u_gaussianProxyRows:D,u_gaussianProxyLayers:U,u_gaussianProxyCount:r.membership.length,u_proxyLights:Float32Array.from([...r.entries.flatMap(n=>n.light),...Array(8-r.entries.length).fill([0,1,0,0]).flat()])}}function R(r,n,s){const t=n.gaussian?.u_gaussianCount&&r.live&&s===0?n.degree:void 0,m=s===0&&n.glassLayers,u=(r.stroke?8:0)+(t??-1)+(m?n.wet?32:16:0);h.has(u)||h.set(u,a.program(...O(r.stroke,t,m,n.wet)));const _=h.get(u),{camera:d,width:T,height:o,scale:i,range:c,fog:z,plane:N,clip:I}=n;e.useProgram(_.p),e.bindVertexArray(r.vao),_.set({...n.gaussian,u_view:d.view,u_proj:d.projection,u_eye:d.eye,u_ortho:d.ortho,u_live:r.live,u_viewport:[T,o],u_near:d.clipNear,u_minRadius:r.minPixels/Math.SQRT2*i,u_range:c,u_fog:z,u_glassBoundary:13,u_light:r.light,u_pass:s,u_owner:r.owner,u_plane:N,u_clip:I});const P=r.vertices.length/r.size;r.stroke?e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,P):e.drawArrays(e.TRIANGLES,0,P)}return{prepare(r,n){v(r);const{width:s,height:t,camera:m}=n;e.activeTexture(e.TEXTURE0+U),g?e.bindTexture(e.TEXTURE_2D_ARRAY,g):(g=a.allocate("Texture"),e.bindTexture(e.TEXTURE_2D_ARRAY,g),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MAG_FILTER,e.NEAREST));const u=r.hasMetadata?[s,t,p.length]:[1,1,1];if((!E||u.some((_,d)=>_!==E[d]))&&(e.texImage3D(e.TEXTURE_2D_ARRAY,0,e.RGBA8,...u,0,e.RGBA,e.UNSIGNED_BYTE,null),E=u),r.hasMetadata){x??=a.allocate("Framebuffer"),f??=a.allocate("Renderbuffer"),e.bindRenderbuffer(e.RENDERBUFFER,f),e.renderbufferStorage(e.RENDERBUFFER,e.DEPTH_COMPONENT16,s,t),e.bindFramebuffer(e.FRAMEBUFFER,x),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.RENDERBUFFER,f),e.viewport(0,0,s,t),e.disable(e.BLEND),e.enable(e.DEPTH_TEST),e.depthFunc(e.LEQUAL),e.depthMask(!0);for(const[_,d]of p.entries())d.role!==1&&(e.framebufferTextureLayer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,g,0,_),e.clearBufferfv(e.DEPTH,0,[1]),e.clearBufferfv(e.COLOR,0,[0,0,0,0]),R(d,n,4));e.disable(e.DEPTH_TEST)}return{...w,u_proxyDepthRange:m.depthRange,u_proxyProjection:m.projection}},draw(r,n){for(const s of p)s.role===1&&R(s,r,n)},get hasGeometry(){return p.some(r=>r.role===1)}}}export{Z as compileGaussianPartProxies,Q as createGaussianProxyRenderer,W as gaussianProxyFragment,V as gaussianProxyPlan,q as gaussianProxyVertex};
