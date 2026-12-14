const K=512,W=3,$=15,q=32767,P=(e,a,r)=>Number.isSafeInteger(e)&&e>=a&&e<=r;function V(e,a={}){if(e===void 0||e==="center")return null;if(e!=="surface"||!a||typeof a!="object"||Array.isArray(a)||Object.keys(a).some(s=>!["region","layers","maxSplats","maxPixels"].includes(s)))throw new TypeError("Splat order needs center or surface with optional surface-order settings");const{region:r=[0,0,1,1],layers:l=4,maxSplats:o=8192,maxPixels:i=98304}=a;if(!Array.isArray(r)||r.length!==4||!Array.from(r).every(s=>Number.isFinite(s)&&s>=0&&s<=1)||!r[2]||!r[3]||r[0]+r[2]>1||r[1]+r[3]>1||!P(l,2,8)||!P(o,2,32767)||!P(i,1,524288))throw new RangeError("Surface order needs a normalized region, 2–8 layers and bounded splat and pixel budgets");return{region:r,layers:l,maxSplats:o,maxPixels:i}}function X(e,a,r){const[l,o,i,s]=e,u=Math.floor(a*l),_=Math.ceil(a*(l+i)),n=r-Math.ceil(r*(o+s)),p=r-Math.floor(r*o);return[u,n,_-u,p-n]}function H(e){const a=e.renderMetadata?.normals,r=e.surfaceData,l=e.pix,o=e.gaussianHarmonics?.normals,i=new Float32Array(e.count*4);let s=!1;for(let u=0;u<e.count;u++){const _=u*3,n=u*8,p=u*4;let c=a?.[_]??0,t=a?.[_+1]??0,f=a?.[_+2]??0;l?.[n]&&(c=l[n+3],t=l[n+4],f=l[n+5]),!c&&!t&&!f&&r?.[n]&&(c=r[n+1],t=r[n+2],f=r[n+3]),!(!c&&!t&&!f&&o&&(c=o[_]/127,t=o[_+1]/127,f=o[_+2]/127,c*c+t*t+f*f<.0225))&&Number.isFinite(c)&&Number.isFinite(t)&&Number.isFinite(f)&&(c||t||f)&&(i[p]=c,i[p+1]=t,i[p+2]=f,s=!0)}if(!s)return null;for(const u of e.back??[])u>=0&&u<e.count&&(i[u*4+3]=1);return i}const Q=`
uniform bool u_surfacePeel;
uniform highp sampler2D u_surfaceRows;
flat out vec4 v_surfacePlane;
flat out vec2 v_surfaceAxial;
flat out uint v_surfaceRank;
void surfaceOrderVertex(int row, mat3 frame, mat3 view, mat3 cov, vec3 center, bool behind) {
  vec4 data = texelFetch(u_surfaceRows, ivec2(row % 512, row / 512), 0);
  vec3 normal = data.xyz;
  v_surfacePlane = vec4(0.0);
  if (dot(normal, normal) > 0.0 && abs(determinant(frame)) > 1e-8) {
    normal = normalize(view * transpose(inverse(frame)) * normal);
    v_surfacePlane = vec4(normal, dot(normal, center));
  }
  v_surfaceAxial = vec2(-center.z, 3.0 * sqrt(max(0.0, cov[0][0] + cov[1][1] + cov[2][2])));
  // Signed only here. A background row is behind every ordinary sample.
  if (data.w > 0.0 || behind) v_surfaceAxial.x = -v_surfaceAxial.x;
  v_surfaceRank = uint(gl_InstanceID) + 1u;
}`,N=`
uvec2 surfaceKey(vec4 rgba) {
  uvec4 bytes = uvec4(round(rgba * 255.0));
  return uvec2(bytes.r | (bytes.g << 8), bytes.b | (bytes.a << 8));
}
`,G=`
uniform bool u_surfacePeel, u_surfaceNext, u_surfaceOrtho;
uniform highp sampler2D u_surfacePrevious;
uniform vec4 u_surfaceProjection;
uniform vec3 u_surfaceLens;
uniform vec2 u_surfaceRange;
uniform float u_surfaceNear;
flat in vec4 v_surfacePlane;
flat in vec2 v_surfaceAxial;
flat in uint v_surfaceRank;
${N}
vec4 surfacePeelKey(out float axial) {
  axial = abs(v_surfaceAxial.x);
  vec2 pixel = (gl_FragCoord.xy - u_surfaceLens.xy * 0.5) / u_surfaceLens.z;
  vec3 origin = u_surfaceOrtho ? vec3(pixel, 0.0) : vec3(0.0);
  vec3 ray = u_surfaceOrtho ? vec3(0.0, 0.0, -1.0) : vec3(pixel, -1.0);
  float facing = dot(v_surfacePlane.xyz, ray);
  if (abs(facing) >= .025 * length(ray)) {
    float hit = (v_surfacePlane.w - dot(v_surfacePlane.xyz, origin)) / facing;
    if (hit > 0.0) axial += clamp(hit - axial, -v_surfaceAxial.y, v_surfaceAxial.y);
  }
  axial = max(u_surfaceNear, axial);
  float projected = dot(u_surfaceProjection.xy, vec2(axial, 1.0))
    / dot(u_surfaceProjection.zw, vec2(axial, 1.0));
  uint depth = v_surfaceAxial.x < 0.0 ? 65535u : uint(round(clamp(projected * .5 + .5, 0.0, 1.0) * 65534.0));
  uint rank = v_surfaceRank;
  if (u_surfaceNext) {
    uvec2 previous = surfaceKey(texelFetch(u_surfacePrevious, ivec2(gl_FragCoord.xy), 0));
    uint last = previous.y & 32767u;
    if (last == 0u || depth < previous.x || (depth == previous.x && rank >= last)) discard;
    // An inversion relative to the submitted order is the only reason to
    // replace center compositing. Store the marker in the spare rank bit.
    if (rank > last) rank |= 32768u;
  }
  gl_FragDepth = float(depth) / 65535.0;
  return vec4(depth & 255u, depth >> 8, rank & 255u, rank >> 8) / 255.0;
}
`,U=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_color, u_depth, u_key;
layout(location=0) out vec4 color;
layout(location=1) out vec4 depth;
layout(location=2) out vec4 inverted;
${N}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  uvec2 key = surfaceKey(texelFetch(u_key, p, 0));
  color = texelFetch(u_color, p, 0);
  depth = texelFetch(u_depth, p, 0);
  inverted = (key.y & 32768u) != 0u ? vec4(1.0) : vec4(0.0);
}`,I=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_centerColor, u_centerDepth, u_orderedColor, u_orderedDepth, u_inverted, u_overflow;
uniform bool u_checkOverflow;
uniform ivec4 u_region;
uniform vec4 u_background;
layout(location=0) out vec4 color;
layout(location=1) out vec4 depth;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  bool inBounds = all(greaterThanEqual(p, u_region.xy)) && all(lessThan(p, u_region.xy + u_region.zw));
  if (inBounds && texelFetch(u_inverted, p, 0).r > .5 &&
      (!u_checkOverflow || texelFetch(u_overflow, p, 0).a == 0.0 && texelFetch(u_overflow, p, 0).b == 0.0)) {
    vec4 c = texelFetch(u_orderedColor, p, 0), d = texelFetch(u_orderedDepth, p, 0);
    color = c + vec4(u_background.rgb, u_background.a) * (1.0 - c.a);
    depth = d + vec4(1.0, 0.0, 0.0, 1.0) * (1.0 - d.a);
  } else {
    color = texelFetch(u_centerColor, p, 0);
    depth = texelFetch(u_centerDepth, p, 0);
  }
}
`;function J(e,{target:a,table:r,maxSize:l,textureUnit:o,fullscreen:i,program:s}){e.activeTexture(e.TEXTURE0+3);const u=r(512,3,l),_=[];let n,p,c,t,f,R;const T=[0,0,0,0];function g(d){const h=[d.renderMetadata?.normals,d.pix,d.surfaceData,d.gaussianHarmonics?.normals,d.back,d.count];if(!n||h.some((x,F)=>x!==n[F])){const x=H(d);x&&u.upload(x),p=!!x,n=h}return p&&(u.bind(),u.bind(15)),p}function C(d,h,x,F,z,L){const{width:b,height:m}=d,{rect:A,layers:D,overflow:O}=F;e.activeTexture(e.TEXTURE0+1),c??=[a(3,{depth:!0}),a(3,{depth:!0})],t??=a(3),f??=s(U),R??=s(I);const w=_[z]??=a(2);for(const v of[...c,t,w])v.resize(b,m);const k=h.projection,M={u_surfacePeel:!0,u_surfaceRows:3,u_surfacePrevious:15,u_surfaceProjection:[-k[10],k[14],-k[11],k[15]],u_surfaceLens:[b,m,m/(2*h.tangent)],u_surfaceRange:h.depthRange,u_surfaceOrtho:h.ortho,u_surfaceNear:h.clipNear};let S;try{e.enable(e.SCISSOR_TEST),e.scissor(...A),e.bindFramebuffer(e.FRAMEBUFFER,t.framebuffer);for(let v=0;v<3;v++)e.clearBufferfv(e.COLOR,v,T);for(let v=0,j=D+Number(O);v<j;v++){const y=c[v&1],B=c[v&1^1];e.bindFramebuffer(e.FRAMEBUFFER,y.framebuffer),e.viewport(0,0,b,m),e.disable(e.BLEND),e.enable(e.DEPTH_TEST),e.depthMask(!0),e.depthFunc(e.LEQUAL);for(let E=0;E<3;E++)e.clearBufferfv(e.COLOR,E,T);if(e.clearBufferfv(e.DEPTH,0,[1]),u.bind(),o(15,B.textures[2]),L({...M,u_surfaceNext:v>0}),S=y.textures[2],v===D)break;e.disable(e.DEPTH_TEST),e.enable(e.BLEND),e.blendFunc(e.ONE_MINUS_DST_ALPHA,e.ONE),o(1,y.textures[0]),o(2,y.textures[1]),o(5,y.textures[2]),i(f,t.framebuffer,b,m,{u_color:1,u_depth:2,u_key:5})}}finally{e.disable(e.SCISSOR_TEST),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.depthMask(!0)}return o(1,d.textures[0]),o(2,d.textures[1]),o(5,t.textures[0]),o(6,t.textures[1]),o(9,t.textures[2]),o(13,S),i(R,w.framebuffer,b,m,{u_centerColor:1,u_centerDepth:2,u_orderedColor:5,u_orderedDepth:6,u_inverted:9,u_overflow:13,u_checkOverflow:O,u_region:A,u_background:x}),w}return{prepare:g,draw:C,uniforms:{u_surfaceRows:3,u_surfacePrevious:15}}}export{J as createSurfaceOrder,G as surfaceOrderFragment,X as surfaceOrderRegion,V as surfaceOrderSettings,Q as surfaceOrderVertex};
