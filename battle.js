// Cosmic Armada Gambit — Self-Contained Cinematic WebGL2 + Canvas 2D Battle VFX Engine
// Strictly 2D top-down. Zero external CDNs/dependencies. Zero chess/multiplayer interference.
// Preserves all 30 unique piece maneuvers, 120 Hz fixed-step physics, single-strike beams
// (with solid beams exclusively for King Judgment Lance & Shield Reflect), and Bishop science beams.
(function(global){
'use strict';

// ============================================================================
// TUNABLE VFX CONFIGURATION (single source of truth for quality & artistic tuning)
// ============================================================================
const EFFECTS_QUALITY='high'; // 'low' | 'medium' | 'high'

const EFFECTS={
 quality:EFFECTS_QUALITY,
 autoDowngrade:{
  enabled:true,
  emaThresholdMs:9.0,       // Step down if EMA frame cost stays above ~9 ms
  sustainSeconds:1.0        // for ~1 second during combat (never step back up mid-battle)
 },
 toggles:{
  dynamicLighting:true,
  bloom:true,
  lensFlares:true,
  plasmaLeak:true,
  hullCracks:true,
  hullShatter:true,
  thrusterWakes:false,
  torpedoTrails:true,
  shockwaves:true,
  chromaticAberration:true,
  exposurePulse:true,
  vignette:true,
  filmGrain:true,
  dustMotes:true,
  webglPostProcess:true
 },
 tiers:{
  low:{
   maxParticles:700,
   maxLights:10,
   maxFlares:4,
   fragmentCount:8,
   bloomScale:0.25,
   bloomPasses:1,
   bloomUpdateRate:2,       // update bloom every 2 frames
   postProcess:false
  },
  medium:{
   maxParticles:1400,
   maxLights:18,
   maxFlares:8,
   fragmentCount:13,
   bloomScale:0.35,
   bloomPasses:2,
   bloomUpdateRate:1,
   postProcess:true
  },
  high:{
   maxParticles:2400,
   maxLights:28,
   maxFlares:14,
   fragmentCount:18,
   bloomScale:0.50,
   bloomPasses:3,           // 1/2, 1/4, 1/8 mip pyramid
   bloomUpdateRate:1,
   postProcess:true
  }
 },
 combatPaceScale:0.90,
 bloom:{
  strength:0.40,
  threshold:0.50,
  resolutionScale:0.50
 },
 flares:{
  sizeScale:1.0,
  brightness:0.72,
  ghostCount:4              // 3 to 6 chromatic ghost circles/rings along center axis
 },
 lighting:{
  radiusScale:1.0,
  intensity:0.88,
  lightMapStrength:0.56,
  ambientDarkness:0.24,
  contactHighlightStrength:0.54
 },
 plasma:{
  startBeforeExplosion:3.5, // defender vents faction plasma ~3.5s before explosionTime
  intensity:1.0,
  hullCrackIntensity:0.92
 },
 thrusters:{
  wakeStrength:0.46,
  maxTrailNodes:12
 },
 explosion:{
  sizeScale:1.0,
  fireballIntensity:1.0,
  shockwaveStrength:1.0
 },
 postProcess:{
  chromaticAberrationAmount:5.5,
  exposurePulseAmount:0.44,
  vignetteAmount:0.30,
  grainAmount:0.045
 }
};

// ============================================================================
// SIMULATION & MANEUVER TIMING CONSTANTS (DO NOT ALTER GAMEPLAY OUTCOMES)
// ============================================================================
const PROFILES={
 p:{duration:5.9,speed:1.42,torpedo:'photon'},
 n:{duration:6.8,speed:1.10,torpedo:'quantum'},
 r:{duration:7.4,speed:1.25,torpedo:'photon'},
 b:{duration:7.4,speed:1.00,torpedo:'quantum'},
 q:{duration:8.5,speed:1.18,torpedo:'quantum'},
 k:{duration:8.5,speed:0.72,torpedo:'photon'}
};

const MANEUVER_POOLS={
 p:['pawn_strafe','pawn_circle','pawn_figure_eight','pawn_scissor_cross','pawn_hit_and_run'],
 n:['knight_shield_break','knight_wide_spread','knight_high_yield','knight_cascade','knight_pincer'],
 r:['rook_star','rook_sulu','rook_escort_sweep','rook_wingman_slash','rook_broadside_orbit'],
 b:['bishop_tachyon','bishop_gravity_well','bishop_subspace_wave','bishop_temporal_rift','bishop_resonance_pulse'],
 q:['queen_multi_lattice','queen_quantum_rain','queen_sovereign_spiral','queen_feint_pierce','queen_apex_broadside'],
 k:['king_tractor_lance','king_dreadnought_crush','king_converging_broadside','king_shield_reflect','king_judgment_lance']
};

const MANEUVER_DURATIONS={
 pawn_strafe:5.6,
 pawn_circle:5.8,
 pawn_figure_eight:6.0,
 pawn_scissor_cross:5.9,
 pawn_hit_and_run:6.2,
 knight_shield_break:6.6,
 knight_wide_spread:6.8,
 knight_high_yield:6.7,
 knight_cascade:7.0,
 knight_pincer:6.8,
 rook_star:7.2,
 rook_sulu:7.5,
 rook_escort_sweep:7.4,
 rook_wingman_slash:7.3,
 rook_broadside_orbit:7.6,
 bishop_tachyon:7.2,
 bishop_gravity_well:7.6,
 bishop_subspace_wave:7.3,
 bishop_temporal_rift:7.5,
 bishop_resonance_pulse:7.4,
 queen_multi_lattice:8.4,
 queen_quantum_rain:8.2,
 queen_sovereign_spiral:8.8,
 queen_feint_pierce:8.3,
 queen_apex_broadside:8.6,
 king_tractor_lance:8.5,
 king_dreadnought_crush:8.6,
 king_converging_broadside:8.2,
 king_shield_reflect:8.4,
 king_judgment_lance:8.8
};

const SIZES={p:25,n:65,b:65,r:45,q:120,k:120};
const SCIENCE_BEAM_TYPES=new Set(['tachyon','graviton','subspace','temporal','resonance']);
const isBeamType=t=>t==='phaser'||t==='white_gold_hyper'||SCIENCE_BEAM_TYPES.has(t);

const WEAPONS={
 phaser:{color:'#ff8c2b',mid:'#ffb84d',core:'#ffffff',duration:0.26,sound:'playPhaser'},
 pulse:{color:'#ff8c2b',mid:'#ffb84d',core:'#ffffff',duration:0.24,sound:'playPhaser'},
 photon:{color:'#ff381f',mid:'#ff8533',core:'#ffffff',duration:0.42,sound:'playPhotonTorpedo'},
 quantum:{color:'#60cfff',mid:'#a5e8ff',core:'#ffffff',duration:0.44,sound:'playQuantumTorpedo'},
 tachyon:{color:'#a855f7',mid:'#d8b4fe',core:'#ffffff',duration:0.28,sound:'playPhaser'},
 graviton:{color:'#c084fc',mid:'#e9d5ff',core:'#ffffff',duration:0.28,sound:'playPhaser'},
 subspace:{color:'#38bdf8',mid:'#bae6fd',core:'#ffffff',duration:0.26,sound:'playPhaser'},
 temporal:{color:'#67e8f9',mid:'#a78bfa',core:'#ffffff',duration:0.26,sound:'playPhaser'},
 resonance:{color:'#c4b5fd',mid:'#fef08a',core:'#ffffff',duration:0.26,sound:'playPhaser'},
 white_gold_hyper:{color:'#fde047',mid:'#fef08a',core:'#ffffff',duration:0.75,sound:'playPhaser'}
};

const SIM_HZ=120;
const STEP=1/SIM_HZ;
const MAX_STEPS_PER_FRAME=12;
const BEAM_GROW_TIME=4/SIM_HZ;
const BEAM_FADE_TIME=6/SIM_HZ;
const SPARK_INTERVAL=6/SIM_HZ;
const MAX_BEAM_STEP_ANGLE=15*Math.PI/180;
const GLIDE_DURATION=0.42;
const HARD_PARTICLE_CAP=2400;

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const random=(a,b)=>a+Math.random()*(b-a);
const choose=list=>list[Math.floor(Math.random()*list.length)];
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const lerpAngle=(a,b,t)=>a+wrap(b-a)*t;

function smooth(v){
 const t=clamp(v,0,1);
 return t*t*t*(10+t*(-15+6*t));
}

function hash2(x,y){
 const n=Math.sin(x*127.1+y*311.7)*43758.5453123;
 return n-Math.floor(n);
}

function valueNoise1(x){
 const i=Math.floor(x);
 const f=x-i;
 const u=f*f*(3-2*f);
 return lerp(hash2(i,0),hash2(i+1,0),u);
}

function parseHex(hex){
 if(typeof hex!=='string')return {r:255,g:160,b:80};
 let h=hex.replace('#','').trim();
 if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
 const n=parseInt(h,16);
 if(!Number.isFinite(n))return {r:255,g:160,b:80};
 return {r:(n>>16)&255,g:(n>>8)&255,b:n&255};
}

function mixRgb(a,b,t){
 return `rgb(${Math.round(lerp(a.r,b.r,t))},${Math.round(lerp(a.g,b.g,t))},${Math.round(lerp(a.b,b.b,t))})`;
}

function rgbaStr(c,a){
 return `rgba(${c.r},${c.g},${c.b},${clamp(a,0,1).toFixed(3)})`;
}

function polynomial(p0,v0,a0,p1,v1,a1,duration){
 const T=Math.max(1e-4,duration);
 const c0=p0,c1=v0*T,c2=a0*T*T/2;
 const d=p1-c0-c1-c2,v=v1*T-c1-2*c2,a=a1*T*T-2*c2;
 return [c0,c1,c2,10*d-4*v+a/2,-15*d+7*v-a,6*d-3*v+a/2];
}

function evaluate(c,u,T){
 const p=c[0]+u*(c[1]+u*(c[2]+u*(c[3]+u*(c[4]+u*c[5]))));
 const v=(c[1]+u*(2*c[2]+u*(3*c[3]+u*(4*c[4]+u*5*c[5]))))/T;
 const a=(2*c[2]+u*(6*c[3]+u*(12*c[4]+u*20*c[5])))/(T*T);
 return {p,v,a};
}

function curve(start,end,T){
 return {
  T:Math.max(1e-4,T),
  x:polynomial(start.x,start.vx||0,start.ax||0,end.x,end.vx||0,end.ax||0,T),
  y:polynomial(start.y,start.vy||0,start.ay||0,end.y,end.vy||0,end.ay||0,T)
 };
}

function sampleCurve(c,time){
 const u=clamp(time/c.T,0,1);
 const x=evaluate(c.x,u,c.T);
 const y=evaluate(c.y,u,c.T);
 return {x:x.p,y:y.p,vx:x.v,vy:y.v,ax:x.a,ay:y.a};
}

// ============================================================================
// SELF-CONTAINED WEBGL2 POST-PROCESS SHADER PIPELINE (HIGH/MED TIER OVERLAY)
// Runs fractal explosion bloom, shockwave refraction distortion, RGB split,
// exposure pulse, combat vignette & animated film grain — falls back to Canvas 2D.
// ============================================================================
class WebGLPostPipeline{
 constructor(baseCanvas){
  this.baseCanvas=baseCanvas;
  this.glCanvas=null;
  this.gl=null;
  this.program=null;
  this.sceneTex=null;
  this.vao=null;
  this.uLoc={};
  this.ready=false;
  this.failed=false;
  this._init();
 }

 _init(){
  if(typeof document==='undefined'||!this.baseCanvas||!this.baseCanvas.parentNode){
   this.failed=true;
   return;
  }
  try{
   const c=document.createElement('canvas');
   c.dataset.webglPost='true';
   c.style.position='absolute';
   c.style.top='0';
   c.style.left='0';
   c.style.width='100%';
   c.style.height='100%';
   c.style.pointerEvents='none';
   c.style.zIndex='26';
   c.style.display='none';

   const gl=c.getContext('webgl2',{
    alpha:true,
    premultipliedAlpha:true,
    antialias:false,
    depth:false,
    stencil:false,
    powerPreference:'high-performance'
   });
   if(!gl){
    this.failed=true;
    return;
   }

   const vs=`#version 300 es
   in vec2 aPos;
   out vec2 vUv;
   void main(){
    vUv=aPos*0.5+0.5;
    gl_Position=vec4(aPos,0.0,1.0);
   }`;

   const fs=`#version 300 es
   precision highp float;
   in vec2 vUv;
   out vec4 outColor;
   uniform sampler2D uScene;
   uniform vec2 uTexel;
   uniform float uTime;
   uniform float uBloomStrength;
   uniform float uBloomThresh;
   uniform float uChromatic;
   uniform float uExposure;
   uniform float uVignette;
   uniform float uGrain;
   uniform vec2 uShockCenter;
   uniform float uShockRadius;
   uniform float uShockAmp;
   uniform float uAspect;

   float rand(vec2 p){
    return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);
   }

   void main(){
    vec2 uv=vec2(vUv.x,1.0-vUv.y);

    // Shockwave refractive UV distortion ring (pure 2D screen-space ripple)
    if(uShockAmp>0.0001 && uShockRadius>0.001){
     vec2 d=(uv-uShockCenter)*vec2(uAspect,1.0);
     float dist=length(d);
     float ring=exp(-pow((dist-uShockRadius)*22.0,2.0));
     vec2 dir=dist>0.0001?d/dist:vec2(0.0);
     uv-=vec2(dir.x/max(0.001,uAspect),dir.y)*ring*uShockAmp;
    }

    // Subtle RGB chromatic aberration on bright impacts & explosions
    vec2 ca=vec2(uChromatic*uTexel.x,uChromatic*0.28*uTexel.y);
    vec4 base=texture(uScene,uv);
    vec4 sR=texture(uScene,clamp(uv+ca,0.0,1.0));
    vec4 sB=texture(uScene,clamp(uv-ca,0.0,1.0));
    vec3 col=vec3(sR.r,base.g,sB.b);
    float a=max(base.a,max(sR.a,sB.a)*0.85);

    // Fast 9-tap GPU bloom pass over bright pixels (premultiplied HDR glow)
    if(uBloomStrength>0.001){
     vec3 bSum=vec3(0.0);
     vec2 o=uTexel*3.2;
     vec2 offs[8]=vec2[8](
      vec2(o.x,0.0),vec2(-o.x,0.0),vec2(0.0,o.y),vec2(0.0,-o.y),
      vec2(o.x,o.y),vec2(-o.x,o.y),vec2(o.x,-o.y),vec2(-o.x,-o.y)
     );
     for(int i=0;i<8;i++){
      vec4 s=texture(uScene,clamp(uv+offs[i],0.0,1.0));
      float l=dot(s.rgb,vec3(0.299,0.587,0.114));
      bSum+=s.rgb*smoothstep(uBloomThresh,1.0,l);
     }
     col+=bSum*(0.125*uBloomStrength);
    }

    // Gentle exposure boost on large detonations
    col*=(1.0+uExposure);

    // Scrolled animated film grain over lit areas (premultiplied by pixel alpha)
    if(uGrain>0.0001){
     float g=rand(floor(uv*320.0)+fract(uTime*19.3))-0.5;
     col+=g*uGrain*a;
    }

    // Soft combat vignette (kept light so board & pieces remain crisp)
    float vig=smoothstep(0.35,0.95,length(vUv-0.5)*1.32)*uVignette;
    float outAlpha=clamp(a+vig*0.42*(1.0-a),0.0,1.0);
    col*=1.0-vig*0.45;

    outColor=vec4(clamp(col,0.0,1.0),outAlpha);
   }`;

   const compile=(type,src)=>{
    const sh=gl.createShader(type);
    gl.shaderSource(sh,src);
    gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
     gl.deleteShader(sh);
     return null;
    }
    return sh;
   };

   const vSh=compile(gl.VERTEX_SHADER,vs);
   const fSh=compile(gl.FRAGMENT_SHADER,fs);
   if(!vSh||!fSh){this.failed=true;return;}

   const prog=gl.createProgram();
   gl.attachShader(prog,vSh);
   gl.attachShader(prog,fSh);
   gl.linkProgram(prog);
   gl.deleteShader(vSh);
   gl.deleteShader(fSh);
   if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){
    gl.deleteProgram(prog);
    this.failed=true;
    return;
   }

   const vao=gl.createVertexArray();
   gl.bindVertexArray(vao);
   const buf=gl.createBuffer();
   gl.bindBuffer(gl.ARRAY_BUFFER,buf);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
   const loc=gl.getAttribLocation(prog,'aPos');
   gl.enableVertexAttribArray(loc);
   gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
   gl.bindVertexArray(null);

   const tex=gl.createTexture();
   gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);

   this.glCanvas=c;
   this.gl=gl;
   this.program=prog;
   this.vao=vao;
   this.vbo=buf;
   this.sceneTex=tex;

   for(const name of ['uScene','uTexel','uTime','uBloomStrength','uBloomThresh','uChromatic','uExposure','uVignette','uGrain','uShockCenter','uShockRadius','uShockAmp','uAspect']){
    this.uLoc[name]=gl.getUniformLocation(prog,name);
   }

   this.baseCanvas.parentNode.insertBefore(c,this.baseCanvas.nextSibling);
   c.addEventListener('webglcontextlost',e=>{e.preventDefault();this.failed=true;this.hide();});
   this.ready=true;
  }catch(e){
   this.failed=true;
  }
 }

 syncSize(w,h){
  if(!this.ready||!this.glCanvas)return;
  if(this.glCanvas.width!==w||this.glCanvas.height!==h){
   this.glCanvas.width=w;
   this.glCanvas.height=h;
  }
 }

 hide(){
  if(!this.glCanvas)return;
  this.glCanvas.style.display='none';
  if(this.gl&&!this.failed){
   this.gl.viewport(0,0,this.glCanvas.width,this.glCanvas.height);
   this.gl.clearColor(0,0,0,0);
   this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }
 }

 composite(sourceCanvas,params){
  if(!this.ready||this.failed)return false;
  const gl=this.gl;
  const w=sourceCanvas.width,h=sourceCanvas.height;
  if(!w||!h)return false;
  this.syncSize(w,h);
  if(this.glCanvas.style.display!=='block')this.glCanvas.style.display='block';

  gl.viewport(0,0,w,h);
  gl.clearColor(0,0,0,0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.BLEND);

  gl.useProgram(this.program);
  gl.bindVertexArray(this.vao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,this.sceneTex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sourceCanvas);

  gl.uniform1i(this.uLoc.uScene,0);
  gl.uniform2f(this.uLoc.uTexel,1/w,1/h);
  gl.uniform1f(this.uLoc.uTime,params.time||0);
  gl.uniform1f(this.uLoc.uBloomStrength,params.bloomStrength||0);
  gl.uniform1f(this.uLoc.uBloomThresh,params.bloomThreshold||0.42);
  gl.uniform1f(this.uLoc.uChromatic,params.chromatic||0);
  gl.uniform1f(this.uLoc.uExposure,params.exposure||0);
  gl.uniform1f(this.uLoc.uVignette,params.vignette||0);
  gl.uniform1f(this.uLoc.uGrain,params.grain||0);
  gl.uniform2f(this.uLoc.uShockCenter,params.shockX||0.5,params.shockY||0.5);
  gl.uniform1f(this.uLoc.uShockRadius,params.shockRadius||0);
  gl.uniform1f(this.uLoc.uShockAmp,params.shockAmp||0);
  gl.uniform1f(this.uLoc.uAspect,w/Math.max(1,h));

  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.bindVertexArray(null);
  return true;
 }
}

// ============================================================================
// MAIN BATTLE ENGINE
// ============================================================================
class BattleEngine{
 constructor(canvas,onShake){
  this.canvas=null;
  this.ctx=null;
  this.viewWidth=0;
  this.viewHeight=0;
  this.onShake=onShake||(()=>{});
  this.activeBattle=null;
  this.activeGlide=null;
  this.factionResolver=null;

  // Offscreen render targets for light map, multi-pass bloom pyramid & scene composition
  this.sceneCanvas=null;
  this.sceneCtx=null;
  this.glowCanvas=null;
  this.glowCtx=null;
  this.bloomMips=[];
  this.lightCanvas=null;
  this.lightCtx=null;
  this.shipMaskCanvas=null;
  this.shipMaskCtx=null;

  this.atlasCell=0;
  this.atlas=null;
  this.factionSpriteCache=new Map();
  this.shipCaptureCache=new Map();
  this.grainPattern=null;

  this.webglPost=null;
  this.runtimeQuality=EFFECTS.quality||'high';
  this.frameCount=0;

  if(canvas)this.setCanvas(canvas);
 }

 setCanvas(canvas,width,height){
  this.canvas=canvas;
  this.ctx=canvas?canvas.getContext('2d'):null;
  this.viewWidth=width||(canvas&&(canvas.clientWidth||canvas.width))||0;
  this.viewHeight=height||(canvas&&(canvas.clientHeight||canvas.height))||0;
  if(this.ctx&&this.viewWidth&&this.viewHeight){
   this.ctx.setTransform(canvas.width/this.viewWidth,0,0,canvas.height/this.viewHeight,0,0);
  }
  this._ensureOffscreenBuffers();
  if(this.webglPost&&this.webglPost.baseCanvas!==canvas){
   if(this.webglPost.glCanvas&&this.webglPost.glCanvas.parentNode){
    this.webglPost.glCanvas.parentNode.removeChild(this.webglPost.glCanvas);
   }
   this.webglPost=null;
  }
  if(canvas&&!this.webglPost&&EFFECTS.toggles.webglPostProcess&&typeof document!=='undefined'){
   this.webglPost=new WebGLPostPipeline(canvas);
  }
  if(this.webglPost&&canvas){
   this.webglPost.syncSize(canvas.width,canvas.height);
  }
 }

 setFactionResolver(resolver){
  this.factionResolver=typeof resolver==='function'?resolver:null;
 }

 _getTierConfig(b){
  const q=(b&&b.qualityTier)||this.runtimeQuality||EFFECTS.quality||'high';
  return EFFECTS.tiers[q]||EFFECTS.tiers.high;
 }

