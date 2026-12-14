import*as C from"../coverage-filter.js";const g=C.default??globalThis[Symbol.for("ink-studio.coverage-filter")],R=31,k=`
uniform bool u_filterMatte;
uniform highp sampler2D u_filterRows;
float filterSoftness(int row){
  return texelFetch(u_filterRows,ivec2((row>>2)&511,row>>11),0)[row&3];
}
`,S=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_center,u_taps,u_centerMatte,u_tapMatte;
uniform bool u_hasMatte;
out vec4 color;
void main(){
  ivec2 pixel=ivec2(gl_FragCoord.xy);
  vec4 center=texelFetch(u_center,pixel,0);
  float softness=u_hasMatte ? texelFetch(u_centerMatte,pixel,0).r : 1.;
  vec4 result=center;
  for(int i=0;i<4;i++){
    ivec2 tap=2*pixel+ivec2(i&1,i>>1);
    float weight=u_hasMatte ? min(softness,texelFetch(u_tapMatte,tap,0).r) : 1.;
    result+=.25*weight*(texelFetch(u_taps,tap,0)-center);
  }
  color=result;
}`;function w({target:a,table:m,maxSize:d,program:F,textureUnit:n,fullscreen:b}){const l=a(2),r=a(),z=F(S);let u,p,f,M,c,_,h,v;return{taps:l,filtered:r,prepare(e,t,o,i,x){if(l.resize(o*2,i*2),r.resize(o,i),x&&(f??=a(3),f.resize(o*2,i*2)),t.varied){u??=a(2),p??=a(2),u.resize(o,i),p.resize(o*2,i*2),M??=m(512,R,d);const{materialIds:D,materials:y}=e.renderMetadata??{};if(_!==e.renderMetadata||h!==t||v!==e.count){c?.length!==e.count&&(c=new Float32Array(e.count));for(let s=0;s<e.count;s++)c[s]=t.at(y?.[D?.[s]]);M.upload(c),_=e.renderMetadata,h=t,v=e.count}}return{centerMatte:t.varied&&u,tapMatte:t.varied&&p,sampleDepth:x&&f,bindRows:()=>M?.bind()}},finish(e,t){n(1,e),n(2,l.textures[0]),n(5,t.centerMatte?t.centerMatte.textures[0]:e),n(6,t.tapMatte?t.tapMatte.textures[0]:e),b(z,r.framebuffer,r.width,r.height,{u_center:1,u_taps:2,u_centerMatte:5,u_tapMatte:6,u_hasMatte:!!t.centerMatte})}}}export{g as coverageFilter,w as createCoverageFilter,k as filterMatte,R as filterUnit};
