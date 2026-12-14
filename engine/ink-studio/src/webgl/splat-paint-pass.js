function h(p,i){if(!i||!p.gaussianHarmonics)return null;const{mask:o,protect:u=!1,preview:s=!1,ramp:r}=i;if(!o||o.count!==p.gaussianHarmonics.count||!(Array.isArray(o.indices)||o.indices instanceof Uint32Array)||typeof u!="boolean"||typeof s!="boolean"||r!=null&&(!Array.isArray(r)||!r.length||r.length>64||!r.every(a=>Number.isInteger(a)&&a>=0&&a<=16777215)))throw new TypeError("Splat paint needs a mask for the imported cloud and an optional RGB ramp");return o.indices.length&&(u||s||r)?{mask:o,protect:u,preview:s,ramp:r}:null}const w=`#version 300 es
precision highp float;
uniform sampler2D u_resolved, u_sceneColor, u_coverage, u_marked;
uniform vec3 u_ramp[64];
uniform int u_rampCount;
uniform bool u_protect, u_preview;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 base = texelFetch(u_resolved, p, 0);
  float marked = texelFetch(u_marked, p, 0).r, coverage = texelFetch(u_coverage, p, 0).a;
  if (marked >= 0.035 && marked >= 0.45 * coverage) {
    if (u_rampCount > 0) {
      vec3 source = texelFetch(u_sceneColor, p, 0).rgb;
      float best = 1e9;
      for (int i = 0; i < u_rampCount; i++) {
        vec3 d = u_ramp[i] - source;
        float error = dot(d*d, vec3(0.30, 0.55, 0.15));
        if (error < best) { best = error; base.rgb = u_ramp[i]; }
      }
    }
    if (u_protect) base.a = 0.5;
    if (u_preview) base.rgb = mix(base.rgb, vec3(.16, .92, .83), .53);
  }
  o = base;
}
`;function k({table:p,target:i,maxSize:o,program:u,textureUnit:s,fullscreen:r}){const a=i(),l=i(2),b=u(w),m=12,d=p(512,m,o);let v;return{source:a,mask:l,resize(e,t){a.resize(e,t),l.resize(e,t)},bind(e){if(e!==v){const t=new Float32Array(e.count);for(const n of e.indices){if(!Number.isInteger(n)||n<0||n>=e.count)throw new RangeError("Invalid painted splat index");t[n]=1}d.upload(t),v=e}else d.bind();return m},finish(e,t,n,g,x){for(const[c,f]of[a.textures[0],t,...l.textures].entries())s(c+12,f);const _=new Float32Array(192);e.ramp?.forEach((c,f)=>_.set([c>>16,c>>8&255,c&255].map(y=>y/255),f*3)),r(b,n,g,x,{u_resolved:12,u_sceneColor:13,u_coverage:14,u_marked:15,u_rampCount:e.ramp?.length??0,u_ramp:_,u_protect:e.protect,u_preview:e.preview})}}}export{k as createSplatPaintPass,h as splatPaintStyle};
