const x=Symbol("rendered camera");function R(e,v){return{[x](t){v(t),e[x]?.(t)}}}const E=`
vec4 layerTexel(sampler2D image, ivec2 pos, ivec2 size, bool topDown) {
  if (!topDown) pos.y = size.y - 1 - pos.y;
  return texelFetch(image, pos, 0);
}

vec4 layerRegionAt(sampler2D image, vec2 pixel, vec2 outputSize, ivec4 region, bool topDown, bool linear) {
  ivec2 size = region.zw, origin = region.xy, full = textureSize(image, 0);
  vec2 uv = pixel * vec2(size) / outputSize;
  if (!linear) return layerTexel(image, origin + clamp(ivec2(uv), ivec2(0), size - 1), full, topDown);
  vec2 pos = clamp(uv - 0.5, vec2(0.0), vec2(size) - 1.0);
  ivec2 p = ivec2(pos), q = min(p + 1, size - 1);
  vec2 f = fract(pos);
  return mix(mix(layerTexel(image, origin + p, full, topDown), layerTexel(image, origin + ivec2(q.x, p.y), full, topDown), f.x),
    mix(layerTexel(image, origin + ivec2(p.x, q.y), full, topDown), layerTexel(image, origin + q, full, topDown), f.x), f.y);
}

vec4 layerAt(sampler2D image, vec2 pixel, vec2 outputSize, bool topDown, bool linear) {
  return layerRegionAt(image, pixel, outputSize, ivec4(ivec2(0), textureSize(image, 0)), topDown, linear);
}

vec4 placedLayerAt(sampler2D image, vec2 pixel, vec4 dest, ivec4 region, bool topDown, bool linear) {
  vec2 position = pixel - dest.xy;
  if (any(lessThan(position, vec2(0.0))) || any(greaterThanEqual(position, dest.zw))) return vec4(0.0);
  return layerRegionAt(image, position, dest.zw, region, topDown, linear);
}
`,L=`
uniform highp sampler2D u_layerDepth, u_sceneDepth;
uniform vec2 u_sceneDepthRange;
uniform float u_layerDepthBias, u_fixedLayerDepth;
uniform bool u_depthLayer, u_layerDepthMatch, u_hasLayerDepth;

vec4 depthLayerTap(sampler2D image, ivec2 pos, ivec4 region, bool topDown, float receiver, bool sky) {
  float depth = u_hasLayerDepth ? texelFetch(u_layerDepth, pos, 0).r : u_fixedLayerDepth;
  bool visible = u_layerDepthMatch ? (sky ? isinf(depth) : abs(depth - receiver) <= u_layerDepthBias) :
    (sky || depth <= receiver + u_layerDepthBias);
  return visible ? layerTexel(image, region.xy + pos, textureSize(image, 0), topDown) : vec4(0.0);
}

vec4 guidedLayerAt(sampler2D image, vec2 pixel, vec2 outputSize, vec4 dest, ivec4 region, bool topDown, bool linear) {
  if (!u_depthLayer) return placedLayerAt(image, pixel, dest, region, topDown, linear);
  vec2 local = pixel - dest.xy;
  if (any(lessThan(local, vec2(0.0))) || any(greaterThanEqual(local, dest.zw))) return vec4(0.0);
  vec4 guide = layerAt(u_sceneDepth, pixel, outputSize, false, false);
  vec3 bytes = floor(guide.rgb * 255.0 + 0.5);
  float receiver = mix(u_sceneDepthRange.x, u_sceneDepthRange.y,
    dot(bytes, vec3(1.0, 256.0, 65536.0)) / 16777215.0);
  bool sky = guide.a < 0.5;
  ivec2 size = region.zw;
  vec2 uv = local * vec2(size) / dest.zw;
  if (!linear) return depthLayerTap(image, clamp(ivec2(uv), ivec2(0), size - 1), region, topDown, receiver, sky);
  vec2 at = clamp(uv - 0.5, vec2(0.0), vec2(size - 1));
  ivec2 a = ivec2(at), b = min(a + 1, size - 1);
  vec2 f = fract(at);
  return mix(mix(depthLayerTap(image, a, region, topDown, receiver, sky),
                 depthLayerTap(image, ivec2(b.x, a.y), region, topDown, receiver, sky), f.x),
             mix(depthLayerTap(image, ivec2(a.x, b.y), region, topDown, receiver, sky),
                 depthLayerTap(image, b, region, topDown, receiver, sky), f.x), f.y);
}
`;function S(e,v,t,m,a){let h,n,o;return(r,u,d)=>{const p=r?.depthTest,y=r?.depths;if(p&&!u)throw new Error("Depth-tested compositing needs the scene depth attachment");return y?(e.activeTexture(e.TEXTURE0+a),h??=v.texture(),t(a,h),n!==r.w||o!==r.h?(n=r.w,o=r.h,e.texImage2D(e.TEXTURE_2D,0,e.R32F,n,o,0,e.RED,e.FLOAT,y)):e.texSubImage2D(e.TEXTURE_2D,0,0,0,n,o,e.RED,e.FLOAT,y)):t(a,d),t(m,u?.texture??d),{u_depthLayer:!!p,u_layerDepthMatch:p?.mode==="match",u_hasLayerDepth:!!y,u_sceneDepth:m,u_layerDepth:a,u_sceneDepthRange:u?.range??[0,1],u_layerDepthBias:p?.bias??0,u_fixedLayerDepth:p?.depth??0}}}const z=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_layer;
uniform vec2 u_outputSize;
uniform vec4 u_dest;
uniform ivec4 u_region;
uniform bool u_topDown, u_linear, u_opaque;
uniform float u_opacity;
out vec4 color;

