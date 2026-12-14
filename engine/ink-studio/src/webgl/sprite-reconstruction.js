import{createResources as Q}from"./resources.js";import{environmentMediaSource as W}from"./environment-shaders.js";import{waterGLSL as Z}from"./water-optics.js";import{glassSurfaceOutputs as ee}from"./hybrid-depth.js";const te=32*1024*1024,E=29;function ue(e,v,z){const _=Q(e),u=new Map,d=new Map;let h=0;const D=_.allocate("VertexArray");function y(t){let r=u.get(t);if(r){u.delete(t),u.set(t,r),e.bindTexture(e.TEXTURE_2D_ARRAY,r);return}for(;h+t.values.byteLength>te&&u.size;){const[i,n]=u.entries().next().value;_.free(n),h-=i.values.byteLength,u.delete(i)}r=_.allocate("Texture"),e.bindTexture(e.TEXTURE_2D_ARRAY,r),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MAG_FILTER,e.NEAREST);const a=t.values.length/(t.width*t.height*4);e.texImage3D(e.TEXTURE_2D_ARRAY,0,e.RGBA32F,t.width,t.height,a,0,e.RGBA,e.FLOAT,t.values),u.set(t,r),h+=t.values.byteLength}function P(t,r,a,i){const n=[!!t,t?.airPockets,t?.layered,t?.atlas,!!r,!!a?.media,!!a?.lit,i].join("/");if(d.has(n))return d.get(n);const l=_.program(`#version 300 es
precision highp float;
uniform mat4 u_view,u_proj;
uniform vec3 u_anchor,u_right,u_up;
uniform vec2 u_size,u_pivot;
uniform float u_units;
out vec2 v_texel;
out vec3 v_world;
void main(){
  vec2 corner=vec2(gl_VertexID & 1,gl_VertexID >> 1)*u_size;
  v_texel=corner;
  v_world=u_anchor+u_units*((corner.x-u_pivot.x)*u_right+(u_pivot.y-corner.y)*u_up);
  gl_Position=u_proj*u_view*vec4(v_world,1.0);
}`,`#version 300 es
precision highp float; precision highp int;
uniform highp sampler2DArray u_sprite;
uniform mat4 u_view,u_proj;
uniform mat3 u_normalAxes;
uniform vec3 u_eye,u_plane,u_back,u_fog,u_sun;
uniform vec4 u_range,u_splatPlane;
uniform vec2 u_surfaceViewport,u_artScale,u_sunGain,u_size;
uniform int u_phase,u_step;
uniform bool u_ortho,u_depth,u_normal,u_emission,u_baked,u_effect,u_index,u_graphDepth,u_portalCover,u_markPass,u_historyOwner;
uniform float u_scale,u_effectDepth,u_filterSoftness;
uniform bool u_filterMatte;
${t?Z(t.airPockets,t.layered,t.atlas):"uniform vec4 u_arrivalPlane;"}
${r?z:""}
${a?.media?W(a.lit):""}
${v.glsl}
in vec2 v_texel;
in vec3 v_world;
layout(location=0) out vec4 color;
layout(location=1) out vec4 depth;
${i&&!t?"vec4 water;":"layout(location=2) out vec4 water;"}
${i?ee(t):""}
void main(){
  vec2 pixel=gl_FragCoord.xy*u_artScale;
  if(spriteRank(pixel,u_phase)<u_step)discard;
  ivec2 size=textureSize(u_sprite,0).xy;
  vec2 texel=all(equal(vec2(size),u_size))?v_texel:v_texel/u_size*vec2(size);
  ivec2 tx=clamp(ivec2(texel),ivec2(0),size-1);
  vec4 ink=texelFetch(u_sprite,ivec3(tx,u_effect?3:0),0);
  if(ink.a*64.0<=float(spriteRank(pixel+vec2(3,5),u_phase^45)))discard;
  vec4 material=texelFetch(u_sprite,ivec3(tx,1),0);
  vec3 ray=u_ortho?-u_back:normalize(v_world-u_eye);
  float facing=-dot(ray,u_plane);
  if(facing<=1.0e-7)discard;
  vec3 position=v_world+ray*(u_depth?(u_effect?u_effectDepth:material.w)*u_scale/facing:0.0);
  vec4 camera=u_view*vec4(position,1.0);
  if(dot(u_arrivalPlane,vec4(position,1.0))<0.0||dot(u_splatPlane,camera)<0.0)discard;
  vec4 projected=u_proj*camera;
  float z=0.5+0.5*projected.z/projected.w;
  if(z<0.0||z>1.0||projected.w<=0.0)discard;
  gl_FragDepth=z;
  if(u_markPass){color=vec4(0);depth=vec4(0);return;}
  float axial=-camera.z;
  ${r?"float margin=sectionMargin(position,axial);if(margin<0.0)discard;":""}
  float d=clamp((axial-u_range.x)/(u_range.y-u_range.x),0.0,1.0);
  float fog=u_range.z<1.0?smoothstep(u_range.z,1.0,d)*u_range.w:0.0;
  vec3 glow=u_emission&&!u_effect?texelFetch(u_sprite,ivec3(tx,2),0).rgb:vec3(0);
  float gain=u_normal&&!u_effect&&dot(material.xyz,material.xyz)>1.0e-8?
    u_sunGain.x+u_sunGain.y*max(0.0,dot(normalize(u_normalAxes*material.xyz),u_sun)):1.0;
  vec3 rgb=u_baked?(gain==1.0?ink.rgb:max(vec3(0),ink.rgb-glow)*gain+glow):ink.rgb*gain+glow;
  rgb=clamp(rgb,0.0,1.0);
  vec3 mark=vec3(0);
  ${t?"if(!u_index)rgb=waterPaint(rgb,gl_FragCoord.xy,u_surfaceViewport,axial,mark);":""}
  ${a?.media?"if(!u_index)rgb=envMedia(rgb,gl_FragCoord.xy,u_surfaceViewport,axial);":""}
  rgb=mix(rgb,u_fog,fog);
  ${r?"rgb=mix(rgb,u_sectionEdge.rgb,sectionInk(margin));":""}
  color=u_filterMatte?vec4(vec3(u_filterSoftness),1):u_index?vec4(float(u_portalCover)):vec4(rgb,1);
  depth=u_historyOwner?vec4(0):vec4(d,0,0,1);
  water=vec4(mark,1);
  ${i?"splitOpaqueSurface(color,z);":""}
  if(u_index&&u_graphDepth){
    float packedDepth=round(d*16777215.0);
    water=vec4(mod(packedDepth,256.0),mod(floor(packedDepth/256.0),256.0),floor(packedDepth/65536.0),255.0)/255.0;
  }
}`);return d.set(n,l),l}return{draw(t,r){const{view:a,projection:i,eye:n,back:l,ortho:S,sun:s,artScale:j,range:F,fog:I,width:M,height:$,wet:G,water:L,environment:b,section:R,index:U,graphDepth:X,anchors:V,coverageFilter:T,historyOwner:C,glassLayers:O,portalCover:N,arrivalPlane:Y,clip:B}=r,p=P(G,R,b,O);e.useProgram(p.p),e.bindVertexArray(D),e.activeTexture(e.TEXTURE0+E),p.set({u_sprite:E,u_view:a,u_proj:i,u_eye:n,u_back:l,u_ortho:S,u_sun:s?.direction??[0,1,0],u_sunGain:s?[s.ambient,s.intensity]:[1,0],u_artScale:j,u_range:F,u_fog:I,u_surfaceViewport:[M,$],u_index:!!U,u_markPass:!!V,u_historyOwner:!!C,u_filterMatte:!!T,u_glassBoundary:13,u_graphDepth:!!X,u_portalCover:!!N,u_arrivalPlane:Y,u_splatPlane:B,...L,...R,...b?.uniforms});for(const f of t){const{placement:o,at:q,axes:m,normalAxes:x,phase:H,step:J,cutoutLevel:K,reprojection:g}=f,c=g?.view??f.view,w=!g&&o.atlas.cutoutImage?.(c,K),k=g?.image??(w||v.tile(f));y(k),p.set({u_anchor:q,u_right:m.right,u_up:m.up,u_plane:m.normal,u_size:[c.rect.width,c.rect.height],u_pivot:[c.pivot.x,c.pivot.y],u_units:c.unitsPerPixel*o.scale,u_scale:o.scale,u_phase:H,u_filterSoftness:T?.at(o.material)??1,u_step:J,u_depth:o.depth,u_normal:!!s&&o.lighting,u_emission:o.emission,u_baked:o.atlas.emissionMode==="baked",u_normalAxes:[...x.right,...x.up,...x.normal],u_effect:!1,u_effectDepth:0}),e.drawArrays(e.TRIANGLE_STRIP,0,4);const A=w?o.atlas.effect(c)?.depth:k.effectDepth;A!==void 0&&(w&&y(v.tile(f)),p.set({u_effect:!0,u_effectDepth:A}),e.drawArrays(e.TRIANGLE_STRIP,0,4))}e.activeTexture(e.TEXTURE0)},dispose:()=>_.dispose()}}export{ue as createSpriteReconstructionPipeline};
