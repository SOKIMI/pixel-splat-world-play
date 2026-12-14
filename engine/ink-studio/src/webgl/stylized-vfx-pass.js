const T=`#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec2 a_uv;

uniform mat4 u_view;
uniform mat4 u_proj;
uniform vec3 u_origin;
uniform vec3 u_scale;
uniform vec3 u_rot;      // (pitch, yaw, roll)
uniform float u_billboard; // 0 = 3D mesh, 1 = full camera billboard, 2 = ground-aligned flat quad
uniform vec3 u_camRight;
uniform vec3 u_camUp;
uniform vec3 u_camFwd;

out vec2 v_uv;
out float v_axial;
out vec3 v_local;

mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c,0,-s, 0,1,0, s,0,c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1,0,0, 0,c,s, 0,-s,c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c,s,0, -s,c,0, 0,0,1); }

void main() {
  v_uv = a_uv;
  v_local = a_pos;
  vec3 wpos;
  if (u_billboard > 0.5 && u_billboard < 1.5) {
    // Camera-facing 3D billboard quad with in-plane spin (u_rot.z)
    float c = cos(u_rot.z), s = sin(u_rot.z);
    vec2 p2 = vec2(a_pos.x * c - a_pos.y * s, a_pos.x * s + a_pos.y * c);
    wpos = u_origin + u_camRight * (p2.x * u_scale.x) + u_camUp * (p2.y * u_scale.y);
  } else {
    // True 3D oriented mesh (slash arc, air-cone, ground ring, dome, ground smoke ribbon)
    vec3 sp = a_pos * u_scale;
    mat3 R = rotY(u_rot.y) * rotX(u_rot.x) * rotZ(u_rot.z);
    wpos = u_origin + R * sp;
  }
  vec4 vpos = u_view * vec4(wpos, 1.0);
  v_axial = -vpos.z;
  gl_Position = u_proj * vpos;
}
`,L=`#version 300 es
precision highp float;

in vec2 v_uv;
in float v_axial;
in vec3 v_local;

uniform sampler2D u_sceneDepth;
uniform vec2 u_depthRange;
uniform float u_depthBias;
uniform float u_ignoreDepth;

uniform int u_mode;       // 0=smoke, 1=arc, 2=cone, 3=ring, 4=dome, 5=diamond(sakuga star), 6=cross(hit cross)
uniform float u_progress; // 0..1 normalized lifetime
uniform float u_seed;
uniform vec3 u_colA;      // Core / highlight color
uniform vec3 u_colB;      // Rim / secondary color
uniform vec3 u_colC;      // Accent / dark shadow / cross cut color
uniform float u_alpha;

out vec4 o_color;

// Crisp tileable value noise & 2-octave FBM for Unity-style hard-edge UV erosion
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  return 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.15 + vec2(17.3, 9.7));
}

void main() {
  // 1. Exact per-pixel Z-Buffer occlusion against Ink Studio splat depth buffer!
  if (u_ignoreDepth < 0.5) {
    ivec2 px = ivec2(gl_FragCoord.xy);
    float dNorm = texelFetch(u_sceneDepth, px, 0).r;
    if (dNorm > -0.2 && dNorm < 0.995) {
      float sceneAxial = mix(u_depthRange.x, u_depthRange.y, dNorm);
      if (v_axial > sceneAxial + u_depthBias) discard;
    }
  }

  float t = clamp(u_progress, 0.0, 1.0);
  vec3 col = u_colA;
  float alpha = u_alpha;

  if (u_mode == 0) {
    // MODE 0: Hard-edge Noise-Eroded Stylized Smoke Puff / Ground Smoke Wisp (@namutree_04)
    vec2 p = v_uv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float n = fbm(v_uv * 4.2 + vec2(u_seed * 3.7, u_seed * 1.9 - t * 1.6));
    float shape = (1.0 - r * r) * (0.58 + 0.65 * n);
    float cutoff = mix(0.14, 0.78, t * t * 0.85 + t * 0.15);
    if (shape < cutoff) discard;
    // Two-tone cel-shaded smoke: warm highlight top-left, crisp shadow rim!
    float lit = smoothstep(-0.35, 0.45, -p.y * 0.7 - p.x * 0.35 + (n - 0.5) * 0.45);
    float rim = step(cutoff + 0.13, shape);
    col = mix(u_colB, u_colA, step(0.45, lit) * rim);
    alpha *= step(0.01, shape - cutoff);
  } else if (u_mode == 1) {
    // MODE 1: 3D Curved Slash Arc Mesh (scrolling streak noise + dual-color cel gradient!)
    // v_uv.x = along arc (0..1), v_uv.y = inner-to-outer blade edge (0..1)
    float head = min(1.0, t * 2.15);
    float tail = max(0.0, (t - 0.22) * 1.45);
    if (v_uv.x > head || v_uv.x < tail) discard;
    float localArc = (v_uv.x - tail) / max(0.001, head - tail);
    float n = fbm(vec2(v_uv.x * 6.5 - t * 4.5 + u_seed, v_uv.y * 3.5));
    // Taper sharply at both leading tip and trailing tail
    float taper = sin(clamp(localArc, 0.0, 1.0) * 3.14159);
    float edgeMask = (1.0 - abs(v_uv.y * 2.0 - 1.0)) * (0.45 + 0.85 * taper);
    float erode = mix(0.16, 0.72, t * t);
    float val = edgeMask * (0.62 + 0.62 * n);
    if (val < erode) discard;
    // Outer leading rim is blazing core color (u_colA), inner body is accent (u_colB)
    float isCore = step(0.58, v_uv.y) * step(0.32, localArc) + step(erode + 0.36, val);
    col = mix(u_colB, u_colA, clamp(isCore, 0.0, 1.0));
  } else if (u_mode == 2) {
    // MODE 2: 3D Paraboloid Air-Cone Mesh (@namutree_04 Frame 6!)
    // v_uv.x = around cone (0..1), v_uv.y = tip (0) to tail (1)
    float n = fbm(vec2(v_uv.x * 7.0 + u_seed, v_uv.y * 4.5 - t * 6.0));
    float streak = vnoise(vec2(v_uv.x * 16.0 + u_seed * 2.0, v_uv.y * 2.0 - t * 7.5));
    float body = (1.0 - v_uv.y * 0.88) * (0.52 + 0.55 * n + 0.35 * streak);
    float cutoff = mix(0.24, 0.96, t * t * 0.75 + t * 0.25);
    if (body < cutoff) discard;
    // Tip blazes u_colA (white/gold), mid body u_colB (cyan/blue), trailing streaks u_colC (magenta/crimson)!
    if (v_uv.y < 0.28 + (1.0 - t) * 0.14) col = u_colA;
    else if (streak > 0.62 && v_uv.y > 0.36) col = u_colC;
    else col = u_colB;
  } else if (u_mode == 3) {
    // MODE 3: 3D Ground-Aligned Eroding Ring (@namutree_04 Frames 3-4 & 14-15!)
    vec2 p = v_uv * 2.0 - 1.0;
    float r = length(p);
    float ang = atan(p.y, p.x);
    float outerR = mix(0.22, 0.98, 1.0 - pow(1.0 - t, 2.3));
    float thick = mix(0.22, 0.055, t);
    float innerR = max(0.0, outerR - thick);
    if (r > outerR || r < innerR) discard;
    float n = fbm(vec2(ang * 2.6 + u_seed * 5.0, r * 5.5 - t * 3.0));
    // Crisp solid ring early, breaks into stylized arcs via noise erosion as it finishes!
    float breakThreshold = smoothstep(0.32, 0.98, t) * 0.78;
    if (n < breakThreshold) discard;
    float midBand = 1.0 - abs((r - (innerR + outerR) * 0.5) / max(0.001, thick * 0.5));
    col = mix(u_colB, u_colA, step(0.45, midBand));
  } else if (u_mode == 4) {
    // MODE 4: 3D Shockwave Dome (Q Ultimate hemisphere — crisp base/crown rim + organic eroded shell!)
    // v_uv.y = base (0) to crown (1)
    float n = fbm(vec2(v_uv.x * 6.0 + u_seed, v_uv.y * 3.2 - t * 4.2));
    float band = step(0.80, fract(v_uv.y * 2.4 - t * 3.6));
    float rimLine = step(0.84, v_uv.y) + step(v_uv.y, 0.14);
    float energy = (0.34 + 0.78 * n) * (1.0 - t * 0.72) + rimLine * 0.42;
    float cutoff = mix(0.46, 0.98, t * t * 0.8 + t * 0.2);
    if (energy < cutoff) discard;
    if (rimLine > 0.5 || band > 0.5) col = u_colA;
    else col = u_colB;
  } else if (u_mode == 5) {
    // MODE 5: Oversized Sakuga 4-Point Diamond Star (@namutree_04 Frames 2 & 3 — Q Ult Anticipation!)
    vec2 p = abs(v_uv * 2.0 - 1.0);
    // Razor-sharp hyper-concave star SDF: |x|^0.52 + |y|^0.52
    float star = pow(p.x + 1e-4, 0.52) + pow(p.y + 1e-4, 0.52);
    float rad = mix(0.95, 0.25, t * t);
    float rimW = 0.085;
    if (star > rad + rimW) discard;
    // Crisp 1-pixel accent rim (e.g. crimson around pitch-black star!)
    col = star > rad ? u_colB : u_colA;
  } else if (u_mode == 6) {
    // MODE 6: Organic Asymmetric Cartoon Hit-Burst Splash (5-7 jagged radial spikes, ZERO rigid '+' cross!)
    vec2 p = v_uv * 2.0 - 1.0;
    float r = length(p);
    float ang = atan(p.y, p.x);
    float n = vnoise(vec2(ang * 3.5 + u_seed * 7.0, r * 3.8));
    // Asymmetric multi-lobe anime impact splash (5 primary + 3 harmonic spikes, rotated randomly per hit)
    float spikes = 0.56 + 0.28 * sin(ang * 5.0 + u_seed * 6.28) + 0.16 * cos(ang * 3.0 - u_seed * 4.1);
    float outerR = mix(0.92, 0.34, t * t) * spikes * (0.78 + 0.34 * n);
    float coreR = mix(0.42, 0.10, t) * (0.85 + 0.25 * n);
    float erode = smoothstep(0.35, 0.96, t) * 0.72;
    if (r > outerR || (r > coreR && n < erode)) discard;
    if (r < coreR) {
      col = u_colA;
    } else if (r > outerR * 0.76) {
      col = u_colC;
    } else {
      col = u_colB;
    }
  }

  o_color = vec4(col, alpha);
}
`,I=`#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 v_uv;
void main() {
  vec2 p = P[gl_VertexID];
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`,N=`#version 300 es
precision highp float;
in vec2 v_uv;
uniform float u_strength; // 0..1
uniform vec3 u_tint;      // e.g. deep ink [0.04, 0.05, 0.08]
out vec4 o_color;
void main() {
  // Radial vignette bias: deeper dramatic ink toward screen edges, crisp clarity at center!
  float d = length((v_uv - 0.5) * vec2(1.4, 1.2));
  float a = clamp(u_strength * (0.62 + 0.38 * smoothstep(0.15, 0.95, d)), 0.0, 0.86);
  o_color = vec4(u_tint, a);
}
`;function U(){return{verts:new Float32Array([-1,-1,0,0,0,1,-1,0,1,0,1,1,0,1,1,-1,-1,0,0,0,1,1,0,1,1,-1,1,0,0,1]),count:6}}function V(){return{verts:new Float32Array([-1,0,-1,0,0,1,0,-1,1,0,1,0,1,1,1,-1,0,-1,0,0,1,0,1,1,1,-1,0,1,0,1]),count:6}}function g(o=24,n=Math.PI*1.35,h=.42,e=1){const m=[];for(let i=0;i<o;i++){const f=i/o,p=(i+1)/o,t=(f-.5)*n,a=(p-.5)*n,_=Math.sin(t),s=Math.cos(t),d=Math.sin(a),b=Math.cos(a),v=Math.sin((f-.5)*Math.PI)*.14,x=Math.sin((p-.5)*Math.PI)*.14,c=[_*h,v,s*h,f,0],u=[_*e,v,s*e,f,1],A=[d*h,x,b*h,p,0],R=[d*e,x,b*e,p,1];m.push(...c,...u,...R,...c,...R,...A)}return{verts:new Float32Array(m),count:o*6}}function S(o=32){return g(o,Math.PI*2,.52,1)}function z(o=20,n=8){const h=[],e=i=>Math.pow(i,.58),m=i=>1-i*2;for(let i=0;i<n;i++){const f=i/n,p=(i+1)/n,t=e(f),a=e(p),_=m(f),s=m(p);for(let d=0;d<o;d++){const b=d/o,v=(d+1)/o,x=b*Math.PI*2,c=v*Math.PI*2,u=Math.cos(x),A=Math.sin(x),R=Math.cos(c),y=Math.sin(c),D=[u*t,A*t,_,b,f],M=[u*a,A*a,s,b,p],w=[R*t,y*t,_,v,f],l=[R*a,y*a,s,v,p];h.push(...D,...M,...l,...D,...l,...w)}}return{verts:new Float32Array(h),count:o*n*6}}function O(o=24,n=10){const h=[];for(let e=0;e<n;e++){const m=e/n,i=(e+1)/n,f=m*Math.PI*.5,p=i*Math.PI*.5,t=Math.cos(f),a=Math.sin(f),_=Math.cos(p),s=Math.sin(p);for(let d=0;d<o;d++){const b=d/o,v=(d+1)/o,x=b*Math.PI*2,c=v*Math.PI*2,u=Math.cos(x),A=Math.sin(x),R=Math.cos(c),y=Math.sin(c),D=[u*t,a,A*t,b,m],M=[u*_,s,A*_,b,i],w=[R*t,a,y*t,v,m],l=[R*_,s,y*_,v,i];h.push(...D,...M,...l,...D,...l,...w)}}return{verts:new Float32Array(h),count:o*n*6}}function G(o,n,h){const e=n.program(T,L),m=n.program(I,N),i=e.p,f=m.p,p=n.allocate("VertexArray"),t=(c,u)=>c.u[u]??o.getUniformLocation(c.p,u),a={view:t(e,"u_view"),proj:t(e,"u_proj"),origin:t(e,"u_origin"),scale:t(e,"u_scale"),rot:t(e,"u_rot"),billboard:t(e,"u_billboard"),camRight:t(e,"u_camRight"),camUp:t(e,"u_camUp"),camFwd:t(e,"u_camFwd"),sceneDepth:t(e,"u_sceneDepth"),depthRange:t(e,"u_depthRange"),depthBias:t(e,"u_depthBias"),ignoreDepth:t(e,"u_ignoreDepth"),mode:t(e,"u_mode"),progress:t(e,"u_progress"),seed:t(e,"u_seed"),colA:t(e,"u_colA"),colB:t(e,"u_colB"),colC:t(e,"u_colC"),alpha:t(e,"u_alpha")},_={strength:t(m,"u_strength"),tint:t(m,"u_tint")};function s(c){const u=n.allocate("VertexArray"),A=n.allocate("Buffer");return o.bindVertexArray(u),o.bindBuffer(o.ARRAY_BUFFER,A),o.bufferData(o.ARRAY_BUFFER,c.verts,o.STATIC_DRAW),o.enableVertexAttribArray(0),o.vertexAttribPointer(0,3,o.FLOAT,!1,20,0),o.enableVertexAttribArray(1),o.vertexAttribPointer(1,2,o.FLOAT,!1,20,12),o.bindVertexArray(null),{vao:u,count:c.count}}const d={quad:s(U()),ground:s(V()),arc:s(g()),spinArc:s(S()),cone:s(z()),dome:s(O())},b={smoke:0,arc:1,cone:2,ring:3,dome:4,diamond:5,cross:6},v=17;function x(c,{framebuffer:u,width:A,height:R,camera:y,depthTexture:D}){if(!c)return;const M=c.items||[],w=c.impactStrength||0;if(M.length===0&&w<=.001)return;if(o.bindFramebuffer(o.FRAMEBUFFER,u),o.viewport(0,0,A,R),o.disable(o.DEPTH_TEST),o.disable(o.CULL_FACE),o.enable(o.BLEND),o.blendFunc(o.SRC_ALPHA,o.ONE_MINUS_SRC_ALPHA),w>.001){o.useProgram(f),o.uniform1f(_.strength,w);const F=c.impactTint||[.03,.04,.08];o.uniform3f(_.tint,F[0],F[1],F[2]),o.bindVertexArray(p),o.drawArrays(o.TRIANGLES,0,3),o.bindVertexArray(null)}if(M.length===0){o.disable(o.BLEND);return}const l=y.view,B=[l[0],l[4],l[8]],P=[l[1],l[5],l[9]],C=[-l[2],-l[6],-l[10]];h(v,D),o.useProgram(i),o.uniformMatrix4fv(a.view,!1,y.view),o.uniformMatrix4fv(a.proj,!1,y.projection),o.uniform3f(a.camRight,B[0],B[1],B[2]),o.uniform3f(a.camUp,P[0],P[1],P[2]),o.uniform3f(a.camFwd,C[0],C[1],C[2]),o.uniform1i(a.sceneDepth,v),o.uniform2f(a.depthRange,y.depthRange[0],y.depthRange[1]);for(let F=0;F<M.length;F++){const r=M[F],k=d[r.mesh||"quad"];if(!k)continue;r.additive?o.blendFunc(o.SRC_ALPHA,o.ONE):o.blendFunc(o.SRC_ALPHA,o.ONE_MINUS_SRC_ALPHA),o.uniform3f(a.origin,r.pos[0],r.pos[1],r.pos[2]),o.uniform3f(a.scale,r.scale[0],r.scale[1],r.scale[2]),o.uniform3f(a.rot,r.rot[0],r.rot[1],r.rot[2]),o.uniform1f(a.billboard,r.billboard?1:0),o.uniform1f(a.depthBias,r.depthBias??.22),o.uniform1f(a.ignoreDepth,r.ignoreDepth?1:0),o.uniform1i(a.mode,b[r.mode]??0),o.uniform1f(a.progress,r.progress),o.uniform1f(a.seed,r.seed??1),o.uniform3f(a.colA,r.colA[0],r.colA[1],r.colA[2]),o.uniform3f(a.colB,r.colB[0],r.colB[1],r.colB[2]);const E=r.colC||r.colB;o.uniform3f(a.colC,E[0],E[1],E[2]),o.uniform1f(a.alpha,r.alpha??1),o.bindVertexArray(k.vao),o.drawArrays(o.TRIANGLES,0,k.count)}o.bindVertexArray(null),o.blendFunc(o.SRC_ALPHA,o.ONE_MINUS_SRC_ALPHA),o.disable(o.BLEND)}return{draw:x}}export{G as createStylizedVfxPass};
