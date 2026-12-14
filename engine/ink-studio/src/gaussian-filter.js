const GaussianFilter=(()=>{const G=152587890625e-16,j=4.5,p=(a,t)=>a[0]*t[0]+a[1]*t[1]+a[2]*t[2];function O(a){if(a==null||a===!1)return null;if(typeof a!="object"||Array.isArray(a)||Object.keys(a).some(e=>!["footprint","projection","variance"].includes(e)))throw new TypeError("Expected Gaussian footprint and projection settings");const{footprint:t="legacy",projection:s="affine",variance:c=.3}=a;if(!["legacy","compensated"].includes(t)||!["affine","ray"].includes(s)||!Number.isFinite(c)||c<0||c>4)throw new RangeError("Gaussian filter needs legacy or compensated footprint, affine or ray projection, and variance in [0,4]");const f=t==="compensated",m=s==="ray";return f||m?{footprint:t,projection:s,variance:c,compensated:f,ray:m}:null}function W(a,t,s,c){const f=Math.max(0,a*s-t*t),m=c*(Math.max(0,a+s)+c);return m>0?Math.sqrt(f/(f+m)):1}function A(a,t){const[s,c,f,m,e,i]=a,r=[t[0],t[4],t[8]],o=[t[1],t[5],t[9]],n=[-t[2],-t[6],-t[10]],l=([d,x,y])=>[s*d+c*x+f*y,c*d+m*x+e*y,f*d+e*x+i*y],u=l(r),h=l(o),z=l(n);return[p(r,u),p(o,u),p(n,u),p(o,h),p(n,h),p(n,z)]}function C([a,t,s,c,f,m]){const e=Math.max(a,c,m,1e-30)*1e-7,i=Math.sqrt(Math.max(a,e)),r=t/i,o=s/i,n=Math.sqrt(Math.max(c-r*r,e)),l=(f-r*o)/n,u=Math.sqrt(Math.max(m-o*o-l*l,e));return{factor:[1/i,-r/(i*n),1/n,(r*l-o*n)/(i*n*u),-l/(n*u),1/u],covariance:[i*i,i*r,i*o,r*r+n*n,r*o+n*l,o*o+l*l+u*u]}}function T(a,t,s,c,f,m){const e=2*j,i=t*t-e*f,r=a*t-e*c,o=e*(t*t*s-2*t*a*c+a*a*f-e*(s*f-c*c)),n=Math.sqrt(Math.max(0,o));return[(r-n)*m/i,(r+n)*m/i]}function N(a,t,s,c,f,m){const e=a[2],i=m*(e/s)**2,r=t.slice();r[0]+=i,r[3]+=i;const{factor:o,covariance:n}=C(r),[l,u,h]=a,z=o[0]*l,d=o[1]*l+o[2]*u,x=o[3]*l+o[4]*u+o[5]*h,R=e-3*Math.sqrt(n[5])<=c?null:[...T(l,e,n[0],n[2],n[5],s),...T(u,e,n[3],n[4],n[5],s)];function S(B,D){const M=B/s,L=D/s,b=o[0]*M,v=o[1]*M+o[2]*L,g=o[3]*M+o[4]*L+o[5],q=Math.min(f,Math.max(c,(b*z+v*d+g*x)/(b*b+v*v+g*g))),k=z-b*q,E=d-v*q,F=x-g*q;return-.5*(k*k+E*E+F*F)}return{bounds:R,power:S}}return Object.freeze({prepare:O,opacity:W,cameraCovariance:A,perspective:N,minimum:G,cutoff:j,glsl:`
float gaussianOpacity(vec3 cov, float v) {
  float base = max(0.0, cov.x*cov.z - cov.y*cov.y);
  float change = v*(max(0.0,cov.x+cov.z)+v);
  return change > 0.0 ? sqrt(base/(base+change)) : 1.0;
}
vec2 gaussianLimits(float x, float z, float variance, float crossTerm, float zz, float focal) {
  float a = z*z - 9.0*zz, b = x*z - 9.0*crossTerm;
  float halfWidth = sqrt(max(0.0,9.0*(z*z*variance-2.0*z*x*crossTerm+x*x*zz-9.0*(variance*zz-crossTerm*crossTerm))));
  return (b+vec2(-halfWidth,halfWidth))*focal/a;
}
mat3 gaussianFactor(inout mat3 cov) {
  float eps = max(max(cov[0][0],cov[1][1]),max(cov[2][2],1e-30))*1e-7;
  float a = sqrt(max(cov[0][0],eps)), b = cov[0][1]/a, c = cov[0][2]/a;
  float d = sqrt(max(cov[1][1]-b*b,eps)), e = (cov[1][2]-b*c)/d;
  float f = sqrt(max(cov[2][2]-c*c-e*e,eps));
  mat3 L = mat3(a,b,c,0,d,e,0,0,f);
  cov = L*transpose(L);
  return mat3(1.0/a,-b/(a*d),(b*e-c*d)/(a*d*f),0,1.0/d,-e/(d*f),0,0,1.0/f);
}
`})})();typeof module<"u"?module.exports=GaussianFilter:globalThis[Symbol.for("ink-studio.gaussian-filter")]=GaussianFilter;
