const _=8,k=`
uniform highp sampler2D u_simMasks;
uniform int u_simCount;
uniform bool u_simRelief;
uniform vec4 u_simFrom[8],u_simTo[8],u_simInk[8],u_simResponse[8];
in vec2 v_simUV;
float simMask(int i,vec2 uv,vec3 rest){
  vec4 a=u_simFrom[i],b=u_simTo[i];
  int kind=int(a.w);
  if(kind==0)return 1.;
  if(kind==3){
    if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return 0.;
    ivec2 size=ivec2(a.yz);
    vec2 xy=uv*vec2(size-1), f=fract(xy);
    ivec2 p=ivec2(xy),q=min(p+1,size-1),start=ivec2(0,int(a.x));
    float upper=mix(texelFetch(u_simMasks,start+p,0).r,texelFetch(u_simMasks,start+ivec2(q.x,p.y),0).r,f.x);
    float lower=mix(texelFetch(u_simMasks,start+ivec2(p.x,q.y),0).r,texelFetch(u_simMasks,start+q,0).r,f.x);
    return mix(upper,lower,f.y);
  }
  vec3 p=kind==1?vec3(uv,0):rest;
  vec3 dist=min(p-a.xyz,b.xyz-p);
  float d=min(min(dist.x,dist.y),kind==1?1e8:dist.z);
  return b.w>0.?smoothstep(0.,b.w,d):float(d>0.);
}
float simHeight(vec2 uv,vec3 rest){
  float height=0.;
  for(int i=0;i<8;i++){
    if(i>=u_simCount)break;
    vec4 response=u_simResponse[i];
    if(response.z!=0.&&response.w>0.)height+=response.z*response.w*simMask(i,uv,rest);
  }
  return height;
}
void simApply(vec2 uv,vec3 rest,vec3 normal,vec2 uvx,vec2 uvy,vec3 rx,vec3 ry,vec3 dx,vec3 dy,
  inout vec3 pigment,inout float roughness,inout float sheen,inout vec3 shading){
  if(u_simCount<=0)return;
  vec3 rgb=semanticLinear(pigment);
  bool painted=false;
  for(int i=0;i<8;i++){
    if(i>=u_simCount)break;
    vec4 response=u_simResponse[i], color=u_simInk[i];
    if(response.w<=0.)continue;
    float w=response.w*simMask(i,uv,rest);
    if(w<=0.)continue;
    if(color.a>0.){rgb=mix(rgb,color.rgb,w);painted=true;}
    if(response.x>=0.)roughness=mix(roughness,response.x,w);
    if(response.y>=0.)sheen=mix(sheen,response.y,w);
  }
  if(painted)pigment=semanticDisplay(rgb);
  if(!u_simRelief)return;
  vec3 a=cross(dy,normal),b=cross(normal,dx);
  float det=dot(dx,a);
  if(abs(det)<=1e-12)return;
  float fx=2.*(simHeight(uv+uvx*.25,rest+rx*.25)-simHeight(uv-uvx*.25,rest-rx*.25));
  float fy=2.*(simHeight(uv+uvy*.25,rest+ry*.25)-simHeight(uv-uvy*.25,rest-ry*.25));
  shading=normalize(shading-(a*fx+b*fy)/det);
}
`;function g(s,f,y){const o=new Map;let c;function p(i){if(c!==i){for(const n of o.values())f.free(n.texture);o.clear(),c=i}}function h(i,n,l){let e=o.get(i);if(s.activeTexture(s.TEXTURE0+y),e)s.bindTexture(s.TEXTURE_2D,e.texture);else{const a=f.texture();s.texImage2D(s.TEXTURE_2D,0,s.R8,i.width,i.height,0,s.RED,s.UNSIGNED_BYTE,i.bitmap);const r=new Float32Array(32),v=new Float32Array(32),x=new Float32Array(32);for(const[d,m]of i.layers.entries()){const t=m.mask,u=d*4;t.kind===3?r.set([t.y,t.width,t.height,3],u):t.kind&&(r.set([...t.min,t.kind],u),v.set([...t.max,t.feather],u)),m.pigment&&x.set([...m.pigment,1],u)}e={texture:a,from:r,to:v,ink:x},o.set(i,e)}if(e.state!==n){e.state=n,e.response??=new Float32Array(32);for(const[a,r]of i.layers.entries())e.response.set([r.roughness??-1,r.sheen??-1,r.relief,n.amounts[a]],a*4)}return{u_simCount:i.layers.length,u_simRelief:n.relief&&l,u_simFrom:e.from,u_simTo:e.to,u_simInk:e.ink,u_simResponse:e.response}}return{start:p,bind:h}}export{g as simulationMasks,k as simulationMaterialSource};
