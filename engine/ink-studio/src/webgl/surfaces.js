import{textureAddressAxisGLSL as cr}from"./texture-address.js";import{environmentMediaSource as ur}from"./environment-shaders.js";import{emitterGLSL as Ct}from"./light-emitters.js";import{waterGLSL as sr}from"./water-optics.js";import{glassSurfaceOutputs as lr}from"./hybrid-depth.js";import{createResources as _r}from"./resources.js";import{surfaceEngravingFragment as fr}from"./engraving-shaders.js";import{simulationMasks as mr,simulationMaterialSource as vr}from"./simulation-material-layers.js";const Yt=Symbol.for("ink-studio.spriteSurface.uvSlip"),dr=`
uniform int u_tileAlpha;
uniform bool u_tileFrontOnly,u_tileLit,u_tileMinLinear,u_tileMagLinear;
uniform float u_tileCutoff,u_tileGain,u_tileScale;
uniform vec3 u_tileLight;
uniform vec2 u_tileIntensity;
uniform ivec4 u_tileBounds,u_tileWrapRect;
uniform ivec2 u_tileWrapModes;
uniform vec2 u_tileWrapScale,u_tileWrapPhase;
uniform bool u_tileWrap;
${cr}
ivec2 tileAddress(ivec2 at,ivec4 bounds){
  if(!u_tileWrap)return clamp(at,bounds.xy,bounds.zw);
  ivec2 site=at-u_tileWrapRect.xy;
  return u_tileWrapRect.xy+ivec2(addressAxis(site.x,u_tileWrapRect.z,u_tileWrapModes.x),
    addressAxis(site.y,u_tileWrapRect.w,u_tileWrapModes.y));
}
vec4 tileTexel(ivec2 at,ivec4 bounds){
  vec4 ink=texelFetch(u_atlas,tileAddress(at,bounds),0);
  if(u_tileAlpha==1)ink.a=1.;
  return vec4(ink.rgb*ink.a,ink.a);
}
vec4 tileSample(vec2 at,bool filtered,ivec4 bounds){
  if(!filtered){
    vec4 ink=texelFetch(u_atlas,tileAddress(ivec2(floor(at)),bounds),0);
    if(u_tileAlpha==1)ink.a=1.;
    return ink;
  }
  ivec2 base=ivec2(floor(at-.5));
  vec2 f=fract(at-.5);
  vec4 ink=mix(mix(tileTexel(base,bounds),tileTexel(base+ivec2(1,0),bounds),f.x),
    mix(tileTexel(base+ivec2(0,1),bounds),tileTexel(base+1,bounds),f.x),f.y);
  return vec4(ink.a>0.?ink.rgb/ink.a:vec3(0),ink.a);
}
float tileThreshold(vec2 sampleAt){
  ivec2 p=ivec2(floor(sampleAt*u_tileScale))&3;
  const int ranks[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return (float(ranks[p.y*4+p.x])+.5)/16.;
}
vec3 tileLinear(vec3 c){
  return mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(.04045)));
}
vec3 tileDisplay(vec3 c){
  c=clamp(c,0.,1.);
  return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,lessThanEqual(c,vec3(.0031308)));
}
`,_t=e=>[0,1,2].map(ae=>-(e[ae*4]*e[12]+e[ae*4+1]*e[13]+e[ae*4+2]*e[14])),hr=`
uniform highp sampler2DArray u_semanticAtlas;
uniform bool u_semanticOn,u_semanticLevels,u_semanticNormals,u_semanticOrtho;
uniform bool u_texelMaterial,u_texelSun;
uniform int u_semanticMax;
uniform vec4 u_semanticRect;
uniform vec3 u_semanticLight,u_semanticEye,u_semanticBack;
uniform float u_semanticScale,u_semanticStrength,u_semanticSpecular,u_semanticAmbient;
uniform float u_texelSunIntensity;
uniform bool u_scanMaterial,u_scanDaylight,u_scanCaptured;
uniform float u_scanAppearance;
uniform vec4 u_scanSourceView;
uniform vec2 u_scanAngles;
vec3 semanticLinear(vec3 c){
  return mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(.04045)));
}
vec3 semanticDisplay(vec3 c){
  c=clamp(c,0.,1.);
  return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,lessThanEqual(c,vec3(.0031308)));
}
ivec2 semanticTexel(vec2 uv,int level){
  ivec2 size=textureSize(u_semanticAtlas,level).xy;
  return clamp(ivec2(floor(.5+uv*vec2(size-1))),ivec2(0),size-1);
}
vec4 semanticRead(ivec2 xy,int channel,int level){
  return texelFetch(u_semanticAtlas,ivec3(xy,channel),level);
}
void semanticMaterial(vec2 uv,float span,out vec4 pigment,out vec4 detail,out vec3 emission,out vec4 captured,out float metalness){
  int ranks[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  float lod=u_semanticLevels?clamp(log2(max(1.,span)),0.,float(u_semanticMax)):0.;
  int lo=int(floor(lod)),hi=int(ceil(lod));
  ivec2 a=semanticTexel(uv,lo),b=semanticTexel(uv,hi);
  vec4 first=semanticRead(a,0,lo),second=semanticRead(b,0,hi);
  bool chooseB=fract(lod)>=.5;
  ivec2 cell=chooseB?b:a;
  pigment=chooseB?second:first;
  pigment.a=step((float(ranks[(cell.y%4)*4+cell.x%4])+.5)/16.,pigment.a);
  vec2 covered=vec2((1.-fract(lod))*first.a,fract(lod)*second.a);
  covered/=max(1e-8,covered.x+covered.y);
  detail=semanticRead(a,1,lo)*covered.x+semanticRead(b,1,hi)*covered.y;
  vec4 emitA=semanticRead(a,2,lo),emitB=semanticRead(b,2,hi);
  emission=(semanticLinear(emitA.rgb)*covered.x+semanticLinear(emitB.rgb)*covered.y)*u_semanticStrength;
  metalness=dot(vec2(emitA.a,emitB.a),covered);
  captured=u_scanCaptured&&u_scanAppearance>0.?semanticRead(cell,3,chooseB?hi:lo):vec4(0);
}
vec3 semanticObserver(vec3 point){
  return u_semanticOrtho?u_semanticBack:normalize(u_semanticEye-point);
}
vec3 semanticFinish(vec3 pigment,vec3 normal,float roughness,float sheen,vec3 emission,vec3 world,
  vec3 irradiance,vec3 highlight,vec4 captured){
  vec3 view=semanticObserver(world);
  vec3 h=u_semanticLight+view;
  h*=inversesqrt(max(dot(h,h),1e-18));
  float gloss=1.-roughness;
  float direct=max(0.,dot(normal,u_semanticLight));
  float intensity=u_texelSun?u_texelSunIntensity:1.;
  float shine=dot(normal,view)>0.&&direct>0.?
    intensity*sheen*gloss*pow(max(0.,dot(normal,h)),4.+96.*gloss*gloss):0.;
  float diffuse=u_semanticAmbient+(u_texelSun?intensity:1.-u_semanticAmbient)*direct;
  if(u_scanMaterial&&!u_scanDaylight){diffuse=u_semanticAmbient;shine=0.;}
  vec3 lit=clamp(semanticLinear(pigment)*(diffuse+irradiance)+emission+shine+highlight,0.,1.);
  if(captured.a>0.){
    vec3 source=u_scanSourceView.xyz-world*u_scanSourceView.w;
    source*=inversesqrt(max(dot(source,source),1e-16));
    float weight=smoothstep(u_scanAngles.x,u_scanAngles.y,dot(view,source));
    lit=mix(lit,semanticLinear(captured.rgb),weight*captured.a*u_scanAppearance);
  }
  return semanticDisplay(lit);
}
`;function wr(e,{updatesSince:ae,geometryUpdatesSince:Wt,cutaway:Gt,samplingPlan:ft,samplingGLSL:mt,projectionPlan:vt,spriteLOD:zt,sharedShaders:dt,print:qt,pbrGLSL:jt}={}){const h=_r(e);try{let Kt=function(t,a,_,o,s,d,m,v,x,b,y,n,r,c,l,f,A,E,B,g,S){const q=_&&!o,ee=o||S,j=b||y,te=j||r||l||E,H=o||n||f||B||S,ue=[t?.airPockets,t?.layered,t?.atlas,!!t,!!a,!!_,o,!!s?.media,!!s?.lit,d,m,v,x,b,y,n,r,c,l,f,A,E,B,g,S].join("/");if(oe.has(ue))return oe.get(ue);const re=Ht(`#version 300 es
precision highp float;
layout(location=0) in vec3 a_point;
layout(location=1) in vec2 a_texel;
uniform mat4 u_view,u_proj;
uniform highp int u_historyFirst;
flat out highp int v_historyId;
out vec2 v_texel;
out vec3 v_world;
${q?"layout(location=2)in vec2 a_light;out vec2 v_light;":""}
${te?"layout(location=3)in vec3 a_rest;out vec3 v_rest;":""}
${j?"layout(location=4)in vec2 a_marks;flat out vec2 v_marks;":""}
${r?"layout(location=5)in vec2 a_simUV;out vec2 v_simUV;":""}
${B?"layout(location=6)in vec3 a_shadingNormal;out vec3 v_shadingNormal;":""}
${g?"layout(location=7)in vec4 a_cornerTint;out vec4 v_cornerTint;":""}
out float v_depth;
out vec3 v_camera;
${m?"uniform vec2 u_surfaceViewport;uniform float u_vertexSnap;out vec2 v_affine;":""}
void main(){
  vec4 p=u_view*vec4(a_point,1.0);
  v_historyId=u_historyFirst>0 ? u_historyFirst+gl_VertexID/3 : 0;
  ${q?"v_light=a_light;":""}
  ${te?"v_rest=a_rest;":""}
  ${j?"v_marks=a_marks;":""}
  ${r?"v_simUV=a_simUV;":""}
  ${B?"v_shadingNormal=a_shadingNormal;":""}
  ${g?"v_cornerTint=a_cornerTint;":""}
  v_texel=a_texel;v_world=a_point;v_depth=-p.z;v_camera=p.xyz;
  gl_Position=u_proj*p;
  ${m?`
  v_affine=a_texel*gl_Position.w;
  if(u_vertexSnap>0.0&&gl_Position.w>0.0){
    vec2 screen=(gl_Position.xy/gl_Position.w*.5+.5)*u_surfaceViewport;
    screen.y=u_surfaceViewport.y-screen.y;
    screen=floor(screen/u_vertexSnap+.5)*u_vertexSnap;
    screen.y=u_surfaceViewport.y-screen.y;
    gl_Position.xy=(screen/u_surfaceViewport*2.0-1.0)*gl_Position.w;
  }`:""}
}`,`#version 300 es
precision highp float;
precision highp int;
flat in highp int v_historyId;
uniform sampler2D u_atlas;
${S?dr:""}
${c?"uniform highp sampler2D u_blockColor;uniform bool u_blockOn;uniform ivec2 u_blockOrigin;uniform vec3 u_blockTint;":""}
uniform vec4 u_range,u_splatPlane;
${t?sr(t.airPockets,t.layered,t.atlas):"uniform vec4 u_arrivalPlane;"}
uniform vec2 u_surfaceViewport;
uniform vec3 u_fog;
uniform bool u_index, u_graphDepth, u_portalCover;
uniform bool u_uvSlip, u_filterMatte, u_frontOnly;
uniform float u_filterSoftness;
${v?"uniform int u_geometryCode;uniform vec2 u_partGrid;"+zt:""}
uniform vec4 u_uvTransform, u_uvBounds;
${d?`uniform float u_samplingScale;
${mt}`:""}
${a?Gt:""}
${s?.media?ur(s.lit):""}
${_?Ct:""}
${q?"uniform highp sampler2DArray u_surfaceLit;uniform int u_surfaceLightCount;in vec2 v_light;":""}
${ee?"uniform highp sampler2D u_surfaceNormalMap;uniform bool u_hasSurfaceNormalMap;":""}
${H?"uniform bool u_surfaceNormals;uniform vec3 u_surfaceEye;":""}
${B?"in vec3 v_shadingNormal;":""}
${g?"in vec4 v_cornerTint;":""}
${n?hr:""}
${f?`uniform int u_surfacePbr;uniform bool u_pbrOrtho;uniform vec3 u_pbrBack;uniform float u_pbrArtScale;
`+(A?`#define INK_PBR_FOOTPRINT
`:"")+(E?`#define INK_PBR_BANDS
`:"")+jt:""}
${te?"in vec3 v_rest;":""}
${j?"flat in vec2 v_marks;":""}
${r?vr:""}
${y?`uniform float u_engravingArtScale;${fr(qt)}`:""}
in vec2 v_texel;
in vec3 v_world;
in float v_depth;
in vec3 v_camera;
${m?"uniform bool u_affine;uniform vec4 u_projectionBounds;in vec2 v_affine;":""}
layout(location=0) out vec4 color;
layout(location=1) out vec4 depth;
${x&&!t?"vec4 water;":"layout(location=2) out vec4 water;"}
${x?lr(t):""}
${H?`
vec3 surfaceNormal(vec3 normal,vec3 dx,vec3 dy,vec2 du,vec2 dv,vec4 map,bool continuous){
  float det=du.x*dv.y-du.y*dv.x;
  if(map.a<.5||abs(det)<=1e-5*length(du)*length(dv))return normal;
  vec3 local=max(vec3(-127),(continuous?map.rgb*255.0:round(map.rgb*255.0))-128.0);
  if(dot(local,local)==0.0)return normal;
  vec3 tangent=normalize(dx*dv.y-dy*du.y)*sign(det);
  ${B?`tangent-=normal*dot(normal,tangent);
  if(dot(tangent,tangent)<1e-12)return normal;
  tangent=normalize(tangent);`:""}
  vec3 bitangent=cross(normal,tangent);
  // Positive map Y faces up the texture, opposite increasing row coordinates.
  bitangent*=dot(bitangent,(dx*dv.x-dy*du.x)*sign(det))<0.0?-1.0:1.0;
  return normalize(mat3(tangent,bitangent,normal)*local);
}
`:""}
${l?`
mat3 texelFrame(vec3 dx,vec3 dy){
  vec3 right=normalize(dx),normal=normalize(cross(right,dy));
  return mat3(right,cross(normal,right),normal);
}
`:""}
void main(){
  if((u_frontOnly${S?"||u_tileFrontOnly":""})&&!gl_FrontFacing)discard;
  ${v?"if(!spriteGeometry(u_geometryCode,gl_FragCoord.xy*u_partGrid))discard;":""}
  vec2 uv=${m?"u_affine?v_affine*gl_FragCoord.w:v_texel":"v_texel"};
  vec2 rawTexel=u_uvSlip?uv*u_uvTransform.xy+u_uvTransform.zw:uv;
  vec2 texel=u_uvSlip?clamp(rawTexel,u_uvBounds.xy,u_uvBounds.zw):rawTexel;
  ${m?"if(u_affine&&!u_uvSlip)texel=clamp(texel,u_projectionBounds.xy,u_projectionBounds.zw);":""}
  ${d?`
  if(u_paletteSampling)texel=clamp(texel,u_sampleRegion.xy,u_sampleRegion.xy+u_sampleRegion.zw-1.0);
  `:""}
  vec4 ink=texelFetch(u_atlas,ivec2(texel),0);
  ${S?`
  vec2 tileUV=rawTexel, stretch=u_tileWrap?u_tileWrapScale:vec2(1);
  if(u_tileWrap)tileUV=vec2(u_tileWrapRect.xy)+(rawTexel-vec2(u_tileWrapRect.xy)-.5)*stretch+u_tileWrapPhase;
  float tileSpan=max(length(dFdx(rawTexel)*stretch),length(dFdy(rawTexel)*stretch))*u_tileScale;
  ivec4 tileBounds=u_uvSlip?ivec4(u_uvBounds):u_tileBounds;
  vec4 tileInk=u_tileAlpha!=0||u_tileWrap ?
    tileSample(tileUV,u_tileAlpha!=0&&(tileSpan>1.?u_tileMinLinear:u_tileMagLinear),tileBounds):ink;
  if(u_tileWrap)texel=vec2(tileAddress(ivec2(floor(tileUV)),tileBounds))+.5;
  `:""}
  ${d?`
  float q=gl_FragCoord.w;
  vec2 numerator=v_texel*q;
  vec2 scale=u_samplingScale*(u_uvSlip?u_uvTransform.xy:vec2(1.0));
  vec2 dx=(dFdx(numerator)-v_texel*dFdx(q))*scale/q;
  vec2 dy=(dFdy(numerator)-v_texel*dFdy(q))*scale/q;
  ${m?"if(u_affine){dx=dFdx(uv)*scale;dy=dFdy(uv)*scale;}":""}
  if(u_paletteSampling)ink=samplePalette(rawTexel,dx,dy,ink);
  `:""}
  ${c?`
  if(u_blockOn){
    ivec2 coord=clamp(ivec2(texel)-u_blockOrigin,ivec2(0),textureSize(u_blockColor,0)-1);
    ink=vec4(round(texelFetch(u_blockColor,coord,0).rgb*u_blockTint)/255.0,1);
  }
  `:""}
  ${n?`
  float semanticSpan=max(length(dFdx(rawTexel)),length(dFdy(rawTexel)))*u_semanticScale;
  vec4 detail,captured;
  vec3 emission;
  float metalness;
  if(u_semanticOn){
    vec2 coord=(rawTexel-u_semanticRect.xy-.5)/max(vec2(1),u_semanticRect.zw-1.);
    ${S?"if(u_tileWrap){coord=(texel-u_semanticRect.xy-.5)/max(vec2(1),u_semanticRect.zw-1.);semanticSpan=1.;}":""}
    semanticMaterial(coord,semanticSpan,ink,detail,emission,captured,metalness);
  }
  `:""}
  ${H?`
  // Use the surface UV frame even when affine sampling or snapping changes the lookup.
  vec3 dpdx=dFdx(v_world),dpdy=dFdy(v_world);
  vec3 geometricNormal=normalize(cross(dpdx,dpdy));
  vec3 normalSight=${n?"u_semanticOn&&u_semanticOrtho?u_semanticBack:u_surfaceEye-v_world":"u_surfaceEye-v_world"};
  if(dot(geometricNormal,normalSight)<0.0)geometricNormal=-geometricNormal;
  vec2 scaleUV=u_uvSlip?u_uvTransform.xy:vec2(1);
  vec2 uvDx=dFdx(v_texel)*scaleUV,uvDy=dFdy(v_texel)*scaleUV;
  `:""}
  ${l?"vec3 texelRestX=dFdx(v_rest),texelRestY=dFdy(v_rest);":""}
  ${r?"vec2 simUVx=dFdx(v_simUV),simUVy=dFdy(v_simUV);vec3 simRestX=dFdx(v_rest),simRestY=dFdy(v_rest);":""}
  ${y?"vec3 restX=dFdx(v_rest),restY=dFdy(v_rest),worldX=dFdx(v_world),worldY=dFdy(v_world);vec2 texX=dFdx(v_texel),texY=dFdy(v_texel);":""}
  ${S?`if(u_tileAlpha!=0||u_tileWrap${n?"&&!u_semanticOn":""})ink=tileInk;
  bool tileHide=u_tileAlpha==3?ink.a<tileThreshold(gl_FragCoord.xy):
    ink.a<(u_tileAlpha==2?u_tileCutoff:.5);`:"bool tileHide=ink.a<.5;"}
  if(tileHide||dot(u_arrivalPlane,vec4(v_world,1.0))<0.0||dot(u_splatPlane,vec4(v_camera,1.0))<0.0)discard;
  ${a?"float margin=sectionMargin(v_world,v_depth); if(margin<0.0)discard;":""}
  ${b?"color=vec4(v_world,v_marks.x);depth=vec4(v_rest,1);return;":""}
  if(u_filterMatte){color=vec4(vec3(u_filterSoftness),1);depth=vec4(0);water=vec4(0);return;}
  float d=clamp((v_depth-u_range.x)/(u_range.y-u_range.x),0.0,1.0);
  float fog=u_range.z<1.0?smoothstep(u_range.z,1.0,d)*u_range.w:0.0;
  ${g==="multiply"?"ink.rgb*=clamp(v_cornerTint.rgb,0.0,1.0);":g==="midpoint"?`
    vec3 tintShift=2.0*clamp(v_cornerTint.rgb,0.0,1.0)-1.0;
    ink.rgb+=tintShift*mix(1.0-ink.rgb,ink.rgb,lessThan(tintShift,vec3(0.0)));`:g?"ink.rgb=clamp(v_cornerTint.rgb+ink.rgb*(1.0-clamp(v_cornerTint.a,0.0,1.0)),0.0,1.0);":""}
  vec3 mark=vec3(0.0), rgb=ink.rgb;
  ${S?"bool receivesLight=u_tileAlpha==0||u_tileLit;":"const bool receivesLight=true;"}
  ${q?"vec3 irradiance=vec3(0);for(int i=0;i<32;i++){if(i>=u_surfaceLightCount)break;irradiance+=texelFetch(u_surfaceLit,ivec3(ivec2(v_light),i),0).rgb;}if(receivesLight)rgb=eSRGB(min(vec3(1),eLinear(rgb)*(vec3(1)+irradiance)));":""}
  ${H?`
  vec4 map=${ee?"u_surfaceNormals&&u_hasSurfaceNormalMap?texelFetch(u_surfaceNormalMap,ivec2(texel),0):vec4(0)":"vec4(0)"};
  ${n?"if(u_semanticOn)map=u_semanticNormals&&u_surfaceNormals?vec4(detail.rgb,1):vec4(0);":""}
  ${S?`if(u_tileWrap){
    vec2 period=floor((tileUV-vec2(u_tileWrapRect.xy))/vec2(u_tileWrapRect.zw));
    vec2 signFlip=mix(vec2(1),1.-2.*mod(period,2.),equal(u_tileWrapModes,ivec2(3)));
    map.xy=(128.+(map.xy*255.-128.)*signFlip)/255.;
  }`:""}
  vec3 base=geometricNormal;
  ${B?`if(dot(v_shadingNormal,v_shadingNormal)>1e-12){
    base=normalize(v_shadingNormal);
    if(dot(base,geometricNormal)<0.0)base=-base;
  }`:""}
  vec3 normal=surfaceNormal(base,dpdx,dpdy,uvDx,uvDy,map,${n?"u_semanticOn":"false"});
  `:""}
  ${l?`
  if(u_semanticOn&&u_texelMaterial&&u_surfaceNormals){
    vec3 local=detail.rgb*255.-128.;
    normal=normalize(texelFrame(dpdx,dpdy)*transpose(texelFrame(texelRestX,texelRestY))*local);
    if(!gl_FrontFacing)normal=-normal;
  }
  `:""}
  ${n?"float sheen=u_semanticSpecular;":""}
  ${r?`
  if(u_semanticOn)simApply(v_simUV,v_rest,geometricNormal,simUVx,simUVy,simRestX,simRestY,dpdx,dpdy,rgb,detail.a,sheen,normal);
  `:""}
  ${f&&r?"vec3 pbrPigment=u_semanticOn&&u_simCount>0?rgb:ink.rgb;":""}
  ${n?"vec3 scanIrradiance=vec3(0),scanHighlight=vec3(0);":""}
  ${o?`
  ${n?"if(u_semanticOn&&(u_scanMaterial||u_texelMaterial))scanIrradiance=eSurfaceLighting(v_world,normal,false,vec3(0),geometricNormal,semanticObserver(v_world),detail.a,sheen,scanHighlight);else":""}
  if(receivesLight)rgb=eSRGB(min(vec3(1),eLinear(rgb)*(vec3(1)+eLighting(v_world,normal,false,vec3(0),geometricNormal))));
  `:""}
  ${n?"if(u_semanticOn&&!u_index&&receivesLight)rgb=semanticFinish(rgb,normal,detail.a,sheen,emission,v_world,scanIrradiance,scanHighlight,captured);":""}
  ${f?`
  if(u_surfacePbr!=0&&receivesLight){
    float det=uvDx.x*uvDy.y-uvDx.y*uvDy.x;
    vec3 tangent=(dpdx*uvDy.y-dpdy*uvDx.y)*sign(det);
    PbrTap taps[4];
    if(pbrSampleSpecular)for(int j=0;j<4;j++){
      vec2 offset=pbrTapOffset(gl_FragCoord.xy,u_pbrArtScale,j);
      vec3 at=v_world+dpdx*offset.x+dpdy*offset.y;
      float coverage=1.0;
      ${a?"if(sectionMargin(at,v_depth)<0.0)coverage=0.0;":""}
      taps[j]=PbrTap(at,normal,geometricNormal,u_pbrOrtho?u_pbrBack:u_surfaceEye-at,coverage);
    }
    rgb=pbrShade(u_surfacePbr,${r?"pbrPigment":"ink.rgb"},normal,geometricNormal,tangent,
      u_pbrOrtho?u_pbrBack:u_surfaceEye-v_world,v_world,${E?"v_rest":"v_world"},
      ${n?"u_semanticOn?detail.a:.45,u_semanticOn?metalness:0.,0.,u_semanticOn?emission:vec3(0)":"0.45,0.0,0.0,vec3(0)"},taps);
  }`:""}
  ${S?`
  if(u_tileAlpha!=0&&!u_index){
    float diffuse=1.;
    if(u_tileLit${n?"&&!u_semanticOn":""}${f?"&&u_surfacePbr==0":""})
      diffuse=u_tileIntensity.x+u_tileIntensity.y*max(0.,dot(normal,u_tileLight));
    if(diffuse!=1.||u_tileGain!=0.)rgb=tileDisplay(tileLinear(rgb)*diffuse+tileLinear(ink.rgb)*u_tileGain);
  }`:""}
  ${y?`
  if(v_marks.y>0.0){
    vec3 restN=cross(restX,restY),liveN=cross(worldX,worldY);
    if(length(restN)>1e-12&&length(liveN)>1e-12){
      restN=normalize(restN);
      float det=texX.x*texY.y-texX.y*texY.x;
      vec3 tangent=abs(det)>1e-9 ? (restX*texY.y-restY*texX.y)*sign(det) :
        cross(abs(restN.x)<.8?vec3(1,0,0):vec3(0,1,0),restN);
      rgb=surfaceEngraving(int(v_marks.y),rgb,v_rest,restN,normalize(tangent),normalize(liveN),
        max(length(restX),length(restY)),u_engravingArtScale,0.,vec3(0));
    }
  }`:""}
  ${t?"if(!u_index)rgb=waterPaint(rgb,gl_FragCoord.xy,u_surfaceViewport,v_depth,mark);":""}
  ${s?.media?"if(!u_index)rgb=envMedia(rgb,gl_FragCoord.xy,u_surfaceViewport,v_depth);":""}
  rgb=mix(rgb,u_fog,fog);
  ${a?"rgb=mix(rgb,u_sectionEdge.rgb,sectionInk(margin));":""}
  color=u_index?vec4(float(u_portalCover)):vec4(rgb,1.0);
  depth=vec4(d,0.0,0.0,1.0);water=vec4(mark,1.0);
  ${x?"splitOpaqueSurface(color,gl_FragCoord.z);":""}
  if(u_index&&v_historyId>0){
    depth=vec4(float(v_historyId&255),float((v_historyId>>8)&255),float(v_historyId>>16),255.)/255.;
  }
  if(u_index&&u_graphDepth){float z=round(d*16777215.0);water=vec4(mod(z,256.0),mod(floor(z/256.0),256.0),floor(z/65536.0),255.0)/255.0;}
}`);return oe.set(ue,re),re},pt=function(t){e.activeTexture(e.TEXTURE0+Te);const a=ce.get(t);if(a)e.bindTexture(e.TEXTURE_2D,a);else{const _=h.texture();e.compressedTexImage2D(e.TEXTURE_2D,0,be.COMPRESSED_RGB_S3TC_DXT1_EXT,t.width,t.height,0,t.blocks),ce.set(t,_),w.blockBytes+=t.blocks.byteLength,w.textureBytes+=t.blocks.byteLength}},Zt=function(t,a){if(w.blockBytes=0,w.textureBytes=0,w.geometryBytes=0,Ce)throw new Error("Surface pipeline has been disposed");const _=t?.revision??0,o=t?.geometryRevision??0;if(ve===t&&J===_&&pe===o&&de===t.vertices&&he===a&&Ie===t.normalPixels&&$e===t.cornerNormals&&Me===t.cornerTints&&Oe===t.width&&Ve===t.height)return;if(!t||!(t.vertices instanceof Float32Array)||t.vertices.length%15||!Number.isSafeInteger(t.width)||t.width<1||!Number.isSafeInteger(t.height)||t.height<1||!(t.pixels instanceof Uint8Array)||t.pixels.length!==t.width*t.height*4||t.normalPixels!==void 0&&(!(t.normalPixels instanceof Uint8Array)||t.normalPixels.length!==t.pixels.length)||t.cornerNormals!==void 0&&(!(t.cornerNormals instanceof Float32Array)||t.cornerNormals.length!==t.vertices.length/5*3)||t.cornerTints!==void 0&&(!(t.cornerTints instanceof Float32Array)||t.cornerTints.length!==t.vertices.length/5*(t.tintBlend?4:3))||!Number.isSafeInteger(_)||_<0||!Number.isSafeInteger(o)||o<0)throw new RangeError("Invalid sprite surface atlas");if(Math.max(t.width,t.height)>e.getParameter(e.MAX_TEXTURE_SIZE))throw new RangeError("Surface atlas exceeds GPU size limit");const s=ve!==t||Oe!==t.width||Ve!==t.height;if(s||de!==t.vertices){if(!t.vertices.every(Number.isFinite))throw new RangeError("Invalid sprite surface geometry");e.bindBuffer(e.ARRAY_BUFFER,De),e.bufferData(e.ARRAY_BUFFER,t.vertices,o?e.DYNAMIC_DRAW:e.STATIC_DRAW),w.geometryBytes=t.vertices.byteLength}if(!s&&de===t.vertices&&pe!==o){const n=Wt?.(t,pe),r=n?.length?Math.min(...n.map(f=>f.first)):0,c=n?.length?Math.max(...n.map(f=>f.first+f.count)):t.vertices.length/5,l=t.vertices.subarray(r*5,c*5);if(!l.every(Number.isFinite))throw new RangeError("Invalid sprite surface geometry");e.bindBuffer(e.ARRAY_BUFFER,De),e.bufferSubData(e.ARRAY_BUFFER,r*20,l),w.geometryBytes=l.byteLength}if(t.cornerNormals&&(s||$e!==t.cornerNormals)){if(!t.cornerNormals.every(Number.isFinite))throw new RangeError("Invalid surface corner normals");Le??=h.allocate("Buffer"),e.bindBuffer(e.ARRAY_BUFFER,Le),e.bufferData(e.ARRAY_BUFFER,t.cornerNormals,o?e.DYNAMIC_DRAW:e.STATIC_DRAW),w.geometryBytes+=t.cornerNormals.byteLength}if(t.cornerTints&&(s||Me!==t.cornerTints)){if(!t.cornerTints.every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw new RangeError("Invalid surface corner tints");Pe??=h.allocate("Buffer"),e.bindBuffer(e.ARRAY_BUFFER,Pe),e.bufferData(e.ARRAY_BUFFER,t.cornerTints,e.STATIC_DRAW),w.geometryBytes+=t.cornerTints.byteLength}let d=0,m=0,v=t.width,x=t.height;if(!s&&J!==_){const n=ae?.(t,J);n?.length&&(d=Math.min(...n.map(r=>r.x)),m=Math.min(...n.map(r=>r.y)),v=Math.max(...n.map(r=>r.x+r.width))-d,x=Math.max(...n.map(r=>r.y+r.height))-m)}function b(n,r){if(r){e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,t.width,t.height,0,e.RGBA,e.UNSIGNED_BYTE,n),w.textureBytes+=n.byteLength;return}const c=v*x*4;xe.length<c&&(xe=new Uint8Array(c));for(let l=0;l<x;l++)xe.set(n.subarray(((m+l)*t.width+d)*4,((m+l)*t.width+d+v)*4),l*v*4);e.texSubImage2D(e.TEXTURE_2D,0,d,m,v,x,e.RGBA,e.UNSIGNED_BYTE,xe.subarray(0,c)),w.textureBytes+=c}e.activeTexture(e.TEXTURE0+6),(s||he!==a||J!==_)&&(e.bindTexture(e.TEXTURE_2D,ke),a?(e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),w.textureBytes+=4):b(t.pixels,s||he!==a));const y=Ie!==t.normalPixels;t.normalPixels&&(s||y||J!==_)&&(e.activeTexture(e.TEXTURE0+24),Xe??=h.texture(),e.bindTexture(e.TEXTURE_2D,Xe),b(t.normalPixels,s||y)),ve=t,de=t.vertices,he=a,Ie=t.normalPixels,$e=t.cornerNormals,Me=t.cornerTints,J=_,pe=o,Oe=t.width,Ve=t.height},Jt=function(t,a,_,o){const s=(a?.key??"")+"|"+(_?.key??"")+"|"+Number(o),d=t.geometryRevision??0,m=t.surfaceCharts??[],v=!t.sceneMeshId||m.some(r=>!r.rest);if(je&&At===t&&Et===s&&(!v||d===wt))return;const x=t.vertices.length/5,b=o?7:5,y=new Float32Array(x*b);let n=0;for(let r=0;r<x;r++){for(;m[n]?.end<=r;)n++;const c=m[n]?.first<=r?m[n]:void 0,l=(r-(c?.first??0))*3,f=r*b;if(y.set(c?.rest?.subarray(l,l+3)??t.vertices.subarray(r*5,r*5+3),f),y[f+3]=a?.select(c?.objectId,c?.materialId)??0,y[f+4]=_?.mesh(c)??0,o&&c){const{x:A,y:E,width:B,height:g}=c.region,S=(r-c.first)*2;y[f+5]=c.uv?.[S]??(t.vertices[r*5+3]-A-.5)/Math.max(1,B-1),y[f+6]=c.uv?.[S+1]??(t.vertices[r*5+4]-E-.5)/Math.max(1,g-1)}}je??=h.allocate("Buffer"),e.bindVertexArray(me),e.bindBuffer(e.ARRAY_BUFFER,je),e.bufferData(e.ARRAY_BUFFER,y,v?e.DYNAMIC_DRAW:e.STATIC_DRAW),e.vertexAttribPointer(3,3,e.FLOAT,!1,b*4,0),e.vertexAttribPointer(4,2,e.FLOAT,!1,b*4,12),o&&e.vertexAttribPointer(5,2,e.FLOAT,!1,b*4,20),At=t,Et=s,wt=d},Qt=function(t,a,_){const o=a.frame.emitterSurfaceResolution??16;if(!Number.isSafeInteger(o)||o<4||o>64)throw new RangeError("Surface light resolution must be 4..64");const s=Math.min(64,Math.floor(e.getParameter(e.MAX_TEXTURE_SIZE)/o));if(ze!==t.vertices||qe!==(t.geometryRevision??0)||Tt!==o){Tt=o,Q=t.vertices.length/15,z=new Float32Array(Q*9);const r=new Float32Array(Q*6);for(let c=0;c<Q;c++){const l=c%s*o,f=Math.floor(c/s)*o;for(let A=0;A<3;A++)z.set(t.vertices.subarray(c*15+A*5,c*15+A*5+3),c*9+A*3),r.set([l+.5+(A===1?o-1:0),f+.5+(A===2?o-1:0)],c*6+A*2)}e.bindBuffer(e.ARRAY_BUFFER,yt),e.bufferData(e.ARRAY_BUFFER,z,e.DYNAMIC_DRAW),e.bindBuffer(e.ARRAY_BUFFER,Rt),e.bufferData(e.ARRAY_BUFFER,r,e.DYNAMIC_DRAW),ze=t.vertices,qe=t.geometryRevision??0}const d=_t(_);let m=0;for(let r=0;r<z.length;r+=9){const c=z.subarray(r,r+3),l=[0,1,2].map(E=>z[r+3+E]-c[E]),f=[0,1,2].map(E=>z[r+6+E]-c[E]),A=[l[1]*f[2]-l[2]*f[1],l[2]*f[0]-l[0]*f[2],l[0]*f[1]-l[1]*f[0]];m=Math.imul(m,31)+(A.reduce((E,B,g)=>E+B*(d[g]-c[g]),0)<0?1:0)|0}const v=[ze,qe,a.shadow,a.cutoutRevision,o],x=(r,c)=>r?.length===c.length&&c.every((l,f)=>l===r[f]);if(x(Ye,v)&&x(We,a.rows)&&m===Ge){e.activeTexture(e.TEXTURE0+24),e.bindTexture(e.TEXTURE_2D_ARRAY,W);return}let b=!x(Ye,v)||m!==Ge;const y=We;if(Ye=v,We=a.rows.slice(),Ge=m,!W){W=h.allocate("Texture"),e.activeTexture(e.TEXTURE0+24),e.bindTexture(e.TEXTURE_2D_ARRAY,W);for(const r of[e.TEXTURE_MIN_FILTER,e.TEXTURE_MAG_FILTER])e.texParameteri(e.TEXTURE_2D_ARRAY,r,e.NEAREST);for(const r of[e.TEXTURE_WRAP_S,e.TEXTURE_WRAP_T])e.texParameteri(e.TEXTURE_2D_ARRAY,r,e.CLAMP_TO_EDGE)}xt??=h.allocate("Framebuffer"),e.activeTexture(e.TEXTURE0+24),e.bindTexture(e.TEXTURE_2D_ARRAY,W);const n=[s*o,Math.max(1,Math.ceil(Q/s))*o];if(n[1]>e.getParameter(e.MAX_TEXTURE_SIZE))throw new RangeError("Surface lighting charts exceed the GPU atlas budget");if(G[0]!==n[0]||G[1]!==n[1]||G[2]!==a.count){if(n[0]*n[1]*a.count>16777216)throw new RangeError("Surface lighting cache exceeds its texel budget");e.texImage3D(e.TEXTURE_2D_ARRAY,0,e.RGBA16F,...n,Math.max(1,a.count),0,e.RGBA,e.FLOAT,null),G=[...n,a.count],b=!0}if(e.bindFramebuffer(e.FRAMEBUFFER,xt),e.framebufferTextureLayer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,W,0,0),e.drawBuffers([e.COLOR_ATTACHMENT0]),e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE)throw new Error("Surface lightmap target is incomplete");ye??=h.program(`#version 300 es
precision highp float;layout(location=0)in vec3 a_a;layout(location=1)in vec3 a_b;layout(location=2)in vec3 a_c;uniform vec2 u_lightSize;uniform float u_lightResolution;uniform int u_lightColumns;uniform vec3 u_surfaceEye;out vec3 v_world;flat out vec3 v_normal;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 uv=(q*u_lightResolution-.5)/(u_lightResolution-1.0);v_world=a_a+(a_b-a_a)*uv.x+(a_c-a_a)*uv.y;v_normal=normalize(cross(a_b-a_a,a_c-a_a));if(dot(v_normal,u_surfaceEye-a_a)<0.0)v_normal=-v_normal;vec2 tile=vec2(gl_InstanceID%u_lightColumns,gl_InstanceID/u_lightColumns)*u_lightResolution;gl_Position=vec4((tile+q*u_lightResolution)/u_lightSize*2.0-1.0,0,1);}`,`#version 300 es
precision highp float;${Ct}
in vec3 v_world;flat in vec3 v_normal;out vec4 color;void main(){color=vec4(eLighting(v_world,v_normal,false,vec3(0)),1);}`),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),e.viewport(0,0,G[0],G[1]),e.useProgram(ye.p),ye.set({...a.uniforms,u_lightSize:G.slice(0,2),u_lightColumns:s,u_lightResolution:o,u_surfaceEye:d}),e.bindVertexArray(bt);for(let r=0;r<a.count;r++)!b&&x(y?.subarray(r*44,r*44+44),a.rows.subarray(r*44,r*44+44))||(e.framebufferTextureLayer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,W,0,r),e.clearBufferfv(e.COLOR,0,[0,0,0,0]),ye.set({u_ePick:r+1}),e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,Q))},Bt=function(t){let a=Re.get(t);if(!a){let s=function(v,x){e.activeTexture(e.TEXTURE0+v);const b=h.texture();return e.texImage2D(e.TEXTURE_2D,0,e.RGBA32UI,_+1,o+1,0,e.RGBA_INTEGER,e.UNSIGNED_INT,x),w.textureBytes+=x.byteLength,b};const{width:_,height:o}=t.rect,d=s(L[0],t.totals),m=t.accents?s(L[1],t.accents):d;a=[d,m],Re.set(t,a)}for(let _=0;_<L.length;_++)e.activeTexture(e.TEXTURE0+L[_]),e.bindTexture(e.TEXTURE_2D,a[_])},Ut=function(t){e.activeTexture(e.TEXTURE0+St);let a=Ae.get(t);if(a){e.bindTexture(e.TEXTURE_2D_ARRAY,a);return}a=h.allocate("Texture"),Ae.set(t,a),e.bindTexture(e.TEXTURE_2D_ARRAY,a),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MIN_FILTER,e.NEAREST_MIPMAP_NEAREST),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MAG_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D_ARRAY,e.TEXTURE_MAX_LEVEL,t.levels.length-1);for(const[_,{width:o,height:s,rgba:d}]of t.levels.entries())e.texImage3D(e.TEXTURE_2D_ARRAY,_,e.RGBA8,o,s,t.captured?4:3,0,e.RGBA,e.UNSIGNED_BYTE,d),w.textureBytes+=d.byteLength},er=function(t,{lighting:a,environment:_,view:o,projection:s,range:d,fog:m,index:v=!1,graphDepth:x=!1,glassLayers:b=!1,portalCover:y=!1,arrivalPlane:n=[0,0,0,0],clip:r=[0,0,0,0],water:c,wet:l,width:f=1,height:A=1,paletteSampling:E,surfaceNormals:B=!0,sceneryBlockTextures:g=!0,semanticMipmaps:S=!0,scanFrame:q,simulationLayers:ee,eye:j,back:te=[0,0,1],ortho:H,sun:ue,tilesetLight:re,samplingScale:ie=1,geometryCode:Nt=0,partGrid:tr=[1,1],section:Dt,anchors:ne,engraving:Ke,coverageFilter:$,historyFirst:rr=0,pbr:D,pbrUniforms:ir,bindPbr:nr}){const K=t?.blockTextures,we=K&&K.revision===t.revision&&g&&!t[Yt]?.ranges.length&&(be===void 0?be=e.getExtension("WEBGL_compressed_texture_s3tc"):be),P=we?K.ranges:void 0;if(ht!==K||!we&&ce.size){for(const i of ce.values())h.free(i);ce.clear(),ht=K}Zt(t,!!(we&&K.complete)),w.blockMode=K?we?"native-bc1":"decoded-rgba":void 0;const U=t.semanticMipmaps,Ze=t.tilesetMaterials,Je=t.tileWraps,V=!!(Ze||Je),Be=!!U?.some(i=>i.objectTexels),kt=!v&&!$&&U?.find(i=>ee?.get(i.simulation)?.active),M=!!kt;if(He.start(t),Ft!==t||gt!==U){for(const i of Ae.values())h.free(i);Ae.clear(),Ft=t,gt=U}if(E!==!1&&t.paletteSampling!==void 0&&(!ft||!mt))throw new TypeError("Palette-filtered surfaces need SpriteSurface.samplingPlan and samplingGLSL");if(t.projectionRanges!==void 0&&!vt)throw new TypeError("Styled surface projection needs SpriteSurface.projectionPlan");const Se=vt?.(t)??[],It=E===!1?null:ft?.(t),Qe=new Set((It??[]).map(i=>i.filter).filter(Boolean));for(const[i,u]of Re)if(!Qe.has(i)){for(const N of new Set(u))h.free(N);Re.delete(i)}const et=Qe.size>0,se=!!(a?.active&&!v&&!$),Fe=!!(t.cornerNormals&&B&&!v&&!$),$t=t.cornerTints&&!v&&!$&&!ne,ar=$t?t.tintBlend??"multiply":null,le=se&&!!(Fe||t.normalPixels||M||Be||U?.some(i=>i.chain.scan));if(le||V&&!se)e.activeTexture(e.TEXTURE0+24),e.bindTexture(e.TEXTURE_2D,t.normalPixels?Xe:ke);else if(se){const i=e.getParameter(e.DRAW_FRAMEBUFFER_BINDING),u=e.getParameter(e.VIEWPORT),N=e.isEnabled(e.BLEND),F=e.isEnabled(e.DEPTH_TEST);Qt(t,a,o),e.bindFramebuffer(e.FRAMEBUFFER,i),e.viewport(...u),N?e.enable(e.BLEND):e.disable(e.BLEND),F?e.enable(e.DEPTH_TEST):e.disable(e.DEPTH_TEST)}e.activeTexture(e.TEXTURE0+6),e.bindTexture(e.TEXTURE_2D,ke);const X=!$&&!v&&Ke&&t.surfaceCharts?.some(i=>Ke.mesh(i))?Ke:null;(X||ne||M||Be||D?.hasBands)&&Jt(t,ne,X,M),X&&X.bind();const R=Kt(l,Dt,se,le,_,et,Se.length>0,!!Nt,b,!!ne,!!X,!!U,M,!!P,Be,!!D,!!D?.specularSampling,!!D?.hasBands,Fe,ar,V);D&&nr(),e.useProgram(R.p),R.set({u_view:o,u_proj:s,u_range:d,u_fog:m,u_atlas:6,...P&&{u_blockColor:Te},u_frontOnly:!!t.frontOnly,...V&&{u_tileScale:ie,u_tileLight:re.direction,u_tileIntensity:[re.ambient,re.intensity]},...et&&{u_sampleTotals:L[0],u_sampleAccents:L[1],u_samplingScale:ie},u_surfaceLightCount:a?.count??0,u_surfaceLit:24,...(le||V)&&{u_surfaceNormalMap:24,u_hasSurfaceNormalMap:!!t.normalPixels},...(le||U||D||Fe||V)&&{u_surfaceNormals:B,u_surfaceEye:j??_t(o)},...D&&{...ir,u_pbrOrtho:!!H,u_pbrBack:te,u_pbrArtScale:ie},...U&&{u_semanticAtlas:St,u_semanticLevels:S!==!1,u_semanticScale:ie,u_semanticEye:j??_t(o),u_semanticBack:te,u_semanticOrtho:!!H},...M&&{u_simMasks:Ee},u_index:+v,u_historyFirst:rr,u_filterMatte:!!$,u_glassBoundary:13,u_graphDepth:x,u_portalCover:y,u_arrivalPlane:n,u_splatPlane:r,u_surfaceViewport:[f,A],u_geometryCode:Nt,u_partGrid:tr,...X&&{...X.uniforms,u_engravingArtScale:ie},...c,...Dt,..._?.uniforms,...a?.uniforms}),U&&Ut(U[0].chain);let Mt;P&&(e.activeTexture(e.TEXTURE0+Te),Mt=e.getParameter(e.TEXTURE_BINDING_2D),pt(P[0].texture));let Lt;if(M){e.activeTexture(e.TEXTURE0+Ee),Lt=e.getParameter(e.TEXTURE_BINDING_2D);const i=kt.simulation;He.bind(i,ee.get(i),B)}const Pt=()=>{P&&(e.activeTexture(e.TEXTURE0+Te),e.bindTexture(e.TEXTURE_2D,Mt)),M&&(e.activeTexture(e.TEXTURE0+Ee),e.bindTexture(e.TEXTURE_2D,Lt))};if(e.bindVertexArray(me),Fe?(e.bindBuffer(e.ARRAY_BUFFER,Le),e.enableVertexAttribArray(6),e.vertexAttribPointer(6,3,e.FLOAT,!1,12,0)):e.disableVertexAttribArray(6),$t){e.bindBuffer(e.ARRAY_BUFFER,Pe),e.enableVertexAttribArray(7);const i=t.tintBlend?4:3;e.vertexAttribPointer(7,i,e.FLOAT,!1,i*4,0)}else e.disableVertexAttribArray(7);for(const[i,u]of[[3,X||ne||M||Be||D?.hasBands],[4,X||ne],[5,M]])u?e.enableVertexAttribArray(i):e.disableVertexAttribArray(i);se&&!le?e.enableVertexAttribArray(2):e.disableVertexAttribArray(2);let tt=0;function Xt(i,u){if(!Se.length){e.drawArrays(e.TRIANGLES,i,u-i);return}for(;i<u;){for(;Se[tt]?.end<=i;)tt++;const N=Se[tt],F=N?.first<=i?N:null,k=Math.min(u,(F?F.end:N?.first)??u);R.set({u_affine:F?.affine??!1,u_vertexSnap:(F?.vertexSnap??0)*ie,...F?.affine&&{u_projectionBounds:F.bounds}}),e.drawArrays(e.TRIANGLES,i,k-i),i=k}}let rt=0,it=0,nt=0,at=0,ot=0;function ge(i,u){if(!$&&!U&&!P&&!D&&!V){Xt(i,u);return}const N=$||D?t.surfaceCharts??[]:[];for(;i<u;){for(;N[rt]?.end<=i;)rt++;for(;U?.[it]?.end<=i;)it++;const F=N[rt],k=F?.first<=i?F:null,p=U?.[it],C=p?.first<=i?p:null;for(;P?.[nt]?.end<=i;)nt++;const ct=P?.[nt],Z=ct?.first<=i?ct:null;for(;Ze?.[at]?.end<=i;)at++;const ut=Ze?.[at],fe=ut?.first<=i?ut:null;for(;Je?.[ot]?.end<=i;)ot++;const st=Je?.[ot],Ne=st?.first<=i?st:null,Vt=Math.min(u,(Ne?Ne.end:st?.first)??u,(fe?fe.end:ut?.first)??u,(k?k.end:F?.first)??u,(C?C.end:p?.first)??u,(Z?Z.end:ct?.first)??u);if(fe){const{x:T,y:I,width:Y,height:lt}=fe.region,O=fe.settings;R.set({u_tileAlpha:["opaque","mask","blend"].indexOf(O.alphaMode)+1,u_tileFrontOnly:O.sidedness==="front",u_tileLit:O.lighting==="lit",u_tileCutoff:O.alphaCutoff,u_tileGain:O.emissiveGain,u_tileMinLinear:O.minFilter==="linear",u_tileMagLinear:O.magFilter==="linear",u_tileBounds:[T,I,T+Y-1,I+lt-1]})}else V&&R.set({u_tileAlpha:0,u_tileFrontOnly:!1});if(Ne){const{start:T,size:I,modes:Y,scale:lt,phase:O}=Ne.mapping;R.set({u_tileWrap:!0,u_tileWrapRect:[...T,...I],u_tileWrapModes:Y,u_tileWrapScale:lt,u_tileWrapPhase:O})}else V&&R.set({u_tileWrap:!1});if(Z?(pt(Z.texture),R.set({u_blockOn:!0,u_blockOrigin:[Z.region.x,Z.region.y],u_blockTint:Z.tint})):P&&R.set({u_blockOn:!1}),$&&R.set({u_filterSoftness:$.at(k?.materialId)}),D&&R.set({u_surfacePbr:D.surface(k)*(D.shadows?.receivesSurface(k)===!1?-1:1)}),C){const{chain:T,region:I}=C,Y=(C.objectTexels||C.liveLight)&&ue;Ut(T),R.set({u_semanticOn:!0,u_semanticRect:[I.x,I.y,I.width,I.height],u_semanticMax:T.levels.length-1,u_semanticStrength:T.emissionStrength,u_semanticLight:Y?.direction??T.rule.light,u_semanticSpecular:T.rule.specular,u_semanticAmbient:Y?.ambient??T.rule.ambient,u_semanticNormals:T.normal,u_texelMaterial:!!C.objectTexels,u_texelSun:!!Y,u_texelSunIntensity:Y?.intensity??1,u_scanMaterial:!!T.scan,u_scanCaptured:T.captured,u_scanDaylight:q?.daylight??!0,u_scanAppearance:q?.appearance??0,...T.captured&&{u_scanSourceView:T.scan.sourceView,u_scanAngles:T.scan.angles}})}else U&&R.set({u_semanticOn:!1});if(M){const T=C?.simulation,I=ee.get(T);R.set(I?.active?He.bind(T,I,B):{u_simCount:0})}Xt(i,Vt),i=Vt}}if(et){const i=L.map(u=>(e.activeTexture(e.TEXTURE0+u),e.getParameter(e.TEXTURE_BINDING_2D)));try{let u=Qe.values().next().value;Bt(u);for(const{first:N,end:F,shift:k,filter:p}of It)p&&p!==u&&(Bt(p),u=p),R.set({u_uvSlip:!!k,...k&&{u_uvTransform:k.transform,u_uvBounds:k.bounds},u_paletteSampling:!!p,...p&&{u_sampleRegion:[p.rect.x,p.rect.y,p.rect.width,p.rect.height],u_sampleRule:[p.rule.alphaCoverage,p.rule.protectCoverage,p.rule.tieTolerance],u_sampleCount:p.colors.length,...p.swatches.length&&{u_sampleSwatches:p.swatches},u_protectCount:p.rule.protect.length,...p.highlights.length&&{u_sampleProtected:p.highlights}}}),ge(N,F)}finally{for(let u=0;u<L.length;u++)e.activeTexture(e.TEXTURE0+L[u]),e.bindTexture(e.TEXTURE_2D,i[u]);Pt(),e.activeTexture(e.TEXTURE0)}return}const Ue=t[Yt],or=Ue?.vertices===t.vertices&&Ue.width===t.width&&Ue.height===t.height?Ue.ranges:[];let _e=0;for(const{first:i,end:u,transform:N,bounds:F}of or)i>_e&&(R.set({u_uvSlip:!1}),ge(_e,i)),R.set({u_uvSlip:!0,u_uvTransform:N,u_uvBounds:F}),ge(i,u),_e=u;const Ot=ve.vertices.length/5;_e<Ot&&(R.set({u_uvSlip:!1}),ge(_e,Ot)),Pt(),e.activeTexture(e.TEXTURE0)};const oe=dt?.cache??new Map,Ht=dt?.program??h.program,me=h.allocate("VertexArray"),De=h.allocate("Buffer"),ke=h.texture();e.bindVertexArray(me),e.bindBuffer(e.ARRAY_BUFFER,De),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,3,e.FLOAT,!1,20,0),e.enableVertexAttribArray(1),e.vertexAttribPointer(1,2,e.FLOAT,!1,20,12),e.bindVertexArray(null);let ve,de,he,Ie,$e,Me,Le,Pe,Xe,J=-1,pe=-1,Oe=0,Ve=0,Ce=!1,xe=new Uint8Array(0);const w={textureBytes:0,geometryBytes:0,blockBytes:0},Te=7,ce=new Map;let be,ht,ye,W,xt,G=[],Ye,We,Ge,ze,qe,z,Q,Tt;const bt=h.allocate("VertexArray"),yt=h.allocate("Buffer"),Rt=h.allocate("Buffer");e.bindVertexArray(me),e.bindBuffer(e.ARRAY_BUFFER,Rt),e.enableVertexAttribArray(2),e.vertexAttribPointer(2,2,e.FLOAT,!1,8,0),e.bindVertexArray(bt),e.bindBuffer(e.ARRAY_BUFFER,yt);for(let t=0;t<3;t++)e.enableVertexAttribArray(t),e.vertexAttribPointer(t,3,e.FLOAT,!1,36,t*12),e.vertexAttribDivisor(t,1);e.bindVertexArray(null);let je,At,Et,wt;const Re=new Map,L=[1,2],St=5,Ae=new Map,Ee=11,He=mr(e,h,Ee);let Ft,gt;return{draw:er,get stats(){return{...w}},dispose(){Ce||(Ce=!0,h.dispose())}}}catch(oe){throw h.dispose(),oe}}export{wr as createSurfacePipeline};
