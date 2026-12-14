function M(e,l,f,t){let i,o,s,y,g,z;function x(){i&&l.free(i),i=o=void 0,s=y=void 0}function m(u,c){const n=s*3,a=Math.floor(c.length/n);if(a&&e.texSubImage2D(e.TEXTURE_2D,0,0,u,s,a,e.RGB,e.FLOAT,c),a*n<c.length){const d=(c.length-a*n)/3;e.texSubImage2D(e.TEXTURE_2D,0,0,u+a,d,1,e.RGB,e.FLOAT,c,a*n)}}const b=()=>{e.activeTexture(e.TEXTURE0+f),e.bindTexture(e.TEXTURE_2D,i)};function O(u,c){if(!u){x();return}if(!c)return;const{count:n,degree:a,dc:d,sh:E,up:w,linear:r}=u;if(o!==u){const _=(a+1)**2-1;if(!Number.isInteger(a)||a<0||a>4||!Number.isInteger(n)||n<1||!(d instanceof Float32Array)||d.length!==n*3||!(E instanceof Float32Array)||E.length!==n*_*3||!["y","z"].includes(w)||r&&(!(r instanceof Uint8Array)||r.length!==n))throw new TypeError("Invalid live Gaussian harmonic rows");const h=Math.min(t,Math.max(1024,Math.ceil(n*(_+1+ +!!r/3)/(t-2)))),R=Math.ceil(n/h),v=R+Math.ceil(n*_/h),T=v+(r?Math.ceil(n/(3*h)):0);if(T>t)throw new RangeError("Gaussian harmonics exceed this device’s WebGL texture size");if(e.activeTexture(e.TEXTURE0+f),i??=l.texture(),e.bindTexture(e.TEXTURE_2D,i),(h!==s||T!==y)&&(e.texImage2D(e.TEXTURE_2D,0,e.RGB32F,h,T,0,e.RGB,e.FLOAT,null),s=h,y=T),m(0,d),_&&m(R,E),r){const p=new Float32Array(Math.ceil(n/3)*3);p.set(r),m(v,p)}if(z=r?v*s:-1,e.getError()!==e.NO_ERROR)throw x(),new Error("Could not upload live Gaussian harmonics on this WebGL device");g=R*s,o=u}else b();return{u_gaussianSH:f,u_gaussianWidth:s,u_gaussianOffset:g,u_gaussianCount:n,u_gaussianColorOffset:z,u_gaussianZUp:w==="z"}}return{bind:O,rebind:b}}const G=[["z","1.0"],["(3.0*z*z-1.0)*0.5","3.0*z","3.0"],["(5.0*z*z-3.0)*z*0.5","(15.0*z*z-3.0)*0.5","15.0*z","15.0"],["((35.0*z*z-30.0)*z*z+3.0)*0.125","(35.0*z*z-15.0)*z*0.5","(105.0*z*z-15.0)*0.5","105.0*z","105.0"]],C=[["1.0","0.0"],["x","y"],["x*x-y*y","2.0*x*y"],["x*(x*x-3.0*y*y)","y*(3.0*x*x-y*y)"],["(x*x-y*y)*(x*x-y*y)-4.0*x*x*y*y","4.0*x*y*(x*x-y*y)"]];function U(e){if(!Number.isInteger(e)||e<0||e>4)throw new RangeError("Invalid Gaussian SH degree");const l=(e+1)**2-1,f=[];for(let t=1;t<=e;t++)for(let i=-t;i<=t;i++){const o=Math.abs(i);let s=(2*t+1)/(4*Math.PI)*(o?2:1);for(let x=t-o+1;x<=t+o;x++)s/=x;const g=((o%2?-1:1)*Math.sqrt(s)).toPrecision(16),z=t*t+t+i-1;f.push(`  color += gaussianCoefficient(first + ${z}) * (${g} * (${G[t-1][o]}) * (${C[o][+(i<0)]}));`)}return`
uniform highp sampler2D u_gaussianSH;
uniform int u_gaussianWidth, u_gaussianOffset, u_gaussianCount, u_gaussianColorOffset;
uniform bool u_gaussianZUp;
vec3 gaussianCoefficient(int offset) {
  return texelFetch(u_gaussianSH, ivec2(offset % u_gaussianWidth, offset / u_gaussianWidth), 0).rgb;
}
vec3 gaussianBase(int index) {
  return vec3(0.5) + 0.28209479177387814 * gaussianCoefficient(index);
}
vec3 gaussianRgb(int index, vec3 ray) {
  vec3 color = gaussianBase(index);
${e?`  vec3 d = normalize(u_gaussianZUp ? vec3(ray.x, -ray.z, ray.y) : ray);
  float x = d.x, y = d.y, z = d.z;
  int first = u_gaussianOffset + index * ${l};
${f.join(`
`)}`:""}
  color = clamp(color, 0.0, 1.0);
  if (u_gaussianColorOffset >= 0 && gaussianCoefficient(u_gaussianColorOffset + index / 3)[index % 3] > 0.5) {
    color = mix(1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, 12.92 * color, lessThanEqual(color, vec3(0.0031308)));
  }
  return color;
}
`}export{M as createGaussianHarmonics,U as gaussianHarmonicGLSL};
