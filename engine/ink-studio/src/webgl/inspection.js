const V=Symbol("inspection depth capture"),W=`#version 300 es
precision highp float;
uniform sampler2D u_depth;
uniform vec4 u_probes[160];
uniform vec4 u_states[32];
out vec4 color;
void main(){
 int i=int(gl_FragCoord.x);float visible=0.0;
 for(int j=0;j<5;j++){
  if(float(j)>=u_states[i].z)break;
  vec4 p=u_probes[i*5+j];
  float depth=texture(u_depth,vec2(p.x,1.0-p.y)).r;
  visible+=float(u_states[i].y<.5||depth+p.w>=p.z);
 }
 color=vec4(vec3(visible/u_states[i].z*u_states[i].x),1);
}`,Z=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_scene,u_visibility,u_label,u_font;
uniform vec2 u_size,u_anchor;
uniform vec4 u_rect,u_labelRect,u_lens,u_crop,u_ripple;
uniform vec3 u_color;
uniform float u_width,u_corner,u_time,u_period;
uniform int u_slot,u_chars[64],u_count;
out vec4 color;
float segment(vec2 p,vec2 a,vec2 b){vec2 d=b-a;float t=clamp(dot(p-a,d)/max(dot(d,d),.00001),0.0,1.0);return length(p-a-t*d);}
bool inside(vec2 p,vec4 r){return all(greaterThanEqual(p,r.xy))&&all(lessThan(p,r.xy+r.zw));}
void over(vec3 rgb,float a){color=vec4(rgb*a+color.rgb*(1.0-a),a+color.a*(1.0-a));}
void main(){
 float opacity=texelFetch(u_visibility,ivec2(u_slot,0),0).r;if(opacity<=0.0)discard;
 vec2 p=vec2(gl_FragCoord.x,u_size.y-gl_FragCoord.y);color=vec4(0);
 if(u_lens.z>0.0&&inside(p,u_lens)){
  vec2 source=floor(u_crop.xy+(p-u_lens.xy)/u_lens.zw*u_crop.zw);
  over(texture(u_scene,vec2((source.x+.5)/u_size.x,1.0-(source.y+.5)/u_size.y)).rgb,1.0);
 }
 if(u_count>0){
  float cell=u_ripple.w;vec2 grid=floor(p/cell),center=(grid+.5)*cell;
  float radius=min(u_ripple.y,mod(u_time,u_period)*u_ripple.x);
  float wave=max(0.0,1.0-abs(length(center-u_anchor)-radius)/u_ripple.z)*(1.0-radius/u_ripple.y);
  int ch=int(mod(grid.x*13.0+grid.y*7.0+floor(u_time*7.0),float(u_count)));
  int index=u_chars[ch];ivec2 pos=ivec2(mod(p,cell)/cell*vec2(6,8));
  ivec2 texel=ivec2(index%64*6,index/64*8)+pos;
  float bit=texelFetch(u_font,texel,0).r;over(u_color,bit*wave*.65);
 }
 float line=1e6;vec2 a=u_rect.xy,b=a+u_rect.zw;
 for(int j=0;j<4;j++){
  vec2 sign=vec2(j%2==0?1:-1,j<2?1:-1),q=vec2(j%2==0?a.x:b.x,j<2?a.y:b.y);
  line=min(line,segment(p,q,q+vec2(sign.x*min(u_corner,u_rect.z*.5),0)));
  line=min(line,segment(p,q,q+vec2(0,sign.y*min(u_corner,u_rect.w*.5))));
 }
 vec2 delta=abs(p-u_anchor);
 if((delta.x>=3.0&&delta.x<=7.0&&delta.y<=u_width*.5)||(delta.y>=3.0&&delta.y<=7.0&&delta.x<=u_width*.5))line=0.0;
 line=min(line,segment(p,vec2(b.x,a.y),u_labelRect.xy));
 if(u_lens.z>0.0){
  vec2 a=u_lens.xy,b=a+u_lens.zw;
  line=min(line,min(min(segment(p,a,vec2(b.x,a.y)),segment(p,vec2(b.x,a.y),b)),min(segment(p,b,vec2(a.x,b.y)),segment(p,vec2(a.x,b.y),a))));
 }
 if(line<=u_width*.5)over(u_color,1.0);
 if(inside(p,u_labelRect)){
  vec4 label=texelFetch(u_label,ivec2(p-u_labelRect.xy),0);over(label.rgb,label.a);
 }
 color*=opacity;
}`,$=`#version 300 es
precision highp float;
uniform sampler2D u_scene;
uniform vec2 u_size;
out vec4 color;
void main(){color=texture(u_scene,gl_FragCoord.xy/u_size);}`;function U(e,{api:T,program:g,resources:N,target:z,textureUnit:c,fullscreen:b,maxSize:M,viewportLimit:C}){const h=z(),R=z(),w=z(),j=N.texture(),F=N.texture(),H=g(W),G=g(Z),A=g($),f=new Map;let O,m;const q=(B,p,l,y,i=e.RGBA)=>{c(0,B),e.texImage2D(e.TEXTURE_2D,0,i===e.RED?e.R8:e.RGBA8,p,l,0,i,e.UNSIGNED_BYTE,y)};return function(p,l,y,i,o,D,X){if(i>Math.min(M,C[0])||o>Math.min(M,C[1]))throw new RangeError("Inspection frame exceeds texture limit");h.resize(i,o);let I;const J=(a,t,_)=>{I={camera:_},w.resize(i,o),c(0,t),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),e.disable(e.SCISSOR_TEST),e.colorMask(!0,!0,!0,!0),b(A,w.framebuffer,i,o,{u_scene:0,u_size:[i,o]})};if(X(p,{...l,[V]:J},i,o,h.framebuffer),!I)throw new Error("Inspection could not capture the scene camera");const u=T.plan(y,{world:p,time:l.interfaceTime??l.time??p.lookSnapshot?.time??0,sceneTime:l.time??p.lookSnapshot?.time??0,width:i,height:o,camera:I.camera,focus:l.inspectionFocus});if(D||(e.canvas.width!==i&&(e.canvas.width=i),e.canvas.height!==o&&(e.canvas.height=o)),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),e.disable(e.SCISSOR_TEST),e.colorMask(!0,!0,!0,!0),c(0,h.textures[0]),b(A,D,i,o,{u_scene:0,u_size:[i,o]}),!u.targets.length)return;const x=T.font(y);if(O!==x){const a=[...x],t=Math.ceil(a.length/64)*8,_=new Uint8Array(384*t);if(m=new Map,a.forEach(([s,S],d)=>{m.set(s,d);for(let r=0;r<8;r++)_.set(S.subarray(r*6,r*6+6),(Math.floor(d/64)*8+r)*384+d%64*6)}),t>M)throw new RangeError("Inspection glyph atlas exceeds texture limit");q(F,384,t,_,e.RED),O=x,f.clear()}const P=new Float32Array(640),E=new Float32Array(128);u.targets.forEach((a,t)=>{P.set(a.probes.flat(),t*20),E[t*4]=a.coverage,E[t*4+1]=+a.occlusion,E[t*4+2]=a.probes.length}),R.resize(u.targets.length,1),c(0,w.textures[0]),b(H,R.framebuffer,u.targets.length,1,{u_depth:0,u_probes:P,u_states:E}),c(0,h.textures[0]),c(1,R.textures[0]),c(3,F),e.enable(e.BLEND),e.blendEquation(e.FUNC_ADD),e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);for(let a=0;a<u.targets.length;a++){const t=u.targets[a],_=JSON.stringify([t.text,t.style,t.label.slice(2)]);let s=f.get(_);s||(s=T.labels(t,x),f.size>=128&&f.clear(),f.set(_,s)),q(j,s.w,s.h,s.data),c(2,j),c(0,h.textures[0]);const S=new Int32Array(64),d=[...t.ripple?.chars??""];d.forEach((n,Q)=>{if(!m.has(n))throw new RangeError("Missing inspection ripple glyph: "+n);S[Q]=m.get(n)});const r=t.ripple,v=[t.rect,t.label,[t.anchor[0]-(r?.radius??8),t.anchor[1]-(r?.radius??8),(r?.radius??8)*2,(r?.radius??8)*2]];t.lens&&v.push(t.lens.rect);const k=Math.max(0,Math.floor(Math.min(...v.map(n=>n[0]))-2)),Y=Math.max(0,Math.floor(Math.min(...v.map(n=>n[1]))-2)),K=Math.min(i,Math.ceil(Math.max(...v.map(n=>n[0]+n[2]))+2)),L=Math.min(o,Math.ceil(Math.max(...v.map(n=>n[1]+n[3]))+2));e.enable(e.SCISSOR_TEST),e.scissor(k,o-L,K-k,L-Y),b(G,D,i,o,{u_scene:0,u_visibility:1,u_label:2,u_font:3,u_size:[i,o],u_anchor:t.anchor,u_rect:t.rect,u_labelRect:t.label,u_lens:t.lens?.rect??[0,0,0,0],u_crop:t.lens?.crop??[0,0,0,0],u_ripple:r?[r.speed,r.radius,r.width,r.cell]:[0,1,1,1],u_period:r?.period??1,u_time:u.time,u_color:t.style.rgb,u_width:t.style.width,u_corner:t.style.corner,u_slot:a,u_chars:S,u_count:d.length})}e.disable(e.SCISSOR_TEST),e.disable(e.BLEND),e.activeTexture(e.TEXTURE0)}}export{U as createInspection,V as inspectionDepth};
