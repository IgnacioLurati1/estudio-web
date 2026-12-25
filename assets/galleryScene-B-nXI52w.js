import{C as e,S as t,_ as n,c as r,d,f,g,h,l,n as c,p,s as ee,t as i,w,x}from"./three.module-DrhdmSQY.js";var m=30,s=new t(1.6,1),o=.3,_=.028,v=(t,n=new e)=>n.set(t*2.7,Math.sin(t*1.7)*.2,-t*3.6),y=t=>{let n=String(t).match(/\d+(\.\d+)?/g)?.map(Number)??[15,27,45];return new e(n[0]/255,n[1]/255,n[2]/255)},te=`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,ne=`
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform vec2 uSize;
  uniform float uPad;
  uniform float uRadius;
  uniform float uAlpha;
  uniform float uDim;
  uniform float uRim;
  uniform vec3 uBase;
  uniform vec3 uShade;
  varying vec2 vUv;
  float box(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main() {
    vec2 full = uSize + 2.0 * uPad;
    vec2 p = (vUv - 0.5) * full;
    float d = box(p, uSize * 0.5, uRadius);
    float aa = max(fwidth(d), 1e-5);
    float inside = 1.0 - smoothstep(-aa, aa, d);
    float ds = box(p + vec2(0.0, uPad * 0.32), uSize * 0.5, uRadius);
    float shadow = (1.0 - smoothstep(-uPad * 0.25, uPad * 0.9, ds)) * 0.55 * (1.0 - uDim);
    vec2 uv = clamp(p / uSize + 0.5, 0.0, 1.0);
    vec3 col = mix(uBase, texture2D(uMap, uv).rgb, uHasMap);
    float edge = 1.0 - smoothstep(0.0, aa * 2.5, abs(d + aa * 1.5));
    col = mix(col, vec3(1.0), edge * (0.12 + 0.3 * uRim));
    col = mix(col, uShade, uDim);
    float a = inside + shadow * (1.0 - inside);
    gl_FragColor = vec4(col * inside * uAlpha, a * uAlpha);
  }
`,re=`
  uniform float uSize;
  varying float vFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    gl_PointSize = uSize * clamp(4.0 / dist, 0.5, 1.8);
    vFade = (1.0 - smoothstep(4.0, 15.0, dist)) * smoothstep(0.4, 1.6, dist);
  }
