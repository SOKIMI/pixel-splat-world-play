const H=6,N=8,j=512,q=11,A=new WeakMap,G=new WeakMap,R=e=>Number.isFinite(e)&&e>=0&&e<=1,E=e=>Number.isInteger(e)&&e>=0&&e<=16777215,$=e=>[e>>16,e>>8&255,e&255].map(a=>a/255);function I(e,a,s){if(e?.count!==a||!(Array.isArray(e.indices)||e.indices instanceof Uint32Array))throw new TypeError("A material needs a painted mask for this imported cloud");for(const t of e.indices){if(!Number.isInteger(t)||t<0||t>=a)throw new RangeError("Invalid painted material splat index");s(t)}}function T(e,a){const{count:s,normals:t}=e,r=a.every(l=>Object.isFrozen(l)&&Object.isFrozen(l?.indices)),i=r?G.get(e):void 0;if(i?.masks.length===a.length&&a.every((l,m)=>l===i.masks[m]))return i;const o=new Float32Array(s*4);let n=0;for(const[l,m]of a.entries())I(m,s,f=>{const g=f*4;if(o[g+3])throw new RangeError("Material masks must contain unique, non-overlapping splat IDs");if(t)for(let c=0;c<3;c++)o[g+c]=t[f*3+c]/127;o[g+3]=l+1,n++});const u={masks:a,rows:o,assigned:n};return r&&G.set(e,u),u}function D(e,a){const s=e?.gaussianHarmonics,t=s?.count;if(!Number.isSafeInteger(t)||t<1||t!==e.count||!Array.isArray(a)||!a.length||a.length>6)throw new TypeError("Gaussian materials need an imported live cloud and 1–6 materials");const{normals:r}=s;if(r!==void 0&&(!(r instanceof Int8Array)||r.length!==t*3))throw new TypeError("Invalid imported material normal rows");const i=new Set,o=[],n=new Float32Array(144),u=new Float32Array(24),l=new Float32Array(24),m=Array.from(a,(w,p)=>{const{id:d,mask:L,ramp:h,captured:v=.65,detail:x=.2}=w??{},{ambient:M=.28,diffuse:_=.65,specular:y=.18,roughness:b=.6}=w?.lighting??{};if(typeof d!="string"||!d.trim()||i.has(d)||!Array.isArray(h)||!h.length||h.length>8||!Array.from(h).every(E)||![v,x,M,_,y,b].every(R))throw new TypeError("Materials need unique IDs, 1–8 ordered RGB swatches and response values from 0 to 1");return i.add(d),o.push(h.slice()),h.forEach((S,z)=>n.set($(S),(p*8+z)*3)),u.set([M,_,y,b],p*4),l.set([h.length,v,x,0],p*4),L}),{rows:f,assigned:g}=T(s,m),c=Object.freeze({count:t,assigned:g,materials:Object.freeze([...i])});return A.set(c,{harmonics:s,rows:f,assigned:g,ramp:n,response:u,settings:l,palettes:o,layers:i.size}),c}function O(e,a){if(!a)return null;const s=A.get(a);if(!s||s.harmonics!==e.gaussianHarmonics||s.harmonics.count!==e.count)throw new TypeError("Compile Gaussian materials for this imported world");return s.assigned?s:null}function U(e={}){const{direction:a=[-.65,.85,.55],strength:s=1}=e,t=a?.length===3&&Math.hypot(...a);if(!Number.isFinite(t)||t<1e-6||!R(s))throw new RangeError("Gaussian material light needs a finite direction and a strength from 0 to 1");return[...Array.from(a,r=>r/t),s]}const F=`
uniform vec3 u_gaussianMaterialRamp[48];
uniform vec4 u_gaussianMaterialSettings[6];
`,P=`
${F}
uniform highp sampler2D u_gaussianMaterialRows;
uniform vec4 u_gaussianMaterialLight, u_gaussianMaterialResponse[6];
flat out int v_gaussianMaterial;

vec3 shadeGaussianMaterial(int index, vec3 ray, vec3 source) {
  vec4 row = texelFetch(u_gaussianMaterialRows, ivec2(index % 512, index / 512), 0);
  v_gaussianMaterial = int(row.w);
  if (v_gaussianMaterial == 0) return source;
  int slot = v_gaussianMaterial - 1;
  vec4 settings = u_gaussianMaterialSettings[slot], response = u_gaussianMaterialResponse[slot];
  float normalLength = length(row.xyz);
  float confidence = clamp(normalLength, 0.0, 1.0);
  vec3 normal = row.xyz / max(normalLength, 0.0001);
  vec3 light = u_gaussianMaterialLight.xyz;
  vec3 halfVector = light - ray / max(length(ray), 0.0001);
  float diffuse = abs(dot(normal, light));
  float sheen = pow(abs(dot(normal, halfVector / max(length(halfVector), 0.0001))), mix(48.0, 4.0, response.w));
  vec3 dc = clamp(gaussianBase(index), 0.0, 1.0);
  float detail = dot(dc, vec3(.30, .55, .15)) - .5;
  float tone = clamp(response.x + (response.y * diffuse + response.z * sheen) *
    u_gaussianMaterialLight.w * confidence + settings.z * detail, 0.0, 1.0);
  float stepAt = tone * (settings.x - 1.0);
  int lo = int(stepAt), hi = min(lo + 1, int(settings.x) - 1), start = slot * 8;
  vec3 base = mix(u_gaussianMaterialRamp[start + lo], u_gaussianMaterialRamp[start + hi], fract(stepAt));
  return clamp(base + settings.y * (source - dc), 0.0, 1.0);
}
`,V=`
flat in int v_gaussianMaterial;
uniform bool u_gaussianMaterialPass;
`,k=`
  if (u_gaussianMaterialPass) {
    vec3 slot = vec3(v_gaussianMaterial);
    o = vec4(vec3(equal(slot, vec3(1, 2, 3))) * a, a);
    od = vec4(vec3(equal(slot, vec3(4, 5, 6))) * a, a);
    return;
  }
`,W=`#version 300 es
precision highp float;
uniform sampler2D u_resolved, u_shaded, u_materialLow, u_materialHigh;
uniform int u_gaussianMaterialLayers;
${F}
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  o = texelFetch(u_resolved, p, 0);
  vec4 low = texelFetch(u_materialLow, p, 0);
  vec3 high = texelFetch(u_materialHigh, p, 0).rgb;
  float weight = 0.0;
  int slot = 0;
  for (int i = 0; i < u_gaussianMaterialLayers; i++) {
    float visible = i < 3 ? low[i] : high[i-3];
    if (visible > weight) { weight = visible; slot = i; }
  }
  if (weight < 0.035 || weight < 0.45 * low.a) return;
  vec3 source = texelFetch(u_shaded, p, 0).rgb;
  int start = slot * 8, count = int(u_gaussianMaterialSettings[slot].x);
  float best = 1e9;
  for (int i = 0; i < count; i++) {
    vec3 swatch = u_gaussianMaterialRamp[start + i];
    vec3 d = swatch - source;
    float error = dot(d * d, vec3(.30, .55, .15));
    if (error < best) { best = error; o.rgb = swatch; }
  }
}
`;function B(e,a,s){e.activeTexture(e.TEXTURE0+11);const t=a(512,11,s);let r;return{bind(i,o){return i.rows!==r?(t.upload(i.rows),r=i.rows):t.bind(),{u_gaussianMaterialRows:11,u_gaussianMaterialLight:U(o),u_gaussianMaterialRamp:i.ramp,u_gaussianMaterialSettings:i.settings,u_gaussianMaterialResponse:i.response}},rebind:t.bind}}function C({target:e,program:a,textureUnit:s,fullscreen:t}){const r=e(),i=e(2),o=a(W);return{source:r,coverage:i,resize(n,u){r.resize(n,u),i.resize(n,u)},finish(n,u,l,m,f){for(const[g,c]of[r.textures[0],u,...i.textures].entries())s(g+12,c);t(o,l,m,f,{u_resolved:12,u_shaded:13,u_materialLow:14,u_materialHigh:15,u_gaussianMaterialLayers:n.layers,u_gaussianMaterialRamp:n.ramp,u_gaussianMaterialSettings:n.settings})}}}export{D as compileGaussianMaterials,B as createGaussianMaterialBinding,C as createGaussianMaterialPalette,k as gaussianMaterialCoverage,V as gaussianMaterialFragment,O as gaussianMaterialPlan,P as gaussianMaterialVertex,H as maxGaussianMaterials,I as visitGaussianMask};
