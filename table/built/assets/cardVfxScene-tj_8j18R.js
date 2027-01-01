import{M as L,P as tt,S as G,V as j,a as D,D as te,b as Pa,c as $,Q as ut,O as Wt,Z as Oa,A as Ia,C as Da,I as za,d as kt,G as Ot,B as dt,F as K,e as Be,f as ht,g as lt,W as Ba,h as Ga,i as Ua,T as Wa,j as Na}from"./three.module-s2Ty19Uo.js";import{hp as Ha,aR as Ka,cB as Va}from"./index-PwA87BT0.js";import{C as _t,D as $a,l as Ge,b as ja,a as Za,c as qa,d as Xa,I as ne,s as Ya,e as ce,r as Qa,f as Ja,B as ts,g as es,F as as,S as Vt,L as le,h as ss,i as ue,j as os,k as rs,m as is,u as ns}from"./GamePage-DqqPI2jg.js";import{R as It,V as Dt,B as Ct,a as Ue,S as zt,C as gt}from"./glslChunks-BPS8m5j-.js";import"./p2p-adapter-BrCbWJqe.js";import"./connection-Bo3JHcIR.js";import"./deckCatalog-U1rM325G.js";const cs=440,Mt=420,ls=150,us=.6,ds=.5,de=.5,he=300,fe=.002,hs=400,fs=4e3,vs=100,ps=150,ms=150,gs=2,ws=.05,xs=170,Ms=.65,ys=$.degToRad(14),Ss=$.degToRad(9),As=.16,bs=90,Ft=.046,Cs=.028,ks=.72,Rt=.36,We=.12,Ne=.72,Rs={Stack:{curve:"panel",durationMs:cs},Battlefield:{curve:"land",durationMs:Mt},Graveyard:{curve:"panel",durationMs:Mt},Hand:{curve:"panel",durationMs:$a},Library:{curve:"panel",durationMs:Mt},Exile:{curve:"panel",durationMs:Mt},Command:{curve:"panel",durationMs:Mt}},Ts=new j(1,0,0),$t=new j(0,1,0),He=new j(0,0,1),St=s=>Math.min(Math.max(s,0),1),Et=(s,t,e)=>{const a=St((e-s)/(t-s));return a*a*(3-2*a)},_s=s=>s<.5?4*s*s*s:1-(-2*s+2)**3/2,Ke=s=>1-(1-s)**3,Es=s=>1-(1-s)**2,At=(s,t,e)=>s+(t-s)*e;function Ve(s,t){switch(s){case"none":return 0;case"toFront":return t?0:Math.PI;case"toBack":return t?Math.PI:0}}function jt(s){return s.w/s.h>_t?{...s,w:s.h*_t}:{...s,h:s.w/_t}}function Fs(s,t,e=!0){return{...e?jt(s):s,z:0,bump:0,flip:Ve(t,!1)}}function Nt(s,t,e,a,o){const n=a.x-e.x,r=a.y-e.y,i=Math.hypot(n,r)||1;let c=-r/i,u=n/i;u>0&&(c=-c,u=-u);const l=Math.min(i*As,bs),f=(e.x+a.x)/2+c*l,h=(e.y+a.y)/2+u*l,p=N=>{const X=1-N;return[X*X*e.x+2*X*N*f+N*N*a.x,X*X*e.y+2*X*N*h+N*N*a.y]},v=xs*(s==="land"?1:Ms)*Math.min(1,.35+i/500);let x,g;switch(s){case"land":x=Ke(Math.min(t/ks,1)),g=t<Rt?v*Es(t/Rt):v*(1-((t-Rt)/(1-Rt))**2);break;case"panel":x=_s(t),g=v*Math.sin(Math.PI*t);break}const[m,M]=p(x),[y,R]=p(Math.min(x+.01,1)),A=g+e.z*(1-x),C=e.bump*(1-t)+(1-e.bump)*Math.sin(Math.PI*t),k=At(e.flip,o,Et(We,Ne,t)),E=At(e.angleDeg,a.angleDeg,x),_=new ut().setFromAxisAngle(He,-$.degToRad(E)),b=new ut().setFromAxisAngle(Ts,ys*C),w=new ut().setFromAxisAngle($t,k),S=y-m,T=-(R-M),z=Math.hypot(S,T),W=z>1e-4?new j(-T/z,S/z,0):$t,q=new ut().setFromAxisAngle(W,Ss*C).multiply(_).multiply(b).multiply(w);return{x:m,y:M,z:A,w:At(e.w,a.w,x),h:At(e.h,a.h,x),angleDeg:E,bump:C,flip:k,quaternion:q,planar:_}}const Ls=`
  varying vec2 vUv; varying vec3 vN;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`,Ps=`
  uniform sampler2D uFront, uBack; uniform vec2 uSize; uniform float uRadius, uAlpha, uWash, uWashTime;
  uniform vec3 uWashTint;
  uniform float uDrain;
  uniform vec2 uFrontCrop, uBackCrop, uFrontCenter;
  varying vec2 vUv; varying vec3 vN;
  ${It}
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    float edge = clamp(0.5 - roundedBox(p, uSize * 0.5, uRadius), 0.0, 1.0);
    if (edge <= 0.0) discard;
    vec2 c = vUv - 0.5;
    float d = length(c);
    vec2 uv = vUv + c / max(d, 0.001) * sin(d * 70.0 - uWashTime * 16.0) * 0.004 * uWash * (1.0 - uWash) * 4.0;
    vec3 n = gl_FrontFacing ? vN : -vN;
    vec2 frontUv = (uv - 0.5) * uFrontCrop + uFrontCenter;
    vec2 backUv = (vec2(1.0 - uv.x, uv.y) - 0.5) * uBackCrop + 0.5;
    vec3 col = gl_FrontFacing ? texture2D(uFront, frontUv).rgb : texture2D(uBack, backUv).rgb;
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, mix(vec3(luma), uWashTint, 0.55) * 0.5 + uWashTint * 0.45, uWash * 0.8);
    col = mix(col, vec3(luma * 0.8), uDrain);
    vec3 L = normalize(vec3(-0.35, 0.55, 0.76));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float shade = 1.0 + 0.55 * (dot(n, L) - L.z);
    float spec = max(pow(max(dot(n, H), 0.0), 40.0) - pow(H.z, 40.0), 0.0) * 0.45;
    gl_FragColor = vec4(col * clamp(shade, 0.35, 1.4) + spec, edge * uAlpha);
    #include <colorspace_fragment>
  }`,Os=`
  uniform vec2 uSize; uniform float uRadius, uBlur, uAlpha;
  varying vec2 vUv;
  ${It}
  void main() {
    vec2 p = (vUv - 0.5) * (uSize + 2.0 * uBlur);
    float d = roundedBox(p, uSize * 0.5, uRadius);
    gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha * (1.0 - smoothstep(-uBlur, uBlur, d)));
  }`,Is=`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,$e=new tt(1,1),je=new D(.5,.5);function Zt(s,t,e){const a=new L($e,new G({vertexShader:Ls,fragmentShader:Ps,transparent:!0,side:te,uniforms:{uFront:{value:s},uBack:{value:t},uFrontCrop:{value:s.repeat},uFrontCenter:{value:je},uBackCrop:{value:t.repeat},uSize:{value:new D(1,1)},uRadius:{value:Ft},uAlpha:{value:e},uWash:{value:0},uWashTime:{value:0},uDrain:{value:0},uWashTint:{value:new j}}}));return a.renderOrder=2,a.frustumCulled=!1,a}function Ze(){const s=new L($e,new G({vertexShader:Is,fragmentShader:Os,transparent:!0,depthWrite:!1,depthTest:!1,uniforms:{uSize:{value:new D},uRadius:{value:Ft},uBlur:{value:2},uAlpha:{value:0}}}));return s.renderOrder=0,s.frustumCulled=!1,s}function Ds(){const s=new Pa(new Uint8Array([0,0,0,255]),1,1);return s.needsUpdate=!0,s}const zs={warmUp(s){const t=s.backTexture??s.placeholderTexture,e=Zt(t,t,0);e.name="card-flight-warmup";const a=Ze();return a.name="card-shadow-warmup",[e,a]}},Bs={water:[.72,.85,.94],pale:[.88,.88,.86]},Gs=s=>s.kind==="hold"?"hold":s.el??"remembered";class Us{constructor(t,e){this.host=t,this.params=e,this.objectId=e.objectId,this.profile=Rs[e.route.to],this.targetFlip=Ve(e.flip,!0),this.state=e.from,this.holdPose={...e.from,y:e.from.y-e.from.h*ds},this.startBack=e.startBack,this.endBack=e.endBack;const a=this.startBack?.image.texture??e.back??t.placeholderTexture;this.card=Zt(e.front??a,a,1),this.card.name="card-flight",e.wash&&this.card.material.uniforms.uWashTint.value.set(...Bs[e.wash.look]),t.scene.add(this.card),e.tier==="full"?(this.shadow=Ze(),this.shadow.name="card-shadow",t.scene.add(this.shadow)):this.shadow=null,e.rest&&this.restOn(e.rest,a)}objectId;card;rest=null;restPose=null;shadow;profile;targetFlip;holdPose;state;phase={kind:"flying"};flightStartMs=null;boardStartMs;landing=null;touchedDown=!1;drainStartMs=null;leg=null;reachedMidpoint=!1;startBack;endBack;absentAfterCommit=0;arrivedMs=null;previousAim=null;drawApproach=null;drawLastMs=null;drawRetarget=null;previousDrawTarget=null;handedOff=!1;boardReleased=!1;cropped=!1;firstFrameDrawn=!1;restOn({pose:t,surface:e,radius:a},o){const n=Zt(e,o,1);n.name="card-flight-rest",n.position.set(t.x,-t.y,0),n.rotation.z=-$.degToRad(t.angleDeg),n.scale.set(t.w,t.h,1),n.material.uniforms.uSize.value.set(t.w,t.h),n.material.uniforms.uRadius.value=a,this.host.scene.add(n),this.rest=n,this.restPose=t,this.card.visible=!1}leaveRest(){const{rest:t}=this;t&&(this.host.scene.remove(t),t.material.dispose(),this.params.rest?.surface.dispose(),this.rest=null,this.restPose=null,this.card.visible=!0)}currentState(){return this.state}shownBack(){const t=this.reachedMidpoint?this.endBack:this.startBack;return t?.image.texture&&this.card.material.uniforms.uBack.value===t.image.texture?t:void 0}updateBack(){const e=(this.reachedMidpoint?this.endBack:this.startBack)?.image.texture??this.params.back??this.host.placeholderTexture,a=this.card.material.uniforms;a.uBack.value=e,a.uBackCrop.value=e.repeat,this.params.front||(a.uFront.value=e,a.uFrontCrop.value=e.repeat),this.rest&&(this.rest.material.uniforms.uBack.value=e,this.rest.material.uniforms.uBackCrop.value=e.repeat)}isReleased(){if(this.params.board?.signal.aborted)return!0;switch(this.phase.kind){case"flying":case"settling":return!1;case"fading":case"revealing":return!0}}contextLost(){const t=this.params.board;!t||this.handedOff||t.signal.aborted||this.phase.kind!=="flying"||(this.handedOff=!0,this.params.onContextLost?.())}update(t){if(this.params.board?.signal.aborted||this.params.draw?.cancelled()||this.params.cancelled?.())return!1;this.params.front&&this.params.draw?.faceWithdrawn?.()&&(this.params.front.dispose(),this.params.front=null),this.flightStartMs??=this.params.board?.timing?.leaveAtMs??t+this.params.delayMs;const{drain:e}=this.params;if(e){this.drainStartMs??=t+e.delayMs;const o=St((t-this.drainStartMs)/e.durationMs);this.card.material.uniforms.uDrain.value=o,this.rest&&(this.rest.material.uniforms.uDrain.value=o)}this.applyWash(t),this.updateBack();const{pace:a}=this.params;switch(this.phase.kind){case"revealing":return this.reveal(t,this.phase);case"fading":{const o=this.phase.durationMs>0?1-(t-this.phase.startMs)/this.phase.durationMs:0;return o<=0?!1:(this.draw(this.phase.frame,1,o),!0)}case"settling":{const o=Math.min((t-this.phase.startMs)/(ls*a),1);return this.draw(this.phase.frame,1-Cs*Math.sin(Math.PI*o),1),o>=1&&this.release("land",{kind:"revealing",sinceMs:t,then:"dispose",baseOpacity:null}),!0}case"flying":{const o=this.startBack?.image.loading||this.endBack?.image.loading;if(t>=this.flightStartMs&&(!o||t>=this.flightStartMs+vs))return this.leaveRest(),this.params.board?this.flyBoard(t,this.params.board.mode):this.fly(t,this.flightStartMs);if(this.rest&&this.restPose&&e){const n=this.restPose,r=this.liftAt(t),i=1+e.grow*r;this.rest.position.y=-n.y+e.risePx*r,this.rest.scale.set(n.w*i,n.h*i,1),this.rest.material.uniforms.uSize.value.set(n.w*i,n.h*i)}else if(!this.rest){const n=Nt(this.profile.curve,0,this.state,this.state,this.state.flip);this.draw(this.lifted(n,t,0),1,1)}return!0}}}flyBoard(t,e){const{from:a,pace:o,board:n}=this.params,r=this.host.canvasOrigin(),i=this.params.aim(r);if(i.kind==="hold")return!1;this.boardStartMs===void 0&&(this.boardStartMs=t,e==="resolve-permanent"&&(this.landing=Ge(this.objectId))),this.params.board?.timing&&(this.params.board.timing.startedAtMs??=this.boardStartMs);const c=t-this.boardStartMs,u=Ja(e)*o,l=e==="resolve-permanent"?ts*o:0,{t:f,x:h,y:p,w:v,h:x,angleDeg:g,scaleX:m,scaleY:M,alpha:y}=ja(e,a,i.pose,c,u,l,this.landing);!this.reachedMidpoint&&f>=.5&&(this.reachedMidpoint=!0,this.updateBack());const R=new ut().setFromAxisAngle(He,-$.degToRad(g)),A=At(a.flip,this.targetFlip,Et(We,Ne,f)),C={x:h,y:p,w:v,h:x,z:0,bump:0,flip:A,angleDeg:g,planar:R,quaternion:R.clone().multiply(new ut().setFromAxisAngle($t,A))};if(this.state=C,this.landing&&!this.touchedDown&&c>=u&&(this.touchedDown=!0,this.params.onTouchdown?.(this.landing)),c>=u+l)return this.release("land",{kind:"fading",startMs:t,durationMs:0,frame:C}),!1;let k;if(n?.artAim&&this.targetFlip===0&&A===0){const E=es(f),_=this.params.front?.image,b=E>0?n.artAim(_ instanceof HTMLImageElement?_:null):null;if(b){const w={...i.pose,x:i.pose.x+r.left,y:i.pose.y+r.top};k=Za(C,w,b,E)}}return this.draw(C,m,y,M,k),!0}applyWash(t){const{wash:e}=this.params;if(!e)return;const a=this.card.material.uniforms;a.uWash.value=qa(t,e),a.uWashTime.value=t/1e3}liftAt(t){const{drain:e}=this.params;return!e||this.drainStartMs===null?0:Math.sin(St((t-this.drainStartMs)/e.riseMs)*Math.PI/2)}lifted(t,e,a){const{drain:o}=this.params;if(!o)return t;const n=this.liftAt(e)*(1-a),r=1+o.grow*n;return{...t,y:t.y-o.risePx*n,w:t.w*r,h:t.h*r}}fly(t,e){const{pace:a,draw:o}=this.params,n=this.params.aim(this.host.canvasOrigin()),r=Gs(n),i=n.kind==="hold"?this.holdPose:o?n.pose:jt(n.pose),c=this.profile.durationMs,u=this.params.committed();if(!this.leg)this.leg={start:this.state,startMs:t,durationMs:(o?Xa(c):c)*a,aimKey:r},o&&(this.drawApproach={...ne},this.drawLastMs=t);else if(r!==this.leg.aimKey)if(o){const g=this.previousDrawTarget??i;this.drawRetarget={delta:{x:g.x-i.x,y:g.y-i.y,w:g.w-i.w,h:g.h-i.h,angleDeg:g.angleDeg-i.angleDeg},sinceMs:t},this.leg.aimKey=r}else{const g=(t-e)/a,m=Math.max(us*c,c-g)*a;this.leg={start:this.state,startMs:t,durationMs:m,aimKey:r}}let l;if(o){const g=Math.max(0,t-(this.drawLastMs??t));this.drawLastMs=t,this.drawApproach=Ya(this.drawApproach??{...ne},g,this.leg.durationMs,u),l=this.drawApproach.progress}else l=St((t-this.leg.startMs)/this.leg.durationMs);!this.reachedMidpoint&&l>=.5&&(this.reachedMidpoint=!0,this.updateBack());let f=i;if(o&&(this.previousDrawTarget=i,this.drawRetarget)){const g=t-this.drawRetarget.sinceMs;if(g>=ce)this.drawRetarget=null;else{const m=1-Ke(St(g/ce)),{delta:M}=this.drawRetarget;f={x:i.x+M.x*m,y:i.y+M.y*m,w:i.w+M.w*m,h:i.h+M.h*m,angleDeg:i.angleDeg+M.angleDeg*m}}}const h=this.lifted(Nt(this.profile.curve,l,this.leg.start,f,this.targetFlip),t,l);this.state=h,this.draw(h,1,1);const p=this.previousAim;if(this.previousAim=n.kind==="hold"?null:{key:r,pose:n.pose,opacity:n.kind==="own"?n.opacity:null},this.params.drain&&l>=1)return this.release(n.kind==="hold"?"abandon":"land",{kind:"fading",startMs:t,durationMs:0,frame:h}),!0;if(this.absentAfterCommit=!this.params.drain&&u&&n.kind!=="own"?this.absentAfterCommit+1:0,this.absentAfterCommit>=gs||!o&&t-e>=fs*a)return this.release("abandon",{kind:"fading",startMs:t,durationMs:ps*a,frame:h}),!0;if(l<1||n.kind!=="own"||o&&this.drawRetarget!==null)return this.arrivedMs=null,!0;this.arrivedMs??=t;const v=(o?he+as:he)*a;return(p?.key===r&&p.opacity!==null&&Ws(p.pose,n.pose)<de&&(!o||Math.abs(p.pose.angleDeg-n.pose.angleDeg)<de)&&Math.abs(p.opacity-n.opacity)<fe&&(!o||n.settled!==!1)||t-this.arrivedMs>=v)&&this.land(t,n.pose,h),!0}land(t,e,a){if(this.params.draw){this.flightStartMs!==null&&Qa((t-this.flightStartMs)/this.params.pace),this.release("land",{kind:"revealing",sinceMs:t,then:"dispose",baseOpacity:null});return}if(!(Math.abs(e.w/e.h-_t)<=ws)){this.release("land",{kind:"revealing",sinceMs:t,then:"crossfade",baseOpacity:null});return}switch(this.profile.curve){case"land":this.phase={kind:"settling",startMs:t,frame:a};return;case"panel":this.release("land",{kind:"revealing",sinceMs:t,then:"dispose",baseOpacity:null});return}}reveal(t,e){const a=this.params.aim(this.host.canvasOrigin());if(a.kind!=="own")return!1;const o=Nt(this.profile.curve,1,this.state,this.params.draw?a.pose:jt(a.pose),this.targetFlip);if(this.state=o,this.draw(o,1,1),this.params.draw)return!1;const n=e.baseOpacity??a.opacity;if(this.phase={...e,baseOpacity:n},!(a.faceImagesSettled||a.opacity<n-fe||t-e.sinceMs>=hs))return!0;switch(e.then){case"dispose":return!1;case"crossfade":return this.phase={kind:"fading",startMs:t,durationMs:ms*this.params.pace,frame:o},!0}}release(t,e){this.phase=e,t==="land"&&this.params.board&&(this.boardReleased=!0),this.params.onRelease(t)}draw(t,e,a,o=e,n){const{card:r,shadow:i}=this;r.position.set(t.x,-t.y,t.z),r.quaternion.copy(t.quaternion),r.scale.set(t.w*e,t.h*o,1);const c=r.material.uniforms;if(c.uSize.value.set(t.w,t.h),c.uRadius.value=t.w*Ft,c.uAlpha.value=a,n){const{box:f,uv:h}=n,p=(f.x+f.w/2-t.w/2)*e,v=(f.y+f.h/2-t.h/2)*o,x=$.degToRad(t.angleDeg);r.position.x+=p*Math.cos(x)-v*Math.sin(x),r.position.y-=p*Math.sin(x)+v*Math.cos(x),r.scale.set(f.w*e,f.h*o,1),c.uSize.value.set(f.w,f.h),c.uRadius.value*=Math.min(f.w/t.w,f.h/t.h)*(1-n.amount),this.cropped||(c.uFrontCrop.value=new D,c.uFrontCenter.value=new D,this.cropped=!0),c.uFrontCrop.value.set(h.w,h.h),c.uFrontCenter.value.set(h.x+h.w/2,1-h.y-h.h/2)}else this.cropped&&(c.uFrontCrop.value=c.uFront.value.repeat,c.uFrontCenter.value=je,this.cropped=!1);if(!this.firstFrameDrawn&&this.params.board&&(this.firstFrameDrawn=!0,this.params.board.onFirstFrame?.()),!i)return;const u=2+t.z*.09;i.position.set(t.x+t.z*.3,-t.y-t.z*.42,0),i.quaternion.copy(t.planar),i.scale.set(t.w+u*2,t.h+u*2,1);const l=i.material.uniforms;l.uSize.value.set(t.w,t.h),l.uRadius.value=t.w*Ft,l.uBlur.value=u,l.uAlpha.value=a*.5*Et(1,18,t.z)*(1-Et(160,520,t.z))}dispose(t=!1){this.leaveRest(),this.host.scene.remove(this.card),this.card.material.dispose(),this.params.front?.dispose(),this.shadow&&(this.host.scene.remove(this.shadow),this.shadow.material.dispose()),this.params.draw?.dispose(t),this.params.board&&!this.handedOff&&!this.boardReleased&&this.params.board.complete()}}function Ws(s,t){return Math.max(Math.hypot(s.x-t.x,s.y-t.y),Math.abs(s.w-t.w),Math.abs(s.h-t.h))}function Ns(s,t){return new Us(s,t)}const ft={full:1,reduced:.5},ot={transparent:!0,depthWrite:!1,depthTest:!1,blending:Da,blendEquation:Ia,blendSrc:Wt,blendDst:Wt,blendSrcAlpha:Oa,blendDstAlpha:Wt},wt={transparent:!0,depthWrite:!1,depthTest:!1},d=(s,t)=>s+Math.random()*(t-s),V=s=>$.clamp(s,0,1),B=(s,t)=>Math.round(s*t),et=`
  ${Dt}
  float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1 + 3.7) * 0.3 + vnoise(p * 4.3 + 9.1) * 0.15; }`,Hs={fire:0,lightning:1,life:2},Bt=`
  uniform float uPalette;
  vec3 ramp(float h) {
    h = clamp(h, 0.0, 1.0);
    if (uPalette > 1.5) {
      vec3 g = mix(vec3(0.32, 0.2, 0.05), vec3(1.0, 0.8, 0.42), smoothstep(0.0, 0.5, h));
      return mix(g, vec3(1.0, 0.98, 0.9), smoothstep(0.55, 1.0, h));
    }
    if (uPalette > 0.5) {
      vec3 e = mix(vec3(0.08, 0.1, 0.35), vec3(0.35, 0.55, 1.0), smoothstep(0.0, 0.5, h));
      return mix(e, vec3(0.92, 0.96, 1.0), smoothstep(0.55, 1.0, h));
    }
    vec3 c = mix(vec3(0.3, 0.03, 0.01), vec3(1.0, 0.32, 0.04), smoothstep(0.0, 0.45, h));
    c = mix(c, vec3(1.0, 0.72, 0.28), smoothstep(0.4, 0.75, h));
    return mix(c, vec3(1.0, 0.96, 0.84), smoothstep(0.78, 1.0, h));
  }`,Ks=`
  attribute vec3 aPos; attribute vec3 aVel; attribute vec4 aTime; attribute vec4 aLook;
  uniform float uTime, uAccZ;
  varying vec2 vUv; varying float vA, vHeat, vSeed;
  #ifdef FROM_KEY
  ${et}
  ${Ct}
  uniform float uBurnStart, uBurnS;
  #endif
  void main() {
    float spawn = aTime.x;
    #ifdef FROM_KEY
    spawn += uBurnStart + (burnKey(vec2(aPos.x, -aPos.y)) + 0.08) / ${Ue.toFixed(2)} * uBurnS;
    #endif
    float age = uTime - spawn;
    float a = age / aTime.y;
    if (age < 0.0 || a >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    float drag = aTime.z;
    vec3 p = aPos + aVel * (1.0 - exp(-drag * age)) / drag;
    p.z += 0.5 * uAccZ * age * age;
    #if defined(SPARK) || defined(DROP) || defined(ICE)
    // Sparks and drops fall to the table and stay on it.
    p.z = max(p.z, 0.0);
    #endif
    #ifdef SPARK
    vec3 v = aVel * exp(-drag * age) + vec3(0.0, 0.0, uAccZ * age);
    vec2 dir = length(v.xy) > 0.001 ? normalize(v.xy) : vec2(1.0, 0.0);
    float len = max(length(v.xy) * aLook.w, aLook.x);
    vec3 local = p + vec3(dir * (position.x - 0.5) * len + vec2(-dir.y, dir.x) * position.y * aLook.x, 0.0);
    #else
    float s = mix(aLook.x, aLook.y, 1.0 - (1.0 - a) * (1.0 - a));
    #ifdef DROP
    // A drop does not turn: its highlight stays on the side facing the light.
    vec3 local = p + vec3(position.xy * s, 0.0);
    #else
    float ang = aTime.w * 6.2831 + age * (aTime.w - 0.5) * 3.0;
    vec3 local = p + vec3(mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * position.xy * s, 0.0);
    #endif
    #endif
    vUv = position.xy + 0.5; vA = a; vHeat = aLook.z; vSeed = aTime.w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.0);
  }`,Vs=`
  uniform float uGain, uCool, uTime; uniform vec3 uTint;
  varying vec2 vUv; varying float vA, vHeat, vSeed;
  ${et}
  ${Bt}
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    #if defined(SPARK)
    float across = 1.0 - smoothstep(0.1, 1.0, abs(q.y));
    float along = smoothstep(0.0, 1.0, vUv.x);
    gl_FragColor = vec4(ramp(vHeat * (1.0 - 0.6 * vA)) * across * along * (1.0 - vA * vA) * uGain, 0.0);
    #elif defined(SMOKE)
    float r = length(q) + (vnoise(q * 2.2 + vSeed * 37.0) - 0.5) * 0.5;
    float fade = smoothstep(0.0, 0.2, vA) * (1.0 - smoothstep(0.4, 1.0, vA));
    gl_FragColor = vec4(uTint, (1.0 - smoothstep(0.3, 1.0, r)) * fade * uGain);
    #elif defined(ICE)
    float edge = abs(q.x) * 1.7 + abs(q.y);
    if (edge > 1.0) discard;
    float facet = step(0.0, q.x + q.y * 0.25);
    vec3 col = mix(uTint * 0.65, vec3(0.92, 0.99, 1.0), facet);
    col = mix(col, vec3(1.0), smoothstep(0.82, 0.98, edge));
    gl_FragColor = vec4(col, (1.0 - smoothstep(0.4, 1.0, vA)) * uGain);
    #elif defined(DROP)
    // A bead of water: a clear body, a rim darkened where it bends the light,
    // and the highlight of the light above. It thins out as it spreads.
    float r = length(q);
    if (r >= 1.0) discard;
    float fade = smoothstep(0.0, 0.05, vA) * (1.0 - smoothstep(0.5, 1.0, vA));
    float rim = smoothstep(0.6, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r));
    float glint = 1.0 - smoothstep(0.05, 0.3, length(q - vec2(-0.3, 0.35)));
    vec3 col = mix(mix(uTint, uTint * 0.4, rim), vec3(1.0), glint);
    gl_FragColor = vec4(col, (0.22 + 0.5 * rim + 0.75 * glint) * fade * uGain);
    #else
    float r = length(q) + (vnoise(q * 2.4 + vSeed * 37.0 + vA * 2.5) - 0.5) * 0.7;
    float shape = pow(max(1.0 - r, 0.0), 1.5);
    float fade = smoothstep(0.0, 0.1, vA) * (1.0 - vA);
    #ifdef EMBER
    shape = 1.0 - smoothstep(0.2, 1.0, length(q));
    fade *= 0.65 + 0.35 * sin(uTime * 40.0 + vSeed * 60.0);
    #endif
    gl_FragColor = vec4(ramp(vHeat * exp(-vA * uCool)) * shape * fade * uGain, 0.0);
    #endif
  }`;function O(s,t,e,{accZ:a,gain:o,cool:n=1.6,palette:r="fire",tint:i=[.09,.075,.065],order:c,key:u}){const l=s.length,f=new tt(1,1),h=new za;h.setIndex(f.index),h.setAttribute("position",f.getAttribute("position"));const p=new Float32Array(l*3),v=new Float32Array(l*3),x=new Float32Array(l*4),g=new Float32Array(l*4);s.forEach((M,y)=>{p.set(M.pos,y*3),v.set(M.vel,y*3),x.set([M.spawn,M.life,Math.max(M.drag,.1),Math.random()],y*4),g.set([M.s0,M.s1??M.s0,M.heat??1,M.stretch??0],y*4)}),h.setAttribute("aPos",new kt(p,3)),h.setAttribute("aVel",new kt(v,3)),h.setAttribute("aTime",new kt(x,4)),h.setAttribute("aLook",new kt(g,4)),h.instanceCount=l;const m=new L(h,new G({vertexShader:Ks,fragmentShader:Vs,defines:{[t]:"",...u?{FROM_KEY:""}:{}},uniforms:{uTime:e,uAccZ:{value:a},uGain:{value:o},uCool:{value:n},uPalette:{value:Hs[r]},uTint:{value:new j(...i)},...u},...t==="SMOKE"||t==="DROP"||t==="ICE"?wt:ot}));return m.frustumCulled=!1,m.renderOrder=c,m}const $s=`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,js=`
  uniform vec3 uColor; uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    float r = length(vUv * 2.0 - 1.0);
    #if defined(RING)
    float a = exp(-pow((r - 0.82) / 0.05, 2.0)) * (1.0 - smoothstep(0.95, 1.0, r));
    gl_FragColor = vec4(uColor * a * uIntensity, 0.0);
    #elif defined(SHADOW)
    gl_FragColor = vec4(0.0, 0.0, 0.0, exp(-r * r * 4.5) * (1.0 - smoothstep(0.9, 1.0, r)) * uIntensity);
    #elif defined(RIPPLE)
    // The swell's slope across the ring, turned toward or away from the light
    // above the table's top left: the cards' own light.
    float d = (r - 0.8) / 0.08;
    vec2 outward = r > 0.0 ? (vUv * 2.0 - 1.0) / r : vec2(0.0);
    float lit = 1.7 * d * exp(-d * d) * (0.3 + 0.7 * dot(outward, normalize(vec2(-0.55, 0.83))));
    float a = clamp(abs(lit), 0.0, 1.0) * (1.0 - smoothstep(0.95, 1.0, r)) * uIntensity;
    gl_FragColor = vec4(lit > 0.0 ? uColor : vec3(0.0), a);
    #else
    float a = (exp(-r * r * 6.0) + 0.6 * exp(-r * 14.0)) * (1.0 - smoothstep(0.8, 1.0, r));
    gl_FragColor = vec4(uColor * a * uIntensity, 0.0);
    #endif
  }`;function I(s,t,e,a){const o=new L(s,new G({vertexShader:$s,fragmentShader:js,defines:t==="GLOW"?{}:{[t]:""},uniforms:{uColor:{value:new j(...e)},uIntensity:{value:0}},...t==="SHADOW"||t==="RIPPLE"?wt:ot}));return o.renderOrder=a,o.frustumCulled=!1,o.visible=!1,o}function U(s,t,e,a,o,n){s.visible=n>.002,s.visible&&(s.position.set(t,e,a),s.scale.setScalar(o),s.material.uniforms.uIntensity.value=n)}const Zs=.1;class ee{constructor(t,e,a){this.startMs=t,this.pace=e,this.contact=a}reached=!1;frameMs=null;frameS=0;at(t){if(t===this.frameMs)return this.frameS;this.startMs??=t;let e=(t-this.startMs)/1e3/this.pace;const{contact:a}=this;return!this.reached&&a&&e>a.atS+Zs&&a.redrawWhenLate?.()&&(e=a.atS,this.startMs=t-e*1e3*this.pace),a&&e>=a.atS&&(this.reached=!0),this.frameMs=t,this.frameS=e,e}}class xt{constructor(t,e,a,o){this.host=t,this.timing=a,this.group.name=e,this.timeline=a.timeline??new ee(a.startMs,a.pace,a.impact),this.frame=o({group:this.group,unit:this.unit,clock:this.clock}),t.scene.add(this.group)}group=new Ot;unit=new tt(1,1);clock={value:0};frame;timeline;landed=!1;update(t){const e=this.timeline.at(t);return this.clock.value=e,this.frame(e),this.timing.impact&&e>=this.timing.impact.atS&&this.land(),e<this.timing.endS}land(){this.landed||!this.timing.impact||(this.landed=!0,this.timing.impact.land())}dispose(){this.land(),this.host.scene.remove(this.group),this.group.traverse(t=>{t instanceof L&&(t.geometry!==this.unit&&t.geometry.dispose(),t.material.dispose())}),this.unit.dispose()}}const Gt=[.5,.74,.88],ae=[.8,.88,.93],ve=(s,t,e,a)=>(1-a)*(1-a)*s+2*(1-a)*a*t+a*a*e;function se({S:s,C:t,T:e},a){return[ve(s[0],t[0],e[0],a),ve(s[1],t[1],e[1],a)]}function qe(s){let t=0,e=s.S;for(let a=1;a<=16;a++){const o=se(s,a/16);t+=Math.hypot(o[0]-e[0],o[1]-e[1]),e=o}return t}const vt=48;function Lt(s,t){const e=[],a=[],o=[],n=Array.from({length:vt+1},(c,u)=>se(s,u/vt)),r=n.map((c,u)=>{const l=n[Math.max(u-1,0)],f=n[Math.min(u+1,vt)],h=Math.hypot(f[0]-l[0],f[1]-l[1])||1,p=-(f[1]-l[1])/h,v=(f[0]-l[0])/h;return{l:[c[0]+p*t,c[1]+v*t],r:[c[0]-p*t,c[1]-v*t]}});for(let c=0;c<vt;c++){const u=c/vt,l=(c+1)/vt,f=r[c],h=r[c+1],p=[[f.l,1,u],[f.r,-1,u],[h.l,1,l],[f.r,-1,u],[h.r,-1,l],[h.l,1,l]];for(const[v,x,g]of p)e.push(v[0],v[1],12),a.push(x),o.push(g)}const i=new dt;return i.setAttribute("position",new K(e,3)),i.setAttribute("aAcross",new K(a,1)),i.setAttribute("aAlong",new K(o,1)),i}function Xe(s,t,e,a,o,n){const r=()=>{const i=d(0,Math.PI*2);if(!e)return[Math.cos(i),Math.sin(i)];const c=-e[0]*.4+Math.cos(i),u=-e[1]*.4+Math.sin(i),l=Math.hypot(c,u)||1;return[c/l,u/l]};for(let i=0;i<B(70*a,o);i++){const[c,u]=r(),l=d(120,560)*a;n.drops.push({pos:[s[0],s[1],6],vel:[c*l,u*l,d(80,360)],spawn:t+d(0,.06),life:d(.4,.8),drag:d(3,5),s0:d(2.5,5)*a,s1:d(3,6)*a})}for(let i=0;i<B(22,o);i++){const[c,u]=r(),l=d(60,200)*a;n.mist.push({pos:[s[0],s[1],8],vel:[c*l,u*l,d(10,50)],spawn:t+d(0,.08),life:d(.6,1.1),drag:3,s0:d(14,22)*a,s1:d(50,90)*a})}}const Ye=220,Qe=.45,qs={tsunami:"WAVE",light:"LIGHT",smoke:"SMOKE"},Xs=`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,Ys=`
  uniform float uFront, uLength, uTrail, uTime, uGain; uniform vec3 uTint;
  varying vec2 vUv;
  ${et}
  void main() {
    float along = vUv.x * uLength;
    float across = vUv.y * 2.0 - 1.0;
    float sides = 1.0 - smoothstep(0.7, 1.0, abs(across));
    // Behind the front d < 0; its edge churns across its width.
    float d = along - uFront - (vnoise(vec2(across * 5.0, uTime * 1.6)) - 0.5) * 36.0;
    #ifdef WAVE
    // A wall of water: white foam on its crest, clear water behind it that
    // darkens and thins toward its trailing edge, streaked by its flow.
    if (d > 10.0) discard;
    float foam = exp(-pow(d / 16.0, 2.0)) * (0.55 + 0.6 * vnoise(vec2(along * 0.06 - uTime * 3.0, across * 9.0)));
    float body = smoothstep(-uTrail, -uTrail * 0.25, d) * step(d, 0.0);
    float flow = smoothstep(0.55, 0.85, fbm(vec2(along * 0.03 + uTime * 2.4, across * 4.0)));
    vec3 col = mix(uTint * 0.55, uTint, body);
    col = mix(col, vec3(1.0), clamp(foam + flow * 0.35 * body, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(body * 0.5 + foam * 0.9 + flow * 0.2 * body, 0.0, 1.0) * sides * uGain);
    #endif
    #ifdef LIGHT
    // A wall of light: brightest on its edge, a softer glow left behind it
    // and a little thrown ahead.
    float wall = exp(-pow(d / 34.0, 2.0));
    float wake = d < 0.0 ? exp(d / 140.0) * 0.35 : exp(-d / 26.0) * 0.4;
    float shimmer = 0.75 + 0.45 * fbm(vec2(along * 0.02 - uTime * 1.5, across * 3.0));
    gl_FragColor = vec4(uTint * (wall + wake) * shimmer * sides * uGain, 0.0);
    #endif
    #ifdef SMOKE
    // Rolling smoke: a billowing leading edge, thick behind it, thinning out
    // toward its tail.
    float n = fbm(vec2(along * 0.012 - uTime * 0.5, across * 2.2 + uTime * 0.3));
    float edge = 1.0 - smoothstep(-50.0, 26.0, d + (n - 0.5) * 90.0);
    float tail = smoothstep(-uTrail * 1.2, -uTrail * 0.3, d);
    float density = edge * tail * (0.45 + 0.75 * n);
    // Its billows catch a little light, so it reads even over a dark board.
    vec3 col = mix(uTint, vec3(0.3, 0.25, 0.34), smoothstep(0.45, 0.9, n) * (1.0 - tail * 0.4));
    gl_FragColor = vec4(col, clamp(density, 0.0, 1.0) * 0.85 * sides * uGain);
    #endif
  }`,Qs={tsunami:new j(...Gt),light:new j(1,.95,.82),smoke:new j(.05,.03,.07)};function Je(s,t,e){return new G({vertexShader:Xs,fragmentShader:Ys,...s==="light"?ot:wt,defines:{[qs[s]]:""},uniforms:{uFront:{value:0},uLength:{value:e},uTrail:{value:Ye},uTime:t,uGain:{value:0},uTint:{value:Qs[s]}}})}const Js=s=>s*s*(3-2*s),Tt=([s,t])=>[s,-t];function to({group:s,unit:t,clock:e},{path:a,look:o,tier:n}){const r=Tt(a.from),i=Tt(a.to),c=Math.hypot(i[0]-r[0],i[1]-r[1]),u=[(i[0]-r[0])/c,(i[1]-r[1])/c],l=Ye*1.3,f=c+l+le,h=new L(t,Je(o,e,f)),p=(c+le-l)/2;h.position.set(r[0]+u[0]*p,r[1]+u[1]*p,4),h.rotation.z=Math.atan2(u[1],u[0]),h.scale.set(f,a.halfWidth*2,1),h.renderOrder=4,s.add(h);const v=ft[n];switch(o){case"tsunami":{const g={drops:[],mist:[]};for(const m of a.hits)Xe(Tt(m.at),m.atS,u,.8,v/2,g);s.add(O(g.mist,"SMOKE",e,{accZ:20,gain:.18,tint:ae,order:3}),O(g.drops,"DROP",e,{accZ:-900,gain:1,tint:Gt,order:6}));break}case"smoke":{const g=a.hits.flatMap(m=>Array.from({length:B(10,v)},()=>{const[M,y]=Tt(m.at);return{pos:[M+d(-30,30),y+d(-40,40),4],vel:[u[0]*d(20,80),u[1]*d(20,80),d(20,60)],spawn:m.atS+d(0,.12),life:d(.7,1.2),drag:2,s0:d(30,50),s1:d(90,140)}}));s.add(O(g,"SMOKE",e,{accZ:30,gain:.55,tint:[.04,.025,.06],order:3}));break}}const x=h.material.uniforms;return g=>{x.uFront.value=l+V(g/Vt)*c,x.uGain.value=V(g/.08)*(1-Js(V((g-Vt)/Qe)))}}function eo(s,t){const e={endS:Vt+Qe+.9,pace:t.pace,impact:null,startMs:t.startMs};return new xt(s,"board-sweep",e,a=>to(a,t))}const ao={warmUp(){const s={value:0},t=new tt(1,1),e=[{pos:[0,0,0],vel:[0,0,0],spawn:-2,life:1,drag:1,s0:0}],a=[...["tsunami","light","smoke"].map(o=>new L(t,Je(o,s,1))),O(e,"SMOKE",s,{accZ:0,gain:0,order:3}),O(e,"DROP",s,{accZ:0,gain:0,order:6})];return a.forEach((o,n)=>{o.name=`board-sweep-warmup-${n}`}),a}},qt=.9,so=1,pe=`
  ${et}
  ${Ct}
  uniform float uFront, uCurl, uChar;
  varying vec2 vCard, vUv;
  void main() {
    vUv = uv;
    vCard = vec2(uv.x * uSize.x, (1.0 - uv.y) * uSize.y);
    vec3 p = position;
    float d = burnKey(vCard) - uFront;
    p.z += uCurl * (d >= 0.0 ? 1.0 - smoothstep(0.0, 0.16, d) : 1.0 - 0.5 * smoothstep(0.0, uChar, -d));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`,oo=`
  uniform sampler2D uMap; uniform float uRadius, uFront, uScorch, uChar;
  varying vec2 vCard, vUv; 
  ${et}
  ${Ct}
  ${zt}
  ${gt}
  void main() {
    float corner = cornerMask(vCard, uSize, uRadius);
    if (corner <= 0.0) discard;
    float d = burnKey(vCard) - uFront;
    // Charred paper holds together for a while behind the front, then crumbles unevenly.
    float crumble = -uChar + (vnoise(vCard * 0.22 + 11.0) - 0.5) * 0.1;
    if (d < crumble) discard;
    vec3 col = texture2D(uMap, vUv).rgb;
    // Scorch where the fire hit: browned halo, charred core.
    float halo = 1.0 - smoothstep(0.0, 1.0, distance(vCard, uKeyImpact) / (uScorchR * 1.7));
    col = mix(col, col * vec3(0.62, 0.42, 0.26), halo * uScorch * 0.6);
    col = mix(col, vec3(0.012, 0.008, 0.006), scorchMask(vCard) * uScorch * 0.88);
    // Burn front: the paper browns, chars, then glows at the edge before it goes.
    col = mix(col, col * vec3(0.5, 0.33, 0.2), (1.0 - smoothstep(0.05, 0.22, d)) * 0.85);
    vec3 charCol = vec3(0.018, 0.013, 0.01) * (0.6 + 0.8 * vnoise(vCard * 0.35));
    col = mix(col, charCol, 1.0 - smoothstep(-0.01, 0.06, d));
    // Grey ash right before it falls apart.
    col = mix(col, vec3(0.1, 0.095, 0.09), (1.0 - smoothstep(crumble, crumble + 0.06, d)));
    col = mix(col, vec3(1.0, 0.25, 0.03), exp(-abs(d) * 90.0));
    gl_FragColor = vec4(col, corner);
    #include <colorspace_fragment>
  }`,ro=`
  varying vec2 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`,io=`
  uniform vec2 uCenter; uniform float uAngle, uFront, uBand, uFlameH, uGain, uTime;
  varying vec2 vWorld;
  ${et}
  ${Ct}
  // World (y-up) to card pixels (y-down), undoing the CSS rotate() of a tapped card.
  vec2 toCard(vec2 w) {
    vec2 s = vec2(w.x - uCenter.x, uCenter.y - w.y);
    float c = cos(uAngle), sn = sin(uAngle);
    return vec2(c * s.x + sn * s.y, -sn * s.x + c * s.y) + uSize * 0.5;
  }
  float fuel(vec2 w) {
    vec2 c = toCard(w);
    if (c.x < 0.0 || c.y < 0.0 || c.x > uSize.x || c.y > uSize.y) return 0.0;
    float d = burnKey(c) - uFront;
    return (1.0 - smoothstep(0.0, 0.03, d)) * smoothstep(-uBand, -uBand * 0.35, d);
  }
  vec3 blackbody(float f) {
    vec3 c = mix(vec3(0.0), vec3(0.5, 0.05, 0.0), smoothstep(0.0, 0.25, f));
    c = mix(c, vec3(1.0, 0.34, 0.03), smoothstep(0.2, 0.5, f));
    c = mix(c, vec3(1.0, 0.7, 0.24), smoothstep(0.5, 0.8, f));
    return mix(c, vec3(1.0, 0.93, 0.76), smoothstep(0.82, 1.0, f));
  }
  void main() {
    const int N = 28;
    float dh = uFlameH / float(N);
    float acc = 0.0;
    for (int i = 0; i < N; i++) {
      float hgt = float(i) * dh;
      float k = hgt / uFlameH;
      // Flames lean and wave more the higher they reach.
      float sway = (vnoise(vec2(vWorld.x * 0.012 + hgt * 0.008, uTime * 1.4)) - 0.5) * hgt * 0.7;
      acc = max(acc, fuel(vWorld - vec2(sway, hgt)) * pow(1.0 - k, 1.3));
    }
    if (acc <= 0.001) discard;
    vec2 q = vWorld * vec2(0.06, 0.032) - vec2(0.0, uTime * 2.6);
    q += (vec2(fbm(q + vec2(0.0, uTime * 0.9)), fbm(q * 1.3 + 5.2)) - 0.5) * 1.7;
    float n = fbm(q * 1.4);
    float f = clamp(acc * (0.25 + 1.1 * n) - 0.18, 0.0, 1.0);
    // Light scales with density too, so thin flame stays see-through instead of a solid sheet.
    gl_FragColor = vec4(blackbody(f) * (0.25 + 0.75 * f) * uGain, 0.0);
  }`,no=`
  uniform float uRadius, uFront, uScorchGlow, uGain, uTime, uChar;
  varying vec2 vCard;
  ${et}
  ${Ct}
  ${zt}
  ${gt}
  ${Bt}
  void main() {
    float corner = cornerMask(vCard, uSize, uRadius);
    if (corner <= 0.0) discard;
    float d = burnKey(vCard) - uFront;
    float band = exp(-abs(d) * 70.0);
    float flick = 0.7 + 0.6 * vnoise(vCard * 0.12 + vec2(uTime * 7.0, -uTime * 5.0));
    // Ember veins glow through the char and cool as it ages.
    float vein = (1.0 - smoothstep(0.0, 0.05, abs(fbm(vCard * 0.1 + 3.0) - 0.5))) * step(d, 0.0) * smoothstep(-uChar, 0.0, d);
    band += vein * 0.7;
    float m = scorchMask(vCard);
    vec3 e = ramp(0.8) * band * flick + ramp(0.65) * (m * (1.0 - m) * 4.0 + m * 0.35) * uScorchGlow * flick;
    gl_FragColor = vec4(e * uGain * corner, 0.0);
  }`;function ta({pose:s,surface:t,radius:e,impact:a,amount:o,tier:n}){const{w:r,h:i}=s,c=$.degToRad(s.angleDeg),u=a.u*r,l=a.v*i,f=.8+Math.min(o,8)*.07,h={value:0},p={uSize:{value:new D(r,i)},uKeyImpact:{value:new D(u,l)},uKeyMax:{value:Math.hypot(Math.max(u,r-u),Math.max(l,i-l))},uKeyMode:{value:0},uBurnStart:{value:0},uBurnS:{value:qt}},v={...p,uImpact:p.uKeyImpact,uMap:{value:t},uRadius:{value:e},uTime:h,uFront:{value:-.08},uCurl:{value:10},uChar:{value:.24},uScorch:{value:1},uScorchR:{value:Math.min(r,i)*.3*Math.min(f,1.3)},uScorchGlow:{value:.2},uGain:{value:1.195},uPalette:{value:0}},x=new Ot;x.name="card-burn",x.position.set(s.x,-s.y,0),x.rotation.z=-c;const g=new tt(r,i,32,44),m=new L(g,new G({vertexShader:pe,fragmentShader:oo,uniforms:v,...wt})),M=new L(g,new G({vertexShader:pe,fragmentShader:no,uniforms:v,...ot}));m.renderOrder=1,M.renderOrder=2,x.add(m,M);const y=i*.45,R=Math.abs(r*Math.cos(c))+Math.abs(i*Math.sin(c))+32,A=Math.abs(r*Math.sin(c))+Math.abs(i*Math.cos(c))+32+y,C=new L(new tt(R,A),new G({vertexShader:ro,fragmentShader:io,...ot,uniforms:{...p,uFront:v.uFront,uTime:h,uCenter:{value:new D(s.x,-s.y)},uAngle:{value:c},uBand:{value:.16},uFlameH:{value:y},uGain:{value:1.14}}}));C.name="card-burn-flame",C.position.set(s.x,-s.y+y/2,4),C.renderOrder=5;const k=[],E=[],_=new D(-Math.sin(c),Math.cos(c));for(let w=0;w<B(90,ft[n]);w++){const S=d(0,r),T=d(0,i),z=S-u,W=T-l,q=Math.hypot(z,W)||1,N=d(15,60);k.push({pos:[S,-T,2],vel:[z/q*N+d(-30,30),-W/q*N+d(-30,30),d(40,170)],spawn:d(0,.05),life:d(.4,1.1),drag:1.6,s0:d(1.6,3.4),s1:d(.8,1.8),heat:d(.8,1)}),w%2===0&&E.push({pos:[S,-T,4],vel:[_.x*d(20,50)+d(-15,15),_.y*d(20,50)+d(-15,15),d(20,60)],spawn:d(.1,.35),life:d(.9,1.5),drag:1.5,s0:d(14,22),s1:d(55,90)})}const b=[O(E,"SMOKE",h,{accZ:30,gain:.34,order:3,key:p}),O(k,"EMBER",h,{accZ:140,gain:1.31,cool:1.3,order:5,key:p})];for(const w of b)w.position.set(-r/2,i/2,0),x.add(w);for(const w of[m,M,C,...b])w.frustumCulled=!1;return{group:x,fire:C,clock:h,uniforms:v}}const co={warmUp(s){const{group:t,fire:e}=ta({pose:{x:2,y:2,w:4,h:4,angleDeg:0},surface:s.placeholderTexture,radius:0,impact:{u:.5,v:.5},amount:3,tier:"reduced"});return[t,e]}};class lo{constructor(t,e){this.host=t,this.params=e,this.parts=ta(e),this.startMs=e.startMs,t.scene.add(this.parts.group,this.parts.fire)}parts;startMs;update(t){this.startMs??=t;const e=Math.max(0,(t-this.startMs)/1e3/this.params.pace);return this.parts.clock.value=e,this.parts.uniforms.uFront.value=-.08+e/qt*Ue,this.parts.uniforms.uScorchGlow.value=.2*Math.exp(-e/.2),e<qt+so}dispose(t){const{group:e,fire:a}=this.parts;this.host.scene.remove(e,a);const o=new Set;e.traverse(n=>{n instanceof L&&(o.add(n.geometry),n.material.dispose())});for(const n of o)n.dispose();a.geometry.dispose(),a.material.dispose(),this.params.surface.dispose(),t||this.params.onDone()}}function uo(s,t){return new lo(s,t)}const Xt=8,ho=`
  uniform vec4 uKeepClear[${Xt}];
  bool keptClear() {
    for (int i = 0; i < ${Xt}; i++) {
      vec4 box = uKeepClear[i];
      if (gl_FragCoord.x > box.x && gl_FragCoord.x < box.z && gl_FragCoord.y > box.y && gl_FragCoord.y < box.w) return true;
    }
    return false;
  }`,me="void main() {";function oe(s){const t=Array.from({length:Xt},()=>new Be),e={value:t};for(const a of s)a.fragmentShader=a.fragmentShader.replace(me,`${ho}
  ${me}
    if (keptClear()) discard;`),a.uniforms.uKeepClear=e;return({boxes:a,canvas:o},n)=>{const r=a(),i=n.width>0?o.width/n.width:1;t.forEach((c,u)=>{const l=r[u];l?c.set((l.left-n.left)*i,(n.bottom-l.bottom)*i,(l.right-n.left)*i,(n.bottom-l.top)*i):c.set(0,0,0,0)})}}function ea(s){oe(s.map(({material:t})=>t));for(const t of s)t.name=t.name.replace("-warmup","-kept-clear-warmup");return s}const pt=.46,fo=.7,ge=.08,aa=.76,vo=.05,we={full:38,reduced:26},Pt=320,po=2600,mo=.55,go=.045,wo=1.6,xo=new D(.32,-.42),Mo=.3,xe=.01;function yo(s,t,e,a,o){const n=[];for(let r=0;r<s.length;r++){const i=s[r],c=s[(r+1)%s.length],u=(i[0]-t)*a+(i[1]-e)*o,l=(c[0]-t)*a+(c[1]-e)*o;if(u<=0&&n.push(i),u<=0!=l<=0){const f=u/(u-l);n.push([i[0]+(c[0]-i[0])*f,i[1]+(c[1]-i[1])*f])}}return n}function So(s,t,e,a,o){const n=[],r=(u,l)=>u>.5&&u<s-.5&&l>.5&&l<t-.5,i=Math.min(s,t);let c=Math.round(o*.7);for(const[u,l]of[[.07,6],[.24,7],[.46,8]]){const f=Math.random()*Math.PI*2;for(let h=0;h<l&&c>0;h++){const p=f+(h+(Math.random()-.5)*.5)*(Math.PI*2/l),v=i*u*(.85+Math.random()*.3),x=e+Math.cos(p)*v,g=a+Math.sin(p)*v;r(x,g)&&(n.push([x,g]),c--)}}for(;n.length<o;)n.push([Math.random()*s,Math.random()*t]);return n}function Ao(s,t,e){const a=[];return e.forEach(([o,n],r)=>{let i=[[0,0],[s,0],[s,t],[0,t]];e.forEach(([c,u],l)=>{r!==l&&i.length&&(i=yo(i,(o+c)/2,(n+u)/2,c-o,u-n))}),i.length>=3&&a.push(i)}),a}function sa(s,t,e,a){const o=(n,r)=>Math.abs(s[n]-r)<xe&&Math.abs(t[n]-r)<xe;return o(0,0)||o(0,e)||o(1,0)||o(1,a)}function bo(s,t,e){let a=0;for(let o=0;o<s.length;o++){const n=s[o],r=s[(o+1)%s.length],i=(r[0]-n[0])*(e-n[1])-(r[1]-n[1])*(t-n[0]);if(i!==0){if(a===0)a=Math.sign(i);else if(Math.sign(i)!==a)return!1}}return!0}function oa(s,t,e,a){const o=t[0]-s[0],n=t[1]-s[1],r=(s[0]+t[0])/2-e,i=(s[1]+t[1])/2-a;return Math.abs(o*r+n*i)/(Math.hypot(o,n)*Math.hypot(r,i)||1)}const Yt=s=>`${Math.round(s[0]*20)},${Math.round(s[1]*20)}`;function Co(s,t){const e=a=>Math.round(a*20);return e(s[0])<e(t[0])||e(s[0])===e(t[0])&&e(s[1])<e(t[1])?1:-1}function ko(s,t){const e=[Yt(s),Yt(t)].sort().join("|");let a=2166136261;for(let o=0;o<e.length;o++)a=Math.imul(a^e.charCodeAt(o),16777619);return(a>>>0)/4294967296}function Ro(s,t,e,a,o){const n=new Map,r=l=>{const f=Yt(l);let h=n.get(f);return h||(h={p:l,adj:[],dist:1/0,done:!1},n.set(f,h)),h};for(const l of s)l.forEach((f,h)=>{const p=l[(h+1)%l.length],v=r(f),x=r(p);if(sa(f,p,t,e)||v===x)return;const g=Math.hypot(p[0]-f[0],p[1]-f[1])*(1+Math.random()*.35)*(1+1.6*(1-oa(f,p,a,o)));v.adj.push([x,g]),x.adj.push([v,g])});const i=s.find(l=>bo(l,a,o))??s[0];for(const l of i){const f=r(l);f.dist=Math.min(f.dist,Math.hypot(l[0]-a,l[1]-o))}const c=[...n.values()];for(;;){let l=null;for(const f of c)!f.done&&f.dist<1/0&&(!l||f.dist<l.dist)&&(l=f);if(!l)break;l.done=!0;for(const[f,h]of l.adj)f.dist=Math.min(f.dist,l.dist+h)}let u=0;for(const l of c)l.dist===1/0&&(l.dist=Math.hypot(l.p[0]-a,l.p[1]-o)*1.3),u=Math.max(u,l.dist);return l=>r(l).dist/(u||1)}const Me={position:3,normal:3,aCard:2,aFace:1,aEdge:1,aArrive:1,aShardArrive:1,aSide:1,aRadial:1,aCenter:2,aVel:3,aAxis:3,aSpin:1,aDelay:1};function ra(s,t,e,a,o){const n=Ao(s,t,So(s,t,e,a,o)),r=Ro(n,s,t,e,a),i=Object.fromEntries(Object.keys(Me).map(h=>[h,[]])),c=[],u=Math.hypot(Math.max(e,s-e),Math.max(a,t-a)),l=new j;for(const h of n){const p=h.reduce((b,w)=>b+w[0],0)/h.length,v=h.reduce((b,w)=>b+w[1],0)/h.length,x=p-e,g=v-a,m=Math.hypot(x,g)||1,M=1-m/u,y=Math.min(...h.map(r)),R=Pt*(.22+M*.45)*(.7+Math.random()*.6),A=[x/m*R,-(g/m)*R,Pt*(1.5+M*.9)*(.75+Math.random()*.5)];l.set(Math.random()-.5,Math.random()-.5,(Math.random()<.5?-1:1)*(.5+Math.random()*.8)).normalize();const C=(2+Math.random()*5)*(Math.random()<.5?-1:1)*(.6+M*.6);let k=1,E=1;const _=(b,w,S,T,z,W,q)=>{i.position.push(b-p,-(w-v),S),i.normal.push(...T),i.aCard.push(b,w),i.aFace.push(z),i.aEdge.push(W),i.aArrive.push(q),i.aShardArrive.push(y),i.aSide.push(k),i.aRadial.push(E),i.aCenter.push(p,v),i.aVel.push(...A),i.aAxis.push(l.x,l.y,l.z),i.aSpin.push(C),i.aDelay.push(y*.05)};h.forEach((b,w)=>{const S=h[(w+1)%h.length],T=S[0]-b[0],z=S[1]-b[1],W=sa(b,S,s,t),q=W?1e4:Math.abs((p-b[0])*z-(v-b[1])*T)/(Math.hypot(T,z)||1);k=Co(b,S),E=oa(b,S,e,a);const N=Math.hypot((b[0]+S[0])/2-e,(b[1]+S[1])/2-a)/u,X=ko(b,S)<Math.min(Math.max(1.2-N*1.5+E*.45,.08),1),rt=X?r(b):2,it=X?r(S):2,F=Math.max(rt,it),P=wo/2;_(p,v,P,[0,0,1],0,q,F),_(S[0],S[1],P,[0,0,1],0,0,it),_(b[0],b[1],P,[0,0,1],0,0,rt),_(p,v,-P,[0,0,-1],1,q,F),_(b[0],b[1],-P,[0,0,-1],1,0,rt),_(S[0],S[1],-P,[0,0,-1],1,0,it);const Z=Math.hypot(T,z)||1,J=[z/Z,T/Z,0];_(b[0],b[1],P,J,2,0,0),_(S[0],S[1],P,J,2,0,0),_(S[0],S[1],-P,J,2,0,0),_(b[0],b[1],P,J,2,0,0),_(S[0],S[1],-P,J,2,0,0),_(b[0],b[1],-P,J,2,0,0),W||c.push([b[0],b[1],S[0],S[1],Math.min(r(b),r(S))])})}const f=new dt;for(const[h,p]of Object.entries(Me))f.setAttribute(h,new K(i[h],p));return{geometry:f,edges:c}}const ia=`
  attribute vec2 aCard; attribute float aFace; attribute float aEdge; attribute float aArrive; attribute float aShardArrive;
  attribute float aSide; attribute float aRadial; attribute vec2 aCenter; attribute vec3 aVel; attribute vec3 aAxis; attribute float aSpin; attribute float aDelay;
  uniform float uTime, uFall, uGravity, uProg, uTilt;
  uniform vec2 uImpact;
  vec3 rot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
  vec3 shardWorld(out vec3 nW, out float life) {
    vec2 d2 = aCenter - uImpact;
    float dl = length(d2);
    vec2 dir = dl > 0.001 ? d2 / dl : vec2(1.0, 0.0);
    vec3 dirW = vec3(dir.x, -dir.y, 0.0);
    // While the crack reaches it, each shard lifts its outer edge a little so light picks out the break.
    float reached = smoothstep(aShardArrive, aShardArrive + 0.12, uProg);
    vec3 tiltAxis = vec3(dirW.y, -dirW.x, 0.0);
    float tilt = uTilt * reached;
    float t = max(uTime - aDelay, 0.0);
    life = clamp(t / uFall, 0.0, 1.0);
    float g = uGravity, z, spinA;
    vec2 xy;
    // Top-down: burst toward the viewer, land on the board, one small hop, slide to rest.
    float vz = aVel.z, tl = 2.0 * vz / g;
    if (t < tl) { z = vz * t - 0.5 * g * t * t; xy = aVel.xy * t; spinA = aSpin * t; }
    else {
      float tau = t - tl, vz1 = vz * 0.22, tl1 = 2.0 * vz1 / g;
      z = tau < tl1 ? vz1 * tau - 0.5 * g * tau * tau : 0.0;
      float slide = (1.0 - exp(-5.0 * tau)) / 5.0;
      xy = aVel.xy * (tl + 0.45 * slide);
      spinA = aSpin * (tl + 0.35 * slide);
    }
    float shrink = 1.0 - 0.25 * smoothstep(0.7, 1.0, life);
    vec3 p = rot(rot(position, tiltAxis, tilt), aAxis, spinA) * shrink;
    vec3 n = rot(rot(normal, tiltAxis, tilt), aAxis, spinA);
    vec3 local = p + vec3(aCenter.x, -aCenter.y, 0.0) + vec3(0.0, 0.0, 1.5 * reached) + vec3(xy, z);
    vec4 w = modelMatrix * vec4(local, 1.0);
    nW = normalize(mat3(modelMatrix) * n);
    return w.xyz;
  }`,To=`
  ${ia}
  varying vec2 vCard; varying float vFace, vEdge, vArrive, vShade, vSpec, vAlpha, vSide, vRadial;
  void main() {
    vec3 nW; float life;
    vSide = aSide; vRadial = aRadial;
    vec3 w = shardWorld(nW, life);
    vec3 L = normalize(vec3(-0.35, 0.55, 0.76));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    vec3 rest = vec3(0.0, 0.0, aFace > 0.5 && aFace < 1.5 ? -1.0 : 1.0);
    // Lit relative to rest, so the unbroken card matches the DOM exactly.
    vShade = 1.0 + 0.6 * (dot(nW, L) - dot(rest, L));
    vSpec = aFace < 0.5 ? max(pow(max(dot(nW, H), 0.0), 48.0) - pow(H.z, 48.0), 0.0) * 0.55 : 0.0;
    vAlpha = 1.0 - smoothstep(0.62, 1.0, life);
    vCard = aCard; vFace = aFace; vEdge = aEdge; vArrive = aArrive;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`,_o=`
  uniform sampler2D uMap; uniform vec2 uSize, uImpact; uniform float uRadius, uProg, uRim, uDrain, uCrazeR;
  varying vec2 vCard; varying float vFace, vEdge, vArrive, vShade, vSpec, vAlpha, vSide, vRadial;
  ${gt}
  ${Dt}
  vec2 hash22(vec2 p) { float h = hash21(p); return vec2(h, hash21(p + h + 19.19)); }
  // Worley F2 - F1: small near cell borders, which draws a fine crack network.
  float cellEdge(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + hash22(i + g) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
    return sqrt(d2) - sqrt(d1);
  }
  void main() {
    float corner = cornerMask(vCard, uSize, uRadius);
    if (corner <= 0.0) discard;
    vec3 col;
    if (vFace < 0.5) {
      col = texture2D(uMap, vec2(vCard.x / uSize.x, 1.0 - vCard.y / uSize.y)).rgb;
      float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(grey) * 0.9, uDrain);
      vec3 paper = vec3(0.62, 0.58, 0.52);
      // Crazing: a fine crack network around the hit, spreading quickly.
      float dImp = distance(vCard, uImpact);
      float crazeReach = 1.0 - smoothstep(uProg * uCrazeR * 1.6, uProg * uCrazeR * 1.6 + 3.0, dImp);
      float crazeMask = (1.0 - smoothstep(uCrazeR * 0.25, uCrazeR, dImp)) * crazeReach;
      float ce = cellEdge(vCard / 6.5) * 6.5 * 0.5;
      col = mix(col, vec3(0.004), (1.0 - smoothstep(0.1, 0.4, ce)) * crazeMask * 0.5);
      // Stress-whitened card stock right at the impact.
      float bruise = (1.0 - smoothstep(1.5, 7.0, dImp)) * step(0.001, uProg) * (0.4 + 0.6 * vnoise(vCard * 0.9));
      col = mix(col, paper, bruise * 0.55 * uRim);
      // Main cracks wander around the straight fracture edge; both neighbouring shards
      // read the same noise, so they agree on one centreline.
      float wob = (vnoise(vCard * 0.32) - 0.5) * 2.4 + (vnoise(vCard * 1.4 + 17.0) - 0.5) * 0.5;
      float s = abs(vSide * vEdge - wob);
      float on = step(vArrive, uProg);
      float width = mix(0.7, 0.28, clamp(vArrive, 0.0, 1.0)) * mix(0.55, 1.0, vRadial);
      float line = 1.0 - smoothstep(width * 0.35, width, s);
      // Paper shows in broken patches along the lip, not as a continuous outline.
      float chip = smoothstep(0.4, 0.75, vnoise(vCard * 0.25 + 5.0));
      float lip = (1.0 - smoothstep(width, width + 1.2, s)) * (1.0 - line) * chip;
      col = mix(col, paper, lip * on * uRim);
      col = mix(col, vec3(0.002), line * on * 0.92);
    } else if (vFace < 1.5) {
      col = vec3(0.075, 0.045, 0.024);
    } else {
      col = vec3(0.42, 0.39, 0.34);
    }
    col = col * clamp(vShade, 0.3, 1.5) + vSpec;
    gl_FragColor = vec4(col, vAlpha * corner);
    #include <colorspace_fragment>
  }`,Eo=`
  ${ia}
  uniform vec2 uShadowDir;
  varying vec2 vCard; varying float vFace, vAlpha;
  void main() {
    vec3 nW; float life;
    vec3 w = shardWorld(nW, life);
    float height = max(w.z, 0.0);
    w.xy += uShadowDir * height;
    w.z = 0.0;
    // Higher shards cast fainter shadows; the resting card casts none of its own.
    vAlpha = smoothstep(1.0, 8.0, height) * (1.0 - smoothstep(60.0, 420.0, height)) * (1.0 - smoothstep(0.62, 1.0, life));
    vCard = aCard; vFace = aFace;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`,Fo=`
  uniform vec2 uSize; uniform float uRadius, uStrength;
  varying vec2 vCard; varying float vFace, vAlpha;
  ${gt}
  void main() {
    if (vFace > 0.5) discard;
    float corner = cornerMask(vCard, uSize, uRadius);
    if (corner <= 0.0) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, vAlpha * corner * uStrength);
  }`,Lo=`
  attribute vec3 aVel; attribute float aLife; attribute float aSize; attribute float aDelay;
  uniform float uTime, uGravity, uDpr;
  varying float vA;
  void main() {
    float t = max(uTime - aDelay, 0.0);
    float life = clamp(t / aLife, 0.0, 1.0);
    vec3 p = position + vec3(aVel.xy * t, 0.0);
    p.z += max(aVel.z * t - 0.5 * uGravity * t * t, 0.0);
    vA = step(0.0001, uTime - aDelay) * (1.0 - life);
    gl_PointSize = aSize * uDpr;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
  }`,Po=`
  varying float vA;
  void main() {
    vec2 q = abs(gl_PointCoord - 0.5);
    if (q.x + q.y > 0.6) discard;
    gl_FragColor = vec4(0.42, 0.39, 0.34, vA * 0.85);
    #include <colorspace_fragment>
  }`;function na(s,t){const e=[],a=[],o=[],n=[],r=[];for(let c=0;c<t;c++){const[u,l,f,h,p]=s[Math.floor(Math.random()*s.length)],v=Math.random();e.push(u+(f-u)*v,-(l+(h-l)*v),1);const x=Math.random()*Math.PI*2,g=Pt*(.3+Math.random()*.8);a.push(Math.cos(x)*g,Math.sin(x)*g,Pt*(1+Math.random()*1.2)),o.push(.3+Math.random()*.4),n.push(1.2+Math.random()*1.6),r.push(p*.05)}const i=new dt;return i.setAttribute("position",new K(e,3)),i.setAttribute("aVel",new K(a,3)),i.setAttribute("aLife",new K(o,1)),i.setAttribute("aSize",new K(n,1)),i.setAttribute("aDelay",new K(r,1)),i}function Oo(s,t,e){return{uTime:{value:0},uFall:{value:aa},uGravity:{value:po},uProg:{value:0},uTilt:{value:go},uImpact:{value:e},uSize:{value:new D(s,t)}}}function ca(s,t,e,a,o){return new G({vertexShader:To,fragmentShader:_o,transparent:!0,side:te,uniforms:{...Oo(t,e,o),uMap:{value:s},uRadius:{value:a},uRim:{value:mo},uDrain:{value:0},uCrazeR:{value:Math.min(t,e)*.22}}})}function la(s){return new G({vertexShader:Eo,fragmentShader:Fo,transparent:!0,depthWrite:!1,depthTest:!1,side:te,uniforms:{...s,uShadowDir:{value:xo},uStrength:{value:Mo}}})}function ua(s,t){return new G({vertexShader:Lo,fragmentShader:Po,transparent:!0,depthWrite:!1,uniforms:{uTime:s.uTime,uGravity:s.uGravity,uDpr:{value:t}}})}function ye(s){const{geometry:t,edges:e}=ra(4,4,2,2,2),a=new L(t,ca(s.placeholderTexture,4,4,0,new D(2,2)));a.name="card-shatter-warmup";const o=new L(t,la(a.material.uniforms));o.name="card-shatter-shadow-warmup";const n=new ht(na(e,1),ua(a.material.uniforms,1));return n.name="card-shatter-flakes-warmup",[a,o,n]}const Io={warmUp:s=>[...ye(s),...ea(ye(s))]};class Do{constructor(t,e){this.host=t,this.params=e,this.startMs=e.startMs;const{pose:a,surface:o,radius:n,impact:r,tier:i,pixelRatio:c}=e,{w:u,h:l}=a,f=r.u*u,h=r.v*l,{geometry:p,edges:v}=ra(u,l,f,h,we[i]),x=new D(f,h);if(this.shards=new L(p,ca(o,u,l,n,x)),this.shards.name="card-shatter-shards",this.shards.position.set(-u/2,l/2,0),this.shards.frustumCulled=!1,this.shards.renderOrder=1,this.group.add(this.shards),i==="full"){const g=new L(p,la(this.shards.material.uniforms));g.name="card-shatter-shadow",g.renderOrder=0;const m=new ht(na(v,Math.round(we.full*1.6)),ua(this.shards.material.uniforms,c));m.name="card-shatter-flakes",m.renderOrder=2;for(const M of v.length?[g,m]:[g])M.position.copy(this.shards.position),M.frustumCulled=!1,this.group.add(M),this.extras.push(M)}e.keepClear&&(this.writeKeepClear=oe([this.shards,...this.extras].map(({material:g})=>g))),this.group.position.set(a.x,-a.y,0),this.group.rotation.z=-$.degToRad(a.angleDeg),this.group.name="card-shatter",t.scene.add(this.group)}group=new Ot;startMs;drawn=!1;writeKeepClear;shards;extras=[];update(t){const{cancelled:e,keepClear:a}=this.params;if(e?.())return!1;a&&this.writeKeepClear?.(a,this.host.canvasOrigin()),this.startMs??=t;const o=Math.max(0,(t-this.startMs)/1e3/this.params.pace),n=pt*fo,r=o<n?0:o<pt?(o-n)*ge:(pt-n)*ge+(o-pt),i=this.shards.material.uniforms;return i.uTime.value=r,i.uProg.value=Math.min(o/n,1)**.8,i.uDrain.value=.3*Math.min(o/pt,1),this.group.scale.setScalar(1-.018*Math.sin(Math.min(o/.09,1)*Math.PI)),o<pt+aa+vo}rendered(){this.drawn||(this.drawn=!0,this.params.onFirstFrame?.())}dispose(t){this.host.scene.remove(this.group),this.shards.geometry.dispose(),this.shards.material.dispose(),this.params.surface.dispose();for(const e of this.extras)e.geometry!==this.shards.geometry&&e.geometry.dispose(),e.material.dispose();t?this.params.onLost?.():this.params.onDone()}}function zo(s,t){return new Do(s,t)}const H=Ha/1e3,Y=.14,Se=.035,Bo=[0,.075,.16],Go={fire:1.4,lightning:1.2,water:1.1},Uo=.22,Wo=.8,Q=.85,Ae=(s,t,e,a)=>(1-a)*(1-a)*s+2*(1-a)*a*t+a*a*e,re=`
  attribute float aAcross, aAlong; varying float vAcross, vAlong;
  void main() { vAcross = aAcross; vAlong = aAlong; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,No=`
  uniform float uIntensity, uReveal; uniform vec3 uGlow;
  varying float vAcross, vAlong;
  void main() {
    if (vAlong > uReveal) discard;
    float v = abs(vAcross);
    float core = 1.0 - smoothstep(0.06, 0.16, v);
    float glow = exp(-v * 4.0) * (1.0 - smoothstep(0.7, 1.0, v));
    gl_FragColor = vec4((uGlow * glow + vec3(core)) * uIntensity, 0.0);
  }`;function be(s,t,e,a){let o=[s,t],n=Math.hypot(t[0]-s[0],t[1]-s[1])*e;for(let r=0;r<a;r++){const i=[o[0]];for(let c=1;c<o.length;c++){const[u,l]=o[c-1],[f,h]=o[c],p=Math.hypot(f-u,h-l)||1,v=(Math.random()-.5)*n;i.push([(u+f)/2-(h-l)/p*v,(l+h)/2+(f-u)/p*v],o[c])}o=i,n*=.55}return o}function da(s,t){const e=be(s,t,.22,6),a=[{pts:e,w:15,start:0,span:1,taper:!1}],o=Math.hypot(t[0]-s[0],t[1]-s[1]);for(let u=0,l=2+Math.floor(Math.random()*3);u<l;u++){const f=Math.floor(d(.15,.75)*(e.length-1)),h=e[f],p=e[f+1],v=Math.atan2(p[1]-h[1],p[0]-h[0])+(Math.random()<.5?-1:1)*d(.35,.9),x=o*d(.1,.28);a.push({pts:be(h,[h[0]+Math.cos(v)*x,h[1]+Math.sin(v)*x],.3,4),w:8,start:f/(e.length-1),span:.15,taper:!0})}const n=[],r=[],i=[];for(const{pts:u,w:l,start:f,span:h,taper:p}of a){const v=[0];for(let m=1;m<u.length;m++)v.push(v[m-1]+Math.hypot(u[m][0]-u[m-1][0],u[m][1]-u[m-1][1]));const x=v[v.length-1]||1,g=u.map((m,M)=>{const y=u[Math.max(M-1,0)],R=u[Math.min(M+1,u.length-1)],A=R[0]-y[0],C=R[1]-y[1],k=Math.hypot(A,C)||1,E=v[M]/x,_=l*(p?1-E*.85:1-E*.25);return{l:[m[0]-C/k*_,m[1]+A/k*_],r:[m[0]+C/k*_,m[1]-A/k*_],s:f+E*h}});for(let m=0;m<u.length-1;m++){const M=g[m],y=g[m+1],R=[[M.l,1,M.s],[M.r,-1,M.s],[y.l,1,y.s],[M.r,-1,M.s],[y.r,-1,y.s],[y.l,1,y.s]];for(const[A,C,k]of R)n.push(A[0],A[1],0),r.push(C),i.push(k)}}const c=new dt;return c.setAttribute("position",new K(n,3)),c.setAttribute("aAcross",new K(r,1)),c.setAttribute("aAlong",new K(i,1)),c}function ha(){return new G({vertexShader:re,fragmentShader:No,...ot,uniforms:{uIntensity:{value:0},uReveal:{value:0},uGlow:{value:new j(.45,.55,1)}}})}const fa=`
  uniform vec2 uOccCenter, uOccHalf; uniform float uOccAngle, uOccRadius;
  varying vec2 vWorld;
  bool occluded() {
    if (uOccHalf.x <= 0.0) return false;
    vec2 d = vWorld - uOccCenter;
    float c = cos(uOccAngle), s = sin(uOccAngle);
    return roundedBox(vec2(c * d.x - s * d.y, s * d.x + c * d.y), uOccHalf, uOccRadius) < 0.0;
  }`,Ce=`
  uniform vec2 uSize, uPush; uniform float uTiltA, uSink; uniform vec3 uTiltAxis;
  varying vec2 vCard, vUv, vWorld; varying float vShade;
  vec3 rot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
  void main() {
    vUv = uv;
    vCard = vec2(uv.x * uSize.x, (1.0 - uv.y) * uSize.y);
    vec3 p = position;
    p.z -= uSink;
    p = rot(p, uTiltAxis, uTiltA);
    p.xy += uPush;
    vWorld = (modelMatrix * vec4(p, 1.0)).xy;
    // Lit relative to rest, so the untouched copy matches the DOM card exactly.
    vec3 L = normalize(vec3(-0.35, 0.55, 0.76));
    vShade = 1.0 + 0.6 * (dot(rot(vec3(0.0, 0.0, 1.0), uTiltAxis, uTiltA), L) - L.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`,Ho=`
  uniform sampler2D uMap; uniform float uRadius, uScorch;
  varying vec2 vCard, vUv; varying float vShade;
  uniform vec2 uSize;
  ${et}
  ${zt}
  ${gt}
  ${fa}
  void main() {
    float corner = cornerMask(vCard, uSize, uRadius);
    if (corner <= 0.0 || occluded()) discard;
    vec3 col = texture2D(uMap, vUv).rgb;
    #ifdef FROST
    vec2 d = vCard - uImpact;
    float a = atan(d.y, d.x);
    float veins = 1.0 - smoothstep(0.0, 0.09, abs(sin(a * 6.0 + length(d) * 0.035 + fbm(d * 0.07) * 0.6)));
    float frost = scorchMask(vCard) * uScorch;
    col = mix(col, vec3(0.58, 0.83, 0.94), frost * 0.45);
    col = mix(col, vec3(0.92, 0.98, 1.0), frost * veins * 0.85);
    #else
    float halo = 1.0 - smoothstep(0.0, 1.0, distance(vCard, uImpact) / (uScorchR * 1.7));
    col = mix(col, col * vec3(0.62, 0.42, 0.26), halo * uScorch * 0.6);
    col = mix(col, vec3(0.012, 0.008, 0.006), scorchMask(vCard) * uScorch * 0.88);
    #endif
    gl_FragColor = vec4(col * clamp(vShade, 0.3, 1.5), corner);
    #include <colorspace_fragment>
  }`,Ko=`
  uniform float uRadius, uScorch, uScorchGlow, uGain, uTime;
  uniform vec2 uSize;
  varying vec2 vCard;
  ${et}
  ${zt}
  ${gt}
  ${fa}
  ${Bt}
  void main() {
    float corner = cornerMask(vCard, uSize, uRadius);
    if (corner <= 0.0 || occluded()) discard;
    float m = scorchMask(vCard);
    #ifdef FROST
    float sheen = smoothstep(0.68, 0.9, vnoise(vCard * 0.12)) * m;
    gl_FragColor = vec4(vec3(0.42, 0.78, 1.0) * sheen * uScorch * 0.45 * corner, 0.0);
    #else
    float flick = 0.7 + 0.6 * vnoise(vCard * 0.12 + vec2(uTime * 7.0, -uTime * 5.0));
    vec3 e = ramp(0.65) * (m * (1.0 - m) * 4.0 + m * 0.35) * uScorchGlow * flick;
    gl_FragColor = vec4(e * uGain * corner, 0.0);
    #endif
  }`;function va(s,t,e,a,o,n,r,i){const c=i==="water",u=c?{FROST:""}:{},l={uMap:{value:s},uSize:{value:new D(t,e)},uRadius:{value:a},uImpact:{value:o},uScorchR:{value:Math.min(t,e)*(c?.42:.3)*Math.min(n,1.3)},uScorch:{value:0},uScorchGlow:{value:0},uGain:{value:.6+.7*Q},uPalette:{value:0},uTime:r,uTiltA:{value:0},uTiltAxis:{value:new j(0,1,0)},uPush:{value:new D},uSink:{value:0},uOccCenter:{value:new D},uOccHalf:{value:new D},uOccAngle:{value:0},uOccRadius:{value:0}};return{uniforms:l,card:new G({vertexShader:Ce,fragmentShader:Ho,defines:u,uniforms:l,...wt}),glow:new G({vertexShader:Ce,fragmentShader:Ko,defines:u,uniforms:l,...ot})}}function mt(s,t,e){const a=$.degToRad(s.angleDeg),o=(t-.5)*s.w,n=(e-.5)*s.h;return[s.x+o*Math.cos(a)-n*Math.sin(a),-(s.y+o*Math.sin(a)+n*Math.cos(a))]}class pa{constructor(t,e,a){this.host=t,this.params=e,this.motion=a;const{pose:o,surface:n,radius:r}=e,{impact:i,dir:c,scale:u,mark:l}=a,f=$.degToRad(o.angleDeg);this.local=[c[0]*Math.cos(f)-c[1]*Math.sin(f),c[0]*Math.sin(f)+c[1]*Math.cos(f)],this.materials=va(n,o.w,o.h,r,new D(i.u*o.w,i.v*o.h),u,this.clock,l),this.materials.uniforms.uTiltAxis.value.set(-this.local[1],this.local[0],0),this.geometry=new tt(o.w,o.h);const h=new L(this.geometry,this.materials.card),p=new L(this.geometry,this.materials.glow);h.renderOrder=1,p.renderOrder=2,this.group.name="damage-hit",this.group.position.set(o.x,-o.y,0),this.group.rotation.z=-f,this.group.visible=!1,this.group.add(h,p),t.scene.add(this.group)}group=new Ot;geometry;materials;clock={value:0};local;atRest=!1;landed=!1;update(t){const{amount:e,scale:a,impactS:o,mark:n,timeline:r}=this.motion,i=r.at(t);this.clock.value=i;const c=i-o;if(this.group.visible=this.atRest||c>=0,this.group.visible&&this.occlude(this.materials.uniforms),c<0)return!0;this.landed||(this.landed=!0,this.motion.onImpact?.());const u=this.materials.uniforms;u.uTiltA.value=Math.min(.1+.03*e,.3)*Math.exp(-c*8)*Math.sin(c*22);const l=9*a*(1-Math.exp(-c*40))*Math.exp(-c*6);return u.uPush.value.set(this.local[0]*l,this.local[1]*l),u.uSink.value=8*a*(1-Math.exp(-c*50))*Math.exp(-c*9),n&&(u.uScorch.value=Math.min(c/.05,1)*(1-$.smoothstep(c,.25,.75)),u.uScorchGlow.value=Math.exp(-c/.2)*Math.min(c/.02,1)),c<Wo}occlude(t){const e=this.motion.occluder?.(this.host.canvasOrigin())??null;if(!e){t.uOccHalf.value.set(0,0);return}const{pose:a,radius:o}=e;t.uOccCenter.value.set(a.x,-a.y),t.uOccHalf.value.set(a.w/2,a.h/2),t.uOccAngle.value=$.degToRad(a.angleDeg),t.uOccRadius.value=o}showAtRest(){this.atRest=!0,this.group.visible=!0}dispose(t){this.host.scene.remove(this.group),this.geometry.dispose(),this.materials.card.dispose(),this.materials.glow.dispose(),this.params.surface.dispose(),t||this.params.onDone()}}function ma(s,t,e,a,o){const n=(r,i)=>{const c=d(0,Math.PI*2);return[Math.cos(c),Math.sin(c),d(r,i)*e]};for(let r=0;r<o.core;r++){const[i,c,u]=n(40,140);a.flames.push({pos:[s[0],s[1],8],vel:[i*u,c*u,d(20,80)],spawn:t+d(0,.02),life:d(.12,.2),drag:4,s0:d(28,40)*e,s1:d(60,95)*e,heat:1})}for(let r=0;r<o.fire;r++){const[i,c,u]=n(200,640);a.flames.push({pos:[s[0]+i*d(0,8),s[1]+c*d(0,8),8],vel:[i*u,c*u,d(60,320)],spawn:t+d(0,.04),life:d(.25,.55),drag:d(5,7),s0:d(9,16)*e,s1:d(26,54)*e,heat:d(.75,1)})}for(let r=0;r<o.smoke;r++){const[i,c,u]=n(70,220);a.smoke.push({pos:[s[0]+i*d(0,14),s[1]+c*d(0,14),10],vel:[i*u,c*u,d(20,80)],spawn:t+d(.05,.14),life:d(.7,1.2),drag:3,s0:d(20,30)*e,s1:d(70,110)*e})}for(let r=0;r<o.sparks;r++){const[i,c,u]=n(450,1100);a.sparks.push({pos:[s[0],s[1],6],vel:[i*u,c*u,d(120,420)],spawn:t+d(0,.03),life:d(.35,.7),drag:2.2,s0:d(1.4,2.4),heat:d(.85,1),stretch:.03})}}const Vo=`
  uniform float uHead, uTail, uTime; varying float vAcross, vAlong;
  ${et}
  ${Bt}
  void main() {
    if (vAlong > uHead || vAlong < uTail) discard;
    float along = (vAlong - uTail) / max(uHead - uTail, 0.001);
    float churn = vnoise(vec2(vAlong * 80.0 - uTime * 18.0, vAcross * 3.0));
    float width = pow(along, 0.65) * (0.75 + 0.25 * churn);
    float edge = abs(vAcross) / max(width, 0.001);
    float body = 1.0 - smoothstep(0.35, 1.0, edge);
    float heat = mix(0.5, 1.0, along) * (1.0 - 0.35 * edge);
    gl_FragColor = vec4(ramp(heat) * body * smoothstep(0.0, 0.15, along), 0.0);
  }`;function ga(s){return new G({vertexShader:re,fragmentShader:Vo,...ot,uniforms:{uHead:{value:0},uTail:{value:0},uTime:s}})}function $o({group:s,unit:t,clock:e,S:a,T:o,span:n,scale:r,share:i,boardLight:c,caught:u}){const l=u?0:1,f=o[0]-a[0],h=o[1]-a[1],p=Math.hypot(f,h)||1,v=[f/p,h/p],x=f>=0?[-v[1],v[0]]:[v[1],-v[0]],g=p*.1,m=30+p*.07,M=[(a[0]+o[0])/2+x[0]*g,(a[1]+o[1])/2+x[1]*g],y=F=>V((F-Y)/(H-Y))**1.35,R=F=>14*(1-F)+Math.sin(Math.PI*F)*m,A=F=>{const P=y(F);return[Ae(a[0],M[0],o[0],P),Ae(a[1],M[1],o[1],P),R(P)]},C={S:a,C:M,T:o},k=Math.min(1,120*r/qe(C)),E=Lt(C,24*r),_=E.getAttribute("position"),b=E.getAttribute("aAlong");for(let F=0;F<_.count;F++)_.setZ(F,R(b.getX(F)));const w=new L(E,ga(e));w.renderOrder=7,w.frustumCulled=!1,s.add(w);const S={flames:[],smoke:[],sparks:[]};for(let F=0;F<B(26,i);F++){const P=d(0,Math.PI*2),Z=d(0,10)*r;S.flames.push({pos:[a[0]+Math.cos(P)*Z,a[1]+Math.sin(P)*Z,10],vel:[-Math.cos(P)*Z*2,-Math.sin(P)*Z*2,d(10,40)],spawn:d(0,Y),life:d(.1,.2),drag:3,s0:d(4,8)*r,s1:d(10,18)*r,heat:d(.85,1)})}const T=B(200,i);for(let F=0;F<T;F++){const P=Y+(F+Math.random())/T*(H-Y),[Z,J,nt]=A(P),st=d(40,110);S.flames.push({pos:[Z+d(-3,3),J+d(-3,3),nt],vel:[-v[0]*st+d(-40,40),-v[1]*st+d(-40,40),d(0,50)],spawn:P,life:d(.08,.18),drag:3.5,s0:d(11,16)*r,s1:d(16,24)*r,heat:d(.85,1)}),F%2===0&&F>T*.2&&S.smoke.push({pos:[Z,J,nt],vel:[d(-25,25),d(-25,25),d(10,40)],spawn:P+.05,life:d(.5,.9),drag:2,s0:10*r,s1:d(30,46)*r})}u||ma(o,H,r,S,{core:B(14,i),fire:B(90+30*r,i),smoke:B(30,i),sparks:B(50*r,i)}),s.add(O(S.smoke,"SMOKE",e,{accZ:40,gain:.34,order:3}),O(S.flames,"FLAME",e,{accZ:220,gain:.55+.75*Q,cool:1.7,order:5}),O(S.sparks,"SPARK",e,{accZ:-1600,gain:.8+.5*Q,order:6}));const z=I(t,"GLOW",[1,.86,.6],8),W=I(t,"GLOW",[1,.42,.1],8),q=I(t,"GLOW",[1,.72,.4],7),N=I(t,"RING",[1,.8,.58],6);s.add(z,W,q,N);const X=c?I(t,"GLOW",[1,.45,.12],4):null,rt=c?I(t,"SHADOW",[0,0,0],0):null,it=c?I(t,"GLOW",[1,.45,.14],4):null;for(const F of[X,rt,it])F&&s.add(F);return F=>{const P=V(F/Y),Z=F<H;w.material.uniforms.uHead.value=y(F),w.material.uniforms.uTail.value=Math.max(0,y(F)-k),w.visible=F>=Y&&Z;const[J,nt,st]=A(F);U(z,J,nt,st+1,42*r*(.35+.65*P),Z?1.1*P:0),U(W,J,nt,st,80*r*(.5+.5*P),Z?.35*Q*P:0),X&&U(X,J,nt,0,180*r,Z?.08*Q*P:0),rt&&U(rt,J+.32*st,nt-.42*st,0,30*r+st*.25,Z?.28*P:0);const at=F-H,La=at<0?0:at<.03?at/.03:Math.exp(-(at-.03)/.09);U(q,o[0],o[1],24,320*r,l*La*(.35+.9*Q)),it&&U(it,o[0],o[1],0,760*r,at>=0?l*.32*Q*Math.exp(-at/.35)*Math.min(at/.03,1):0);const Ut=V(at/.34);U(N,o[0],o[1],2,(.5+2.6*(1-(1-Ut)**3))*n*r,at>=0&&Ut<1?l*(1-Ut)**2*(.35+.65*Q):0)}}function jo({group:s,unit:t,clock:e,S:a,T:o,span:n,scale:r,share:i,boardLight:c,caught:u}){const l=u?0:1,f=Bo.map(k=>H-Se+k),h=f[0],p=Math.hypot(o[0]-a[0],o[1]-a[1]),v={flames:[],smoke:[],sparks:[]};u||ma(o,H,r*.8,v,{core:B(6,i),fire:B(30,i),smoke:B(12,i),sparks:B(70*r,i)}),s.add(O(v.smoke,"SMOKE",e,{accZ:40,gain:.3,order:3}),O(v.flames,"FLAME",e,{accZ:220,gain:.5+.6*Q,cool:1.9,order:5}),O(v.sparks,"SPARK",e,{accZ:-1600,gain:.9+.5*Q,palette:"lightning",order:6}));const x=ha(),g=new L(new dt,x);g.position.z=10,g.renderOrder=7,g.frustumCulled=!1;const m=I(t,"GLOW",[.6,.72,1],8),M=I(t,"GLOW",[.75,.85,1],7),y=I(t,"RING",[.8,.9,1],6);s.add(g,m,M,y);const R=c?I(t,"GLOW",[.5,.6,1],4):null,A=c?I(t,"GLOW",[.45,.5,.9],4):null;for(const k of[R,A])k&&s.add(k);let C=-1;return k=>{const E=f.filter(T=>k>=T).length-1;E!==C&&(C=E,g.geometry.dispose(),g.geometry=da(a,o));const _=E<0?0:Math.exp(-(k-f[E])/.05);x.uniforms.uIntensity.value=_*(.75+.5*Q)*d(.85,1.15),x.uniforms.uReveal.value=V((k-h)/Se),g.visible=_>.01,U(m,a[0],a[1],12,70*r,k<h?Math.random()*.9*(k/h):_*.8);const b=k-H,w=b<0?0:b<.02?b/.02:Math.exp(-(b-.02)/.08);U(M,o[0],o[1],24,300*r,l*Math.max(w,b>=0?_*.6:0)*(.35+.9*Q)),R&&U(R,o[0],o[1],0,700*r,b>=0?l*.3*Q*Math.exp(-b/.3):0),A&&U(A,(a[0]+o[0])/2,(a[1]+o[1])/2,0,p*1.6,.1*Q*_);const S=V(b/.3);U(y,o[0],o[1],2,(.5+2.2*(1-(1-S)**3))*n*r,b>=0&&S<1?l*(1-S)**2*(.3+.6*Q):0)}}const Zo=`
  uniform float uHead, uTail, uLength;
  varying float vAcross, vAlong;
  void main() {
    if (vAlong > uHead || vAlong < uTail) discard;
    float along = (vAlong - uTail) / max(uHead - uTail, 0.001);
    float width = min((1.0 - along) / 0.35, 1.0) * min(along / 0.6, 1.0);
    float across = abs(vAcross) / max(width, 0.001);
    if (across > 1.0) discard;
    vec3 col = mix(vec3(0.12, 0.4, 0.64), vec3(0.76, 0.94, 1.0), step(0.0, vAcross));
    float core = 1.0 - smoothstep(0.04, 0.15, across);
    col = mix(col, vec3(0.96, 1.0, 1.0), core);
    float vein = pow(max(0.0, sin(vAlong * uLength * 0.3 + abs(vAcross) * 12.0)), 16.0);
    col = mix(col, vec3(0.85, 0.97, 1.0), vein * 0.35);
    gl_FragColor = vec4(col, 0.95);
  }`;function wa(s){return new G({vertexShader:re,fragmentShader:Zo,...wt,uniforms:{uHead:{value:0},uTail:{value:0},uLength:{value:s}}})}function qo({group:s,unit:t,clock:e,S:a,T:o,span:n,scale:r,share:i,caught:c}){const u=c?0:1,l=o[0]-a[0],f=o[1]-a[1],h=Math.hypot(l,f)||1,p=[l/h,f/h],v=l>=0?[-p[1],p[0]]:[p[1],-p[0]],x=h*.025,g={S:a,C:[(a[0]+o[0])/2+v[0]*x,(a[1]+o[1])/2+v[1]*x],T:o},m=w=>V((w-Y)/(H-Y))**1.15,M=w=>{const S=Math.max(0,m(w)-Math.min(1,110*r/h));return S+(1-S)*V((w-H)/Uo)},y=[],R=[];for(let w=0;w<B(18,i);w++){const S=d(0,Math.PI*2),T=d(14,30)*r;y.push({pos:[a[0]+Math.cos(S)*T,a[1]+Math.sin(S)*T,8],vel:[-Math.cos(S)*T*3,-Math.sin(S)*T*3,0],spawn:d(0,Y*.7),life:d(.15,.22),drag:3,s0:d(2,3.5)*r})}const A=B(70,i);for(let w=0;w<A;w++){const S=Y+(w+Math.random())/A*(H-Y),[T,z]=se(g,m(S)),W=(Math.random()<.5?-1:1)*d(15,55);y.push({pos:[T,z,12],vel:[v[0]*W-p[0]*35,v[1]*W-p[1]*35,d(5,30)],spawn:S,life:d(.2,.4),drag:4,s0:d(3,6)*r}),R.push({pos:[T,z,5],vel:[v[0]*W*.2,v[1]*W*.2,8],spawn:S,life:.4,drag:3,s0:16*r,s1:38*r})}for(let w=0;w<B(85,i)*u;w++){const S=d(0,Math.PI*2),T=d(140,500)*r;y.push({pos:[o[0],o[1],8],vel:[Math.cos(S)*T,Math.sin(S)*T,d(50,180)],spawn:H+d(0,.04),life:d(.35,.75),drag:3,s0:d(9,20)*r,s1:2}),w%2===0&&R.push({pos:[o[0],o[1],3],vel:[Math.cos(S)*130,Math.sin(S)*130,12],spawn:H,life:.8,drag:3,s0:28*r,s1:80*r})}s.add(O(R,"SMOKE",e,{accZ:20,gain:.4,tint:ae,order:3}),O(y,"ICE",e,{accZ:-600,gain:1,tint:Gt,order:6}));const C=new L(Lt(g,24*r),wa(qe(g)));C.renderOrder=5,C.frustumCulled=!1;const k=I(t,"RIPPLE",[.92,.96,1],4),E=I(t,"GLOW",[.65,.88,1],7),_=Ht.map(()=>I(t,"RING",[.65,.88,1],4));s.add(C,k,E,..._);const b=C.material.uniforms;return w=>{b.uHead.value=m(w),b.uTail.value=M(w),C.visible=w>=Y&&b.uTail.value<1;const S=V(w/Y),T=1-V((w-Y)/.2);U(k,a[0],a[1],2,(.6+.8*S)*48*r,.6*S*T);const z=w-H;U(E,o[0],o[1],14,180*r,z>=0?u*.8*Math.exp(-z/.12):0),_.forEach((W,q)=>{const N=V((w-H-Ht[q])/.6),X=w>=H+Ht[q]&&N<1;U(W,o[0],o[1],2,(.2+2.2*(1-(1-N)**2))*n*r,X?u*(1-N)**2*.7:0)})}}const Ht=[0,.09,.2],Xo={fire:$o,lightning:jo,water:qo},Yo=1.2,Qo=[.46,.41,.34],Jo=[.19,.16,.13];function tr({group:s,unit:t,clock:e,T:a,dir:o,span:n,scale:r,share:i,impactS:c}){const u=()=>{const v=d(0,Math.PI*2);return[Math.cos(v),Math.sin(v)]},l=v=>{if(!o)return u();const[x,g]=u(),m=o[0]+x*v,M=o[1]+g*v,y=Math.hypot(m,M)||1;return[m/y,M/y]},f=[];for(let v=0;v<B(40,i);v++){const[x,g]=v%2===0?l(.7):u(),m=d(50,210)*r;f.push({pos:[a[0]+d(-6,6),a[1]+d(-6,6),4],vel:[x*m,g*m,d(10,60)],spawn:c+d(0,.05),life:d(.6,1.1),drag:d(3,4.5),s0:d(8,14)*r,s1:d(38,70)*r})}const h=[];for(let v=0;v<B(24,i);v++){const[x,g]=l(.9),m=d(180,420)*r;h.push({pos:[a[0],a[1],4],vel:[x*m,g*m,0],spawn:c+d(0,.03),life:d(.25,.45),drag:5,s0:d(2,3.5)*r,s1:d(1.5,2.5)*r})}s.add(O(f,"SMOKE",e,{accZ:30,gain:.55,tint:Qo,order:3}),O(h,"SMOKE",e,{accZ:0,gain:.9,tint:Jo,order:4}));const p=I(t,"RING",[.92,.88,.8],6);return s.add(p),v=>{const x=v-c,g=V(x/.3);U(p,a[0],a[1],2,(.5+2*(1-(1-g)**3))*n*r,x>=0&&g<1?(1-g)**2*.4:0)}}function er(s,{hit:t,...e}){const a=t?{u:d(.35,.65),v:d(.3,.55)}:{u:.5,v:.5},o=mt(e.from,.5,.5),n=mt(e.to,a.u,a.v),r=t||e.caught==="permanent"?.8+Math.min(e.amount,8)*.07:.7,i=Math.hypot(n[0]-o[0],n[1]-o[1])||1,c=[(n[0]-o[0])/i,(n[1]-o[1])/i],{cause:u,to:l,tier:f,pace:h,onImpact:p,awaited:v,caught:x}=e,g={atS:H,land:p,redrawWhenLate:v},m=new ee(null,h,g),M={endS:H+Go[u],pace:h,impact:g,startMs:null,timeline:m},y=R=>Xo[u]({...R,S:o,T:n,span:Math.min(l.w,l.h),scale:e.cause==="lightning"?r:r*1.65,share:ft[f],boardLight:f==="full",caught:x!==void 0});return{strike:new xt(s,"damage-strike",M,y),impact:a,hit:t&&new pa(s,t,{impact:a,dir:c,scale:r,amount:e.amount,mark:u,impactS:H,timeline:m,occluder:null,onImpact:null})}}function ar(s,{from:t,to:e,amount:a,tier:o,pace:n,startMs:r,impactS:i,onImpact:c,awaited:u}){const l=mt(e,.5,.5),f=t&&mt(t,.5,.5),h=f?Math.hypot(l[0]-f[0],l[1]-f[1]):0,p=f&&h>0?[(l[0]-f[0])/h,(l[1]-f[1])/h]:null,v=c?{atS:i,land:c,redrawWhenLate:u}:null,x={endS:i+Yo,pace:n,impact:v,startMs:r},g=m=>tr({...m,T:l,dir:p,span:Math.min(e.w,e.h),scale:.8+Math.min(a,8)*.07,share:ft[o],impactS:i});return new xt(s,"damage-blow",x,g)}function sr(s,t){const{hit:e,from:a,amount:o}=t,n=mt(e.pose,.5,.5),r=a?mt(a,.5,.5):n,i=Math.hypot(n[0]-r[0],n[1]-r[1]),c=i>0?[(n[0]-r[0])/i,(n[1]-r[1])/i]:[0,-1];return new pa(s,e,{impact:{u:.5,v:.5},dir:c,scale:.8+Math.min(o,8)*.07,amount:o,mark:null,impactS:t.impactS,timeline:new ee(t.startMs,t.pace,null),occluder:t.occluder,onImpact:t.onImpact})}const or={warmUp(s){const t={value:0},e=new tt(1,1),a=[{pos:[0,0,0],vel:[0,0,0],spawn:-2,life:1,drag:1,s0:0}],o=[O(a,"FLAME",t,{accZ:0,gain:0,order:5}),O(a,"SPARK",t,{accZ:0,gain:0,order:6}),O(a,"SMOKE",t,{accZ:0,gain:0,order:3}),O(a,"DROP",t,{accZ:0,gain:0,order:6}),O(a,"ICE",t,{accZ:0,gain:0,order:6}),I(e,"GLOW",[0,0,0],8),I(e,"RING",[0,0,0],6),I(e,"SHADOW",[0,0,0],0),I(e,"RIPPLE",[0,0,0],4),new L(da([0,0],[1,0]),ha()),new L(Lt({S:[0,0],C:[1,0],T:[2,0]},1),ga(t)),new L(Lt({S:[0,0],C:[1,0],T:[2,0]},1),wa(2))];for(const n of["fire","water"]){const{card:r,glow:i}=va(s.placeholderTexture,2,2,0,new D,1,t,n);o.push(new L(e,r),new L(e,i))}return o.forEach((n,r)=>{n.name=`damage-strike-warmup-${r}`}),o}},rr=1.4,ir=.9,nr=[.24,.03,.05],cr={P1P1:[.36,.78,.38],M1M1:[.82,.24,.22],loyalty:[.95,.66,.2]},lr=[.82,.8,.74];function ur(s){return cr[s]??lr}const xa=s=>[s.x,-s.y];function dr(s,{at:t,amount:e,tier:a,pace:o}){const[n,r]=xa(t),i=ft[a],c=Math.min(Math.abs(e),10),u={endS:rr,pace:o,impact:null,startMs:null},l=({group:f,unit:h,clock:p})=>{const v=[];if(e>0){for(let g=0;g<B(18+3*c,i);g++)v.push({pos:[n+d(-.45,.45)*t.w,r+d(-.4,.3)*t.h,6],vel:[d(-18,18),d(45,115),0],spawn:d(0,.35),life:d(.7,1.05),drag:.8,s0:d(3,5),s1:d(6,10),heat:d(.75,1)});f.add(O(v,"FLAME",p,{accZ:0,gain:.7,cool:.9,palette:"life",order:5}));const x=I(h,"GLOW",[1,.84,.55],4);return f.add(x),g=>U(x,n,r,0,Math.max(t.w,t.h)*1.6,.32*V(g/.1)*Math.exp(-Math.max(g-.1,0)/.45))}for(let x=0;x<B(14+2*c,i);x++)v.push({pos:[n+d(-.4,.4)*t.w,r+d(-.2,.3)*t.h,6],vel:[d(-12,12),-d(35,80),0],spawn:d(0,.3),life:d(.8,1.1),drag:1.2,s0:d(6,10),s1:d(24,38)});return f.add(O(v,"SMOKE",p,{accZ:0,gain:.55,tint:nr,order:3})),()=>{}};return new xt(s,"life-change",u,l)}function hr(s,{at:t,counterType:e,change:a,count:o,tier:n,pace:r}){const[i,c]=xa(t),u=ur(e),l=Math.min(t.w,t.h),f=ft[n],h={endS:ir,pace:r,impact:null,startMs:null},p=({group:v,unit:x,clock:g})=>{const m=[];for(let y=0;y<B(10+4*Math.min(o,5),f);y++){const R=d(0,Math.PI*2),A=d(.6,.95)*l,[C,k]=[Math.cos(R),Math.sin(R)],E=d(60,120);m.push(a==="added"?{pos:[i+C*A,c+k*A,6],vel:[-C*E,-k*E,0],spawn:d(0,.15),life:d(.35,.55),drag:2.5,s0:d(4,7),s1:d(2,4)}:{pos:[i+C*A*.3,c+k*A*.3,6],vel:[C*E,k*E+30,0],spawn:d(0,.12),life:d(.45,.7),drag:2,s0:d(3,5),s1:d(8,12)})}v.add(O(m,"SMOKE",g,{accZ:0,gain:.8,tint:u,order:3}));const M=I(x,"RING",u,6);return v.add(M),y=>{const R=V(y/.4),A=1-(1-R)**3,C=a==="added"?2.4-1.4*A:1+1.4*A,k=a==="added"?.55*Math.sin(Math.PI*R):.55*(1-R)**2;U(M,i,c,2,C*l,k)}};return new xt(s,"counter-change",h,p)}const ct=ss/1e3,fr=.9,ke=.05,vr={water:{color:[.88,.95,1],strength:1},pale:{color:[1,1,.96],strength:.7}},Re=s=>s*s*(3-2*s);function pr({group:s,unit:t,clock:e},a,o,n,{look:r,tier:i}){const{color:c,strength:u}=vr[r],l=m=>({atS:m,mesh:I(t,"RIPPLE",c,4)}),f=m=>[a[0]+(o[0]-a[0])*m,a[1]+(o[1]-a[1])*m],h=[0,.1].map(l),p=Array.from({length:Math.floor(ct/ke)},(m,M)=>l(M*ke)),v=[0,.08,.18].map(m=>l(ct+m)),x=I(t,"RIPPLE",c,5);if(s.add(x,...[...h,...p,...v].map(({mesh:m})=>m)),r==="water"){const m=Math.hypot(o[0]-a[0],o[1]-a[1])||1,M={drops:[],mist:[]};Xe(o,ct,[(o[0]-a[0])/m,(o[1]-a[1])/m],.9,ft[i],M),s.add(O(M.mist,"SMOKE",e,{accZ:20,gain:.26,tint:ae,order:3}),O(M.drops,"DROP",e,{accZ:-900,gain:1,tint:Gt,order:6}))}const g=({atS:m,mesh:M},[y,R],A,C,k,E,_)=>{const b=V((A-m)/C),w=A>=m&&b<1;U(M,y,R,2,(k+(E-k)*(1-(1-b)**2))*n,w?(1-b)**1.5*_*u:0)};return m=>{const M=Re(V(m/ct));U(x,...f(M),3,n*.8,m<ct?.9*u*Math.min(m/.06,1):0);for(const y of h)g(y,a,m,.5,.5,2,.8);for(const y of p)g(y,f(Re(y.atS/ct)),m,.35,.3,1,.5);for(const y of v)g(y,o,m,.6,.4,2.4,.9)}}function Te(s){return[s.x,-s.y]}function mr(s,t){const e=Math.min(t.to.w,t.to.h),a={endS:ct+fr,pace:t.pace,impact:null,startMs:null};return new xt(s,"counter-ripple",a,o=>pr(o,Te(t.from),Te(t.to),e,t))}const gr={warmUp(){const s={value:0},t=[{pos:[0,0,0],vel:[0,0,0],spawn:-2,life:1,drag:1,s0:0}],e=[I(new tt(1,1),"RIPPLE",[0,0,0],4),O(t,"SMOKE",s,{accZ:0,gain:0,order:3}),O(t,"DROP",s,{accZ:0,gain:0,order:6})];return e.forEach((a,o)=>{a.name=`counter-ripple-warmup-${o}`}),e}},_e=.22,bt=.56,Qt=.62,wr={full:4200,reduced:2e3},xr=14,Mr=.4,yr=.6,Sr=.85,Ma=new Be(-1e4,0,0,0),yt=(s,t,e)=>{const a=Math.min(Math.max((e-s)/(t-s),0),1);return a*a*(3-2*a)},ya=`
  uniform vec2 uFirst; uniform float uAspect, uSacrifice;
  ${Dt}
  float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1 + 7.3) * 0.3 + vnoise(p * 4.3 + 1.7) * 0.15; }
  // 0 = released first, 1 = released last.
  float dissolveKey(vec2 uv) {
    vec2 a = vec2(uAspect, 1.0);
    if (uSacrifice > 0.5) return clamp(1.0 - length((uv - 0.5) * a) / length(a * 0.5) + (fbm(uv * a * 9.0) - 0.5) * 0.22, 0.0, 1.0);
    float along = 0.5 - dot(uv - 0.5, uFirst) / (abs(uFirst.x) + abs(uFirst.y));
    return clamp(along * 0.72 + fbm(uv * a * 6.0) * 0.28, 0.0, 1.0);
  }`,ie=`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,Ar=`
  uniform sampler2D uMap; uniform vec2 uSize; uniform float uRadius, uProg, uPale, uEdge;
  varying vec2 vUv;
  ${ya}
  ${It}
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    float corner = clamp(0.5 - roundedBox(p, uSize * 0.5, uRadius), 0.0, 1.0);
    float gap = dissolveKey(vUv) - uProg;
    if (corner <= 0.0 || gap < 0.0) discard;
    vec3 col = texture2D(uMap, vUv).rgb;
    if (uSacrifice > 0.5) {
      col *= 1.0 - uPale * 1.8;
      float edge = (1.0 - smoothstep(0.0, 0.045, gap)) * step(0.0001, uProg);
      col = mix(col, vec3(0.7, 0.12, 0.32), edge);
      gl_FragColor = vec4(col, corner);
      #include <colorspace_fragment>
      return;
    }
    vec3 pale = vec3(0.78, 0.8, 0.84);
    float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, mix(vec3(grey), pale, 0.5), uPale);
    // Ahead of the front the card thins toward pale; the front itself is a hairline.
    col = mix(col, pale, (1.0 - smoothstep(0.0, 0.07, gap)) * 0.6 * step(0.0001, uProg));
    col = mix(col, vec3(0.92, 0.94, 0.97), (1.0 - smoothstep(0.0, 0.012, gap)) * uEdge * step(0.0001, uProg));
    gl_FragColor = vec4(col, corner);
    #include <colorspace_fragment>
  }`,br=`
  uniform vec2 uSize; uniform float uRadius, uBlur, uAlpha;
  varying vec2 vUv;
  ${It}
  void main() {
    vec2 p = (vUv - 0.5) * (uSize + 2.0 * uBlur);
    gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha * (1.0 - smoothstep(-uBlur, uBlur, roundedBox(p, uSize * 0.5, uRadius))));
  }`,Cr=`
  uniform float uTime, uAlpha;
  varying vec2 vUv;
  ${Dt}
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float a = atan(p.y, p.x);
    float spiral = pow(0.5 + 0.5 * sin(a * 3.0 + r * 22.0 + uTime * 10.0), 5.0);
    float rim = exp(-pow((r - 0.72) * 18.0, 2.0));
    float curl = spiral * smoothstep(0.2, 0.6, r) * (1.0 - smoothstep(0.72, 1.0, r));
    vec3 col = vec3(0.035, 0.006, 0.02) + vec3(0.5, 0.045, 0.13) * (rim + curl * 0.7);
    gl_FragColor = vec4(col, (1.0 - smoothstep(0.8, 1.0, r)) * uAlpha);
    #include <colorspace_fragment>
  }`;function Sa(){return new G({vertexShader:ie,fragmentShader:Cr,transparent:!0,depthWrite:!1,depthTest:!1,uniforms:{uTime:{value:0},uAlpha:{value:0}}})}const kr=`
  attribute vec2 aUv; attribute vec3 aRand;
  uniform sampler2D uMap; uniform vec2 uSize; uniform float uT, uCross, uTravel, uLift, uDpr, uHeld, uAngle, uGhostScale, uGhostAngle, uHolderAngle;
  uniform vec3 uCardPos; uniform vec3 uGhostPos; uniform vec4 uHolder;
  varying vec3 vCol; varying float vA;
  ${ya}
  // Counter-clockwise by a (world y up), as a mesh's rotation.z turns.
  vec2 turn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
  void main() {
    float birth = (dissolveKey(aUv) + 0.03) / 1.06 * uCross;
    float age = uT - birth;
    float life = uTravel * (0.7 + 0.6 * aRand.z);
    float k = clamp(age / life, 0.0, 1.0);
    vec2 offset = (aUv - 0.5) * uSize;
    vec3 start = uCardPos + vec3(turn(offset, uAngle), uLift);
    vec3 pos;
    float alpha;
    if (uHeld > 0.5) {
      // Arc to the same spot on the ghost card, lifting over the board on the way.
      vec3 end = uGhostPos + vec3(turn(offset * uGhostScale, uGhostAngle), 0.0);
      float e = k * k * (3.0 - 2.0 * k);
      vec3 mid = mix(start, end, 0.5) + vec3((aRand.x - 0.5) * 28.0, (aRand.y - 0.5) * 20.0, 80.0 + aRand.z * 50.0);
      pos = mix(mix(start, mid, e), mix(mid, end, e), e);
      alpha = 1.0;
      // Flakes landing where the holder card covers the ghost tuck under it.
      vec2 d = abs(turn(pos.xy - uHolder.xy, -uHolderAngle)) - uHolder.zw;
      float inside = 1.0 - smoothstep(-3.0, 1.0, max(d.x, d.y));
      alpha *= 1.0 - inside * smoothstep(0.55, 0.9, k);
      alpha *= 1.0 - smoothstep(0.9, 1.0, k) * 0.9;
    } else if (uSacrifice > 0.5) {
      // The card's released fragments spiral inward and disappear into the table.
      float angle = k * 4.0;
      vec2 curled = turn(turn(offset, uAngle), angle) * pow(1.0 - k, 1.8);
      pos = uCardPos + vec3(curled, uLift * (1.0 - k) - k * 24.0);
      alpha = 1.0 - smoothstep(0.5, 1.0, k);
    } else {
      // Drift up the screen and toward the viewer, with a slow sideways sway.
      float a = age;
      pos = start + vec3(sin(a * 4.0 + aRand.x * 6.28) * 7.0 * a + (aRand.x - 0.5) * 110.0 * a,
                         (55.0 + aRand.y * 95.0) * a,
                         (90.0 + aRand.z * 180.0) * a);
      alpha = 0.85 * (1.0 - smoothstep(0.25, 1.0, k));
    }
    vec3 col = texture2D(uMap, aUv).rgb;
    vCol = mix(col, vec3(0.86, 0.88, 0.92), uHeld > 0.5 ? 0.15 : smoothstep(0.2, 0.9, k) * 0.5);
    if (uSacrifice > 0.5) vCol = mix(col * 0.4, vec3(0.9, 0.18, 0.36), smoothstep(0.0, 0.7, k));
    vA = age > 0.0 && k < 1.0 ? alpha : 0.0;
    gl_PointSize = vA > 0.0 ? (1.1 + aRand.y * 1.2) * uDpr * (uHeld > 0.5 ? 1.0 : 1.0 - 0.5 * k) : 0.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
  }`,Rr=`
  varying vec3 vCol; varying float vA;
  void main() {
    vec2 q = abs(gl_PointCoord - 0.5);
    if (q.x + q.y > 0.62) discard;
    gl_FragColor = vec4(vCol, vA);
    #include <colorspace_fragment>
  }`;function Aa(s,t){const e=Math.max(1,Math.round(Math.sqrt(s*t))),a=Math.max(1,Math.round(s/e)),o=[],n=[];for(let i=0;i<a;i++)for(let c=0;c<e;c++)o.push((c+Math.random())/e,(i+Math.random())/a),n.push(Math.random(),Math.random(),Math.random());const r=new dt;return r.setAttribute("position",new K(new Float32Array(o.length/2*3),3)),r.setAttribute("aUv",new K(o,2)),r.setAttribute("aRand",new K(n,3)),r}function ba(s,t,e){return{uSacrifice:{value:0},uFirst:{value:e},uAspect:{value:s/t},uSize:{value:new D(s,t)}}}function Ca(s,t,e,a,o){return new G({vertexShader:ie,fragmentShader:Ar,transparent:!0,uniforms:{...ba(t,e,o),uMap:{value:s},uRadius:{value:a},uProg:{value:0},uPale:{value:0},uEdge:{value:yr}}})}function ka(s,t,e){return new G({vertexShader:ie,fragmentShader:br,transparent:!0,depthWrite:!1,depthTest:!1,uniforms:{uSize:{value:new D(s,t)},uRadius:{value:e},uBlur:{value:2},uAlpha:{value:0}}})}function Ra(s,t,e,a,o){return new G({vertexShader:kr,fragmentShader:Rr,transparent:!0,depthWrite:!1,uniforms:{...ba(t,e,a),uMap:{value:s},uT:{value:-1},uCross:{value:bt},uTravel:{value:Qt},uLift:{value:0},uDpr:{value:o},uHeld:{value:0},uAngle:{value:0},uGhostScale:{value:1},uGhostAngle:{value:0},uHolderAngle:{value:0},uCardPos:{value:new j},uGhostPos:{value:new j},uHolder:{value:Ma.clone()}}})}function Ee(s){const t=new D(0,-1),e=new L(new tt(1,1),Ca(s.placeholderTexture,4,4,0,t));e.name="exile-dissolve-warmup";const a=new L(e.geometry,ka(4,4,0));a.name="exile-dissolve-shadow-warmup";const o=new ht(Aa(1,1),Ra(s.placeholderTexture,4,4,t,1));o.name="exile-dissolve-flakes-warmup";const n=new L(e.geometry,Sa());return n.name="sacrifice-vortex-warmup",[e,a,o,n]}const Tr={warmUp:s=>[...Ee(s),...ea(Ee(s))]};class _r{constructor(t,e){this.host=t,this.params=e;const{pose:a,surface:o,radius:n,tier:r,pixelRatio:i,link:c}=e,{w:u,h:l}=a,f=new D(0,-1),h=c?.(t.canvasOrigin()).holder;h&&(h.x!==a.x||h.y!==a.y)&&f.set(h.x-a.x,-(h.y-a.y)).normalize(),this.card=new L(this.plane,Ca(o,u,l,n,f)),this.card.name="exile-dissolve",this.card.scale.set(u,l,1),this.card.position.set(a.x,-a.y,0),this.card.rotation.z=-$.degToRad(a.angleDeg),this.card.frustumCulled=!1,this.card.renderOrder=2,this.card.material.uniforms.uSacrifice.value=e.look==="sacrifice"?1:0,t.scene.add(this.card),e.look==="sacrifice"&&(this.vortex=new L(this.plane,Sa()),this.vortex.name="sacrifice-vortex",this.vortex.position.set(a.x,-a.y,0),this.vortex.renderOrder=1,this.vortex.frustumCulled=!1,t.scene.add(this.vortex)),r==="full"&&(this.shadow=new L(this.plane,ka(u,l,n)),this.shadow.name="exile-dissolve-shadow",this.shadow.rotation.z=this.card.rotation.z,this.shadow.frustumCulled=!1,this.shadow.renderOrder=0,t.scene.add(this.shadow)),this.flakes=new ht(Aa(wr[r],u/l),Ra(o,u,l,f,i)),this.flakes.name="exile-dissolve-flakes";const p=this.flakes.material.uniforms;p.uCardPos.value.set(a.x,-a.y,0),p.uGhostPos.value.set(a.x,-a.y,0),p.uAngle.value=this.card.rotation.z,p.uGhostAngle.value=this.card.rotation.z,p.uHeld.value=c?1:0,p.uSacrifice.value=e.look==="sacrifice"?1:0,this.flakes.frustumCulled=!1,this.flakes.renderOrder=3,t.scene.add(this.flakes),e.keepClear&&(this.writeKeepClear=oe([this.card,this.shadow,this.flakes,this.vortex].flatMap(v=>v?[v.material]:[])))}plane=new tt(1,1);card;shadow=null;flakes;vortex=null;startMs=null;arrived=!1;drawn=!1;writeKeepClear;update(t){if(this.params.cancelled?.())return!1;const{keepClear:e}=this.params;e&&this.writeKeepClear?.(e,this.host.canvasOrigin()),this.startMs??=t+(this.params.delayMs??0);const{pose:a,pace:o,link:n}=this.params,r=Math.max(0,(t-this.startMs)/1e3/o),i=yt(0,1,r/_e),c=this.params.look==="sacrifice",u=xr*i*(c?-.5:1),l=r-_e;this.card.position.z=u;const f=this.card.material.uniforms;f.uPale.value=Mr*i,f.uProg.value=l<=0?0:-.03+1.06*(l/bt);const h=this.flakes.material.uniforms;if(h.uT.value=l,h.uLift.value=u,this.vortex){const p=yt(0,.16,r)*(1-yt(.85,1.55,r));this.vortex.scale.set(a.w*1.4*p,a.h*.9*p,1),this.vortex.material.uniforms.uTime.value=r,this.vortex.material.uniforms.uAlpha.value=p}if(n&&this.aimLink(n(this.host.canvasOrigin())),this.shadow){const p=2+u*.35;this.shadow.position.set(a.x+u*.3,-a.y-u*.42,0),this.shadow.scale.set(a.w+p*2,a.h+p*2,1);const v=this.shadow.material.uniforms;v.uBlur.value=p,v.uAlpha.value=.45*yt(1,10,u)*(1-yt(.1,.8,l/bt))}return n&&!this.arrived&&l>bt+Qt*Sr&&this.arrive(),l<bt+Qt*1.3}aimLink({ghost:t,holder:e}){const a=this.flakes.material.uniforms,o=t??e;o&&(a.uGhostPos.value.set(o.x,-o.y,0),a.uGhostAngle.value=-$.degToRad(o.angleDeg)),t&&(a.uGhostScale.value=t.w/this.params.pose.w),e?(a.uHolder.value.set(e.x,-e.y,e.w/2,e.h/2),a.uHolderAngle.value=-$.degToRad(e.angleDeg)):a.uHolder.value.copy(Ma)}arrive(){this.arrived=!0,this.params.onArrive()}rendered(){this.drawn||(this.drawn=!0,this.params.onFirstFrame?.())}dispose(t){this.host.scene.remove(this.card,this.flakes),this.vortex&&(this.host.scene.remove(this.vortex),this.vortex.material.dispose()),this.shadow&&(this.host.scene.remove(this.shadow),this.shadow.material.dispose()),this.plane.dispose(),this.card.material.dispose(),this.flakes.geometry.dispose(),this.flakes.material.dispose(),this.params.surface.dispose(),t?this.params.onLost?.():this.arrived||this.arrive()}}function Er(s,t){return new _r(s,t)}const Fr=110,Fe=.7,Lr=.3,Ta=new lt(.42,.39,.34),Pr={White:new lt(15787720),Blue:new lt(3832789),Black:new lt(4865877),Red:new lt(14173230),Green:new lt(4165450)},Or=new j(0,0,1),Ir=`
  attribute vec2 aVel;
  attribute float aLife;
  attribute float aSize;
  uniform float uTime;
  uniform float uDpr;
  varying float vA;
  void main() {
    float life = clamp(uTime / aLife, 0.0, 1.0);
    // Drag: fast out of the card's footprint, then drifting to a stop.
    vec2 off = aVel * (1.0 - exp(-7.0 * uTime)) / 7.0;
    vA = 1.0 - life;
    gl_PointSize = aSize * uDpr;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy + off, position.z, 1.0);
  }