 _ensureOffscreenBuffers(){
  if(typeof document==='undefined'||!this.viewWidth||!this.viewHeight)return;
  const cw=(this.canvas&&this.canvas.width)||Math.max(64,Math.round(this.viewWidth));
  const ch=(this.canvas&&this.canvas.height)||Math.max(64,Math.round(this.viewHeight));
  const vw=Math.max(64,Math.round(this.viewWidth));
  const vh=Math.max(64,Math.round(this.viewHeight));

  if(!this.sceneCanvas){
   this.sceneCanvas=document.createElement('canvas');
   this.sceneCtx=this.sceneCanvas.getContext('2d');
  }
  if(this.sceneCanvas.width!==cw||this.sceneCanvas.height!==ch){
   this.sceneCanvas.width=cw;
   this.sceneCanvas.height=ch;
  }

  if(!this.glowCanvas){
   this.glowCanvas=document.createElement('canvas');
   this.glowCtx=this.glowCanvas.getContext('2d');
  }
  const gw=Math.max(64,Math.round(vw*EFFECTS.bloom.resolutionScale));
  const gh=Math.max(64,Math.round(vh*EFFECTS.bloom.resolutionScale));
  if(this.glowCanvas.width!==gw||this.glowCanvas.height!==gh){
   this.glowCanvas.width=gw;
   this.glowCanvas.height=gh;
  }

  // 3-level mip pyramid: 1/2, 1/4, 1/8 of glow buffer
  const scales=[0.5,0.25,0.125];
  for(let i=0;i<3;i++){
   if(!this.bloomMips[i]){
    const mc=document.createElement('canvas');
    this.bloomMips[i]={canvas:mc,ctx:mc.getContext('2d')};
   }
   const mw=Math.max(24,Math.round(gw*scales[i]));
   const mh=Math.max(24,Math.round(gh*scales[i]));
   if(this.bloomMips[i].canvas.width!==mw||this.bloomMips[i].canvas.height!==mh){
    this.bloomMips[i].canvas.width=mw;
    this.bloomMips[i].canvas.height=mh;
   }
  }

  // Reduced-resolution 1/4 dynamic light-map buffer
  if(!this.lightCanvas){
   this.lightCanvas=document.createElement('canvas');
   this.lightCtx=this.lightCanvas.getContext('2d');
  }
  const lw=Math.max(48,Math.round(vw*0.25));
  const lh=Math.max(48,Math.round(vh*0.25));
  if(this.lightCanvas.width!==lw||this.lightCanvas.height!==lh){
   this.lightCanvas.width=lw;
   this.lightCanvas.height=lh;
  }

  // Offscreen ship silhouette contact-light / crack mask buffer
  if(!this.shipMaskCanvas){
   this.shipMaskCanvas=document.createElement('canvas');
   this.shipMaskCanvas.width=192;
   this.shipMaskCanvas.height=192;
   this.shipMaskCtx=this.shipMaskCanvas.getContext('2d');
  }
 }

 // Pre-render shared procedural grayscale/white sprites once per cell size (zero per-frame gradients)
 _ensureAtlas(cell){
  if(typeof document==='undefined')return null;
  if(this.atlas&&Math.abs(this.atlasCell-cell)<1.5)return this.atlas;
  this.atlasCell=cell;

  const mk=(w,h,fn)=>{
   const c=document.createElement('canvas');
   c.width=w;c.height=h;
   fn(c.getContext('2d'),w,h);
   return c;
  };

  // Smooth exponential light halo sprite
  const lightHalo=mk(128,128,(g,w,h)=>{
   const gr=g.createRadialGradient(64,64,1,64,64,64);
   gr.addColorStop(0,'rgba(255,255,255,1)');
   gr.addColorStop(0.18,'rgba(255,255,255,0.68)');
   gr.addColorStop(0.45,'rgba(255,255,255,0.24)');
   gr.addColorStop(0.75,'rgba(255,255,255,0.05)');
   gr.addColorStop(1,'rgba(255,255,255,0)');
   g.fillStyle=gr;
   g.fillRect(0,0,w,h);
  });

  // Cloudy multi-lobe smoke & plasma wisp sprite
  const softPuff=mk(96,96,(g,w,h)=>{
   const blobs=[[48,48,32,0.55],[36,42,22,0.35],[58,44,20,0.32],[44,58,21,0.34],[54,36,18,0.28]];
   for(const [bx,by,br,ba] of blobs){
    const gr=g.createRadialGradient(bx,by,1,bx,by,br);
    gr.addColorStop(0,`rgba(255,255,255,${ba})`);
    gr.addColorStop(0.55,`rgba(255,255,255,${ba*0.4})`);
    gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr;
    g.beginPath();g.arc(bx,by,br,0,Math.PI*2);g.fill();
   }
  });

  // Twinkling 4-point diffraction star glint sprite
  const starGlint=mk(128,128,(g)=>{
   g.translate(64,64);
   for(let i=0;i<4;i++){
    g.save();
    g.rotate(i*Math.PI/2);
    const sg=g.createLinearGradient(0,0,60,0);
    sg.addColorStop(0,'rgba(255,255,255,1)');
    sg.addColorStop(0.3,'rgba(255,255,255,0.65)');
    sg.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=sg;
    g.beginPath();g.moveTo(0,-3.2);g.lineTo(60,0);g.lineTo(0,3.2);g.closePath();g.fill();
    g.restore();
   }
   const cg=g.createRadialGradient(0,0,0,0,0,18);
   cg.addColorStop(0,'rgba(255,255,255,1)');
   cg.addColorStop(1,'rgba(255,255,255,0)');
   g.fillStyle=cg;
   g.beginPath();g.arc(0,0,18,0,Math.PI*2);g.fill();
  });

  // 8-spike photon starburst sprite
  const starburst=mk(128,128,(g)=>{
   g.translate(64,64);
   for(let i=0;i<8;i++){
    g.save();
    g.rotate(i*Math.PI/4);
    const len=i%2===0?56:36;
    const sg=g.createLinearGradient(0,0,len,0);
    sg.addColorStop(0,'rgba(255,255,255,1)');
    sg.addColorStop(0.45,'rgba(255,220,160,0.68)');
    sg.addColorStop(1,'rgba(255,120,40,0)');
    g.fillStyle=sg;
    g.beginPath();g.moveTo(0,-3.5);g.lineTo(len,0);g.lineTo(0,3.5);g.closePath();g.fill();
    g.restore();
   }
  });

  // Horizontal anamorphic flare streak sprite
  const anamorphicStreak=mk(256,48,(g,w,h)=>{
   const hg=g.createLinearGradient(0,24,256,24);
   hg.addColorStop(0,'rgba(255,255,255,0)');
   hg.addColorStop(0.2,'rgba(255,255,255,0.28)');
   hg.addColorStop(0.5,'rgba(255,255,255,1)');
   hg.addColorStop(0.8,'rgba(255,255,255,0.28)');
   hg.addColorStop(1,'rgba(255,255,255,0)');
   g.fillStyle=hg;
   g.fillRect(0,21,w,6);
   const vg=g.createRadialGradient(128,24,1,128,24,22);
   vg.addColorStop(0,'rgba(255,255,255,0.95)');
   vg.addColorStop(1,'rgba(255,255,255,0)');
   g.fillStyle=vg;
   g.fillRect(96,0,64,h);
  });

  // Lens flare dispersion halo ring sprite
  const flareRing=mk(128,128,(g)=>{
   g.strokeStyle='rgba(255,255,255,0.55)';
   g.lineWidth=3.0;
   g.beginPath();g.arc(64,64,52,0,Math.PI*2);g.stroke();
   g.strokeStyle='rgba(255,255,255,0.18)';
   g.lineWidth=9.0;
   g.beginPath();g.arc(64,64,52,0,Math.PI*2);g.stroke();
  });

  // Gravity Well singularity vortex sprite
  const vortex=mk(256,256,(g)=>{
   g.translate(128,128);
   const vg=g.createRadialGradient(0,0,4,0,0,124);
   vg.addColorStop(0,'rgba(6,2,18,0.98)');
   vg.addColorStop(0.22,'rgba(124,58,237,0.85)');
   vg.addColorStop(0.55,'rgba(168,85,247,0.34)');
   vg.addColorStop(1,'rgba(124,58,237,0)');
   g.fillStyle=vg;
   g.beginPath();g.arc(0,0,124,0,Math.PI*2);g.fill();
   g.lineCap='round';
   for(let arm=0;arm<5;arm++){
    const base=arm*(Math.PI*2/5);
    g.strokeStyle=arm%2===0?'rgba(233,213,255,0.88)':'rgba(192,132,252,0.68)';
    g.lineWidth=arm%2===0?3.0:2.0;
    g.beginPath();
    for(let s=0;s<=28;s++){
     const u=s/28;
     const ang=base+u*3.3;
     const rad=118*(1-u*0.86);
     const px=Math.cos(ang)*rad;
     const py=Math.sin(ang)*rad;
     if(s===0)g.moveTo(px,py);else g.lineTo(px,py);
    }
    g.stroke();
   }
  });

  // Tileable subtle film grain canvas for Canvas 2D fallback
  const grainTile=mk(128,128,(g,w,h)=>{
   const img=g.createImageData(w,h);
   const d=img.data;
   for(let i=0;i<d.length;i+=4){
    const v=(Math.random()*255)|0;
    d[i]=v;d[i+1]=v;d[i+2]=v;d[i+3]=22;
   }
   g.putImageData(img,0,0);
  });

  this.atlas={lightHalo,softPuff,starGlint,starburst,anamorphicStreak,flareRing,vortex,grainTile};
  this.grainPattern=null;
  return this.atlas;
 }

 // Cache tinted offscreen glow, puff & streak sprites per faction hex color (zero runtime gradient builds)
 _getTintedSprites(colorHex){
  const key=String(colorHex||'#ff8c2b').toLowerCase();
  if(this.factionSpriteCache.has(key))return this.factionSpriteCache.get(key);
  if(typeof document==='undefined'||!this.atlas)return null;

  const tintFrom=(src,col,coreWhite)=>{
   const c=document.createElement('canvas');
   c.width=src.width;c.height=src.height;
   const g=c.getContext('2d');
   g.drawImage(src,0,0);
   g.globalCompositeOperation='source-in';
   g.fillStyle=col;
   g.fillRect(0,0,c.width,c.height);
   if(coreWhite){
    g.globalCompositeOperation='lighter';
    g.globalAlpha=0.55;
    g.drawImage(src,c.width*0.28,c.height*0.28,c.width*0.44,c.height*0.44);
   }
   return c;
  };

  const entry={
   halo:tintFrom(this.atlas.lightHalo,key,false),
   hotHalo:tintFrom(this.atlas.lightHalo,key,true),
   puff:tintFrom(this.atlas.softPuff,key,false),
   darkPuff:tintFrom(this.atlas.softPuff,'#22262e',false),
   glint:tintFrom(this.atlas.starGlint,key,true),
   streak:tintFrom(this.atlas.anamorphicStreak,key,true),
   ring:tintFrom(this.atlas.flareRing,key,false)
  };
  this.factionSpriteCache.set(key,entry);
  return entry;
 }

 // Capture exact sprite PNG/SVG via main.js drawPieceFn onto a 192x192 offscreen buffer at angle=0
 _getShipCapture(b,actor,drawPieceFn){
  if(typeof document==='undefined'||!drawPieceFn)return null;
  const piece=this.getPiece(b,actor);
  if(!piece)return null;
  const vis=b.visuals[actor];
  const key=`${vis.fleetId}:${piece.color}:${piece.type}:${Math.round(b.cell)}`;
  const now=typeof performance!=='undefined'?performance.now():Date.now();
  const cached=this.shipCaptureCache.get(key);
  // Re-sample once briefly if external PNG hadn't finished decoding on frame 1
  if(cached&&cached.ready&&(cached.ageMs>450||cached.hasPixels))return cached;

  const S=192;
  const cap=cached||{canvas:document.createElement('canvas'),boxPx:b.cell*0.72*(vis.size/100),createdAt:now,ageMs:0,hasPixels:false,ready:false};
  cap.canvas.width=S;
  cap.canvas.height=S;
  cap.boxPx=b.cell*0.72*(vis.size/100);
  const g=cap.canvas.getContext('2d');
  g.clearRect(0,0,S,S);
  const scale=(S*0.76)/Math.max(12,cap.boxPx);
  g.save();
  g.translate(S/2,S/2);
  g.scale(scale,scale);
  drawPieceFn(g,piece,0,0,1,0);
  g.restore();

  // Check alpha pixels in center to confirm sprite loaded cleanly
  try{
   const imgData=g.getImageData(0,0,S,S).data;
   let solid=0;
   for(let i=3;i<imgData.length;i+=64)if(imgData[i]>24)solid++;
   cap.hasPixels=solid>6;
  }catch(e){
   cap.hasPixels=true;
  }
  cap.scaleToWorld=1/scale;
  cap.ageMs=now-cap.createdAt;
  cap.ready=true;
  this.shipCaptureCache.set(key,cap);
  return cap;
 }

 // Slice the losing ship PNG/SVG silhouette into 8-20 Voronoi polygon fragments with burning edge masks
 _buildHullFragments(b,drawPieceFn){
  if(b.fragmentsBuilt||!EFFECTS.toggles.hullShatter||typeof document==='undefined')return;
  b.fragmentsBuilt=true;
  const cap=this._getShipCapture(b,'defender',drawPieceFn);
  if(!cap||!cap.hasPixels)return;

  const tier=this._getTierConfig(b);
  const count=clamp(tier.fragmentCount||14,8,20);
  const S=cap.canvas.width;
  const half=S/2;
  const defColor=b.visuals.defender.weapons.phaser.color||b.visuals.defender.trail||'#ff8c2b';
  const attColor=b.visuals.attacker.style.explosionColor||b.visuals.attacker.weapons.photon.color||'#ff6622';

  // Generate Voronoi seed points arranged organically over the ship hull area
  const seeds=[];
  for(let i=0;i<count;i++){
   const ang=(i/count)*Math.PI*2+random(-0.28,0.28);
   const rad=(i===0?0.05:random(0.14,0.44))*S;
   seeds.push({x:half+Math.cos(ang)*rad,y:half+Math.sin(ang)*rad});
  }

  // Half-plane clip each Voronoi cell polygon around seed i
  const clipVoronoiCell=(idx)=>{
   let poly=[{x:0,y:0},{x:S,y:0},{x:S,y:S},{x:0,y:S}];
   const si=seeds[idx];
   for(let j=0;j<seeds.length;j++){
    if(j===idx)continue;
    const sj=seeds[j];
    const mx=(si.x+sj.x)*0.5,my=(si.y+sj.y)*0.5;
    const nx=si.x-sj.x,ny=si.y-sj.y;
    const out=[];
    for(let k=0;k<poly.length;k++){
     const a=poly[k],cPt=poly[(k+1)%poly.length];
     const da=(a.x-mx)*nx+(a.y-my)*ny;
     const db=(cPt.x-mx)*nx+(cPt.y-my)*ny;
     if(da>=0)out.push(a);
     if((da>=0)!==(db>=0)){
      const t=da/(da-db);
      out.push({x:a.x+(cPt.x-a.x)*t,y:a.y+(cPt.y-a.y)*t});
     }
    }
    poly=out;
    if(poly.length<3)return null;
   }
   return poly;
  };

  const srcCtx=cap.canvas.getContext('2d');
  let srcData=null;
  try{srcData=srcCtx.getImageData(0,0,S,S).data;}catch(e){}

  for(let i=0;i<seeds.length;i++){
   const poly=clipVoronoiCell(i);
   if(!poly)continue;
   let minX=S,minY=S,maxX=0,maxY=0,cx=0,cy=0;
   for(const pt of poly){
    if(pt.x<minX)minX=pt.x;if(pt.x>maxX)maxX=pt.x;
    if(pt.y<minY)minY=pt.y;if(pt.y>maxY)maxY=pt.y;
    cx+=pt.x;cy+=pt.y;
   }
   cx/=poly.length;cy/=poly.length;
   const bw=Math.ceil(maxX-minX)+4,bh=Math.ceil(maxY-minY)+4;
   if(bw<6||bh<6)continue;

   // Sample center/points for non-empty sprite pixels inside this cell
   if(srcData){
    let hits=0;
    for(let sy=Math.max(0,Math.floor(minY));sy<Math.min(S,Math.ceil(maxY));sy+=4){
     for(let sx=Math.max(0,Math.floor(minX));sx<Math.min(S,Math.ceil(maxX));sx+=4){
      if(srcData[(sy*S+sx)*4+3]>24)hits++;
     }
    }
    if(hits<3)continue;
   }

   const fc=document.createElement('canvas');
   fc.width=bw;fc.height=bh;
   const fg=fc.getContext('2d');
   const ox=minX-2,oy=minY-2;

   fg.save();
   fg.beginPath();
   for(let k=0;k<poly.length;k++){
    const pt=poly[k];
    if(k===0)fg.moveTo(pt.x-ox,pt.y-oy);
    else fg.lineTo(pt.x-ox,pt.y-oy);
   }
   fg.closePath();
   fg.clip();
   fg.drawImage(cap.canvas,-ox,-oy);

   const edgeCol=choose([attColor,defColor,'#ff8c2b']);

   // Glowing burnt fracture border clipped strictly to the ship fragment's alpha silhouette
   const glowC=document.createElement('canvas');
   glowC.width=bw;glowC.height=bh;
   const gg=glowC.getContext('2d');
   gg.lineJoin='round';gg.lineCap='round';
   gg.beginPath();
   for(let k=0;k<poly.length;k++){
    const pt=poly[k];
    if(k===0)gg.moveTo(pt.x-ox,pt.y-oy);
    else gg.lineTo(pt.x-ox,pt.y-oy);
   }
   gg.closePath();
   gg.strokeStyle=edgeCol;
   gg.lineWidth=6.0;
   gg.stroke();
   gg.strokeStyle='#ffffff';
   gg.lineWidth=2.0;
   gg.stroke();
   gg.globalCompositeOperation='destination-in';
   gg.drawImage(fc,0,0);
   fg.restore();

   // Outward velocity in ship-local frame rotated to world orientation
   const localX=(cx-half)*cap.scaleToWorld;
   const localY=(cy-half)*cap.scaleToWorld;
   const ca=Math.cos(b.defenderPos.angle),sa=Math.sin(b.defenderPos.angle);
   const wx=b.defenderPos.x+ca*localX-sa*localY;
   const wy=b.defenderPos.y+sa*localX+ca*localY;
   const outAng=Math.atan2(wy-b.defenderPos.y,wx-b.defenderPos.x)+random(-0.35,0.35);
   const speed=b.cell*random(0.85,2.45);

   b.fragments.push({
    canvas:fc,
    glowCanvas:glowC,
    w:bw*cap.scaleToWorld,
    h:bh*cap.scaleToWorld,
    x:wx,y:wy,
    vx:Math.cos(outAng)*speed,
    vy:Math.sin(outAng)*speed,
    angle:b.defenderPos.angle,
    spin:random(-4.5,4.5),
    drag:random(1.3,2.2),
    age:0,
    maxAge:random(0.95,1.35),
    smokeTimer:0,
    edgeColor:edgeCol
   });
  }
 }

 _disposeFragments(b){
  if(!b||!b.fragments)return;
  for(const f of b.fragments){
   f.canvas=null;
   f.glowCanvas=null;
  }
  b.fragments.length=0;
 }

 getVisuals(piece){
  const fleet=this.factionResolver?this.factionResolver(piece):null;
  const weapons={};
  for(const type of Object.keys(WEAPONS)){
   if(type==='white_gold_hyper'||SCIENCE_BEAM_TYPES.has(type)){
    weapons[type]={...WEAPONS[type]};
    continue;
   }
   const mapped=type==='pulse'?'phaser':type;
   const custom=fleet&&fleet.weapons&&fleet.weapons[mapped];
   weapons[type]={
    ...WEAPONS[type],
    color:(custom&&custom.color)||WEAPONS[type].color,
    mid:(custom&&custom.mid)||(custom&&custom.color)||WEAPONS[type].mid,
    accent:(custom&&custom.accent)||null,
    core:(custom&&custom.core)||WEAPONS[type].core
   };
  }
  const style=(fleet&&fleet.combatStyle)||{
   beamStyle:'federation_phaser',
   torpedoStyle:'federation_photon',
   quantumStyle:'federation_quantum',
   explosionColor:weapons.photon.color,
   windup:6/SIM_HZ,
   recoil:0.06,
   shakeScale:0.85,
   noMuzzleFlare:false,
   torpedoSpeedScale:1.0
  };
  const size=fleet&&fleet.sizes&&fleet.sizes[piece&&piece.type];
  return {
   fleetId:(fleet&&fleet.id)||'player',
   style,
   weapons,
   trail:(fleet&&fleet.trail)||(piece&&piece.color==='w'?'#ff9a3c':'#5ce62e'),
   primary:(fleet&&fleet.primary)||weapons.phaser.color,
   size:Number.isFinite(size)?size:SIZES[piece&&piece.type]||25
  };
 }

 playSound(name){
  const audio=global.ArmadaAudio;
  if(!audio||typeof audio[name]!=='function')return;
  try{
   const result=audio[name]();
   if(result&&typeof result.catch==='function'){
    result.catch(()=>{});
   }
  }catch(e){}
 }

 getProfile(piece){
  return PROFILES[piece&&piece.type]||PROFILES.p;
 }

 getCellSize(){
  const grid=typeof document!=='undefined'&&document.getElementById('chess-grid');
  return grid&&grid.clientWidth?grid.clientWidth/8:this.viewWidth?this.viewWidth/9:80;
 }

 getPiece(b,a){
  return a==='attacker'?b.move.piece:b.move.captured;
 }

 getActor(b,a){
  return a==='attacker'?b.attackerPos:b.defenderPos;
 }

 getTarget(b,a){
  return this.getActor(b,a==='attacker'?'defender':'attacker');
 }

 addSalvo(b,time,actor,type,options={}){
  b.salvos.push({
   time,actor,type,
   miss:Boolean(options.miss),
   finisher:Boolean(options.finisher),
   spread:Number.isFinite(options.spread)?options.spread:0,
   knockback:Number.isFinite(options.knockback)?options.knockback:0,
   reflect:Boolean(options.reflect),
   shieldBreak:Boolean(options.shieldBreak),
   hitStop:Boolean(options.hitStop),
   addRing:Boolean(options.addRing),
   speedMult:Number.isFinite(options.speedMult)?options.speedMult:1,
   scaleMult:Number.isFinite(options.scaleMult)?options.scaleMult:1,
   muzzleLocalX:Number.isFinite(options.muzzleLocalX)?options.muzzleLocalX:0,
   muzzleLocalY:Number.isFinite(options.muzzleLocalY)?options.muzzleLocalY:0,
   hitLocalX:Number.isFinite(options.hitLocalX)?options.hitLocalX:null,
   hitLocalY:Number.isFinite(options.hitLocalY)?options.hitLocalY:null,
   durationOverride:Number.isFinite(options.durationOverride)?options.durationOverride:null,
   fired:false
  });
 }