`,ie=`
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vFade;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = (1.0 - smoothstep(0.25, 0.5, r)) * vFade * uAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`,ae=e=>new Promise((t,n)=>{let r=new Image;try{new URL(e,location.href).origin!==location.origin&&(r.crossOrigin=`anonymous`)}catch{}r.decoding=`async`,r.onload=()=>t(r),r.onerror=n,r.src=e}),oe=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},b=(e,t,n,r=.001)=>{let d=e+(t-e)*n;return Math.abs(t-d)<r?t:d};function u({host:u,covers:S,shade:C,wake:se,onLost:a}){let T=!1,E=new w({antialias:!0,alpha:!0,powerPreference:`high-performance`});E.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)),E.setClearColor(0,0);let D=E.domElement;D.setAttribute(`aria-hidden`,`true`),u.appendChild(D);let O=e=>{e.preventDefault(),a?.()};D.addEventListener(`webglcontextlost`,O);let k=new g,A=new d(m,1,.1,60),j=S.length,M=y(C),ce=Math.min(8,E.capabilities.getMaxAnisotropy()),N=new x,P=new f(1,1),F=S.map((d,f)=>{let g=new t(s.x,s.x/(16/9)),h={uMap:{value:N},uHasMap:{value:0},uSize:{value:g},uPad:{value:o},uRadius:{value:_},uAlpha:{value:1},uDim:{value:0},uRim:{value:0},uBase:{value:new e(.09,.15,.23)},uShade:{value:M}},c=new n({uniforms:h,vertexShader:te,fragmentShader:ne,transparent:!0,depthWrite:!1,premultipliedAlpha:!0}),p=new l(P,c),i=v(f);p.position.copy(i),p.scale.set(g.x+2*o,g.y+2*o,1),k.add(p);let w={mesh:p,uniforms:h,size:g,home:i,texture:null,hasMap:0,ready:!1,hover:0};return d&&ae(d).then(e=>{if(T)return;let t=e.naturalWidth/e.naturalHeight||16/9;t>=s.x/s.y?g.set(s.x,s.x/t):g.set(s.y*t,s.y),p.scale.set(g.x+2*o,g.y+2*o,1);let n=new x(e);n.generateMipmaps=!0,n.minFilter=r,n.magFilter=ee,n.anisotropy=ce,n.needsUpdate=!0,w.texture=n,h.uMap.value=n,w.ready=!0,se?.()}).catch(()=>{}),w}),I=F.map(e=>e.mesh),L=new c;{let e=v(Math.max(0,j-1)),t=[];for(let n=-7;n<=e.x+9;n+=.42)t.push(n);let n=[];for(let t=6;t>=e.z-16;t-=.42)n.push(t);let r=new Float32Array(t.length*n.length*3),d=0;for(let e of n)for(let n of t)r[d++]=n,r[d++]=-.95,r[d++]=e;L.setAttribute(`position`,new i(r,3))}let R=new n({uniforms:{uSize:{value:2.4*E.getPixelRatio()},uColor:{value:y(`rgb(142, 193, 238)`)},uAlpha:{value:.5}},vertexShader:re,fragmentShader:ie,transparent:!0,depthWrite:!1,premultipliedAlpha:!0}),z=new p(L,R);z.frustumCulled=!1,z.renderOrder=-1,k.add(z);let B=-1,V=0,H=0,U=1,W=1,G=4,K=0,q=0,le=({width:e,height:t,frame:n})=>{if(!e||!t)return;U=e,W=t,E.setSize(e,t,!1),A.aspect=e/t,A.updateProjectionMatrix();let r=Math.min(n.w/s.x,n.h/s.y)*.92;G=t/(2*Math.tan(m*Math.PI/360)*r),K=(n.x+n.w/2-e/2)/r,q=(n.y+n.h/2-t/2)/r,B=-1},J=new e,Y=new e,X=new e,Z=new e,ue=(e,t,n=1/60)=>{let r=1-Math.exp(-n*10),d=j>1?Math.min(j-2,Math.floor(e)):0,f=j>1?e-d:0;v(d,J),v(Math.min(j-1,d+1),Y),X.lerpVectors(J,Y,f);let g=Math.sin(Math.PI*f);Z.set(X.x-K,X.y+q,X.z),A.position.set(Z.x+t.x*.16,Z.y+g*.22-t.y*.08,Z.z+G+g*.9),A.lookAt(Z),A.rotateY(-.13*g);let h=!1;return F.forEach((t,n)=>{let d=e-n,f=Math.min(1,Math.abs(d));t.mesh.rotation.y=.42*f*Math.sign(d),t.hover=b(t.hover,t.target??0,r),t.hasMap=t.ready?b(t.hasMap,1,r*.8):0,(t.ready&&t.hasMap<1||t.hover!==(t.target??0))&&(h=!0),t.mesh.position.set(t.home.x,t.home.y,t.home.z+t.hover*.07);let g=t.uniforms;g.uHasMap.value=t.hasMap,g.uRim.value=t.hover,g.uDim.value=Math.min(.72,Math.abs(d)*.5)*(1-t.hover*.5);let l=d>0?1-oe(.15,.7,d):1;g.uAlpha.value=l*(1-Math.min(1,Math.max(0,Math.abs(d)-2.6))),t.mesh.visible=g.uAlpha.value>.001}),(h||e!==B||t.x!==V||t.y!==H)&&(E.render(k,A),B=e,V=t.x,H=t.y),h},Q=new h,$=new t;return{resize:le,render:ue,hit:(e,t)=>{$.set(e/U*2-1,1-t/W*2),Q.setFromCamera($,A);for(let e of Q.intersectObjects(I,!1)){let t=F[I.indexOf(e.object)];if(!t||t.uniforms.uAlpha.value<.5||!e.uv)continue;let n=(e.uv.x-.5)*(t.size.x+2*o),r=(e.uv.y-.5)*(t.size.y+2*o);if(Math.abs(n)<=t.size.x/2&&Math.abs(r)<=t.size.y/2)return F.indexOf(t)}return-1},setHover:e=>F.forEach((t,n)=>t.target=+(n===e)),setShade:e=>{M.copy(y(e)),B=-1},dispose:()=>{T=!0,D.removeEventListener(`webglcontextlost`,O);for(let e of F)e.mesh.material.dispose(),e.texture?.dispose();N.dispose(),P.dispose(),L.dispose(),R.dispose(),E.dispose(),E.forceContextLoss?.(),D.remove()}}}export{u as createGalleryScene};