`,Dr=`
  uniform vec3 uColor;
  varying float vA;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    if (dot(q, q) > 0.25) discard;
    gl_FragColor = vec4(uColor, vA * 0.75);
    #include <colorspace_fragment>
  }
`;function zr(s){const t=Ta.clone();if(!s?.length)return t;const e=new lt(0,0,0);for(const a of s)e.add(Pr[a]);return e.multiplyScalar(1/s.length),t.lerp(e,Lr)}function _a(s,t,e){const a=new ht(s,new G({vertexShader:Ir,fragmentShader:Dr,transparent:!0,depthWrite:!1,uniforms:{uTime:{value:0},uDpr:{value:e},uColor:{value:t}}}));return a.frustumCulled=!1,a.renderOrder=1,a}function Ea(s,t,e,a){const o=new dt;return o.setAttribute("position",new K(s,3)),o.setAttribute("aVel",new K(t,2)),o.setAttribute("aLife",new K(e,1)),o.setAttribute("aSize",new K(a,1)),o}const Br={warmUp(){const s=_a(Ea([0,0,1],[0,0],[1],[0]),Ta.clone(),1);return s.name="landing-dust-warmup",[s]}};class Gr{constructor(t,e,a,o,n,r){this.host=t,this.pace=o;const i=[],c=[],u=[],l=[],{w:f,h}=e,p=new ut().setFromAxisAngle(Or,-$.degToRad(e.angleDeg)),v=new j,x=2*(f+h);for(let g=0;g<r;g++){let m=Math.random()*x,M,y,R,A;m<f?[M,y,R,A]=[m-f/2,h/2,0,1]:(m-=f)<h?[M,y,R,A]=[f/2,h/2-m,1,0]:(m-=h)<f?[M,y,R,A]=[f/2-m,-h/2,0,-1]:(m-=f,[M,y,R,A]=[-f/2,-h/2+m,-1,0]);const C=140+Math.random()*260,k=(Math.random()-.5)*.9;v.set(M,y,0).applyQuaternion(p),i.push(e.x+v.x,-e.y+v.y,1),v.set((R+A*k)*C,(A-R*k)*C,0).applyQuaternion(p),c.push(v.x,v.y),u.push(.3+Math.random()*(Fe-.3)),l.push(1.2+Math.random()*1.8)}this.points=_a(Ea(i,c,u,l),zr(a),n),this.points.name="landing-dust",t.scene.add(this.points)}points;startMs=null;update(t){this.startMs??=t;const e=(t-this.startMs)/1e3/this.pace;return this.points.material.uniforms.uTime.value=e,e<Fe}dispose(){this.host.scene.remove(this.points),this.points.geometry.dispose(),this.points.material.dispose()}}function Ur(s,t,e,a,o,n=Fr){return new Gr(s,t,e,a,o,n)}const Le=300,Wr=100,Pe=100,Nr=1e4,Hr=/(?:^|;)\s*(?:transform|translate|rotate|scale|left|top|right|bottom|width|height)\s*:[^;]*/g,Oe=s=>s?.match(Hr)?.join("")??"";function Kr(s){return rs(s)?!1:s.type==="childList"||Oe(s.oldValue)!==Oe(s.target.getAttribute("style"))}const Ie=["wheel","scroll"];function Fa(s){let t=Nr,e=performance.now(),a=performance.now(),o=0,n=-1/0,r=-1/0,i=-1/0,c=!1,u=0,l;const f=new Map,h=new Set,p=()=>{i=performance.now()},v=w=>{if(!ue(w)){if(w.isPrimary)for(const[S,T]of f)T===w.pointerType&&f.delete(S);f.set(w.pointerId,w.pointerType)}},x=w=>{!os(w)&&!ue(w)&&f.delete(w.pointerId),p()},g=w=>w.code||w.key,m=w=>{w.key==="CapsLock"?p():h.add(g(w))},M=w=>{w.key==="Meta"?h.clear():w.key==="Shift"?(h.delete("ShiftLeft"),h.delete("ShiftRight"),h.delete("Shift")):h.delete(g(w)),p()},y=()=>{f.size===0&&h.size===0||(f.clear(),h.clear(),p())},R=()=>{(document.visibilityState==="hidden"||document.hidden)&&y()},A=w=>{w.buttons!==0?p():(f.delete(w.pointerId)&&p(),r=performance.now())};for(const w of Ie)window.addEventListener(w,p,{capture:!0,passive:!0});window.addEventListener("pointerdown",v,{capture:!0,passive:!0}),window.addEventListener("pointerup",x,{capture:!0,passive:!0}),window.addEventListener("pointercancel",x,{capture:!0,passive:!0}),window.addEventListener("keydown",m,{capture:!0,passive:!0}),window.addEventListener("keyup",M,{capture:!0,passive:!0}),window.addEventListener("pointermove",A,{capture:!0,passive:!0}),window.addEventListener("blur",y,{capture:!1,passive:!0}),document.addEventListener("visibilitychange",R,{capture:!0,passive:!0});const C=()=>{a=performance.now(),o=0},k=new MutationObserver(w=>{w.some(Kr)&&C()});k.observe(document.body,{childList:!0,subtree:!0,attributes:!0,attributeOldValue:!0,attributeFilter:["style"]});function E(){const w=performance.now(),{isDragging:S,diceRoll:T}=Ka.getState();return ns.getState().isPlaying||S||T||f.size>0||h.size>0?(n=w,C(),!0):w-i<Le}function _(){const w=performance.now(),S=Math.min(w-e,250);if(e=w,E()||w-n<Pe)return!1;if(t<=0)return!0;is()?C():o+=1;const T=o>=2&&(s()?w-a>=Pe:w-a>=Le&&w-r>=Wr);return T||(t-=S),T}return{quiet:()=>new Promise(w=>{if(c)return;e=performance.now();const S=()=>{E()?u=requestAnimationFrame(T):w()},T=()=>{_()?l=setTimeout(S,0):u=requestAnimationFrame(T)};u=requestAnimationFrame(T)}),dispose(){c=!0,cancelAnimationFrame(u),clearTimeout(l),k.disconnect();for(const w of Ie)window.removeEventListener(w,p,{capture:!0});window.removeEventListener("pointerdown",v,{capture:!0}),window.removeEventListener("pointerup",x,{capture:!0}),window.removeEventListener("pointercancel",x,{capture:!0}),window.removeEventListener("keydown",m,{capture:!0}),window.removeEventListener("keyup",M,{capture:!0}),window.removeEventListener("pointermove",A,{capture:!0}),window.removeEventListener("blur",y,{capture:!1}),document.removeEventListener("visibilitychange",R,{capture:!0})}}}const Vr=[zs,Br,Io,co,Tr,or,gr,ao],Jt=28,$r=5e3,jr=60;function Kt(){const s=performance.now()+$r;let t=0;return()=>(t+=1,t>=jr&&performance.now()>=s)}function Zr(s,t,e){const a=e/2/Math.tan($.degToRad(Jt/2));s.fov=Jt,s.aspect=t/e,s.position.set(t/2,-e/2,a),s.near=a*.05,s.far=a*4,s.updateProjectionMatrix()}function De(s,t){for(const[e,a]of s)a===t&&s.delete(e)}function ze(s){const t=new Wa(s);return t.colorSpace=Na,t.anisotropy=4,t.needsUpdate=!0,t}function qr(s){const t=[];return s.traverse(e=>{(e instanceof L||e instanceof ht)&&t.push(e)}),t}class Xr{constructor(t,e,a){this.canvas=t,this.renderer=e,this.callbacks=a,e.setClearColor(0,0),this.backTexture=a.backImage?ze(a.backImage):null,this.origin=t.getBoundingClientRect(),this.resizeObserver=new ResizeObserver(()=>{this.sizeDirty=!0}),this.resizeObserver.observe(t),t.addEventListener("webglcontextlost",this.handleContextLost),t.addEventListener("webglcontextrestored",this.handleContextRestored)}scene=new Ga;placeholderTexture=Ds();backTexture;camera=new Ua(Jt,1,1,1e4);active=new Set;flights=new Map;boardEffects=new Map;resizeObserver;warmUpObjects=null;turns=null;fencesSignal=!0;pixelRatio=1;origin;raf=0;sizeDirty=!0;contextLost=!1;async start(t){this.turns=t;try{await this.prepare(t)}catch(e){if(this.renderer.getContext().isContextLost())return;console.error("card VFX warm-up failed",e),this.dispose(),this.callbacks.onFailed();return}this.endWarmUp(),this.callbacks.onReady(this)}endWarmUp(){this.turns?.dispose(),this.turns=null}async prepare(t){await t.quiet();const e=this.renderer.getContext();this.applySize(),this.warmUpObjects||(this.warmUpObjects=Vr.flatMap(r=>r.warmUp(this)),this.scene.add(...this.warmUpObjects));for(const r of this.warmUpObjects)r.visible=!1;const a=this.warmUpObjects.flatMap(r=>qr(r).map(i=>({root:r,object:i})));for(const{object:r}of a)r.visible=!1,r.frustumCulled=!1;this.backTexture&&this.renderer.initTexture(this.backTexture),await this.gpuCaughtUp(e,t);const o=r=>this.renderer.compile(r,this.camera,this.scene),n=e.getExtension("KHR_parallel_shader_compile");if(n){for(const{object:c}of a)o(c),await t.quiet();const r=new Set((this.renderer.info.programs??[]).map(({program:c})=>c));let i=Kt();for(;r.size>0;){await t.quiet();for(const c of r)e.getProgramParameter(c,n.COMPLETION_STATUS_KHR)&&(r.delete(c),i=Kt());if(i())break}}else o(a[0].object),await this.gpuCaughtUp(e,t);for(const[r,{root:i,object:c}]of a.entries()){i.visible=c.visible=!0,this.renderer.render(this.scene,this.camera),i.visible=c.visible=!1;const u=a[r+1];u&&!n&&o(u.object),await this.gpuCaughtUp(e,t)}}async gpuCaughtUp(t,e){const a=this.fencesSignal?t.fenceSync(t.SYNC_GPU_COMMANDS_COMPLETE,0):null;t.flush();const o=Kt();for(;await e.quiet(),!(!a||t.getSyncParameter(a,t.SYNC_STATUS)===t.SIGNALED);)if(o()){this.fencesSignal=!1;break}a&&t.deleteSync(a)}handleContextLost=()=>{this.contextLost=!0,this.endWarmUp(),cancelAnimationFrame(this.raf),this.raf=0;for(const t of this.flights.values())t.contextLost();this.disposeEffects(),this.canvas.style.visibility="hidden",this.callbacks.onContextLost()};handleContextRestored=()=>{this.contextLost=!1,this.fencesSignal=!0,this.callbacks.onContextRestored(),this.start(Fa(this.callbacks.effectMissed))};frame=t=>{this.raf=0,this.sizeDirty&&this.applySize(),this.origin=this.canvas.getBoundingClientRect();for(const a of this.active)a.update(t)||(this.active.delete(a),a.dispose(!1),De(this.flights,a),De(this.boardEffects,a));this.renderer.render(this.scene,this.camera);for(const a of this.active)a.rendered?.();const e=this.active.size>0;this.canvas.style.visibility=e?"visible":"hidden",e&&!this.raf&&(this.raf=requestAnimationFrame(this.frame))};applySize(){const{width:t,height:e}=this.canvas.getBoundingClientRect(),a=Math.max(1,t),o=Math.max(1,e);this.renderer.setSize(a,o,!1),Zr(this.camera,a,o),this.sizeDirty=!1}disposeEffects(){for(const t of this.active)t.dispose(!0);this.active.clear(),this.flights.clear(),this.boardEffects.clear()}canvasOrigin(){return this.origin}setPixelRatio(t){this.pixelRatio=t,this.renderer.setPixelRatio(t)}uploadFace(t){const e=ze(t);return this.renderer.initTexture(e),e}sleeveTextures=new Map;releaseSleeveTexture(t){const e=this.sleeveTextures.get(t);if(!e)return;this.sleeveTextures.delete(t);const{element:a,image:o}=e;a.onload=null,a.onerror=null,a.removeAttribute("src"),o.texture?.dispose(),o.texture=null,o.loading=!1}loadFlightBack(t,e,a,o){const n=Va(t,e,a,o);if(!t||!n)return;const r={seat:t.seat,...n===o&&{local:!0}},i=this.sleeveTextures.get(n);if(i)return{...r,image:i.image};const c=new Image,u={loading:!0,texture:null};return this.sleeveTextures.set(n,{element:c,image:u}),c.onload=()=>{const l=this.uploadFace(c);if(r.local){const f=c.naturalWidth/c.naturalHeight,h=488/680;l.repeat.set(Math.min(1,h/f),Math.min(1,f/h))}u.texture=l,u.loading=!1},c.onerror=()=>{u.loading=!1},c.src=n,{...r,image:u}}hasBack(){return this.backTexture!==null}hasFlight(t){return this.flights.get(t)?.isReleased()===!1}dropReleasedFlight(t){const e=this.flights.get(t);e?.isReleased()&&(this.active.delete(e),e.dispose(!0),this.flights.delete(t))}startCardFlight(t){const{objectId:e}=t,a=this.flights.get(e),o=!t.board&&a&&!a.isReleased()?a:void 0,n=o?.currentState()??(t.from&&Fs(t.from,t.flip,!t.board));if(!n)return!1;const{departureBack:r,arrivalBack:i,viewer:c,showOpponentsSleeves:u,departureLocalImage:l,arrivalLocalImage:f,landingColors:h,...p}=t,v=p.draw||!p.front||p.flip!=="none"||n.flip!==0;let x,g;if(v){if(o){const A=o.shownBack();A&&(A.seat===c||u&&!A.local)&&(x=A)}else x=this.loadFlightBack(r,c,u,l);g=this.loadFlightBack(i,c,u,f)}a&&(this.active.delete(a),a.dispose(!0));const m=t.route.to==="Battlefield"&&t.tier==="full",M=t.board?.mode==="resolve-permanent",y=A=>this.add(Ur(this,R.currentState(),h,t.pace,this.pixelRatio,A)),R=Ns(this,{...p,from:n,back:this.backTexture,startBack:x,endBack:g,onTouchdown:A=>{m&&A.dust&&y(A.specks)},onRelease:A=>{if(A==="land"&&m&&!M){const C=Ge(e);C.dust&&y(C.specks)}t.onRelease(A)}});return this.flights.set(e,R),this.add(R),!0}startShatter({objectId:t,...e}){this.addBoardEffect(t,zo(this,{...e,pixelRatio:this.pixelRatio}))}startBurn({objectId:t,...e}){this.addBoardEffect(t,uo(this,e))}startDissolve({objectId:t,...e}){this.addBoardEffect(t,Er(this,{...e,pixelRatio:this.pixelRatio}))}startDamageStrike(t){const{strike:e,hit:a,impact:o}=er(this,t);return this.add(e),a&&t.hit&&(this.addBoardEffect(t.hit.objectId,a),t.hit.atRest&&a.showAtRest()),o}startDamageBlow(t){this.add(ar(this,t))}startDamageKnockback({objectId:t,atRest:e,...a}){const o=sr(this,a);this.addBoardEffect(t,o),e&&o.showAtRest()}startCounterRipple(t){this.add(mr(this,t))}startBoardSweep(t){this.add(eo(this,t))}startLifeChange(t){this.add(dr(this,t))}startCounterChange(t){this.add(hr(this,t))}addBoardEffect(t,e){const a=this.boardEffects.get(t);a&&(this.active.delete(a),a.dispose(!0)),this.boardEffects.set(t,e),this.add(e)}add(t){this.active.add(t),!this.raf&&!this.contextLost&&(this.raf=requestAnimationFrame(this.frame))}dispose(){this.endWarmUp(),this.canvas.removeEventListener("webglcontextlost",this.handleContextLost),this.canvas.removeEventListener("webglcontextrestored",this.handleContextRestored),this.resizeObserver.disconnect(),cancelAnimationFrame(this.raf),this.raf=0,this.disposeEffects();const t=new Set,e=new Set;for(const a of this.warmUpObjects??[])a.traverse(o=>{if(!(!(o instanceof L)&&!(o instanceof ht))){t.add(o.geometry);for(const n of Array.isArray(o.material)?o.material:[o.material])e.add(n)}});for(const a of t)a.dispose();for(const a of e)a.dispose();this.placeholderTexture.dispose(),this.backTexture?.dispose();for(const a of this.sleeveTextures.keys())this.releaseSleeveTexture(a);this.scene.clear(),this.warmUpObjects=null,this.renderer.dispose(),this.renderer.forceContextLoss()}}function oi(s,t){let e=null;const a=Fa(t.effectMissed);return a.quiet().then(()=>{let o;try{o=new Ba({canvas:s,alpha:!0,antialias:!1,powerPreference:"low-power"})}catch{a.dispose(),t.onFailed();return}e=new Xr(s,o,t),e.start(a)}),()=>{e?e.dispose():a.dispose()}}export{$r as ANSWER_MAX_MS,jr as ANSWER_MIN_LOOKS,Vr as SCENE_EFFECT_KINDS,Zr as fitPixelCamera,oi as initCardVfxScene};
