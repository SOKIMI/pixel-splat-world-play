function z(e,{api:c,target:s,textureUnit:n,program:_,fullscreen:a}){const u=s(),d=_(`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_input;
uniform vec2 u_size, u_origin, u_rotation;
uniform float u_cellSize, u_aspect, u_gap;
uniform vec3 u_gapColor;
uniform int u_kind;
out vec4 color;
${c.glsl}
void main(){
  vec3 cell=inkGridCell(vec2(gl_FragCoord.x,u_size.y-gl_FragCoord.y),u_kind,u_cellSize,u_origin,u_rotation,u_aspect);
  ivec2 p=clamp(ivec2(floor(cell.xy)),ivec2(0),ivec2(u_size)-1);
  p.y=int(u_size.y)-1-p.y;
  color=cell.z<u_gap?vec4(u_gapColor,1.0):texelFetch(u_input,p,0);
}`);return function(p,v,i,o,r,t,f){c.dimensions(i,o,r),u.resize(o,r),f(p,v,o,r,u.framebuffer),t||(e.canvas.width!==o&&(e.canvas.width=o),e.canvas.height!==r&&(e.canvas.height=r)),e.disable(e.DEPTH_TEST),e.disable(e.CULL_FACE),e.disable(e.STENCIL_TEST),e.disable(e.SCISSOR_TEST),e.disable(e.BLEND),e.colorMask(!0,!0,!0,!0),n(0,u.textures[0]),a(d,t,o,r,{u_input:0,u_size:[o,r],u_origin:i.origin,u_rotation:[i.cos,i.sin],u_cellSize:i.size,u_aspect:i.aspect,u_gap:i.gap,u_gapColor:i.gapColor.map(l=>l/255),u_kind:i.kind}),e.activeTexture(e.TEXTURE0)}}export{z as createRenderGrid};
