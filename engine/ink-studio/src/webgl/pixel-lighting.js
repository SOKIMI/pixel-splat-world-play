import{createResources as A}from"./resources.js";const I=`#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,S=(e,s)=>`#version 300 es
precision highp float;
precision highp int;
uniform highp isampler2D u_surface;
uniform highp isampler2D u_normal;
uniform highp sampler2D u_palette;
uniform ivec2 u_size;
uniform ivec4 u_sources[${e}];
uniform ivec2 u_settings[${e}];
uniform int u_count, u_ambient, u_bands;
uniform bool u_shadows;
out vec4 outColor;

// Same rational boundary traversal and integer energy arithmetic as PixelLighting.render.
bool blocked(ivec2 p, int z, ivec3 delta) {
  ivec2 distance = abs(delta.xy), direction = sign(delta.xy);
  if (all(equal(distance, ivec2(0)))) return false;
  ivec2 next = ivec2(8);
  const int infinity = 2147483647;
  for (int step = 0; step < ${s}; ++step) {
    int tx = distance.x == 0 ? infinity : next.x * distance.y;
    int ty = distance.y == 0 ? infinity : next.y * distance.x;
    int numerator = tx <= ty ? next.x : next.y;
    int denominator = tx <= ty ? distance.x : distance.y;
    if (numerator >= denominator) return false;
    if (tx <= ty) { p.x += direction.x; next.x += 16; }
    if (ty <= tx) { p.y += direction.y; next.y += 16; }
    if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, u_size))) return false;
    if (texelFetch(u_surface, p, 0).b > z + delta.z * numerator / denominator + 1) return true;
  }
  return false;
}

void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), u_size.y - 1 - int(gl_FragCoord.y));
  ivec3 surface = texelFetch(u_surface, p, 0).rgb;
  if (surface.r == 0) { outColor = vec4(0); return; }
  ivec3 n = texelFetch(u_normal, p, 0).rgb;
  n.y = -n.y;
  ivec3 position = ivec3(p * 16 + 8, surface.g);
  int energy = u_ambient;
  for (int i = 0; i < ${e}; ++i) {
    if (i >= u_count || energy >= 256) break;
    ivec3 d = u_sources[i].xyz - position;
    int radius = u_sources[i].w, strength = u_settings[i].x;
    if (strength == 0 || d.z <= 0 || max(max(abs(d.x), abs(d.y)), d.z) >= radius) continue;
    int squared = d.x*d.x + d.y*d.y + d.z*d.z;
    int cosine = n.x*d.x + n.y*d.y + n.z*d.z;
    if (cosine <= 0 || squared >= radius * radius) continue;
    int distance = int(sqrt(float(squared)));
    // Correct a floating-point sqrt rounded across a perfect-square boundary.
    if (distance * distance > squared) --distance;
    if ((distance + 1) * (distance + 1) <= squared) ++distance;
    int facing = min(256, cosine * 4 / distance);
    int fade = (radius - distance) * 256 / radius;
    int power = strength * facing * fade / 65536;
    if (power > 0 && (!u_shadows || u_settings[i].y == 0 || !blocked(p, surface.g, d))) energy += power;
  }
  int band = (min(energy, 256) * (u_bands - 1) + 128) / 256;
  outColor = texelFetch(u_palette, ivec2(band, surface.r - 1), 0);
}`;function z(e,s,x){if(!e?.texStorage2D||!s?.frame)throw new TypeError("Pixel lighting needs WebGL2 and KIT.pixelLighting");const i=x??A(e);let c,d,_,m,p,E,o;try{c=i.program(I,S(s.maxLights,s.maxShadowSteps)),d=i.allocate("Framebuffer"),_=i.allocate("VertexArray"),m=i.texture(),p=i.texture(),E=i.texture(),o=i.texture()}catch(a){throw x||i.dispose(),a}let u,b,R,T=!1;function f(a,h){e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,h)}function v(a,h){if(T)throw new Error("The pixel lighting pass has been disposed");const{scene:t,lights:y,ambient:D,shadows:l}=s.frame(a,h),{w:r,h:n}=t;if(e.bindFramebuffer(e.FRAMEBUFFER,d),b!==r||R!==n){if(f(0,o),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,r,n,0,e.RGBA,e.UNSIGNED_BYTE,null),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,o,0),e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE)throw new Error("Pixel lighting framebuffer is incomplete");b=r,R=n}f(0,m),t!==u&&e.texImage2D(e.TEXTURE_2D,0,e.RGBA16I,r,n,0,e.RGBA_INTEGER,e.SHORT,t.surfaces),f(1,p),t!==u&&e.texImage2D(e.TEXTURE_2D,0,e.RGBA8I,r,n,0,e.RGBA_INTEGER,e.BYTE,t.normals),f(2,E),t!==u&&e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,t.bands,t.rows,0,e.RGBA,e.UNSIGNED_BYTE,t.colors),u=t,e.viewport(0,0,r,n);for(const F of[e.BLEND,e.CULL_FACE,e.DEPTH_TEST,e.SCISSOR_TEST,e.STENCIL_TEST,e.RASTERIZER_DISCARD])e.disable(F);const w=e.isEnabled(e.DITHER);return e.disable(e.DITHER),e.colorMask(!0,!0,!0,!0),e.bindVertexArray(_),e.useProgram(c.p),c.set({u_surface:0,u_normal:1,u_palette:2,u_size:[r,n],u_sources:y.sources,u_settings:y.settings,u_count:y.count,u_ambient:D,u_bands:t.bands,u_shadows:l}),e.drawArrays(e.TRIANGLES,0,3),w&&e.enable(e.DITHER),{w:r,h:n,texture:o,framebuffer:d,region:[0,0,r,n]}}return{draw:v,dispose(){if(!T)if(T=!0,u=void 0,x)for(const a of[o,E,p,m,_,d,c.p])i.free(a);else i.dispose()}}}export{z as createPixelLightingPass};
