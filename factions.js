// Cosmic Armada Gambit — shared fleet registry for BOTH sides.
// Edit fleet names, palettes, sizes and numbered folders here.
(function(global){
  'use strict';

  const TYPES=['p','n','b','r','q','k'];

  const FILES={
    p:'pawn',
    n:'knight',
    b:'bishop',
    r:'rook',
    q:'queen',
    k:'king'
  };

  const ORIGINAL_SHIPS={
    p:'./assets/images/ship_pawn_scout.png',
    n:'./assets/images/ship_knight_destroyer.png',
    b:'./assets/images/ship_bishop_frigate.png',
    r:'./assets/images/ship_rook_cruiser.png',
    q:'./assets/images/ship_queen_dreadnought.png',
    k:'./assets/images/ship_king_flagship.png'
  };

  // Percentages of the 72%-of-square ship holder (strict 1.0 relative scale).
  const DEFAULT_SIZES={
    p:25,
    n:65,
    b:65,
    r:45,
    q:120,
    k:120
  };

  const DEFAULT_IDS={
    w:'player',
    b:'player'
  };

  const originalWeapons=()=>({
    phaser:{
      color:'#ff8c2b',
      mid:'#ffb84d',
      core:'#ffffff'
    },
    photon:{
      color:'#ff381f',
      mid:'#ff8533',
      core:'#ffffff'
    },
    quantum:{
      color:'#60cfff',
      mid:'#a5e8ff',
      core:'#ffffff'
    }
  });

  function makeFleet(id,name,phaser,photon,quantum,core,extras={}){
    return {
      id:String(id),
      name,
      folder:`./assets/images/enemy-fleets/${id}`,
      sizes:{...DEFAULT_SIZES},
      artForwardAngle:0,
      trail:phaser,
      primary:phaser,
      accent:core,
      hull:'#252129',
      combatStyle:{
        beamStyle:extras.beamStyle||'federation_phaser',
        torpedoStyle:extras.torpedoStyle||'federation_photon',
        quantumStyle:extras.quantumStyle||'federation_quantum',
        explosionColor:extras.explosionColor||photon,
        windup:Number.isFinite(extras.windup)?extras.windup:(8/120),
        recoil:Number.isFinite(extras.recoil)?extras.recoil:0.08,
        shakeScale:Number.isFinite(extras.shakeScale)?extras.shakeScale:1.0,
        noMuzzleFlare:Boolean(extras.noMuzzleFlare),
        torpedoSpeedScale:Number.isFinite(extras.torpedoSpeedScale)?extras.torpedoSpeedScale:1.0,
        afterglowFrames:Number.isFinite(extras.afterglowFrames)?extras.afterglowFrames:24
      },
      weapons:{
        phaser:{
          color:phaser,
          mid:extras.phaserMid||phaser,
          accent:extras.phaserAccent||null,
          core:extras.phaserCore||core
        },
        photon:{
          color:photon,
          mid:extras.photonMid||photon,
          core:extras.photonCore||core
        },
        quantum:{
          color:quantum,
          mid:extras.quantumMid||quantum,
          core:extras.quantumCore||'#ffffff'
        }
      }
    };
  }

  const FLEETS={
    player:{
      id:'player',
      name:'Federation',
      ships:{...ORIGINAL_SHIPS},
      sizes:{...DEFAULT_SIZES},
      artForwardAngle:0,
      trail:'#ff9a3c',
      hull:'#0f2942',
      accent:'#ffe0a3',
      primary:'#ff8c2b',
      combatStyle:{
        beamStyle:'federation_phaser',
        torpedoStyle:'federation_photon',
        quantumStyle:'federation_quantum',
        explosionColor:'#ff7a24',
        windup:8/120,
        recoil:0.08,
        shakeScale:1.0,
        noMuzzleFlare:false,
        torpedoSpeedScale:1.0,
        afterglowFrames:24
      },
      weapons:originalWeapons()
    },

    // Klingon: Jagged green disruptor with electric arcs, fast movie-red photons, heavy recoil
    '1':makeFleet(
      1,
      'Klingon',
      '#44e622',
      '#ff2b22',
      '#60cfff',
      '#f0fff0',
      {
        phaserMid:'#84ff4d',
        photonMid:'#ff6a33',
        photonCore:'#ffffff',
        beamStyle:'klingon_disruptor',
        torpedoStyle:'klingon_photon',
        explosionColor:'#ff5522',
        windup:6/120,
        recoil:0.22,
        shakeScale:1.35,
        torpedoSpeedScale:1.15,
        afterglowFrames:22
      }
    ),

    // Romulan: Smooth eerie emerald disruptor, slower rolling green/cyan plasma orb (3 Hz), 30f hull-burn
    '2':makeFleet(
      2,
      'Romulan',
      '#10e868',
      '#00f59b',
      '#60cfff',
      '#e6fff2',
      {
        phaserMid:'#4dff9a',
        photonMid:'#38ffd8',
        photonCore:'#ffffff',
        beamStyle:'romulan_disruptor',
        torpedoStyle:'romulan_plasma',
        explosionColor:'#22ff88',
        windup:10/120,
        recoil:0.10,
        shakeScale:1.10,
        torpedoSpeedScale:0.78,
        afterglowFrames:30
      }
    ),

    // Cardassian: Counter-rotating orange/gold Spiral-Wave beams (+ purple nuance & 20f stutter), angular torpedoes
    '3':makeFleet(
      3,
      'Cardassian',
      '#ffb82e',
      '#ff851b',
      '#60cfff',
      '#ffffff',
      {
        phaserMid:'#ffd866',
        phaserAccent:'#a855f7',
        photonMid:'#ff5722',
        photonCore:'#fff5d6',
        beamStyle:'cardassian_spiral',
        torpedoStyle:'cardassian_angular',
        explosionColor:'#ff942e',
        windup:8/120,
        recoil:0.12,
        shakeScale:1.05,
        torpedoSpeedScale:1.0,
        afterglowFrames:24
      }
    ),

    // Borg: Thick cutting beam with scan lines & crawling geometry, ZERO muzzle flare, grid lattice impact
    '4':makeFleet(
      4,
      'Borg',
      '#84ff1a',
      '#4dff00',
      '#60cfff',
      '#f4ffe0',
      {
        phaserMid:'#b8ff4d',
        photonMid:'#a8ff66',
        photonCore:'#ffffff',
        beamStyle:'borg_cutting',
        torpedoStyle:'borg_plasma',
        explosionColor:'#66ff22',
        windup:0,
        recoil:0,
        shakeScale:1.0,
        noMuzzleFlare:true,
        torpedoSpeedScale:1.0,
        afterglowFrames:20
      }
    ),

    // Dominion: Steady relentless pink-purple Polaron beams, purple-blue orbs, hull power-drain ripple
    '5':makeFleet(
      5,
      'Dominion',
      '#e040fb',
      '#9333ea',
      '#60cfff',
      '#ffffff',
      {
        phaserMid:'#a855f7',
        photonMid:'#60a5fa',
        photonCore:'#f5d0fe',
        beamStyle:'dominion_polaron',
        torpedoStyle:'dominion_polaron_torp',
        explosionColor:'#c026d3',
        windup:4/120,
        recoil:0.04,
        shakeScale:1.12,
        torpedoSpeedScale:1.08,
        afterglowFrames:26
      }
    )
  };

  function normalizeFleetId(value,fallback='player'){
    const id=String(value);

    if(Object.prototype.hasOwnProperty.call(FLEETS,id)){
      return id;
    }

    return Object.prototype.hasOwnProperty.call(
      FLEETS,
      String(fallback)
    )
      ? String(fallback)
      : 'player';
  }

  function listFleets(){
    return [
      FLEETS.player,
      ...Object.values(FLEETS).filter(f=>f.id!=='player')
    ];
  }

  function getFleetById(id,fallback='player'){
    return FLEETS[normalizeFleetId(id,fallback)];
  }

  function getFleet(piece,selections=DEFAULT_IDS){
    const side=piece&&piece.color==='b'?'b':'w';

    return getFleetById(
      selections&&selections[side],
      DEFAULT_IDS[side]
    );
  }

  function getShip(piece,selections=DEFAULT_IDS,flipped=false){
    const side=piece&&piece.color==='b'?'b':'w';

    const type=piece&&TYPES.includes(piece.type)
      ? piece.type
      : 'p';

    const fleet=getFleet(piece,selections);

    const src=fleet.ships&&fleet.ships[type]
      ? fleet.ships[type]
      : `${fleet.folder}/${FILES[type]}.png`;

    const isBottom=flipped?side==='b':side==='w';
    const customAngle=
      fleet.restingAngles&&fleet.restingAngles[side];

    return {
      fleet,
      src,
      fallbackSrc:ORIGINAL_SHIPS[type],

      size:Number.isFinite(fleet.sizes&&fleet.sizes[type])
        ? fleet.sizes[type]
        : DEFAULT_SIZES[type],

      // Visual bottom always faces UP (-PI/2); visual top always faces DOWN (+PI/2).
      rotation:Number.isFinite(customAngle)
        ? customAngle
        : isBottom
          ? -Math.PI/2
          : Math.PI/2,

      artForwardAngle:Number.isFinite(fleet.artForwardAngle)
        ? fleet.artForwardAngle
        : 0
    };
  }

  global.ArmadaFactions={
    types:TYPES,
    files:FILES,
    fleets:FLEETS,
    defaultIds:{...DEFAULT_IDS},
    normalizeFleetId,
    listFleets,
    getFleetById,
    getFleet,
    getShip
  };

})(window);