${E}
${L}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, u_outputSize.y - gl_FragCoord.y);
  color = guidedLayerAt(u_layer, pixel, u_outputSize, u_dest, u_region, u_topDown, u_linear);
  if (u_opaque) color.a = 1.0;
  color *= u_opacity;
}`;function A(e,{program:v,resources:t,target:m,textureUnit:a,fullscreen:h}){const n=v(z),o=m(),r=t.texture(),u=S(e,t,a,1,2);let d=0,p=0;return function(w,T,c,D,_,g,b){const{w:s,h:l}=c;o.resize(c.world.w,c.world.h),g(w,T,c.world.w,c.world.h,o.framebuffer);const f=typeof D=="function"?D():D;if(_||(e.canvas.width!==s&&(e.canvas.width=s),e.canvas.height!==l&&(e.canvas.height=l)),e.disable(e.DEPTH_TEST),e.disable(e.CULL_FACE),e.disable(e.STENCIL_TEST),e.disable(e.SCISSOR_TEST),e.disable(e.BLEND),e.colorMask(!0,!0,!0,!0),a(0,o.textures[0]),h(n,_,s,l,{u_layer:0,u_outputSize:[s,l],u_topDown:!1,u_opaque:!0,u_dest:[0,0,s,l],u_region:[0,0,o.width,o.height],u_linear:c.world.filter==="linear",u_opacity:1,...u(null,null,o.textures[0])}),f.length){e.enable(e.BLEND),e.blendEquation(e.FUNC_ADD);for(const i of f)i.gpu?a(0,i.gpu.texture):(a(0,r),d!==i.w||p!==i.h?(e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,i.w,i.h,0,e.RGBA,e.UNSIGNED_BYTE,i.data),d=i.w,p=i.h):e.texSubImage2D(e.TEXTURE_2D,0,0,0,i.w,i.h,e.RGBA,e.UNSIGNED_BYTE,i.data)),e.blendFuncSeparate(e.ONE,i.blend==="add"?e.ONE:e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA),h(n,_,s,l,{...u(i,b?.(),o.textures[0]),u_topDown:!i.gpu,u_opaque:!1,u_dest:i.dest,u_region:i.gpu?.region??[0,0,i.w,i.h],u_linear:i.filter==="linear",u_opacity:i.opacity});e.disable(e.BLEND)}e.activeTexture(e.TEXTURE0)}}export{R as captureFrameCamera,S as createCompositeDepth,A as createFrameComposite,L as depthLayerSamplingGLSL,x as frameCamera,E as layerSamplingGLSL};
