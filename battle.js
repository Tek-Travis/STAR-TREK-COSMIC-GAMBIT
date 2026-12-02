// Cosmic Armada Gambit — 30 Unique Per-Piece Maneuvers (5 Each, Zero Inheritance)
// Fixed 120 Hz simulation + render interpolation, master timeScale, calm HDR bloom,
// zero engine trails/ghosts, zero burn/crack decals, symmetric under-hull emitters,
// anchored 4f-grow/6f-fade calm beams, core-only torpedoes, fixed 1.0 ship scale, zero cloaking.
(function(global){
'use strict';

const PROFILES={
 p:{duration:5.9,speed:1.42,torpedo:'photon'},
 n:{duration:6.8,speed:1.10,torpedo:'quantum'},
 r:{duration:7.4,speed:1.25,torpedo:'photon'},
 b:{duration:7.4,speed:1.00,torpedo:'quantum'},
 q:{duration:8.5,speed:1.18,torpedo:'quantum'},
 k:{duration:8.5,speed:0.72,torpedo:'photon'}
};

// Strictly 5 unique maneuvers per piece — ZERO cross-piece inheritance.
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
const MAX_PARTICLES=2000;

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

  this.glowCanvas=null;
  this.glowCtx=null;
  this.blurCanvas=null;
  this.blurCtx=null;
  this.bloomW=0;
  this.bloomH=0;
  this.atlasCell=0;
  this.atlas=null;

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
  this._ensureBloomBuffers();
 }

 setFactionResolver(resolver){
  this.factionResolver=typeof resolver==='function'?resolver:null;
 }

 _ensureBloomBuffers(){
  if(typeof document==='undefined'||!this.viewWidth||!this.viewHeight)return;
  const w=Math.max(64,Math.round(this.viewWidth));
  const h=Math.max(64,Math.round(this.viewHeight));
  if(!this.glowCanvas){
   this.glowCanvas=document.createElement('canvas');
   this.glowCtx=this.glowCanvas.getContext('2d');
  }
  if(!this.blurCanvas){
   this.blurCanvas=document.createElement('canvas');
   this.blurCtx=this.blurCanvas.getContext('2d');
  }
  if(this.bloomW!==w||this.bloomH!==h){
   this.bloomW=w;
   this.bloomH=h;
   this.glowCanvas.width=w;
   this.glowCanvas.height=h;
   this.blurCanvas.width=Math.max(32,Math.round(w*0.25));
   this.blurCanvas.height=Math.max(32,Math.round(h*0.25));
  }
 }

 _ensureAtlas(cell){
  if(typeof document==='undefined')return null;
  if(this.atlas&&Math.abs(this.atlasCell-cell)<1.5)return this.atlas;
  this.atlasCell=cell;

  const glow=document.createElement('canvas');
  glow.width=128;glow.height=128;
  const gctx=glow.getContext('2d');
  const g=gctx.createRadialGradient(64,64,2,64,64,64);
  g.addColorStop(0,'rgba(255,255,255,1)');
  g.addColorStop(0.28,'rgba(255,255,255,0.62)');
  g.addColorStop(0.65,'rgba(255,255,255,0.14)');
  g.addColorStop(1,'rgba(255,255,255,0)');
  gctx.fillStyle=g;
  gctx.fillRect(0,0,128,128);

  const starburst=document.createElement('canvas');
  starburst.width=128;starburst.height=128;
  const sctx=starburst.getContext('2d');
  sctx.translate(64,64);
  for(let i=0;i<8;i++){
   sctx.save();
   sctx.rotate(i*Math.PI/4);
   const len=i%2===0?52:34;
   const sg=sctx.createLinearGradient(0,0,len,0);
   sg.addColorStop(0,'rgba(255,255,255,1)');
   sg.addColorStop(0.45,'rgba(255,220,160,0.62)');
   sg.addColorStop(1,'rgba(255,120,40,0)');
   sctx.fillStyle=sg;
   sctx.beginPath();
   sctx.moveTo(0,-4);sctx.lineTo(len,0);sctx.lineTo(0,4);
   sctx.closePath();
   sctx.fill();
   sctx.restore();
  }

  const vortex=document.createElement('canvas');
  vortex.width=256;vortex.height=256;
  const vctx=vortex.getContext('2d');
  vctx.translate(128,128);
  const vg=vctx.createRadialGradient(0,0,4,0,0,124);
  vg.addColorStop(0,'rgba(6,2,18,0.98)');
  vg.addColorStop(0.22,'rgba(124,58,237,0.85)');
  vg.addColorStop(0.55,'rgba(168,85,247,0.34)');
  vg.addColorStop(1,'rgba(124,58,237,0)');
  vctx.fillStyle=vg;
  vctx.beginPath();
  vctx.arc(0,0,124,0,Math.PI*2);
  vctx.fill();

  vctx.lineCap='round';
  for(let arm=0;arm<5;arm++){
   const base=arm*(Math.PI*2/5);
   vctx.strokeStyle=arm%2===0?'rgba(233,213,255,0.88)':'rgba(192,132,252,0.68)';
   vctx.lineWidth=arm%2===0?3.0:2.0;
   vctx.beginPath();
   for(let s=0;s<=28;s++){
    const u=s/28;
    const ang=base+u*3.3;
    const rad=118*(1-u*0.86);
    const px=Math.cos(ang)*rad;
    const py=Math.sin(ang)*rad;
    if(s===0)vctx.moveTo(px,py);
    else vctx.lineTo(px,py);
   }
   vctx.stroke();
  }

  this.atlas={glow,starburst,vortex};
  return this.atlas;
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
  const grid=document.getElementById('chess-grid');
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
   time,
   actor,
   type,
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

 // Center or symmetric under-hull emitter point rotated by ship angle.
 _resolveMuzzle(pos,localX=0,localY=0){
  if(!localX&&!localY)return {x:pos.x,y:pos.y};
  const ca=Math.cos(pos.angle),sa=Math.sin(pos.angle);
  return {
   x:pos.x+ca*localX-sa*localY,
   y:pos.y+sa*localX+ca*localY
  };
 }

 // Fixed hit offset attached to target hull (within 30% of hull).
 _resolveAttachedHit(tgt,localX=0,localY=0){
  const ca=Math.cos(tgt.angle),sa=Math.sin(tgt.angle);
  return {
   x:tgt.x+ca*localX-sa*localY,
   y:tgt.y+sa*localX+ca*localY
  };
 }

 // 30 smooth C2-continuous trajectories (5 per piece).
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
   // ==== PAWN (5 unique agile dogfighter moves) ====
   case 'pawn_strafe':{
    if(defender){
     x=-r*0.25*Math.cos(a*0.55);y=-r*0.21*Math.sin(a*0.55);
    }else{
     x=r*1.12*Math.sin(a*1.18);y=r*0.64*Math.cos(a*1.18);
    }
    break;
   }
   case 'pawn_circle':{
    if(defender){
     x=-r*0.20*Math.cos(a*0.5);y=-r*0.20*Math.sin(a*0.5);
    }else{
     x=r*0.86*Math.cos(a*1.38);y=r*0.86*Math.sin(a*1.38);
    }
    break;
   }
   case 'pawn_figure_eight':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.48);y=-r*0.18*Math.sin(a*0.48);
    }else{
     x=r*1.16*Math.sin(a*1.06);y=r*0.58*Math.sin(2*a*1.06);
    }
    break;
   }
   case 'pawn_scissor_cross':{
    if(defender){
     x=-r*0.24*Math.sin(a*0.55);y=-r*0.20*Math.cos(a*0.55);
    }else{
     x=r*(1.04*Math.cos(a*1.12)+0.26*Math.cos(2.24*a));
     y=r*(0.80*Math.sin(a*1.12)-0.24*Math.sin(2.24*a));
    }
    break;
   }
   case 'pawn_hit_and_run':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.52);y=-r*0.18*Math.sin(a*0.52);
    }else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const dive=0.98-0.34*Math.pow(Math.sin(3*Math.PI*u),2);
     x=r*dive*Math.cos(a*1.15);
     y=r*dive*0.82*Math.sin(a*1.15);
    }
    break;
   }

   // ==== KNIGHT (5 unique heavy quantum torpedo boat moves) ====
   case 'knight_shield_break':{
    if(defender){
     x=-r*0.26*Math.cos(a*0.5);y=-r*0.22*Math.sin(a*0.5);
    }else{
     x=r*0.98*Math.cos(a*0.86);y=r*0.78*Math.sin(a*0.86);
    }
    break;
   }
   case 'knight_wide_spread':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.48);y=-r*0.20*Math.sin(a*0.48);
    }else{
     x=r*1.06*Math.cos(a*0.74);y=r*0.80*Math.sin(a*0.74);
    }
    break;
   }
   case 'knight_high_yield':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.45);y=-r*0.18*Math.sin(a*0.45);
    }else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const rad=r*lerp(1.08,0.82,u);
     x=rad*Math.cos(a*0.68);y=rad*0.78*Math.sin(a*0.68);
    }
    break;
   }
   case 'knight_cascade':{
    if(defender){
     x=-r*0.25*Math.cos(a*0.52);y=-r*0.20*Math.sin(a*0.52);
    }else{
     x=r*0.98*Math.sin(a*0.82);y=r*0.76*Math.cos(a*0.82);
    }
    break;
   }
   case 'knight_pincer':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.46);y=-r*0.20*Math.sin(a*0.46);
    }else{
     x=r*1.04*Math.cos(a*0.76);y=r*0.74*Math.sin(a*0.76);
    }
    break;
   }

   // ==== ROOK (5 unique fast escort pulse + twin photon moves) ====
   case 'rook_star':{
    if(defender){
     x=-r*0.25*Math.cos(a*0.55);y=-r*0.21*Math.sin(a*0.55);
    }else{
     x=r*1.15*Math.sin(a*1.18);y=r*0.40*Math.sin(2.36*a);
    }
    break;
   }
   case 'rook_sulu':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.5);y=-r*0.22*Math.sin(a*0.5);
    }else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const theta=b.phase+b.direction*(u*Math.PI*2.4+0.35*Math.sin(u*Math.PI*2));
     x=r*1.12*Math.sin(theta)+r*0.18*Math.cos(theta*2);
     y=r*0.68*Math.cos(theta)-r*0.24*Math.sin(theta*2);
    }
    break;
   }
   case 'rook_escort_sweep':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.5);y=-r*0.20*Math.sin(a*0.5);
    }else{
     x=r*1.08*Math.sin(a*0.96);
     y=r*(0.55*Math.cos(a*0.96)+0.24*Math.sin(1.92*a));
    }
    break;
   }
   case 'rook_wingman_slash':{
    if(defender){
     x=-r*0.25*Math.cos(a*0.54);y=-r*0.21*Math.sin(a*0.54);
    }else{
     x=r*1.10*Math.cos(a*1.12);y=r*0.74*Math.sin(a*1.12);
    }
    break;
   }
   case 'rook_broadside_orbit':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.52);y=-r*0.22*Math.sin(a*0.52);
    }else{
     x=r*0.98*Math.cos(a*1.32);y=r*0.86*Math.sin(a*1.32);
    }
    break;
   }

   // ==== BISHOP (5 unique pure science abilities) ====
   case 'bishop_tachyon':
   case 'bishop_gravity_well':
   case 'bishop_subspace_wave':
   case 'bishop_temporal_rift':
   case 'bishop_resonance_pulse':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.44);y=-r*0.22*Math.sin(a*0.44);
    }else{
     x=r*1.04*Math.cos(a*0.76);y=r*0.84*Math.sin(a*0.76);
    }
    break;
   }

   // ==== QUEEN (5 unique nimble apex multi-beam + quantum moves) ====
   case 'queen_multi_lattice':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.56);y=-r*0.24*Math.sin(a*0.56);
    }else{
     x=r*1.02*Math.cos(a*1.05);y=r*0.78*Math.sin(a*1.05);
    }
    break;
   }
   case 'queen_quantum_rain':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.54);y=-r*0.22*Math.sin(a*0.54);
    }else{
     x=r*1.06*Math.sin(a*0.98);y=r*0.76*Math.cos(a*0.98);
    }
    break;
   }
   case 'queen_sovereign_spiral':{
    if(defender){
     x=-r*0.20*Math.cos(a*0.6);y=-r*0.20*Math.sin(a*0.6);
    }else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const orbitR=lerp(r*1.14,r*0.64,u);
     x=orbitR*Math.cos(a*1.45);y=orbitR*0.88*Math.sin(a*1.45);
    }
    break;
   }
   case 'queen_feint_pierce':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.55);y=-r*0.20*Math.sin(a*0.55);
    }else{
     x=r*(1.02*Math.cos(a*1.10)+0.22*Math.sin(2.20*a));
     y=r*0.80*Math.sin(a*1.10);
    }
    break;
   }
   case 'queen_apex_broadside':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.55);y=-r*0.24*Math.sin(a*0.55);
    }else{
     x=r*1.04*Math.cos(a*0.92);y=r*0.78*Math.sin(a*0.92);
    }
    break;
   }

   // ==== KING (5 unique heavy sovereign flagship moves) ====
   case 'king_tractor_lance':{
    if(defender){
     x=-r*0.26*Math.cos(a*0.45);y=-r*0.22*Math.sin(a*0.45);
    }else{
     x=r*0.92*Math.cos(a*0.64);y=r*0.64*Math.sin(a*0.64);
    }
    break;
   }
   case 'king_dreadnought_crush':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.42);y=-r*0.20*Math.sin(a*0.42);
    }else{
     const u=time/Math.max(1,b.explosionTime-b.entryDuration);
     const pressR=r*lerp(1.06,0.56,u);
     x=pressR*Math.cos(a*0.72);y=pressR*0.74*Math.sin(a*0.72);
    }
    break;
   }
   case 'king_converging_broadside':{
    // King enters to fixed broadside station and smoothly pivots in place (explicitly permitted!).
    if(defender){
     x=-r*0.22*Math.cos(a*0.46);y=-r*0.20*Math.sin(a*0.46);
    }else{
     x=r*0.92*Math.cos(b.phase);
     y=r*0.68*Math.sin(b.phase);
    }
    break;
   }
   case 'king_shield_reflect':{
    if(defender){
     x=-r*0.24*Math.cos(a*0.48);y=-r*0.22*Math.sin(a*0.48);
    }else{
     x=r*0.88*Math.cos(a*0.66);y=r*0.64*Math.sin(a*0.66);
    }
    break;
   }
   case 'king_judgment_lance':{
    if(defender){
     x=-r*0.22*Math.cos(a*0.44);y=-r*0.20*Math.sin(a*0.44);
    }else{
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

  return {
   x:b.center.x+x*c-y*s,
   y:b.center.y+x*s+y*c
  };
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
  if(time<b.entryDuration){
   return sampleCurve(b.entries[actor],time);
  }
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
   start:opts.start,
   end:opts.end,
   type:opts.type||'phaser',
   widthFactor:opts.widthFactor||0.038,
   multiCount:opts.multiCount||1,
   pulseHz:opts.pulseHz||0,
   soundAt:opts.soundAt||[],
   muzzleLocalX:Number.isFinite(opts.muzzleLocalX)?opts.muzzleLocalX:0,
   muzzleLocalY:Number.isFinite(opts.muzzleLocalY)?opts.muzzleLocalY:0,
   hitLocalX:Number.isFinite(opts.hitLocalX)?opts.hitLocalX:Math.cos(ang)*rad,
   hitLocalY:Number.isFinite(opts.hitLocalY)?opts.hitLocalY:Math.sin(ang)*rad,
   beamAngle:Math.atan2(dy,dx),
   angleReady:false,
   fadeStarted:false,
   fadeAge:0,
   fadeDuration:BEAM_FADE_TIME,
   done:false,
   frozenHitX:b.defenderPos.x,
   frozenHitY:b.defenderPos.y
  };
 }

 _populateManeuverScript(b){
  const m=b.maneuver;
  const ex=b.explosionTime;
  const c=b.cell;

  switch(m){
   // ======================== PAWN (5) ========================
   case 'pawn_strafe':{
    for(let i=0;i<7;i++){
     const sweep=(i-3)/3;
     this.addSalvo(b,1.15+i*0.44,'attacker','phaser',{
      hitLocalX:sweep*c*0.13,
      hitLocalY:(i%2===0?-1:1)*c*0.06,
      durationOverride:0.24,
      finisher:i===6
     });
    }
    break;
   }
   case 'pawn_circle':{
    for(let i=0;i<6;i++){
     const ang=i*Math.PI/3;
     this.addSalvo(b,1.15+i*0.50,'attacker','phaser',{
      hitLocalX:Math.cos(ang)*c*0.13,
      hitLocalY:Math.sin(ang)*c*0.13,
      finisher:i===5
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
      hitLocalX:(i-1)*c*0.09,
      hitLocalY:((i%2===0)?-1:1)*c*0.06,
      scaleMult:i===2?1.25:1.05,
      durationOverride:0.26,
      finisher:i===2
     });
    }
    break;
   }

   // ======================== KNIGHT (5) ========================
   case 'knight_shield_break':{
    b.defenderPos.shieldActive=true;
    this.addSalvo(b,1.45,'defender','phaser',{miss:true});
    this.addSalvo(b,2.20,'attacker','phaser',{shieldBreak:true});
    for(let i=0;i<4;i++){
     this.addSalvo(b,2.95+i*0.24,'attacker','quantum',{
      spread:(i-1.5)*0.22,
      finisher:i===3,
      hitStop:i===3
     });
    }
    break;
   }
   case 'knight_wide_spread':{
    for(let i=0;i<6;i++){
     const ang=(i-2.5)*0.25;
     this.addSalvo(b,2.05+i*0.09,'attacker','quantum',{
      spread:(i-2.5)*0.24,
      muzzleLocalY:(i-2.5)*c*0.04,
      hitLocalX:Math.cos(ang)*c*0.13,
      hitLocalY:Math.sin(ang)*c*0.13,
      finisher:i===5,
      hitStop:i===5
     });
    }
    break;
   }
   case 'knight_high_yield':{
    b.chargeBuild={start:1.80,end:2.85,color:'#60cfff'};
    this.addSalvo(b,1.50,'defender','phaser',{miss:true});
    this.addSalvo(b,2.85,'attacker','quantum',{
     scaleMult:1.95,
     durationOverride:0.75,
     finisher:true,
     hitStop:true
    });
    break;
   }
   case 'knight_cascade':{
    const waveTimes=[1.85,2.95,4.05];
    for(let wIdx=0;wIdx<3;wIdx++){
     for(let j=0;j<3;j++){
      this.addSalvo(b,waveTimes[wIdx]+j*0.12,'attacker','quantum',{
       spread:(j-1)*0.26,
       finisher:wIdx===2&&j===2,
       hitStop:wIdx===2&&j===2
      });
     }
    }
    break;
   }
   case 'knight_pincer':{
    for(let i=0;i<3;i++){
     const tLaunch=2.05+i*0.95;
     this.addSalvo(b,tLaunch,'attacker','quantum',{
      spread:-0.82,muzzleLocalY:-c*0.12,hitLocalY:-c*0.12,
      finisher:i===2,hitStop:i===2
     });
     this.addSalvo(b,tLaunch,'attacker','quantum',{
      spread:0.82,muzzleLocalY:c*0.12,hitLocalY:c*0.12,
      finisher:i===2
     });
    }
    break;
   }

   // ======================== ROOK (5) ========================
   case 'rook_star':{
    for(let i=0;i<6;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,1.30+i*0.28,'attacker','pulse',{
      muzzleLocalY:side*c*0.11,spread:side*0.06
     });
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
     this.addSalvo(b,3.52+i*0.24,'attacker','pulse',{
      muzzleLocalY:side*c*0.11,spread:side*0.05
     });
    }
    this.addSalvo(b,ex-0.64,'attacker','photon',{muzzleLocalY:-c*0.11,spread:-0.16});
    this.addSalvo(b,ex-0.64,'attacker','photon',{muzzleLocalY:c*0.11,spread:0.16,finisher:true,hitStop:true});
    break;
   }
   case 'rook_escort_sweep':{
    for(let i=0;i<8;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,1.35+i*0.32,'attacker','pulse',{
      muzzleLocalY:side*c*0.12,spread:side*0.08
     });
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
     this.addSalvo(b,1.25+i*0.34,'attacker','pulse',{
      muzzleLocalY:side*c*0.11,spread:side*0.06
     });
    }
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:-c*0.12,spread:-0.18});
    this.addSalvo(b,ex-0.66,'attacker','photon',{muzzleLocalY:c*0.12,spread:0.18,finisher:true,hitStop:true});
    break;
   }

   // ======================== BISHOP (5 — Single-strike Science Beams ONLY) ========================
   case 'bishop_tachyon':{
    b.tachyonDrain={disableAt:2.80};
    for(let i=0;i<6;i++){
     const ang=i*(Math.PI/3);
     this.addSalvo(b,1.45+i*0.70,'attacker','tachyon',{
      hitLocalX:Math.cos(ang)*c*0.10,
      hitLocalY:Math.sin(ang)*c*0.10,
      scaleMult:1.18,
      addRing:true,
      durationOverride:0.28,
      finisher:i===5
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
      hitLocalX:0,hitLocalY:0,
      scaleMult:1.18,
      addRing:i===0,
      durationOverride:0.28,
      finisher:i===gravTimes.length-1
     });
    }
    break;
   }
   case 'bishop_subspace_wave':{
    b.subspaceWave={triggerAt:1.85,disableAt:2.25,waveInterval:0.95,nextWave:1.85};
    for(let i=0;i<5;i++){
     this.addSalvo(b,1.85+i*0.80,'attacker','subspace',{
      hitLocalX:(i%2===0?-1:1)*c*0.09,
      hitLocalY:0,
      scaleMult:1.18,
      addRing:true,
      durationOverride:0.26,
      finisher:i===4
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
      hitLocalX:Math.cos(ang)*c*0.08,
      hitLocalY:Math.sin(ang)*c*0.08,
      scaleMult:1.15,
      addRing:true,
      durationOverride:0.26,
      finisher:i===riftTimes.length-1
     });
    }
    break;
   }
   case 'bishop_resonance_pulse':{
    b.resonancePulse={start:1.55,nextRing:1.60,interval:0.52,rings:[]};
    for(let i=0;i<6;i++){
     const ang=i*(Math.PI/3);
     this.addSalvo(b,1.60+i*0.66,'attacker','resonance',{
      hitLocalX:Math.cos(ang)*c*0.10,
      hitLocalY:Math.sin(ang)*c*0.10,
      scaleMult:1.16,
      durationOverride:0.26,
      finisher:i===5
     });
    }
    break;
   }

   // ======================== QUEEN (5 — Single-strike beams + quantum) ========================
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
       muzzleLocalX:o.mx,muzzleLocalY:o.my,
       hitLocalX:o.hx,hitLocalY:o.hy,
       durationOverride:0.24,
       scaleMult:1.05,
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
      muzzleLocalY:(i%2===0?-1:1)*c*0.12,
      spread:(i-3.5)*0.20,
      hitLocalX:Math.cos(ang)*c*0.13,
      hitLocalY:Math.sin(ang)*c*0.13,
      finisher:i===7,
      hitStop:i===7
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
      muzzleLocalY:(i%2===0?-1:1)*c*0.11,
      spread:(i-1.5)*0.22,
      finisher:i===3,
      hitStop:i===3
     });
    }
    break;
   }
   case 'queen_apex_broadside':{
    this.addSalvo(b,1.70,'defender','phaser',{miss:true});
    for(let i=0;i<6;i++){
     const side=i%2===0?-1:1;
     this.addSalvo(b,1.85+i*0.33,'attacker','phaser',{
      muzzleLocalY:side*c*0.11,
      hitLocalY:side*c*0.08,
      durationOverride:0.24,
      scaleMult:1.18
     });
    }
    for(let i=0;i<5;i++){
     this.addSalvo(b,4.10+i*0.26,'attacker','quantum',{
      muzzleLocalY:(i%2===0?-1:1)*c*0.12,
      spread:(i-2)*0.24,
      finisher:i===4,
      hitStop:i===4
     });
    }
    break;
   }

   // ======================== KING (5 — Only Judgment Lance & Shield Reflect solid) ========================
   case 'king_tractor_lance':{
    b.tractor={start:1.75,end:ex-0.06};
    for(let i=0;i<5;i++){
     this.addSalvo(b,3.85+i*0.60,'attacker','phaser',{
      hitLocalX:0,hitLocalY:0,
      scaleMult:1.65,
      durationOverride:0.28,
      knockback:0.25,
      finisher:i===4,
      hitStop:i===4
     });
    }
    break;
   }
   case 'king_dreadnought_crush':{
    this.addSalvo(b,1.55,'defender','phaser',{miss:true});
    for(let i=0;i<7;i++){
     const ang=i*0.8;
     this.addSalvo(b,2.05+i*0.70,'attacker','phaser',{
      hitLocalX:Math.cos(ang)*c*0.09,
      hitLocalY:Math.sin(ang)*c*0.09,
      scaleMult:1.72,
      durationOverride:0.28,
      knockback:0.28,
      finisher:i===6,
      hitStop:i===6
     });
    }
    break;
   }
   case 'king_converging_broadside':{
    this.addSalvo(b,1.65,'defender','phaser',{miss:true});
    // Single shared focal hit point on defender, fed by 3 symmetric broadside emitters per single-strike wave!
    const fx=0,fy=0;
    const waveTimes=[1.95,2.95,3.95,4.95,5.95];
    for(let wIdx=0;wIdx<waveTimes.length;wIdx++){
     const wt=waveTimes[wIdx];
     const isLast=wIdx===waveTimes.length-1;
     this.addSalvo(b,wt,'attacker','phaser',{
      muzzleLocalX:0,muzzleLocalY:0,hitLocalX:fx,hitLocalY:fy,
      scaleMult:1.38,durationOverride:0.26,finisher:isLast,hitStop:isLast
     });
     this.addSalvo(b,wt,'attacker','phaser',{
      muzzleLocalX:0,muzzleLocalY:-c*0.15,hitLocalX:fx,hitLocalY:fy,
      scaleMult:1.25,durationOverride:0.26
     });
     this.addSalvo(b,wt,'attacker','phaser',{
      muzzleLocalX:0,muzzleLocalY:c*0.15,hitLocalX:fx,hitLocalY:fy,
      scaleMult:1.25,durationOverride:0.26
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

  this._ensureBloomBuffers();
  this._ensureAtlas(cell);

  const minimumSpacing=cell*(0.72*(visuals.attacker.size+visuals.defender.size)/200+0.14);
  const radius=Math.min(Math.max(cell*1.12,minimumSpacing/0.95),width*0.22,height*0.22);
  const margin=Math.min(radius*1.08+cell*0.5,width/2,height/2);
  const bearing=Math.atan2(toCoords.y-fromCoords.y,toCoords.x-fromCoords.x);
  const defenderCoords=options.defenderCoords||toCoords;

  const rest=p=>p&&p.color==='b'?Math.PI/2:-Math.PI/2;
  const attackerHeading=Number.isFinite(options.attackerHeading)?options.attackerHeading:rest(move.piece);
  const defenderHeading=Number.isFinite(options.defenderHeading)?options.defenderHeading:rest(move.captured);

  const particlePool=new Array(MAX_PARTICLES);
  for(let i=0;i<MAX_PARTICLES;i++){
   particlePool[i]={
    active:false,x:0,y:0,vx:0,vy:0,life:0,maxLife:1,
    size:2,color:'#ffffff',kind:'spark',angle:0,spin:0,drag:2.4
   };
  }

  const initAtt={
   ...fromCoords,angle:attackerHeading,yawRate:0,opacity:1,recoilX:0,recoilY:0
  };
  const initDef={
   ...defenderCoords,angle:defenderHeading,yawRate:0,opacity:1,
   knockX:0,knockY:0,knockVx:0,knockVy:0,
   pullBlend:0,empStall:0,empDisabled:false,
   empOriginX:defenderCoords.x,empOriginY:defenderCoords.y,
   spinAngle:defenderHeading,spinStarted:false,
   shieldActive:false,shieldShatter:0,
   ringCount:0,ringConverge:0,
   riftHistory:[],riftCenter:null
  };

  const b={
   move,
   profile,
   maneuver,
   maneuverSpeed:profile.speed,
   effectScale:1.0,
   cell,width,height,radius,minimumSpacing,bearing,visuals,
   center:{
    x:clamp(toCoords.x,margin,width-margin),
    y:clamp(toCoords.y,margin,height-margin)
   },
   fromCoords:{...fromCoords},
   toCoords:{...toCoords},
   defenderCoords:{...defenderCoords},
   direction:Math.random()<0.5?-1:1,
   phase:random(0,Math.PI*2),
   elapsed:0,accumulator:0,interpAlpha:0,timeScale:1,
   hitStopTimer:0,slowMoTimer:0,chromaticTimer:0,chromaticAmount:0,whiteFlashTimer:0,
   duration,
   entryDuration:0.85,
   explosionTime:duration-1.35,
   attackerPos:initAtt,
   defenderPos:initDef,
   prevAttacker:{x:initAtt.x,y:initAtt.y,angle:initAtt.angle},
   prevDefender:{x:initDef.x,y:initDef.y,angle:initDef.angle},
   restingHeading:attackerHeading,
   salvos:[],flares:[],impactFlashes:[],projectiles:[],
   particlePool,particleCursor:0,activeParticleCount:0,
   shockwaves:[],lensFlares:[],
   shakeAmount:0,isDestroyed:false,returnYaw:null,
   continuousBeam:null,extraBeams:[],continuousSoundIdx:0,continuousSparkAt:0,
   transitionFlash:null,transitionFlashed:false,
   chargeBuild:null,judgmentCharge:null,
   tachyonDrain:null,gravityWell:null,vortexPos:null,vortexAlpha:0,vortexAngle:0,pinpointFired:false,
   subspaceWave:null,subspaceRings:[],
   temporalRift:null,
   resonancePulse:null,
   shieldArc:null,tractor:null,thrusterWhip:null,
   sovereignFinale:null,sovereignFlashDone:false,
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
  if(isBattle)this.activeBattle=null;
  else this.activeGlide=null;
  this.onShake(0,0);
  this.clearCanvas();
  if(finish)finish();
 }

 cancelAnimation(){
  this.activeBattle=null;
  this.activeGlide=null;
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
  const pool=b.particlePool;
  let slot=null;
  for(let k=0;k<MAX_PARTICLES;k++){
   const idx=(b.particleCursor+k)%MAX_PARTICLES;
   if(!pool[idx].active){
    slot=pool[idx];
    b.particleCursor=(idx+1)%MAX_PARTICLES;
    break;
   }
  }
  if(!slot){
   slot=pool[b.particleCursor];
   b.particleCursor=(b.particleCursor+1)%MAX_PARTICLES;
  }
  slot.active=true;
  slot.x=opts.x||0;slot.y=opts.y||0;slot.vx=opts.vx||0;slot.vy=opts.vy||0;
  slot.life=opts.life||0.26;slot.maxLife=slot.life;
  slot.size=opts.size||2;slot.color=opts.color||'#ffffff';
  slot.kind=opts.kind||'spark';slot.angle=opts.angle||0;slot.spin=opts.spin||0;
  slot.drag=Number.isFinite(opts.drag)?opts.drag:2.4;
 }

 update(dt){
  if(!Number.isFinite(dt)||dt<=0)return;
  const initial=this.activeBattle||this.activeGlide;
  const realDt=Math.min(dt,0.25);

  if(this.activeBattle&&initial===this.activeBattle){
   const b=this.activeBattle;
   if(b.chromaticTimer>0)b.chromaticTimer=Math.max(0,b.chromaticTimer-realDt);
   if(b.whiteFlashTimer>0)b.whiteFlashTimer=Math.max(0,b.whiteFlashTimer-realDt);

   if(b.hitStopTimer>0){
    b.hitStopTimer=Math.max(0,b.hitStopTimer-realDt);
    b.timeScale=0;
   }else if(b.slowMoTimer>0){
    b.slowMoTimer=Math.max(0,b.slowMoTimer-realDt);
    b.timeScale=0.3;
   }else{
    b.timeScale=1;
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
    muzzleLocalX:salvo.muzzleLocalX||0,
    muzzleLocalY:salvo.muzzleLocalY||0,
    color:weaponColor.color,core:weaponColor.core,
    scale:(salvo.scaleMult||1)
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
  const speedScale=(type==='photon'||type==='quantum')
   ?(style.torpedoSpeedScale||1)
   :1;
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

  if(!style.noMuzzleFlare&&!isBeam){
   b.impactFlashes.push({
    x:source.x,y:source.y,followActor:actor,
    muzzleLocalX:salvo.muzzleLocalX||0,muzzleLocalY:salvo.muzzleLocalY||0,
    age:0,duration:2/SIM_HZ,
    radius:b.cell*0.18*1.4*(salvo.scaleMult||1),
    color:weapon.color,core:weapon.core
   });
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
   muzzleLocalX:salvo.muzzleLocalX||0,
   muzzleLocalY:salvo.muzzleLocalY||0,
   hitLocalX,hitLocalY,
   born,age:0,duration:weapon.duration,
   holdDuration:isBeam?Math.max(BEAM_GROW_TIME+2/SIM_HZ,weapon.duration-BEAM_FADE_TIME):weapon.duration,
   fadeStarted:false,fadeAge:0,fadeDuration:BEAM_FADE_TIME,
   x:source.x,y:source.y,
   sourceX:source.x,sourceY:source.y,
   targetX:initTargetX,targetY:initTargetY,
   offsetX,offsetY,
   controlX:(source.x+initTargetX)/2-dy/distance*bend,
   controlY:(source.y+initTargetY)/2+dx/distance*bend,
   angle:Math.atan2(dy,dx),
   spinPhase:random(0,Math.PI*2),
   hitTriggered:false
  });

  this.playSound(weapon.sound);
 }

 _updateContinuousBeamInstance(b,cb,dt,isPrimary){
  const t=b.elapsed;
  if(cb.done||t<cb.start)return;
  const src=b.attackerPos;
  const tgt=b.defenderPos;
  const mPos=this._resolveMuzzle(src,cb.muzzleLocalX,cb.muzzleLocalY);

  if(!cb.fadeStarted&&t>=cb.end){
   const hit=this._resolveAttachedHit(tgt,cb.hitLocalX,cb.hitLocalY);
   cb.fadeStarted=true;
   cb.fadeAge=0;
   cb.frozenHitX=hit.x;
   cb.frozenHitY=hit.y;
  }

  let endX,endY;
  if(cb.fadeStarted){
   cb.fadeAge+=dt;
   if(b.isDestroyed){
    endX=cb.frozenHitX;
    endY=cb.frozenHitY;
   }else{
    const h=this._resolveAttachedHit(tgt,cb.hitLocalX,cb.hitLocalY);
    endX=h.x;endY=h.y;
   }
   if(cb.fadeAge>=cb.fadeDuration)cb.done=true;
  }else{
   const h=this._resolveAttachedHit(tgt,cb.hitLocalX,cb.hitLocalY);
   endX=h.x;endY=h.y;

   if(isPrimary){
    while(cb.soundAt&&b.continuousSoundIdx<cb.soundAt.length&&t>=cb.soundAt[b.continuousSoundIdx]){
     b.continuousSoundIdx++;
     this.playSound('playPhaser');
    }
    const reach=clamp((t-cb.start)/BEAM_GROW_TIME,0,1);
    if(reach>=1&&t>=b.continuousSparkAt){
     b.continuousSparkAt=t+SPARK_INTERVAL;
     const w=b.visuals.attacker.weapons[cb.type]||WEAPONS[cb.type]||b.visuals.attacker.weapons.phaser;
     this.addImpactBurst(b,endX,endY,w.color,5,false,{ring:false,shake:1.6*(b.visuals.attacker.style.shakeScale||1)});
    }
   }
  }

  const desiredAng=Math.atan2(endY-mPos.y,endX-mPos.x);
  if(!cb.angleReady){
   cb.angleReady=true;
   cb.beamAngle=desiredAng;
  }else{
   const diff=wrap(desiredAng-cb.beamAngle);
   cb.beamAngle+=clamp(diff,-MAX_BEAM_STEP_ANGLE,MAX_BEAM_STEP_ANGLE);
  }
  const dist=Math.hypot(endX-mPos.x,endY-mPos.y);
  const reach=cb.fadeStarted?1:clamp((t-cb.start)/BEAM_GROW_TIME,0,1);
  cb.renderStartX=mPos.x;
  cb.renderStartY=mPos.y;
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

  // 1. Update ship positions FIRST so all anchored beams & weapons track same-frame coords
  if(!b.isDestroyed){
   for(const actor of ['attacker','defender']){
    const pos=this.getActor(b,actor);
    const sample=this.flightSample(b,actor,Math.min(t,b.explosionTime));

    if(actor==='attacker'){
     pos.recoilX=(pos.recoilX||0)*Math.exp(-16*dt);
     pos.recoilY=(pos.recoilY||0)*Math.exp(-16*dt);
     pos.x=sample.x+pos.recoilX;
     pos.y=sample.y+pos.recoilY;
    }else{
     let targetX=sample.x;
     let targetY=sample.y;

     // Record recent motion history for Bishop Temporal Rift smooth rewind-replay
     if(b.temporalRift){
      if(t<b.temporalRift.start){
       pos.riftHistory.push({x:sample.x,y:sample.y});
       if(pos.riftHistory.length>72)pos.riftHistory.shift();
      }else if(pos.riftHistory.length>1){
       if(!pos.riftCenter){
        pos.riftCenter={x:sample.x,y:sample.y};
       }
       const riftDur=Math.max(0.2,b.temporalRift.snapAt-b.temporalRift.start);
       const ru=clamp((t-b.temporalRift.start)/riftDur,0,1);
       const phase=(t-b.temporalRift.start)/b.temporalRift.loopPeriod;
       const ping=0.5+0.5*Math.cos(phase*Math.PI);
       const fIdx=ping*(pos.riftHistory.length-1);
       const i0=Math.floor(fIdx);
       const i1=Math.min(pos.riftHistory.length-1,i0+1);
       const frac=fIdx-i0;
       const px=lerp(pos.riftHistory[i0].x,pos.riftHistory[i1].x,frac);
       const py=lerp(pos.riftHistory[i0].y,pos.riftHistory[i1].y,frac);
       if(t>=b.temporalRift.snapAt){
        const su=smooth((t-b.temporalRift.snapAt)/Math.max(0.05,b.explosionTime-b.temporalRift.snapAt));
        targetX=lerp(px,pos.riftCenter.x,su);
        targetY=lerp(py,pos.riftCenter.y,su);
       }else{
        targetX=lerp(px,pos.riftCenter.x,ru*0.25);
        targetY=lerp(py,pos.riftCenter.y,ru*0.25);
       }
      }
     }

     // Bishop Inverse Tachyon & Subspace Wave disable + drift slow
     const disableAt=(b.tachyonDrain&&b.tachyonDrain.disableAt)||(b.subspaceWave&&b.subspaceWave.disableAt);
     if(disableAt&&t>=disableAt){
      if(!pos.empDisabled){
       pos.empDisabled=true;
       pos.empOriginX=sample.x;
       pos.empOriginY=sample.y;
      }
      pos.empStall=Math.min(1,pos.empStall+dt*2.4);
      targetX=lerp(sample.x,pos.empOriginX,smooth(pos.empStall));
      targetY=lerp(sample.y,pos.empOriginY,smooth(pos.empStall));
      if(t>=b.explosionTime-(b.explosionTime-disableAt)/3){
       targetX+=Math.sin(t*72)*0.9;
       targetY+=Math.cos(t*84)*0.9;
      }
     }

     // Bishop Nebula Resonance Pulse: <= 1px harmonic vibration (no hull crack decals!)
     if(b.resonancePulse&&t>=b.resonancePulse.start){
      const ru=clamp((t-b.resonancePulse.start)/(b.explosionTime-b.resonancePulse.start),0,1);
      if(ru>0.666){
       targetX+=Math.sin(t*88)*0.95;
       targetY+=Math.cos(t*94)*0.95;
      }
     }

     // Continuous beam <= 1px hull jitter ONLY in last third of active beam
     if(b.continuousBeam&&!b.continuousBeam.fadeStarted&&t>=b.continuousBeam.start){
      const cb=b.continuousBeam;
      const lastThird=cb.start+(cb.end-cb.start)*0.666;
      if(t>=lastThird){
       targetX+=Math.sin(t*76)*0.95;
       targetY+=Math.cos(t*82)*0.95;
      }
     }

     // King Tractor Lock pull & <= 1px shudder
     if(b.tractor&&t>=b.tractor.start&&t<=b.tractor.end){
      const pullU=smooth(clamp((t-b.tractor.start)/0.65,0,1));
      const dx=b.attackerPos.x-targetX;
      const dy=b.attackerPos.y-targetY;
      const dist=Math.hypot(dx,dy)||1;
      const desired=b.cell*1.05;
      if(dist>desired){
       const pulledX=b.attackerPos.x-(dx/dist)*desired;
       const pulledY=b.attackerPos.y-(dy/dist)*desired;
       targetX=lerp(targetX,pulledX,pullU);
       targetY=lerp(targetY,pulledY,pullU);
      }
      targetX+=Math.sin(t*58)*0.85*pullU;
      targetY+=Math.cos(t*64)*0.85*pullU;
     }

     // Bishop Gravity Well orbital capture (fixed 1.0 scale)
     if(b.gravityWell&&b.vortexPos&&t>=b.gravityWell.pullStart){
      const gw=b.gravityWell;
      pos.pullBlend=smooth(clamp((t-gw.pullStart)/0.60,0,1));
      const pu=smooth(clamp((t-gw.pullStart)/(b.explosionTime-gw.pullStart),0,1));
      const orbitAngle=pu*Math.PI*4.5;
      const orbitDist=lerp(b.cell*0.48,b.cell*0.06,pu);
      const vortexX=b.vortexPos.x+Math.cos(orbitAngle)*orbitDist;
      const vortexY=b.vortexPos.y+Math.sin(orbitAngle)*orbitDist;
      targetX=lerp(targetX,vortexX,pos.pullBlend);
      targetY=lerp(targetY,vortexY,pos.pullBlend);
      if(!pos.spinStarted){
       pos.spinStarted=true;
       pos.spinAngle=pos.angle;
      }
      pos.spinAngle+=dt*(5+pu*14);
      pos.angle=pos.spinAngle;
     }

     pos.x=targetX+pos.knockX;
     pos.y=targetY+pos.knockY;
     pos.knockX+=pos.knockVx*dt;
     pos.knockY+=pos.knockVy*dt;
     pos.knockVx*=Math.exp(-4.5*dt);
     pos.knockVy*=Math.exp(-4.5*dt);
    }

    // Orientation / King in-place pivot tracking
    if(actor==='attacker'&&(b.maneuver==='king_converging_broadside'||b.maneuver==='king_tractor_lance'||b.maneuver==='king_dreadnought_crush'||b.maneuver==='king_shield_reflect'||b.maneuver==='king_judgment_lance')){
     const ang=Math.atan2(b.defenderPos.y-pos.y,b.defenderPos.x-pos.x);
     const err=wrap(ang-pos.angle);
     const dAng=clamp(err*(1-Math.exp(-8*dt)),-5.5*dt,5.5*dt);
     pos.angle+=dAng;
     pos.yawRate=dt>0?dAng/dt:0;
    }else if(actor==='attacker'&&b.maneuver==='rook_sulu'&&b.thrusterWhip&&t>=b.thrusterWhip.start&&t<=b.thrusterWhip.end){
     const u=smooth((t-b.thrusterWhip.start)/(b.thrusterWhip.end-b.thrusterWhip.start));
     const ang=Math.atan2(b.defenderPos.y-pos.y,b.defenderPos.x-pos.x);
     const dAng=wrap(ang-pos.angle)*clamp(u*14*dt,0,1);
     pos.angle+=dAng;
     pos.yawRate=dt>0?dAng/dt:0;
    }else if(!(actor==='defender'&&b.gravityWell&&t>=b.gravityWell.pullStart)){
     this.turn(pos,sample,dt);
    }
   }

   if(b.transitionFlash&&!b.transitionFlashed&&t>=b.transitionFlash.at){
    b.transitionFlashed=true;
    b.impactFlashes.push({
     x:b.attackerPos.x,y:b.attackerPos.y,followActor:'attacker',
     age:0,duration:4/SIM_HZ,radius:b.cell*0.40,
     color:b.transitionFlash.color,core:'#ffffff'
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
      x:b.attackerPos.x,y:b.attackerPos.y,
      radius:6,speed:b.cell*3.2,opacity:0.9,color:'#60a5fa',lineWidth:3.5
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
      x:b.defenderPos.x,y:b.defenderPos.y,
      radius:b.cell*0.48,speed:-b.cell*0.45,opacity:0.75,color:'#a78bfa',lineWidth:2.2
     });
    }
   }

   for(const salvo of b.salvos){
    if(!salvo.fired&&t>=salvo.time){
     salvo.fired=true;
     this.queueSalvo(b,salvo);
    }
    if(salvo.pendingFire&&!salvo.launched&&t>=salvo.fireAt){
     salvo.pendingFire=false;
     salvo.launched=true;
     this.fire(b,salvo);
    }
   }
  }

  // Trigger guaranteed final explosion (fade active beams smoothly over 6f at last hit point)
  if(!b.isDestroyed&&t>=b.explosionTime){
   b.isDestroyed=true;
   for(let i=b.projectiles.length-1;i>=0;i--){
    const s=b.projectiles[i];
    if(s.isBeam){
     if(!s.fadeStarted){
      s.fadeStarted=true;s.fadeAge=0;s.frozenHitX=s.targetX;s.frozenHitY=s.targetY;
     }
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

   const p=b.attackerPos;
   const T=b.duration-b.explosionTime;
   const goal=p.angle+wrap(b.restingHeading-p.angle);
   b.returnYaw=polynomial(p.angle,p.yawRate||0,0,goal,0,0,T);

   const exitStart=this.flightSample(b,'attacker',b.explosionTime);
   b.exitCurve=curve(exitStart,b.toCoords,T);

   const expColor=b.visuals.attacker.style.explosionColor||b.visuals.attacker.weapons.photon.color;
   this.playSound('playChiptuneExplosion');

   b.impactFlashes.push({
    x:b.defenderPos.x,y:b.defenderPos.y,age:0,duration:4/SIM_HZ,
    radius:b.cell*1.12,color:expColor,core:'#ffffff'
   });
   b.lensFlares.push({
    x:b.defenderPos.x,y:b.defenderPos.y,age:0,duration:0.40,
    width:b.cell*3.2,color:expColor
   });

   if(b.sovereignFinale){
    b.slowMoTimer=0.50;
    b.timeScale=0.3;
   }

   b.chromaticTimer=2/SIM_HZ;
   b.chromaticAmount=4.5;
   this.addImpactBurst(b,b.defenderPos.x,b.defenderPos.y,expColor,85,true,{ring:true,shake:10*(b.visuals.attacker.style.shakeScale||1)});
  }

  if(b.isDestroyed){
   const sample=sampleCurve(b.exitCurve,t-b.explosionTime);
   const u=clamp((t-b.explosionTime)/b.exitCurve.T,0,1);
   b.attackerPos.x=sample.x;
   b.attackerPos.y=sample.y;
   b.attackerPos.angle=evaluate(b.returnYaw,u,b.exitCurve.T).p;
   b.defenderPos.opacity=1-smooth((t-b.explosionTime)/0.35);

   if(b.vortexPos&&b.gravityWell){
    b.vortexAngle+=dt*Math.PI*1.35;
    b.vortexAlpha=Math.max(0,1-(t-b.explosionTime)/0.55);
   }
  }

  // Update primary continuous beam & extra beams AFTER ship positions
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

  for(let i=b.projectiles.length-1;i>=0;i--){
   const shot=b.projectiles[i];
   shot.age+=dt;
   const src=this.getActor(b,shot.actor);
   const tgt=this.getTarget(b,shot.actor);
   const mPos=this._resolveMuzzle(src,shot.muzzleLocalX,shot.muzzleLocalY);

   if(shot.isBeam){
    shot.sourceX=mPos.x;
    shot.sourceY=mPos.y;

    let hitX,hitY;
    if(shot.fadeStarted&&b.isDestroyed){
     hitX=shot.frozenHitX;hitY=shot.frozenHitY;
    }else if(shot.reflect&&b.shieldArc){
     const ang=Math.atan2(src.y-tgt.y,src.x-tgt.x);
     hitX=tgt.x+Math.cos(ang)*b.cell*0.48;
     hitY=tgt.y+Math.sin(ang)*b.cell*0.48;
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

    if(!shot.hitTriggered&&reach>=1){
     shot.hitTriggered=true;
     if(!shot.miss){
      if(shot.reflect){
       if(b.shieldArc)b.shieldArc.charge=Math.min(1,(b.shieldArc.charge||0)+0.28);
       this.addImpactBurst(b,hitX,hitY,'#fde047',6,false,{ring:false,shake:2.2});
      }else{
       if(shot.shieldBreak){
        tgt.shieldActive=false;
        tgt.shieldShatter=14/SIM_HZ;
       }
       this.addImpactBurst(b,hitX,hitY,shot.weapon.color,6,false,{
        ring:shot.addRing||shot.shieldBreak,
        shake:(shot.knockback?4.5:2.2)*(b.visuals[shot.actor].style.shakeScale||1)
       });
       if(shot.addRing)tgt.ringCount=(tgt.ringCount||0)+1;
       if(shot.knockback&&shot.actor==='attacker'){
        const dx=tgt.x-b.attackerPos.x,dy=tgt.y-b.attackerPos.y;
        const d=Math.hypot(dx,dy)||1;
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
    const goalX=h.x+shot.offsetX;
    const goalY=h.y+shot.offsetY;
    const steer=1-Math.exp(-18*dt);
    shot.targetX=lerp(shot.targetX,goalX,steer);
    shot.targetY=lerp(shot.targetY,goalY,steer);

    const v=1-u;
    shot.x=v*v*shot.sourceX+2*v*u*shot.controlX+u*u*shot.targetX;
    shot.y=v*v*shot.sourceY+2*v*u*shot.controlY+u*u*shot.targetY;
    const dx=2*v*(shot.controlX-shot.sourceX)+2*u*(shot.targetX-shot.controlX);
    const dy=2*v*(shot.controlY-shot.sourceY)+2*u*(shot.targetY-shot.controlY);
    shot.angle=Math.atan2(dy,dx);

    if(shot.age>=shot.duration-1e-9){
     if(!shot.miss){
      const isTorpedo=shot.type!=='pulse';
      const style=b.visuals[shot.actor].style;
      this.addImpactBurst(b,shot.targetX,shot.targetY,shot.weapon.color,shot.finisher?8:6,false,{
       ring:isTorpedo||shot.addRing,
       shake:(shot.finisher?4.8:2.4)*(style.shakeScale||1)
      });
      if(shot.addRing)tgt.ringCount=(tgt.ringCount||0)+1;
      if(shot.hitStop)b.hitStopTimer=3/SIM_HZ;
     }
     b.projectiles.splice(i,1);
    }
   }
  }

  if(b.sovereignFinale&&!b.sovereignFlashDone&&t>=b.sovereignFinale.flashAt){
   b.sovereignFlashDone=true;
   b.whiteFlashTimer=3/SIM_HZ;
   b.defenderPos.ringConverge=1;
  }

  for(let i=b.lensFlares.length-1;i>=0;i--){
   b.lensFlares[i].age+=dt;
   if(b.lensFlares[i].age>=b.lensFlares[i].duration)b.lensFlares.splice(i,1);
  }

  let activeCount=0;
  for(let i=0;i<MAX_PARTICLES;i++){
   const p=b.particlePool[i];
   if(!p.active)continue;
   p.life-=dt;
   if(p.life<=0){
    p.active=false;
    continue;
   }
   activeCount++;
   if(p.drag>0){
    const d=Math.exp(-p.drag*dt);
    const travel=(1-d)/p.drag;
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
   w.opacity-=dt*2.2;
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
  const actualCount=large?count:Math.min(8,count);
  const palette=large?['#ffffff','#fff3c4',color,'#ff6622']:['#ffffff',color];
  for(let i=0;i<actualCount;i++){
   const a=random(0,Math.PI*2);
   const speed=b.cell*(large?random(0.65,2.6):random(0.18,0.52));
   const life=large?random(0.45,1.10):random(0.10,0.22);
   this._spawnParticle(b,{
    x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life,
    size:Math.max(1.2,b.cell*(large?random(0.018,0.052):0.016)),
    color:palette[i%palette.length],
    kind:large&&i%3===0?'ember':'spark',
    angle:a,spin:random(-6,6),drag:large?2.0:3.6
   });
  }

  if(!large){
   b.impactFlashes.push({
    x,y,age:0,duration:3/SIM_HZ,radius:b.cell*0.18,color,core:'#ffffff'
   });
  }

  if(opts.ring){
   b.shockwaves.push({
    x,y,radius:3,
    speed:b.cell*(large?1.80:0.90),
    opacity:large?1:0.75,color,lineWidth:large?3.4:1.8
   });
   if(large){
    b.shockwaves.push({
     x,y,radius:2,speed:b.cell*1.15,opacity:0.70,color:'#ffffff',lineWidth:2.0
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

 _drawCalmBeam(ctx,sx,sy,tx,ty,w,width,alpha,t){
  const len=Math.hypot(tx-sx,ty-sy);
  if(len<1||alpha<=0.01)return;

  const flicker=Math.sin(t*28)*1.0;
  const glowWidth=Math.max(3,width*1.45+flicker);
  const coreWidth=clamp(width*0.34,1.8,3.2);

  ctx.save();
  ctx.lineCap='round';

  ctx.globalAlpha=alpha*0.72;
  ctx.strokeStyle=w.color;
  ctx.lineWidth=glowWidth;
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(tx,ty);ctx.stroke();

  if(w.mid&&w.mid!==w.color){
   ctx.globalAlpha=alpha*0.58;
   ctx.strokeStyle=w.mid;
   ctx.lineWidth=Math.max(2.2,width*0.85+flicker*0.4);
   ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(tx,ty);ctx.stroke();
  }

  ctx.globalAlpha=alpha;
  ctx.strokeStyle=w.core||'#ffffff';
  ctx.lineWidth=coreWidth;
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(tx,ty);ctx.stroke();

  ctx.restore();
 }

 _drawEnergyLayer(ctx,b,t,attPos,defPos,atlas){
  // 1. Science Moves & Special Charge Auras
  if(b.vortexPos&&b.vortexAlpha>0&&atlas){
   const vr=b.cell*1.08;
   ctx.save();
   ctx.translate(b.vortexPos.x,b.vortexPos.y);
   ctx.globalAlpha=b.vortexAlpha;
   ctx.strokeStyle='rgba(233,213,255,0.52)';
   ctx.lineWidth=2.2;
   ctx.beginPath();ctx.arc(0,0,vr*(1.04+0.03*Math.sin(t*8)),0,Math.PI*2);ctx.stroke();
   ctx.rotate(b.vortexAngle);
   ctx.drawImage(atlas.vortex,-vr,-vr,vr*2,vr*2);
   ctx.restore();
  }

  if(b.temporalRift&&t>=b.temporalRift.start&&!b.isDestroyed){
   const cx=defPos.x,cy=defPos.y;
   ctx.save();
   ctx.translate(cx,cy);
   ctx.rotate(t*2.4);
   ctx.globalAlpha=0.72;
   ctx.strokeStyle='#a78bfa';
   ctx.lineWidth=2.2;
   ctx.setLineDash([8,6]);
   ctx.beginPath();ctx.arc(0,0,b.cell*0.46,0,Math.PI*2);ctx.stroke();
   ctx.strokeStyle='#67e8f9';
   ctx.beginPath();ctx.arc(0,0,b.cell*0.34,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }

  if(b.tractor&&t>=b.tractor.start&&t<=b.tractor.end&&!b.isDestroyed){
   const sx=attPos.x,sy=attPos.y;
   const tx=defPos.x,ty=defPos.y;
   ctx.save();
   ctx.globalAlpha=0.68;
   ctx.strokeStyle='#10b981';
   ctx.lineWidth=Math.max(4,b.cell*0.09);
   ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(tx,ty);ctx.stroke();
   ctx.strokeStyle='#67e8f9';
   ctx.lineWidth=Math.max(1.8,b.cell*0.035);
   ctx.setLineDash([10,10]);
   ctx.lineDashOffset=-t*105;
   ctx.stroke();
   ctx.setLineDash([]);

   ctx.translate(tx,ty);
   ctx.rotate(t*1.6);
   ctx.strokeStyle='#22d3ee';
   ctx.lineWidth=1.8;
   ctx.beginPath();ctx.arc(0,0,b.cell*0.38,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }

  if(b.chargeBuild&&t>=b.chargeBuild.start&&t<=b.chargeBuild.end&&!b.isDestroyed){
   const u=clamp((t-b.chargeBuild.start)/(b.chargeBuild.end-b.chargeBuild.start),0,1);
   const r=b.cell*(0.10+0.24*u);
   ctx.save();
   ctx.globalAlpha=0.45+0.5*u;
   if(atlas)ctx.drawImage(atlas.glow,attPos.x-r*1.5,attPos.y-r*1.5,r*3,r*3);
   ctx.fillStyle='#ffffff';
   ctx.beginPath();ctx.arc(attPos.x,attPos.y,r*0.45,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }

  if(b.judgmentCharge&&t>=b.judgmentCharge.start&&t<b.judgmentCharge.end&&!b.isDestroyed){
   const u=clamp((t-b.judgmentCharge.start)/(b.judgmentCharge.end-b.judgmentCharge.start),0,1);
   const r=b.cell*(0.75-0.55*u);
   ctx.save();
   ctx.globalAlpha=0.4+0.55*u;
   ctx.strokeStyle=b.visuals.attacker.weapons.phaser.color;
   ctx.lineWidth=2.6;
   ctx.beginPath();ctx.arc(attPos.x,attPos.y,r,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }

  // 2. Continuous & Multi-Lattice Beams (4f grow, steady anchored +/-1px flicker, 6f fade on end/destroy)
  for(const cb of [b.continuousBeam,...b.extraBeams]){
   if(!cb||cb.done||t<cb.start)continue;
   const w=b.visuals.attacker.weapons[cb.type]||WEAPONS[cb.type]||b.visuals.attacker.weapons.phaser;
   let width=Math.max(2.6,b.cell*(cb.widthFactor||0.038));
   if(cb.pulseHz){
    width*=0.76+0.36*Math.abs(Math.sin(Math.PI*cb.pulseHz*t));
   }
   this._drawCalmBeam(ctx,cb.renderStartX,cb.renderStartY,cb.renderEndX,cb.renderEndY,w,width,cb.renderAlpha,t);
   if(atlas&&cb.renderAlpha>0.1){
    const cr=b.cell*0.16;
    ctx.save();
    ctx.globalAlpha=0.52*cb.renderAlpha;
    ctx.drawImage(atlas.glow,cb.renderEndX-cr,cb.renderEndY-cr,cr*2,cr*2);
    ctx.restore();
   }
  }

  // 3. Muzzle charge flares
  for(const f of b.flares){
   const u=clamp(f.age/f.duration,0,1);
   const r=b.cell*0.18*f.scale*(0.5+0.5*u);
   ctx.save();
   ctx.globalAlpha=0.72*Math.sin(u*Math.PI);
   if(atlas)ctx.drawImage(atlas.glow,f.x-r,f.y-r,r*2,r*2);
   ctx.fillStyle=f.color;
   ctx.beginPath();ctx.arc(f.x,f.y,r*0.35,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }

  // 4. Discrete Beams, Pulse Bolts & Core-Only Torpedoes (NO tails!)
  for(const shot of b.projectiles){
   const w=shot.weapon;

   if(shot.isBeam){
    const alpha=shot.fadeStarted?Math.max(0,1-shot.fadeAge/shot.fadeDuration):1;
    const baseW=shot.type==='white_gold_hyper'
     ?Math.max(4.0,b.cell*0.062)
     :Math.max(2.4,b.cell*0.036);
    this._drawCalmBeam(ctx,shot.sourceX,shot.sourceY,shot.targetX,shot.targetY,w,baseW*(shot.scaleMult||1),alpha,t);
   }else if(shot.type==='pulse'){
    ctx.save();
    ctx.translate(shot.x,shot.y);
    ctx.rotate(shot.angle);
    const len=b.cell*0.24*(shot.scaleMult||1);
    const thick=Math.max(2.4,b.cell*0.042)*(shot.scaleMult||1);
    ctx.globalAlpha=0.68;
    ctx.strokeStyle=w.color;
    ctx.lineWidth=thick*1.8;
    ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-len*0.5,0);ctx.lineTo(len*0.5,0);ctx.stroke();
    ctx.globalAlpha=1;
    ctx.strokeStyle=w.core;
    ctx.lineWidth=thick*0.45;
    ctx.stroke();
    ctx.restore();
   }else{
    const r=Math.max(2.8,b.cell*(shot.type==='quantum'?0.048:0.044))*(shot.scaleMult||1);
    ctx.save();
    ctx.translate(shot.x,shot.y);

    if(shot.type==='quantum'){
     const p8=1+0.20*Math.sin(t*8*Math.PI*2);
     if(atlas){
      const hr=r*2.2;
      ctx.globalAlpha=0.62;
      ctx.drawImage(atlas.glow,-hr,-hr,hr*2,hr*2);
     }
     ctx.globalAlpha=0.80;
     ctx.strokeStyle=w.color;
     ctx.lineWidth=1.6;
     ctx.beginPath();ctx.arc(0,0,r*1.35*p8,0,Math.PI*2);ctx.stroke();
    }else if(shot.torpedoStyle==='romulan_plasma'){
     const p3=1+0.20*Math.sin(t*3*Math.PI*2+shot.spinPhase);
     if(atlas){
      const hr=r*2.4*p3;
      ctx.globalAlpha=0.58;
      ctx.drawImage(atlas.glow,-hr,-hr,hr*2,hr*2);
     }
     ctx.fillStyle=w.color;
     ctx.globalAlpha=0.88;
     ctx.beginPath();ctx.arc(0,0,r*1.25*p3,0,Math.PI*2);ctx.fill();
    }else if(shot.torpedoStyle==='cardassian_angular'){
     ctx.rotate(shot.angle+t*5);
     ctx.fillStyle=w.mid;
     ctx.fillRect(-r*1.15,-r*1.15,r*2.3,r*2.3);
    }else if(shot.torpedoStyle==='borg_plasma'){
     ctx.rotate(t*3);
     ctx.strokeStyle=w.color;
     ctx.lineWidth=1.8;
     ctx.strokeRect(-r*1.15,-r*1.15,r*2.3,r*2.3);
     ctx.fillStyle=w.color;
     ctx.beginPath();ctx.arc(0,0,r*0.85,0,Math.PI*2);ctx.fill();
    }else{
     if(atlas){
      ctx.save();
      ctx.rotate(t*6*Math.PI*2+shot.spinPhase);
      const sr=r*2.5;
      ctx.globalAlpha=0.85;
      ctx.drawImage(atlas.starburst,-sr,-sr,sr*2,sr*2);
      ctx.restore();
     }
     ctx.fillStyle=w.color;
     ctx.globalAlpha=0.92;
     ctx.beginPath();ctx.arc(0,0,r*1.05,0,Math.PI*2);ctx.fill();
    }

    ctx.globalAlpha=1;
    ctx.fillStyle=w.core||'#ffffff';
    ctx.beginPath();ctx.arc(0,0,r*0.52,0,Math.PI*2);ctx.fill();
    ctx.restore();
   }
  }

  // 5. Science Rings (Bishop Resonance Pulse & Queen Sovereign Spiral)
  if(defPos.ringCount>0&&defPos.opacity>0){
   ctx.save();
   ctx.translate(defPos.x,defPos.y);
   for(let rIdx=0;rIdx<defPos.ringCount;rIdx++){
    const baseR=b.cell*(0.30+rIdx*0.07)*(1-defPos.ringConverge*0.75);
    ctx.globalAlpha=defPos.opacity*0.62;
    ctx.strokeStyle=b.resonancePulse?'#a78bfa':(rIdx%2===0?'#60cfff':'#fef08a');
    ctx.lineWidth=2.0;
    ctx.beginPath();ctx.arc(0,0,Math.max(4,baseR),0,Math.PI*2);ctx.stroke();
   }
   ctx.restore();
  }

  // 6. Contact flashes (3f) & final detonation flash
  for(const fl of b.impactFlashes){
   const u=clamp(fl.age/fl.duration,0,1);
   const r=fl.radius*(1-0.2*u);
   ctx.save();
   ctx.globalAlpha=(1-u)*0.90;
   if(atlas)ctx.drawImage(atlas.glow,fl.x-r*1.2,fl.y-r*1.2,r*2.4,r*2.4);
   ctx.fillStyle='#ffffff';
   ctx.beginPath();ctx.arc(fl.x,fl.y,r*0.5,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }

  // 7. Shockwaves + Lens flares + Pooled Sparks
  for(const w of b.shockwaves){
   ctx.save();
   ctx.strokeStyle=w.color;
   ctx.globalAlpha=Math.max(0,w.opacity);
   ctx.lineWidth=w.lineWidth||2.0;
   ctx.beginPath();ctx.arc(w.x,w.y,w.radius,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }

  for(const lf of b.lensFlares){
   const u=clamp(lf.age/lf.duration,0,1);
   const alpha=(1-u)*(1-u)*0.78;
   ctx.save();
   ctx.globalAlpha=alpha;
   ctx.translate(lf.x,lf.y);
   const hw=lf.width*(0.65+0.4*u);
   const g=ctx.createLinearGradient(-hw,0,hw,0);
   g.addColorStop(0,'rgba(255,255,255,0)');
   g.addColorStop(0.5,lf.color);
   g.addColorStop(1,'rgba(255,255,255,0)');
   ctx.fillStyle=g;
   ctx.fillRect(-hw,-3,hw*2,6);
   ctx.fillStyle='#ffffff';
   ctx.fillRect(-hw*0.42,-1.2,hw*0.84,2.4);
   ctx.restore();
  }

  for(let i=0;i<MAX_PARTICLES;i++){
   const p=b.particlePool[i];
   if(!p.active)continue;
   const a=clamp(p.life/p.maxLife,0,1);
   ctx.save();
   ctx.globalAlpha=a;
   ctx.fillStyle=p.color;
   if(p.kind==='ember'){
    ctx.translate(p.x,p.y);
    ctx.rotate(p.angle);
    ctx.fillRect(-p.size*1.3,-p.size*0.55,p.size*2.6,p.size*1.1);
   }else{
    ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();
   }
   ctx.restore();
  }
 }

 render(drawPieceFn){
  if(!this.ctx||!this.canvas)return;
  this.clearCanvas();
  const ctx=this.ctx;

  if(this.activeGlide){
   const g=this.activeGlide;
   const gx=lerp(g.prev.x,g.current.x,g.interpAlpha);
   const gy=lerp(g.prev.y,g.current.y,g.interpAlpha);
   drawPieceFn(ctx,g.move.piece,gx,gy,1,g.heading);
   return;
  }

  const b=this.activeBattle;
  if(!b)return;
  const t=b.elapsed;
  const atlas=this._ensureAtlas(b.cell);

  const attPos={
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

  this._ensureBloomBuffers();

  // Pass A: Calm offscreen HDR bloom + sharp energy cores underneath ship PNGs
  const gc=this.glowCtx;
  if(gc&&this.glowCanvas){
   gc.save();
   gc.setTransform(1,0,0,1,0,0);
   gc.clearRect(0,0,this.bloomW,this.bloomH);
   gc.globalCompositeOperation='lighter';
   this._drawEnergyLayer(gc,b,t,attPos,defPos,atlas);
   gc.restore();

   if(this.blurCtx&&this.blurCanvas){
    const factor=b.activeParticleCount>1500?0.125:b.activeParticleCount>1000?0.166:0.25;
    const bw=Math.max(32,Math.round(this.bloomW*factor));
    const bh=Math.max(32,Math.round(this.bloomH*factor));
    if(this.blurCanvas.width!==bw||this.blurCanvas.height!==bh){
     this.blurCanvas.width=bw;this.blurCanvas.height=bh;
    }
    const bc=this.blurCtx;
    bc.save();
    bc.setTransform(1,0,0,1,0,0);
    bc.clearRect(0,0,bw,bh);
    bc.imageSmoothingEnabled=true;
    if('filter' in bc)bc.filter='blur(3px)';
    bc.drawImage(this.glowCanvas,0,0,bw,bh);
    bc.restore();

    ctx.save();
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=0.38;
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(this.blurCanvas,0,0,this.viewWidth,this.viewHeight);
    ctx.restore();
   }

   ctx.save();
   ctx.globalCompositeOperation='lighter';
   ctx.drawImage(this.glowCanvas,0,0,this.viewWidth,this.viewHeight);
   ctx.restore();
  }else{
   ctx.save();
   ctx.globalCompositeOperation='lighter';
   this._drawEnergyLayer(ctx,b,t,attPos,defPos,atlas);
   ctx.restore();
  }

  // Pass B: Judgment Lance ambient dim on charge
  if(b.judgmentCharge&&t>=b.judgmentCharge.start&&t<b.judgmentCharge.end&&!b.isDestroyed){
   const u=clamp((t-b.judgmentCharge.start)/(b.judgmentCharge.end-b.judgmentCharge.start),0,1);
   ctx.save();
   ctx.fillStyle='#020408';
   ctx.globalAlpha=0.28*Math.sin(u*Math.PI);
   ctx.fillRect(0,0,this.viewWidth,this.viewHeight);
   ctx.restore();
  }

  // Solid fixed 1.0 scale ships rendered cleanly on top
  if(defPos.opacity>0){
   drawPieceFn(ctx,b.move.captured,defPos.x,defPos.y,defPos.opacity,defPos.angle);

   if(defPos.shieldActive&&!b.isDestroyed){
    ctx.save();
    ctx.translate(defPos.x,defPos.y);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=0.52+0.10*Math.sin(t*12);
    ctx.strokeStyle='#60cfff';
    ctx.lineWidth=2.0;
    ctx.beginPath();ctx.arc(0,0,b.cell*0.44,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=0.12;
    ctx.fillStyle='#60cfff';
    ctx.fill();
    ctx.restore();
   }else if(defPos.shieldShatter>0&&!b.isDestroyed){
    const su=1-defPos.shieldShatter/(14/SIM_HZ);
    ctx.save();
    ctx.translate(defPos.x,defPos.y);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=(1-su)*0.78;
    ctx.strokeStyle='#a5e8ff';
    ctx.lineWidth=2.6*(1-su*0.5);
    ctx.beginPath();ctx.arc(0,0,b.cell*(0.44+0.26*su),0,Math.PI*2);ctx.stroke();
    ctx.restore();
   }

   if(defPos.empDisabled&&!b.isDestroyed){
    ctx.save();
    ctx.translate(defPos.x,defPos.y);
    ctx.globalAlpha=0.36;
    ctx.fillStyle='#091324';
    ctx.beginPath();ctx.arc(0,0,b.cell*0.34,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=0.85;
    ctx.strokeStyle='#93c5fd';
    ctx.lineWidth=1.4;
    const ang=t*15;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang)*b.cell*0.14,Math.sin(ang)*b.cell*0.14);
    ctx.lineTo(Math.cos(ang+0.7)*b.cell*0.30,Math.sin(ang+0.7)*b.cell*0.30);
    ctx.stroke();
    ctx.restore();
   }
  }

  drawPieceFn(ctx,b.move.piece,attPos.x,attPos.y,1,attPos.angle);

  // Pass C: Forward Shield Arc (King Shield Reflect) & Final Detonation Polish
  if(b.shieldArc&&t>=b.shieldArc.start&&t<=b.shieldArc.end&&!b.isDestroyed){
   const ang=Math.atan2(defPos.y-attPos.y,defPos.x-attPos.x);
   const charge=b.shieldArc.charge||0;
   ctx.save();
   ctx.translate(attPos.x,attPos.y);
   ctx.rotate(ang);
   ctx.globalCompositeOperation='lighter';
   ctx.strokeStyle=charge>0.6?'#ffffff':'#fde047';
   ctx.globalAlpha=0.55+charge*0.35;
   ctx.lineWidth=3.5+charge*2.5;
   ctx.beginPath();ctx.arc(0,0,b.cell*0.48,-0.85,0.85);ctx.stroke();
   ctx.restore();
  }

  if(b.chromaticTimer>0&&this.blurCanvas){
   const off=b.chromaticAmount||4;
   ctx.save();
   ctx.globalCompositeOperation='lighter';
   ctx.globalAlpha=0.28;
   ctx.drawImage(this.blurCanvas,-off,0,this.viewWidth,this.viewHeight);
   ctx.drawImage(this.blurCanvas,off,-off*0.25,this.viewWidth,this.viewHeight);
   ctx.restore();
  }

  if(b.whiteFlashTimer>0){
   ctx.save();
   ctx.fillStyle='#ffffff';
   ctx.globalAlpha=clamp(b.whiteFlashTimer/(3/SIM_HZ),0,1)*0.48;
   ctx.fillRect(0,0,this.viewWidth,this.viewHeight);
   ctx.restore();
  }
 }
}

global.BattleEngine=BattleEngine;
})(window);
