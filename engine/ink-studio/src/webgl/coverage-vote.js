const D=512,E=16777214;function j(e,p,f){if(!p)return null;const{ramps:m}=p;if(!m||Object.getPrototypeOf(m)!==Object.prototype)throw new TypeError("Coverage voting needs a ramps object keyed by material");const{objectIds:b,materialIds:w,materials:s}=e.renderMetadata??{};if(!b||!w||!s||!e.count)return null;if(e.count>16777214)throw new RangeError("Coverage voting needs 24-bit splat IDs");const x=new Map,a=[];for(const[t,r]of Object.entries(m)){const c=s.indexOf(t);if(!Array.isArray(r)||!r.length||r.length>f||Array.from(r).some(o=>!Number.isInteger(o)||o<0||o>=f))throw new RangeError("Each coverage ramp needs valid scene palette indices");c<0||(x.set(c,a.length+1),a.push(r))}const n=new Map,d=new Float32Array(e.count*2);for(let t=0;t<e.count;t++){const r=w[t],c=x.get(r)??0,o=b[t]+"/"+r;n.has(o)||n.set(o,n.size+1),d[t*2]=n.get(o),d[t*2+1]=c}return a.length?{memberships:d,swatches:a}:null}const F=e=>`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_base,u_sampleColor,u_sampleOwner,u_voteRows,u_voteRamps;
uniform vec3 u_votePalette[${e}],u_voteOutput[${e}];
out vec4 color;
vec2 identity(vec4 sampleRow) {
  vec3 bytes = round(sampleRow.rgb*255.0);
  int row = int(dot(bytes,vec3(1,256,65536)))-1;
  if (row<0) return vec2(0);
  vec4 packedRow=texelFetch(u_voteRows,ivec2((row>>1)&511,row>>10),0);
  return (row&1)==0?packedRow.rg:packedRow.ba;
}
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  color=texelFetch(u_base,p,0);
  vec2 ids[4];
  vec4 samples[4];
  for(int i=0;i<4;i++){
    ivec2 tap=p*2+ivec2(i&1,i>>1);
    vec4 owner=texelFetch(u_sampleOwner,tap,0);
    ids[i]=identity(owner);
    samples[i]=texelFetch(u_sampleColor,tap,0);
    if(ids[i].x>0.0) {
      float hi=owner.a;
      samples[i].a=dot(round(vec2(hi,samples[i].a)*255.0),vec2(256,1))/65535.0;
    }
  }
  if(ids[0].x==ids[1].x&&ids[0].x==ids[2].x&&ids[0].x==ids[3].x)return;
  int winner=0, bestCount=0;
  float bestDepth=2.0;
  for(int i=0;i<4;i++){
    int count=0;
    float depth=1.0;
    for(int j=0;j<4;j++)if(ids[i].x==ids[j].x){count++;depth=min(depth,samples[j].a);}
    if(count>bestCount||count==bestCount&&(depth<bestDepth||
        depth==bestDepth&&ids[i].x<ids[winner].x)){
      winner=i;bestCount=count;bestDepth=depth;
    }
  }
  int ramp=int(ids[winner].y)-1;
  if(ramp<0)return;
  vec3 mean=vec3(0);
  for(int i=0;i<4;i++)if(ids[i].x==ids[winner].x)mean+=samples[i].rgb;
  mean/=float(bestCount);
  float best=1.0e8;
  int bestIndex=0;
  for(int i=0;i<${e};i++){
    int index=int(texelFetch(u_voteRamps,ivec2(i,ramp),0).r)-1;
    if(index<0)break;
    vec3 difference=mean-u_votePalette[index];
    float error=dot(difference*difference,vec3(.30,.55,.15));
    if(error<best){best=error;bestIndex=index;}
  }
  color.rgb=u_voteOutput[bestIndex];
}
`;function I(e,{samples:p,source:f,resources:m,table:b,program:w,textureUnit:s,fullscreen:x,maxSize:a,paletteSize:n}){const d=b(512,12,a),t=m.texture(),r=w(F(n));let c,o,_,i,R;function y(u,h,v){if(c===u.renderMetadata&&o===h&&_===u.count&&R===v)return i;if(i=j(u,h,v),c=u.renderMetadata,o=h,_=u.count,R=v,i){if(i.swatches.length>a)throw new RangeError("Coverage ramp table exceeds the device texture limit");d.upload(i.memberships);const l=new Float32Array(n*i.swatches.length);for(const[g,C]of i.swatches.entries())l.set(C.map(O=>O+1),g*n);s(13,t),e.texImage2D(e.TEXTURE_2D,0,e.R32F,n,i.swatches.length,0,e.RED,e.FLOAT,l)}return i}return{samples:p,source:f,prepare:y,finish(u,h,v,l,g){s(8,f.textures[0]),s(10,p.textures[0]),s(11,p.textures[1]),d.bind(),s(13,t),x(r,u,h,v,{u_base:8,u_sampleColor:10,u_sampleOwner:11,u_voteRows:12,u_voteRamps:13,u_votePalette:l,u_voteOutput:g??l})}}}export{I as createCoverageVote,j as prepareCoverageVote};