 _resolveMuzzle(pos,localX=0,localY=0){
  if(!localX&&!localY)return {x:pos.x,y:pos.y};
  const ca=Math.cos(pos.angle),sa=Math.sin(pos.angle);
  return {x:pos.x+ca*localX-sa*localY,y:pos.y+sa*localX+ca*localY};
 }

 _resolveAttachedHit(tgt,localX=0,localY=0){
  const ca=Math.cos(tgt.angle),sa=Math.sin(tgt.angle);
  return {x:tgt.x+ca*localX-sa*localY,y:tgt.y+sa*localX+ca*localY};
 }

 // 30 smooth C2-continuous trajectories (5 per piece — untouched gameplay paths).
 patternPosition(b,actor,time){
  const defender=actor==='defender';
  const sign=defender?-1:1;
  const speed=b.maneuverSpeed||b.profile.speed;
  const a=b.phase+b.direction*time*speed*1.65;
  const r=b.radius;
  const c=Math.cos(b.bearing);
  const s=Math.sin(b.bearing);
  let x=0,y=0;

  switch(b.maneuver){
   case 'pawn_strafe':{
    if(defender){x=-r*0.25*Math.cos(a*0.55);y=-r*0.21*Math.sin(a*0.55);}
    else{x=r*1.12*Math.sin(a*1.18);y=r*0.64*Math.cos(a*1.18);}
    break;
   }
   case 'pawn_circle':{
    if(defender){x=-r*0.20*Math.cos(a*0.5);y=-r*0.20*Math.sin(a*0.5);}
    else{x=r*0.86*Math.cos(a*1.38);y=r*0.86*Math.sin(a*1.38);}
    break;
   }
   case 'pawn_figure_eight':{
    if(defender){x=-r*0.22*Math.cos(a*0.48);y=-r*0.18*Math.sin(a*0.48);}
    else{x=r*1.16*Math.sin(a*1.06);y=r*0.58*Math.sin(2*a*1.06);}
    break;
   }
   case 'pawn_scissor_cross':{
    if(defender){x=-r*0.24*Math.sin(a*0.55);y=-r*0.20*Math.cos(a*0.55);}
    else{
     x=r*(1.04*Math.cos(a*1.12)+0.26*Math.cos(2.24*a));
     y=r*(0.80*Math.sin(a*1.12)-0.24*Math.sin(2.24*a));
    }
    break;
   }
   case 'pawn_hit_and_run':{
    if(defender){x=-r*0.22*Math.cos(a*0.52);y=-r*0.18*Math.sin(a*0.52);}
    else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const dive=0.98-0.34*Math.pow(Math.sin(3*Math.PI*u),2);
     x=r*dive*Math.cos(a*1.15);y=r*dive*0.82*Math.sin(a*1.15);
    }
    break;
   }
   case 'knight_shield_break':{
    if(defender){x=-r*0.26*Math.cos(a*0.5);y=-r*0.22*Math.sin(a*0.5);}
    else{x=r*0.98*Math.cos(a*0.86);y=r*0.78*Math.sin(a*0.86);}
    break;
   }
   case 'knight_wide_spread':{
    if(defender){x=-r*0.24*Math.cos(a*0.48);y=-r*0.20*Math.sin(a*0.48);}
    else{x=r*1.06*Math.cos(a*0.74);y=r*0.80*Math.sin(a*0.74);}
    break;
   }
   case 'knight_high_yield':{
    if(defender){x=-r*0.22*Math.cos(a*0.45);y=-r*0.18*Math.sin(a*0.45);}
    else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const rad=r*lerp(1.08,0.82,u);
     x=rad*Math.cos(a*0.68);y=rad*0.78*Math.sin(a*0.68);
    }
    break;
   }
   case 'knight_cascade':{
    if(defender){x=-r*0.25*Math.cos(a*0.52);y=-r*0.20*Math.sin(a*0.52);}
    else{x=r*0.98*Math.sin(a*0.82);y=r*0.76*Math.cos(a*0.82);}
    break;
   }
   case 'knight_pincer':{
    if(defender){x=-r*0.24*Math.cos(a*0.46);y=-r*0.20*Math.sin(a*0.46);}
    else{x=r*1.04*Math.cos(a*0.76);y=r*0.74*Math.sin(a*0.76);}
    break;
   }
   case 'rook_star':{
    if(defender){x=-r*0.25*Math.cos(a*0.55);y=-r*0.21*Math.sin(a*0.55);}
    else{x=r*1.15*Math.sin(a*1.18);y=r*0.40*Math.sin(2.36*a);}
    break;
   }
   case 'rook_sulu':{
    if(defender){x=-r*0.22*Math.cos(a*0.5);y=-r*0.22*Math.sin(a*0.5);}
    else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const theta=b.phase+b.direction*(u*Math.PI*2.4+0.35*Math.sin(u*Math.PI*2));
     x=r*1.12*Math.sin(theta)+r*0.18*Math.cos(theta*2);
     y=r*0.68*Math.cos(theta)-r*0.24*Math.sin(theta*2);
    }
    break;
   }
   case 'rook_escort_sweep':{
    if(defender){x=-r*0.24*Math.cos(a*0.5);y=-r*0.20*Math.sin(a*0.5);}
    else{x=r*1.08*Math.sin(a*0.96);y=r*(0.55*Math.cos(a*0.96)+0.24*Math.sin(1.92*a));}
    break;
   }
   case 'rook_wingman_slash':{
    if(defender){x=-r*0.25*Math.cos(a*0.54);y=-r*0.21*Math.sin(a*0.54);}
    else{x=r*1.10*Math.cos(a*1.12);y=r*0.74*Math.sin(a*1.12);}
    break;
   }
   case 'rook_broadside_orbit':{
    if(defender){x=-r*0.22*Math.cos(a*0.52);y=-r*0.22*Math.sin(a*0.52);}
    else{x=r*0.98*Math.cos(a*1.32);y=r*0.86*Math.sin(a*1.32);}
    break;
   }
   case 'bishop_tachyon':
   case 'bishop_gravity_well':
   case 'bishop_subspace_wave':
   case 'bishop_temporal_rift':
   case 'bishop_resonance_pulse':{
    if(defender){x=-r*0.22*Math.cos(a*0.44);y=-r*0.22*Math.sin(a*0.44);}
    else{x=r*1.04*Math.cos(a*0.76);y=r*0.84*Math.sin(a*0.76);}
    break;
   }
   case 'queen_multi_lattice':{
    if(defender){x=-r*0.24*Math.cos(a*0.56);y=-r*0.24*Math.sin(a*0.56);}
    else{x=r*1.02*Math.cos(a*1.05);y=r*0.78*Math.sin(a*1.05);}
    break;
   }
   case 'queen_quantum_rain':{
    if(defender){x=-r*0.24*Math.cos(a*0.54);y=-r*0.22*Math.sin(a*0.54);}
    else{x=r*1.06*Math.sin(a*0.98);y=r*0.76*Math.cos(a*0.98);}
    break;
   }
   case 'queen_sovereign_spiral':{
    if(defender){x=-r*0.20*Math.cos(a*0.6);y=-r*0.20*Math.sin(a*0.6);}
    else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const orbitR=lerp(r*1.14,r*0.64,u);
     x=orbitR*Math.cos(a*1.45);y=orbitR*0.88*Math.sin(a*1.45);
    }
    break;
   }
   case 'queen_feint_pierce':{
    if(defender){x=-r*0.24*Math.cos(a*0.55);y=-r*0.20*Math.sin(a*0.55);}
    else{x=r*(1.02*Math.cos(a*1.10)+0.22*Math.sin(2.20*a));y=r*0.80*Math.sin(a*1.10);}
    break;
   }
   case 'queen_apex_broadside':{
    if(defender){x=-r*0.24*Math.cos(a*0.55);y=-r*0.24*Math.sin(a*0.55);}
    else{x=r*1.04*Math.cos(a*0.92);y=r*0.78*Math.sin(a*0.92);}
    break;
   }
   case 'king_tractor_lance':{
    if(defender){x=-r*0.26*Math.cos(a*0.45);y=-r*0.22*Math.sin(a*0.45);}
    else{x=r*0.92*Math.cos(a*0.64);y=r*0.64*Math.sin(a*0.64);}
    break;
   }
   case 'king_dreadnought_crush':{
    if(defender){x=-r*0.22*Math.cos(a*0.42);y=-r*0.20*Math.sin(a*0.42);}
    else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const pressR=r*lerp(1.06,0.56,u);
     x=pressR*Math.cos(a*0.72);y=pressR*0.74*Math.sin(a*0.72);
    }
    break;
   }
   case 'king_converging_broadside':{
    if(defender){x=-r*0.22*Math.cos(a*0.46);y=-r*0.20*Math.sin(a*0.46);}
    else{x=r*0.92*Math.cos(b.phase);y=r*0.68*Math.sin(b.phase);}
    break;
   }
   case 'king_shield_reflect':{
    if(defender){x=-r*0.24*Math.cos(a*0.48);y=-r*0.22*Math.sin(a*0.48);}
    else{x=r*0.88*Math.cos(a*0.66);y=r*0.64*Math.sin(a*0.66);}
    break;
   }
   case 'king_judgment_lance':{
    if(defender){x=-r*0.22*Math.cos(a*0.44);y=-r*0.20*Math.sin(a*0.44);}
    else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const orbR=r*lerp(1.02,0.74,u);
     x=orbR*Math.cos(a*0.62);y=orbR*0.74*Math.sin(a*0.62);
    }
    break;
   }
   default:{
    const pulse=0.94+0.04*Math.sin(time*speed*1.4);
    x=sign*r*pulse*Math.cos(a);
    y=sign*r*pulse*0.82*Math.sin(a);
   }
  }

  return {x:b.center.x+x*c-y*s,y:b.center.y+x*s+y*c};
 }

 patternSample(b,actor,time){
  const h=0.001;
  const p=this.patternPosition(b,actor,time);
  const lo=this.patternPosition(b,actor,time-h);
  const hi=this.patternPosition(b,actor,time+h);
  return {
   ...p,
   vx:(hi.x-lo.x)/(2*h),
   vy:(hi.y-lo.y)/(2*h),
   ax:(hi.x-2*p.x+lo.x)/(h*h),
   ay:(hi.y-2*p.y+lo.y)/(h*h)
  };
 }

 flightSample(b,actor,time){
  if(time<b.entryDuration)return sampleCurve(b.entries[actor],time);
  return this.patternSample(b,actor,time-b.entryDuration);
 }

 flightPosition(b,actor,time){
  const p=this.flightSample(b,actor,time);
  return {x:p.x,y:p.y};
 }

 motionSample(b,actor,time){
  if(time<=b.explosionTime)return this.flightSample(b,actor,time);
  if(actor==='defender')return this.flightSample(b,actor,b.explosionTime);
  return sampleCurve(b.exitCurve,time-b.explosionTime);
 }

 preparePaths(b){
  const initialPhase=b.phase;
  const pad=b.cell*0.48;
  let best=null;

  for(let i=0;i<24;i++){
   b.phase=initialPhase+i*Math.PI*2/24;
   const entries={
    attacker:curve(b.fromCoords,this.patternSample(b,'attacker',0),b.entryDuration),
    defender:curve(b.defenderCoords,this.patternSample(b,'defender',0),b.entryDuration)
   };
   const exitStart=this.patternSample(b,'attacker',b.explosionTime-b.entryDuration);
   const exitCurve=curve(exitStart,b.toCoords,b.duration-b.explosionTime);
   let score=0;

   const boundary=p=>{
    const dx=Math.max(0,pad-p.x,p.x-(b.width-pad));
    const dy=Math.max(0,pad-p.y,p.y-(b.height-pad));
    return (dx*dx+dy*dy)*85;
   };

   for(let j=0;j<=12;j++){
    const t=j/12*b.entryDuration;
    const a=sampleCurve(entries.attacker,t);
    const d=sampleCurve(entries.defender,t);
    const separation=Math.hypot(a.x-d.x,a.y-d.y);
    score+=Math.pow(Math.max(0,b.minimumSpacing-separation),2)*110+boundary(a)+boundary(d);
    score+=(a.vx*a.vx+a.vy*a.vy+d.vx*d.vx+d.vy*d.vy)*0.0005;
    score+=boundary(sampleCurve(exitCurve,j/12*exitCurve.T));
   }

   if(!best||score<best.score){
    best={score,phase:b.phase,entries,exitCurve};
   }
  }

  b.phase=best.phase;
  b.entries=best.entries;
  b.exitCurve=best.exitCurve;
 }

 _createContinuousBeam(b,opts){
  const ang=random(0,Math.PI*2);
  const rad=b.cell*random(0,0.14);
  const sx=b.attackerPos.x,sy=b.attackerPos.y;
  const dx=b.defenderPos.x-sx,dy=b.defenderPos.y-sy;
  return {
   start:opts.start,end:opts.end,
   type:opts.type||'phaser',
   widthFactor:opts.widthFactor||0.038,
   pulseHz:opts.pulseHz||0,
   soundAt:opts.soundAt||[],
   muzzleLocalX:Number.isFinite(opts.muzzleLocalX)?opts.muzzleLocalX:0,
   muzzleLocalY:Number.isFinite(opts.muzzleLocalY)?opts.muzzleLocalY:0,
   hitLocalX:Number.isFinite(opts.hitLocalX)?opts.hitLocalX:Math.cos(ang)*rad,
   hitLocalY:Number.isFinite(opts.hitLocalY)?opts.hitLocalY:Math.sin(ang)*rad,
   beamAngle:Math.atan2(dy,dx),
   angleReady:false,fadeStarted:false,fadeAge:0,fadeDuration:BEAM_FADE_TIME,done:false,
   frozenHitX:b.defenderPos.x,frozenHitY:b.defenderPos.y
  };
 }

 _populateManeuverScript(b){
  const m=b.maneuver;
  const ex=b.explosionTime;
  const c=b.cell;

  switch(m){
   // PAWN (5) — single-strike beams
   case 'pawn_strafe':{
    for(let i=0;i<7;i++){
     const sweep=(i-3)/3;
     this.addSalvo(b,1.15+i*0.44,'attacker','phaser',{
      hitLocalX:sweep*c*0.13,hitLocalY:(i%2===0?-1:1)*c*0.06,
      durationOverride:0.24,finisher:i===6
     });
    }
    break;
   }
   case 'pawn_circle':{
    for(let i=0;i<6;i++){
     const ang=i*Math.PI/3;
     this.addSalvo(b,1.15+i*0.50,'attacker','phaser',{
      hitLocalX:Math.cos(ang)*c*0.13,hitLocalY:Math.sin(ang)*c*0.13,finisher:i===5
     });
    }
    break;
   }
   case 'pawn_figure_eight':{
    this.addSalvo(b,1.25,'attacker','phaser',{hitLocalX:0,hitLocalY:-c*0.12});
    this.addSalvo(b,2.10,'attacker','phaser',{hitLocalX:0,hitLocalY:c*0.12});
    this.addSalvo(b,3.05,'attacker','phaser',{hitLocalX:0,hitLocalY:-c*0.12});
    this.addSalvo(b,ex-0.46,'attacker','phaser',{hitLocalX:0,hitLocalY:c*0.12,finisher:true});
    break;
   }
   case 'pawn_scissor_cross':{
    this.addSalvo(b,1.35,'attacker','phaser',{hitLocalX:-c*0.12,hitLocalY:-c*0.12,durationOverride:0.28});
    this.addSalvo(b,2.15,'attacker','phaser',{hitLocalX:c*0.12,hitLocalY:c*0.12,durationOverride:0.28});
    this.addSalvo(b,3.05,'attacker','phaser',{hitLocalX:c*0.12,hitLocalY:-c*0.12,durationOverride:0.28});
    this.addSalvo(b,ex-0.48,'attacker','phaser',{hitLocalX:-c*0.12,hitLocalY:c*0.12,finisher:true});
    break;
   }
   case 'pawn_hit_and_run':{
    this.addSalvo(b,1.35,'attacker','phaser');
    this.addSalvo(b,2.45,'attacker','phaser');
    for(let i=0;i<3;i++){
     this.addSalvo(b,3.45+i*0.38,'attacker','phaser',{
      hitLocalX:(i-1)*c*0.09,hitLocalY:(i%2===0?-1:1)*c*0.06,
      scaleMult:i===2?1.25:1.05,durationOverride:0.26,finisher:i===2
     });
    }
    break;
   }

   // KNIGHT (5) — quantum torpedoes + optional single shield-drop phaser
   case 'knight_shield_break':{
    b.defenderPos.shieldActive=true;
    this.addSalvo(b,1.45,'defender','phaser',{miss:true});
    this.addSalvo(b,2.20,'attacker','phaser',{shieldBreak:true});
    for(let i=0;i<4;i++){
     this.addSalvo(b,2.95+i*0.24,'attacker','quantum',{
      spread:(i-1.5)*0.22,finisher:i===3,hitStop:i===3
     });
    }
    break;
   }
   case 'knight_wide_spread':{
    for(let i=0;i<6;i++){
     const ang=(i-2.5)*0.25;
     this.addSalvo(b,2.05+i*0.09,'attacker','quantum',{
      spread:(i-2.5)*0.24,muzzleLocalY:(i-2.5)*c*0.04,
      hitLocalX:Math.cos(ang)*c*0.13,hitLocalY:Math.sin(ang)*c*0.13,
      finisher:i===5,hitStop:i===5
     });
    }
    break;
   }
   case 'knight_high_yield':{
    b.chargeBuild={start:1.80,end:2.85,color:'#60cfff'};
    this.addSalvo(b,1.50,'defender','phaser',{miss:true});
    this.addSalvo(b,2.85,'attacker','quantum',{
     scaleMult:1.95,durationOverride:0.75,finisher:true,hitStop:true
    });
    break;
   }
   case 'knight_cascade':{
    const waveTimes=[1.85,2.95,4.05];
    for(let wIdx=0;wIdx<3;wIdx++){
     for(let j=0;j<3;j++){
      this.addSalvo(b,waveTimes[wIdx]+j*0.12,'attacker','quantum',{
       spread:(j-1)*0.26,finisher:wIdx===2&&j===2,hitStop:wIdx===2&&j===2
      });
     }
    }
    break;
   }
   case 'knight_pincer':{
    for(let i=0;i<3;i++){
     const tLaunch=2.05+i*0.95;
     this.addSalvo(b,tLaunch,'attacker','quantum',{
      spread:-0.82,muzzleLocalY:-c*0.12,hitLocalY:-c*0.12,finisher:i===2,hitStop:i===2
     });
     this.addSalvo(b,tLaunch,'attacker','quantum',{
      spread:0.82,muzzleLocalY:c*0.12,hitLocalY:c*0.12,finisher:i===2
     });
    }
    break;
   }

   // ROOK (5) — dual pulse bolts + twin photon torpedoes
   case 'rook_star':{
    for(let i=0;i<6;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,1.30+i*0.28,'attacker','pulse',{muzzleLocalY:side*c*0.11,spread:side*0.06});
    }
    this.addSalvo(b,2.05,'defender','phaser',{miss:true});
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:-c*0.12,spread:-0.18});
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:c*0.12,spread:0.18,finisher:true,hitStop:true});
    break;
   }
   case 'rook_sulu':{
    b.thrusterWhip={start:2.35,end:3.45};
    this.addSalvo(b,1.65,'defender','phaser',{miss:true});
    for(let i=0;i<5;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,3.52+i*0.24,'attacker','pulse',{muzzleLocalY:side*c*0.11,spread:side*0.05});
    }
    this.addSalvo(b,ex-0.64,'attacker','photon',{muzzleLocalY:-c*0.11,spread:-0.16});
    this.addSalvo(b,ex-0.64,'attacker','photon',{muzzleLocalY:c*0.11,spread:0.16,finisher:true,hitStop:true});
    break;
   }
   case 'rook_escort_sweep':{
    for(let i=0;i<8;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,1.35+i*0.32,'attacker','pulse',{muzzleLocalY:side*c*0.12,spread:side*0.08});
    }
    this.addSalvo(b,ex-0.68,'attacker','photon',{muzzleLocalY:-c*0.12,spread:-0.20});
    this.addSalvo(b,ex-0.68,'attacker','photon',{muzzleLocalY:c*0.12,spread:0.20,finisher:true,hitStop:true});
    break;
   }
   case 'rook_wingman_slash':{
    for(let i=0;i<4;i++){
     const tl=1.45+i*0.42;
     this.addSalvo(b,tl,'attacker','pulse',{muzzleLocalY:-c*0.12,spread:-0.06});
     this.addSalvo(b,tl,'attacker','pulse',{muzzleLocalY:c*0.12,spread:0.06});
    }
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:-c*0.12,spread:-0.22});
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:c*0.12,spread:0.22,finisher:true,hitStop:true});
    break;
   }
   case 'rook_broadside_orbit':{
    for(let i=0;i<10;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,1.25+i*0.34,'attacker','pulse',{muzzleLocalY:side*c*0.11,spread:side*0.06});
    }
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:-c*0.12,spread:-0.18});
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:c*0.12,spread:0.18,finisher:true,hitStop:true});
    break;
   }

   // BISHOP (5) — single-strike science beams ONLY
   case 'bishop_tachyon':{
    b.tachyonDrain={disableAt:2.80};
    for(let i=0;i<6;i++){
     const ang=i*(Math.PI/3);
     this.addSalvo(b,1.45+i*0.70,'attacker','tachyon',{
      hitLocalX:Math.cos(ang)*c*0.10,hitLocalY:Math.sin(ang)*c*0.10,
      scaleMult:1.18,addRing:true,durationOverride:0.28,finisher:i===5
     });
    }
    break;
   }
   case 'bishop_gravity_well':{
    b.gravityWell={
     spawnAt:1.55,dissipateAt:ex+0.55,pullStart:1.80,
     miniBursts:[ex-1.45,ex-0.90,ex-0.40],miniBurstIdx:0,pinpointAt:ex-0.18
    };
    const gravTimes=[1.55,2.55,3.55,4.55,5.45];
    for(let i=0;i<gravTimes.length;i++){
     this.addSalvo(b,gravTimes[i],'attacker','graviton',{
      hitLocalX:0,hitLocalY:0,scaleMult:1.18,addRing:i===0,
      durationOverride:0.28,finisher:i===gravTimes.length-1
     });
    }
    break;
   }
   case 'bishop_subspace_wave':{
    b.subspaceWave={triggerAt:1.85,disableAt:2.25,waveInterval:0.95,nextWave:1.85};
    for(let i=0;i<5;i++){
     this.addSalvo(b,1.85+i*0.80,'attacker','subspace',{
      hitLocalX:(i%2===0?-1:1)*c*0.09,hitLocalY:0,
      scaleMult:1.18,addRing:true,durationOverride:0.26,finisher:i===4
     });
    }
    break;
   }
   case 'bishop_temporal_rift':{
    b.temporalRift={start:1.85,snapAt:ex-0.25,loopPeriod:0.55};
    const riftTimes=[1.85,2.65,3.45,4.25,5.15];
    for(let i=0;i<riftTimes.length;i++){
     const ang=i*Math.PI*0.4;
     this.addSalvo(b,riftTimes[i],'attacker','temporal',{
      hitLocalX:Math.cos(ang)*c*0.08,hitLocalY:Math.sin(ang)*c*0.08,
      scaleMult:1.15,addRing:true,durationOverride:0.26,finisher:i===riftTimes.length-1
     });
    }
    break;
   }
   case 'bishop_resonance_pulse':{
    b.resonancePulse={start:1.55,nextRing:1.60,interval:0.52,rings:[]};
    for(let i=0;i<6;i++){
     const ang=i*(Math.PI/3);
     this.addSalvo(b,1.60+i*0.66,'attacker','resonance',{
      hitLocalX:Math.cos(ang)*c*0.10,hitLocalY:Math.sin(ang)*c*0.10,
      scaleMult:1.16,durationOverride:0.26,finisher:i===5
     });
    }
    break;
   }

   // QUEEN (5) — rapid single-strike beams + quantum volleys
   case 'queen_multi_lattice':{
    const offsets=[
     {mx:-c*0.12,my:-c*0.14,hx:c*0.12,hy:c*0.12},
     {mx:-c*0.12,my:c*0.14,hx:c*0.12,hy:-c*0.12},
     {mx:c*0.12,my:-c*0.12,hx:-c*0.12,hy:c*0.12},
     {mx:c*0.12,my:c*0.12,hx:-c*0.12,hy:-c*0.12}
    ];
    const waveTimes=[1.65,2.95,4.25,5.55];
    for(let wIdx=0;wIdx<waveTimes.length;wIdx++){
     for(let j=0;j<offsets.length;j++){
      const o=offsets[j];
      this.addSalvo(b,waveTimes[wIdx]+j*0.13,'attacker','phaser',{
       muzzleLocalX:o.mx,muzzleLocalY:o.my,hitLocalX:o.hx,hitLocalY:o.hy,
       durationOverride:0.24,scaleMult:1.05,
       finisher:wIdx===waveTimes.length-1&&j===offsets.length-1,
       hitStop:wIdx===waveTimes.length-1&&j===offsets.length-1
      });
     }
    }
    break;
   }
   case 'queen_quantum_rain':{
    for(let i=0;i<8;i++){
     const ang=i*(Math.PI/4);
     this.addSalvo(b,1.75+i*0.36,'attacker','quantum',{
      muzzleLocalY:(i%2===0?-1:1)*c*0.12,spread:(i-3.5)*0.20,
      hitLocalX:Math.cos(ang)*c*0.13,hitLocalY:Math.sin(ang)*c*0.13,
      finisher:i===7,hitStop:i===7
     });
    }
    break;
   }
   case 'queen_sovereign_spiral':{
    this.addSalvo(b,1.55,'defender','phaser',{miss:true});
    this.addSalvo(b,2.10,'attacker','phaser',{addRing:true});
    this.addSalvo(b,2.95,'attacker','quantum',{spread:-0.18,addRing:true});
    this.addSalvo(b,3.45,'attacker','phaser',{addRing:true});
    this.addSalvo(b,4.15,'attacker','quantum',{spread:0.18,addRing:true});
    this.addSalvo(b,4.95,'attacker','phaser',{addRing:true});
    this.addSalvo(b,5.55,'attacker','quantum',{spread:-0.20,addRing:true});
    this.addSalvo(b,ex-0.54,'attacker','quantum',{finisher:true,hitStop:true});
    b.sovereignFinale={flashAt:ex-3/SIM_HZ,slowAt:ex};
    break;
   }
   case 'queen_feint_pierce':{
    b.transitionFlash={at:2.25,color:'#a5e8ff'};
    this.addSalvo(b,1.55,'defender','phaser',{miss:true});
    this.addSalvo(b,2.65,'attacker','phaser',{durationOverride:0.28});
    for(let i=0;i<4;i++){
     this.addSalvo(b,3.45+i*0.26,'attacker','quantum',{
      muzzleLocalY:(i%2===0?-1:1)*c*0.11,spread:(i-1.5)*0.22,finisher:i===3,hitStop:i===3
     });
    }
    break;
   }
   case 'queen_apex_broadside':{
    this.addSalvo(b,1.70,'defender','phaser',{miss:true});
    for(let i=0;i<6;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,1.85+i*0.33,'attacker','phaser',{
      muzzleLocalY:side*c*0.11,hitLocalY:side*c*0.08,durationOverride:0.24,scaleMult:1.18
     });
    }
    for(let i=0;i<5;i++){
     this.addSalvo(b,4.10+i*0.26,'attacker','quantum',{
      muzzleLocalY:(i%2===0?-1:1)*c*0.12,spread:(i-2)*0.24,finisher:i===4,hitStop:i===4
     });
    }
    break;
   }

   // KING (5) — ONLY Judgment Lance & Shield Reflect remain solid continuous beams
   case 'king_tractor_lance':{
    b.tractor={start:1.75,end:ex-0.06};
    for(let i=0;i<5;i++){
     this.addSalvo(b,3.85+i*0.60,'attacker','phaser',{
      hitLocalX:0,hitLocalY:0,scaleMult:1.65,durationOverride:0.28,
      knockback:0.25,finisher:i===4,hitStop:i===4
     });
    }
    break;
   }
   case 'king_dreadnought_crush':{
    this.addSalvo(b,1.55,'defender','phaser',{miss:true});
    for(let i=0;i<7;i++){
     const ang=i*0.8;
     this.addSalvo(b,2.05+i*0.70,'attacker','phaser',{
      hitLocalX:Math.cos(ang)*c*0.09,hitLocalY:Math.sin(ang)*c*0.09,
      scaleMult:1.72,durationOverride:0.28,knockback:0.28,finisher:i===6,hitStop:i===6
     });
    }
    break;
   }
   case 'king_converging_broadside':{
    this.addSalvo(b,1.65,'defender','phaser',{miss:true});
    const fx=0,fy=0;
    const waveTimes=[1.95,2.95,3.95,4.95,5.95];
    for(let wIdx=0;wIdx<waveTimes.length;wIdx++){
     const wt=waveTimes[wIdx],isLast=wIdx===waveTimes.length-1;
     this.addSalvo(b,wt,'attacker','phaser',{
      muzzleLocalX:0,muzzleLocalY:0,hitLocalX:fx,hitLocalY:fy,
      scaleMult:1.38,durationOverride:0.26,finisher:isLast,hitStop:isLast
     });
     this.addSalvo(b,wt,'attacker','phaser',{
      muzzleLocalX:0,muzzleLocalY:-c*0.15,hitLocalX:fx,hitLocalY:fy,scaleMult:1.25,durationOverride:0.26
     });
     this.addSalvo(b,wt,'attacker','phaser',{
      muzzleLocalX:0,muzzleLocalY:c*0.15,hitLocalX:fx,hitLocalY:fy,scaleMult:1.25,durationOverride:0.26
     });
    }
    break;
   }
   case 'king_shield_reflect':{
    b.shieldArc={start:1.50,end:3.55,charge:0};
    for(let i=0;i<4;i++){
     this.addSalvo(b,1.72+i*0.32,'defender','phaser',{reflect:true});
    }
    b.continuousBeam=this._createContinuousBeam(b,{
     start:3.55,end:ex-BEAM_FADE_TIME,type:'white_gold_hyper',widthFactor:0.074,
     soundAt:[3.60,4.85,6.10]
    });
    break;
   }
   case 'king_judgment_lance':{
    b.judgmentCharge={start:1.65,end:3.25};
    b.continuousBeam=this._createContinuousBeam(b,{
     start:3.25,end:ex-BEAM_FADE_TIME,type:'phaser',widthFactor:0.088,
     soundAt:[3.30,4.70,6.10]
    });
    break;
   }
  }
 }

 startBattle(move,fromCoords,toCoords,onComplete,options={}){
  if(!move||!move.piece||!move.captured){
   throw Error('A battle requires a legal capture.');
  }

  const profile=this.getProfile(move.piece);
  const pool=MANEUVER_POOLS[move.piece.type]||MANEUVER_POOLS.p;
  const maneuver=options.maneuver||choose(pool);
  const duration=MANEUVER_DURATIONS[maneuver]||profile.duration;

  const cell=this.getCellSize();
  const width=this.viewWidth||cell*9;
  const height=this.viewHeight||cell*9;
  const visuals={
   attacker:this.getVisuals(move.piece),
   defender:this.getVisuals(move.captured)
  };

  this._ensureOffscreenBuffers();
  this._ensureAtlas(cell);

  const minimumSpacing=cell*(0.72*(visuals.attacker.size+visuals.defender.size)/200+0.14);
  const radius=Math.min(Math.max(cell*1.12,minimumSpacing/0.95),width*0.22,height*0.22);
  const margin=Math.min(radius*1.08+cell*0.5,width/2,height/2);
  const bearing=Math.atan2(toCoords.y-fromCoords.y,toCoords.x-fromCoords.x);
  const defenderCoords=options.defenderCoords||toCoords;

  const rest=p=>p&&p.color==='b'?Math.PI/2:-Math.PI/2;
  const attackerHeading=Number.isFinite(options.attackerHeading)?options.attackerHeading:rest(move.piece);
  const defenderHeading=Number.isFinite(options.defenderHeading)?options.defenderHeading:rest(move.captured);

  const particlePool=new Array(HARD_PARTICLE_CAP);
  for(let i=0;i<HARD_PARTICLE_CAP;i++){
   particlePool[i]={
    active:false,x:0,y:0,vx:0,vy:0,life:0,maxLife:1,
    size:2,endSize:0.5,color:'#ffffff',midColor:'#ff8c2b',
    kind:'spark',blend:'lighter',angle:0,spin:0,drag:2.4,turbulence:0
   };
  }

  // Generate 16 seeded jagged hull crack polylines in normalized [-0.4..0.4] ship coordinates
  const crackSeeds=[];
  for(let i=0;i<14;i++){
   const ang=(i/14)*Math.PI*2+random(-0.22,0.22);
   const pts=[{x:Math.cos(ang)*random(0.04,0.12),y:Math.sin(ang)*random(0.04,0.12)}];
   let curX=pts[0].x,curY=pts[0].y;
   for(let seg=0;seg<3;seg++){
    const a2=ang+random(-0.55,0.55);
    const len=random(0.07,0.12);
    curX+=Math.cos(a2)*len;curY+=Math.sin(a2)*len;
    pts.push({x:curX,y:curY});
   }
   crackSeeds.push(pts);
  }

  // Subtle ambient space dust motes lit dynamically when nearby combat light sweeps over them
  const dustMotes=[];
  if(EFFECTS.toggles.dustMotes){
   for(let i=0;i<42;i++){
    dustMotes.push({
     x:random(cell*0.3,width-cell*0.3),
     y:random(cell*0.3,height-cell*0.3),
     r:random(1.0,2.2),
     phase:random(0,Math.PI*2)
    });
   }
  }

  const initAtt={
   ...fromCoords,angle:attackerHeading,yawRate:0,opacity:1,recoilX:0,recoilY:0,
   vx:0,vy:0,wake:[],wakeTimer:0,hitGlow:0,hitGlowX:0,hitGlowY:0,hitColor:'#ff8c2b'
  };
  const initDef={
   ...defenderCoords,angle:defenderHeading,yawRate:0,opacity:1,
   vx:0,vy:0,wake:[],wakeTimer:0,
   knockX:0,knockY:0,knockVx:0,knockVy:0,
   pullBlend:0,empStall:0,empDisabled:false,
   empOriginX:defenderCoords.x,empOriginY:defenderCoords.y,
   spinAngle:defenderHeading,spinStarted:false,
   shieldActive:false,shieldShatter:0,
   ringCount:0,ringConverge:0,
   riftHistory:[],riftCenter:null,
   hitGlow:0,hitGlowX:0,hitGlowY:0,hitColor:'#ff8c2b',
   crackSeeds,microPopTimer:0.42,plasmaTimer:0
  };

  const b={
   move,profile,maneuver,maneuverSpeed:profile.speed,effectScale:1.0,
   cell,width,height,radius,minimumSpacing,bearing,visuals,
   center:{x:clamp(toCoords.x,margin,width-margin),y:clamp(toCoords.y,margin,height-margin)},
   fromCoords:{...fromCoords},toCoords:{...toCoords},defenderCoords:{...defenderCoords},
   direction:Math.random()<0.5?-1:1,
   phase:random(0,Math.PI*2),
   elapsed:0,accumulator:0,interpAlpha:0,timeScale:EFFECTS.combatPaceScale||0.90,
   hitStopTimer:0,slowMoTimer:0,chromaticTimer:0,chromaticMax:0,chromaticAmount:0,
   whiteFlashTimer:0,exposureTimer:0,exposureMax:0.45,exposureAmount:0,
   duration,entryDuration:0.85,explosionTime:duration-1.35,
   attackerPos:initAtt,defenderPos:initDef,
   prevAttacker:{x:initAtt.x,y:initAtt.y,angle:initAtt.angle},
   prevDefender:{x:initDef.x,y:initDef.y,angle:initDef.angle},
   restingHeading:attackerHeading,
   salvos:[],flares:[],impactFlashes:[],projectiles:[],
   particlePool,particleCursor:0,activeParticleCount:0,
   shockwaves:[],lensFlares:[],activeLights:[],dustMotes,
   fragments:[],fragmentsBuilt:false,
   fireball:{active:false,age:0,duration:1.15,x:0,y:0,color:'#ff6622',mid:'#ffffff'},
   radialStreaks:[],
   shakeAmount:0,isDestroyed:false,returnYaw:null,
   continuousBeam:null,extraBeams:[],continuousSoundIdx:0,continuousSparkAt:0,
   transitionFlash:null,transitionFlashed:false,
   chargeBuild:null,judgmentCharge:null,
   tachyonDrain:null,gravityWell:null,vortexPos:null,vortexAlpha:0,vortexAngle:0,pinpointFired:false,
   subspaceWave:null,subspaceRings:[],temporalRift:null,resonancePulse:null,
   shieldArc:null,tractor:null,thrusterWhip:null,
   sovereignFinale:null,sovereignFlashDone:false,
   qualityTier:this.runtimeQuality||EFFECTS.quality||'high',
   emaFrameMs:4.0,overBudgetTime:0,
   onComplete
  };

  this.preparePaths(b);
  this._populateManeuverScript(b);
  b.salvos.sort((a,c)=>a.time-c.time);

  this.activeGlide=null;
  this.activeBattle=b;
 }

 startGlide(move,fromCoords,toCoords,onComplete,options={}){
  this.activeBattle=null;
  if(this.webglPost)this.webglPost.hide();
  const rest=move&&move.piece&&move.piece.color==='b'?Math.PI/2:-Math.PI/2;
  this.activeGlide={
   move,fromCoords:{...fromCoords},toCoords:{...toCoords},
   prev:{...fromCoords},current:{...fromCoords},
   interpAlpha:0,accumulator:0,
   heading:Number.isFinite(options.heading)?options.heading:rest,
   isCapture:Boolean(options.isCapture),
   elapsed:0,duration:GLIDE_DURATION,onComplete
  };
 }

 finishAnimation(animation,isBattle){
  const finish=animation.onComplete;
  if(isBattle){
   this._disposeFragments(animation);
   this.activeBattle=null;
  }else{
   this.activeGlide=null;
  }
  if(this.webglPost)this.webglPost.hide();
  this.onShake(0,0);
  this.clearCanvas();
  if(finish)finish();
 }

 cancelAnimation(){
  if(this.activeBattle)this._disposeFragments(this.activeBattle);
  this.activeBattle=null;
  this.activeGlide=null;
  if(this.webglPost)this.webglPost.hide();
  this.onShake(0,0);
  this.clearCanvas();
 }

 skipAnimation(){
  if(this.activeBattle){
   this.finishAnimation(this.activeBattle,true);
   return true;
  }
  if(this.activeGlide){
   this.finishAnimation(this.activeGlide,false);
   return true;
  }
  return false;
 }

 isBusy(){
  return Boolean(this.activeBattle||this.activeGlide);
 }

 _spawnParticle(b,opts){
  const tier=this._getTierConfig(b);
  const cap=Math.min(HARD_PARTICLE_CAP,tier.maxParticles||HARD_PARTICLE_CAP);
  const pool=b.particlePool;
  let slot=null;
  for(let k=0;k<cap;k++){
   const idx=(b.particleCursor+k)%cap;
   if(!pool[idx].active){
    slot=pool[idx];
    b.particleCursor=(idx+1)%cap;
    break;
   }
  }
  if(!slot){
   slot=pool[b.particleCursor%cap];
   b.particleCursor=(b.particleCursor+1)%cap;
  }
  slot.active=true;
  slot.x=opts.x||0;slot.y=opts.y||0;slot.vx=opts.vx||0;slot.vy=opts.vy||0;
  slot.life=opts.life||0.28;slot.maxLife=slot.life;
  slot.size=opts.size||2;
  slot.endSize=Number.isFinite(opts.endSize)?opts.endSize:(slot.size*0.35);
  slot.color=opts.color||'#ffffff';
  slot.midColor=opts.midColor||slot.color;
  slot.kind=opts.kind||'spark';
  slot.blend=opts.blend||'lighter';
  slot.angle=opts.angle||0;slot.spin=opts.spin||0;
  slot.drag=Number.isFinite(opts.drag)?opts.drag:2.4;
  slot.turbulence=Number.isFinite(opts.turbulence)?opts.turbulence:0;
 }

 update(dt){
  if(!Number.isFinite(dt)||dt<=0)return;
  const initial=this.activeBattle||this.activeGlide;
  const realDt=Math.min(dt,0.25);

  if(this.activeBattle&&initial===this.activeBattle){
   const b=this.activeBattle;
   if(b.chromaticTimer>0)b.chromaticTimer=Math.max(0,b.chromaticTimer-realDt);
   if(b.whiteFlashTimer>0)b.whiteFlashTimer=Math.max(0,b.whiteFlashTimer-realDt);
   if(b.exposureTimer>0)b.exposureTimer=Math.max(0,b.exposureTimer-realDt);

   if(b.hitStopTimer>0){
    b.hitStopTimer=Math.max(0,b.hitStopTimer-realDt);
    b.timeScale=0;
   }else if(b.slowMoTimer>0){
    b.slowMoTimer=Math.max(0,b.slowMoTimer-realDt);
    b.timeScale=0.3;
   }else{
    b.timeScale=EFFECTS.combatPaceScale||0.90;
   }

   b.accumulator+=realDt*b.timeScale;
   let steps=0;
   while(b.accumulator>=STEP&&steps<MAX_STEPS_PER_FRAME&&this.activeBattle===b){
    b.prevAttacker.x=b.attackerPos.x;b.prevAttacker.y=b.attackerPos.y;b.prevAttacker.angle=b.attackerPos.angle;
    b.prevDefender.x=b.defenderPos.x;b.prevDefender.y=b.defenderPos.y;b.prevDefender.angle=b.defenderPos.angle;
    this.updateBattle(STEP);
    b.accumulator-=STEP;
    steps++;
   }
   if(this.activeBattle===b){
    b.interpAlpha=clamp(b.accumulator/STEP,0,1);
   }
  }else if(this.activeGlide&&initial===this.activeGlide){
   const g=this.activeGlide;
   g.accumulator+=realDt;
   let steps=0;
   while(g.accumulator>=STEP&&steps<MAX_STEPS_PER_FRAME&&this.activeGlide===g){
    g.prev.x=g.current.x;g.prev.y=g.current.y;
    this.updateGlide(STEP);
    g.accumulator-=STEP;
    steps++;
   }
   if(this.activeGlide===g){
    g.interpAlpha=clamp(g.accumulator/STEP,0,1);
   }
  }
 }

 updateGlide(dt){
  const g=this.activeGlide;
  g.elapsed=Math.min(g.duration,g.elapsed+dt);
  const t=smooth(g.elapsed/g.duration);
  g.current.x=lerp(g.fromCoords.x,g.toCoords.x,t);
  g.current.y=lerp(g.fromCoords.y,g.toCoords.y,t);
  if(g.elapsed>=g.duration-1e-9){
   this.finishAnimation(g,false);
  }
 }

 turn(pos,sample,dt){
  if(Math.hypot(sample.vx,sample.vy)<0.05){
   pos.yawRate*=Math.exp(-10*dt);
   return;
  }
  const target=Math.atan2(sample.vy,sample.vx);
  const error=wrap(target-pos.angle);
  const delta=clamp(error*(1-Math.exp(-12*dt)),-7.5*dt,7.5*dt);
  pos.angle+=delta;
  pos.yawRate=dt>0?delta/dt:0;
 }

 queueSalvo(b,salvo){
  const actor=salvo.actor;
  const style=b.visuals[actor].style;
  const type=salvo.type;
  const isBeam=isBeamType(type);
  const windup=(isBeam||style.noMuzzleFlare)?0:(salvo.reflect?0:(style.windup||6/SIM_HZ));
  const weaponColor=(b.visuals[actor].weapons[type]||WEAPONS[type]||WEAPONS.phaser);

  if(windup>0){
   b.flares.push({
    actor,age:0,duration:windup,
    muzzleLocalX:salvo.muzzleLocalX||0,muzzleLocalY:salvo.muzzleLocalY||0,
    color:weaponColor.color,core:weaponColor.core,scale:(salvo.scaleMult||1)
   });
  }

  if(windup<=1e-6){
   this.fire(b,salvo);
  }else{
   salvo.pendingFire=true;
   salvo.fireAt=b.elapsed+windup;
  }
 }

 fire(b,salvo){
  const actor=salvo.actor;
  const targetActor=actor==='attacker'?'defender':'attacker';
  const type=salvo.type;
  const style=b.visuals[actor].style;
  const baseWeapon=b.visuals[actor].weapons[type]||WEAPONS[type]||WEAPONS.phaser;
  const speedScale=(type==='photon'||type==='quantum')?(style.torpedoSpeedScale||1):1;
  const duration=salvo.durationOverride
   ?salvo.durationOverride
   :Math.max(0.16,(baseWeapon.duration||0.3)/(speedScale*(salvo.speedMult||1)));
  const weapon={...baseWeapon,duration};

  const born=b.elapsed;
  const srcActor=this.getActor(b,actor);
  const tgtActor=this.getActor(b,targetActor);
  const source=this._resolveMuzzle(srcActor,salvo.muzzleLocalX||0,salvo.muzzleLocalY||0);
  const predictedTarget=this.motionSample(b,targetActor,Math.min(b.explosionTime,born+weapon.duration));
  const missAngle=random(0,Math.PI*2);
  const missDistance=salvo.miss?b.cell*0.58:0;
  const offsetX=Math.cos(missAngle)*missDistance;
  const offsetY=Math.sin(missAngle)*missDistance;

  const hitAng=random(0,Math.PI*2);
  const hitRad=salvo.miss?0:b.cell*random(0,0.14);
  const hitLocalX=Number.isFinite(salvo.hitLocalX)?salvo.hitLocalX:Math.cos(hitAng)*hitRad;
  const hitLocalY=Number.isFinite(salvo.hitLocalY)?salvo.hitLocalY:Math.sin(hitAng)*hitRad;

  const isBeam=isBeamType(type);
  let initTargetX,initTargetY;
  if(isBeam){
   if(salvo.reflect&&b.shieldArc){
    const ang=Math.atan2(srcActor.y-tgtActor.y,srcActor.x-tgtActor.x);
    initTargetX=tgtActor.x+Math.cos(ang)*b.cell*0.48;
    initTargetY=tgtActor.y+Math.sin(ang)*b.cell*0.48;
   }else{
    const h=this._resolveAttachedHit(tgtActor,hitLocalX,hitLocalY);
    initTargetX=h.x+offsetX;initTargetY=h.y+offsetY;
   }
  }else{
   initTargetX=(predictedTarget.x||tgtActor.x)+offsetX;
   initTargetY=(predictedTarget.y||tgtActor.y)+offsetY;
  }

  const dx=initTargetX-source.x,dy=initTargetY-source.y;
  const distance=Math.hypot(dx,dy)||1;
  const spreadOff=(salvo.spread||0)*b.cell*1.1;
  const bend=isBeam?0:(spreadOff+random(-0.10,0.10)*b.cell);

  // Muzzle flash + launch spark spray + lens flare on big weapon fire
  b.impactFlashes.push({
   x:source.x,y:source.y,followActor:actor,
   muzzleLocalX:salvo.muzzleLocalX||0,muzzleLocalY:salvo.muzzleLocalY||0,
   age:0,duration:isBeam?0.09:0.11,
   radius:b.cell*(isBeam?0.22:0.25)*(salvo.scaleMult||1),
   color:weapon.color,core:weapon.core
  });
  if(!isBeam){
   for(let k=0;k<7;k++){
    const a=Math.atan2(dy,dx)+random(-0.65,0.65);
    const sp=b.cell*random(0.6,1.6);
    this._spawnParticle(b,{
     x:source.x,y:source.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,
     life:random(0.12,0.22),size:Math.max(1.2,b.cell*0.016),color:weapon.color,kind:'spark',drag:3.5
    });
   }
  }
  if((salvo.scaleMult||1)>=1.3){
   this._spawnLensFlare(b,source.x,source.y,weapon.color,0.62*(salvo.scaleMult||1),0.22);
  }

  if(style.recoil>0&&!salvo.reflect){
   const k=style.recoil*b.cell*0.10;
   srcActor.recoilX=(srcActor.recoilX||0)-(dx/distance)*k;
   srcActor.recoilY=(srcActor.recoilY||0)-(dy/distance)*k;
  }

  if(salvo.shieldBreak){
   b.defenderPos.shieldActive=true;
  }

  b.projectiles.push({
   type,isBeam,
   beamStyle:style.beamStyle||'federation_phaser',
   torpedoStyle:style.torpedoStyle||'federation_photon',
   weapon,actor,targetActor,
   miss:Boolean(salvo.miss),
   finisher:Boolean(salvo.finisher),
   knockback:salvo.knockback||0,
   reflect:Boolean(salvo.reflect),
   shieldBreak:Boolean(salvo.shieldBreak),
   hitStop:Boolean(salvo.hitStop),
   addRing:Boolean(salvo.addRing),
   scaleMult:(salvo.scaleMult||1),
   muzzleLocalX:salvo.muzzleLocalX||0,muzzleLocalY:salvo.muzzleLocalY||0,
   hitLocalX,hitLocalY,
   born,age:0,duration:weapon.duration,
   holdDuration:isBeam?Math.max(BEAM_GROW_TIME+2/SIM_HZ,weapon.duration-BEAM_FADE_TIME):weapon.duration,
   fadeStarted:false,fadeAge:0,fadeDuration:BEAM_FADE_TIME,
   x:source.x,y:source.y,sourceX:source.x,sourceY:source.y,
   targetX:initTargetX,targetY:initTargetY,offsetX,offsetY,
   controlX:(source.x+initTargetX)/2-dy/distance*bend,
   controlY:(source.y+initTargetY)/2+dx/distance*bend,
   angle:Math.atan2(dy,dx),spinPhase:random(0,Math.PI*2),
   hitTriggered:false,beamSparkTimer:0,trailHistory:[],glintTimer:0
  });

  this.playSound(weapon.sound);
 }

 _spawnLensFlare(b,x,y,color,intensity=1.0,duration=0.36){
  if(!EFFECTS.toggles.lensFlares)return;
  const tier=this._getTierConfig(b);
  if(b.lensFlares.length>=(tier.maxFlares||12))b.lensFlares.shift();
  b.lensFlares.push({
   x,y,color,intensity:intensity*EFFECTS.flares.brightness,
   age:0,duration,scale:EFFECTS.flares.sizeScale
  });
 }

 _updateContinuousBeamInstance(b,cb,dt,isPrimary){
  const t=b.elapsed;
  if(cb.done||t<cb.start)return;
  const src=b.attackerPos;
  const tgt=b.defenderPos;
  const mPos=this._resolveMuzzle(src,cb.muzzleLocalX,cb.muzzleLocalY);

  if(!cb.fadeStarted&&t>=cb.end){
   const hit=this._resolveAttachedHit(tgt,cb.hitLocalX,cb.hitLocalY);
   cb.fadeStarted=true;cb.fadeAge=0;cb.frozenHitX=hit.x;cb.frozenHitY=hit.y;
  }

  let endX,endY;
  if(cb.fadeStarted){
   cb.fadeAge+=dt;
   if(b.isDestroyed){endX=cb.frozenHitX;endY=cb.frozenHitY;}
   else{const h=this._resolveAttachedHit(tgt,cb.hitLocalX,cb.hitLocalY);endX=h.x;endY=h.y;}
   if(cb.fadeAge>=cb.fadeDuration)cb.done=true;
  }else{
   const h=this._resolveAttachedHit(tgt,cb.hitLocalX,cb.hitLocalY);
   endX=h.x;endY=h.y;

   const reach=clamp((t-cb.start)/BEAM_GROW_TIME,0,1);
   const w=b.visuals.attacker.weapons[cb.type]||WEAPONS[cb.type]||b.visuals.attacker.weapons.phaser;
   if(reach>=1){
    tgt.hitGlow=Math.max(tgt.hitGlow,0.75);
    tgt.hitGlowX=endX;tgt.hitGlowY=endY;tgt.hitColor=w.color;
   }
   if(isPrimary){
    while(cb.soundAt&&b.continuousSoundIdx<cb.soundAt.length&&t>=cb.soundAt[b.continuousSoundIdx]){
     b.continuousSoundIdx++;
     this.playSound('playPhaser');
    }
    if(reach>=1&&t>=b.continuousSparkAt){
     b.continuousSparkAt=t+SPARK_INTERVAL;
     this.addImpactBurst(b,endX,endY,w.color,8,false,{ring:false,shake:1.8*(b.visuals.attacker.style.shakeScale||1)});
     // Flowing plasma particles traveling along the solid lance
     const len=Math.hypot(endX-mPos.x,endY-mPos.y)||1;
     const ux=(endX-mPos.x)/len,uy=(endY-mPos.y)/len;
     for(let p=0;p<3;p++){
      const s=random(0.15,0.85);
      const px=mPos.x+ux*len*s,py=mPos.y+uy*len*s;
      const sp=b.cell*random(1.8,3.2);
      this._spawnParticle(b,{
       x:px,y:py,vx:ux*sp+random(-18,18),vy:uy*sp+random(-18,18),
       life:random(0.10,0.18),size:Math.max(1.5,b.cell*0.022),color:'#ffffff',midColor:w.color,
       kind:'spark',drag:1.8
      });
     }
    }
   }
  }

  const desiredAng=Math.atan2(endY-mPos.y,endX-mPos.x);
  if(!cb.angleReady){cb.angleReady=true;cb.beamAngle=desiredAng;}
  else{
   const diff=wrap(desiredAng-cb.beamAngle);
   cb.beamAngle+=clamp(diff,-MAX_BEAM_STEP_ANGLE,MAX_BEAM_STEP_ANGLE);
  }
  const dist=Math.hypot(endX-mPos.x,endY-mPos.y);
  const reach=cb.fadeStarted?1:clamp((t-cb.start)/BEAM_GROW_TIME,0,1);
  cb.renderStartX=mPos.x;cb.renderStartY=mPos.y;
  cb.renderEndX=mPos.x+Math.cos(cb.beamAngle)*dist*reach;
  cb.renderEndY=mPos.y+Math.sin(cb.beamAngle)*dist*reach;
  cb.renderAlpha=cb.fadeStarted?Math.max(0,1-cb.fadeAge/cb.fadeDuration):1;
 }

 updateBattle(dt){
  const b=this.activeBattle;
  b.elapsed=Math.min(b.duration,b.elapsed+dt);
  const t=b.elapsed;

  b.shakeAmount*=Math.exp(-13*dt);
  if(b.shakeAmount<0.015)b.shakeAmount=0;

  // 1. Update ship motion & wakes FIRST so all beams/lights match current-frame hull coordinates
  if(!b.isDestroyed){
   for(const actor of ['attacker','defender']){
    const pos=this.getActor(b,actor);
    const sample=this.flightSample(b,actor,Math.min(t,b.explosionTime));
    pos.vx=sample.vx||0;pos.vy=sample.vy||0;
    pos.hitGlow=Math.max(0,(pos.hitGlow||0)-dt*4.5);

    if(actor==='attacker'){
     pos.recoilX=(pos.recoilX||0)*Math.exp(-16*dt);
     pos.recoilY=(pos.recoilY||0)*Math.exp(-16*dt);
     pos.x=sample.x+pos.recoilX;
     pos.y=sample.y+pos.recoilY;
    }else{
     let targetX=sample.x,targetY=sample.y;

     if(b.temporalRift){
      if(t<b.temporalRift.start){
       pos.riftHistory.push({x:sample.x,y:sample.y});
       if(pos.riftHistory.length>72)pos.riftHistory.shift();
      }else if(pos.riftHistory.length>1){
       if(!pos.riftCenter)pos.riftCenter={x:sample.x,y:sample.y};
       const riftDur=Math.max(0.2,b.temporalRift.snapAt-b.temporalRift.start);
       const ru=clamp((t-b.temporalRift.start)/riftDur,0,1);
       const phase=(t-b.temporalRift.start)/b.temporalRift.loopPeriod;
       const ping=0.5+0.5*Math.cos(phase*Math.PI);
       const fIdx=ping*(pos.riftHistory.length-1);
       const i0=Math.floor(fIdx),i1=Math.min(pos.riftHistory.length-1,i0+1),frac=fIdx-i0;
       const px=lerp(pos.riftHistory[i0].x,pos.riftHistory[i1].x,frac);
       const py=lerp(pos.riftHistory[i0].y,pos.riftHistory[i1].y,frac);
       if(t>=b.temporalRift.snapAt){
        const su=smooth((t-b.temporalRift.snapAt)/Math.max(0.05,b.explosionTime-b.temporalRift.snapAt));
        targetX=lerp(px,pos.riftCenter.x,su);targetY=lerp(py,pos.riftCenter.y,su);
       }else{
        targetX=lerp(px,pos.riftCenter.x,ru*0.25);targetY=lerp(py,pos.riftCenter.y,ru*0.25);
       }
      }
     }

     const disableAt=(b.tachyonDrain&&b.tachyonDrain.disableAt)||(b.subspaceWave&&b.subspaceWave.disableAt);
     if(disableAt&&t>=disableAt){
      if(!pos.empDisabled){pos.empDisabled=true;pos.empOriginX=sample.x;pos.empOriginY=sample.y;}
      pos.empStall=Math.min(1,pos.empStall+dt*2.4);
      targetX=lerp(sample.x,pos.empOriginX,smooth(pos.empStall));
      targetY=lerp(sample.y,pos.empOriginY,smooth(pos.empStall));
      if(t>=b.explosionTime-(b.explosionTime-disableAt)/3){
       targetX+=Math.sin(t*72)*0.9;targetY+=Math.cos(t*84)*0.9;
      }
     }

     if(b.resonancePulse&&t>=b.resonancePulse.start){
      const ru=clamp((t-b.resonancePulse.start)/(b.explosionTime-b.resonancePulse.start),0,1);
      if(ru>0.666){targetX+=Math.sin(t*88)*0.95;targetY+=Math.cos(t*94)*0.95;}
     }

     if(b.continuousBeam&&!b.continuousBeam.fadeStarted&&t>=b.continuousBeam.start){
      const cb=b.continuousBeam;
      if(t>=cb.start+(cb.end-cb.start)*0.666){
       targetX+=Math.sin(t*76)*0.95;targetY+=Math.cos(t*82)*0.95;
      }
     }

     if(b.tractor&&t>=b.tractor.start&&t<=b.tractor.end){
      const pullU=smooth(clamp((t-b.tractor.start)/0.65,0,1));
      const dx=b.attackerPos.x-targetX,dy=b.attackerPos.y-targetY;
      const dist=Math.hypot(dx,dy)||1,desired=b.cell*1.05;
      if(dist>desired){
       targetX=lerp(targetX,b.attackerPos.x-(dx/dist)*desired,pullU);
       targetY=lerp(targetY,b.attackerPos.y-(dy/dist)*desired,pullU);
      }
      targetX+=Math.sin(t*58)*0.85*pullU;targetY+=Math.cos(t*64)*0.85*pullU;
     }

     if(b.gravityWell&&b.vortexPos&&t>=b.gravityWell.pullStart){
      const gw=b.gravityWell;
      pos.pullBlend=smooth(clamp((t-gw.pullStart)/0.60,0,1));
      const pu=smooth(clamp((t-gw.pullStart)/(b.explosionTime-gw.pullStart),0,1));
      const orbitAngle=pu*Math.PI*4.5;
      const orbitDist=lerp(b.cell*0.48,b.cell*0.06,pu);
      const vortexX=b.vortexPos.x+Math.cos(orbitAngle)*orbitDist;
      const vortexY=b.vortexPos.y+Math.sin(orbitAngle)*orbitDist;
      targetX=lerp(targetX,vortexX,pos.pullBlend);targetY=lerp(targetY,vortexY,pos.pullBlend);
      if(!pos.spinStarted){pos.spinStarted=true;pos.spinAngle=pos.angle;}
      pos.spinAngle+=dt*(5+pu*14);pos.angle=pos.spinAngle;
     }

     pos.x=targetX+pos.knockX;pos.y=targetY+pos.knockY;
     pos.knockX+=pos.knockVx*dt;pos.knockY+=pos.knockVy*dt;
     pos.knockVx*=Math.exp(-4.5*dt);pos.knockVy*=Math.exp(-4.5*dt);
    }

    if(actor==='attacker'&&(b.maneuver==='king_converging_broadside'||b.maneuver==='king_tractor_lance'||b.maneuver==='king_dreadnought_crush'||b.maneuver==='king_shield_reflect'||b.maneuver==='king_judgment_lance')){
     const ang=Math.atan2(b.defenderPos.y-pos.y,b.defenderPos.x-pos.x);
     const err=wrap(ang-pos.angle);
     const dAng=clamp(err*(1-Math.exp(-8*dt)),-5.5*dt,5.5*dt);
     pos.angle+=dAng;pos.yawRate=dt>0?dAng/dt:0;
    }else if(actor==='attacker'&&b.maneuver==='rook_sulu'&&b.thrusterWhip&&t>=b.thrusterWhip.start&&t<=b.thrusterWhip.end){
     const u=smooth((t-b.thrusterWhip.start)/(b.thrusterWhip.end-b.thrusterWhip.start));
     const ang=Math.atan2(b.defenderPos.y-pos.y,b.defenderPos.x-pos.x);
     const dAng=wrap(ang-pos.angle)*clamp(u*14*dt,0,1);
     pos.angle+=dAng;pos.yawRate=dt>0?dAng/dt:0;
    }else if(!(actor==='defender'&&b.gravityWell&&t>=b.gravityWell.pullStart)){
     this.turn(pos,sample,dt);
    }

    // Subtle thruster wake nodes (brighten with speed/acceleration)
    if(EFFECTS.toggles.thrusterWakes){
     pos.wakeTimer-=dt;
     if(pos.wakeTimer<=0){
      pos.wakeTimer=1/60;
      const tailDist=b.cell*0.16*(b.visuals[actor].size/100);
      const bx=pos.x-Math.cos(pos.angle)*tailDist;
      const by=pos.y-Math.sin(pos.angle)*tailDist;
      const spd=Math.hypot(sample.vx||0,sample.vy||0);
      const accel=Math.hypot(sample.ax||0,sample.ay||0);
      const inten=clamp((spd/(b.cell*1.6)+accel/(b.cell*4.5))*0.55,0.12,1.0);
      pos.wake.unshift({x:bx,y:by,inten});
      if(pos.wake.length>EFFECTS.thrusters.maxTrailNodes)pos.wake.pop();
     }
    }
   }

   // Defender Stage 1 & 2: Failing systems, micro-explosions & faction plasma venting (~3.5s pre-explosion)
   const def=b.defenderPos;
   const leakStart=Math.max(0.85,b.explosionTime-EFFECTS.plasma.startBeforeExplosion);
   if(t>=leakStart){
    const dmgU=clamp((t-leakStart)/Math.max(0.5,b.explosionTime-leakStart),0,1);
    const defVis=b.visuals.defender;
    const pColor=defVis.weapons.phaser.color||defVis.trail||'#ff8c2b';
    const midCol=defVis.weapons.photon.color||pColor;

    if(EFFECTS.toggles.plasmaLeak){
     def.plasmaTimer-=dt;
     const surge=0.65+0.35*Math.sin(t*9.5)+0.25*Math.sin(t*23);
     const rate=lerp(28,82,dmgU)*surge*EFFECTS.plasma.intensity;
     const interval=1/Math.max(8,rate);
     while(def.plasmaTimer<=0){
      def.plasmaTimer+=interval;
      const jetAng=def.angle+Math.PI+Math.sin(t*4.2)*0.55+random(-0.42,0.42);
      const sp=b.cell*random(0.28,0.85)*(0.45+0.85*dmgU)*surge;
      this._spawnParticle(b,{
       x:def.x+random(-3,3),y:def.y+random(-3,3),
       vx:Math.cos(jetAng)*sp+(def.vx||0)*0.32,
       vy:Math.sin(jetAng)*sp+(def.vy||0)*0.32,
       life:random(0.28,0.62),
       size:Math.max(2.5,b.cell*random(0.025,0.065)*(0.5+0.7*dmgU)),
       endSize:b.cell*0.11,
       color:Math.random()<0.25?'#ffffff':pColor,
       midColor:midCol,
       kind:'plasma',blend:'lighter',drag:2.2,turbulence:b.cell*0.42
      });
      if(Math.random()<0.38){
       const sa=jetAng+random(-0.7,0.7);
       const ssp=sp*random(1.2,1.9);
       this._spawnParticle(b,{
        x:def.x,y:def.y,vx:Math.cos(sa)*ssp,vy:Math.sin(sa)*ssp,
        life:random(0.14,0.32),size:Math.max(1.2,b.cell*0.015),color:'#ffffff',midColor:pColor,
        kind:'spark',drag:3.1
       });
      }
     }
    }

    // Occasional hull micro-explosions & arcing sparks during breakdown
    def.microPopTimer-=dt*(0.7+dmgU*1.5);
    if(def.microPopTimer<=0){
     def.microPopTimer=random(0.22,0.52);
     const ang=random(0,Math.PI*2),rad=b.cell*random(0.04,0.16);
     const mx=def.x+Math.cos(ang)*rad,my=def.y+Math.sin(ang)*rad;
     this.addImpactBurst(b,mx,my,pColor,7,false,{ring:Math.random()<0.45,shake:1.4});
    }
   }

   if(b.transitionFlash&&!b.transitionFlashed&&t>=b.transitionFlash.at){
    b.transitionFlashed=true;
    b.impactFlashes.push({
     x:b.attackerPos.x,y:b.attackerPos.y,followActor:'attacker',
     age:0,duration:4/SIM_HZ,radius:b.cell*0.40,color:b.transitionFlash.color,core:'#ffffff'
    });
   }

   if(b.gravityWell){
    const gw=b.gravityWell;
    if(!b.vortexPos&&t>=gw.spawnAt){
     b.vortexPos={
      x:clamp(b.defenderCoords.x+(b.center.x-b.defenderCoords.x)*0.22,b.cell*0.8,b.width-b.cell*0.8),
      y:clamp(b.defenderCoords.y+(b.center.y-b.defenderCoords.y)*0.22,b.cell*0.8,b.height-b.cell*0.8)
     };
     this.playSound('playQuantumTorpedo');
    }
    if(b.vortexPos){
     b.vortexAlpha=clamp((t-gw.spawnAt)/0.35,0,1);
     b.vortexAngle+=dt*Math.PI;
     while(gw.miniBurstIdx<gw.miniBursts.length&&t>=gw.miniBursts[gw.miniBurstIdx]){
      gw.miniBurstIdx++;
      this.addImpactBurst(b,b.defenderPos.x,b.defenderPos.y,'#c4b5fd',8,false,{ring:true,shake:4.0});
      this.playSound('playPhaser');
     }
     if(!b.pinpointFired&&t>=gw.pinpointAt){
      b.pinpointFired=true;
      b.impactFlashes.push({
       x:b.vortexPos.x,y:b.vortexPos.y,age:0,duration:8/SIM_HZ,
       radius:b.cell*0.36,color:'#e9d5ff',core:'#ffffff'
      });
     }
    }
   }

   if(b.subspaceWave){
    const sw=b.subspaceWave;
    if(t>=sw.nextWave&&t<b.explosionTime-0.3){
     sw.nextWave+=sw.waveInterval;
     this.playSound('playQuantumTorpedo');
     b.shockwaves.push({
      x:b.attackerPos.x,y:b.attackerPos.y,radius:6,speed:b.cell*3.2,
      opacity:0.9,color:'#38bdf8',lineWidth:3.2,refraction:true
     });
    }
   }

   if(b.resonancePulse){
    const rp=b.resonancePulse;
    if(t>=rp.nextRing&&t<b.explosionTime-0.25){
     rp.nextRing+=rp.interval;
     this.playSound('playPhaser');
     b.defenderPos.ringCount=Math.min(6,(b.defenderPos.ringCount||0)+1);
     b.shockwaves.push({
      x:b.defenderPos.x,y:b.defenderPos.y,radius:b.cell*0.48,speed:-b.cell*0.45,
      opacity:0.75,color:'#c4b5fd',lineWidth:2.2
     });
    }
   }

   for(const salvo of b.salvos){
    if(!salvo.fired&&t>=salvo.time){salvo.fired=true;this.queueSalvo(b,salvo);}
    if(salvo.pendingFire&&!salvo.launched&&t>=salvo.fireAt){
     salvo.pendingFire=false;salvo.launched=true;this.fire(b,salvo);
    }
   }
  }

  // Trigger Stage 3 & 4 multi-stage final destruction at exact explosionTime
  if(!b.isDestroyed&&t>=b.explosionTime){
   b.isDestroyed=true;
   b.attackerPos.wake.length=0;
   for(let i=b.projectiles.length-1;i>=0;i--){
    const s=b.projectiles[i];
    if(s.isBeam){
     if(!s.fadeStarted){s.fadeStarted=true;s.fadeAge=0;s.frozenHitX=s.targetX;s.frozenHitY=s.targetY;}
    }else{
     b.projectiles.splice(i,1);
    }
   }

   for(const cb of [b.continuousBeam,...b.extraBeams]){
    if(cb&&!cb.done&&!cb.fadeStarted){
     const hit=this._resolveAttachedHit(b.defenderPos,cb.hitLocalX,cb.hitLocalY);
     cb.fadeStarted=true;cb.fadeAge=0;cb.frozenHitX=hit.x;cb.frozenHitY=hit.y;
    }
   }

   const p=b.attackerPos,T=b.duration-b.explosionTime;
   const goal=p.angle+wrap(b.restingHeading-p.angle);
   b.returnYaw=polynomial(p.angle,p.yawRate||0,0,goal,0,0,T);
   const exitStart=this.flightSample(b,'attacker',b.explosionTime);
   b.exitCurve=curve(exitStart,b.toCoords,T);

   const expColor=b.visuals.attacker.style.explosionColor||b.visuals.attacker.weapons.photon.color;
   const defColor=b.visuals.defender.weapons.phaser.color||expColor;
   this.playSound('playChiptuneExplosion');

   // Stage 3 blast: flash + fractal fireball + lens flare + radial streak burst + exposure + RGB split
   const dx=b.defenderPos.x,dy=b.defenderPos.y;
   b.fireball={active:true,age:0,duration:1.18,x:dx,y:dy,color:expColor,mid:defColor};
   b.impactFlashes.push({
    x:dx,y:dy,age:0,duration:0.16,radius:b.cell*1.38*EFFECTS.explosion.sizeScale,color:expColor,core:'#ffffff'
   });
   this._spawnLensFlare(b,dx,dy,expColor,1.55,0.68);
   for(let r=0;r<14;r++){
    b.radialStreaks.push({
     x:dx,y:dy,ang:(r/14)*Math.PI*2+random(-0.14,0.14),
     len:b.cell*random(0.8,1.8),age:0,duration:random(0.14,0.28),color:r%2===0?'#ffffff':expColor
    });
   }

   if(b.sovereignFinale){b.slowMoTimer=0.50;b.timeScale=0.3;}
   if(EFFECTS.toggles.chromaticAberration){
    b.chromaticTimer=0.22;b.chromaticMax=0.22;b.chromaticAmount=EFFECTS.postProcess.chromaticAberrationAmount;
   }
   if(EFFECTS.toggles.exposurePulse){
    b.exposureTimer=0.46;b.exposureMax=0.46;b.exposureAmount=EFFECTS.postProcess.exposurePulseAmount;
   }
   b.whiteFlashTimer=5/SIM_HZ;

   // Stage 5 aftermath burst: heavy smoke wisps, white-hot core sparks & glowing embers
   this.addImpactBurst(b,dx,dy,expColor,95,true,{ring:true,shake:10.5*(b.visuals.attacker.style.shakeScale||1)});
   for(let s=0;s<22;s++){
    const a=random(0,Math.PI*2),sp=b.cell*random(0.25,1.25);
    this._spawnParticle(b,{
     x:dx+random(-8,8),y:dy+random(-8,8),
     vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,
     life:random(0.75,1.35),size:b.cell*random(0.08,0.16),endSize:b.cell*0.28,
     color:'#1e222a',midColor:expColor,kind:'smoke',blend:'source-over',
     drag:1.6,turbulence:b.cell*0.35
    });
   }
  }

  if(b.isDestroyed){
   const sample=sampleCurve(b.exitCurve,t-b.explosionTime);
   const u=clamp((t-b.explosionTime)/b.exitCurve.T,0,1);
   b.attackerPos.x=sample.x;b.attackerPos.y=sample.y;
   b.attackerPos.angle=evaluate(b.returnYaw,u,b.exitCurve.T).p;
   // Hide intact defender sprite swiftly behind the blinding Stage 3 blast peak
   b.defenderPos.opacity=Math.max(0,1-smooth((t-b.explosionTime)/0.14));

   if(b.fireball&&b.fireball.active){
    b.fireball.age+=dt;
    if(b.fireball.age>=b.fireball.duration)b.fireball.active=false;
   }

   if(b.vortexPos&&b.gravityWell){
    b.vortexAngle+=dt*Math.PI*1.35;
    b.vortexAlpha=Math.max(0,1-(t-b.explosionTime)/0.55);
   }

   // Stage 4: Propagate spinning hull shatter fragments with smoke & ember trails
   for(let i=b.fragments.length-1;i>=0;i--){
    const f=b.fragments[i];
    f.age+=dt;
    if(f.age>=f.maxAge){b.fragments.splice(i,1);continue;}
    const d=Math.exp(-f.drag*dt);
    const travel=(1-d)/f.drag;
    f.x+=f.vx*travel;f.y+=f.vy*travel;f.vx*=d;f.vy*=d;
    f.angle+=f.spin*dt;
    f.smokeTimer-=dt;
    if(f.smokeTimer<=0){
     f.smokeTimer=0.045;
     this._spawnParticle(b,{
      x:f.x,y:f.y,vx:-f.vx*0.12+random(-8,8),vy:-f.vy*0.12+random(-8,8),
      life:random(0.28,0.52),size:Math.max(2.4,b.cell*0.036),endSize:b.cell*0.08,
      color:'#252932',kind:'smoke',blend:'source-over',drag:2.2
     });
     if(f.age<f.maxAge*0.65){
      this._spawnParticle(b,{
       x:f.x,y:f.y,vx:random(-16,16),vy:random(-16,16),
       life:random(0.18,0.34),size:Math.max(1.2,b.cell*0.015),color:f.edgeColor,kind:'ember',drag:2.5
      });
     }
    }
   }
  }

  if(b.continuousBeam)this._updateContinuousBeamInstance(b,b.continuousBeam,dt,true);
  for(const eb of b.extraBeams)this._updateContinuousBeamInstance(b,eb,dt,false);

  for(let i=b.flares.length-1;i>=0;i--){
   const f=b.flares[i];
   f.age+=dt;
   const m=this._resolveMuzzle(this.getActor(b,f.actor),f.muzzleLocalX||0,f.muzzleLocalY||0);
   f.x=m.x;f.y=m.y;
   if(f.age>=f.duration)b.flares.splice(i,1);
  }

  for(let i=b.impactFlashes.length-1;i>=0;i--){
   const fl=b.impactFlashes[i];
   fl.age+=dt;
   if(fl.followActor){
    const m=this._resolveMuzzle(this.getActor(b,fl.followActor),fl.muzzleLocalX||0,fl.muzzleLocalY||0);
    fl.x=m.x;fl.y=m.y;
   }
   if(fl.age>=fl.duration)b.impactFlashes.splice(i,1);
  }

  for(let i=b.radialStreaks.length-1;i>=0;i--){
   b.radialStreaks[i].age+=dt;
   if(b.radialStreaks[i].age>=b.radialStreaks[i].duration)b.radialStreaks.splice(i,1);
  }

  for(let i=b.projectiles.length-1;i>=0;i--){
   const shot=b.projectiles[i];
   shot.age+=dt;
   const src=this.getActor(b,shot.actor);
   const tgt=this.getTarget(b,shot.actor);
   const mPos=this._resolveMuzzle(src,shot.muzzleLocalX,shot.muzzleLocalY);

   if(shot.isBeam){
    shot.sourceX=mPos.x;shot.sourceY=mPos.y;
    let hitX,hitY;
    if(shot.fadeStarted&&b.isDestroyed){hitX=shot.frozenHitX;hitY=shot.frozenHitY;}
    else if(shot.reflect&&b.shieldArc){
     const ang=Math.atan2(src.y-tgt.y,src.x-tgt.x);
     hitX=tgt.x+Math.cos(ang)*b.cell*0.48;hitY=tgt.y+Math.sin(ang)*b.cell*0.48;
    }else{
     const h=this._resolveAttachedHit(tgt,shot.hitLocalX,shot.hitLocalY);
     hitX=h.x+shot.offsetX;hitY=h.y+shot.offsetY;
    }

    const desiredAng=Math.atan2(hitY-shot.sourceY,hitX-shot.sourceX);
    const diff=wrap(desiredAng-shot.angle);
    shot.angle+=clamp(diff,-MAX_BEAM_STEP_ANGLE,MAX_BEAM_STEP_ANGLE);

    const dist=Math.hypot(hitX-shot.sourceX,hitY-shot.sourceY);
    const reach=shot.fadeStarted?1:clamp(shot.age/BEAM_GROW_TIME,0,1);
    shot.targetX=shot.sourceX+Math.cos(shot.angle)*dist*reach;
    shot.targetY=shot.sourceY+Math.sin(shot.angle)*dist*reach;

    if(reach>=1&&!shot.miss){
     tgt.hitGlow=Math.max(tgt.hitGlow,0.85);
     tgt.hitGlowX=shot.targetX;tgt.hitGlowY=shot.targetY;tgt.hitColor=shot.weapon.color;
    }

    // Flowing plasma particles traveling down the beam
    shot.beamSparkTimer-=dt;
    if(!shot.fadeStarted&&shot.beamSparkTimer<=0){
     shot.beamSparkTimer=0.028;
     const s=random(0.1,0.92*reach);
     const bx=lerp(shot.sourceX,shot.targetX,s),by=lerp(shot.sourceY,shot.targetY,s);
     const sp=b.cell*random(1.2,2.4);
     this._spawnParticle(b,{
      x:bx,y:by,vx:Math.cos(shot.angle)*sp+random(-14,14),vy:Math.sin(shot.angle)*sp+random(-14,14),
      life:random(0.08,0.14),size:Math.max(1.2,b.cell*0.015),
      color:Math.random()<0.4?'#ffffff':shot.weapon.color,kind:'spark',drag:1.6
     });
    }

    if(!shot.hitTriggered&&reach>=1){
     shot.hitTriggered=true;
     if(!shot.miss){
      if(shot.reflect){
       if(b.shieldArc)b.shieldArc.charge=Math.min(1,(b.shieldArc.charge||0)+0.28);
       this.addImpactBurst(b,hitX,hitY,'#fde047',7,false,{ring:false,shake:2.2});
      }else{
       if(shot.shieldBreak){tgt.shieldActive=false;tgt.shieldShatter=14/SIM_HZ;}
       this.addImpactBurst(b,hitX,hitY,shot.weapon.color,8,false,{
        ring:shot.addRing||shot.shieldBreak,
        shake:(shot.knockback?4.5:2.2)*(b.visuals[shot.actor].style.shakeScale||1)
       });
       if(shot.addRing)tgt.ringCount=(tgt.ringCount||0)+1;
       if(shot.knockback&&shot.actor==='attacker'){
        const dx=tgt.x-b.attackerPos.x,dy=tgt.y-b.attackerPos.y,d=Math.hypot(dx,dy)||1;
        tgt.knockVx+=(dx/d)*b.cell*1.65*shot.knockback;
        tgt.knockVy+=(dy/d)*b.cell*1.65*shot.knockback;
       }
      }
     }
    }

    if(!shot.fadeStarted&&shot.age>=shot.holdDuration){
     shot.fadeStarted=true;shot.fadeAge=0;shot.frozenHitX=hitX;shot.frozenHitY=hitY;
    }
    if(shot.fadeStarted){
     shot.fadeAge+=dt;
     if(shot.fadeAge>=shot.fadeDuration)b.projectiles.splice(i,1);
    }
   }else{
    const u=clamp(shot.age/shot.duration,0,1);
    const h=this._resolveAttachedHit(tgt,shot.hitLocalX,shot.hitLocalY);
    const goalX=h.x+shot.offsetX,goalY=h.y+shot.offsetY;
    const steer=1-Math.exp(-18*dt);
    shot.targetX=lerp(shot.targetX,goalX,steer);shot.targetY=lerp(shot.targetY,goalY,steer);

    const v=1-u;
    shot.x=v*v*shot.sourceX+2*v*u*shot.controlX+u*u*shot.targetX;
    shot.y=v*v*shot.sourceY+2*v*u*shot.controlY+u*u*shot.targetY;
    const dx=2*v*(shot.controlX-shot.sourceX)+2*u*(shot.targetX-shot.controlX);
    const dy=2*v*(shot.controlY-shot.sourceY)+2*u*(shot.targetY-shot.controlY);
    shot.angle=Math.atan2(dy,dx);

    // Tapered comet ribbon history & sparkling glints for photon/quantum torpedoes
    if(EFFECTS.toggles.torpedoTrails&&shot.type!=='pulse'){
     shot.trailHistory.unshift({x:shot.x,y:shot.y});
     if(shot.trailHistory.length>14)shot.trailHistory.pop();

     shot.glintTimer-=dt;
     if(shot.glintTimer<=0){
      shot.glintTimer=0.022;
      const isQ=shot.type==='quantum';
      this._spawnParticle(b,{
       x:shot.x+random(-3,3),y:shot.y+random(-3,3),
       vx:-Math.cos(shot.angle)*b.cell*0.28+random(-22,22),
       vy:-Math.sin(shot.angle)*b.cell*0.28+random(-22,22),
       life:random(0.16,0.34),size:Math.max(1.4,b.cell*(isQ?0.022:0.018)),
       color:Math.random()<0.35?'#ffffff':shot.weapon.color,
       midColor:shot.weapon.mid,
       kind:isQ&&Math.random()<0.45?'glint':'spark',
       angle:random(0,Math.PI),spin:random(-8,8),drag:3.2
      });
     }
    }

    if(shot.age>=shot.duration-1e-9){
     if(!shot.miss){
      const isTorpedo=shot.type!=='pulse';
      const style=b.visuals[shot.actor].style;
      tgt.hitGlow=Math.max(tgt.hitGlow,1.0);
      tgt.hitGlowX=shot.targetX;tgt.hitGlowY=shot.targetY;tgt.hitColor=shot.weapon.color;
      this.addImpactBurst(b,shot.targetX,shot.targetY,shot.weapon.color,isTorpedo?14:8,false,{
       ring:isTorpedo||shot.addRing,
       shake:(shot.finisher?4.8:2.4)*(style.shakeScale||1)
      });
      if(isTorpedo){
       this._spawnLensFlare(b,shot.targetX,shot.targetY,shot.weapon.color,shot.finisher?1.15:0.72*(shot.scaleMult||1),0.28);
       if(EFFECTS.toggles.chromaticAberration&&(shot.finisher||(shot.scaleMult||1)>=1.4)){
        b.chromaticTimer=Math.max(b.chromaticTimer,0.10);
        b.chromaticMax=Math.max(b.chromaticMax,0.10);
        b.chromaticAmount=Math.max(b.chromaticAmount,EFFECTS.postProcess.chromaticAberrationAmount*0.65);
       }
      }
      if(shot.addRing)tgt.ringCount=(tgt.ringCount||0)+1;
      if(shot.hitStop)b.hitStopTimer=3/SIM_HZ;
     }
     b.projectiles.splice(i,1);
    }
   }
  }

  if(b.sovereignFinale&&!b.sovereignFlashDone&&t>=b.sovereignFinale.flashAt){
   b.sovereignFlashDone=true;b.whiteFlashTimer=3/SIM_HZ;b.defenderPos.ringConverge=1;
  }

  for(let i=b.lensFlares.length-1;i>=0;i--){
   b.lensFlares[i].age+=dt;
   if(b.lensFlares[i].age>=b.lensFlares[i].duration)b.lensFlares.splice(i,1);
  }

  // Pooled particle kinematics + curl-noise plasma turbulence
  let activeCount=0;
  const tier=this._getTierConfig(b);
  const cap=Math.min(HARD_PARTICLE_CAP,tier.maxParticles||HARD_PARTICLE_CAP);
  for(let i=0;i<cap;i++){
   const p=b.particlePool[i];
   if(!p.active)continue;
   p.life-=dt;
   if(p.life<=0){p.active=false;continue;}
   activeCount++;
   if(p.turbulence>0){
    const n1=Math.sin(p.y*0.045+t*5.4)*p.turbulence;
    const n2=Math.cos(p.x*0.045-t*4.8)*p.turbulence;
    p.vx+=n1*dt;p.vy+=n2*dt;
   }
   if(p.drag>0){
    const d=Math.exp(-p.drag*dt),travel=(1-d)/p.drag;
    p.x+=p.vx*travel;p.y+=p.vy*travel;p.vx*=d;p.vy*=d;
   }else{
    p.x+=p.vx*dt;p.y+=p.vy*dt;
   }
   p.angle+=p.spin*dt;
  }
  b.activeParticleCount=activeCount;

  for(let i=b.shockwaves.length-1;i>=0;i--){
   const w=b.shockwaves[i];
   w.radius=Math.max(2,w.radius+w.speed*dt);
   w.opacity-=dt*(w.decayRate||2.1);
   if(w.opacity<=0)b.shockwaves.splice(i,1);
  }

  if(b.defenderPos.shieldShatter>0){
   b.defenderPos.shieldShatter=Math.max(0,b.defenderPos.shieldShatter-dt);
  }

  this.onShake(b.shakeAmount*0.60,t);
  if(t>=b.duration-1e-9){
   this.finishAnimation(b,true);
  }
 }

 addImpactBurst(b,x,y,color,count,large,opts={}){
  const actualCount=large?count:Math.min(14,count);
  const palette=large?['#ffffff','#fff3c4',color,'#ff6622']:['#ffffff',color];
  for(let i=0;i<actualCount;i++){
   const a=random(0,Math.PI*2);
   const speed=b.cell*(large?random(0.75,2.95):random(0.24,0.85));
   const life=large?random(0.45,1.15):random(0.12,0.28);
   this._spawnParticle(b,{
    x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life,
    size:Math.max(1.3,b.cell*(large?random(0.018,0.055):0.018)),
    endSize:b.cell*0.008,
    color:palette[i%palette.length],midColor:color,
    kind:large&&i%3===0?'ember':(i%5===0?'glint':'spark'),
    angle:a,spin:random(-7,7),drag:large?1.9:3.4
   });
  }

  b.impactFlashes.push({
   x,y,age:0,duration:large?0.14:0.06,
   radius:b.cell*(large?0.62:0.22),color,core:'#ffffff'
  });

  if(opts.ring&&EFFECTS.toggles.shockwaves){
   b.shockwaves.push({
    x,y,radius:3,speed:b.cell*(large?2.35*EFFECTS.explosion.shockwaveStrength:1.10),
    opacity:large?1:0.78,color,lineWidth:large?3.6:2.0,refraction:large,decayRate:large?1.45:2.2
   });
   if(large){
    b.shockwaves.push({
     x,y,radius:2,speed:b.cell*1.45,opacity:0.78,color:'#ffffff',lineWidth:2.2,refraction:false,decayRate:1.75
    });
   }
  }

  if(opts.shake){
   b.shakeAmount=Math.max(b.shakeAmount,opts.shake);
  }
 }

 clearCanvas(){
  if(!this.ctx||!this.canvas)return;
  this.ctx.save();
  this.ctx.setTransform(1,0,0,1,0,0);
  this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
  this.ctx.restore();
 }

 // Collect active dynamic point lights with smooth noise flicker (Technique B)
 _collectPointLights(b,t,attPos,defPos){
  const lights=b.activeLights;
  lights.length=0;
  if(!EFFECTS.toggles.dynamicLighting)return lights;
  const tier=this._getTierConfig(b);
  const maxL=tier.maxLights||24;
  const rScale=EFFECTS.lighting.radiusScale;
  const iScale=EFFECTS.lighting.intensity;
  const push=(x,y,color,radius,intensity)=>{
   if(lights.length>=maxL||intensity<=0.02)return;
   const n=0.88+0.24*valueNoise1(t*19.0+x*0.03+y*0.02);
   lights.push({x,y,color,radius:radius*rScale,intensity:clamp(intensity*iScale*n,0,1.4)});
  };

  // Defender Stage 1 & 2 distress glow + plasma vent flickering light
  const leakStart=Math.max(0.85,b.explosionTime-EFFECTS.plasma.startBeforeExplosion);
  if(!b.isDestroyed&&t>=leakStart){
   const u=clamp((t-leakStart)/Math.max(0.5,b.explosionTime-leakStart),0,1);
   const col=b.visuals.defender.weapons.phaser.color||b.visuals.defender.primary;
   push(defPos.x,defPos.y,col,b.cell*(1.0+1.1*u),0.32+0.68*u);
  }

  // Stage 3 & 5 decaying explosion light across nearby board squares
  if(b.fireball&&b.fireball.active){
   const u=clamp(b.fireball.age/b.fireball.duration,0,1);
   push(b.fireball.x,b.fireball.y,b.fireball.color,b.cell*(2.8-0.6*u),(1-u)*(1-u)*1.25);
  }

  // Active solid King beams illuminate muzzle, mid-path, and hull target
  for(const cb of [b.continuousBeam,...b.extraBeams]){
   if(!cb||cb.done||t<cb.start)continue;
   const w=b.visuals.attacker.weapons[cb.type]||WEAPONS[cb.type]||b.visuals.attacker.weapons.phaser;
   const a=cb.renderAlpha*0.75;
   push((cb.renderStartX+cb.renderEndX)*0.5,(cb.renderStartY+cb.renderEndY)*0.5,w.color,b.cell*1.55,a);
   push(cb.renderEndX,cb.renderEndY,w.color,b.cell*1.25,a*1.1);
  }

  // Discrete projectiles: beams light path + torpedoes carry moving light pools
  for(const shot of b.projectiles){
   if(shot.isBeam){
    const alpha=shot.fadeStarted?Math.max(0,1-shot.fadeAge/shot.fadeDuration):1;
    push((shot.sourceX+shot.targetX)*0.5,(shot.sourceY+shot.targetY)*0.5,shot.weapon.color,b.cell*1.2,0.55*alpha);
    push(shot.targetX,shot.targetY,shot.weapon.color,b.cell*0.95,0.68*alpha);
   }else{
    push(shot.x,shot.y,shot.weapon.color,b.cell*(shot.type==='quantum'?1.25:1.15)*(shot.scaleMult||1),0.72);
   }
  }

  for(const fl of b.impactFlashes){
   const u=clamp(fl.age/fl.duration,0,1);
   push(fl.x,fl.y,fl.color,fl.radius*2.6,(1-u)*0.95);
  }
  return lights;
 }

 // TECHNIQUE B: Render offscreen dynamic light map & composite with 'screen' over board
 _renderDynamicLightMap(ctx,b,lights){
  if(!EFFECTS.toggles.dynamicLighting||!this.lightCanvas||!this.lightCtx)return;
  const lc=this.lightCtx;
  const lw=this.lightCanvas.width,lh=this.lightCanvas.height;
  const sx=lw/Math.max(1,this.viewWidth),sy=lh/Math.max(1,this.viewHeight);

  lc.save();
  lc.setTransform(1,0,0,1,0,0);
  lc.globalCompositeOperation='source-over';
  lc.clearRect(0,0,lw,lh);
  lc.fillStyle=`rgba(6,10,20,${EFFECTS.lighting.ambientDarkness})`;
  lc.fillRect(0,0,lw,lh);

  lc.globalCompositeOperation='lighter';
  for(let i=0;i<lights.length;i++){
   const L=lights[i];
   const spr=this._getTintedSprites(L.color);
   if(!spr)continue;
   const r=L.radius*sx;
   lc.globalAlpha=clamp(L.intensity*EFFECTS.lighting.lightMapStrength,0,1);
   lc.drawImage(spr.hotHalo,L.x*sx-r,L.y*sy-r,r*2,r*2);
  }
  lc.restore();

  ctx.save();
  ctx.globalCompositeOperation='screen';
  ctx.globalAlpha=0.88;
  ctx.drawImage(this.lightCanvas,0,0,this.viewWidth,this.viewHeight);
  ctx.restore();
 }

 // TECHNIQUE B + STAGE 1: Draw ship PNG + source-atop contact lighting + alpha-masked hull cracks
 _drawLitShip(ctx,b,actor,piece,pos,drawPieceFn,lights,t){
  if(pos.opacity<=0.01)return;
  const cap=this._getShipCapture(b,actor,drawPieceFn);
  const vis=b.visuals[actor];
  const defCol=vis.weapons.phaser.color||vis.primary;
  const leakStart=Math.max(0.85,b.explosionTime-EFFECTS.plasma.startBeforeExplosion);
  const dmgU=actor==='defender'&&!b.isDestroyed&&t>=leakStart
   ?clamp((t-leakStart)/Math.max(0.5,b.explosionTime-leakStart),0,1):0;

  if(!cap||!this.shipMaskCtx){
   drawPieceFn(ctx,piece,pos.x,pos.y,pos.opacity,pos.angle);
   return;
  }

  // Check if ship needs masked overlays (contact light, impact glow, or hull cracks)
  let nearLight=null,bestD2=1e12;
  for(let i=0;i<lights.length;i++){
   const L=lights[i];
   const dx=L.x-pos.x,dy=L.y-pos.y;
   const d2=dx*dx+dy*dy;
   if(d2<L.radius*L.radius&&d2<bestD2){bestD2=d2;nearLight=L;}
  }
  const hasOverlay=dmgU>0||pos.hitGlow>0.02||nearLight;
  if(!hasOverlay){
   drawPieceFn(ctx,piece,pos.x,pos.y,pos.opacity,pos.angle);
   return;
  }

  const mc=this.shipMaskCtx;
  const S=this.shipMaskCanvas.width;
  const half=S/2;
  mc.save();
  mc.setTransform(1,0,0,1,0,0);
  mc.clearRect(0,0,S,S);
  mc.globalCompositeOperation='source-over';
  mc.drawImage(cap.canvas,0,0);

  // Source-atop hull overlays strictly clipped to ship PNG alpha silhouette
  mc.globalCompositeOperation='source-atop';

  if(nearLight){
   const d=Math.sqrt(bestD2);
   const f=clamp(1-d/nearLight.radius,0,1)*nearLight.intensity*EFFECTS.lighting.contactHighlightStrength;
   if(f>0.02){
    const angLocal=Math.atan2(nearLight.y-pos.y,nearLight.x-pos.x)-pos.angle;
    const lx=half+Math.cos(angLocal)*half*0.55;
    const ly=half+Math.sin(angLocal)*half*0.55;
    const spr=this._getTintedSprites(nearLight.color);
    if(spr){
     mc.globalAlpha=clamp(f,0,0.75);
     mc.drawImage(spr.halo,lx-half*0.9,ly-half*0.9,S*0.9,S*0.9);
    }
   }
  }

  if(pos.hitGlow>0.02){
   const angLocal=Math.atan2(pos.hitGlowY-pos.y,pos.hitGlowX-pos.x)-pos.angle;
   const lx=half+Math.cos(angLocal)*half*0.45;
   const ly=half+Math.sin(angLocal)*half*0.45;
   const spr=this._getTintedSprites(pos.hitColor);
   if(spr){
    mc.globalAlpha=clamp(pos.hitGlow*0.85,0,0.9);
    mc.drawImage(spr.hotHalo,lx-half*0.65,ly-half*0.65,S*0.65,S*0.65);
   }
  }

  // Stage 1: Faction hull strobe flicker & glowing fracture cracks masked to sprite alpha
  if(dmgU>0&&EFFECTS.toggles.hullCracks){
   const strobe=Math.max(0,Math.sin(t*22)*0.5+0.5)*dmgU*0.42;
   mc.fillStyle=defCol;
   mc.globalAlpha=strobe;
   mc.fillRect(0,0,S,S);

   const visibleCracks=Math.ceil(dmgU*pos.crackSeeds.length);
   mc.lineCap='round';mc.lineJoin='round';
   for(let ci=0;ci<visibleCracks;ci++){
    const pts=pos.crackSeeds[ci];
    const pulse=0.6+0.4*Math.sin(t*16+ci*1.7);
    mc.globalAlpha=clamp(dmgU*EFFECTS.plasma.hullCrackIntensity*pulse,0,1);
    mc.strokeStyle=defCol;mc.lineWidth=4.5;
    mc.beginPath();
    for(let k=0;k<pts.length;k++){
     const px=half+pts[k].x*S*0.72,py=half+pts[k].y*S*0.72;
     if(k===0)mc.moveTo(px,py);else mc.lineTo(px,py);
    }
    mc.stroke();
    mc.strokeStyle='#ffffff';mc.lineWidth=1.5;mc.stroke();
   }
  }
  mc.restore();

  const worldSize=S*cap.scaleToWorld;
  ctx.save();
  ctx.translate(pos.x,pos.y);
  ctx.rotate(pos.angle);
  ctx.globalAlpha=pos.opacity;
  ctx.drawImage(this.shipMaskCanvas,-worldSize/2,-worldSize/2,worldSize,worldSize);
  ctx.restore();
 }

 // TECHNIQUE F: Shader-like animated plasma beam renderer (layered glow, noisy body, core)
 _drawPlasmaBeam(ctx,sx,sy,tx,ty,w,width,alpha,t){
  const len=Math.hypot(tx-sx,ty-sy);
  if(len<1||alpha<=0.01)return;
  const ang=Math.atan2(ty-sy,tx-sx);
  const nx=-Math.sin(ang),ny=Math.cos(ang);
  const segs=Math.max(6,Math.min(18,Math.ceil(len/18)));
  const flicker=0.92+0.12*Math.sin(t*36+sx*0.1);

  ctx.save();
  ctx.lineCap='round';ctx.lineJoin='round';

  // Layer 1: Softened outer faction bloom body
  ctx.globalAlpha=alpha*0.44;
  ctx.strokeStyle=w.color;
  ctx.lineWidth=Math.max(3.6,width*1.85*flicker);
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(tx,ty);ctx.stroke();

  // Layer 2: Flowing animated energy turbulence wave along beam length
  ctx.globalAlpha=alpha*0.72;
  ctx.strokeStyle=w.mid||w.color;
  ctx.lineWidth=Math.max(2.4,width*1.05);
  ctx.beginPath();
  for(let i=0;i<=segs;i++){
   const u=i/segs;
   const env=Math.sin(u*Math.PI);
   const wave=Math.sin(u*18-t*34)*Math.cos(u*7+t*14)*(width*0.32)*env;
   const px=lerp(sx,tx,u)+nx*wave,py=lerp(sy,ty,u)+ny*wave;
   if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  ctx.stroke();

  // Layer 3: Crisp white-hot plasma center
  ctx.globalAlpha=alpha;
  ctx.strokeStyle=w.core||'#ffffff';
  ctx.lineWidth=clamp(width*0.36*flicker,1.6,3.4);
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(tx,ty);ctx.stroke();

  ctx.restore();
 }

 // TECHNIQUE D: Anamorphic lens flare (hot core, horizontal streak, cross-star, halo, chromatic ghosts)
 _drawLensFlare(ctx,b,lf,atlas){
  const u=clamp(lf.age/lf.duration,0,1);
  const env=Math.sin(Math.pow(u,0.55)*Math.PI);
  const alpha=clamp(env*lf.intensity,0,1);
  if(alpha<=0.01)return;
  const spr=this._getTintedSprites(lf.color);
  const cx=this.viewWidth*0.5,cy=this.viewHeight*0.5;
  const sz=b.cell*lf.scale;

  ctx.save();
  ctx.globalCompositeOperation='lighter';

  // Horizontal anamorphic streak
  if(spr){
   const sw=sz*3.4*(0.7+0.3*env),sh=sz*0.42;
   ctx.globalAlpha=alpha*0.85;
   ctx.drawImage(spr.streak,lf.x-sw*0.5,lf.y-sh*0.5,sw,sh);
   ctx.globalAlpha=alpha*0.65;
   ctx.drawImage(atlas.anamorphicStreak,lf.x-sw*0.28,lf.y-sh*0.24,sw*0.56,sh*0.48);
  }

  // Thin 4-point cross-star + halo ring + white core
  const starR=sz*0.95;
  ctx.globalAlpha=alpha*0.90;
  if(spr)ctx.drawImage(spr.glint,lf.x-starR,lf.y-starR,starR*2,starR*2);
  ctx.drawImage(atlas.starGlint,lf.x-starR*0.6,lf.y-starR*0.6,starR*1.2,starR*1.2);
  const ringR=sz*0.72*(0.65+0.45*u);
  ctx.globalAlpha=alpha*0.42;
  if(spr)ctx.drawImage(spr.ring,lf.x-ringR,lf.y-ringR,ringR*2,ringR*2);

  // 3 to 6 dispersed chromatic ghost circles/rings along center axis
  const ghosts=EFFECTS.flares.ghostCount||4;
  const ghostColors=['#38bdf8','#a855f7','#fde047',lf.color,'#67e8f9','#fb923c'];
  const dx=cx-lf.x,dy=cy-lf.y;
  for(let gi=0;gi<ghosts;gi++){
   const tPos=0.45+gi*0.38;
   const gx=lf.x+dx*tPos,gy=lf.y+dy*tPos;
   const gr=sz*(0.14+0.08*(gi%3));
   const gSpr=this._getTintedSprites(ghostColors[gi%ghostColors.length]);
   if(gSpr){
    ctx.globalAlpha=alpha*0.22;
    ctx.drawImage(gi%2===0?gSpr.ring:gSpr.halo,gx-gr,gy-gr,gr*2,gr*2);
   }
  }
  ctx.restore();
 }

 // Render Stage 3 organic fractal-noise fireball (not a flat circle)
 _drawFractalFireball(ctx,b,fb,atlas){
  if(!fb||!fb.active)return;
  const u=clamp(fb.age/fb.duration,0,1);
  const env=u<0.15?u/0.15:Math.pow(1-(u-0.15)/0.85,1.45);
  const baseR=b.cell*(0.35+u*1.22)*EFFECTS.explosion.sizeScale*EFFECTS.explosion.fireballIntensity;
  const sprMain=this._getTintedSprites(fb.color);
  const sprAlt=this._getTintedSprites(fb.mid);

  ctx.save();
  ctx.translate(fb.x,fb.y);
  ctx.globalCompositeOperation='lighter';

  // Multi-lobe turbulent boiling fireball cloud
  for(let i=0;i<7;i++){
   const ang=i*0.897+u*1.8;
   const dist=baseR*(0.18+0.22*Math.sin(i*2.3+u*6));
   const lx=Math.cos(ang)*dist,ly=Math.sin(ang)*dist;
   const lr=baseR*(0.42+0.14*Math.cos(i*1.7+u*8));
   const s=i%2===0?sprMain:sprAlt;
   if(s){
    ctx.globalAlpha=clamp(env*0.62,0,1);
    ctx.drawImage(s.puff,lx-lr,ly-lr,lr*2,lr*2);
   }
  }

  // Hot glowing thermal core cooling from white -> faction color
  const coreR=baseR*(0.62-0.25*u);
  if(sprMain){
   ctx.globalAlpha=clamp(env*0.92,0,1);
   ctx.drawImage(sprMain.hotHalo,-coreR,-coreR,coreR*2,coreR*2);
  }
  if(u<0.45){
   const wR=coreR*(1-u*1.8)*0.68;
   ctx.globalAlpha=clamp((1-u/0.45)*0.95,0,1);
   ctx.drawImage(atlas.lightHalo,-wR,-wR,wR*2,wR*2);
  }
  ctx.restore();
 }

 // Draw energy & glow elements (used for both HDR bloom extraction and sharp pass)
 _drawEnergyLayer(ctx,b,t,attPos,defPos,atlas,lights){
  // Subtle ambient dust motes visible ONLY when nearby light hits them
  if(EFFECTS.toggles.dustMotes&&lights.length){
   ctx.save();
   for(let i=0;i<b.dustMotes.length;i++){
    const m=b.dustMotes[i];
    for(let j=0;j<lights.length;j++){
     const L=lights[j];
     const d2=(m.x-L.x)*(m.x-L.x)+(m.y-L.y)*(m.y-L.y);
     if(d2<L.radius*L.radius){
      const f=(1-Math.sqrt(d2)/L.radius)*L.intensity*0.55;
      ctx.globalAlpha=clamp(f*(0.7+0.3*Math.sin(t*4+m.phase)),0,0.7);
      ctx.fillStyle=L.color;
      ctx.beginPath();ctx.arc(m.x,m.y,m.r,0,Math.PI*2);ctx.fill();
      break;
     }
    }
   }
   ctx.restore();
  }

  // Thruster wakes (subtle tapered additive ribbons brightening with acceleration)
  if(EFFECTS.toggles.thrusterWakes&&!b.isDestroyed){
   for(const actor of ['attacker','defender']){
    const pos=this.getActor(b,actor);
    if(!pos.wake||pos.wake.length<2)continue;
    const wCol=b.visuals[actor].trail||b.visuals[actor].primary;
    ctx.save();
    ctx.lineCap='round';
    for(let i=0;i<pos.wake.length-1;i++){
     const p0=pos.wake[i],p1=pos.wake[i+1];
     const u=1-i/pos.wake.length;
     ctx.globalAlpha=u*u*p0.inten*EFFECTS.thrusters.wakeStrength;
     ctx.strokeStyle=wCol;
     ctx.lineWidth=Math.max(1.2,b.cell*0.055*u);
     ctx.beginPath();ctx.moveTo(p0.x,p0.y);ctx.lineTo(p1.x,p1.y);ctx.stroke();
    }
    ctx.restore();
   }
  }

  // Science anomalies & charge auras
  if(b.vortexPos&&b.vortexAlpha>0&&atlas){
   const vr=b.cell*1.08;
   ctx.save();
   ctx.translate(b.vortexPos.x,b.vortexPos.y);
   ctx.globalAlpha=b.vortexAlpha;
   ctx.strokeStyle='rgba(233,213,255,0.52)';ctx.lineWidth=2.2;
   ctx.beginPath();ctx.arc(0,0,vr*(1.04+0.03*Math.sin(t*8)),0,Math.PI*2);ctx.stroke();
   ctx.rotate(b.vortexAngle);
   ctx.drawImage(atlas.vortex,-vr,-vr,vr*2,vr*2);
   ctx.restore();
  }

  if(b.temporalRift&&t>=b.temporalRift.start&&!b.isDestroyed){
   ctx.save();
   ctx.translate(defPos.x,defPos.y);ctx.rotate(t*2.4);ctx.globalAlpha=0.72;
   ctx.strokeStyle='#a78bfa';ctx.lineWidth=2.2;ctx.setLineDash([8,6]);
   ctx.beginPath();ctx.arc(0,0,b.cell*0.46,0,Math.PI*2);ctx.stroke();
   ctx.strokeStyle='#67e8f9';ctx.beginPath();ctx.arc(0,0,b.cell*0.34,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }

  if(b.tractor&&t>=b.tractor.start&&t<=b.tractor.end&&!b.isDestroyed){
   ctx.save();
   ctx.globalAlpha=0.68;ctx.strokeStyle='#10b981';ctx.lineWidth=Math.max(4,b.cell*0.09);
   ctx.beginPath();ctx.moveTo(attPos.x,attPos.y);ctx.lineTo(defPos.x,defPos.y);ctx.stroke();
   ctx.strokeStyle='#67e8f9';ctx.lineWidth=Math.max(1.8,b.cell*0.035);
   ctx.setLineDash([10,10]);ctx.lineDashOffset=-t*105;ctx.stroke();
   ctx.setLineDash([]);ctx.translate(defPos.x,defPos.y);ctx.rotate(t*1.6);
   ctx.strokeStyle='#22d3ee';ctx.lineWidth=1.8;
   ctx.beginPath();ctx.arc(0,0,b.cell*0.38,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }

  if(b.chargeBuild&&t>=b.chargeBuild.start&&t<=b.chargeBuild.end&&!b.isDestroyed){
   const u=clamp((t-b.chargeBuild.start)/(b.chargeBuild.end-b.chargeBuild.start),0,1);
   const r=b.cell*(0.10+0.24*u);
   const spr=this._getTintedSprites(b.chargeBuild.color||'#60cfff');
   ctx.save();
   ctx.globalAlpha=0.45+0.5*u;
   if(spr)ctx.drawImage(spr.hotHalo,attPos.x-r*1.5,attPos.y-r*1.5,r*3,r*3);
   ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(attPos.x,attPos.y,r*0.45,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }

  if(b.judgmentCharge&&t>=b.judgmentCharge.start&&t<b.judgmentCharge.end&&!b.isDestroyed){
   const u=clamp((t-b.judgmentCharge.start)/(b.judgmentCharge.end-b.judgmentCharge.start),0,1);
   const r=b.cell*(0.75-0.55*u);
   ctx.save();
   ctx.globalAlpha=0.4+0.55*u;
   ctx.strokeStyle=b.visuals.attacker.weapons.phaser.color;ctx.lineWidth=2.6;
   ctx.beginPath();ctx.arc(attPos.x,attPos.y,r,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }

  // Sustained King solid lances (Judgment Lance & Shield Reflect ONLY)
  for(const cb of [b.continuousBeam,...b.extraBeams]){
   if(!cb||cb.done||t<cb.start)continue;
   const w=b.visuals.attacker.weapons[cb.type]||WEAPONS[cb.type]||b.visuals.attacker.weapons.phaser;
   const width=Math.max(3.2,b.cell*(cb.widthFactor||0.068));
   this._drawPlasmaBeam(ctx,cb.renderStartX,cb.renderStartY,cb.renderEndX,cb.renderEndY,w,width,cb.renderAlpha,t);
   const spr=this._getTintedSprites(w.color);
   if(spr&&cb.renderAlpha>0.1){
    const cr=b.cell*0.24;
    ctx.save();ctx.globalAlpha=0.72*cb.renderAlpha;
    ctx.drawImage(spr.hotHalo,cb.renderEndX-cr,cb.renderEndY-cr,cr*2,cr*2);
    ctx.restore();
   }
  }

  // Muzzle charge flares
  for(const f of b.flares){
   const u=clamp(f.age/f.duration,0,1);
   const r=b.cell*0.22*f.scale*(0.5+0.5*u);
   const spr=this._getTintedSprites(f.color);
   ctx.save();
   ctx.globalAlpha=0.78*Math.sin(u*Math.PI);
   if(spr)ctx.drawImage(spr.hotHalo,f.x-r,f.y-r,r*2,r*2);
   ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(f.x,f.y,r*0.32,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }

  // Discrete plasma beams, pulse bolts & comet-trail torpedoes
  for(const shot of b.projectiles){
   const w=shot.weapon;
   const spr=this._getTintedSprites(w.color);

   if(shot.isBeam){
    const alpha=shot.fadeStarted?Math.max(0,1-shot.fadeAge/shot.fadeDuration):1;
    const baseW=Math.max(2.6,b.cell*0.038);
    this._drawPlasmaBeam(ctx,shot.sourceX,shot.sourceY,shot.targetX,shot.targetY,w,baseW*(shot.scaleMult||1),alpha,t);
   }else if(shot.type==='pulse'){
    ctx.save();
    ctx.translate(shot.x,shot.y);ctx.rotate(shot.angle);
    const len=b.cell*0.26*(shot.scaleMult||1),thick=Math.max(2.4,b.cell*0.044)*(shot.scaleMult||1);
    ctx.globalAlpha=0.78;ctx.strokeStyle=w.color;ctx.lineWidth=thick*1.9;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-len*0.5,0);ctx.lineTo(len*0.5,0);ctx.stroke();
    ctx.globalAlpha=1;ctx.strokeStyle=w.core;ctx.lineWidth=thick*0.48;ctx.stroke();
    ctx.restore();
   }else{
    // Tapered comet ribbon trail built from stacked segments
    if(EFFECTS.toggles.torpedoTrails&&shot.trailHistory&&shot.trailHistory.length>1){
     const pts=shot.trailHistory;
     ctx.save();ctx.lineCap='round';
     for(let k=0;k<pts.length-1;k++){
      const frac=1-k/pts.length;
      ctx.globalAlpha=frac*frac*0.72;
      ctx.strokeStyle=k<3?'#ffffff':w.color;
      ctx.lineWidth=Math.max(1.2,b.cell*0.055*frac*(shot.scaleMult||1));
      ctx.beginPath();ctx.moveTo(pts[k].x,pts[k].y);ctx.lineTo(pts[k+1].x,pts[k+1].y);ctx.stroke();
     }
     ctx.restore();
    }

    const r=Math.max(3.0,b.cell*(shot.type==='quantum'?0.052:0.046))*(shot.scaleMult||1);
    ctx.save();ctx.translate(shot.x,shot.y);
    if(shot.type==='quantum'){
     const p8=1+0.20*Math.sin(t*8*Math.PI*2);
     if(spr){const hr=r*2.4;ctx.globalAlpha=0.56;ctx.drawImage(spr.hotHalo,-hr,-hr,hr*2,hr*2);}
     ctx.globalAlpha=0.82;ctx.strokeStyle=w.color;ctx.lineWidth=1.8;
     ctx.beginPath();ctx.arc(0,0,r*1.45*p8,0,Math.PI*2);ctx.stroke();
     // Sharp twinkling glint on quantum head
     if(atlas){
      ctx.rotate(t*4);const gr=r*2.2;
      ctx.globalAlpha=0.85;ctx.drawImage(atlas.starGlint,-gr,-gr,gr*2,gr*2);
     }
    }else{
     if(spr){const hr=r*2.6;ctx.globalAlpha=0.60;ctx.drawImage(spr.hotHalo,-hr,-hr,hr*2,hr*2);}
     if(atlas){
      ctx.save();ctx.rotate(t*6*Math.PI*2+shot.spinPhase);
      const sr=r*2.7;ctx.globalAlpha=0.90;ctx.drawImage(atlas.starburst,-sr,-sr,sr*2,sr*2);
      ctx.restore();
     }
    }
    ctx.globalAlpha=1;ctx.fillStyle='#ffffff';
    ctx.beginPath();ctx.arc(0,0,r*0.54,0,Math.PI*2);ctx.fill();
    ctx.restore();
   }
  }

  // Science hull rings (Bishop Resonance Pulse & Queen Sovereign Spiral)
  if(defPos.ringCount>0&&defPos.opacity>0){
   ctx.save();ctx.translate(defPos.x,defPos.y);
   for(let rIdx=0;rIdx<defPos.ringCount;rIdx++){
    const baseR=b.cell*(0.30+rIdx*0.07)*(1-defPos.ringConverge*0.75);
    ctx.globalAlpha=defPos.opacity*0.64;
    ctx.strokeStyle=b.resonancePulse?'#c4b5fd':(rIdx%2===0?'#60cfff':'#fef08a');
    ctx.lineWidth=2.0;
    ctx.beginPath();ctx.arc(0,0,Math.max(4,baseR),0,Math.PI*2);ctx.stroke();
   }
   ctx.restore();
  }

  // Stage 3 fractal-noise fireball
  if(b.fireball&&b.fireball.active)this._drawFractalFireball(ctx,b,b.fireball,atlas);

  // Impact & muzzle flashes
  for(const fl of b.impactFlashes){
   const u=clamp(fl.age/fl.duration,0,1),r=fl.radius*(1-0.2*u);
   const spr=this._getTintedSprites(fl.color);
   ctx.save();ctx.globalAlpha=(1-u)*0.95;
   if(spr)ctx.drawImage(spr.hotHalo,fl.x-r*1.4,fl.y-r*1.4,r*2.8,r*2.8);
   ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(fl.x,fl.y,r*0.48,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }

  // Radial streak burst on large explosions
  for(const rs of b.radialStreaks){
   const u=clamp(rs.age/rs.duration,0,1);
   ctx.save();ctx.translate(rs.x,rs.y);ctx.rotate(rs.ang);
   ctx.globalAlpha=(1-u)*(1-u)*0.88;
   ctx.strokeStyle=rs.color;ctx.lineWidth=2.4*(1-u*0.6);ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(rs.len*0.2*u,0);ctx.lineTo(rs.len*(0.45+0.65*u),0);ctx.stroke();
   ctx.restore();
  }

  // Layered refraction-style shockwave rings
  for(const w of b.shockwaves){
   ctx.save();
   ctx.strokeStyle=w.color;ctx.globalAlpha=Math.max(0,w.opacity);ctx.lineWidth=w.lineWidth||2.2;
   ctx.beginPath();ctx.arc(w.x,w.y,w.radius,0,Math.PI*2);ctx.stroke();
   if(w.refraction){
    ctx.globalAlpha=Math.max(0,w.opacity*0.45);
    ctx.strokeStyle='#ffffff';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.arc(w.x,w.y,Math.max(2,w.radius*0.92),0,Math.PI*2);ctx.stroke();
   }
   ctx.restore();
  }

  // Pooled additive particles: velocity-stretched spark streaks, plasma wisps, embers & twinkling glints
  const tier=this._getTierConfig(b);
  const cap=Math.min(HARD_PARTICLE_CAP,tier.maxParticles||HARD_PARTICLE_CAP);
  for(let i=0;i<cap;i++){
   const p=b.particlePool[i];
   if(!p.active||p.blend==='source-over')continue;
   const u=1-clamp(p.life/p.maxLife,0,1);
   const a=clamp(p.life/p.maxLife,0,1);
   const sz=lerp(p.size,p.endSize,u);
   const spr=this._getTintedSprites(p.color);
   ctx.save();
   if(p.kind==='plasma'){
    ctx.globalAlpha=a*0.72;
    if(spr)ctx.drawImage(spr.puff,p.x-sz*1.6,p.y-sz*1.6,sz*3.2,sz*3.2);
   }else if(p.kind==='glint'){
    ctx.translate(p.x,p.y);ctx.rotate(p.angle);
    const twinkle=0.55+0.45*Math.sin(u*Math.PI*3);
    ctx.globalAlpha=a*twinkle;
    const gs=sz*3.2;
    if(spr)ctx.drawImage(spr.glint,-gs,-gs,gs*2,gs*2);
   }else if(p.kind==='ember'){
    ctx.translate(p.x,p.y);ctx.rotate(p.angle);
    ctx.globalAlpha=a;ctx.fillStyle=p.color;
    ctx.fillRect(-sz*1.4,-sz*0.55,sz*2.8,sz*1.1);
   }else{
    // Velocity-aligned streak spark (motion blur without blurring static board)
    const speed=Math.hypot(p.vx,p.vy);
    const streak=clamp(speed*0.032,sz*1.5,b.cell*0.24);
    const ang=speed>1?Math.atan2(p.vy,p.vx):p.angle;
    ctx.translate(p.x,p.y);ctx.rotate(ang);
    ctx.globalAlpha=a*0.85;ctx.strokeStyle=p.color;ctx.lineWidth=Math.max(1.2,sz*0.95);ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-streak,0);ctx.lineTo(streak*0.35,0);ctx.stroke();
    ctx.globalAlpha=a;ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(0.8,sz*0.42);
    ctx.beginPath();ctx.moveTo(-streak*0.4,0);ctx.lineTo(streak*0.35,0);ctx.stroke();
   }
   ctx.restore();
  }

  // Procedural lens flares
  for(const lf of b.lensFlares)this._drawLensFlare(ctx,b,lf,atlas);
 }

 // Draw normal-blended smoke & Stage 4 Voronoi shattered ship fragments with cooling hot edges
 _drawSmokeAndFragments(ctx,b,atlas){
  const tier=this._getTierConfig(b);
  const cap=Math.min(HARD_PARTICLE_CAP,tier.maxParticles||HARD_PARTICLE_CAP);
  for(let i=0;i<cap;i++){
   const p=b.particlePool[i];
   if(!p.active||p.blend!=='source-over')continue;
   const u=1-clamp(p.life/p.maxLife,0,1);
   const a=Math.sin(clamp(u,0,1)*Math.PI)*0.52;
   const sz=lerp(p.size,p.endSize,u);
   const spr=this._getTintedSprites(p.color);
   if(spr){
    ctx.save();
    ctx.globalAlpha=a;
    ctx.drawImage(spr.darkPuff,p.x-sz*1.3,p.y-sz*1.3,sz*2.6,sz*2.6);
    ctx.restore();
   }
  }

  for(let i=0;i<b.fragments.length;i++){
   const f=b.fragments[i];
   if(!f.canvas)continue;
   const u=clamp(f.age/f.maxAge,0,1);
   const alpha=1-smooth((u-0.45)/0.55);
   if(alpha<=0.01)continue;
   ctx.save();
   ctx.translate(f.x,f.y);ctx.rotate(f.angle);
   ctx.globalAlpha=alpha;
   ctx.drawImage(f.canvas,-f.w*0.5,-f.h*0.5,f.w,f.h);
   // Burning fracture edge cools white-hot -> faction hue -> fades
   if(f.glowCanvas&&u<0.75){
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=(1-u/0.75)*alpha*0.95;
    ctx.drawImage(f.glowCanvas,-f.w*0.5,-f.h*0.5,f.w,f.h);
   }
   ctx.restore();
  }
 }

 render(drawPieceFn){
  if(!this.ctx||!this.canvas)return;
  this.clearCanvas();
  const ctx=this.ctx;

  if(this.activeGlide){
   if(this.webglPost)this.webglPost.hide();
   const g=this.activeGlide;
   const gx=lerp(g.prev.x,g.current.x,g.interpAlpha);
   const gy=lerp(g.prev.y,g.current.y,g.interpAlpha);
   drawPieceFn(ctx,g.move.piece,gx,gy,1,g.heading);
   return;
  }

  const b=this.activeBattle;
  if(!b){
   if(this.webglPost)this.webglPost.hide();
   return;
  }

  const frameStart=(typeof performance!=='undefined')?performance.now():0;
  this.frameCount++;
  const t=b.elapsed;
  const atlas=this._ensureAtlas(b.cell);
  this._ensureOffscreenBuffers();

  // Lazily slice Voronoi PNG hull shards cleanly right as explosion triggers
  if(b.isDestroyed&&!b.fragmentsBuilt){
   this._buildHullFragments(b,drawPieceFn);
  }

  const attPos={
   ...b.attackerPos,
   x:lerp(b.prevAttacker.x,b.attackerPos.x,b.interpAlpha),
   y:lerp(b.prevAttacker.y,b.attackerPos.y,b.interpAlpha),
   angle:lerpAngle(b.prevAttacker.angle,b.attackerPos.angle,b.interpAlpha)
  };
  const defPos={
   ...b.defenderPos,
   x:lerp(b.prevDefender.x,b.defenderPos.x,b.interpAlpha),
   y:lerp(b.prevDefender.y,b.defenderPos.y,b.interpAlpha),
   angle:lerpAngle(b.prevDefender.angle,b.defenderPos.angle,b.interpAlpha)
  };

  const tier=this._getTierConfig(b);
  const useWebGL=Boolean(
   this.webglPost&&this.webglPost.ready&&!this.webglPost.failed&&
   EFFECTS.toggles.webglPostProcess&&tier.postProcess&&this.sceneCtx
  );

  // Target canvas context: render into offscreen sceneCanvas when WebGL2 post-process is active,
  // otherwise render directly onto #fx-canvas (full Canvas 2D parity fallback)
  const outCtx=useWebGL?this.sceneCtx:ctx;
  if(useWebGL){
   outCtx.save();
   outCtx.setTransform(1,0,0,1,0,0);
   outCtx.clearRect(0,0,this.sceneCanvas.width,this.sceneCanvas.height);
   outCtx.setTransform(this.canvas.width/Math.max(1,this.viewWidth),0,0,this.canvas.height/Math.max(1,this.viewHeight),0,0);
  }

  const lights=this._collectPointLights(b,t,attPos,defPos);

  // 1. Dynamic 2D Point-Light Map over board
  this._renderDynamicLightMap(outCtx,b,lights);

  // 2. Normal-blended smoke wisps & spinning PNG hull fragments
  this._drawSmokeAndFragments(outCtx,b,atlas);

  // 3. Lit, alpha-masked ships (defender hides swiftly under explosion peak)
  if(defPos.opacity>0.01){
   this._drawLitShip(outCtx,b,'defender',b.move.captured,defPos,drawPieceFn,lights,t);
   if(defPos.shieldActive&&!b.isDestroyed){
    outCtx.save();outCtx.translate(defPos.x,defPos.y);
    outCtx.globalCompositeOperation='lighter';outCtx.globalAlpha=0.55+0.10*Math.sin(t*12);
    outCtx.strokeStyle='#60cfff';outCtx.lineWidth=2.0;
    outCtx.beginPath();outCtx.arc(0,0,b.cell*0.44,0,Math.PI*2);outCtx.stroke();
    outCtx.globalAlpha=0.14;outCtx.fillStyle='#60cfff';outCtx.fill();
    outCtx.restore();
   }else if(defPos.shieldShatter>0&&!b.isDestroyed){
    const su=1-defPos.shieldShatter/(14/SIM_HZ);
    outCtx.save();outCtx.translate(defPos.x,defPos.y);
    outCtx.globalCompositeOperation='lighter';outCtx.globalAlpha=(1-su)*0.82;
    outCtx.strokeStyle='#a5e8ff';outCtx.lineWidth=2.8*(1-su*0.5);
    outCtx.beginPath();outCtx.arc(0,0,b.cell*(0.44+0.28*su),0,Math.PI*2);outCtx.stroke();
    outCtx.restore();
   }
   if(defPos.empDisabled&&!b.isDestroyed){
    outCtx.save();outCtx.translate(defPos.x,defPos.y);
    outCtx.globalAlpha=0.34;outCtx.fillStyle='#091324';
    outCtx.beginPath();outCtx.arc(0,0,b.cell*0.34,0,Math.PI*2);outCtx.fill();
    outCtx.globalAlpha=0.88;outCtx.strokeStyle='#93c5fd';outCtx.lineWidth=1.5;
    const ang=t*15;outCtx.beginPath();
    outCtx.moveTo(Math.cos(ang)*b.cell*0.14,Math.sin(ang)*b.cell*0.14);
    outCtx.lineTo(Math.cos(ang+0.7)*b.cell*0.30,Math.sin(ang+0.7)*b.cell*0.30);
    outCtx.stroke();outCtx.restore();
   }
  }
  this._drawLitShip(outCtx,b,'attacker',b.move.piece,attPos,drawPieceFn,lights,t);

  // 4. King Shield Reflect forward defensive arc
  if(b.shieldArc&&t>=b.shieldArc.start&&t<=b.shieldArc.end&&!b.isDestroyed){
   const ang=Math.atan2(defPos.y-attPos.y,defPos.x-attPos.x),charge=b.shieldArc.charge||0;
   outCtx.save();outCtx.translate(attPos.x,attPos.y);outCtx.rotate(ang);
   outCtx.globalCompositeOperation='lighter';
   outCtx.strokeStyle=charge>0.6?'#ffffff':'#fde047';
   outCtx.globalAlpha=0.58+charge*0.35;outCtx.lineWidth=3.5+charge*2.5;
   outCtx.beginPath();outCtx.arc(0,0,b.cell*0.48,-0.85,0.85);outCtx.stroke();
   outCtx.restore();
  }

  // 5. Additive HDR energy pass + Multi-pass mip bloom (1/2, 1/4, 1/8)
  const gc=this.glowCtx;
  if(gc&&this.glowCanvas&&EFFECTS.toggles.bloom){
   const updateBloom=(this.frameCount%(tier.bloomUpdateRate||1))===0;
   if(updateBloom){
    gc.save();
    gc.setTransform(1,0,0,1,0,0);
    gc.clearRect(0,0,this.glowCanvas.width,this.glowCanvas.height);
    gc.setTransform(this.glowCanvas.width/Math.max(1,this.viewWidth),0,0,this.glowCanvas.height/Math.max(1,this.viewHeight),0,0);
    gc.globalCompositeOperation='lighter';
    this._drawEnergyLayer(gc,b,t,attPos,defPos,atlas,lights);
    gc.restore();

    // Downscale through 1/2 -> 1/4 -> 1/8 mip chain (fast hardware bilinear pyramid, no full-screen ctx.filter)
    let prev=this.glowCanvas;
    const passes=Math.min(this.bloomMips.length,tier.bloomPasses||3);
    for(let p=0;p<passes;p++){
     const m=this.bloomMips[p],mc=m.ctx,mw=m.canvas.width,mh=m.canvas.height;
     mc.save();mc.setTransform(1,0,0,1,0,0);mc.clearRect(0,0,mw,mh);
     mc.imageSmoothingEnabled=true;mc.imageSmoothingQuality='medium';
     mc.drawImage(prev,0,0,mw,mh);
     mc.restore();
     prev=m.canvas;
    }
   }

   outCtx.save();
   outCtx.globalCompositeOperation='lighter';
   const passes=Math.min(this.bloomMips.length,tier.bloomPasses||3);
   const mipWeights=[0.20,0.16,0.12];
   for(let p=0;p<passes;p++){
    outCtx.globalAlpha=clamp(mipWeights[p]*EFFECTS.bloom.strength*1.2,0,0.85);
    outCtx.drawImage(this.bloomMips[p].canvas,0,0,this.viewWidth,this.viewHeight);
   }
   outCtx.globalAlpha=1;
   outCtx.drawImage(this.glowCanvas,0,0,this.viewWidth,this.viewHeight);
   outCtx.restore();
  }else{
   outCtx.save();
   outCtx.globalCompositeOperation='lighter';
   this._drawEnergyLayer(outCtx,b,t,attPos,defPos,atlas,lights);
   outCtx.restore();
  }

  // Judgment Lance dramatic dim
  if(b.judgmentCharge&&t>=b.judgmentCharge.start&&t<b.judgmentCharge.end&&!b.isDestroyed){
   const u=clamp((t-b.judgmentCharge.start)/(b.judgmentCharge.end-b.judgmentCharge.start),0,1);
   outCtx.save();outCtx.fillStyle='#020408';outCtx.globalAlpha=0.28*Math.sin(u*Math.PI);
   outCtx.fillRect(0,0,this.viewWidth,this.viewHeight);outCtx.restore();
  }

  // White blast peak flash
  if(b.whiteFlashTimer>0){
   outCtx.save();outCtx.fillStyle='#ffffff';
   outCtx.globalAlpha=clamp(b.whiteFlashTimer/(5/SIM_HZ),0,1)*0.48;
   outCtx.fillRect(0,0,this.viewWidth,this.viewHeight);outCtx.restore();
  }

  const caVal=b.chromaticTimer>0?b.chromaticAmount*(b.chromaticTimer/Math.max(0.01,b.chromaticMax)):0;
  const expVal=b.exposureTimer>0?b.exposureAmount*(b.exposureTimer/Math.max(0.01,b.exposureMax)):0;

  // TECHNIQUE I: Run WebGL2 shader post-processing over battle canvas, or fallback to Canvas 2D post-FX
  let compositedWebGL=false;
  if(useWebGL){
   outCtx.restore();
   const activeShock=b.shockwaves.find(w=>w.refraction);
   compositedWebGL=this.webglPost.composite(this.sceneCanvas,{
    time:t,
    bloomStrength:EFFECTS.toggles.bloom?EFFECTS.bloom.strength*0.45:0,
    bloomThreshold:EFFECTS.bloom.threshold,
    chromatic:EFFECTS.toggles.chromaticAberration?caVal:0,
    exposure:EFFECTS.toggles.exposurePulse?expVal:0,
    vignette:EFFECTS.toggles.vignette?EFFECTS.postProcess.vignetteAmount:0,
    grain:EFFECTS.toggles.filmGrain?EFFECTS.postProcess.grainAmount:0,
    shockX:activeShock?activeShock.x/Math.max(1,this.viewWidth):0.5,
    shockY:activeShock?activeShock.y/Math.max(1,this.viewHeight):0.5,
    shockRadius:activeShock?activeShock.radius/Math.max(1,this.viewWidth):0,
    shockAmp:activeShock?activeShock.opacity*0.012:0
   });
  }

  if(!compositedWebGL){
   if(this.webglPost)this.webglPost.hide();
   if(useWebGL){
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(this.sceneCanvas,0,0);ctx.restore();
   }
   // Canvas 2D Fallback Post-Processing (Technique H)
   if(caVal>0.1&&this.bloomMips[0]){
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=clamp(caVal/10,0.08,0.34);
    ctx.drawImage(this.bloomMips[0].canvas,-caVal,0,this.viewWidth,this.viewHeight);
    ctx.drawImage(this.bloomMips[0].canvas,caVal,-caVal*0.25,this.viewWidth,this.viewHeight);
    ctx.restore();
   }
   if(expVal>0.01){
    ctx.save();ctx.globalCompositeOperation='screen';ctx.fillStyle='#ffffff';
    ctx.globalAlpha=clamp(expVal*0.75,0,0.5);ctx.fillRect(0,0,this.viewWidth,this.viewHeight);ctx.restore();
   }
   if(EFFECTS.toggles.vignette&&EFFECTS.postProcess.vignetteAmount>0.01){
    ctx.save();
    ctx.strokeStyle=`rgba(2,4,10,${EFFECTS.postProcess.vignetteAmount*0.85})`;
    ctx.lineWidth=Math.max(24,Math.min(this.viewWidth,this.viewHeight)*0.12);
    ctx.strokeRect(0,0,this.viewWidth,this.viewHeight);
    ctx.restore();
   }
   if(EFFECTS.toggles.filmGrain&&atlas&&atlas.grainTile){
    if(!this.grainPattern)this.grainPattern=ctx.createPattern(atlas.grainTile,'repeat');
    if(this.grainPattern){
     ctx.save();ctx.globalAlpha=EFFECTS.postProcess.grainAmount*8;
     ctx.translate(((t*137)%128),((t*89)%128));
     ctx.fillStyle=this.grainPattern;
     ctx.fillRect(-128,-128,this.viewWidth+256,this.viewHeight+256);
     ctx.restore();
    }
   }
  }

  // Automatic EMA Frame-Time Safeguard (step down quality tier once if >9ms for ~1s)
  if(EFFECTS.autoDowngrade.enabled&&frameStart){
   const ms=performance.now()-frameStart;
   b.emaFrameMs=b.emaFrameMs*0.92+ms*0.08;
   if(b.emaFrameMs>EFFECTS.autoDowngrade.emaThresholdMs){
    b.overBudgetTime+=1/60;
    if(b.overBudgetTime>=EFFECTS.autoDowngrade.sustainSeconds){
     b.overBudgetTime=0;
     if(b.qualityTier==='high')b.qualityTier='medium';
     else if(b.qualityTier==='medium')b.qualityTier='low';
    }
   }else{
    b.overBudgetTime=Math.max(0,b.overBudgetTime-1/120);
   }
  }
 }
}

global.BattleEngine=BattleEngine;
global.COSMIC_EFFECTS=EFFECTS;
})(window);
