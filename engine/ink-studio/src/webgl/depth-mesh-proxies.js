import{createResources as M}from"./resources.js";const h=`#version 300 es
precision highp float;
layout(location=0) in vec3 a_position;
uniform mat4 u_view,u_projection;
out vec3 v_world,v_camera;
void main(){
  v_world=a_position;
  vec4 camera=u_view*vec4(a_position,1.0);
  v_camera=camera.xyz;
  gl_Position=u_projection*camera;
}`;function w(e){return`#version 300 es
precision highp float;
in vec3 v_world,v_camera;
uniform mat4 u_projection;
uniform vec4 u_arrivalPlane,u_clip;
uniform float u_tolerance;
${e??""}
void main(){
  if(dot(u_arrivalPlane,vec4(v_world,1.0))<0.0||dot(u_clip,vec4(v_camera,1.0))<0.0)discard;
  ${e?"if(sectionMargin(v_world,-v_camera.z)<0.0)discard;":""}
  vec4 p=u_projection*vec4(0.0,0.0,v_camera.z-u_tolerance,1.0);
  gl_FragDepth=clamp(p.z/p.w*0.5+0.5,0.0,1.0);
}`}function I(e,T,F){const t=M(e);try{let D=function(i,o){let r=v[o];r?e.bindVertexArray(r.vao):(r=v[o]={vao:t.allocate("VertexArray"),positions:t.allocate("Buffer"),indices:t.allocate("Buffer")},e.bindVertexArray(r.vao),e.bindBuffer(e.ARRAY_BUFFER,r.positions),e.vertexAttribPointer(0,3,e.FLOAT,!1,0,0),e.enableVertexAttribArray(0),e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,r.indices)),r.points!==i.positions&&(e.bindBuffer(e.ARRAY_BUFFER,r.positions),r.points?.length===i.positions.length?e.bufferSubData(e.ARRAY_BUFFER,0,i.positions):e.bufferData(e.ARRAY_BUFFER,i.positions,e.DYNAMIC_DRAW),r.points=i.positions),r.faces!==i.indices&&(e.bufferData(e.ELEMENT_ARRAY_BUFFER,i.indices,e.STATIC_DRAW),r.faces=i.indices),e.drawElements(e.TRIANGLES,i.indices.length,e.UNSIGNED_INT,0)},B=function(i,o,r){const{depthProxy:c,view:N,projection:U,arrivalPlane:x,clip:_,section:R}=i;if(E?.plan===c&&E.clip===_&&o===f&&r===p)return n;if(e.bindFramebuffer(e.FRAMEBUFFER,b),f!==o||p!==r){e.activeTexture(e.TEXTURE0+T);const d=a();if(e.bindTexture(e.TEXTURE_2D,n),e.texImage2D(e.TEXTURE_2D,0,e.DEPTH_COMPONENT24,o,r,0,e.DEPTH_COMPONENT,e.UNSIGNED_INT,null),e.bindTexture(e.TEXTURE_2D,d),e.framebufferTexture2D(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.TEXTURE_2D,n,0),e.drawBuffers([e.NONE]),e.readBuffer(e.NONE),e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE)throw new Error("Splat depth proxy framebuffer is incomplete");f=o,p=r}const s=!!R;u.has(s)||u.set(s,t.program(h,w(s?F:null)));const A=u.get(s);e.viewport(0,0,o,r),e.disable(e.BLEND),e.enable(e.DEPTH_TEST),e.depthFunc(e.LESS),e.depthMask(!0),e.clearBufferfv(e.DEPTH,0,[1]),e.useProgram(A.p),A.set({u_view:N,u_projection:U,u_arrivalPlane:x,u_clip:_,u_tolerance:c.tolerance,...R});for(const[d,P]of c.meshes.entries())D(P,d);return e.bindVertexArray(null),e.disable(e.DEPTH_TEST),E={plan:c,clip:_},n};e.activeTexture(e.TEXTURE0+T);const a=()=>e.getParameter(e.TEXTURE_BINDING_2D),m=a(),n=t.texture(),b=t.allocate("Framebuffer");e.bindTexture(e.TEXTURE_2D,m);const u=new Map,v=[];let f=0,p=0,E;return{prepare:B,dispose:t.dispose}}catch(a){throw t.dispose(),a}}export{I as createDepthMeshPass};
