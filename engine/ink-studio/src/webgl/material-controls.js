const Q=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}`,W=`#version 300 es
precision highp float;precision highp int;
uniform highp sampler2D u_matData,u_matSource,u_matBones,u_matBase;
uniform int u_matRows,u_matCount;uniform bool u_matHasBase,u_matOrtho,u_matLiveLight;
uniform vec3 u_matEye,u_matView,u_matLight;uniform float u_matTime;
out vec4 color;
vec4 setting(int id,int slot){int q=id*9+slot;return texelFetch(u_matData,ivec2(q%1024,u_matRows+q/1024),0);}
vec3 unit(vec3 a,vec3 fallback){float l=length(a);return l>1e-8?a/l:fallback;}
mat3 bone(int id,out vec3 translation){int i=id*3;ivec2 p=ivec2(i%768,i/768);vec4 a=texelFetch(u_matBones,p,0),b=texelFetch(u_matBones,p+ivec2(1,0),0),c=texelFetch(u_matBones,p+ivec2(2,0),0);translation=vec3(a.w,b.w,c.w);return transpose(mat3(a.xyz,b.xyz,c.xyz));}
float lobe(vec4 p,vec3 n,vec3 t,vec3 b,vec3 v,vec3 light,float visibility,float steps){
 vec3 h=unit(v+light,n);float nt=dot(n,h);if(dot(n,light)<=0.0||nt<=0.0)return 0.0;
 float ht=dot(t,h),hb=dot(b,h),c=cos(p.w),s=sin(p.w);
 float response=exp(-pow((ht*c+hb*s)/nt/max(.001,p.x),2.0))*exp(-pow((hb*c-ht*s)/nt/max(.001,p.y),2.0));
 float w=clamp(response*p.z*visibility,0.0,1.0);return steps>1.0?floor(w*steps+.5)/steps:w;
}
void main(){ivec2 pixel=ivec2(gl_FragCoord.xy);int i=pixel.x+pixel.y*512;
 vec4 previous=u_matHasBase?texelFetch(u_matBase,pixel,0):vec4(1,1,1,0);
 if(i>=u_matCount){color=vec4(0);return;}
 vec4 normal=texelFetch(u_matData,ivec2(pixel.x*2,pixel.y),0),axis=texelFetch(u_matData,ivec2(pixel.x*2+1,pixel.y),0);
 int id=int(normal.w)-1;ivec2 source=ivec2(pixel.x*4,pixel.y);
 vec4 at=texelFetch(u_matSource,source,0),shape=texelFetch(u_matSource,source+ivec2(2,0),0),animation=texelFetch(u_matSource,source+ivec2(3,0),0);
 int flags=int(shape.w),kind=flags&15;
 if(id<0||at.w<=0.0||(flags&(32768|32))!=0){color=previous;return;}
 vec3 position=at.xyz,n=normal.xyz,t=axis.xyz;mat3 transform=mat3(1);
 float ph=animation.x,sp=animation.y,rg=animation.z,ex=animation.w,time=u_matTime;
 if(kind==5){float a=time*sp,c=cos(a),s=sin(a);transform=mat3(c,0,-s,0,1,0,s,0,c);position=transform*position;}
 else if(kind==12||kind==13){vec3 move;transform=bone(int(ph+.5),move);vec3 p=transform*position+move;
  if(rg>0.0){vec3 move2;mat3 second=bone(int(sp+.5),move2);p=mix(p,second*position+move2,rg);transform=transform*(1.0-rg)+second*rg;}
  position=p;if(kind==13){position.x+=.022*sin(time*1.9+position.y*1.3+position.z*.9+1.0);position.y+=.0132*sin(time*2.47+position.x*1.1+1.0);}}
 else if(kind==6)position.y+=sin(time*sp+ph)*rg;
 else if(kind==8){float f=.2+.8*abs(sin(time*sp+ph));position.x=rg+(position.x-rg)*f;position.z=ex+(position.z-ex)*f;position.y+=.14*sin(time*sp*.31+ph);}
 else if(kind==9)position.xz*=1.0+rg*sin(time*sp+ph-position.y*ex);
 else if(kind==10){float q=length(position.xz),w=min(1.0,q*.22);position.y+=rg*w*sin(time*sp+ph-q*ex);position.xz+=rg*.6*w*vec2(-position.z,position.x)/max(q,.01)*sin(time*sp*.7+ph-q*ex*.6);}
 else if(kind==14){float spread=rg*max(0.0,position.y-ex);position.x+=spread*sin(time*sp+ph);position.z+=spread*.6*sin(time*sp*.73+ph*1.7);}
 else if(kind==2||kind==3||kind==15){float phase=fract(time*sp/max(rg,.000001)+ph);position.y+=(kind==3?1.0:-1.0)*phase*rg;
  if(kind==3)position.x+=sin(phase*7.0+ph*50.0)*.25*phase;
  if(kind==15){position.x+=sin(phase*11.0+ph*40.0)*ex;position.z+=cos(phase*7.0+ph*23.0)*ex*.6;}}
 else if(kind==11){position.x+=rg*sin(time*sp+position.y*1.3+position.z*.9+ph);position.y+=rg*.6*sin(time*sp*1.3+position.x*1.1+ph);}
 if(abs(determinant(transform))>1e-8)n=transpose(inverse(transform))*n;t=transform*t;
 n=unit(n,vec3(0,1,0));t-=n*dot(t,n);t=unit(t,unit(cross(abs(n.x)<.8?vec3(1,0,0):vec3(0,1,0),n),vec3(1,0,0)));
 vec3 b=cross(n,t),v=unit(u_matOrtho?u_matView:u_matEye-position,n),light=unit(u_matLiveLight?u_matLight:setting(id,8).xyz,vec3(0,1,0));
 float packed=texelFetch(u_matSource,source+ivec2(1,0),0).w;
 vec3 original=vec3(mod(packed,256.0),mod(floor(packed/256.0),256.0),floor(packed/65536.0))/255.0;
 vec3 rgb=min(vec3(1),original*(previous.w>0.0?previous.rgb:vec3(1)));
 vec4 diffuse=setting(id,0);rgb*=mix(vec3(1),diffuse.rgb,diffuse.a);
 vec4 sky=setting(id,3),horizon=setting(id,4),ground=setting(id,5);
 float nv=clamp(dot(n,v),0.0,1.0),up=n.y*2.0*nv-v.y,q=clamp(abs(up)/.8,0.0,1.0);q=q*q*(3.0-2.0*q);
 vec3 reflected=mix(horizon.rgb,up<0.0?ground.rgb:sky.rgb,q);
 float reflection=clamp((horizon.a+(1.0-horizon.a)*pow(1.0-nv,ground.a))*sky.a,0.0,1.0);
 rgb=mix(rgb,reflected,reflection);
 vec4 spec=setting(id,1),specColor=setting(id,2),coat=setting(id,6),coatColor=setting(id,7);
 rgb=mix(rgb,specColor.rgb,lobe(spec,n,t,b,v,light,axis.w,specColor.a));
 rgb=mix(rgb,coatColor.rgb,lobe(coat,n,t,b,v,light,axis.w,coatColor.a));
 color=vec4(rgb/max(original,vec3(.00001)),1);
}`;function $(e,F,A,P,L){const u=L.KIT,K=L.MaterialControls??u?.material,D=L.SurfaceLook??u?.surface,O=t=>!!t.surfaces?.some(s=>s.settings?.materialControls);if(!K||!D)return{has:()=>!1,compose:(t,s,n,l,i)=>i};let y,U,V,m,d,I,q,T,Y,S,M,R,w,N,H,z,C=[],X,B;function b(t,s){if(t===void 0)return s;if(Array.isArray(t))return t;const n=typeof t=="string"?parseInt(t.slice(1),16):y.pal[t];return[n>>>16&255,n>>8&255,n&255].map(l=>l/255)}function Z(t){const{settings:s,light:n}=t,l=s.layers??{},i=["control-diffuse","control-reflection","control-specular","control-coating"],c=D.prepare({...s,layers:Object.fromEntries(i.map(p=>[p,l[p]]))},y.pal,n,y.surfaceEffects,{paletteRoles:y.paletteRoles}),h=p=>c.layers.find(_=>_.id===p),r=h(i[0]),a=h(i[1]),g=h(i[2]),v=h(i[3]);if(c.layers.some(p=>p.mask||p.drive||p.spatialMask))throw new Error("Native material-control slots do not accept masks or signal drives; add them as separate surface layers");return[...b(r?.color,[1,1,1]),r?.strength??0,...g?.roughness??[.45,.45],g?.strength??0,g?.rotation??0,...b(g?.color,[1,1,1]),g?.steps??s.steps??0,...b(a?.sky,[.6,.78,.97]),a?.strength??0,...b(a?.horizon,[.86,.91,.97]),a?.f0??.04,...b(a?.ground,[.21,.23,.28]),a?.power??5,...v?.roughness??[.12,.12],v?.strength??0,v?.rotation??0,...b(v?.color,[1,1,1]),v?.steps??s.steps??0,...n??[0,1,0],0]}function j(t,s){const n=s.materialRevision??t.materialRevision,l=y!==t||U!==t.data||V!==t.count||q?.length!==t.surfaces.length||m!==t.surfaceData||d!==t.surfaces||I!==n||q?.some((i,c)=>i!==t.surfaces[c].settings);if(l){y=t,U=t.data,V=t.count,m=t.surfaceData,d=t.surfaces,I=n,q=d.map(i=>i.settings),M=Math.ceil(t.count/512),T=new Float32Array((M+Math.ceil(d.length*9/1024))*4096),S=[],d.forEach((i,c)=>{i.settings?.materialControls&&T.set(Z(i),M*4096+c*36)});for(let i=0;i<t.count;i++)d[m?.[i*8]-1]?.settings?.materialControls&&S.push(i);R??=A.table(1024,31,P)}if(l||t.anim?.rig||s.changedRows?.length!==0){const i=t.anim?.rig,c=t.rest??t.anim?.base??t.data,h=new Map;for(const r of S){const a=r*8,g=m[a]-1,v=d[g].settings,p=[0,1,2].map(f=>(c[r*16+f]-(v.origin?.[f]??0))/(v.scale??1));let _=Array.from(m.subarray(a+1,a+4)),o=m[a+5]||m[a+6]||m[a+7]?Array.from(m.subarray(a+5,a+8)):v.direction??[1,0,0];const x={x:[1,0,0],y:[0,1,0],z:[0,0,1]};if(typeof o=="string")o=x[o]??x.x;else if(typeof o=="function")o=o(p,_);else if(o.type==="circular")o=u.V.cross(x[o.axis]??x.y,p);else if(o.type==="weave"){const f=x[o.along]??(Array.isArray(o.along)?o.along:x.x),E=x[o.across]??(Array.isArray(o.across)?o.across:x.y),G=o.scale??.2;o=Math.floor(u.V.dot(f,p)/G)+Math.floor(u.V.dot(E,p)/G)&1?f:E}else Array.isArray(o)||(o=x.x);if(!Array.isArray(o)||o.length!==3||!o.every(Number.isFinite))throw new TypeError("Material direction must produce finite XYZ");const k=i?.free?.[r]?0:i?.bid?.[r];if(k){let f=h.get(k);if(!f){const E=i.M.subarray(k*12,k*12+9);f={A:E,normal:Math.abs(u.M.det(E))>1e-8?u.M.tr(u.M.inv(E)):u.M.id()},h.set(k,f)}_=u.M.app(f.normal,_),o=u.M.app(f.A,o)}T.set([..._,g+1,...o,m[a+4]],a)}R.upload(T)}else R.bind()}function J(t,s,n,l,i){if(s.materialControls===!1||!t.count||!O(t))return i;if(!z&&!e.getExtension("EXT_color_buffer_float"))throw new Error("Native material controls require EXT_color_buffer_float");try{j(t,s)}catch(a){throw y=null,a}z??=F.program(Q,W),H??=F.allocate("VertexArray"),w??=F.texture(),N??=F.texture(),i||(A.textureUnit(21,N),e.texImage2D(e.TEXTURE_2D,0,e.RGBA32F,1,1,0,e.RGBA,e.FLOAT,new Float32Array([1,1,1,0])));const c=[512,Math.ceil(t.count/512)];(C[0]!==c[0]||C[1]!==c[1])&&(A.textureUnit(31,w),e.texImage2D(e.TEXTURE_2D,0,e.RGBA32F,...c,0,e.RGBA,e.FLOAT,null),C=c,R.bind());const h=Y??=F.allocate("Framebuffer");if(e.bindFramebuffer(e.FRAMEBUFFER,h),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,w,0),e.drawBuffers([e.COLOR_ATTACHMENT0]),e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE)throw new Error("Material finish framebuffer is incomplete");B!==t.surfaceLight&&(B=t.surfaceLight,X=B?D.prepareLightTrack(B):null);const r=s.materialLight??X?.(l);if(r&&(!Array.isArray(r)||r.length!==3||!r.every(Number.isFinite)||Math.hypot(...r)<1e-8))throw new TypeError("Material light needs a nonzero finite XYZ direction");return e.viewport(0,0,...C),e.disable(e.BLEND),e.disable(e.DEPTH_TEST),e.disable(e.SCISSOR_TEST),e.colorMask(!0,!0,!0,!0),e.bindVertexArray(H),e.useProgram(z.p),z.set({u_matData:31,u_matSource:0,u_matBones:4,u_matBase:21,u_matRows:M,u_matCount:t.count,u_matHasBase:i,u_matEye:n.eye,u_matView:[n.view[2],n.view[6],n.view[10]],u_matOrtho:n.ortho,u_matTime:l,u_matLight:r??[0,1,0],u_matLiveLight:!!r}),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),A.textureUnit(21,w),!0}return{has:O,compose:J}}export{$ as createMaterialControls};
