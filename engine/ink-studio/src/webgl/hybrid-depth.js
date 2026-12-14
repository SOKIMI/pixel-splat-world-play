function f(o,l,e,r,s){const a=new Uint8Array(e*r*4),u=new Float32Array(e*r);o.bindFramebuffer(o.READ_FRAMEBUFFER,l),o.readBuffer(o.COLOR_ATTACHMENT2),o.readPixels(0,0,e,r,o.RGBA,o.UNSIGNED_BYTE,a);const p=(s[1]-s[0])/16777215;for(let c=0;c<r;c++)for(let n=0;n<e;n++){const t=((r-1-c)*e+n)*4;u[c*e+n]=a[t+3]?s[0]+(a[t]+a[t+1]*256+a[t+2]*65536)*p:1/0}return u}function d(o){return`
uniform highp sampler2D u_glassBoundary;
layout(location=${o?3:2}) out vec4 glassBack;
layout(location=${o?4:3}) out vec4 glassThrough;
void splitOpaqueSurface(vec4 color, float projectedDepth) {
  vec4 pane = texelFetch(u_glassBoundary, ivec2(gl_FragCoord.xy), 0);
  float boundary = dot(floor(pane.rgb * 255.0 + 0.5), vec3(1, 256, 65536)) / 16777215.0;
  bool behind = pane.a > 0.0 && projectedDepth > boundary + 0.0000001;
  glassBack = behind ? color : vec4(0);
  glassThrough = vec4(vec3(behind ? 1.0 : 0.0), 1.0);
}`}export{d as glassSurfaceOutputs,f as readHybridDepth};
