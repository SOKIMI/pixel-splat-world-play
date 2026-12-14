import{gaussianFilter as ce}from"./gaussian-filter.js";import{filterMatte as le}from"./coverage-filter.js";import{markVertexUniforms as se,markVertex as fe,markFragmentUniforms as ue,markSplatWrite as pe,markResolve as de}from"./rest-marks.js";import{gaussianProxyVertex as ve,gaussianProxyFragment as he}from"./gaussian-part-proxies.js";import{gaussianHarmonicGLSL as _e}from"./gaussian-harmonics.js";import{surfaceOrderVertex as me,surfaceOrderFragment as xe}from"./surface-order.js";import{gaussianMaterialVertex as ge,gaussianMaterialFragment as ye,gaussianMaterialCoverage as be}from"./gaussian-materials.js";import{engravingVertexUniforms as we,engravingVertex as ke,engravingFragment as ze}from"./engraving-shaders.js";import{waterGLSL as M}from"./water-optics.js";import{environmentMediaSource as G}from"./environment-shaders.js";import{coverageSource as Fe,policyUniforms as N,maskUniforms as V,maskVaryings as J,maskFragment as Se,maskVertex as Ae,ownerMaskWrite as Ce}from"./contribution-shaders.js";const g=64,ee=`
vec3 axialPosition(vec2 pixel, float axial, vec2 size) {
  vec2 screen = (pixel * 2.0 / size - 1.0) / vec2(u_proj[0][0], u_proj[1][1]);
  return vec3(screen * (u_ortho > 0.5 ? 1.0 : axial), -axial);
}`,te=`
float pixelStyleThreshold(int mode, ivec2 p) {
  const float ordered[16] = float[16](0.0,8.0,2.0,10.0,12.0,4.0,14.0,6.0,3.0,11.0,1.0,9.0,15.0,7.0,13.0,5.0);
  if (mode == 1) return (ordered[(p.x & 3) + ((p.y & 3) << 2)] + 0.5) / 16.0;
  if (mode == 2) return ((p.x + p.y) & 1) != 0 ? 0.75 : 0.25;
  return (float((p.x + p.y) & 3) + 0.5) / 4.0;
}
`,E=`
uniform highp sampler2D u_relight;
vec4 relightAt(int row) { return texelFetch(u_relight, ivec2(row & 511, row >> 9), 0); }
`;function Ne(s,r,{water:n=!1,airPockets:L=!1,layered:T=!1,atlas:z=!1,portal:o=!1,instances:v=!1,contributions:y=!1,masked:p=!1,textured:f=!1,layeredGlass:c=!1,coverageRules:i,materialStyles:u=!1,environment:b=!1,emitterFog:C=!1,relighting:w=!1,optical:a=!1,stableDetail:d,cutaway:e,airflow:j,footprints:t=!1,footprintGLSL:$,engraving:F=!1,marks:S=!1,screenPrintGLSL:B,spriteReconstruction:A,facingColors:h=!1,gaussianDegree:P,splatPaint:I=!1,gaussianProxy:_=!1,coverageVote:U=!1,coverageFilter:H=!1,gaussianMaterials:q=!1,surfaceOrder:D=!1,depthMeshProxy:x=!1,gaussianFilter:l=!1,pbr:m,sharedContours:O=!1}={}){if(t&&typeof $!="string")throw new Error("Footprint shaders need SplatFootprints.glsl");const K=i?.coverageStride??4,R=i?.continuousCoverage??1,k=i?.softCoverage??2,oe=i?.nonSurface??2559,Z=i?.continuousVariance??.25,ie=i?.continuousLow??.16,ae=i?.continuousHigh??.3,Q=t?`if(u_idx>3.5){
    if(!footprintPlane||v_coverage==${k}||v_color.a<1.0||g<0.5${a?"||hasOptical":""})discard;
    o=vec4(0.0);od=vec4(0.0);oa=vec4(0.0);return;
  }`:"",Y=`
  if (stat) { for (int i = 0; i < 4; i++) { vec4 h4 = u_hitf[i]; if (h4.w > 0.0 && distance(pos, h4.xyz) < h4.w) color = vec3(1.0, 0.97, 0.88); } }
  else { float ai = float(a_index); for (int i = 0; i < 8; i++) { vec3 f3 = u_fl[i]; if (f3.z > 0.0 && ai >= f3.x && ai < f3.y) color = vec3(1.0, 0.97, 0.88); } }`,X=`
  v_as = (flags & 128) != 0 ? 1.0 : 0.0; v_ast = v_as > 0.5 ? float(((kraw >> 12) & 1) | (((kraw >> 14) & 1) << 1)) : 0.0;
  for (int i = 0; i < 4; i++) { if (i >= u_azn) break; vec4 z4 = u_az[i]; float zm = clamp(0.5 + (z4.w - distance(pos, z4.xyz)) / (2.0 * u_asoft), 0.0, 1.0); if (zm > v_as) { v_as = zm; v_ast = u_azst; } }`,re=`#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D u_data;
${h?h.splatVertexGLSL:""}
${P!==void 0?_e(P):""}
${q?ge:""}
${D?me:""}
${_?ve:""}
${A?"uniform highp sampler2D u_spriteLod; uniform int u_spriteLodCount; flat out int v_spriteLod;":""}
uniform mat4 u_view, u_proj;
uniform bool u_geometryDepth;
uniform vec2 u_viewport;
uniform float u_focal, u_time, u_scale, u_snap, u_dilate, u_near, u_ortho, u_idx;
uniform highp sampler2D u_celNorms;
uniform float u_celOn, u_celNight;
uniform vec3 u_celSunDir;
uniform vec2 u_celChar;
uniform vec4 u_pickBones;  // first & last rigid chunk, rolling chair, box count
uniform vec3 u_pickBoxes[8]; // up to four (centre, half extent) pairs
uniform vec4 u_pickSpot; // placement centre xyz and seat footprint radius
bool ownsPick(vec3 p,float id,bool annex,int kind,float joint){
  if(id>=u_celChar.x&&!annex)return false;
  if(u_pickSpot.w>0. && abs(p.y-u_pickSpot.y)<.085
      && abs(length(p.xz-u_pickSpot.xz)-u_pickSpot.w)<.061)return true;
  if(u_pickBones.w==0.){
    return (kind==12||kind==13) &&
      ((joint>=u_pickBones.x && joint<=u_pickBones.y)||joint==u_pickBones.z);
  }
  for(int i=0;i<4;i++){
    if(float(i)>=u_pickBones.w)break;
    if(all(lessThanEqual(abs(p-u_pickBoxes[i*2]),u_pickBoxes[i*2+1])))return true;
  }
  return false;
}
// Camera-dependent architectural cutaway in world units. No CPU point edits.
uniform vec2 u_district;
uniform vec4 u_growth, u_growthRows, u_landing;
uniform vec4 u_room; // room id, first pane sample, end pane sample, end architecture
uniform vec4 u_viewer; // eye and time of day
uniform vec2 u_seat;
uniform vec4 u_mounted; // attached pegboard and framed print ranges
float cityNoise(float a){return fract(sin(a*13.727+2.1)*4127.82);}
vec3 glassSky(vec3 p,vec3 eye,bool loft){
 vec3 ray=normalize(p-eye);
 vec2 q=(p.xy-(loft?vec2(-.38,2.64):vec2(-.88,3.99)))/(loft?1.5:2.62);
 if(!loft){
   // Dark glass with a reflected pool of desk light and two ceiling highlights.
   vec2 g=q+ray.xy*.36;
   vec3 c=mix(vec3(.213,.245,.406),vec3(.106,.103,.226),smoothstep(-.35,.5,g.y));
   c+=vec3(.34,.134,.065)*pow(max(0.,1.-length((g+vec2(.09,.25))*vec2(1.3,1.7))),2.);
   c+=vec3(.064,.175,.224)*max(0.,1.-length(g-vec2(1.,-.51)));
   float stripe=fract((g.x-g.y*.46)*.67+.33);
   if(stripe<.09||abs(stripe-.116)<.009)c+=vec3(.036,.04,.063);
   vec2 d=abs(g-vec2(.79,.138));d=min(d,abs(g-vec2(-.997,.202)));
   if(d.x<.071&&d.y<.022)c=vec3(1.,.9,.72);
   return c*(1.-.22*u_viewer.w)+vec3(.25,.16,.096)*exp(-13.*length(d));
 }
 vec2 far=q*vec2(.53,.71)+ray.xy*vec2(.94,.74);
 float night=loft?u_viewer.w:.83+.17*u_viewer.w;
 float y=far.y+.54;
 vec3 sky=mix(mix(vec3(.99,.74,.61),vec3(.32,.70,.96),smoothstep(.12,.97,y)),
              mix(vec3(.74,.37,.51),vec3(.085,.11,.32),smoothstep(.1,1.,y)),night);
 vec2 orb=far-vec2(loft?-.09:.67,.13);
 if(length(orb)<.088)sky=mix(vec3(1.,.97,.76),vec3(1.,.88,.59),night);
 else if(night>.4 && cityNoise(floor(far.x*49.)+137.*floor(far.y*52.))>.992)sky=vec3(.84,.91,1.);
 float cloud=sin(far.x*14.)*.018+sin(far.x*29.)*.016;
 if(abs(far.y-cloud-.01)<.023 || abs(far.y-cloud*.52-.22)<.013)sky=mix(sky,vec3(1.,.89,.87),.36-.23*night);
 for(int j=0;j<2;j++){
  float k=float(j);
  vec2 a=q*vec2(.62+.17*k,.8)+ray.xy*(.74-.39*k);
  float u=a.x*(9.-k*3.);
  float h=cityNoise(floor(u)+17.*k);
  float level=-.26-.17*k+h*.30;
  if(a.y<level && fract(u)>.045){
   vec3 c=mix(mix(vec3(.43,.59,.78),vec3(.24,.39,.66),k),mix(vec3(.24,.25,.52),vec3(.105,.115,.265),k),night)+.043*h;
   float row=floor((level-a.y)*23.);
   if(fract(u*4.)<.52&&fract((level-a.y)*23.)<.41&&row>.5&&cityNoise(row*71.+floor(u*4.))>.59)c=mix(vec3(.83,.88,.95),h>.46?vec3(1.,.68,.33):vec3(.47,.78,.95),night);
   sky=c;
  }
 }
 return sky;
}

uniform highp sampler2D u_shadowMap;
uniform mat4 u_shadowVP;
uniform float u_shadowOn, u_shadowStrength, u_shadowWarmth;
uniform vec4 u_moteCenter, u_moteParams, u_moteParams2;
uniform bool u_motionCadence, u_motionWind;
uniform vec4 u_effectTimes, u_effectWind;
uniform vec2 u_waterAndRainTime, u_rainWind; uniform float u_emissiveWind;
${j?.glsl??""}
uniform float u_paintMarker; uniform int u_afterimageStart; flat out int v_paint;
${I?"uniform highp sampler2D u_splatPaintRows; uniform bool u_splatPaintPass; uniform int u_splatPaintCount;":""}
uniform int u_splatCoverage; uniform float u_materialGridScale; flat out int v_coverage;
${d?`uniform vec2 u_detailTexture, u_detailGeometry;
flat out float v_detailGeometry, v_detailTexture;
${d.glsl}`:""}
${w?E+"flat out vec4 v_relight;":""}
${c?"uniform float u_glassTolerance; flat out float v_glassNearDepth;":""}
${a?`uniform highp sampler2D u_optical;
flat out vec4 v_optical;
flat out vec3 v_scatterTint, v_reflectTint;
flat out float v_opticalFog;`:""}
uniform vec4 u_actor; uniform float u_reveal, u_fade; uniform vec3 u_camdir; uniform ivec2 u_dyn;
uniform vec4 u_rev, u_rbox;   // the lit part of the world: centre x, z, sin and cos of the view's turn; then near, far, near half-width, far half-width
uniform vec4 u_sh[16]; uniform int u_shn;
uniform vec4 u_wc[4]; uniform vec4 u_wd[4];   // where a blow is about to land: painted on the ground itself (a disc that fills, or a lane), so grass cannot hide it
uniform vec4 u_hitf[4]; uniform vec3 u_fl[8];   // places just struck (a ball each), and bodies just hurt (a run of splats each): both go white for an instant
uniform highp sampler2D u_eco; uniform highp sampler2D u_bones; uniform float u_ecoOn;   // what the ground remembers, a texel to each unit of it: burnt, burning, frozen, and how high the ground is there   // round shadows: x, z, ground height, radius
uniform highp sampler2D u_debrisScales;
uniform float u_debrisOn, u_compactActors;
uniform vec2 u_season;   // how far autumn, and how far winter, has come
${r?`uniform float u_sampleWithdrawal;
`+r.glsl:""}
uniform vec4 u_born;   // growth you can watch: when the diorama was shown, how fast its clock runs, how long a dab takes to grow, and the loop (0: once)
uniform vec2 u_cut;       // how wide a view is cleared between you and the eye, and how low it reaches
uniform float u_wl, u_slice; uniform vec2 u_lid; uniform vec4 u_pit; uniform vec4 u_portal; uniform vec2 u_pdoor; uniform vec3 u_eye;   // a doorway standing square to z (centre x, sill y, z, and which side of it this place is on), its half-width and height, and where the eye is
uniform vec3 u_fog;
uniform vec4 u_arrivalPlane;
uniform vec4 u_fogp;   // haze start, haze max, depth range near, depth range far
layout(location=0) in vec2 a_corner;
layout(location=1) in int a_index;
${v?"layout(location=2) in int a_instance; uniform highp sampler2D u_instances;":""}
${t?"uniform highp sampler2D u_footprintRows,u_footprintParams; flat out vec4 v_footprintMap; flat out vec2 v_footprintStyle, v_footprintZ; flat out vec4 v_footprintPlane;":""}
uniform bool u_points; flat out vec2 v_extent; out vec2 v_delta; out vec3 v_conic; out vec4 v_color; out float v_depth;
${m?"uniform highp sampler2D u_pbrRows;uniform int u_pbrRowCount;flat out vec4 v_pbrRow,v_pbrPigment;flat out vec3 v_pbrCenter;flat out int v_pbrIndex;":""}
${l?`uniform vec4 u_gaussianFilter;
flat out vec4 v_gaussianX,v_gaussianY,v_gaussianZ;
flat out float v_gaussianGain;
${ce.glsl}`:""}
${o?"flat out vec3 v_portalDepth;":""}
${!o||c||x?"flat out float v_ownerDepth;":""}
${e?"flat out vec4 v_sectionSample;":""}
out float v_gl; out float v_as; out float v_ast; uniform vec4 u_az[4]; uniform int u_azn; uniform float u_asoft, u_azst;
${n&&!o?"flat out float v_waterAxial;":""}
${b?"flat out float v_envAxial;":""}
${s?s.vsDecl:""}// Inked detail (an option, off unless asked for): a dab may carry a 4 by 4 picture of the surface under it. Its two half-axes are
// carried to the screen here and turned inside out, so each pixel can find where on the surface it is looking.
uniform highp sampler2D u_fine; uniform float u_fineOn;
// Carried lights (the game's lantern, things on fire): where each is and how far it reaches, how strong, the palette, and for each palette
// colour the next lighter one of its own family. What is near a light steps up its own colours; nothing is tinted.
uniform vec4 u_lamp[8]; uniform float u_lamps[8]; uniform int u_lampN; uniform float u_lampGain; uniform vec3 u_lpal[${g}]; uniform int u_lup[${g}];
flat out vec4 v_fm; flat out vec4 v_ft; flat out float v_fk; flat out float v_lit; flat out float v_ix;
flat out int v_moteShape; flat out float v_moteGrid; flat out float v_moteArm;
${y||p?`${N}flat out int v_policySlot;`:""}
${p?V+J(f).replaceAll("LOOK_IO","out")+Ae(f):""}
${u?"uniform highp sampler2D u_materialStyles; uniform bool u_materialPatterned, u_materialStylesOn; flat out vec4 v_pixelStyle; flat out float v_pixelFog;":""}
${F?we:""}
${S?se:""}
uniform bool u_preserveSceneY;
uniform vec4 u_explore; uniform vec4 u_path; uniform float u_extraFloor; uniform vec4 u_swing; uniform vec4 u_motion; uniform vec2 u_warm; uniform vec4 u_actorSpan; uniform mat4 u_practical; uniform mat4 u_radiance;
${O?`
uniform int u_contourStage;
layout(location=2) in vec4 a_highBounds;
layout(location=3) in vec4 a_highConic;
layout(location=4) in vec4 a_nativeBounds;
layout(location=5) in vec4 a_nativeConic;
layout(location=6) in vec4 a_contourColor;
layout(location=7) in vec4 a_contourDepth;
layout(location=8) in vec4 a_contourStyle;
out vec4 highBounds, highConic, nativeBounds, nativeConic, contourColor, contourDepth, contourStyle;

void projectGrid(vec2 ndc, vec3 screenCov, bool continuous, bool snap, vec2 viewport,
    float gridScale, out vec4 bounds, out vec4 conic) {
  bounds = conic = vec4(0.0);
  float variance = continuous ? ${Z} * gridScale * gridScale : u_dilate;
  float A = screenCov.x + variance, B = screenCov.y, C = screenCov.z + variance;
  float det = A * C - B * B;
  if (det <= 0.0) return;
  vec2 ext = min(3.0 * sqrt(vec2(A, C)), vec2(2048.0));
  if (snap) { vec2 px = floor((ndc * 0.5 + 0.5) * viewport) + 0.5; ndc = px / viewport * 2.0 - 1.0; }
  if (any(greaterThan(abs(ndc) - ext * 2.0 / viewport, vec2(1.0)))) return;
  bounds = vec4(ndc, ext);
  conic = vec4(vec3(C, -B, A) / det, 1.0);
}
`:""}
void main(){
  ${O?`
  if (u_contourStage >= 2) {
    vec4 bounds = u_contourStage == 2 ? a_highBounds : a_nativeBounds;
    vec4 conic = u_contourStage == 2 ? a_highConic : a_nativeConic;
    if (conic.w == 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    v_conic = conic.xyz;
    v_delta = a_corner * bounds.zw;
    v_color = a_contourColor;
    v_depth = a_contourDepth.x;
    v_lit = a_contourDepth.y;
    v_gl = a_contourDepth.z;
    v_paint = int(a_contourDepth.w);
    v_ix = a_contourStyle.x;
    v_coverage = int(a_contourStyle.y);
    v_as = a_contourStyle.z;
    v_ast = a_contourStyle.w;
    v_ownerDepth = 0.0;
    v_fm = v_ft = vec4(0.0);
    v_fk = -1.0;
    ${d?"v_detailGeometry = v_detailTexture = 1.0;":""}
    gl_Position = vec4(bounds.xy + a_corner * (bounds.zw * 2.0 / u_viewport), 0.0, 1.0);
    return;
  }
  highConic = nativeConic = vec4(0.0);
  `:""}
  int record = a_index;
  ${v?`ivec2 inst = ivec2((a_instance & 15) * 16, a_instance >> 4);
  vec4 meta;
  if (a_instance != 0) {
    meta = texelFetch(u_instances, inst + ivec2(3, 0), 0);
    record += int(meta.x);
  }`:""}
  int row = record >> 9, col = (record & 511) << 2; v_ix = float(a_index);
  ${A?`v_spriteLod=a_index<u_spriteLodCount
    ? int(texelFetch(u_spriteLod,ivec2((a_index&511)>>2,a_index>>9),0)[a_index&3]) : 0;`:""}
  ${_?`
  int proxyIndex=a_index;
  v_gaussianProxy=proxyIndex<u_gaussianProxyCount
    ? int(texelFetch(u_gaussianProxyRows,ivec2((proxyIndex>>2)&511,proxyIndex>>11),0)[proxyIndex&3]) : 0;
  if (v_gaussianProxy<0) { gl_Position=vec4(2,2,2,1); return; }
  `:""}
  vec4 t0 = texelFetch(u_data, ivec2(col, row), 0);
  vec4 t1 = texelFetch(u_data, ivec2(col + 1, row), 0);
  vec4 t2 = texelFetch(u_data, ivec2(col + 2, row), 0);
  vec4 t3 = ${v?"a_instance != 0 ? vec4(0.0) : ":""}texelFetch(u_data, ivec2(col + 3, row), 0);
  v_paint = (u_paintMarker != 0.0 && t3.z == u_paintMarker ||
    u_afterimageStart > 0 && a_index >= u_afterimageStart) ? 1 : 0;
  ${I?`if (u_splatPaintPass) {
    int index = a_index;
    v_paint = index < u_splatPaintCount ?
      int(texelFetch(u_splatPaintRows, ivec2((index >> 2) & 511, index >> 11), 0)[index & 3]) : 0;
  }`:""}
  ${u?"v_pixelStyle = texelFetch(u_materialStyles, ivec2(record & 511, row), 0);":""}
  ${t?`
  vec4 brush0=texelFetch(u_footprintRows,ivec2((record & 511)*2,row),0);
  vec4 brush1=texelFetch(u_footprintRows,ivec2((record & 511)*2+1,row),0);
  float footprintId=brush0.x;
  bool surfaceBrush=brush1.w>0.5;
  vec2 brushU=vec2(0.0),brushV=vec2(0.0);
  bool hasFootprint=footprintId>0.0;
  vec4 footprintMap=hasFootprint?texelFetch(u_footprintParams,ivec2(int(footprintId)-1,0),0):vec4(0.0);
  vec4 footprintSettings=hasFootprint?texelFetch(u_footprintParams,ivec2(int(footprintId)-1,1),0):vec4(0.0);
  v_footprintStyle=vec2(footprintId,footprintSettings.x);
  `:""}
  vec3 pos = t0.xyz; float alpha = t0.w;
  if (alpha <= 0.0 || (!u_preserveSceneY && pos.y < -30.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // (what is put away is put far below: it is not drawn from there)
  mat3 cov = mat3(t1.x, t1.y, t1.z,  t1.y, t2.x, t2.y,  t1.z, t2.y, t2.z);
  ${v?`if (a_instance != 0) {
    int options = int(meta.w);
    if ((options & 2) != 0) {
      vec4 cut = texelFetch(u_instances, inst + ivec2(4, 0), 0);
      vec3 delta = pos - cut.xyz;
      if (dot(delta, delta) <= cut.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    }
    if ((options & 1) != 0) {
      vec4 axis = texelFetch(u_instances, inst + ivec2(13, 0), 0);
      pos = pos * axis.w + axis.xyz;
      cov *= axis.w * axis.w;
    } else {
      vec4 a = texelFetch(u_instances, inst, 0);
      vec4 b = texelFetch(u_instances, inst + ivec2(1, 0), 0);
      vec4 c = texelFetch(u_instances, inst + ivec2(2, 0), 0);
      mat3 transform = transpose(mat3(a.xyz, b.xyz, c.xyz));
      pos = transform * pos + vec3(a.w, b.w, c.w);
      cov = transform * cov * transpose(transform);
    }
    if (pos.y < -30.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    alpha *= meta.z;
    ${u?"float originalShade = t1.w; vec2 originalRamp = v_pixelStyle.zw;":""}
    if (meta.y > 0.0) for (int i = 0; i < 16; i++) {
      if (i >= int(meta.y)) break;
      vec4 pair = texelFetch(u_instances, inst + ivec2(5 + i / 2, 0), 0);
      vec2 swap = i % 2 == 0 ? pair.xy : pair.zw;
      ${u?`
      if (originalShade == swap.x) t1.w = swap.y;
      if (originalRamp.x == swap.x) v_pixelStyle.z = swap.y;
      if (originalRamp.y == swap.x) v_pixelStyle.w = swap.y;`:"if (t1.w == swap.x) { t1.w = swap.y; break; }"}
    }
  }`:""}
  vec3 color = vec3(mod(t1.w, 256.0), mod(floor(t1.w / 256.0), 256.0), floor(t1.w / 65536.0)) / 255.0;
  ${m?`
  v_pbrIndex=a_index;
  v_pbrRow=a_index>=0&&a_index<u_pbrRowCount?texelFetch(u_pbrRows,ivec2(a_index&511,a_index>>9),0):vec4(0);
  v_pbrPigment=vec4(color,0);
  if(v_pbrRow.z>0.0){
    int albedo=int(v_pbrRow.z)-1;
    v_pbrPigment.rgb=vec3(albedo>>16,(albedo>>8)&255,albedo&255)/255.0;
  }
  `:""}
  vec3 color0 = color; mat3 FM = mat3(1.0); v_fk = -1.0; v_lit = 0.0; v_fm = vec4(0.0); v_ft = vec4(0.0); v_moteShape = 0; v_moteGrid = 1.0; v_moteArm = 0.0;
  int kraw = int(t2.w), flags = kraw / 16, kind = kraw - flags * 16;
  ${r?"if (!sampleCoverageVisible(kraw, u_sampleWithdrawal)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }":""}
  float ph = t3.x, sp = t3.y, rg = t3.z, ex = t3.w, sc = u_scale;
  bool snap = false, stat = a_index < u_dyn.x || a_index >= u_dyn.y, pv = (flags & 8) != 0, green = (flags & 2) == 0 && color.g - max(color.r, color.b) > 0.06, veg = green || (flags & 6) == 0 && color.b - color.g > 0.15 && color.r - color.g > 0.08, fire = false;   // what grows: green things, and the purple grass
  if (u_ecoOn > 0.5 && stat && !pv && abs(t0.x) < 80.0 && t0.z > -208.0 && t0.z < 80.0) {
    vec4 eco = texelFetch(u_eco, ivec2(clamp(floor(t0.xz) + vec2(80.0, 208.0), vec2(0.0), vec2(159.0, 287.0))), 0);
    float hb = fract(sin(dot(floor(t0.xyz / 0.4), vec3(27.1, 61.7, 13.3))) * 4375.85), up = t0.y - (eco.a * 25.5 - 8.0);
    if ((flags & 4) != 0) { if (eco.b > hb * 0.8 + 0.1) { float h2 = fract(hb * 17.3), lm = dot(color, vec3(0.3, 0.59, 0.11)); kind = 0;   // water under frost: ice, still, with pale cracks in it
        color = h2 < 0.1 ? vec3(0.54, 0.52, 0.58) : lm < 0.34 || h2 < 0.7 ? vec3(0.56, 0.77, 0.96) : vec3(0.96, 0.95, 0.92); } }
    else if (eco.g > 0.9 && veg) { float fl = fract(hb * 7.0 + u_time * (2.0 + hb * 3.0)); fire = true; flags = flags | 2;   // alight
      color = fl < 0.33 ? vec3(1.0, 0.82, 0.29) : fl < 0.7 ? vec3(0.94, 0.54, 0.14) : vec3(0.72, 0.31, 0.10); }
    else if (eco.r > hb * 0.9 + 0.05 && (flags & 2) == 0) {   // burnt: leaves are gone, grass is black stubble, and everything else there is sooted
      if (veg) { if (up > 1.1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } veg = false; green = false; sc *= 0.72;
        color = eco.g > 0.1 && fract(hb * 13.0 + u_time * 0.7) < 0.12 ? vec3(0.94, 0.54, 0.14) : hb < 0.5 ? vec3(0.07, 0.06, 0.07) : vec3(0.17, 0.13, 0.12); }
      else color *= 0.5; }
    else if (veg && eco.b > hb * 0.8 + 0.1 && up < 1.2) { float lm = dot(color, vec3(0.3, 0.59, 0.11)); veg = false; green = false; color = lm < 0.45 ? vec3(0.54, 0.52, 0.58) : lm < 0.62 ? vec3(0.56, 0.77, 0.96) : vec3(0.96, 0.95, 0.92); }   // rime on the grass
  }
  bool fabric = (kraw & 6144) == 4096;
  float foliageTime = u_motionCadence ? u_effectTimes.x : u_time;
  float bendTime = fabric && u_motionCadence ? u_effectTimes.y : foliageTime;
  float fallTime = u_motionCadence ? ((kraw & 8192) != 0 ? u_waterAndRainTime.y : u_effectTimes.z) : u_time;
  float flickerTime = u_motionCadence ? u_effectTimes.w : u_time;
  float waterTime = u_motionCadence ? u_waterAndRainTime.x : u_time;
  if (kind == 1) { alpha *= 0.62 + 0.38 * sin(flickerTime * sp + ph); snap = u_snap > 0.5; }                      // twinkle
  else if (kind == 2) { float pr = fract(fallTime * sp / rg + ph); pos.y -= pr * rg; alpha *= 1.0 - pr * pr; sc *= 1.0 + pr * ex;
    pos.xz += u_rainWind * (pr * rg / max(sp, 0.00001)); }   // fall
  else if (kind == 3) { if (u_moteParams2.y < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
                        if (alpha >= 2.0) {
                          // Stateful CPU-driven crisp pixel mote (1 = '+' pixel cross, 2 = crisp pixel square!)
                          v_moteShape = int(ph + 0.5);
                          v_moteGrid = max(u_materialGridScale, 1.0);
                          v_moteArm = sp;
                        } else {
                          float pr = fract(u_time * sp / rg + ph);
                          pos.y += pr * rg; pos.x += sin(pr * 7.0 + ph * 50.0) * 0.25 * pr; pos.z += cos(pr * 5.3 + ph * 37.0) * 0.18 * pr;
                          alpha *= (1.0 - pr) * smoothstep(0.0, 0.14, pr); sc *= 0.62 + pr * ex;
                        } }                 // rise
  else if (kind == 4) { color += vec3(0.3) * smoothstep(0.75, 1.0, sin(waterTime * sp + ph)); }                   // shimmer
  else if (kind == 5) { float a = u_time * sp, c = cos(a), s = sin(a);
                        mat3 R = mat3(c, 0.0, -s,  0.0, 1.0, 0.0,  s, 0.0, c); pos = R * pos; cov = R * cov * transpose(R); FM = R; } // orbit
  else if (kind == 6) { pos.y += sin(u_time * sp + ph) * rg; }                                                 // bob
  else if (kind == 7) { alpha *= 0.82 + 0.18 * sin(flickerTime * sp + ph); }                                        // glow
  else if (kind == 8) { float f = 0.2 + 0.8 * abs(sin(u_time * sp + ph)); pos.x = rg + (pos.x - rg) * f; pos.z = ex + (pos.z - ex) * f; pos.y += 0.14 * sin(u_time * sp * 0.31 + ph); }   // flap about a pivot
  else if (kind == 9) { pos.xz *= 1.0 + rg * sin(u_time * sp + ph - pos.y * ex); }                                                         // swell about the centre line
  else if (kind == 10) { float q = length(pos.xz), w = min(1.0, q * 0.22); pos.y += rg * w * sin(u_time * sp + ph - q * ex);
                         pos.xz += rg * 0.6 * w * vec2(-pos.z, pos.x) / max(q, 0.01) * sin(u_time * sp * 0.7 + ph - q * ex * 0.6); }                 // writhe outward from the centre
  else if (kind == 11) {
    ${j?"if (u_motionWind && (kraw & 8192) != 0) pos.xz += (fabric ? u_effectWind.zw : u_effectWind.xy) * airflowBend(bendTime, ph, sp, rg); else":""}
    { pos.x += rg * sin(bendTime * sp + pos.y * 1.3 + pos.z * 0.9 + ph); pos.y += rg * 0.6 * sin(bendTime * sp * 1.3 + pos.x * 1.1 + ph); }
    vec2 dv = pos.xz - u_actor.xy; float q = length(dv); if (u_actor.z > 0.0 && q < u_actor.z && pos.y - u_actor.w < 2.3 && pos.y - u_actor.w > -0.4) { float pf = 1.0 - q / u_actor.z; pos.xz += dv / max(q, 0.05) * pf * pf * 0.5; pos.y -= pf * pf * 0.07; } }
  else if (kind == 12 || kind == 13) { int bi = int(ph + 0.5) * 3; ivec2 bq = ivec2(bi % 768, bi / 768); vec4 b0 = texelFetch(u_bones, bq, 0), b1 = texelFetch(u_bones, bq + ivec2(1, 0), 0), b2 = texelFetch(u_bones, bq + ivec2(2, 0), 0);   // carried by a bone: the splat is kept as it was made, and turned and moved here
                         mat3 A = mat3(b0.x, b1.x, b2.x, b0.y, b1.y, b2.y, b0.z, b1.z, b2.z); vec3 p1 = A * pos + vec3(b0.w, b1.w, b2.w); cov = A * cov * transpose(A); FM = A;
                         if (rg > 0.0) { int ci = int(sp + 0.5) * 3; ivec2 cq = ivec2(ci % 768, ci / 768); vec4 c0 = texelFetch(u_bones, cq, 0), c1 = texelFetch(u_bones, cq + ivec2(1, 0), 0), c2 = texelFetch(u_bones, cq + ivec2(2, 0), 0);   // shared with a second bone: its place is blended
                           p1 = mix(p1, vec3(dot(c0.xyz, pos) + c0.w, dot(c1.xyz, pos) + c1.w, dot(c2.xyz, pos) + c2.w), rg);
                           mat3 C = mat3(c0.x, c1.x, c2.x, c0.y, c1.y, c2.y, c0.z, c1.z, c2.z);
                           FM = mat3(mix(A[0], C[0], rg), mix(A[1], C[1], rg), mix(A[2], C[2], rg)); }
                         pos = p1;
                         if (u_debrisOn > 0.5 && kind == 12 && rg <= 0.0) { int b = bi / 3; cov *= max(1.0, texelFetch(u_debrisScales, ivec2((b >> 2) & 255, b >> 10), 0)[b & 3]); }
                         if (u_compactActors > 0.5 && float(a_index) >= u_celChar.x && float(a_index) < u_celChar.y) cov *= 2.15;
                         if (kind == 13) { pos.x += 0.022 * sin(foliageTime * 1.9 + pos.y * 1.3 + pos.z * 0.9 + 1.0); pos.y += 0.0132 * sin(foliageTime * 2.47 + pos.x * 1.1 + 1.0); } }   /* carried, and then stirred by the wind as hair and grass are */
  else if (kind == 15) { float pr = fract(foliageTime * sp / rg + ph); pos.y -= pr * rg; pos.x += sin(pr * 11.0 + ph * 40.0) * ex; pos.z += cos(pr * 7.0 + ph * 23.0) * ex * 0.6;   // flutter down: a leaf or a flake, swinging as it falls
                         alpha *= smoothstep(0.0, 0.05, pr) * (1.0 - smoothstep(0.92, 1.0, pr)); }
  else if (kind == 14) { float hg = max(0.0, pos.y - ex); pos.x += rg * hg * sin(foliageTime * sp + ph); pos.z += rg * 0.6 * hg * sin(foliageTime * sp * 0.73 + ph * 1.7); }   // sways as a whole from its foot (a placed copy: ex is where its foot is)
  if ((flags & 2) != 0 && (kind == 1 || (kind == 7 && ex != -7.0))) alpha *= 1.0 - u_emissiveWind;
  if ((flags & 32) != 0) { float gt = (u_time - u_born.x) * u_born.y; if (u_born.w > 0.0) gt = mod(gt, u_born.w); float gs = clamp((gt - ex) / u_born.z, 0.0, 1.0);   // born: not there till its time, then it grows to its size
                           if (gs <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } sc *= gs * (2.0 - gs); }
  else if ((flags & 64) != 0) { float wt = clamp(((u_time - u_born.x) * u_born.y - ex) / 2.0, 0.0, 1.0); color = mix(color, color * vec3(0.58, 0.62, 0.7), wt); }   // wet: from its time on it darkens, as rain soaks it
  // The portal is not a picture. A piece of the other place really stands beyond the ring; of it, only what the eye sees through the
  // ring is drawn, and of this place, whatever lies beyond the ring on that same line of sight is left out.
  if (u_portal.w != 0.0) { bool thr = false; float sg = u_portal.w;
    if ((pos.z - u_portal.z) * sg < -0.12 && (u_eye.z - u_portal.z) * sg > 0.05) { vec3 hp = u_eye + (pos - u_eye) * ((u_eye.z - u_portal.z) / (u_eye.z - pos.z)); thr = abs(hp.x - u_portal.x) < u_pdoor.x && hp.y > u_portal.y && hp.y < u_portal.y + u_pdoor.y; }
    if (pv ? !thr : (thr && stat)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } }
  else if (pv) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  ${o?"":"if (dot(u_arrivalPlane, vec4(pos, 1.0)) < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }"}
  // under a roof, the storey over your head is not drawn at all: the cut comes down from above to just over head height, block by block
  if (u_lid.y > 0.0 && !pv) { float hl = fract(sin(dot(floor(pos.xyz / 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453); if (pos.y > u_lid.x + (stat ? 0.0 : 0.9) + (1.0 - u_lid.y) * (7.0 + 3.0 * hl)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } }
  // what moves (an enemy, a barrel, a saw, a rail's lights) is held to the same lit circle as the ground it stands on: nothing shows out in the black where there is no floor
  if (u_reveal > 0.0 && !stat && !pv && u_rbox.x > 0.5) { float hv2 = fract(sin(dot(floor(pos.xyz / 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453); if (clamp((u_rbox.x - distance(pos.xz, u_rev.xy)) / 2.2, 0.0, 1.0) <= hv2 * 0.86 + 0.04) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } }
  if (u_reveal > 0.0 && stat) {
    // The world exists only around you. Scenery stays exactly where it stands and comes up out of black, patch by patch:
    // when its cell arrives, and again at the edge of the lit ground, which trails a little behind as you run.
    // It forms in solid half-unit blocks, not as loose specks: every splat in a block appears at the same moment, low blocks before
    // high ones, so a tree arrives trunk first and its crown in clumps.
    float hv = fract(sin(dot(floor(t0.xyz / 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453), hs = fract(float(a_index) * 0.6180339), yr = clamp(t0.y - u_actor.w, 0.0, 9.0);
    float de = pv ? 9.0 : u_rbox.x - distance(pos.xz, u_rev.xy) - (1.0 - u_fade) * 50.0;   // how far inside the circle of world round you this is
    bool own = kind == 2 || kind == 3 || kind == 8 || kind == 9 || kind == 10 || kind == 14 || kind == 15;   // these use the last number for their own motion, so they carry no arrival time
    float te = min(clamp((de - yr * 0.1) / 2.2, 0.0, 1.0), own ? 1.0 : clamp((u_time - ex) / 0.7 - yr * 0.06, 0.0, 1.0));
    if (te <= hv * 0.86 + 0.04) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // not formed yet: nothing is drawn, so what shows is plain black
    // seasons: everything green turns, a patch at a time: to amber and rust in autumn, to snow in winter
    if (green && !fire && u_season.x + u_season.y > 0.0) {
      float lm = dot(color, vec3(0.3, 0.59, 0.11)), hp = fract(sin(dot(floor(pos.xz / 0.7), vec2(41.3, 17.7))) * 9731.1) * 0.999;
      if (hp < u_season.y) color = lm < 0.3 ? vec3(0.34, 0.31, 0.42) : lm < 0.45 ? vec3(0.54, 0.52, 0.58) : lm < 0.62 ? vec3(0.56, 0.77, 0.96) : vec3(0.96, 0.95, 0.92);
      else if (hp < u_season.x) color = lm < 0.3 ? vec3(0.42, 0.27, 0.15) : lm < 0.45 ? vec3(0.72, 0.31, 0.10) : lm < 0.62 ? vec3(0.94, 0.54, 0.14) : vec3(1.0, 0.82, 0.29);
    }
    // round shadows under whoever is standing on this
    if ((flags & 6) == 0) for (int i = 0; i < 16; i++) { if (i >= u_shn) break; vec4 s4 = u_sh[i]; if (distance(pos.xz, s4.xy) < s4.w && pos.y > s4.z - 0.35 && pos.y < s4.z + 0.55) {   // the shadow is a darker colour of the same family, never a tint that lands on some other hue
      float lm = dot(color, vec3(0.3, 0.59, 0.11)); color = color.g - max(color.r, color.b) > 0.06 ? (lm > 0.62 ? vec3(0.227, 0.478, 0.235) : vec3(0.118, 0.29, 0.204)) : color * 0.45; break; } }
    for (int i = 0; i < 4; i++) { vec4 wc = u_wc[i], wd = u_wd[i]; if (wc.w > 0.0 && abs(pos.y - wc.y - 0.35) < 1.2) { vec2 ab = wd.zw - wc.xz; float tt = wd.y < 0.5 ? 0.0 : clamp(dot(pos.xz - wc.xz, ab) / max(dot(ab, ab), 0.001), 0.0, 1.0), dd = distance(pos.xz, wc.xz + ab * tt);
      if (dd < wc.w) { bool rim = dd > wc.w - 0.2 || (wd.y > 0.5 && (tt < 0.02 || tt > 0.98)), fill = wd.y < 0.5 ? dd < wc.w * wd.x : tt < wd.x; color = rim ? vec3(1.0, 0.64, 0.3) : mix(color, vec3(0.84, 0.17, 0.15), fill ? 0.62 : 0.26); } } }
    // whatever stands between you and the eye is simply not drawn
    vec3 rel = pos - vec3(u_actor.x, u_actor.w + 0.9, u_actor.y); float al = dot(rel, u_camdir), pr2 = length(rel - al * u_camdir);
    vec2 hc = normalize(u_camdir.xz + vec2(0.0, 1e-5));   // (only what is on the eye's side of you: a wall you have your back to is behind you however tall it is, and stays whole)
    if (al > 0.4 && dot(rel.xz, hc) > 0.2 + 0.25 * hs && pos.y > u_actor.w + u_cut.y && pr2 < u_cut.x - 0.4 * hs) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // and, underground, whatever stands well to the eye's side of you is cut down to knee height right across: the back of the next
    // room's wall, its railings and its statues would otherwise fill the bottom of the picture
    if (u_slice > 0.0 && dot(rel.xz, hc) > u_slice + 0.8 * hv && pos.y > u_actor.w + u_cut.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // What lies under the water (a reflection, the bed) is seen only through water: the line from the eye to it has to cross the
    // surface where there is water, inside the lit circle. Otherwise it would hang in the dark under the edge of the world.
    // And a reflection goes when the thing it is the reflection of has been cut away.
    if (!pv && pos.y < u_wl - 0.02 && u_eye.y > u_wl + 0.1 && !(pos.x > u_pit.x && pos.x < u_pit.y && pos.z > u_pit.z && pos.z < u_pit.w)) { vec3 dd = pos - u_eye; vec2 q = u_eye.xz + dd.xz * ((u_wl - u_eye.y) / dd.y);
      if (distance(q, u_rev.xy) > u_rbox.x - 0.3 || (u_ecoOn > 0.5 && texelFetch(u_eco, ivec2(clamp(floor(q) + vec2(80.0, 208.0), vec2(0.0), vec2(159.0, 287.0))), 0).a * 25.5 - 8.0 > u_wl - 0.03)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec3 rs = vec3(pos.x, 2.0 * u_wl - pos.y, pos.z) - vec3(u_actor.x, u_actor.w + 0.9, u_actor.y); float as2 = dot(rs, u_camdir);
      if ((flags & 1) != 0 && rs.y + 0.9 > u_cut.y && (as2 > 0.4 && length(rs - as2 * u_camdir) < u_cut.x || u_slice > 0.0 && dot(rs.xz, hc) > u_slice)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } }
  }
  cov *= sc * sc;
  // Restrict the pulse to authored floor layers. Keep the bridge closed until discovery.
  float tileShade = 1.0;
  float pointId = float(a_index);
  bool annex=u_district.x>0. && pointId>=u_district.x;
  if(u_district.y>0. && u_room.x==3. && pointId<u_room.w){
    if(u_district.y>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    alpha*=1.-smoothstep(0.,1.,u_district.y);
  }
  int roomMask=annex?int(t3.w):0;
  bool remoteGlass=(roomMask&1)!=0;
  vec3 otherEye=u_viewer.xyz;
  vec3 otherPos=pos;
  if(annex && (roomMask&7)!=0){
    bool cabin=abs(t3.z)==1.;
    otherEye.xz=(otherEye.xz-t3.xy)*sign(t3.z);
    otherPos.xz=(otherPos.xz-t3.xy)*sign(t3.z);
    float k=1.;
    if((roomMask&2)!=0)k=min(k,smoothstep(-.24,.41,otherEye.z+(cabin?2.32:3.33)));
    if((roomMask&4)!=0)k=min(k,smoothstep(-.24,.41,(cabin?3.87:5.3)-otherEye.x));
    float edge=(cabin?.32:.405)+k*(cabin?4.2:6.3);
    if(pos.y>edge){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(pos.y>edge-.084)color=mix(color,vec3(1.,.72,.46),.56);
  }

  // Use the original pulse to start the crossing. Arrival times are shared
  // by whole structural pieces, including the separate chunks of one prop.
  bool emerging=false;
  float arrivalLight=0.;
  if(u_growth.w!=0. && annex){
    emerging=(pointId>=u_growthRows.x && pointId<u_growthRows.y)
          || (pointId>=u_growthRows.z && pointId<u_growthRows.w);
    if(emerging){
      float beat=kind==12?4.:float(roomMask>>4);
      float inv=abs(u_growth.w);
      bool path=beat==0. && pointId>=u_landing.w;
      float t;
      if(path){
        float board=length(t3.xy-u_growth.xy);
        t=(u_growth.z-board)*inv;
      }else{
        if(beat==0.){
          // The deck falls in three broad slabs, starting at the approach.
          vec2 ray=u_landing.xy-u_growth.xy;
          vec2 delta=pos.xz-u_landing.xy;
          float along=abs(ray.x)>abs(ray.y)?delta.x*sign(ray.x):delta.y*sign(ray.y);
          beat=step(-1.46,along)+step(1.46,along);
        }
        t=(u_growth.z-u_landing.z)*inv-.30*beat;
      }
      if(t<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      if(t<1.){
        if(u_growth.w<0.){
          alpha*=smoothstep(0.,.55,t);
        }else{
          float fall=min(1.,t/.59);
          float bounce=max(0.,(t-.59)/.41);
          float arc=4.*bounce*(1.-bounce);
          pos.y+=(1.-fall*fall)*(path?1.75:2.42+.18*beat)+arc*.095;
          alpha*=smoothstep(0.,.26,t);
          arrivalLight=.41*smoothstep(.51,.595,t)*(1.-smoothstep(.595,.96,t));
          // A few of the existing pixels skip free on impact, then return.
          if(a_index%331==17 && arc>0.){
            pos.y+=arc*(.37+.07*float(a_index%7));
            cov*=1.+arc*1.5;
          }
        }
      }
    }
  }

  bool pane=pointId>=u_room.y&&pointId<u_room.z;
  float yard=0.;
  if(u_room.x==3.&&pointId<u_room.w){
    vec2 local=pos.xz-vec2(.56,-4.);
    vec2 bay=local;
    if(pointId<4172.)bay=vec2(-5.260,-16.000);else if(pointId<8575.)bay=vec2(-5.440,-15.000);else if(pointId<12824.)bay=vec2(17.440,-16.000);else if(pointId<16996.)bay=vec2(20.440,1.000);else if(pointId<21399.)bay=vec2(18.440,21.000);else if(pointId<25648.)bay=vec2(-1.560,20.000);else if(pointId<29820.)bay=vec2(-18.560,21.000);else if(pointId<34223.)bay=vec2(-21.560,0.000);else if(pointId<38472.)bay=vec2(-21.560,-18.000);else if(pointId<45944.)bay=vec2(31.440,0.000);else if(pointId<52874.)bay=vec2(-27.843,24.993);else if(pointId<60346.)bay=vec2(3.112,-41.839);else if(pointId<67818.)bay=vec2(18.910,25.395);else if(pointId<74748.)bay=vec2(-36.994,-6.445);else if(pointId<82220.)bay=vec2(34.878,-22.543);else if(pointId<89692.)bay=vec2(-8.867,30.903);else if(pointId<96622.)bay=vec2(-17.614,-32.836);else if(pointId<104094.)bay=vec2(38.892,14.408);else if(pointId<111566.)bay=vec2(-30.139,12.210);else if(pointId<118496.)bay=vec2(15.122,-33.512);else if(pointId<125968.)bay=vec2(12.010,40.075);else if(pointId<133440.)bay=vec2(-28.247,-16.045);
    vec2 view=normalize(vec2(u_view[0].z,u_view[2].z)+.000001);
    float side=dot(normalize(bay),view);
    if(side>.21){gl_Position=vec4(2.,2.,2.,1.);return;}
    yard=mix(.53,.91,smoothstep(16.,34.,length(local)));
    yard=mix(yard,1.,smoothstep(-.08,.21,side));
  }
  if((u_room.x==1.||u_room.x==2.) && pointId<u_celChar.x){
    bool loft=u_room.x==1.;
    bool shell=pointId<u_room.w && pos.y>.14;
    bool rear=(shell && pos.z<(loft?-1.80:-2.80))||pane||
       (pointId>=u_mounted.x && pointId<u_mounted.y);
    bool right=(shell && pos.x>(loft?3.76:4.97))||
       (pointId>=u_mounted.z && pointId<u_mounted.w && pos.y>1.96 && pos.x>5.);
    if(rear||right){
      float t=1.;
      if(rear)t=min(t,smoothstep(-.24,.41,u_viewer.z+(loft?2.32:3.33)));
      if(right)t=min(t,smoothstep(-.24,.41,(loft?3.87:5.3)-u_viewer.x));
      float edge=(loft?.32:.405)+t*(loft?4.2:6.3);
      if(pos.y>edge){gl_Position=vec4(2.,2.,2.,1.);return;}
      if(pos.y>edge-.084)color=mix(color,vec3(1.,.72,.46),.56);
    }
  }

  vec3 visitorTint=vec3(1.0);
  if(pointId>=u_warm.x && pointId<u_warm.y)visitorTint=vec3(1.07,.92,.81);
  if(pointId>=u_swing.x && pointId<u_swing.w){
    if(u_motion.w<=0.0){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(pointId>=u_swing.y){
      float weight=pointId>=u_swing.z?1.:clamp(1.-(pos.y-u_motion.z)/u_motion.w,0.,1.);
      pos.xy+=u_motion.xy*weight;
    }
  }
  bool extension = pointId >= u_path.x && pointId < u_explore.w && u_path.x > 0.0;
  if (extension && u_path.y < 0.5) {
    gl_Position = vec4(2.0,2.0,2.0,1.0);
    return;
  }
  bool ground = (roomMask&8)!=0 || (pointId >= u_path.z && pointId < u_path.w)
    || (extension && pointId < u_extraFloor);
  if (ground && !emerging && u_explore.z > 0.0 && pos.y >= -0.045 && pos.y < 0.15) {
    vec2 cell = (floor(pos.xz / .42) + .5) * .42;
    float d = u_explore.z - length(cell - u_explore.xy);
    if (d > 0.0 && d < 1.68) {
      float kick = smoothstep(0.0,.28,d) - smoothstep(.64,1.03,d);
      tileShade -= .22*(smoothstep(.68,1.04,d)-smoothstep(1.08,1.52,d));
      pos.y += .295*kick - .025*(smoothstep(1.03,1.12,d)-smoothstep(1.12,1.30,d));
      // A sparse subset of the surface pixels pops free, retaining its own material.
      if (a_index % 193 == 7 && d > .26) {
        float t = (d-.26)/1.42;
        float arc = 4.0*t*(1.0-t);
        pos.y += arc*(.36 + .065*float(a_index%6));
        pos.xz += arc*.11*sign(cell-u_explore.xy);
        cov *= 1.0+arc*1.5;
      }
    }
  }


  vec4 cam = u_view * vec4(pos, 1.0);
  if (cam.z > -u_near) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
${n&&!o?"  v_waterAxial = -cam.z;":""}
${b?"  v_envAxial = -cam.z;":""}
  vec4 clip = u_proj * cam;
  ${D?"if (u_surfacePeel) surfaceOrderVertex(record, FM, mat3(u_view), cov, cam.xyz, (flags & 4) != 0);":""}
  ${c?`
  vec4 nearGlass = u_proj * vec4(cam.xy, min(cam.z + u_glassTolerance, -u_near), cam.w);
  v_glassNearDepth = nearGlass.z / nearGlass.w * 0.5 + 0.5;`:""}
  ${y||p?"v_policySlot = contributionSlot(a_index);":""}
  ${p?"if (u_idx < 2.5) placeMask(a_index, v_policySlot, pos, cam.xyz, abs(determinant(FM)) > 1e-8 ? inverse(FM) : mat3(1.0), mat3(u_view));":""}
  ${!o||c||x?`v_ownerDepth = ${c||x?"":"u_idx > 1.5 ? "}clip.z / clip.w * 0.5 + 0.5${c||x?"":" : 0.0"};`:""}
  ${q?"v_gaussianMaterial = 0;":""}
  ${P!==void 0?`
  if (u_idx < 0.5 && record < u_gaussianCount${v?" && a_instance == 0":""}) {
    vec3 ray = u_ortho > 0.5 ? -vec3(u_view[0].z, u_view[1].z, u_view[2].z) : pos - u_eye;
    color = gaussianRgb(record, ray);
    ${q?"color = shadeGaussianMaterial(record, ray, color);":""}
    color0 = color;
  }`:""}
  float dn = clamp((-cam.z - u_fogp.z) / (u_fogp.w - u_fogp.z), 0.0, 1.0);
  // Night actors use the authored palette. Sample fixtures after skinning.
bool nightActor=u_actorSpan.y>0. && ((pointId>=u_actorSpan.x && pointId<u_actorSpan.y) ||
    (pointId>=u_actorSpan.z && pointId<u_actorSpan.w));
if(nightActor){
  // The bone transform already used for position keeps the light attached to
  // the room as the actor turns. Give the terminator a soft two-step ramp.
  vec3 n=FM*texelFetch(u_celNorms,ivec2(record & 511,record >> 9),0).xyz;
  n*=inversesqrt(max(dot(n,n),.0001));
  vec3 lightRGB=vec3(0.);
  float energy=0.;
  for(int j=0;j<4;j++){
    vec3 delta=u_practical[j].xyz-pos;
    float d2=dot(delta,delta);
    float r2=d2*u_practical[j].w;
    if(r2>=1.)continue;
    float facing=dot(n,delta)*inversesqrt(d2+.04);
    float band=.18+.52*smoothstep(-.23,.27,facing)+.30*smoothstep(.38,.83,facing);
    float falloff=(1.-r2)*(1.-r2)/(1.+r2);
    vec3 lamp=u_radiance[j].rgb*(falloff*band);
    energy+=max(lamp.r,max(lamp.g,lamp.b));
    lightRGB+=lamp;
  }
  // Share one brightness ceiling across the lights. Mix their hues separately
  // with a cool ambient fill so a second lamp cannot turn the first one white.
  float lit=energy/(.40+energy);
  vec3 base=clamp(color,0.,1.)*(.755+.187*smoothstep(0.,1.,lit));
  vec3 hue=(lightRGB+.18*vec3(.34,.57,1.))/(energy+.18);
  hue-=dot(hue,vec3(.2126,.7152,.0722));
  float low=min(base.r,min(base.g,base.b));
  float high=max(base.r,max(base.g,base.b));
  float tint=min(.22,.62*low)*(1.-.52*smoothstep(.15,.36,high-low));
  float peak=max(.001,max(hue.r,max(hue.g,hue.b)));
  color=base+hue*min(tint,(.98-high)/peak);
  color0=color;
}

if (!nightActor && u_lampN > 0 && (flags & 22) == 0 && alpha >= 1.0) {
    float tr = cov[0][0] + cov[1][1] + cov[2][2], pp = tr / 2.4253, add = 0.0;   // (a dab is a disc, thin the way it faces: from its shape, how squarely it faces a light)
    for (int i = 0; i < 8; i++) { if (i >= u_lampN) break; vec4 Lq = u_lamp[i]; vec3 dl = Lq.xyz - pos; float d2 = dot(dl, dl);
      if (d2 < Lq.w * Lq.w) { float fa = 1.0 - sqrt(d2) / Lq.w, nd = sqrt(clamp(dot(dl, (cov - mat3(pp)) * dl) / (-0.5747 * pp * max(d2, 1e-4)), 0.0, 1.0)); add += fa * fa * u_lamps[i] * (0.3 + 0.7 * nd); } }
    if (add > 0.0) { float hb = fract(sin(dot(floor(pos.xyz / 0.22), vec3(12.9898, 78.233, 37.719))) * 43758.5453); int steps = int(floor(add * u_lampGain + (hb - 0.5) * 0.5)); v_lit = clamp(add * 1.8, 0.0, 1.0);   // (how lit it is also goes to the last pass, which shows lit things in the colours they have by day)
      if (steps > 0) { int ci = -1; for (int k = 0; k < u_lpal.length(); k++) { vec3 dc = abs(color - u_lpal[k]); if (max(dc.r, max(dc.g, dc.b)) < 0.5 / 255.0) { ci = k; break; } }
        if (ci >= 0) { if (!stat) steps = min(steps, 1);   /* (whoever carries the light is not washed out by it) */
          for (int k = 0; k < 3; k++) { if (k >= steps) break; ci = clamp(u_lup[ci], 0, u_lpal.length() - 1); } color = u_lpal[ci]; color0 = color; } } } }
  // Real-time Directional Shadow Map Sampling + 3D-to-2D (三渲二) Global Light + Cool/Warm Shadow Tinting!
  if ((u_celOn > 0.5 || (u_shadowOn > 0.5 && u_shadowStrength > 0.005)) && (flags & 2) == 0 && alpha >= 0.85) {
    vec4 nr = annex ? vec4(0.) : texelFetch(u_celNorms, ivec2(record & 511, record >> 9), 0);
    bool hasNorm = nr.w > 0.5;
    vec3 wn = hasNorm ? ((kind == 12 || kind == 13) ? normalize(FM * nr.xyz) : normalize(nr.xyz)) : vec3(0.0, 1.0, 0.0);
    bool isChar = u_celChar.y > u_celChar.x && float(a_index) >= u_celChar.x && float(a_index) < u_celChar.y;
    float ndl = hasNorm ? dot(wn, u_celSunDir) : 0.7;

    // 1. Real-time Light-Space Cast Shadow (3x3 PCF with anti-acne slope & normal bias)
    float castShadow = 0.0;
    if (u_shadowOn > 0.5 && u_shadowStrength > 0.005) {
      float slopeBias = mix(0.16, 0.065, clamp(ndl, 0.0, 1.0));
      vec3 sp = pos + u_celSunDir * slopeBias + (hasNorm ? wn * 0.055 : vec3(0.0));
      vec4 lClip = u_shadowVP * vec4(sp, 1.0);
      vec3 lCoord = lClip.xyz / lClip.w * 0.5 + 0.5;
      if (lCoord.x > 0.01 && lCoord.x < 0.99 && lCoord.y > 0.01 && lCoord.y < 0.99 && lCoord.z > 0.0 && lCoord.z < 0.999) {
        float occ = 0.0;
        vec2 stex = vec2(1.25 / 1024.0);
        for (int sx = -1; sx <= 1; sx++) {
          for (int sy = -1; sy <= 1; sy++) {
            float mapD = texture(u_shadowMap, lCoord.xy + vec2(float(sx), float(sy)) * stex).r;
            if (lCoord.z > mapD) occ += 1.0;
          }
        }
        castShadow = smoothstep(0.20, 0.72, occ / 9.0);
      }
    }

    // 2. Artistic Cool (-1: indigo/sky-blue) <-> Neutral (0) <-> Warm (+1: sunset-sienna/amber) Shadow Tint
    //    With Japanese anime Subsurface Scattering (SSS) protection on character skin so shadows stay rosy-warm, never ashy-blue!
    bool isSkin = isChar && color.r > 0.55 && color.r > color.g + 0.025 && color.r > color.b + 0.05;
    vec3 coolTint = isSkin ? vec3(0.96, 0.85, 0.94) : vec3(0.72, 0.82, 1.20);
    vec3 warmTint = isSkin ? vec3(1.12, 0.90, 0.78) : vec3(1.20, 0.87, 0.66);
    vec3 shHue = u_shadowWarmth < 0.0
      ? mix(vec3(1.0), coolTint, -u_shadowWarmth)
      : mix(vec3(1.0), warmTint,  u_shadowWarmth);
    vec3 shFill = u_shadowWarmth < 0.0
      ? (isSkin ? vec3(0.07, 0.02, 0.04) : vec3(0.03, 0.06, 0.17)) * (-u_shadowWarmth)
      : (isSkin ? vec3(0.11, 0.05, 0.02) : vec3(0.15, 0.07, 0.02)) * ( u_shadowWarmth);
    float skinShadowSoft = isSkin ? 0.62 : 1.0;

    if (!nightActor && u_celOn > 0.5 && hasNorm) {
      vec3 viewDir = u_ortho > 0.5 ? normalize(vec3(u_view[0].z, u_view[1].z, u_view[2].z)) : normalize(u_eye - pos);
      float litVis = 1.0 - castShadow * step(0.005, u_shadowStrength);
      float shStr = u_shadowOn > 0.5 ? u_shadowStrength : 0.45;
      if (u_celNight < 0.5) {
        // Daytime crisp 3-band Japanese anime cel ramp + unified real-time cast shadow!
        float bMid = smoothstep(isChar ? -0.06 : 0.02, isChar ? 0.06 : 0.14, ndl) * litVis;
        float bHi  = smoothstep(0.55, 0.67, ndl) * litVis;
        float shAmt = (1.0 - bMid) * shStr * skinShadowSoft;
        float dark = 1.0 - shAmt * 0.72;
        vec3 cel = mix(vec3(1.0), shHue * dark, shAmt);
        vec3 hiCol = isChar ? vec3(1.13, 1.10, 1.03) : vec3(1.12, 1.08, 0.98);
        cel = mix(cel, hiCol, bHi);
        if (isChar) {
          float fres = pow(1.0 - max(0.0, abs(dot(wn, viewDir))), 2.4);
          float rim = smoothstep(0.32, 0.62, fres) * smoothstep(-0.12, 0.35, ndl) * litVis;
          cel += vec3(0.24, 0.22, 0.16) * rim;
        }
        color = clamp(color * cel + shFill * shAmt * 0.62, 0.0, 1.0);
      } else {
        // Nighttime global directional moon/key cel shading + cast shadows + live dynamic indoor lamps!
        float bMid = smoothstep(-0.02, 0.12, ndl) * litVis;
        float bHi  = smoothstep(0.58, 0.72, ndl) * litVis;
        float shAmt = (1.0 - bMid) * shStr * skinShadowSoft;
        float dark = 1.0 - shAmt * 0.72;
        vec3 cel = mix(vec3(1.0), shHue * dark, shAmt);
        vec3 hiCol = isChar ? vec3(1.06, 1.08, 1.18) : vec3(1.14, 1.16, 1.24);
        cel = mix(cel, hiCol, bHi);
        vec3 dynAdd = vec3(0.0);
        if (isChar) {
          // 1. Bear-OS Monitor Cyan Directional Screen Glow!
          { vec3 dl = vec3(3.09, 1.88, 0.48) - pos; float d = length(dl);
            if (d < 6.0) {
              vec3 ld = dl / max(d, 0.001);
              float cone = smoothstep(0.10, 0.45, dot(-ld, normalize(vec3(-0.71, -0.08, 0.70))));
              float att = (1.0 - d / 6.0); att *= att;
              float celF = smoothstep(0.05, 0.22, dot(wn, ld));
              dynAdd += vec3(0.22, 0.88, 1.0) * (att * cone * (0.28 + 0.72 * celF) * 0.95);
            } }
          // 2. Glossy Orange Donut Lamp
          { vec3 dl = vec3(2.42, 1.78, -1.96) - pos; float d = length(dl);
            if (d < 4.8) {
              float att = (1.0 - d / 4.8); att *= att;
              float celF = smoothstep(0.05, 0.22, dot(wn, dl / max(d, 0.001)));
              dynAdd += vec3(1.0, 0.60, 0.20) * (att * (0.30 + 0.70 * celF) * 0.85);
            } }
          // 3. Left Café Orange Orb Lamp
          { vec3 dl = vec3(-2.82, 1.15, 2.40) - pos; float d = length(dl);
            if (d < 5.0) {
              float att = (1.0 - d / 5.0); att *= att;
              float celF = smoothstep(0.05, 0.22, dot(wn, dl / max(d, 0.001)));
              dynAdd += vec3(1.0, 0.56, 0.18) * (att * (0.30 + 0.70 * celF) * 0.90);
            } }
          // 4. Back-Left Pleated Floor Lamp
          { vec3 dl = vec3(-3.55, 2.86, -3.05) - pos; float d = length(dl);
            if (d < 5.4) {
              float att = (1.0 - d / 5.4); att *= att;
              float celF = smoothstep(0.05, 0.22, dot(wn, dl / max(d, 0.001)));
              dynAdd += vec3(1.0, 0.72, 0.36) * (att * (0.30 + 0.70 * celF) * 0.75);
            } }
          float fres = pow(1.0 - max(0.0, abs(dot(wn, viewDir))), 2.5);
          float rim = smoothstep(0.35, 0.65, fres) * smoothstep(-0.1, 0.35, ndl) * litVis;
          dynAdd += vec3(0.18, 0.24, 0.36) * rim;
        }
        color = clamp(color * (cel + dynAdd * 0.75) + dynAdd * 0.16 + shFill * shAmt * 0.50, 0.0, 1.0);
      }
      color0 = color;
    } else if (castShadow > 0.005) {
      // Standard Ink Studio pixel look + crisp real-time projected shadow with density & cool/warm tint!
      float sd = castShadow * u_shadowStrength * skinShadowSoft;
      float dark = 1.0 - sd * 0.72;
      vec3 shMult = mix(vec3(1.0), shHue * dark, sd);
      color = clamp(color * shMult + shFill * sd * 0.62, 0.0, 1.0);
      color0 = color;
    }
  }
  bool plain = color == color0 && (kraw & 32768) == 0; float fogk = (flags & 2) == 0 && u_fogp.y > 0.0 && u_fogp.x < 1.0 ? smoothstep(u_fogp.x, 1.0, dn) * u_fogp.y : 0.0;   // (smoothstep from 1 to 1 is undefined: some cards give NaN, a black pixel)
  ${m?"v_pbrCenter=pos;v_pbrPigment.a=fogk;":""}
  ${a?`
  ivec2 opticalUV = ivec2((a_index & 511) * 3, a_index >> 9);
  v_optical = texelFetch(u_optical, opticalUV, 0);
  v_scatterTint = texelFetch(u_optical, opticalUV + ivec2(1,0), 0).xyz;
  v_reflectTint = texelFetch(u_optical, opticalUV + ivec2(2,0), 0).xyz;
  v_opticalFog = v_optical.w > 0.5 ? fogk : 0.0;
  fogk -= v_opticalFog;`:""}
  ${w?"v_relight = relightAt(a_index); if (v_relight.w > 0.0) { v_relight.w += fogk; fogk = 0.0; }":""}
  if (fogk > 0.0) color = mix(color, u_fog, fogk);   // distance haze
  vec3 colorF = color;
  int coverage = u_splatCoverage;
  ${u?`
  int encodedCoverage = int(v_pixelStyle.x / ${K}.0);
  if (encodedCoverage > 0) coverage = encodedCoverage - 1;
  v_pixelStyle.x = mod(v_pixelStyle.x, ${K}.0);
  if (!u_materialStylesOn) v_pixelStyle.xy = vec2(0.0);`:""}
  bool continuous = coverage == ${R} && alpha >= 1.0 && (kraw & ${oe}) == 0 && v_paint == 0
    ${a?"&& v_optical.w < 0.5":""}${t?" && !hasFootprint":""};
  v_coverage = continuous ? ${R} : (coverage == ${k} ? ${k} : 0);
  v_depth = coverage == ${k} || (flags & 1) != 0 ${a?"|| v_optical.w > 0.5":""} ? -1.0 : dn;
  ${l?`
  bool filtered = kind == 0 && !continuous && v_paint == 0 && (alpha < 1.0 || coverage == ${k} || u_gaussianFilter.z > 0.5)
    ${t?"&& !hasFootprint":""} ${a?"&& v_optical.w < 0.5":""};
  v_gaussianGain = filtered ? 1.0 : -1.0;
  v_gaussianX = v_gaussianY = v_gaussianZ = vec4(0.0);
  `:""}
  if(u_pickBones.w>=0.){
    bool chosen=ownsPick(pos,pointId,annex,kind,ph);
    v_lit=.3125*v_lit+(chosen?.6875:0.);
  }
  float iz = -1.0 / cam.z;
  vec2 lim = 1.3 * 0.5 * u_viewport / u_focal;
  float tx = ${l?"filtered ? cam.x : ":""}clamp(cam.x * iz, -lim.x, lim.x) / iz;
  float ty = ${l?"filtered ? cam.y : ":""}clamp(cam.y * iz, -lim.y, lim.y) / iz;
  // Jacobian of the perspective projection, then covariance into screen space
  mat3 J = u_ortho > 0.5 ? mat3(u_focal, 0.0, 0.0,   0.0, u_focal, 0.0,   0.0, 0.0, 0.0)   // (orthographic: u_focal is pixels to a unit)
    : mat3(u_focal * iz, 0.0, 0.0,   0.0, u_focal * iz, 0.0,   u_focal * tx * iz * iz, u_focal * ty * iz * iz, 0.0);
  mat3 T = J * mat3(u_view);
  ${F?ke:""}
  ${S?fe:""}
  mat3 c2 = T * cov * transpose(T);
  ${O?`
  if (u_contourStage == 1) {
    vec2 center = clip.xy / clip.w;
    vec3 screenCov = vec3(c2[0][0], c2[0][1], c2[1][1]);
    projectGrid(center, screenCov, continuous, false, u_viewport, 2.0, highBounds, highConic);
    projectGrid(center, screenCov * 0.25, continuous, snap, u_viewport * 0.5, 1.0, nativeBounds, nativeConic);
    ${Y}
    ${X}
    contourColor = vec4(min(color, 1.0), alpha);
    contourDepth = vec4(v_depth, v_lit, float((flags & 16) != 0), float(v_paint));
    contourStyle = vec4(v_ix, float(v_coverage), v_as, v_ast);
    gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }`:""}
  float variance = continuous ? ${Z} * u_materialGridScale * u_materialGridScale : u_dilate;
  ${l?`
  if (filtered) {
    variance = u_gaussianFilter.x*u_materialGridScale*u_materialGridScale;
    if (mod(u_gaussianFilter.y,2.0)>0.5) v_gaussianGain=gaussianOpacity(vec3(c2[0][0],c2[0][1],c2[1][1]),variance);
  }`:""}
  float A = c2[0][0] + variance, B = c2[0][1], C = c2[1][1] + variance;
  ${d?`
  v_detailTexture = 1.0;
  v_detailGeometry = 1.0;
  if (u_detailGeometry.y > u_detailGeometry.x && detailStroke(kraw) && v_paint == 0
      ${a?"&& v_optical.w < 0.5":""}) {
    v_detailGeometry = detailWeight(u_detailGeometry,detailGeometryPixels(c2[0][0],B,c2[1][1],u_materialGridScale));
    if (v_detailGeometry <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  }`:""}
  float det = A * C - B * B;
  if (det <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  v_conic = vec3(C, -B, A) / det;
  ${t?`
  v_footprintZ=vec2(cam.z,0.0);v_footprintPlane=vec4(0.0);
  if(hasFootprint){
    if(surfaceBrush){
      if(footprintSettings.z>0.5){
        vec3 frameU=mat3(u_view)*FM*brush0.yzw*sc,frameV=mat3(u_view)*FM*brush1.xyz*sc;
        vec3 normal=normalize(cross(frameU,frameV));
        v_footprintPlane=vec4(normal,dot(normal,cam.xyz));v_footprintZ.y=1.0;
      }
      brushU=(T*FM*brush0.yzw*sc).xy;brushV=(T*FM*brush1.xyz*sc).xy;
      float area=brushU.x*brushV.y-brushU.y*brushV.x;
      if(abs(area)<1e-10){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
      vec4 inv=vec4(brushV.y,-brushV.x,-brushU.y,brushU.x)/area;
      v_footprintMap=vec4(footprintMap.x*inv.x+footprintMap.y*inv.z,footprintMap.x*inv.y+footprintMap.y*inv.w,
        footprintMap.z*inv.x+footprintMap.w*inv.z,footprintMap.z*inv.y+footprintMap.w*inv.w);
    }else{
      float root=sqrt(det),den=1.1774100225154747*root*sqrt(A+C+2.0*root);
      vec3 inv=vec3(C+root,-B,A+root)/den;
      v_footprintMap=vec4(footprintMap.x*inv.x+footprintMap.y*inv.y,footprintMap.x*inv.y+footprintMap.y*inv.z,
        footprintMap.z*inv.x+footprintMap.w*inv.y,footprintMap.z*inv.y+footprintMap.w*inv.z);
    }
  }else v_footprintMap=vec4(0.0);
  `:""}
  ${o||e?`
  // Condition axial depth on pixel offset using projected Gaussian covariance.
  vec3 back = vec3(u_view[0].z, u_view[1].z, u_view[2].z);
  vec3 crossDepth = cov * back;
  vec2 depthCov = -(T * crossDepth).xy;
  `:""}
  ${o?"v_portalDepth = vec3(-cam.z, mat2(v_conic.x, v_conic.y, v_conic.y, v_conic.z) * depthCov);":""}
  ${e?`
  float pureDet = c2[0][0] * c2[1][1] - B * B;
  vec3 sectionConic = pureDet > 1e-8 * max(1.0, c2[0][0] * c2[1][1])
    ? vec3(c2[1][1], -B, c2[0][0]) / pureDet : v_conic;
  vec2 sectionSlope = mat2(sectionConic.x, sectionConic.y, sectionConic.y, sectionConic.z) * depthCov;
  v_sectionSample = vec4(-cam.z, sectionSlope, 3.0 * sqrt(max(0.0, dot(back, crossDepth))));
  `:""}
  vec2 ext = min(${t?"(hasFootprint?footprintSettings.y:3.0)":"3.0"} * sqrt(vec2(A, C)), vec2(2048.0));
  ${t?"if(hasFootprint&&surfaceBrush)ext=min(vec2(2048.0),max(ext,(abs(brushU)+abs(brushV))*footprintSettings.y/1.1774100225154747));":""}
  ${t?`if(hasFootprint&&surfaceBrush&&footprintSettings.z>0.5&&u_ortho<0.5){
    // Bound the perspective-projected physical chart, not its center Jacobian.
    vec2 middle=clip.xy/clip.w*u_viewport*0.5;
    float reach=footprintSettings.y/1.1774100225154747;
    for(int k=0;k<4;k++){
      float a=(k==0||k==3)?-1.0:1.0,b=k<2?-1.0:1.0;
      vec3 corner=cam.xyz+mat3(u_view)*FM*(brush0.yzw*a+brush1.xyz*b)*sc*reach;
      vec4 projected=u_proj*vec4(corner,1.0);
      ext=max(ext,corner.z>=-0.0001?vec2(2048.0):min(vec2(2048.0),abs(projected.xy/projected.w*u_viewport*0.5-middle)));
    }
  }`:""}
  vec2 ndc = clip.xy / clip.w;
  ${l?`
  if (filtered && u_gaussianFilter.y >= 2.0 && u_ortho < 0.5) {
    vec3 center = vec3(cam.xy,-cam.z);
    mat3 cameraBasis = mat3(u_view);
    cameraBasis[0].z *= -1.0;
    cameraBasis[1].z *= -1.0;
    cameraBasis[2].z *= -1.0;
    mat3 shape = cameraBasis * cov * transpose(cameraBasis);
    float blur = variance*pow(center.z/u_focal,2.0);
    shape[0][0] += blur;
    shape[1][1] += blur;
    mat3 inverseL = gaussianFactor(shape);
    mat3 rows = transpose(inverseL);
    v_gaussianX = vec4(rows[0],dot(rows[0],center));
    v_gaussianY = vec4(rows[1],dot(rows[1],center));
    v_gaussianZ = vec4(rows[2],dot(rows[2],center));
    vec2 halfViewport = u_viewport*0.5, lo=-halfViewport, hi=halfViewport;
    if (center.z - 3.0*sqrt(shape[2][2]) > u_near) {
      vec2 bx=gaussianLimits(center.x,center.z,shape[0][0],shape[0][2],shape[2][2],u_focal);
      vec2 by=gaussianLimits(center.y,center.z,shape[1][1],shape[1][2],shape[2][2],u_focal);
      lo=max(lo,vec2(bx.x,by.x)); hi=min(hi,vec2(bx.y,by.y));
    }
    if(any(lessThanEqual(hi,lo))){ gl_Position=vec4(2,2,2,1); return; }
    ndc=(lo+hi)/u_viewport;
    ext=(hi-lo)*0.5;
  }`:""}
  if (v_moteShape > 0) {
    float gs = v_moteGrid;
    vec2 apx = (floor((ndc * 0.5 + 0.5) * (u_viewport / gs)) + 0.5) * gs;
    ndc = apx / u_viewport * 2.0 - 1.0;
    ext = vec2((v_moteArm + 0.52) * gs);
    snap = false;
  }
  if (snap${l?" && !filtered":""}) { vec2 px = floor((ndc * 0.5 + 0.5) * u_viewport) + 0.5; ndc = px / u_viewport * 2.0 - 1.0; }
  vec2 extN = ext * 2.0 / u_viewport;
  if (any(greaterThan(abs(ndc) - extN, vec2(1.0)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  v_delta = a_corner * ext;
  ${Y}
  if (${v?"a_instance == 0 && ":""}u_fineOn > 0.5 && plain && color == colorF) {   // (a dab that has been recoloured since it was baked, by anything, is drawn plain)
    ivec2 fq = ivec2((a_index & 511) * 3, row); vec4 f1 = texelFetch(u_fine, fq + ivec2(1, 0), 0), f2 = texelFetch(u_fine, fq + ivec2(2, 0), 0);
    if (f2.w > 0.5 && f1.w == t1.w) { vec3 pu = T * (FM * f1.xyz) * sc, pw = T * (FM * f2.xyz) * sc; float dt = pu.x * pw.y - pw.x * pu.y;
      if (abs(dt) > 1e-4 * (abs(pu.x * pw.y) + abs(pw.x * pu.y) + 1e-9)) {
        ${d?`if (u_detailTexture.y > u_detailTexture.x) v_detailTexture =
          detailWeight(u_detailTexture,detailTexturePixels(pu.xy,pw.xy,u_materialGridScale));`:""}
        v_fm = vec4(pw.y, -pw.x, -pu.y, pu.x) / dt; v_ft = texelFetch(u_fine, fq, 0); v_fk = fogk; } } }
  ${u?`
  int styleCode = int(v_pixelStyle.y);
  if (!plain || color != colorF || v_lit > 0.0 ||
      (u_materialPatterned && (styleCode & 1024) != 0) ||
      t1.w != (fract(v_pixelStyle.y) >= 0.25 ? v_pixelStyle.w : v_pixelStyle.z)) v_pixelStyle.y = 0.0;
  v_pixelFog = fogk;`:""}
  ${h?`facingVertex(color == colorF ? record : -1, FM, u_view,
    alpha >= 1.0 && v_depth >= 0.0, fogk);`:""}
  if(pane)color=glassSky(pos,u_viewer.xyz,u_room.x==1.);
  if(remoteGlass)color=glassSky(otherPos,otherEye,abs(t3.z)==1.);
  if(u_room.x==2.&&pointId<u_celChar.x&&pos.y<.14&&pos.y>.07){
    vec2 d=(pos.xz-u_seat)*vec2(1.,1.18);
    float r=dot(d,d);
    if(r<1.21)color=mix(color,vec3(.086,.043,.174),r<.79?.62:.37);
  }
  if(yard>0.){
    float h=smoothstep(-12.,10.,pos.y);
    vec3 foggy=mix(mix(vec3(.73,.69,.745),vec3(.814,.928,.934),h),mix(vec3(.247,.198,.337),vec3(.14,.262,.428),h),u_viewer.w);
    color=mix(color,foggy,yard);
  }
  v_color = vec4(mix(min(color, 1.0)*tileShade*visitorTint,vec3(1.,.96,.87),arrivalLight), alpha);
  v_gl = (flags & 16) != 0 ? 1.0 : 0.0;   // glass
  ${X}

${s?s.vsMain:""}  if(u_points){
    // Clip the bounding box first. A point whose centre is off-screen can
    // still contribute at the edge, so anchor it inside the visible box.
    vec2 px=(ndc*.5+.5)*u_viewport;
    vec2 lo=max(vec2(0.),px-ext),hi=min(u_viewport,px+ext);
    vec2 center=clamp(floor((lo+hi)*.5)+.5,vec2(.5),u_viewport-.5);
    vec2 radius=max(hi-center,center-lo);
    gl_PointSize=2.*floor(max(radius.x,radius.y))+1.;
    gl_Position=vec4(center*2./u_viewport-1.,0.,1.);
    v_delta=px;
    v_extent=ext;
    return;
  }
  gl_Position = vec4(ndc + a_corner * extN, u_geometryDepth ? clip.z/clip.w : 0.0, 1.0);
}`,ne=`#version 300 es
precision highp float; precision highp int;
${_?he:""}
${q?ye:""}
${D?xe:""}
${A?`flat in int v_spriteLod; uniform vec2 u_spriteLodGrid;
${A}`:""}
${t?"uniform highp sampler2D u_footprintAtlas; uniform float u_footprintColumns; flat in vec4 v_footprintMap; flat in vec2 v_footprintStyle, v_footprintZ; flat in vec4 v_footprintPlane;":""}
uniform bool u_points; flat in vec2 v_extent; in vec2 v_delta; in vec3 v_conic; in vec4 v_color; in float v_depth; flat in int v_coverage;
${l?"uniform vec4 u_gaussianFilter; flat in vec4 v_gaussianX,v_gaussianY,v_gaussianZ; flat in float v_gaussianGain;":""}
${d?"flat in float v_detailGeometry, v_detailTexture;":""}
${o?"flat in vec3 v_portalDepth; uniform vec4 u_splatPlane, u_portalCoverPlane;":""}
${!o||c||x?"flat in float v_ownerDepth;":""}
${o||e||t?"uniform mat4 u_proj;":""}
${o||e||t||h||m?"uniform float u_ortho;":""}
${h?h.splatFragmentGLSL:""}
${t||h||l||m?"uniform float u_focal;":""}
${l&&!e?"uniform float u_near;":""}
${t&&!e?"uniform bool u_geometryDepth;":""}
${e?e+`
flat in vec4 v_sectionSample;
uniform mat4 u_view;
uniform vec4 u_fogp;
uniform float u_near;
uniform bool u_geometryDepth;`:""}
in float v_gl; in float v_as; in float v_ast;
${s?s.fsDecl:`uniform float u_gly;
`}uniform float u_crisp, u_hard;
flat in vec4 v_fm; flat in vec4 v_ft; flat in float v_fk; flat in float v_lit; flat in float v_ix;
flat in int v_moteShape; flat in float v_moteGrid; flat in float v_moteArm; uniform vec3 u_fpal[${g}]; uniform vec3 u_fog;
${u||m?"uniform float u_materialGridScale;":""}
${u?`flat in vec4 v_pixelStyle; flat in float v_pixelFog;
${te}`:""}
uniform float u_idx, u_gaussianNormalCutoff;
uniform bool u_paintPass,u_historyOwner; flat in int v_paint;
${x?"uniform highp sampler2D u_meshDepthProxy;":""}
${U?"uniform bool u_coverageVotePass;":""}
${H?le:""}
${w?"flat in vec4 v_relight;":""}
${a?"flat in vec4 v_optical; flat in vec3 v_scatterTint, v_reflectTint; flat in float v_opticalFog;":""}
layout(location=0) out vec4 o;
layout(location=1) out vec4 od;
${c&&!n?"vec4 oa;":"layout(location=2) out vec4 oa;"}
${c?`layout(location=${n?3:2}) out vec4 o_back;
layout(location=${n?4:3}) out vec4 o_through;
uniform highp sampler2D u_glassBoundary;
flat in float v_glassNearDepth;
float glassDepth(vec4 sampleDepth) {
  return dot(floor(sampleDepth.rgb*255.0+0.5),vec3(1.0,256.0,65536.0)) / 16777215.0;
}`:""}
${n||o||b||e||t||h||l||m?"uniform vec2 u_viewport;":""}
${m?`
flat in vec4 v_pbrRow,v_pbrPigment;
flat in vec3 v_pbrCenter;
flat in int v_pbrIndex;
uniform mat4 u_pbrView;
uniform float u_pbrReach;
${m}
PbrTap pbrSplatTap(vec2 pixel,vec3 normal){
  vec2 screen=(pixel-u_viewport*.5)/u_focal;
  mat3 toWorld=transpose(mat3(u_pbrView));
  bool ortho=u_ortho>0.5;
  vec3 ray=ortho?vec3(0,0,-1):vec3(screen,-1);
  vec3 origin=ortho?vec3(screen,0):vec3(0);
  vec3 direction=toWorld*ray, from=toWorld*(origin-u_pbrView[3].xyz);
  vec3 point=v_pbrCenter;
  float facing=dot(normal,direction);
  if(abs(facing)>1e-7){
    float travel=dot(normal,point-from)/facing;
    float centerDepth=-(u_pbrView*vec4(point,1)).z;
    if(travel>=0.0&&abs(travel-centerDepth)<=u_pbrReach)point=from+travel*direction;
  }
  return PbrTap(point,normal,normal,-direction,1.0);
}
`:""}
${b?G(C)+"flat in float v_envAxial;":""}
${o||e?ee:""}
${t?$:""}
${S?ue:""}
${F?ze.replace("/*SCREEN_PRINT*/",B??"vec3 screenPrintShade(int start,vec2 uv,vec3 rgb,float footprint,float light){return rgb;}"):""}
${Fe(i)}
${y||p?`${N}flat in int v_policySlot;`:""}
${y?`uniform vec3 u_pal[${g}], u_out[${g}]; uniform int u_n;
uniform float u_toneOn, u_grade;
uniform vec2 u_lookGrid, u_lookViewportScale;
${W}`:""}
${p?V+J(f).replaceAll("LOOK_IO","in")+Se(f):""}
${n?M(L,T,z)+(o?"":"flat in float v_waterAxial;"):""}
void main(){
  ${D?"gl_FragDepth = gl_FragCoord.z;":""}
  ${A?"if(!spriteGeometry(v_spriteLod,gl_FragCoord.xy*u_spriteLodGrid))discard;":""}
${s?s.fsMain:""}  vec2 v_d=v_delta;
  if(u_points){
    v_d=gl_FragCoord.xy-v_delta;
    if(any(greaterThan(abs(v_d),v_extent)))discard;
  }
  float power = -0.5 * (v_conic.x * v_d.x * v_d.x + v_conic.z * v_d.y * v_d.y) - v_conic.y * v_d.x * v_d.y;
  ${l?`
  if (v_gaussianX.x>0.0) {
    vec3 ray=vec3((gl_FragCoord.xy-u_viewport*.5)/u_focal,1.0);
    vec3 v=vec3(dot(v_gaussianX.xyz,ray),dot(v_gaussianY.xyz,ray),dot(v_gaussianZ.xyz,ray));
    vec3 p=vec3(v_gaussianX.w,v_gaussianY.w,v_gaussianZ.w);
    float depth=clamp(dot(v,p)/dot(v,v),u_near,u_gaussianFilter.w);
    vec3 d=p-v*depth;
    power=-.5*dot(d,d);
  }`:""}
  if (v_moteShape > 0) {
    vec2 gp = abs(round(v_d / max(v_moteGrid, 1.0)));
    float arm = v_moteArm;
    bool hit = v_moteShape == 1
      ? ((gp.x < 0.5 && gp.y <= arm + 0.1) || (gp.y < 0.5 && gp.x <= arm + 0.1))
      : (gp.x <= arm + 0.1 && gp.y <= arm + 0.1);
    if (!hit) discard;
    power = 0.0;
  }
  ${t?`
  bool shaped=v_footprintStyle.x>0.0;
  bool footprintPlane=v_footprintZ.y>0.5;
  float footprintAxial=0.0,footprintDepth=gl_FragCoord.z;
  gl_FragDepth=gl_FragCoord.z;
  if(footprintPlane){
    vec2 pixel=(gl_FragCoord.xy-u_viewport*0.5)/u_focal;
    vec3 rayOrigin=u_ortho>0.5?vec3(pixel,0.0):vec3(0.0);
    vec3 rayDirection=u_ortho>0.5?vec3(0.0,0.0,-1.0):vec3(pixel,-1.0);
    float denominator=dot(v_footprintPlane.xyz,rayDirection);
    if(abs(denominator)<1e-10)discard;
    float distance=(v_footprintPlane.w-dot(v_footprintPlane.xyz,rayOrigin))/denominator;
    footprintAxial=distance;
    if(distance<=0.0)discard;
    vec4 projected=u_proj*vec4(0.0,0.0,-distance,1.0);
    footprintDepth=projected.z/projected.w*0.5+0.5;
    if(footprintDepth<0.0||footprintDepth>1.0)discard;
    if(u_geometryDepth)gl_FragDepth=footprintDepth;
  }
  float profile;
  if(shaped){
    vec2 point=vec2(dot(v_footprintMap.xy,v_d),dot(v_footprintMap.zw,v_d));
    if(footprintPlane&&u_ortho<0.5)point*=footprintAxial/-v_footprintZ.x;
    float distance=footprintDistance(u_footprintAtlas,v_footprintStyle.x,u_footprintColumns,point);
    profile=footprintCoverage(distance,v_footprintStyle.y);
  }else {if(power>0.0||power < -4.5)discard;profile=exp(power);}
  float g=v_color.a*profile;
  `:`if (power > 0.0 || power < -4.5) discard;
  float g = v_color.a * exp(power);`}
  ${l?"if(v_gaussianGain>=0.0)g*=v_gaussianGain;":""}
  bool continuous = v_coverage == ${R};
  float surfaceAlpha = continuous ? smoothstep(${ie}, ${ae.toFixed(2)}, g) : 0.0;
  ${a?"bool hasOptical = v_optical.w > 0.5; if (hasOptical && v_optical.x == 0.0) discard;":""}
  ${e?`
  float sectionAxial = ${t?"footprintPlane?footprintAxial:":""}v_sectionSample.x + clamp(dot(v_sectionSample.yz, v_d), -v_sectionSample.w, v_sectionSample.w);
  if (sectionAxial < u_near) discard;
  vec3 inView = axialPosition(gl_FragCoord.xy, sectionAxial, u_viewport);
  vec3 inWorld = transpose(mat3(u_view)) * (inView - u_view[3].xyz);
  float margin = sectionMargin(inWorld, sectionAxial);
  if (margin < 0.0) discard;
  float cutInk = sectionInk(margin);
  vec4 sectionProjected = u_proj * vec4(inView,1.0);
  float sectionZ = sectionProjected.z / sectionProjected.w * 0.5 + 0.5;
  gl_FragDepth = u_geometryDepth ? clamp(sectionZ,0.0,1.0) : gl_FragCoord.z;
  float sectionDepth = clamp((sectionAxial - u_fogp.z) / (u_fogp.w - u_fogp.z), 0.0, 1.0);
  `:""}
  ${o?`
  float axial = v_portalDepth.x + dot(v_portalDepth.yz, v_d);
  bool clipped = any(notEqual(u_splatPlane.xyz, vec3(0.0))) || any(notEqual(u_portalCoverPlane.xyz, vec3(0.0)));
  if (clipped) {
    vec4 at = vec4(axialPosition(gl_FragCoord.xy, axial, u_viewport), 1.0);
    if (axial <= 0.0 || dot(u_splatPlane, at) < 0.0 || dot(u_portalCoverPlane, at) < 0.0) discard;
  }
  `:""}
  ${x?"":Q}
  ${_?`
  ${e||t?"":"gl_FragDepth=gl_FragCoord.z;"}
  float proxyDepth = v_depth, proxyGain = 1.0;
  bool proxyOwnsDepth = false;
  if (v_gaussianProxy > 0) {
    int layer=(v_gaussianProxy&15)-1, role=v_gaussianProxy>>4;
    vec4 surface=texelFetch(u_gaussianProxyLayers,ivec3(ivec2(gl_FragCoord.xy*u_proxyGrid),layer),0);
    bool hit=surface.r>0.0;
    if (role==2 && !hit) discard;
    if (hit && role==3) {
      proxyOwnsDepth=true;
      proxyDepth=dot(round(surface.ba*255.0),vec2(256,1))/65535.0;
      vec4 p=u_proxyProjection*vec4(0,0,-mix(u_proxyDepthRange.x,u_proxyDepthRange.y,proxyDepth),1);
      gl_FragDepth=p.z/p.w*0.5+0.5;
    }
    if (hit && role==4) proxyGain=proxyLighting(proxyNormal(surface.rg),u_proxyLights[layer]);
  }
  `:""}
  ${x?`
  float meshSampleDepth=${_?"proxyOwnsDepth?gl_FragDepth:":""}
    ${e?"sectionZ":t?"(footprintPlane?footprintDepth:v_ownerDepth)":"v_ownerDepth"};
  float meshLimit=texelFetch(u_meshDepthProxy,ivec2(gl_FragCoord.xy),0).r;
  if(meshLimit<1.0&&meshSampleDepth>meshLimit+2e-7)discard;
  `:""}
  ${x?Q:""}
  ${c?`
  ${e||t?"":"gl_FragDepth = gl_FragCoord.z;"}
  if (u_idx > 2.5) {
    if (v_gl < 0.5 || g ${a?"* (hasOptical ? v_optical.x : 1.0)":""} < 0.004) discard;
    float depth = ${e?"sectionZ":t?"(footprintPlane?footprintDepth:v_ownerDepth)":"v_ownerDepth"};
    float z = round(clamp(depth,0.0,1.0)*16777215.0);
    gl_FragDepth = clamp(depth,0.000001,1.0);
    o = vec4(mod(z,256.0),mod(floor(z/256.0),256.0),floor(z/65536.0),255.0)/255.0;
    return;
  }`:""}
  ${o?`
  if (u_idx > 1.5) {
    if (v_coverage == ${k} || v_color.a < 0.5 || (continuous ? surfaceAlpha <= 0.5 : g < 0.38)${a?" || hasOptical":""}) discard;
    o = vec4(1.0); od = vec4(0.0); oa = vec4(0.0);
    return;
  }
  `:`
  if (u_idx > 1.5) {
    if (v_coverage == ${k} || v_color.a < 0.5 || (continuous ? surfaceAlpha <= 0.5 : g < 0.38)${a?" || hasOptical":""}) discard;
    float k = v_ix + 1.0, z = round(clamp(${e?"sectionZ":t?"(footprintPlane?footprintDepth:v_ownerDepth)":"v_ownerDepth"}, 0.0, 1.0) * 16777215.0);
    o = vec4(mod(k, 256.0), mod(floor(k / 256.0), 256.0), floor(k / 65536.0), 255.0) / 255.0;
    od = vec4(mod(z, 256.0), mod(floor(z / 256.0), 256.0), floor(z / 65536.0), 255.0) / 255.0;
    oa = vec4(0);
    return;
  }
  `}
  if (u_idx > 0.5) {
    // The owner pass keeps depth for engraved dabs and leaves their color to the paint pass.
    if (u_gaussianNormalCutoff > 0.0) {
      float alpha = continuous ? surfaceAlpha : contributionAlpha(power, v_color.a, false);
      if (alpha < u_gaussianNormalCutoff || v_depth < 0.0) discard;
    } else if (v_color.a < 1.0 ${_?"&& !proxyOwnsDepth":""} || (continuous ? surfaceAlpha <= 0.5 : g < 0.5) || v_depth < 0.0) discard;
    ${e?"if (cutInk > 0.0) { o = vec4(0.0); od = vec4(0.0); oa = vec4(0.0); return; }":""}
    ${S?pe:""}
    float k = ${F?"v_engravingSlot>0 ? 0.0 : ":""}v_ix + 1.0;
    o = vec4(mod(k, 256.0), mod(floor(k / 256.0), 256.0), floor(k / 65536.0), 255.0) / 255.0;
    od = vec4(0.0); ${p?`if (v_policySlot > 0) {${Ce}}`:""}
    if(u_historyOwner){
      float key=v_ix+1.0;
      od=vec4(mod(key,256.),mod(floor(key/256.),256.),floor(key/65536.),255.)/255.;
    }
    float graphDepth = round(clamp(${_?"(proxyOwnsDepth ? proxyDepth : "+(e?"sectionDepth":"v_depth")+")":e?"sectionDepth":"v_depth"}, 0.0, 1.0) * 16777215.0);
    oa = vec4(mod(graphDepth,256.0), mod(floor(graphDepth/256.0),256.0), floor(graphDepth/65536.0),255.0)/255.0; ${c&&!n?"o_back = oa;":""} return; }
  bool solid = u_crisp > 0.5 && v_color.a >= 1.0 && v_coverage != ${k};
  float a = ${l?"v_gaussianGain>=0.0 ? min(.99,g) : ":""}continuous ? surfaceAlpha :
    (solid && u_hard > 0.5 ? (g > 0.5 ? 1.0 : 0.0) : contributionAlpha(power,v_color.a,solid));
  ${u?`
  if (!continuous && solid && u_hard < 0.5 && v_pixelStyle.x > 0.0) {
    float width = 0.36 * (2.0 - v_pixelStyle.x);
    a = 0.99 * (width > 0.0 ? smoothstep(0.5 - width, 0.5 + width, g) : step(0.5, g));
  }`:""}
  ${t?"if(shaped) a=min(.99,g);":""}
  ${d?"a *= v_detailGeometry;":""}
  if (a < ${l?"(v_gaussianGain>=0.0 && mod(u_gaussianFilter.y,2.0)>0.5 ? 0.0000152587890625 : 0.004)":"0.004"}) discard;
  ${H?`if(u_filterMatte){
    o=vec4(vec3(filterSoftness(int(v_ix))*a),a);od=vec4(0);oa=vec4(0);
    return;
  }`:""}
  vec3 rgb = v_color.rgb;
${u?`
  if ((v_fk < 0.0${d?" || v_detailTexture < 1.0":""}) && (int(v_pixelStyle.y) & 2048) != 0) {
    float rank = pixelStyleThreshold(int(v_pixelStyle.y) & 7, ivec2(gl_FragCoord.xy / u_materialGridScale));
    float pk = fract(v_pixelStyle.y) * 2.0 > rank ? v_pixelStyle.w : v_pixelStyle.z;
    vec3 shade = vec3(mod(pk, 256.0), mod(floor(pk / 256.0), 256.0), floor(pk / 65536.0)) / 255.0;
    rgb = mix(shade, u_fog, v_pixelFog);
  }`:""}
    if (v_fk >= 0.0) {   // inked detail: this pixel's own place on the dab's tile
    ivec2 ij = clamp(ivec2(floor(vec2(dot(v_fm.xy, v_d), dot(v_fm.zw, v_d)) * 2.0 + 2.0)), ivec2(0), ivec2(3));
    float f = ij.y == 0 ? v_ft.x : ij.y == 1 ? v_ft.y : ij.y == 2 ? v_ft.z : v_ft.w;
    int ci = int(mod(floor(f / (ij.x == 0 ? 1.0 : ij.x == 1 ? 64.0 : ij.x == 2 ? 4096.0 : 262144.0)), 64.0));
    vec3 tile = mix(u_fpal[ci], u_fog, v_fk);
    rgb = ${d?"mix(rgb, tile, v_detailTexture)":"tile"}; }
${h?"rgb = facingFragment(rgb, u_fog, u_viewport, u_focal, u_ortho > 0.5);":""}
${w?"if (v_relight.w > 0.0) rgb = mix(min(vec3(1.0), rgb * v_relight.xyz), u_fog, v_relight.w - 1.0);":""}
${m?`
  if(abs(v_pbrRow.w)>=1.0){
    vec3 normal=pbrDecodeNormal(v_pbrRow.xy);
    PbrTap center=pbrSplatTap(gl_FragCoord.xy,normal);
    PbrTap taps[4];
    if(pbrSampleSpecular)for(int j=0;j<4;j++){
      vec2 offset=pbrTapOffset(gl_FragCoord.xy,u_materialGridScale,j);
      taps[j]=pbrSplatTap(gl_FragCoord.xy+offset,normal);
      ${e?"if(sectionMargin(taps[j].position,sectionAxial)<0.0)taps[j].coverage=0.0;":""}
    }
    rgb=pbrShade(int(v_pbrRow.w),v_pbrPigment.rgb,normal,normal,vec3(0),center.view,center.position,pbrRestPoint(v_pbrIndex,center.position),
      fract(abs(v_pbrRow.w))*2.0,0.0,0.0,vec3(0),taps);
    rgb=mix(rgb,u_fog,${a?"hasOptical?0.0:":""}v_pbrPigment.a);
  }`:""}
${a?`
  if (hasOptical) {
    rgb = (v_scatterTint.x >= 0.0 ? v_scatterTint : rgb) * v_optical.y + v_reflectTint * v_optical.z;
    rgb = mix(rgb, u_fog, v_opticalFog);
    a *= v_optical.x;
    if (a < 0.004) discard;
  }`:""}
${F?"rgb=engravingShade(rgb,v_d);":""}
${y?`  if (v_policySlot > 0) {
    ivec2 p = ivec2(floor(gl_FragCoord.xy * u_lookViewportScale));
    p.y = int(u_lookGrid.y) - 1 - p.y;
    vec3 next = paletteRow(v_policySlot, rgb, p);
    float mask = ${p?"maskAt(v_policySlot)":"1.0"};
    if (mask < 1.0) {
      vec3 base = rgb;
      ${p?`if (u_constraintDefault > 0 && maskSettings(u_constraintDefault).x == 0.0)
        base = paletteRow(u_constraintDefault, rgb, p);`:""}
      next = mix(base, next, mask);
    }
    rgb = next;
  }`:""}
${e?"rgb = mix(rgb, u_sectionEdge.rgb, cutInk);":""}
${n?`  vec3 mark; rgb = waterPaint(rgb, gl_FragCoord.xy, u_viewport,
    ${e?"sectionAxial":o?"clipped ? axial : v_portalDepth.x":"v_waterAxial"}, mark);`:""}
  ${b?"rgb = envMedia(rgb, gl_FragCoord.xy, u_viewport, "+(e?"sectionAxial":"v_envAxial")+");":""}
  ${_?"rgb*=proxyGain;":""}
  ${U?`
  if(u_coverageVotePass){
    if(!solid||v_depth<0.0||v_gl>0.0||a<0.5)discard;
    float row=v_ix+1.0;
    float depth=round(clamp(v_depth,0.0,1.0)*65535.0);
    o=vec4(rgb,mod(depth,256.0)/255.0);
    od=vec4(mod(row,256.0),mod(floor(row/256.0),256.0),floor(row/65536.0),floor(depth/256.0))/255.0;
    oa=vec4(0);
    return;
  }
  `:""}

${q?be:""}
  if (u_paintPass) {
    // Every fragment attenuates the overlay behind it.
    bool overlay = v_paint != 0 ${a?"|| hasOptical":""};
    o = vec4(overlay ? rgb * a : vec3(0.0), a);
    od = vec4(overlay ? a : 0.0, 0.0, 0.0, a);
    return;
  }
  o = vec4(rgb * a, a);
  ${c?`vec4 pane = texelFetch(u_glassBoundary,ivec2(gl_FragCoord.xy),0);
  // Keep near-coplanar transparent contributions together through crossings.
  float splitDepth = v_depth < 0.0 || v_color.a < 1.0 ? v_glassNearDepth : ${e?"sectionZ":t?"(footprintPlane?footprintDepth:v_ownerDepth)":"v_ownerDepth"};
  bool behind = pane.a > 0.0 && splitDepth > glassDepth(pane)+0.0000001;
  o_back = behind ? o : vec4(0.0);
  o_through = pane.a > 0.0 && !behind ? vec4(0.0,0.0,0.0,a) : vec4(0.0);`:""}
  float a2 = (v_color.a >= 1.0 ${_?"|| proxyOwnsDepth":""}) && v_depth >= 0.0 ? a : 0.0;   // only solid splats write depth
  od = vec4(${_?"(proxyOwnsDepth ? proxyDepth : "+(e?"sectionDepth":"v_depth")+")":e?"sectionDepth":"v_depth"} * a2, v_gl * a * 0.5, v_lit * a2, a2);   // (green: how much glass lies over this pixel, in front of the last solid thing; a solid splat wipes it)
  ${D?`
  if (u_surfacePeel) {
    float axial;
    oa = surfacePeelKey(axial);
    od.r = clamp((axial - u_surfaceRange.x) / (u_surfaceRange.y - u_surfaceRange.x), 0.0, 1.0) * a2;
    return;
  }`:""}
  oa = ${n?"vec4(mark * a, a)":"vec4(v_as * a, v_ast * 0.25 * a, 0.0, a)"};
}`;return{vertex:re,fragment:ne}}const W=`
// OKLab and matching coordinates mirror PixelLook.preparePalette.
vec4 paletteLab(vec3 rgb) {
  vec3 m = abs(rgb);
  vec3 c = sign(rgb) * mix(pow((m+.055)/1.055,vec3(2.4)),m/12.92,lessThanEqual(m,vec3(.04045)));
  vec3 lms = vec3(dot(vec3(.4122214708,.5363325363,.0514459929),c),
                  dot(vec3(.2119034982,.6806995451,.1073969566),c),
                  dot(vec3(.0883024619,.2817188376,.6299787005),c));
  lms = sign(lms)*pow(abs(lms),vec3(1.0/3.0));
  vec3 lab = vec3(dot(vec3(.2104542553,.7936177850,-.0040720468),lms),
                  dot(vec3(1.9779984951,-2.4285922050,.4505937099),lms),
                  dot(vec3(.0259040371,.7827717662,-.8086757660),lms));
  return vec4(lab,length(lab.yz));
}
float paletteLabDistance(vec4 a, vec4 b, int mode, float hue) {
  vec4 q = a-b;
  float distance = (mode == 2 ? 25.0 : 1.0)*q.x*q.x+dot(q.yz,q.yz);
  if (mode == 3) distance += 25.0*q.w*q.w;
  if (hue > 0.0) {
    vec2 d = a.yz/max(.04,a.w)-b.yz/max(.04,b.w);
    distance += hue*dot(d,d);
  }
  return distance;
}
bool paletteAccess(int slot, int row, int base) {
  int bits = int(texelFetch(u_constraintRows, ivec2(base + slot / 24, row), 0).a);
  return (bits & (1 << (slot % 24))) != 0;
}
vec3 paletteRow(int slot, vec3 inputColor, ivec2 p) {
  int row = slot - 1;
  vec4 settings = texelFetch(u_constraintRows, ivec2(0, row), 0);
  int count = int(settings.x), total = int(settings.y);
  vec3 bytes = floor(clamp(inputColor, 0.0, 1.0) * 255.0 + 0.5);
  const vec3 weight = vec3(0.30, 0.55, 0.15);
  vec3 gradedBytes = bytes, gradedReserve = vec3(0.0);
  bool hasGradedReserve = false;
  float mapping = texelFetch(u_constraintRows, ivec2(3, row), 0).a;
  if (mapping > 0.5 || (u_toneOn < 0.5 && u_grade > 0.5 && texelFetch(u_constraintRows, ivec2(2, row), 0).a > 0.5)) {
    int index = 0; float nearestDistance = 1e9;
    for (int i = 0; i < u_pal.length(); i++) {
      if (i >= u_n) break;
      vec3 d = inputColor - u_pal[i];
      float distance = dot(weight, d * d);
      if (distance < nearestDistance) { index = i; nearestDistance = distance; }
    }
    inputColor = mapping > 0.5 ? texelFetch(u_constraintRows, ivec2(u_constraintMap + index, row), 0).rgb : u_out[index];
    if (mapping > 1.5) { return inputColor; }
    gradedBytes = floor(clamp(inputColor, 0.0, 1.0) * 255.0 + 0.5);
  }
  int mode = int(texelFetch(u_constraintRows, ivec2(4, row), 0).a);
  vec4 inputLab = mode == 0 ? vec4(0.0) : paletteLab(inputColor);
  float hue = mode == 4 ? .49*smoothstep(.02,.06,inputLab.w) : 0.0;
  float firstDistance = 1e9;
  int bestSlot = 0;
  vec3 best = vec3(0.0), second = vec3(0.0);
  vec4 firstLab = vec4(0.0), secondLab = vec4(0.0);
  for (int i = 0; i < 48; i++) {
    if (i >= total) break;
    vec3 swatch = texelFetch(u_constraintRows, ivec2(i + 1, row), 0).rgb;
    if (i >= count) {
      vec3 code = floor(swatch * 255.0 + 0.5);
      if (all(equal(bytes, code))) { return swatch; }
      if (all(equal(gradedBytes, code))) { gradedReserve = swatch; hasGradedReserve = true; }
      if (!paletteAccess(i, row, 8)) continue;
    }
    vec3 d = inputColor - swatch;
    vec4 swatchLab = mode == 0 ? vec4(0.0) : texelFetch(u_constraintRows,ivec2(u_constraintLab+i,row),0);
    float distance = mode == 0 ? dot(weight,d*d) : paletteLabDistance(inputLab,swatchLab,mode,hue);
    if (distance < firstDistance) {
      best = swatch; firstDistance = distance; firstLab = swatchLab; bestSlot = i;
    }
  }
  if (hasGradedReserve) { return gradedReserve; }
  vec3 color = best;
  float amount = texelFetch(u_constraintRows, ivec2(1, row), 0).a;
  float gain = texelFetch(u_constraintRows, ivec2(7, row), 0).a;
  if (total < 2 || amount == 0.0 || gain <= 0.0 ||
      (bestSlot >= count && !paletteAccess(bestSlot, row, 10))) return color;
  ivec2 size = ivec2(settings.zw);
  float scale = texelFetch(u_constraintRows, ivec2(6, row), 0).a;
  ivec2 grid = ivec2(floor(vec2(p) / scale));
  int cell = (grid.y % size.y) * size.x + grid.x % size.x;
  float rank = texelFetch(u_constraintRows, ivec2(49 + cell / 4, row), 0)[cell & 3] / gain;
  if (rank >= .5) return color;
  int pairCount = int(texelFetch(u_constraintRows,ivec2(5,row),0).a)-1;
  int partner = -1;
  float secondDistance = 1e9;
  float lightness = mode == 0 ? -1.0 : clamp(inputLab.x,0.0,1.0);
  int entries = pairCount >= 0 ? pairCount : total;
  for (int i = 0; i < 256; i++) {
    if (i >= entries) break;
    int candidate = i;
    if (pairCount >= 0) {
      vec4 pair = texelFetch(u_constraintRows, ivec2(u_constraintPairs + i, row), 0);
      ivec2 slots = ivec2(pair.xy);
      candidate = slots.x == bestSlot ? slots.y : slots.y == bestSlot ? slots.x : -1;
      if (candidate < 0) continue;
      if (pair.z >= 0.0) {
        if (lightness < 0.0) lightness = clamp(paletteLab(inputColor).x, 0.0, 1.0);
        if (lightness < pair.z || lightness > pair.w) continue;
      }
    } else if (candidate == bestSlot || (candidate >= count && !paletteAccess(candidate, row, 10))) continue;
    vec3 rgb = texelFetch(u_constraintRows, ivec2(candidate + 1, row), 0).rgb;
    vec4 lab = mode == 0 ? vec4(0.0) : texelFetch(u_constraintRows, ivec2(u_constraintLab + candidate, row), 0);
    vec3 d = inputColor - rgb;
    float distance = mode == 0 ? dot(weight, d*d) : paletteLabDistance(inputLab, lab, mode, hue);
    if (distance < secondDistance || distance == secondDistance && candidate < partner) {
      partner = candidate;
      second = rgb;
      secondLab = lab;
      secondDistance = distance;
    }
  }
  if (partner < 0) return color;
  float threshold = .5+(rank-.5)*amount;
  if (mode != 0) {
    float reach = paletteLabDistance(firstLab,secondLab,mode,hue);
    return reach > 0.0 && .5*(firstDistance+reach-secondDistance) >= threshold*reach ? second : color;
  }
  vec3 delta = second-best;
  if (dot(weight*delta,inputColor-best) >= threshold*dot(weight,delta*delta)) color = second;
  return color;
}
`;function $e(s,r){const n=r?W.replace("float gain = texelFetch(u_constraintRows, ivec2(7, row), 0).a;","float gain = 1.0;").replace("ivec2 grid = ivec2(floor(vec2(p) / scale));",`ivec2 pixel=ivec2(p.x,textureSize(u_markWorld,0).y-1-p.y);
  vec4 rule=texelFetch(u_constraintRows,ivec2(u_constraintAnchor,row),0);
  vec3 placement=texelFetch(u_constraintRows,ivec2(u_constraintAnchor+1,row),0).xyz;
  int space=int(placement.x);
  gain=markGain(pixel,rule,space,scale,placement.yz);
  if(gain<=0.)return color;
  ivec2 grid=positiveGrid(markCoordinates(pixel,p,rule,space,scale),size);`):W;return`${N}${r?"uniform int u_constraintAnchor;":""}${n}
bool g_constrained = false;
${s?`${V}
uniform highp sampler2D u_maskOwner;
vec3 defaultMaskColor(vec3 rgb, ivec2 p) {
  float th = (BAYER[(p.x & 3) + ((p.y & 3) << 2)] + 0.5) / 16.0 - 0.5;
  rgb = clamp(rgb + th * u_dither, 0.0, 1.0);
  int best = 0; float bd = 1e9;
  for (int i = 0; i < u_pal.length(); i++) {
    if (i >= u_n) break;
    vec3 d = rgb - u_pal[i];
    float dd = dot(d*d, vec3(0.30, 0.55, 0.15));
    if (dd < bd) { bd = dd; best = i; }
  }
  return u_grade > 0.5 ? u_out[best] : u_pal[best];
}`:""}
bool constrainPalette(ivec2 p, vec3 inputColor, out vec3 color) {
  int index = dabAt(p);
  if (index < 0) return false;
  int slot = contributionSlot(index);
  if (slot == 0) return false;
  ivec2 pos = ivec2(p.x, textureSize(u_idxTex, 0).y - 1 - p.y);
  color = paletteRow(slot,inputColor,pos);
  ${s?`if (maskSettings(slot).x != 0.0) {
    vec2 encoded = floor(texelFetch(u_maskOwner,p,0).rg * 255.0 + 0.5);
    float amount = dot(encoded, vec2(1.0,256.0)) / 65535.0;
    if (amount < 1.0) {
      vec3 base = u_constraintDefault > 0 && maskSettings(u_constraintDefault).x == 0.0 ?
        paletteRow(u_constraintDefault,inputColor,pos) : defaultMaskColor(inputColor,p);
      color = mix(base,color,amount);
    }
  }`:""}
  return true;
}`}function Ve(s,{water:r=!1,airPockets:n=!1,layered:L=!1,atlas:T=!1,paletteConstraints:z=!1,masked:o=!1,contributions:v=!1,layeredGlass:y=!1,materialStyles:p=!1,environment:f=!1,emitterFog:c=!1,relighting:i=!1,packedTone:u=!1,cutaway:b,facingColors:C=!1,protectGaps:w=!1,marks:a=!1,patternedResolve:d=!0,coloredResolve:e=!0,paintResolve:j=!0}={}){const t=`
uniform highp sampler2D u_waterMask;
ivec2 waterPixel(ivec2 p) {
  vec3 mark = texelFetch(u_waterMask, p, 0).rgb;
  if (mark.x < 0.98) return p;
  int body = int(round(mark.y * 255.0)), code = int(round(mark.z * 255.0));
  ivec2 shift = ivec2(code % 9 - 4, code / 9 - 4);
  ivec2 dest = clamp(p + shift, ivec2(0), textureSize(u_waterMask, 0) - 1);
  vec3 other = texelFetch(u_waterMask, dest, 0).rgb;
  return other.x >= 0.98 && int(round(other.y * 255.0)) == body ? dest : p;
}
`,$=`
uniform highp sampler2D u_detailFlags;
int detailAt(highp sampler2D owners, ivec2 p) {
  ivec3 owner = ivec3(round(texelFetch(owners, p, 0).rgb * 255.0));
  int i = owner.r + owner.g * 256 + owner.b * 65536 - 1;
  if (i < 0) return 0;
  return 8 | int(texelFetch(u_detailFlags, ivec2((i >> 2) & 511, i >> 11), 0)[i & 3]);
}
bool protectedGap(highp sampler2D owners, sampler2D depths, ivec2 p) {
  ivec2 size = textureSize(depths, 0);
  float depth = texelFetch(depths, p, 0).r;
  for (int axis = 0; axis < 2; axis++) {
    ivec2 step = axis == 0 ? ivec2(1, 0) : ivec2(0, 1);
    ivec2 a = p - step, b = p + step;
    if (any(lessThan(a, ivec2(0))) || any(greaterThanEqual(b, size))) continue;
    float front = max(texelFetch(depths, a, 0).r, texelFetch(depths, b, 0).r);
    if (depth - front <= 0.004) continue;
    int group = detailAt(owners, a) >> 4;
    if (group != 0 && group == (detailAt(owners, b) >> 4)) return true;
  }
  return false;
}
`,F=`#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`,S=`#version 300 es
precision highp float;
${z||p||i||w?"precision highp int;":""}
uniform sampler2D u_scene, u_depth, u_crispScene, u_crispDepth;
${f?G(c):""}
uniform bool u_paintOn;
${i?E+"uniform vec3 u_relightFog; uniform vec2 u_relightFogRange;":""}
uniform vec3 u_line;
uniform float u_edge;
// the tone look (a diorama's look.tone, or the Tone option: PixelLook's stipple): brightness below the cutoff is black, the rest
// mapped onto the stops (u_toneStops: colour, and its place in .a), each pixel between two stops taking one or the other by its rank
// in a fixed pattern (Bayer or blue noise) on the screen's art grid
uniform float u_toneOn, u_toneCut, u_toneAmt; uniform int u_toneN; uniform highp sampler2D u_toneStops;
${u?"uniform ivec2 u_toneThSize;":"uniform highp sampler2D u_toneTh;"}
uniform vec3 u_pal[${g}], u_out[${g}], u_outl[${g}];   // (u_outl: what each colour is shown as where a carried light falls on it)
uniform int u_n;
uniform float u_grade; uniform float u_bars; uniform int u_remapLine;
uniform float u_dither, u_luma, u_bypass, u_colored, u_refract, u_ao, u_aor;
uniform float u_lines, u_lineGap, u_lineK, u_lineLit;
uniform vec2 u_portSize;
uniform vec4 u_harborSky;
vec3 port(vec2 p){
 float h=smoothstep(-.55,.47,p.y-.22*u_harborSky.w);
 return mix(mix(vec3(.73,.69,.745),vec3(.814,.928,.934),h),mix(vec3(.247,.198,.337),vec3(.14,.262,.428),h),u_harborSky.y);
}

uniform float u_inkGap;
uniform float u_pickPower;
float lampLevel(float packedLight){
  if(u_pickPower<=0.)return packedLight;
  return clamp((packedLight-.6875*step(.5,packedLight))*3.2,0.,1.);
}
float pickedAt(ivec2 p){
  float sampleLight=u_colored>.5 ? texelFetch(u_crispDepth,p,0).b : texelFetch(u_depth,p,0).b;
  return smoothstep(.375,.625,sampleLight);
}
vec3 tracePick(ivec2 p,vec3 color){
  if(u_pickPower<=0.)return color;
  float self=pickedAt(p);
  if(self<=0.)return color;
  ivec2 hi=(u_colored>.5 ? textureSize(u_crispDepth,0) : textureSize(u_depth,0))-1;
  ivec2 x=ivec2(1,0),y=ivec2(0,1);
  float l=pickedAt(max(p-x,ivec2(0))), r=pickedAt(min(p+x,hi));
  float b=pickedAt(max(p-y,ivec2(0))), t=pickedAt(min(p+y,hi));
  // A missing sample inside a splat field is not a silhouette. Require
  // support one more pixel beyond the edge to prevent sparkling crosses.
  float l2=pickedAt(max(p-2*x,ivec2(0))),r2=pickedAt(min(p+2*x,hi));
  float b2=pickedAt(max(p-2*y,ivec2(0))),t2=pickedAt(min(p+2*y,hi));
  float rim=1.-min(min(max(l,l2),max(r,r2)),min(max(b,b2),max(t,t2)));
  float halo=1.-min(min(l2,r2),min(t2,b2));
  if(halo>0. && rim<1.){
    float l3=pickedAt(max(p-3*x,ivec2(0))),r3=pickedAt(min(p+3*x,hi));
    float b3=pickedAt(max(p-3*y,ivec2(0))),t3=pickedAt(min(p+3*y,hi));
    halo=1.-min(min(max(l2,l3),max(r2,r3)),min(max(b2,b3),max(t2,t3)));
  }
  vec3 warm=color+(1.-color)*vec3(.16,.095,.035);
  vec3 glow=mix(warm,vec3(1.,.64,.25),.32*halo);
  return mix(color,mix(glow,vec3(1.,.956,.723),.95*rim),self*u_pickPower);
}
out vec4 o;
${r?M(n,L,T)+t:""}
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
const ivec2 AOT[8] = ivec2[8](ivec2(2, 0), ivec2(-2, 0), ivec2(0, 2), ivec2(0, -2), ivec2(1, 1), ivec2(-1, 1), ivec2(1, -1), ivec2(-1, -1));
// light in the air behind a round stained window (a diorama's .glass): the window's centre and radius, the way its light travels, six glass
// colours, and the eye. Each pixel's line of sight is walked where it crosses the beam; every step adds the colour of the pane it lies behind,
// thinned or thickened by a haze that drifts, and the sum is added to the finished picture: this is light, so it is not held to the palette.
uniform mat4 u_gview; uniform vec3 u_geye, u_gd; uniform vec4 u_gw, u_gcam; uniform float u_gk, u_gtime, u_gortho; uniform vec3 u_gc[6];
// colour per pixel (a diorama's look.pixel): the solid dab in front at each pixel (u_idxTex), what it is coloured from (u_pixTex: its
// ramp, how lit, its pattern, the way its surface truly faces), its middle (u_data); the camera, to meet each pixel's line of sight
// with the dab's plane; the patterns and ramps. The pixel is coloured at that exact place, its light the mean of the pixels round
// it on the same ramp and surface, and a stone, tile or board's edge is drawn where the cell changes from this pixel to the next
uniform highp sampler2D u_idxTex, u_pixTex, u_dat; uniform float u_pixOn, u_tanF, u_asp, u_fpG, u_ol, u_olEps, u_olGap, u_ptime, u_portho, u_shape; uniform int u_olK; uniform mat4 u_pview; uniform vec3 u_peye;
uniform vec4 u_patK4[8], u_patP[128], u_rmp4[128], u_rmpN4[16]; uniform float u_detail;
int jm2(int v) { return v - 2 * int(trunc(float(v) * 0.5)); }   // (v % 2 as script does it, negative for a negative odd v)
int dabAt(ivec2 q) { ivec2 s = textureSize(u_idxTex, 0); if (q.x < 0 || q.y < 0 || q.x >= s.x || q.y >= s.y) return -1;
  vec4 e = texelFetch(u_idxTex, q, 0) * 255.0; return int(e.r + 0.5) + int(e.g + 0.5) * 256 + int(e.b + 0.5) * 65536 - 1; }
vec4 pixA(int i) { return texelFetch(u_pixTex, ivec2((i & 1023) * 2, i >> 10), 0); }
vec4 pixB(int i) { return texelFetch(u_pixTex, ivec2((i & 1023) * 2 + 1, i >> 10), 0); }
uint hsh(int i, int j, int k, int s) { uint h = uint(i) * 374761393u + uint(j) * 668265263u + uint(k) * 1440662683u + uint(s) * 1274126177u;
  h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; return h; }
float hsf(int i, int j, int k, int s) { return float(hsh(i, j, k, s)) / 4294967296.0; }
int rlen(int r) { return int(u_rmpN4[r >> 2][r & 3] + 0.5) & 15; }
bool lineOff(int r) { return (int(u_rmpN4[r >> 2][r & 3] + 0.5) & 16) != 0; }
// two ramps of one material (its shade ramp and its lit one share colours where they meet): not an edge between things
bool sameStuff(int a, int b) { return a == b || (int(u_rmpN4[a >> 2][a & 3] + 0.5) >> 5) == (int(u_rmpN4[b >> 2][b & 3] + 0.5) >> 5); }
int rampAt(int r, int b) { int x = r * 8 + clamp(b, 0, rlen(r) - 1); return int(u_rmp4[x >> 2][x & 3] + 0.5); }
int bandOf(int r, float t) { return clamp(int(floor(t * float(rlen(r)))), 0, rlen(r) - 1); }
float lvl(float px0, float fp) { return fp > 0.0 ? px0 * exp2(floor(log2(fp / px0) + 0.5)) : px0; }
// where this pixel's line of sight meets the plane of dab i, and how big a screen pixel is there
vec4 hitOf(ivec2 q, int i, vec3 n) { ivec2 sz = textureSize(u_idxTex, 0);
  vec3 v = vec3(((float(q.x) + 0.5) / float(sz.x) * 2.0 - 1.0) * u_tanF * u_asp, ((float(q.y) + 0.5) / float(sz.y) * 2.0 - 1.0) * u_tanF, -1.0);
  // (orthographic: each line of sight starts at its own point on the picture's plane and all run straight ahead)
  vec3 o0 = u_portho > 0.5 ? u_peye + transpose(mat3(u_pview)) * vec3(v.xy, 0.0) : u_peye;
  vec3 d = transpose(mat3(u_pview)) * (u_portho > 0.5 ? vec3(0.0, 0.0, -1.0) : v); vec3 c = texelFetch(u_dat, ivec2((i & 511) << 2, i >> 9), 0).xyz;
  float den = dot(n, d), s = abs(den) > 1e-6 ? dot(n, c - o0) / den : 0.0;
  // (a pixel's size on the surface, for the pattern's level: the same over a whole face, from the camera's distance and the face's slant)
  float ce = abs(dot(n, vec3(u_pview[0][2], u_pview[1][2], u_pview[2][2])));
  return s > 0.0 ? vec4(o0 + d * s, u_fpG / max(0.3, ce)) : vec4(c, 0.0); }
// a pattern's cell where the pixel lands (the same over one stone, tile or board), and the colours of its body and edges
struct Cell { ivec3 key, sel; int body, below, above, left; };
ivec2 g_q;   // (the pixel being coloured, for patterns drawn as upright pixel pictures)
float g_fp;   // (and the size of a screen pixel on its surface)
/* points pinned to the world, nested over detail levels. Level L's cells (a size times 2^L) each show one point: the one its chosen
   child shows, and so down to the finest level (LMIN). So a point shown at one level is shown at every finer one, in the same place:
   zooming out takes points away one by one (between L and L + 1 the cells not chosen by their parent go, each at its own moment)
   and zooming in brings them back; none ever moves */
const int LMIN = -2;
bool shown2(ivec2 c, int L, float f, int sd) { ivec2 pa = ivec2(floor(vec2(c) * 0.5)); int ch = int(hsf(pa.x, pa.y, 21 + L, sd) * 4.0);
  return c - pa * 2 == ivec2(ch & 1, ch >> 1) || hsf(c.x, c.y, 41 + L, sd) >= f; }
ivec2 atom2(ivec2 c, int L, int sd) { for (int l = 0; l < 8; l++) { if (L - l <= LMIN) break; int ch = int(hsf(c.x, c.y, 20 + L - l, sd) * 4.0); c = c * 2 + ivec2(ch & 1, ch >> 1); } return c; }
bool shown3(ivec3 c, int L, float f, int sd) { ivec3 pa = ivec3(floor(vec3(c) * 0.5)); int ch = int(hsf(pa.x + 7 * pa.z, pa.y, 21 + L, sd) * 8.0);
  return c - pa * 2 == ivec3(ch & 1, (ch >> 1) & 1, ch >> 2) || hsf(c.x + 7 * c.z, c.y, 41 + L, sd) >= f; }
ivec3 atom3(ivec3 c, int L, int sd) { for (int l = 0; l < 8; l++) { if (L - l <= LMIN) break; int ch = int(hsf(c.x + 7 * c.z, c.y, 20 + L - l, sd) * 8.0); c = c * 2 + ivec3(ch & 1, (ch >> 1) & 1, ch >> 2); } return c; }
// (the level for a surface's pixel size: L and how far toward L + 1)
int nestL(float p, out float f) { float lam = clamp(log2(max(g_fp, 1e-6) / p), float(LMIN), 4.0); int L = int(floor(lam)); f = lam - float(L); return L; }
const int TUFTS[6] = int[6](17732, 4782, 324, 11118, 2700, 8524); const int LEAFM[4] = int[4](2274, 4812, 10692, 5312); const int CLUMPS[4] = int[4](42975166, 17211164, 38797084, 9150366); const int NEEDLES[4] = int[4](21956, 3268, 24964, 10368); const int CRACKS[4] = int[4](1100, 4289, 368, 192); const int RIPPLES[4] = int[4](14, 108, 7, 22);
vec3 unfoldN(vec2 q, vec3 dflt) { if (q.x > 8.0) return dflt; float y = 1.0 - abs(q.x) - abs(q.y); vec2 xz = q;
  if (y < 0.0) xz = (1.0 - abs(q.yx)) * vec2(q.x >= 0.0 ? 1.0 : -1.0, q.y >= 0.0 ? 1.0 : -1.0); return normalize(vec3(xz.x, y, xz.y)); }
Cell cellAtL(int k, int r, vec3 P, vec3 n, vec3 fn, float t, float p) {
  Cell C; C.key = ivec3(-99999); C.sel = ivec3(0); int b = bandOf(r, t); C.body = rampAt(r, b); C.below = C.body; C.above = C.body; C.left = C.body;
  int kind = int(u_patK4[k >> 2][k & 3] + 0.5); vec4 a = u_patP[k * 4], e = u_patP[k * 4 + 1]; int sd = int(e.x + 0.5);
  if (kind == 1) {   // stones in courses
    float sl = a.x * p, sh = a.y * p; vec3 uvf = abs(n.y) > 0.7 ? vec3(P.x, P.z, 0.0) : abs(n.x) > abs(n.z) ? vec3(P.z * sign(n.x == 0.0 ? 1.0 : n.x), P.y, 1.0) : vec3(-P.x * sign(n.z == 0.0 ? 1.0 : n.z), P.y, 2.0);
    int face = int(uvf.z), row = int(floor(uvf.y / sh)); float off = float(jm2(row)) * 0.5 * sl + hsf(row, face, 0, sd) * sl * 0.3;
    int slot = int(floor((uvf.x + off) / sl)); float su = uvf.x + off - float(slot) * sl;
    bool halfS = hsf(slot, row, face, sd + 9) > 0.86, keepS = hsf(slot, row, face, sd + 7) > 0.28; int col;
    if (halfS && su > sl * 0.5) col = slot * 2 + 1; else if (keepS) col = slot * 2;
    else { int s2 = slot - 1; col = s2 * 2; for (int g = 0; g < 4; g++) { if (hsf(s2, row, face, sd + 9) > 0.86) { col = s2 * 2 + 1; break; } if (hsf(s2, row, face, sd + 7) > 0.28 || g == 3) { col = s2 * 2; break; } s2--; } }
    float hv = hsf(col, row, face, sd + 3); int dd = hv < a.w * 0.6 ? -1 : hv > 1.0 - a.w * 0.4 ? 1 : 0; int n0 = rlen(r);
    C.body = rampAt(r, b + dd); C.below = rampAt(r, b - int(a.z + 0.5)); C.left = C.below; C.above = rampAt(r, b + dd + (b < n0 - 1 ? 1 : 0));
    C.key = ivec3(face, row, col);
  } else if (kind == 2) {   // boards
    float w = a.x * p; int ax = int(a.y + 0.5); float al = ax == 0 ? P.x : ax == 1 ? P.z : P.y;
    float cc = ax == 2 ? (abs(n.x) > abs(n.z) ? P.z : P.x) : abs(n.y) > 0.7 ? (ax == 0 ? P.z : P.x) : P.y;
    int k0 = int(floor(cc / w)); bool wide = hsf(k0, 9, 0, sd) < 0.3; int kk = wide && jm2(k0) != 0 ? k0 - 1 : k0;
    float len = (6.0 + 10.0 * hsf(kk, 0, 0, sd)) * p * 4.0, ee = al + hsf(kk, 1, 0, sd) * len; int seg = int(floor(ee / len));
    C.body = rampAt(r, b + (hsf(kk, seg, 4, sd) < 0.2 ? -1 : 0)); C.below = rampAt(r, b - 2); C.left = C.below; C.above = C.body;
    C.key = ivec3(kk, seg, 0);
  } else if (kind == 3) {   // tiles: the lower edge a lit lip, the upper edge in the row above's shadow, the sides seams
    float tw = a.x * p, th = a.y * p, u = abs(n.x) > abs(n.z) ? P.z : P.x; int row = int(floor(P.y / th));
    float off = float(jm2(row)) * 0.5 * tw; int col = int(floor((u + off) / tw));
    C.body = rampAt(r, b + (hsf(col, row, 0, sd) < 0.08 ? -1 : 0)); C.below = rampAt(r, b + 1); C.above = rampAt(r, b - 2);
    C.left = P.y - float(row) * th < th * 0.5 ? rampAt(r, b - 1) : C.body;   // (seams only on a tile's lower half: shingles, not a grid)
    C.key = ivec3(row, col, 1);
  } else if (kind == 6) {   // thatch: courses along the eaves, bundles shading them, ragged feet; a course is one cell
    float ch = a.x * p, bw = a.y * p, u = abs(n.x) > abs(n.z) ? P.z : P.x; int row = int(floor(P.y / ch)); float f = P.y - float(row) * ch;
    int cU = int(floor((u + hsf(row + 1, 0, 2, sd) * bw) / bw)); float sagU = floor(hsf(cU, row + 1, 1, sd) * (a.z + 0.999)) * p; int col;
    if (f >= ch - sagU) { row++; col = cU; } else col = int(floor((u + hsf(row, 0, 2, sd) * bw) / bw));
    float hv = hsf(col, row, 3, sd); int dd = hv < 0.28 ? -1 : hv > 0.82 ? 1 : 0;
    C.body = rampAt(r, b + dd); C.below = rampAt(r, b + 1); C.above = rampAt(r, b - 2); C.left = rampAt(r, b - 1);
    C.key = ivec3(row, 0, 6);
  } else if (kind == 5) {   // leaves: clusters round Worley points, each lit as a dome and as the crown's shape: scalloped band edges
    float cl = a.x * p; vec3 g = P / cl; ivec3 ig = ivec3(floor(g)); float best = 1e9; vec3 fq = vec3(0.0);
    for (int kz = -1; kz <= 1; kz++) for (int ky = -1; ky <= 1; ky++) for (int kx = -1; kx <= 1; kx++) { ivec3 c3 = ig + ivec3(kx, ky, kz);
      vec3 q = vec3(c3) + 0.15 + 0.7 * vec3(hsf(c3.x, c3.y, c3.z, sd), hsf(c3.x, c3.y, c3.z, sd + 1), hsf(c3.x, c3.y, c3.z, sd + 2)); vec3 dq = q - g; float d2 = dot(dq, dq);
      if (d2 < best) { best = d2; fq = q; } }
    vec3 L = e.yzw, dd = normalize(P - fq * cl), nc = normalize(fn * (1.0 - a.y) + dd * a.y);
    float t2 = t + a.z * (max(0.0, dot(nc, L)) - max(0.0, dot(fn, L))); int b2 = bandOf(r, t2), body = rampAt(r, b2);
    // leaf marks: little upright pixel pictures of leaves at points over the crown, darker in the light and lighter in the shade
    if (a.w > 0.0) { float fr; int L = nestL(p, fr); float mc = u_patP[k * 4 + 2].x * p * exp2(float(L)), mA = u_patP[k * 4 + 2].x * p * exp2(float(LMIN)); ivec3 mg = ivec3(floor(P / mc)); int best = -9, col = -1; ivec2 sz = textureSize(u_idxTex, 0); mat3 V = mat3(u_pview);
      for (int kz = -1; kz <= 1; kz++) for (int ky = -1; ky <= 1; ky++) for (int kx = -1; kx <= 1; kx++) { ivec3 cL = mg + ivec3(kx, ky, kz); if (!shown3(cL, L, fr, sd)) continue; ivec3 c3 = atom3(cL, L, sd);
        if (hsf(c3.x, c3.y, c3.z, sd + 5) > a.w) continue;
        vec3 Q = (vec3(c3) + 0.15 + 0.7 * vec3(hsf(c3.x, c3.y, c3.z, sd), hsf(c3.x, c3.y, c3.z, sd + 1), hsf(c3.x, c3.y, c3.z, sd + 2))) * mA;
        if (dot(Q - P, Q - P) > mc * mc * 1.5) continue;
        vec3 vs = V * (Q - u_peye); float iw = u_portho > 0.5 ? 1.0 : 1.0 / max(-vs.z, 1e-6);
        vec2 sc = vec2((vs.x * iw / (u_tanF * u_asp) + 1.0) * 0.5 * float(sz.x) - 0.5, (vs.y * iw / u_tanF + 1.0) * 0.5 * float(sz.y) - 0.5);
        int ox = int(floor(float(g_q.x) - sc.x + 0.5)), oy = int(floor(float(g_q.y) - sc.y + 0.5));
        if (abs(ox) > 2 || oy < 0 || oy > 2 || oy <= best) continue;
        int m = LEAFM[int(hsf(c3.x, c3.y, c3.z, sd + 6) * 4.0) % 4]; if (((m >> (oy * 5 + ox + 2)) & 1) == 0) continue;
        best = oy; col = rampAt(r, b2 + (float(b2) >= float(rlen(r)) * 0.5 ? -1 : 1)); }
      if (col >= 0) body = col; }
    C.body = body; C.below = body; C.above = body; C.left = body; C.key = ivec3(floor(fq));
  } else if (kind == 7) {   // turf: an even ground (darker in big patches) scattered with upright tufts, each a little pixel picture anchored to the ground
    float ps = a.z, pn = sin(P.x / ps + 1.3 * sin(P.z / (ps * 1.7))) * sin(P.z / ps + 0.9 * sin(P.x / (ps * 1.3)));
    float fr; int L = nestL(p, fr); float cl = a.x * p * exp2(float(L)), cA = a.x * p * exp2(float(LMIN));
    int bb = max(0, b - (pn > 0.55 ? 1 : 0) + int(floor(e.z + 0.5))), body = rampAt(r, bb); int ix = int(floor(P.x / cl)), iz = int(floor(P.z / cl));
    if (n.y >= 0.5) {
      int d = bb <= rlen(r) - 2 ? 1 : -1, best = -9, col = -1, nf = int(a.w + 0.5); bool shade = false; vec4 F0 = u_patP[k * 4 + 2], F1 = u_patP[k * 4 + 3];
      ivec2 sz = textureSize(u_idxTex, 0); mat3 V = mat3(u_pview);
      for (int kz = -1; kz <= 1; kz++) for (int kx = -1; kx <= 1; kx++) { ivec2 c2 = ivec2(ix + kx, iz + kz); if (!shown2(c2, L, fr, sd)) continue;
        ivec2 at2 = atom2(c2, L, sd); int ax = at2.x, cz = at2.y;
        if (hsf(ax, cz, 4, sd) > a.y) continue;
        vec2 qw = vec2((float(ax) + 0.15 + 0.7 * hsf(ax, cz, 0, sd)) * cA, (float(cz) + 0.15 + 0.7 * hsf(ax, cz, 1, sd)) * cA);
        vec3 vs = V * (vec3(qw.x, P.y, qw.y) - u_peye); float iw = u_portho > 0.5 ? 1.0 : 1.0 / max(-vs.z, 1e-6);
        vec2 sc = vec2((vs.x * iw / (u_tanF * u_asp) + 1.0) * 0.5 * float(sz.x) - 0.5, (vs.y * iw / u_tanF + 1.0) * 0.5 * float(sz.y) - 0.5);
        int oy = int(floor(float(g_q.y) - sc.y + 0.5));
        int lean = e.w > 0.5 && oy >= 2 && sin(u_ptime * 1.5 - (qw.x * 0.8 + qw.y * 0.6) * 3.0) > 0.5 ? 1 : 0;   // (gusts over the lawn: tops lean a pixel)
        int ox = int(floor(float(g_q.x) - sc.x + 0.5)) - lean;
        if (hsf(ax, cz, 8, sd) < e.y) {   // (a clump: bigger, a step lighter, its top two, a dark line under it)
          if (oy == -1 && abs(ox) <= 2) shade = true;
          if (abs(ox) > 3 || oy < 0 || oy > 3 || oy <= best) continue;
          int m = CLUMPS[int(hsf(ax, cz, 6, sd) * 4.0) % 4], bit = oy * 7 + ox + 3; if (((m >> bit) & 1) == 0) continue;
          best = oy; col = rampAt(r, bb + (d > 0 ? (oy == 3 || ((m >> (bit + 7)) & 1) == 0 ? 2 : 1) : d)); continue; }
        if (oy == -1 && abs(ox) <= 1) shade = true;
        if (abs(ox) > 2 || oy < 0 || oy > 2 || oy <= best) continue;
        float hf = hsf(ax, cz, 5, sd); int fl = -1; if (nf > 0 && hf < F0.y) fl = 0; else if (nf > 1 && hf < F0.y + F1.x) fl = 1;
        int m = fl >= 0 ? 4548 : TUFTS[int(hsf(ax, cz, 6, sd) * 6.0) % 6];
        if (((m >> (oy * 5 + ox + 2)) & 1) == 0) continue;
        best = oy;
        if (fl == 0) col = int((ox == 0 && oy == 1 ? F0.z : F0.x) + 0.5); else if (fl == 1) col = int((ox == 0 && oy == 1 ? F1.y : F0.w) + 0.5);
        else col = rampAt(r, bb + (oy == 2 && d > 0 ? 2 : d)); }
      if (col >= 0) body = col; else if (shade) body = rampAt(r, bb - 1);
    }
    C.body = body; C.below = body; C.above = body; C.left = body; C.sel = ivec3(0, 0, 7);
  } else if (kind == 9) {   // needles: a conifer's tier lit as its cone, needle marks a step lighter, dark under the tier above
    int body = C.body; float fr; int L = nestL(p, fr); float mc = a.z * p * exp2(float(L)), mA = a.z * p * exp2(float(LMIN)); ivec3 mg = ivec3(floor(P / mc)); int best = -9; ivec2 sz = textureSize(u_idxTex, 0); mat3 V = mat3(u_pview);
    for (int kz = -1; kz <= 1; kz++) for (int ky = -1; ky <= 1; ky++) for (int kx = -1; kx <= 1; kx++) { ivec3 cL = mg + ivec3(kx, ky, kz); if (!shown3(cL, L, fr, sd)) continue; ivec3 c3 = atom3(cL, L, sd);
      if (hsf(c3.x, c3.y, c3.z, sd + 5) > a.y) continue;
      vec3 Q = (vec3(c3) + 0.15 + 0.7 * vec3(hsf(c3.x, c3.y, c3.z, sd), hsf(c3.x, c3.y, c3.z, sd + 1), hsf(c3.x, c3.y, c3.z, sd + 2))) * mA;
      if (dot(Q - P, Q - P) > mc * mc * 1.5) continue;
      vec3 vs = V * (Q - u_peye); float iw = u_portho > 0.5 ? 1.0 : 1.0 / max(-vs.z, 1e-6);
      vec2 sc = vec2((vs.x * iw / (u_tanF * u_asp) + 1.0) * 0.5 * float(sz.x) - 0.5, (vs.y * iw / u_tanF + 1.0) * 0.5 * float(sz.y) - 0.5);
      int ox = int(floor(float(g_q.x) - sc.x + 0.5)), oy = int(floor(float(g_q.y) - sc.y + 0.5));
      if (abs(ox) > 2 || oy < 0 || oy > 2 || oy <= best) continue;
      int m = NEEDLES[int(hsf(c3.x, c3.y, c3.z, sd + 6) * 4.0) % 4]; if (((m >> (oy * 5 + ox + 2)) & 1) == 0) continue;
      best = oy; body = rampAt(r, b + (b >= rlen(r) - 1 ? -1 : 1)); }
    C.body = body; C.below = body; C.left = body; C.above = rampAt(r, b - 2); C.key = ivec3(int(a.x + 0.5), 0, 9);
  } else if (kind == 10) {   // rock: plain stone with upright marks of cracks (two steps darker) and now and then a pebble of light
    int body = C.body; float fr; int L = nestL(p, fr); float mc = a.x * p * exp2(float(L)), mA = a.x * p * exp2(float(LMIN)); ivec3 mg = ivec3(floor(P / mc)); int best = -9; ivec2 sz = textureSize(u_idxTex, 0); mat3 V = mat3(u_pview);
    for (int kz = -1; kz <= 1; kz++) for (int ky = -1; ky <= 1; ky++) for (int kx = -1; kx <= 1; kx++) { ivec3 cL = mg + ivec3(kx, ky, kz); if (!shown3(cL, L, fr, sd)) continue; ivec3 c3 = atom3(cL, L, sd);
      if (hsf(c3.x, c3.y, c3.z, sd + 5) > a.y) continue;
      vec3 Q = (vec3(c3) + 0.15 + 0.7 * vec3(hsf(c3.x, c3.y, c3.z, sd), hsf(c3.x, c3.y, c3.z, sd + 1), hsf(c3.x, c3.y, c3.z, sd + 2))) * mA;
      if (dot(Q - P, Q - P) > mc * mc * 1.5) continue;
      vec3 vs = V * (Q - u_peye); float iw = u_portho > 0.5 ? 1.0 : 1.0 / max(-vs.z, 1e-6);
      vec2 sc = vec2((vs.x * iw / (u_tanF * u_asp) + 1.0) * 0.5 * float(sz.x) - 0.5, (vs.y * iw / u_tanF + 1.0) * 0.5 * float(sz.y) - 0.5);
      int ox = int(floor(float(g_q.x) - sc.x + 0.5)), oy = int(floor(float(g_q.y) - sc.y + 0.5));
      if (abs(ox) > 2 || oy < 0 || oy > 2 || oy <= best) continue;
      int mi = int(hsf(c3.x, c3.y, c3.z, sd + 6) * 4.0) % 4; if (((CRACKS[mi] >> (oy * 5 + ox + 2)) & 1) == 0) continue;
      best = oy; body = rampAt(r, b + (mi == 3 ? 1 : -2)); }
    C.body = body; C.below = body; C.above = body; C.left = body;
  } else if (kind == 8) {   // water: its own colour as it was made (shallows, foam), with ripples twinkling on it
    float fr; int L = nestL(p, fr); float cl = a.x * p * exp2(float(L)), cA = a.x * p * exp2(float(LMIN));
    C.body = -2; int ix = int(floor(P.x / cl)), iz = int(floor(P.z / cl)); C.sel = ivec3(0, 0, 8);
    ivec2 sz = textureSize(u_idxTex, 0); mat3 V = mat3(u_pview);
    for (int kz = -1; kz <= 1; kz++) for (int kx = -1; kx <= 1; kx++) { ivec2 c2 = ivec2(ix + kx, iz + kz); if (!shown2(c2, L, fr, sd)) continue;
      ivec2 at2 = atom2(c2, L, sd); int ax = at2.x, cz = at2.y;
      if (hsf(ax, cz, 4, sd) > a.y) continue; float ph = u_ptime * a.z + hsf(ax, cz, 7, sd); if (fract(ph) > 0.6) continue;
      vec3 vs = V * (vec3((float(ax) + 0.15 + 0.7 * hsf(ax, cz, 0, sd)) * cA, P.y, (float(cz) + 0.15 + 0.7 * hsf(ax, cz, 1, sd)) * cA) - u_peye); float iw = u_portho > 0.5 ? 1.0 : 1.0 / max(-vs.z, 1e-6);
      vec2 sc = vec2((vs.x * iw / (u_tanF * u_asp) + 1.0) * 0.5 * float(sz.x) - 0.5, (vs.y * iw / u_tanF + 1.0) * 0.5 * float(sz.y) - 0.5);
      int ox = int(floor(float(g_q.x) - sc.x + 0.5)), oy = int(floor(float(g_q.y) - sc.y + 0.5)), m = RIPPLES[int(hsf(ax, cz, 6, sd) * 4.0) % 4];
      if (abs(ox) <= 2 && oy >= 0 && oy <= 1 && ((m >> (oy * 5 + ox + 2)) & 1) != 0) { C.body = rampAt(r, b + 2); break; } }
    C.below = C.body; C.above = C.body; C.left = C.body;
  } else if (kind == 4) {   // grass: darker patches, tufts, flowers
    float ps = a.z, pn = sin(P.x / ps + 1.3 * sin(P.z / (ps * 1.7))) * sin(P.z / ps + 0.9 * sin(P.x / (ps * 1.3)));
    int bb = pn > 0.55 ? max(0, b - 1) : b; float cl = a.y * p; int ii = int(floor(P.x / cl)), kz = int(floor(P.z / cl));
    float h = hsf(ii, kz, 0, sd), cx = (float(ii) + 0.25 + 0.5 * hsf(ii, kz, 1, sd)) * cl, cz = (float(kz) + 0.25 + 0.5 * hsf(ii, kz, 2, sd)) * cl;
    float dx = (P.x - cx) / p, dz = (P.z - cz) / p, f = 0.0; int body = rampAt(r, bb); int nf = int(a.w + 0.5);
    vec4 F0 = u_patP[k * 4 + 1], F1 = u_patP[k * 4 + 2], F2 = u_patP[k * 4 + 3];
    float fc[3] = float[3](F0.y, F1.x, F1.w), fs[3] = float[3](F0.z, F1.y, F2.x), fm[3] = float[3](F0.w, F1.z, F2.y);
    bool done = false;
    for (int q = 0; q < 3; q++) { if (q >= nf || done) break; f += fs[q];
      if (h < f) { done = true; if (abs(dx) + abs(dz) < 1.1) body = int((abs(dx) < 0.5 && abs(dz) < 0.5 ? fm[q] : fc[q]) + 0.5); } }
    if (!done && h < f + a.x && abs(dz) < 0.6 && abs(dx) < 1.6) body = rampAt(r, bb + (bb >= rlen(r) - 2 ? -1 : 1));
    C.body = body; C.below = body; C.above = body; C.left = body; C.sel = ivec3(ii, kz, 4);
  }
  if (kind != 4 && kind != 7 && kind != 8) C.sel = C.key;
  return C; }
/* a pattern's detail, pinned to the world: stones, boards, tiles and thatch keep their real size at every zoom. Seen from far, where
   a screen pixel is bigger than the pattern's own, their seams go one by one: each cell joins its neighbour (along the course first,
   then course to course), each pair at its own moment as the camera draws back, so the stones merge and nothing moves; coming back in,
   the seams come back where they were. Points drawn as little pictures (tufts, marks, cracks, ripples) are pinned the same way,
   in nested sets (shown2/shown3). g_fp carries the size of a screen pixel on the surface to them */
ivec3 mergeKey(int kind, ivec3 k, int m) { if (m <= 0) return k;
  if (kind == 1) return ivec3(k.x, k.y >> max(0, m - 1), k.z >> (m + 1));   // stones: along the course first, then courses
  if (kind == 2) return ivec3(k.x >> max(0, m - 1), k.y >> m, k.z);          // boards: their ends first, then board to board
  if (kind == 3) return ivec3(k.x >> max(0, m - 1), k.y >> m, k.z);          // tiles: along the row, then rows
  if (kind == 6) return ivec3(k.x >> m, k.y, k.z);                           // thatch: course to course
  return k; }
Cell cellOf(int k, int r, vec3 P, vec3 n, vec3 fn, float t, float fp0) {
  /* (the level of detail is one for the whole picture, from the camera's distance alone: taken from each surface's slant it would
     differ from pixel to pixel, and change as the view turns, and the details would flicker) */
  float px0 = 1.0 / u_detail, fp = u_fpG; g_fp = fp;
  Cell C = cellAtL(k, r, P, n, fn, t, px0);
  if (C.key.x != -99999 && fp > px0) { int kind = int(u_patK4[k >> 2][k & 3] + 0.5); float lam = min(log2(fp / px0), 3.99); int m = int(floor(lam));
    ivec3 kn = mergeKey(kind, C.key, m + 1); C.key = hsf(kn.x, kn.y, kn.z, 4099) < lam - float(m) ? kn : mergeKey(kind, C.key, m); }
  return C; }
/* (smoothness: the cell of every pixel is worked out once, in a pass of its own (KEY_FS), and read here for the pixels round
   each one, instead of being worked out again for each of them) */
uniform highp isampler2D u_keyTex; uniform float u_keyOn;
ivec3 keyCalc(ivec2 q);
ivec3 keyAt(ivec2 q) { if (u_keyOn > 0.5) { ivec2 s = textureSize(u_keyTex, 0); if (q.x < 0 || q.y < 0 || q.x >= s.x || q.y >= s.y) return ivec3(-99999);
    ivec4 k = texelFetch(u_keyTex, q, 0); return k.w == 1 ? k.xyz : ivec3(-99999); } return keyCalc(q); }
ivec3 keyCalc(ivec2 q) { g_q = q; int i = dabAt(q); if (i < 0) return ivec3(-99999); if ((int(texelFetch(u_dat,ivec2(((i & 511)<<2)+2,i>>9),0).w) & 32768) != 0) return ivec3(-99999); vec4 A = pixA(i); if (A.x < 0.5 || A.z < 0.5) return ivec3(-99999);
  vec4 Bq = pixB(i); vec3 n = vec3(A.w, Bq.x, Bq.y); vec4 h = hitOf(q, i, n); return cellOf(int(A.z + 0.5) - 1, int(A.x + 0.5) - 1, h.xyz, n, unfoldN(Bq.zw, n), 0.5, h.w).key; }
bool differs(ivec3 k, ivec3 q) { return q.x != -99999 && q != k; }
const ivec2 N4o[4] = ivec2[4](ivec2(-1, 0), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1)); bool g_pixed = false;
/* edge sprites (K.pixel.edge, an option): drawn first in a pass of their own (SPR_VS / SPR_FS: each stands on a point pinned to its
   surface), into u_sprLayer: which cell (8 + steps from the edge's own colour, or 100 + a palette colour), ramp and band */
uniform highp sampler2D u_sprLayer; uniform float u_sprOn, u_markA; bool g_spr = false;
${p?`uniform highp sampler2D u_materialStyles;
${te}
float materialLight(float t, int id, int rampSize, ivec2 p) {
  int code = int(texelFetch(u_materialStyles, ivec2(id & 511, id >> 9), 0).y);
  int mode = code & 7, steps = (code >> 3) & 127;
  if (mode == 0 && steps == 0) return t;
  int bands = min(steps == 0 ? rampSize : steps, rampSize) - 1;
  if (bands < 1) return t;
  float level = clamp(t, 0.0, 1.0) * float(bands);
  return (mode == 0 ? floor(level + 0.5) :
    floor(level) + float(fract(level) > pixelStyleThreshold(mode, p))) / float(bands);
}
`:""}
${C?C.indexedGLSL:""}
vec3 pixColour(ivec2 p, vec3 c) {
  int i = dabAt(p); if (i < 0) return c;
  if ((int(texelFetch(u_dat,ivec2(((i & 511)<<2)+2,i>>9),0).w) & 32768) != 0) return c; vec4 A = pixA(i); if (A.x < 0.5) return c;
  // (only where the dab is what shows: nothing soft in front of it, no light carried onto it)
  vec4 t1 = texelFetch(u_dat, ivec2(((i & 511) << 2) + 1, i >> 9), 0); float pk = t1.w;
  vec3 baked = vec3(mod(pk, 256.0), mod(floor(pk / 256.0), 256.0), floor(pk / 65536.0)) / 255.0;
${i?`
  vec4 gain = relightAt(i);
  float fogAmount = 0.0;
  if (gain.w > 0.0) {
    if (u_relightFogRange.x < 1.0 && u_relightFogRange.y > 0.0)
      fogAmount = smoothstep(u_relightFogRange.x, 1.0, texelFetch(u_depth, p, 0).r) * u_relightFogRange.y;
    baked = mix(min(vec3(1.0), baked * gain.rgb), u_relightFog, fogAmount);
  }`:""}
${r||f?`
  vec3 center = texelFetch(u_dat, ivec2((i & 511) << 2, i >> 9), 0).xyz;
  float axial = ${r?"-(u_waterView * vec4(center, 1.0)).z":"dot(u_envEye-center,u_envBack)"};
  vec2 size = vec2(textureSize(u_scene, 0));`:""}
${r?`  vec3 mark;
  baked = waterPaint(baked, vec2(p) + 0.5, size, axial, mark);`:""}
${f?"  baked = envMedia(baked, vec2(p) + 0.5, size, axial);":""}
  if (max(abs(baked.r - c.r), max(abs(baked.g - c.g), abs(baked.b - c.b))) > 0.03) return c;
  int r = int(A.x + 0.5) - 1; float dc = texelFetch(u_depth, p, 0).r, sum = 0.0, cnt = 0.0;
  vec4 Bq = pixB(i); vec3 n = vec3(A.w, Bq.x, Bq.y);
  /* the light, smoothed over the same surface round the pixel (the same ramp, near in depth): over three by three; with the light
     shaper (an option), over seven by seven and only where the surface faces much the same way, so the light and the shade fall in a
     few big shapes with smooth edges, not wherever the light of each dab happens to cross a step */
  // (near the edge of a surface the big window is cut in half, and its mean would pull a lit rim toward the middle, shading that
  // follows the outline: there the three by three is kept, and the two are blended by how much of the big window is surface)
  bool shp = u_shape > 0.5; float s7 = 0.0, c7 = 0.0;
  for (int dy = -3; dy <= 3; dy++) for (int dx = -3; dx <= 3; dx++) { bool small = abs(dx) <= 1 && abs(dy) <= 1, wide = shp && ((dx + dy) & 1) == 0; if (!small && !wide) continue;
    ivec2 q = p + ivec2(dx, dy); int j = dabAt(q); if (j < 0) continue; vec4 Aj = pixA(j);
    if (abs(Aj.x - A.x) > 0.5 || abs(texelFetch(u_depth, q, 0).r - dc) > 0.03) continue;
    if (small) { sum += Aj.y; cnt += 1.0; }
    if (wide) { vec4 Bj = pixB(j); if (dot(n, vec3(Aj.w, Bj.x, Bj.y)) >= 0.8) { s7 += Aj.y; c7 += 1.0; } } }
  float t = cnt > 0.0 ? sum / cnt : A.y;
  if (shp && c7 > 0.0) t = mix(t, s7 / c7, smoothstep(0.5, 0.85, c7 / 25.0));
  ${p?"t = materialLight(t, i, rlen(r), p);":""}
  int ci;
  if (A.z < 0.5) ci = rampAt(r, bandOf(r, t));
  else { vec4 h = hitOf(p, i, n); g_q = p; Cell C = cellOf(int(A.z + 0.5) - 1, r, h.xyz, n, unfoldN(Bq.zw, n), t, h.w); ci = C.body;
    if (C.key.x != -99999) { if (differs(C.key, keyAt(p - ivec2(0, 1)))) ci = C.below; else if (differs(C.key, keyAt(p - ivec2(1, 0)))) ci = C.left; else if (differs(C.key, keyAt(p + ivec2(0, 1)))) ci = C.above; } }
  if (ci == -2) return c;   // (a pattern that keeps the colour the dab was made with, here and there drawn over)
  /* outlines (look.outline): at the edge of a thing, where it meets another material, the background or something well behind it,
     the nearer pixel takes a darker step of its own ramp, so each thing is ringed in its own darker colour (a lit one more softly) */
  if (u_ol > 0.5 && !lineOff(r) && dc > -0.5) { bool edge = false, sky = false;
    ivec2 omx = textureSize(u_depth, 0) - 1;
    for (int k = 0; k < 4; k++) { ivec2 q = p + N4o[k]; if (texelFetch(u_depth, q, 0).r < -0.5) continue; float dd = texelFetch(u_depth, q, 0).r - dc; if (dd <= u_olEps) continue;
      // (a break must carry on past the next pixel or two: a hole in a surface, where what lies under it shows through, is not an edge)
      if (texelFetch(u_depth, clamp(p + 2 * N4o[k], ivec2(0), omx), 0).r - dc <= u_olEps || texelFetch(u_depth, clamp(p + 3 * N4o[k], ivec2(0), omx), 0).r - dc <= u_olEps) continue;
      int j = dabAt(q); if (j < 0 || dd > u_olGap) { edge = true; sky = sky || texelFetch(u_depth, q, 0).r >= 0.995; break; } vec4 Aj = pixA(j); if (!sameStuff(int(Aj.x + 0.5) - 1, r)) { edge = true; break; } }
    // (and a crease: where its own surface turns sharply, the lit side a step lighter, the other a step darker; not in leaves or grass)
    int ck = 0; bool soft = false; if (A.z > 0.5) { int kk = int(A.z + 0.5) - 1; int kd = int(u_patK4[kk >> 2][kk & 3] + 0.5); soft = kd == 5 || kd == 7; }
    if (!edge && !soft) for (int k = 0; k < 4; k++) { ivec2 q = p + N4o[k]; int j = dabAt(q); if (j < 0) continue; vec4 Aj = pixA(j);
      if (abs(Aj.x - A.x) > 0.5 || abs(texelFetch(u_depth, q, 0).r - dc) > u_olGap) continue; vec4 Bj = pixB(j);
      if (dot(n, vec3(Aj.w, Bj.x, Bj.y)) > 0.7) continue; ck = A.y >= Aj.y ? 1 : -1; break; }
    if (edge || ck != 0) { int bb = -1; for (int k = 0; k < 8; k++) { if (k >= rlen(r)) break; if (rampAt(r, k) == ci) { bb = k; break; } }
      // (a rim in the light takes a softer line than one in shade, or none against another thing: so the outline does not darken a
      // shape all round, whichever way it faces, which is pillow shading)
      int kk2 = bb * 2 >= rlen(r) ? (sky ? 1 : 0) : u_olK;
      if (bb >= 0) ci = rampAt(r, edge ? max(0, bb - kk2) : bb + ck); } }
  g_pixed = true;
  vec3 surfaceColor = u_pal[clamp(ci, 0, u_n - 1)];
  ${C?`vec2 facingSize = vec2(textureSize(u_idxTex, 0));
  surfaceColor = facingIndexed(surfaceColor, i, u_dat, u_ptime, u_pview, vec2(p) + 0.5,
    facingSize, facingSize.y / (2.0 * u_tanF), u_portho > 0.5);`:""}
  ${i?"if (gain.w > 0.0) surfaceColor = mix(min(vec3(1.0), surfaceColor * gain.rgb), u_relightFog, fogAmount);":""}
  ${r?"surfaceColor = waterPaint(surfaceColor,vec2(p)+0.5,size,axial,mark);":""}
  ${f?"surfaceColor = envMedia(surfaceColor,vec2(p)+0.5,size,axial);":""}
  return surfaceColor; }
const int GPET[12] = int[12](0, 3, 1, 4, 0, 3, 2, 4, 0, 3, 1, 4); const int GOUT[6] = int[6](3, 1, 4, 2, 0, 1);
vec3 glassPane(vec2 q) {
  float r = length(q) / u_gw.w * 2.6, a = fract(atan(q.y, q.x) / 6.2831853 + 1.0);
  if (r > 2.52) return vec3(0.0); if (r < 0.5) return u_gc[5]; if (r < 0.64) return vec3(0.0);
  if (r < 1.72) { float s = a * 12.0, k = floor(s), f = s - k, w = 0.07 / r; if (f < w || f > 1.0 - w) return vec3(0.0); if (r > 1.2 && abs(f - 0.5) > 0.5 - (r - 1.2) * 0.75) return vec3(0.0); return r < 0.98 ? u_gc[5] : u_gc[GPET[int(k) % 12]]; }
  if (r < 1.86) return vec3(0.0); float s = a * 24.0 + 0.5, k = floor(s), f = s - k; if (f < 0.07 || f > 0.93) return vec3(0.0);
  return length(vec2((f - 0.5) * 0.6, (r - 2.19) * 1.25)) < 0.36 ? u_gc[GOUT[int(k) % 6]] : vec3(0.0);
}
float glassHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float glassHaze(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(glassHash(i), glassHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(glassHash(i + vec3(0.0, 1.0, 0.0)), glassHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(glassHash(i + vec3(0.0, 0.0, 1.0)), glassHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(glassHash(i + vec3(0.0, 1.0, 1.0)), glassHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
// sunlight through gaps in a canopy (a diorama's .glass with mode 'gaps', from K.dapple): each gap lets down a shaft along the light. A line
// of sight lights up by how much of a shaft it passes through, but only until it is well inside: a shaft is a flat, even band of light.
// Four looks along the part it passes through say how strong the band is there: it eases in just under its gap, thins as it goes down,
// is thicker where the haze drifts, and fades out toward the ground and toward the edge of the stand (the diorama's .glass at and r), so
// a shaft never ends on a hard line whatever it is seen from. With steps, the light is banded into that many levels, dithered only where
// one level gives way to the next, so a shaft is drawn as flat pixel tones are, with a stippled edge
uniform float u_gm, u_gq, u_gfl; uniform vec4 u_gh[24]; uniform int u_ghn;
vec3 glassGaps(vec3 c, ivec2 p, float dn, vec2 res) {
  vec2 ndc = (vec2(p) + 0.5) / res * 2.0 - 1.0; vec3 rv = u_gortho > 0.5 ? vec3(0.0, 0.0, -1.0) : normalize(vec3(ndc.x * u_gcam.x, ndc.y * u_gcam.y, -1.0)), dir = transpose(mat3(u_gview)) * rv;
  vec3 ge = u_gortho > 0.5 ? u_geye + transpose(mat3(u_gview)) * vec3(ndc.x * u_gcam.x, ndc.y * u_gcam.y, 0.0) : u_geye;   // (orthographic: parallel lines of sight)
  // (where nothing is drawn the line of sight goes on through the air: it is not stopped at the far side of the stand)
  float tmax = dn >= 0.999 ? 1e4 : (u_gcam.z + min(dn, 1.0) * (u_gcam.w - u_gcam.z)) / max(-rv.z, 0.05), sw = 0.0; vec3 sc = vec3(0.0);
  for (int i = 0; i < 24; i++) { if (i >= u_ghn) break;
    vec4 h = u_gh[i]; vec3 hc = h.xyz + vec3(sin(u_gtime * 0.7 + float(i) * 1.7), 0.0, cos(u_gtime * 0.6 + float(i) * 2.3)) * 0.05 * h.w;
    vec3 oc = ge - hc; float dd = dot(dir, u_gd), od = dot(oc, u_gd), A = 1.0 - dd * dd, Bq = dot(oc, dir) - od * dd, C = dot(oc, oc) - od * od - h.w * h.w, disc = Bq * Bq - A * C;
    if (A < 1e-5 || disc <= 0.0) continue;
    float sq = sqrt(disc), t0 = max((-Bq - sq) / A, 0.0), t1 = min((-Bq + sq) / A, tmax), lo = u_gfl - 0.6;
    if (abs(dir.y) > 1e-5) { float ty = (hc.y - ge.y) / dir.y, tf = (lo - ge.y) / dir.y; if (dir.y < 0.0) { t0 = max(t0, ty); t1 = min(t1, tf); } else { t0 = max(t0, tf); t1 = min(t1, ty); } }
    else if (ge.y > hc.y || ge.y < lo) continue;
    if (t1 <= t0) continue;
    float f = 0.0;
    for (int k = 0; k < 4; k++) { vec3 Q = ge + dir * mix(t0, t1, (float(k) + 0.5) / 4.0); float s = (hc.y - Q.y) / max(-u_gd.y, 0.05);
      f += smoothstep(0.0, 0.9, s) * smoothstep(lo, u_gfl + 0.6, Q.y) * (1.0 - smoothstep(u_gw.w * 0.72, u_gw.w, length(Q.xz - u_gw.xz))) * exp(-s * 0.09)
         * (0.8 + 0.45 * glassHaze(Q * 0.6 + vec3(u_gtime * 0.11, -u_gtime * 0.05, u_gtime * 0.07))); }
    float w = min(1.0, (t1 - t0) / (0.6 * h.w)) * f * 0.25 * (0.88 + 0.12 * sin(u_gtime * 1.3 + float(i) * 2.1));
    sc += u_gc[i - (i / 6) * 6] * w; sw += w; }
  if (sw <= 0.0) return c;
  vec3 col = sc / sw; float a = min(sw, 1.6);
  if (u_gq > 0.0) { float th = (BAYER[(p.x & 3) + ((p.y & 3) << 2)] + 0.5) / 16.0 - 0.5; a = floor(a * u_gq + 0.5 + th * 0.5) / u_gq; }   // (stippled only near a level's edge)
  return c + col * a * u_gk;
}
vec3 glassAir(vec3 c, ivec2 p, float dn, vec2 res) {
  if (u_gk <= 0.0) return c;
  if (u_gm > 0.5) return glassGaps(c, p, dn, res);
  vec2 ndc = (vec2(p) + 0.5) / res * 2.0 - 1.0; vec3 rv = u_gortho > 0.5 ? vec3(0.0, 0.0, -1.0) : normalize(vec3(ndc.x * u_gcam.x, ndc.y * u_gcam.y, -1.0)), dir = transpose(mat3(u_gview)) * rv;
  vec3 ge = u_gortho > 0.5 ? u_geye + transpose(mat3(u_gview)) * vec3(ndc.x * u_gcam.x, ndc.y * u_gcam.y, 0.0) : u_geye;   // (orthographic: parallel lines of sight)
  float tmax = (u_gcam.z + min(dn, 1.0) * (u_gcam.w - u_gcam.z)) / max(-rv.z, 0.05);
  vec3 oc = ge - u_gw.xyz; float dd = dot(dir, u_gd), od = dot(oc, u_gd), A = 1.0 - dd * dd, Bq = dot(oc, dir) - od * dd, C = dot(oc, oc) - od * od - u_gw.w * u_gw.w, disc = Bq * Bq - A * C;
  if (A < 1e-5 || disc <= 0.0) return c;
  float sq = sqrt(disc), t0 = max((-Bq - sq) / A, 0.0), t1 = min((-Bq + sq) / A, tmax), tm = -Bq / A, tw = 0.3 * sq / A; if (t1 <= t0) return c;
  // (the middle of the beam counts for most: what is seen is mainly the row of panes straight through its axis, drawn out along the light, so the
  // shafts keep their own colours side by side; the rest of the depth adds a little of everything, which is the haze)
  float jit = fract(52.9829189 * fract(dot(vec2(p), vec2(0.06711056, 0.00583715)))), dt = (t1 - t0) / 32.0, T = 1.0; vec3 sc = vec3(0.0);
  for (int i = 0; i < 32; i++) { vec3 P = ge + dir * (t0 + (float(i) + jit) * dt); float s = (P.z - u_gw.z) / u_gd.z; if (s < 0.05 || P.y < -0.05) continue;
    float dens = (0.45 + 1.0 * glassHaze(P * 0.5 + vec3(u_gtime * 0.07, -u_gtime * 0.04, u_gtime * 0.05))) * exp(-s * 0.02);
    float tt = (t0 + (float(i) + jit) * dt - tm) / tw; sc += T * glassPane(P.xy - u_gd.xy * s - u_gw.xy) * dens * dt * (0.22 + 1.9 * exp(-tt * tt)); T *= exp(-dens * dt * 0.03); }
  float lum = dot(sc, vec3(0.3, 0.55, 0.15)); sc = max(vec3(0.0), mix(vec3(lum), sc, 1.45));
  return c * mix(1.0, T, 0.7) + sc * u_gk;
}
// with coloured contours on, the inside of things comes from the picture drawn at its own size: glass bends that picture and contact shade
// darkens it here, exactly as they do in the plain look below
#define PIXEL_NATIVE
vec3 pixelNative(ivec2 p) {
  ivec2 mx = textureSize(u_crispDepth, 0) - 1; vec3 c = texelFetch(u_crispScene, p, 0).rgb; vec4 dm = texelFetch(u_crispDepth, p, 0);
  vec2 gg = vec2(texelFetch(u_crispDepth, clamp(p + ivec2(1, 0), ivec2(0), mx), 0).g - texelFetch(u_crispDepth, clamp(p - ivec2(1, 0), ivec2(0), mx), 0).g, texelFetch(u_crispDepth, clamp(p + ivec2(0, 1), ivec2(0), mx), 0).g - texelFetch(u_crispDepth, clamp(p - ivec2(0, 1), ivec2(0), mx), 0).g);
  if (dm.g + abs(gg.x) + abs(gg.y) > 0.0) c = texelFetch(u_crispScene, clamp(p + ivec2(round(gg * u_refract)), ivec2(0), mx), 0).rgb;
  if (u_ao > 0.0) { float occ = 0.0; for (int i = 0; i < 8; i++) { float dd = (dm.r - texelFetch(u_crispDepth, clamp(p + AOT[i], ivec2(0), mx), 0).r) / u_aor; if (dd > 0.08 && dd < 3.0) occ += min(1.0, dd); } c *= 1.0 - u_ao * min(1.0, occ / 4.0); }
  return c;
}
${y?`
uniform highp sampler2D u_glassBoundary, u_glassBack, u_glassThrough;
uniform vec2 u_glassRange;
uniform mat4 u_glassProjection;
float glassDepth(vec4 info) {
  return dot(floor(info.rgb*255.0+0.5),vec3(1.0,256.0,65536.0)) / 16777215.0;
}
vec3 refractContributions(ivec2 p, vec3 color) {
  vec4 front=texelFetch(u_glassBoundary,p,0);
  if (front.a==0.0) return color;
  float through=texelFetch(u_glassThrough,p,0).r;
  if (through<=0.0 || texelFetch(u_depth,p,0).g==0.0) return color;
  ivec2 mx=textureSize(u_depth,0)-1;
  vec2 delta=vec2(texelFetch(u_depth,clamp(p+ivec2(1,0),ivec2(0),mx),0).g-texelFetch(u_depth,clamp(p-ivec2(1,0),ivec2(0),mx),0).g,
    texelFetch(u_depth,clamp(p+ivec2(0,1),ivec2(0),mx),0).g-texelFetch(u_depth,clamp(p-ivec2(0,1),ivec2(0),mx),0).g);
  ivec2 source=clamp(p+ivec2(round(delta*u_refract)),ivec2(0),mx);
  if (all(equal(source,p))) return color;
  bool rear=texelFetch(u_glassBoundary,source,0).a>0.0;
  if (!rear) {
    float axial=mix(u_glassRange.x,u_glassRange.y,texelFetch(u_depth,source,0).r);
    vec4 clip=u_glassProjection*vec4(0.0,0.0,-axial,1.0);
    if (clip.z/clip.w*0.5+0.5 < glassDepth(front)) return color;
  }
  vec3 shifted=rear?texelFetch(u_glassBack,source,0).rgb:texelFetch(u_scene,source,0).rgb;
  return clamp(color + (shifted-texelFetch(u_glassBack,p,0).rgb)*through,0.0,1.0);
}`:""}
${s.glsl}
${a?de:""}
${z?$e(o,a):""}
${w?$:""}
// a hole a pixel across in a surface (its dabs, seen nearly edge on, leave gaps, and what lies under it or far behind shows through, as
// dark broken lines across the ground): it is drawn as the nearer of the pixels either side of it, which lie on the surface
ivec2 holeFill(ivec2 p) { ivec2 ms = textureSize(u_depth, 0) - 1; float d0 = texelFetch(u_depth, p, 0).r;
  ${w?"if (protectedGap(u_idxTex, u_depth, p)) return p;":""}
  // (colour per pixel knows which dab is in front at each pixel: a pixel with none, between two that have one, is a hole whatever the
  // depths say: dabs left out of outlines write none)
  if (${d?"u_pixOn > 0.5":"false"} && dabAt(p) < 0) for (int ax = 0; ax < 2; ax++) { ivec2 o = ax == 0 ? ivec2(0, 1) : ivec2(1, 0); if (dabAt(p + o) >= 0 && dabAt(p - o) >= 0) return p + o; }
  for (int ax = 0; ax < 2; ax++) { ivec2 o = ax == 0 ? ivec2(0, 1) : ivec2(1, 0), qa = clamp(p + o, ivec2(0), ms), qb = clamp(p - o, ivec2(0), ms);
    float da = texelFetch(u_depth, qa, 0).r, db = texelFetch(u_depth, qb, 0).r, gap = d0 - max(da, db);
    if (min(d0, min(da, db)) > -0.5 && gap > 0.004 && abs(da - db) < 0.6 * gap) return da < db ? qa : qb; }
  return p; }
vec3 toneAt(vec3 c, ivec2 p) {
    float lu = dot(c, vec3(0.30, 0.55, 0.15)); if (lu <= u_toneCut) return vec3(0.0);
    float v = (lu - u_toneCut) / (1.0 - u_toneCut); int lo = 0; for (int i = 0; i < 46; i++) { if (lo >= u_toneN - 2 || v <= texelFetch(u_toneStops, ivec2(lo + 1, 0), 0).a) break; lo++; }
    vec4 s0 = texelFetch(u_toneStops, ivec2(lo, 0), 0), s1 = texelFetch(u_toneStops, ivec2(lo + 1, 0), 0); ivec2 th = ${u?"u_toneThSize":"textureSize(u_toneTh, 0)"}, sz = textureSize(u_depth, 0);
    ivec2 screen=ivec2(p.x,sz.y-1-p.y);
    ivec2 rankAt=${a?"positiveGrid(markCoordinates(p,screen),th)":"screen%th"};
    float share = (v - s0.a) / max(1e-5, s1.a - s0.a),
      rank = ${u?"texelFetch(u_toneStops, rankAt + ivec2(0, 1), 0).r":"texelFetch(u_toneTh, rankAt, 0).r"};
    return share >= 0.5 + (rank - 0.5) * u_toneAmt ? s1.rgb : s0.rgb; }
// the finished colour of one pixel of the picture, in whichever look is on
vec3 plainAt(ivec2 p) {
  ivec2 artPixel = p;
  p = holeFill(p);
  vec3 c = texelFetch(u_scene, p, 0).rgb;
  ${y?"c = refractContributions(p,c);":""}
  g_pixed = false;
  if (${d?"u_pixOn > 0.5":"false"}) { if (u_sprOn > 0.5) {
${r||f||i?"      vec4 sl = texelFetch(u_sprLayer, p, 0); if (sl.a > 0.5) { g_spr = true; g_pixed = true; return u_toneOn > 0.5 ? toneAt(sl.rgb, artPixel) : sl.rgb; }":"      vec4 sl = texelFetch(u_sprLayer, p, 0) * 255.0; if (sl.a > 127.0) { int v = int(sl.r + 0.5), ci = v >= 100 ? v - 100 : rampAt(int(sl.g + 0.5), int(sl.b + 0.5) + v - 8); g_spr = true; g_pixed = true; vec3 color = u_pal[clamp(ci, 0, u_n - 1)]; return u_toneOn > 0.5 ? toneAt(color, artPixel) : color; }"} }
    if (${j?"u_paintOn":"false"}) {
      vec3 paint = texelFetch(u_crispScene, p, 0).rgb;
      float through = 1.0 - texelFetch(u_crispDepth, p, 0).r;
      if (through > 0.01) {
        vec3 base = pixColour(p, clamp((c - paint) / through, 0.0, 1.0));
        if (g_pixed) c = paint + base * through;
      }
    } else c = pixColour(p, c);
  }
  // outline: this pixel sits clearly behind a neighbour, so it is the edge of something nearer
  ivec2 mx = textureSize(u_depth, 0) - 1;
  float dc = texelFetch(u_depth, p, 0).r;
  float dl = texelFetch(u_depth, clamp(p - ivec2(1, 0), ivec2(0), mx), 0).r, dr = texelFetch(u_depth, clamp(p + ivec2(1, 0), ivec2(0), mx), 0).r;
  float du = texelFetch(u_depth, clamp(p + ivec2(0, 1), ivec2(0), mx), 0).r, db = texelFetch(u_depth, clamp(p - ivec2(0, 1), ivec2(0), mx), 0).r;
  // glass bends what is behind it: the picture is looked up a little to one side, by how the thickness of glass changes across this pixel
  ${v?"":`{ vec2 gg = vec2(texelFetch(u_depth, clamp(p + ivec2(1, 0), ivec2(0), mx), 0).g - texelFetch(u_depth, clamp(p - ivec2(1, 0), ivec2(0), mx), 0).g, texelFetch(u_depth, clamp(p + ivec2(0, 1), ivec2(0), mx), 0).g - texelFetch(u_depth, clamp(p - ivec2(0, 1), ivec2(0), mx), 0).g);
    if (texelFetch(u_depth, p, 0).g + abs(gg.x) + abs(gg.y) > 0.0) c = texelFetch(u_scene, clamp(p + ivec2(round(gg * u_refract)), ivec2(0), mx), 0).rgb; }`}
  // where a diorama asks for it, a pixel with nearer things close round it is shaded: what moves still sits in its own shadow
  if (u_ao > 0.0) { float occ = 0.0;
    for (int i = 0; i < 8; i++) { float dd = (dc - texelFetch(u_depth, clamp(p + AOT[i], ivec2(0), mx), 0).r) / u_aor; if (dd > 0.08 && dd < 3.0) occ += min(1.0, dd); } c *= 1.0 - u_ao * min(1.0, occ / 4.0); }
  // part lines (a diorama's look.lines): the near side of a break in depth takes a darker shade of its own colour, or a lighter one
  // where the break is toward the light (up or to the left), as pixel art outlines a thing. (Second differences, so a floor that
  // only recedes is not a break)
  float dl2 = texelFetch(u_depth, clamp(p - ivec2(2, 0), ivec2(0), mx), 0).r, dr2 = texelFetch(u_depth, clamp(p + ivec2(2, 0), ivec2(0), mx), 0).r;
  float du2 = texelFetch(u_depth, clamp(p + ivec2(0, 2), ivec2(0), mx), 0).r, db2 = texelFetch(u_depth, clamp(p - ivec2(0, 2), ivec2(0), mx), 0).r;
  // (a dab left out of outlines writes no depth, -1: a neighbour like that is taken as level with this pixel, and such a pixel takes
  // no line, so where one ground that is left out meets one that is not, no line runs along the seam)
  if (dl < -0.5) dl = dc; if (dr < -0.5) dr = dc; if (du < -0.5) du = dc; if (db < -0.5) db = dc; if (dl2 < -0.5) dl2 = dc; if (dr2 < -0.5) dr2 = dc; if (du2 < -0.5) du2 = dc; if (db2 < -0.5) db2 = dc;
  // (a break in depth must show two pixels out as well as one: a hole in a surface, a pixel wide, where what lies under it shows
  // through, is not the edge of anything)
  if (u_lines > 0.0 && dc > -0.5 && !(g_pixed && u_ol > 0.5)) { float sx = min(dl + dr, dl2 + dr2) - 2.0 * dc, sy = min(du + db, du2 + db2) - 2.0 * dc;
    if (max(sx, sy) > u_lineGap) { bool litSide = sx >= sy ? dl > dr : du > db; c *= litSide ? u_lineLit : u_lineK; } }
  float dm = dc - max(2.0 * dc - min(dl + dr, dl2 + dr2), 2.0 * dc - min(du + db, du2 + db2));   // second difference, so a receding floor is not an edge
  if (u_edge > 0.0 && dc > -0.5 && dc - dm > u_edge) {
    if (u_remapLine > 0) return glassAir(u_out[u_remapLine - 1], p, dc, vec2(textureSize(u_depth, 0)));
    c = u_line;
    if (u_toneOn > 0.5) return toneAt(c, artPixel);
  }
  ${v?"return glassAir(c, p, dc, vec2(textureSize(u_depth, 0)));":""}
  ${v?"":"else {"}
${z?"    vec3 constrained; if (constrainPalette(p, c, constrained)) { g_constrained = true; return constrained; }":""}
    if (u_toneOn > 0.5) return toneAt(c, artPixel);
    ivec2 grid=${a?"markCoordinates(p,artPixel)":"p"};
    float th = (BAYER[(grid.x & 3) + ((grid.y & 3) << 2)] + 0.5) / 16.0 - 0.5;
    c = clamp(c + th * u_dither, 0.0, 1.0);
  ${v?"":"}"}
  vec3 best = u_pal[0]; float bd = 1e9; int bi = 0;
  for (int i = 0; i < u_pal.length(); i++) {
    if (i >= u_n) break;
    vec3 df = c - u_pal[i];
    float d = u_luma > 0.5 ? abs(dot(df, vec3(0.299, 0.587, 0.114))) : dot(df * df, vec3(0.30, 0.55, 0.15));
    if (d < bd) { bd = d; best = u_pal[i]; bi = i; }
  }
  bool lit = lampLevel(texelFetch(u_depth, p, 0).b) > 0.3 + ((BAYER[(p.x & 3) + ((p.y & 3) << 2)] + 0.5) / 16.0 - 0.5) * 0.3;
  return glassAir(u_grade > 0.5 ? (lit ? u_outl[bi] : u_out[bi]) : best, p, dc, vec2(textureSize(u_depth, 0)));
}
bool like(vec3 a, vec3 b) { vec3 d = abs(a - b); return max(d.r, max(d.g, d.b)) < 0.004; }
vec3 lookAt(ivec2 p) {
  if (${e?"u_colored > 0.5":"false"}) {
${z?"    vec3 constrained; if (constrainPalette(p, pixelNative(p), constrained)) { g_constrained = true; return constrained; }":""}
    vec3 c = pixelResolve(p); vec4 dq = texelFetch(u_crispDepth, p, 0);
    if (u_grade > 0.5 && lampLevel(dq.b) > 0.3 + ((BAYER[(p.x & 3) + ((p.y & 3) << 2)] + 0.5) / 16.0 - 0.5) * 0.3) { for (int j = 0; j < u_out.length(); j++) { if (j >= u_n) break; if (like(c, u_out[j])) { c = u_outl[j]; break; } } }   // under a carried light
    return glassAir(c, p, dq.r, vec2(textureSize(u_crispScene, 0))); }
  return plainAt(p);
}
float depthAt(ivec2 p) { return ${e?"u_colored > 0.5":"false"} ? texelFetch(u_crispDepth, p, 0).r : texelFetch(u_depth, p, 0).r; }
// A single art pixel inside the nearer silhouette. Depth triggers the
// line. Color only suppresses false depth jumps on flat splat fields.
vec3 inkSurface(ivec2 p){
  return u_colored>0.5 ? texelFetch(u_crispScene,p,0).rgb : texelFetch(u_scene,p,0).rgb;
}
float inkDepth(ivec2 p,ivec2 hi){
  float d=depthAt(clamp(p,ivec2(0),hi));
  return d<0.0 ? 1.0 : d;
}
float inkAxis(ivec2 p,ivec2 axis,ivec2 hi,float d,float a,float b){
  // Discount gradual slopes. The far side must extend beyond a single
  // pixel, otherwise a hole between splats would leave a dark speck.
  float jump=max(a,b)-max(0.0,-min(a,b));
  if(jump<=u_inkGap)return 0.0;
  float beyond=inkDepth(p+(a>b ? -2 : 2)*axis,hi)-d;
  return smoothstep(u_inkGap,2.5*u_inkGap,min(jump,beyond));
}
vec3 contourAt(ivec2 p,vec3 color){
  if(u_inkGap<=0.0)return color;
  float d=depthAt(p);
  if(d<0.0||d>=1.0)return color;
  ivec2 hi=(u_colored>0.5 ? textureSize(u_crispDepth,0) : textureSize(u_depth,0))-1;
  ivec2 x=ivec2(1,0),y=ivec2(0,1);
  float l=inkDepth(p-x,hi)-d,r=inkDepth(p+x,hi)-d;
  float b=inkDepth(p-y,hi)-d,t=inkDepth(p+y,hi)-d;
  // Isolated foreground motes are too small to have a shaded rim.
  if(min(min(abs(l),abs(r)),min(abs(b),abs(t)))>u_inkGap)return color;
  float h=inkAxis(p,x,hi,d,l,r);
  float v=inkAxis(p,y,hi,d,b,t);
  float edge=max(h,v);
  if(edge<=0.0)return color;
  ivec2 stepToFar=h>v ? (l>r ? -x : x) : (b>t ? -y : y);
  vec3 delta=abs(inkSurface(p)-inkSurface(clamp(p+stepToFar,ivec2(0),hi)));
  float signal=smoothstep(.018,.085,max(delta.r,max(delta.g,delta.b)));
  return color*(1.0-.22*edge*signal);
}

uniform highp sampler2D u_flatAtlas;
uniform vec4 u_flatInfo, u_flatLens;
uniform vec2 u_flatRanges;
uniform vec4 u_flatFaces[36];
vec3 resolvePanel(ivec2 pixel, vec3 under){
  if(u_flatInfo.w<.5)return under;
  vec2 pt=gl_FragCoord.xy*u_flatInfo.xy;
  vec2 lens=(pt*2.-1.+u_flatLens.zw)*u_flatLens.xy;
  vec3 origin=vec3(lens*u_flatInfo.z,0.);
  vec3 ray=vec3(lens*(1.-u_flatInfo.z),-1.);
  float nearest=1.e8;
  for(int i=0;i<6;i++){
    if(float(i)>=u_flatInfo.w)break;
    int k=i*6;
    vec4 bounds=u_flatFaces[k];
    if(any(lessThan(pt,bounds.xy))||any(greaterThan(pt,bounds.zw)))continue;
    vec4 plane=u_flatFaces[k+1];
    float denom=dot(ray,plane.xyz);
    if(denom>=-.00001)continue;
    float z=(plane.w-dot(origin,plane.xyz))/denom;
    if(z<=0.||z>=nearest)continue;
    vec4 P=vec4(origin+z*ray,1.);
    vec2 uv=vec2(dot(P,u_flatFaces[k+2]),dot(P,u_flatFaces[k+3]));
    if(any(lessThan(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))continue;
    // The crisp pass has already resolved hands, outlines and furniture.
    float opaque=mix(u_flatRanges.x,u_flatRanges.y,depthAt(pixel));
    // An object can hide the image. Its own thick bezel and backing cannot
    // punch holes into it through the depth filter's interpolation error.
    float stepDepth=(u_flatRanges.y-u_flatRanges.x)/255.;
    float tolerance=max(u_flatFaces[k+5].y,stepDepth*.58);
    if(opaque+tolerance<z)continue;
    vec4 rect=u_flatFaces[k+4];
    vec2 cell=floor(uv*rect.xy);
    vec3 rgb=texelFetch(u_flatAtlas,ivec2(cell+vec2(0.,rect.z)),0).rgb;
    vec3 color=rgb*u_flatFaces[k+5].x;
    if(rect.w>=0.){
      float delta=cell.x-rect.w;
      if(delta==0.) color=mix(color,vec3(1.,.854,.55),.83);
      else if(delta<0.&&delta>-6.)color+=vec3(.079,.036,.018)*(1.+delta/6.);
    }
    under=color;nearest=z;
  }
  return under;
}
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (u_bars > 0.0 && abs(gl_FragCoord.y / float(textureSize(${e?"u_crispScene":"u_scene"}, 0).y) - 0.5) > 0.5 - u_bars) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }   /* letterbox bars, when a diorama asks for them */
${r?"  p = waterPixel(p);":""}
  vec3 c0 = u_bypass > 0.5 ? texelFetch(u_scene, p, 0).rgb : lookAt(p);
  c0=tracePick(p,resolvePanel(p,contourAt(p,c0)));
  if(u_harborSky.x>.5&&depthAt(p)>.9999){
    vec2 size=u_portSize;
    c0=port((gl_FragCoord.xy-.5*size)/size.y);
  }
  o = vec4(c0, (g_spr${z?" || g_constrained":""}) && u_markA > 0.5 ? 0.5 : 1.0);
}`,B=`#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_look, u_dep;
uniform highp sampler2D u_detailOwners;
uniform float u_keep, u_lineClean;
uniform bool u_scopedOnly, u_hasDetailFlags, u_detailWater, u_protectGaps;
out vec4 o;
${t}
${$}
bool like(vec3 a, vec3 b) { vec3 d = abs(a - b); return max(d.r, max(d.g, d.b)) < 0.004; }
vec3 at(ivec2 p) { return texelFetch(u_look, clamp(p, ivec2(0), textureSize(u_look, 0) - 1), 0).rgb; }
float dp(ivec2 p) { ivec2 q = clamp(p, ivec2(0), textureSize(u_dep, 0) - 1); return texelFetch(u_look, q, 0).a < 0.75 ? 0.5 : texelFetch(u_dep, u_detailWater ? waterPixel(q) : q, 0).r; }
const ivec2 N8[8] = ivec2[8](ivec2(-1, 0), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1), ivec2(-1, -1), ivec2(1, -1), ivec2(-1, 1), ivec2(1, 1));
int detailFlags(ivec2 p) {
  return u_hasDetailFlags ? detailAt(u_detailOwners, u_detailWater ? waterPixel(p) : p) : 0;
}
bool protects(int flags) { return (flags & 6) != 0; }
int likes(ivec2 p, vec3 c, out ivec2 one) { int n = 0; one = p; for (int i = 0; i < 8; i++) if (like(c, at(p + N8[i]))) { n++; one = p + N8[i]; } return n; }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); vec3 c0 = at(p); ivec2 q, q2;
  float alpha = texelFetch(u_look, p, 0).a;
  int flags = detailFlags(p);
  if (alpha < 0.75 || (flags & 2) != 0 || (u_scopedOnly && (flags & 1) == 0)) {
    o = vec4(c0, 1.0); return;
  }
  if (u_protectGaps && protectedGap(u_detailOwners, u_dep, u_detailWater ? waterPixel(p) : p)) {
    o = vec4(c0, 1.0); return;
  }
  // outlines: a notch (an empty pixel with things on three or four sides) is filled from them, a bump (a pixel of a thing with
  // nothing on three or four sides) is taken off, so the edge of a thing against the background runs clean
  { bool e0 = dp(p) >= 0.995; int en = 0;
    for (int i = 0; i < 4; i++) {
      ivec2 q = clamp(p + N8[i], ivec2(0), textureSize(u_look, 0) - 1);
      if (dp(q) >= 0.995) en++;
      if (u_hasDetailFlags && (e0 || (flags & 8) == 0) &&
          protects(detailFlags(q))) { o = vec4(c0, 1.0); return; }
    }
    if (!e0 && en > 0 && protects(flags)) { o = vec4(c0, 1.0); return; }
    if (e0 && en <= 1) { int kb = 0, ib = -1; for (int i = 0; i < 4; i++) { if (dp(p + N8[i]) >= 0.995) continue; int k = 0; for (int j = 0; j < 4; j++) if (like(at(p + N8[i]), at(p + N8[j]))) k++; if (k > kb) { kb = k; ib = i; } }
      if (ib >= 0) { o = vec4(at(p + N8[ib]), 1.0); return; } }
    if (!e0 && en >= 3) { for (int i = 0; i < 4; i++) if (dp(p + N8[i]) >= 0.995) { o = vec4(at(p + N8[i]), 1.0); return; } } }
  /* the line cleaner (an option): a one-pixel kink in a straight edge between two colours is taken off (a pixel with one colour across
     from it and on both sides, its own colour carrying on straight behind it, takes the other colour: a bump, or a dent, filled);
     and on a dark line one pixel thick, the extra pixel at the inside corner of a step (a double) takes the colour beside it, so the
     line meets corner to corner as a pixel artist draws it */
  if (u_lineClean > 0.5) {
    for (int k = 0; k < 4; k++) { ivec2 d = N8[k], e = ivec2(d.y, d.x); vec3 X = at(p + d);
      if (like(X, c0) || !like(at(p + e), X) || !like(at(p - e), X)) continue;
      if (like(at(p - d), c0) && like(at(p - d + e), c0) && like(at(p - d - e), c0)) { o = vec4(X, 1.0); return; } }
    float l0 = dot(c0, vec3(0.3, 0.55, 0.15));
    for (int k = 4; k < 8; k++) { ivec2 dg = N8[k], h = ivec2(dg.x, 0), v = ivec2(0, dg.y);
      if (!like(at(p + h), c0) || !like(at(p + v), c0) || like(at(p + dg), c0) || like(at(p - h), c0) || like(at(p - v), c0)) continue;
      // (the line goes on past both arms, and is darker than what lies on the other side of the corner)
      bool goH = like(at(p + 2 * h), c0) || like(at(p + 2 * h - v), c0), goV = like(at(p + 2 * v), c0) || like(at(p + 2 * v - h), c0);
      vec3 a = at(p - h), b = at(p - v);
      if (goH && goV && dot(a, vec3(0.3, 0.55, 0.15)) > l0 + 0.06 && dot(b, vec3(0.3, 0.55, 0.15)) > l0 + 0.06) { o = vec4(like(a, b) ? a : at(p - h - v), 1.0); return; } } }
  int n = likes(p, c0, q);
  bool speck = n == 0 || (n == 1 && likes(q, c0, q2) == 1);
  if (speck) {
    vec3 nb[8]; for (int i = 0; i < 8; i++) nb[i] = at(p + N8[i]);
    int kb = 0; int ib = 0;
    for (int i = 0; i < 8; i++) { if (like(nb[i], c0)) continue; int k = 0; for (int j = 0; j < 8; j++) if (like(nb[i], nb[j])) k++; if (k > kb) { kb = k; ib = i; } }
    float lum0 = dot(c0, vec3(0.3, 0.55, 0.15)), lum1 = dot(nb[ib], vec3(0.3, 0.55, 0.15));
    if (kb >= 3 && abs(dp(p) - dp(p + N8[ib])) < 0.03 && abs(lum0 - lum1) < u_keep) c0 = nb[ib];
  }
  o = vec4(c0, 1.0);
}`,A=`#version 300 es
precision highp float;
uniform sampler2D u_src; out vec4 o;
void main() { o = vec4(texelFetch(u_src, ivec2(gl_FragCoord.xy), 0).rgb, 1.0); }`,h=`#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D u_anc, u_dat, u_sprTex; uniform mat4 u_view, u_proj; uniform vec2 u_vp, u_rng; uniform float u_time, u_keep, u_ortho; uniform vec4 u_rmpN4[16];
flat out ivec2 v_a; flat out ivec4 v_i; flat out float v_dA, v_axial; flat out vec3 v_P, v_N;
${i?"flat out int v_relightOwner;":""}
vec4 sprT(int x, int y) { return texelFetch(u_sprTex, ivec2(x, y), 0); }
int rlen(int r) { return int(u_rmpN4[r >> 2][r & 3] + 0.5) & 15; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  int i = gl_InstanceID; ivec2 b = ivec2((i & 255) * 3, i >> 8);
  vec4 t0 = texelFetch(u_anc, b, 0), t1 = texelFetch(u_anc, b + ivec2(1, 0), 0), t2 = texelFetch(u_anc, b + ivec2(2, 0), 0);
  int k = int(t2.x + 0.5); vec4 E0 = sprT(0, k), E1 = sprT(1, k);
  if (t1.w >= u_keep * E1.w) return;
  int j = int(t0.w + 0.5); vec4 m2 = texelFetch(u_dat, ivec2(((j & 511) << 2) + 2, j >> 9), 0), m3 = texelFetch(u_dat, ivec2(((j & 511) << 2) + 3, j >> 9), 0);
  if ((int(m2.w) & 32768) != 0) return;
  ${i?"v_relightOwner = j;":""}
  vec3 pos = t0.xyz;
  if (int(m2.w + 0.5) % 16 == 11) { pos.x += m3.z * sin(u_time * m3.y + pos.y * 1.3 + pos.z * 0.9 + m3.x); pos.y += m3.z * 0.6 * sin(u_time * m3.y * 1.3 + pos.x * 1.1 + m3.x); }
  vec4 cam = u_view * vec4(pos, 1.0); if (cam.z > -0.05) return;
  vec4 clip = u_proj * cam; ivec2 a = ivec2(floor((clip.xy / clip.w * 0.5 + 0.5) * u_vp));
  vec3 N = t1.xyz, vn = mat3(u_view) * N, c = cam.xyz;
  float facing = u_ortho > 0.5 ? -vn.z : dot(vn, c) / length(c); if (abs(facing) > 0.95) return;
  vec2 dir = u_ortho > 0.5 ? vn.xy : vec2(-vn.x * c.z + c.x * vn.z, -vn.y * c.z + c.y * vn.z); float dl = length(dir); if (dl < 1e-12) return; dir /= dl;
  int cat = dir.y > 0.38 ? 0 : dir.y < -0.38 ? 3 : dir.x > 0.0 ? 1 : 2;
  float first = cat == 0 ? E0.x : cat == 3 ? E1.x : E0.z, cnt = cat == 0 ? E0.y : cat == 3 ? E1.y : E0.w; if (cnt < 0.5) return;
  int s = int(first + 0.5) + min(int(cnt + 0.5) - 1, int(floor(t2.w * cnt))), r = int(t2.y + 0.5), band = clamp(int(floor(t2.z * float(rlen(r)))), 0, rlen(r) - 1);
  float dA = clamp((-cam.z - u_rng.x) / (u_rng.y - u_rng.x), 0.0, 1.0);
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  gl_Position = vec4((vec2(a) + 0.5 + corner * 8.0) / u_vp * 2.0 - 1.0, dA * 2.0 - 1.0, 1.0);
  v_a = a; v_i = ivec4(s, cat, r, band); v_dA = dA; v_axial = -cam.z; v_P = pos; v_N = N; }`,P=`#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D u_sprTex, u_depth, u_idxTex, u_pixTex, u_dat; uniform mat4 u_pview; uniform vec3 u_peye; uniform float u_tanF, u_asp, u_portho, u_eGap, u_tol;
uniform mat4 u_proj; uniform vec2 u_vp; uniform float u_ortho; uniform vec4 u_splatPlane, u_spriteCover;
flat in ivec2 v_a; flat in ivec4 v_i; flat in float v_dA, v_axial; flat in vec3 v_P, v_N;
${i?E+"flat in int v_relightOwner;":""}
layout(location=0) out vec4 o;
layout(location=1) out vec4 cover;
${ee}
${b??""}
${r?M(n,L,T):""}
${f?G(c):""}
${r||f||i?`
uniform vec3 u_waterSpritePalette[${g}];
uniform vec4 u_rmp4[128], u_rmpN4[16];
int spriteColor(int v) {
  if (v >= 100) return clamp(v - 100, 0, u_waterSpritePalette.length() - 1);
  int index = v_i.z;
  int count = int(u_rmpN4[index >> 2][index & 3] + 0.5) & 15;
  int offset = index * 8 + clamp(v_i.w + v - 8, 0, max(0, count - 1));
  return clamp(int(u_rmp4[offset >> 2][offset & 3] + 0.5), 0, u_waterSpritePalette.length() - 1);
}
`:""}
const ivec2 EOD[4] = ivec2[4](ivec2(0, 1), ivec2(1, 0), ivec2(-1, 0), ivec2(0, -1)), ETD[4] = ivec2[4](ivec2(1, 0), ivec2(0, -1), ivec2(0, 1), ivec2(1, 0));
vec4 sprT(int x, int y) { return texelFetch(u_sprTex, ivec2(x, y), 0); }
int dabAt(ivec2 q) { ivec2 s = textureSize(u_idxTex, 0); if (q.x < 0 || q.y < 0 || q.x >= s.x || q.y >= s.y) return -1;
  vec4 e = texelFetch(u_idxTex, q, 0) * 255.0; return int(e.r + 0.5) + int(e.g + 0.5) * 256 + int(e.b + 0.5) * 65536 - 1; }
vec4 pixA(int i) { return texelFetch(u_pixTex, ivec2((i & 1023) * 2, i >> 10), 0); }
vec4 pixB(int i) { return texelFetch(u_pixTex, ivec2((i & 1023) * 2 + 1, i >> 10), 0); }
vec3 hitAt(ivec2 q, int i, vec3 n) { ivec2 sz = textureSize(u_idxTex, 0);
  vec3 v = vec3(((float(q.x) + 0.5) / float(sz.x) * 2.0 - 1.0) * u_tanF * u_asp, ((float(q.y) + 0.5) / float(sz.y) * 2.0 - 1.0) * u_tanF, -1.0);
  vec3 o0 = u_portho > 0.5 ? u_peye + transpose(mat3(u_pview)) * vec3(v.xy, 0.0) : u_peye;
  vec3 d = transpose(mat3(u_pview)) * (u_portho > 0.5 ? vec3(0.0, 0.0, -1.0) : v); vec3 c = texelFetch(u_dat, ivec2((i & 511) << 2, i >> 9), 0).xyz;
  float den = dot(n, d), s = abs(den) > 1e-6 ? dot(n, c - o0) / den : 0.0; return s > 0.0 ? o0 + d * s : c; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), d = p - v_a, od = EOD[v_i.y], td = ETD[v_i.y]; int s = v_i.x;
  vec4 I = sprT(0, 32 + s); int w = int(I.x + 0.5), h = int(I.y + 0.5), sk = int(I.w + 0.5), rr = d.x * od.x + d.y * od.y - 1 + sk, cc = d.x * td.x + d.y * td.y + int(I.z + 0.5);
  if (rr < 0 || rr >= h || cc < 0 || cc >= w) discard;
  int k = rr * w + cc; vec4 t = sprT(1 + (k >> 2), 32 + s); int v = int(t[k & 3] + 0.5); if (v == 0) discard;
  ${b?`
  vec3 inView = axialPosition(gl_FragCoord.xy, v_axial, u_vp);
  if (sectionMargin(transpose(mat3(u_pview)) * (inView - u_pview[3].xyz), v_axial) < 0.0) discard;
  `:""}
  cover = vec4(0.0);
  if (any(notEqual(u_splatPlane.xyz, vec3(0.0))) || any(notEqual(u_spriteCover.xyz, vec3(0.0)))) {
    vec4 at = vec4(axialPosition(gl_FragCoord.xy, v_axial, u_vp), 1.0);
    if (dot(u_splatPlane, at) < 0.0) discard;
    if (any(notEqual(u_spriteCover.xyz, vec3(0.0))) && dot(u_spriteCover, at) >= 0.0) cover = vec4(1.0);
  }
  float dp = texelFetch(u_depth, p, 0).r;
  if (dp < 0.995) {
    if (dp < v_dA - 0.008) discard;   // (something nearer stands here)
    if (rr >= sk) { int j = dabAt(p); bool other;   // (the root rows lie over the thing itself; the rest only past its own surface)
      if (j < 0 || pixA(j).x < 0.5) other = dp - v_dA > u_eGap;
      else { vec4 A = pixA(j), B = pixB(j); other = abs(dot(hitAt(p, j, vec3(A.w, B.x, B.y)) - v_P, v_N)) > u_tol; }
      if (!other) discard; } }
  ${r||f||i?`
  vec3 color = u_waterSpritePalette[spriteColor(v)];
  ${i?"vec4 gain = relightAt(v_relightOwner); if (gain.w > 0.0) color = min(vec3(1.0), color * gain.rgb);":""}
  ${r?"vec3 mark; color = waterPaint(color,gl_FragCoord.xy,u_vp,v_axial,mark);":""}
  ${f?"color = envMedia(color,gl_FragCoord.xy,u_vp,v_axial);":""}
  o = vec4(color,1.0);`:"o = vec4(float(v), float(v_i.z), float(v_i.w), 255.0) / 255.0;"} }`,I=S.replace("out vec4 o;","out ivec4 o;").replace(/void main\(\)\{[\s\S]*$/,"void main(){ ivec2 p = ivec2(gl_FragCoord.xy); ivec3 k = keyCalc(p); o = ivec4(k, k.x == -99999 ? 0 : 1); }");return{POST_VS:F,POST_FS:S,KEY_FS:I,CLEAN_FS:B,COPY_FS:A,SPR_VS:h,SPR_FS:P}}function Ee(){return{SHADOW_VS:`#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D u_data;
uniform highp sampler2D u_bones;
uniform highp sampler2D u_debrisScales;
uniform float u_debrisOn;
uniform mat4 u_shadowVP;
uniform float u_shadowInvExtent, u_scale, u_time;
layout(location=0) in vec2 a_corner;
layout(location=1) in int a_index;
out vec2 v_c;
void main() {
  int record = a_index;
  int row = record >> 9, col = (record & 511) << 2;
  vec4 t0 = texelFetch(u_data, ivec2(col, row), 0);
  vec3 pos = t0.xyz;
  float alpha = t0.w;
  if (alpha < 0.85 || pos.y < -30.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); v_c = vec2(2.0); return; }
  vec4 t1 = texelFetch(u_data, ivec2(col + 1, row), 0);
  vec4 t2 = texelFetch(u_data, ivec2(col + 2, row), 0);
  int kraw = int(t2.w), flags = kraw / 16, kind = kraw - flags * 16;
  // Skip emissive/sky/sunbeam splats so sky backdrops & lamps never cast fake occluder shadows!
  if ((flags & 2) != 0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); v_c = vec2(2.0); return; }
  vec4 t3 = texelFetch(u_data, ivec2(col + 3, row), 0);
  mat3 cov = mat3(t1.x, t1.y, t1.z, t1.y, t2.x, t2.y, t1.z, t2.y, t2.z);
  float ph = t3.x, sp = t3.y, rg = t3.z;
  if (kind == 6) {
    pos.y += sin(u_time * sp + ph) * rg;
  } else if (kind == 12 || kind == 13) {
    int bi = int(ph + 0.5) * 3;
    ivec2 bq = ivec2(bi % 768, bi / 768);
    vec4 b0 = texelFetch(u_bones, bq, 0), b1 = texelFetch(u_bones, bq + ivec2(1, 0), 0), b2 = texelFetch(u_bones, bq + ivec2(2, 0), 0);
    mat3 A = mat3(b0.x, b1.x, b2.x, b0.y, b1.y, b2.y, b0.z, b1.z, b2.z);
    vec3 p1 = A * pos + vec3(b0.w, b1.w, b2.w);
    cov = A * cov * transpose(A);
    if (rg > 0.0) {
      int ci = int(sp + 0.5) * 3;
      ivec2 cq = ivec2(ci % 768, ci / 768);
      vec4 c0 = texelFetch(u_bones, cq, 0), c1 = texelFetch(u_bones, cq + ivec2(1, 0), 0), c2 = texelFetch(u_bones, cq + ivec2(2, 0), 0);
      p1 = mix(p1, vec3(dot(c0.xyz, pos) + c0.w, dot(c1.xyz, pos) + c1.w, dot(c2.xyz, pos) + c2.w), rg);
    }
    pos = p1;
    if (u_debrisOn > 0.5 && kind == 12 && rg <= 0.0) {
      int b = bi / 3;
      cov *= max(1.0, texelFetch(u_debrisScales, ivec2((b >> 2) & 255, b >> 10), 0)[b & 3]);
    }
    if (kind == 13) {
      pos.x += 0.022 * sin(u_time * 1.9 + pos.y * 1.3 + pos.z * 0.9 + 1.0);
      pos.y += 0.0132 * sin(u_time * 2.47 + pos.x * 1.1 + 1.0);
    }
  }
  float maxVar = max(cov[0][0], max(cov[1][1], cov[2][2]));
  float r = clamp(sqrt(max(maxVar, 1e-6)) * u_scale * 1.40, 0.028, 0.34);
  vec4 lp = u_shadowVP * vec4(pos, 1.0);
  v_c = a_corner;
  gl_Position = vec4(lp.xy + a_corner * (r * u_shadowInvExtent), lp.z, 1.0);
}`,SHADOW_FS:`#version 300 es
precision highp float;
in vec2 v_c;
void main() {
  if (dot(v_c, v_c) > 1.0) discard;
}`}}export{Ve as pixelShaderSources,g as scenePaletteSize,Ee as shadowShaderSources,Ne as splatShaderSources};
