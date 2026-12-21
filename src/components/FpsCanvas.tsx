import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { arcadeAudio } from '../game/audio';
import {
  FPS_FRAG_SPEC,
  FPS_WEAPONS,
  buildCrouchBunkerLayout,
  buildJumpStairPitLayout,
  canDamageFpsTarget,
  clampFpsSensitivity,
  computeFpsLookDelta,
  computeFpsTargetOffset,
  didPassLevel,
  filterPointerLockDelta,
  getFpsLevelConfig,
  getFpsMovePatternForLevel,
  scoreFpsCourseCompletion,
  scoreFpsHit,
} from '../game/rules';
import type {
  FpsMovePattern,
  FpsTargetKind,
  FpsTargetShape,
  FpsWeaponId,
  GamePhase,
  HudSnapshot,
  RunSummary,
} from '../game/types';

interface FpsCanvasProps {
  level: number;
  phase: GamePhase;
  runNonce: number;
  bestScoreForMode: number;
  fpsSensitivity: number;
  onHudUpdate: (hud: HudSnapshot) => void;
  onRunComplete: (summary: RunSummary) => void;
}

interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  walkable?: boolean;
  playerOnly?: boolean;
}

interface TargetActor {
  id: number;
  kind: FpsTargetKind;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  sonarRing: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  radius: number;
  hp: number;
  ageMs: number;
  phaseOffset: number;
  movePattern: FpsMovePattern;
  moveAmpX: number;
  moveAmpY: number;
  moveFreq: number;
  sonarRevealSec: number;
}

interface GrenadeActor {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuseSec: number;
}

interface BurstEffect {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  lifeSec: number;
  maxLifeSec: number;
  isRing: boolean;
}

interface PopupBanner {
  id: number;
  text: string;
  subtext: string;
  color: string;
}

interface FpsDockState {
  weaponId: FpsWeaponId;
  allowedWeapons: readonly FpsWeaponId[];
  hasFrag: boolean;
  clips: Record<FpsWeaponId, number>;
  reloadPct: number;
  isReloading: boolean;
  isJumping: boolean;
  isCrouching: boolean;
  sonarCd: number;
  dashCd: number;
  fragCharges: number;
  fragRechargeSec: number;
  zoomLevel: number;
  pointerLocked: boolean;
  nearTerminal: boolean;
  hitMarkerAlpha: number;
  targetsCleared: number;
  targetsTotal: number;
  accuracyPercent: number;
  shotsHit: number;
  shotsTotal: number;
  elapsedSec: number;
  banner: PopupBanner | null;
}

// Reusable scratch math objects so the loop allocates zero GC objects per tick
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _ndc = new THREE.Vector2(0, 0);

function createSeededRng(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function createProceduralRangeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#141a24';
    g.fillRect(0, 0, 512, 512);

    for (let x = 0; x < 512; x += 64) {
      for (let y = 0; y < 512; y += 64) {
        g.fillStyle = (x + y) % 128 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
        g.fillRect(x, y, 64, 64);
      }
    }

    g.strokeStyle = '#263246';
    g.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 512);
      g.stroke();
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(512, i);
      g.stroke();
    }

    g.strokeStyle = 'rgba(245, 183, 0, 0.25)';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, 509, 509);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 34);
  return tex;
}

function createHazardStripeTexture(accentHex = '#f5b700'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#181c25';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = accentHex;
    for (let x = -64; x < 320; x += 48) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 24, 0);
      g.lineTo(x + 48, 64);
      g.lineTo(x + 24, 64);
      g.closePath();
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function buildPolygonTargetGeometry(
  shape: FpsTargetShape,
  radius: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  if (shape === 'circle') {
    s.absarc(0, 0, radius, 0, Math.PI * 2, false);
  } else if (shape === 'square') {
    const r = radius * 0.86;
    s.moveTo(-r, -r);
    s.lineTo(r, -r);
    s.lineTo(r, r);
    s.lineTo(-r, r);
    s.closePath();
  } else {
    const sides = shape === 'triangle' ? 3 : 5;
    const r = shape === 'triangle' ? radius * 1.15 : radius * 1.02;
    for (let i = 0; i < sides; i++) {
      const theta = Math.PI / 2 + (i * Math.PI * 2) / sides;
      const vx = Math.cos(theta) * r;
      const vy = Math.sin(theta) * r;
      if (i === 0) s.moveTo(vx, vy);
      else s.lineTo(vx, vy);
    }
    s.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function buildCompositeWeapon(slot: FpsWeaponId): THREE.Group {
  const root = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x202634,
    metalness: 0.78,
    roughness: 0.28,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x101319,
    metalness: 0.15,
    roughness: 0.8,
  });
  // Color-coded to match targets: Yellow Carbine [1], Blue Shotgun [2], Green Sniper [3]
  const accentColor = slot === 1 ? 0xf5b700 : slot === 2 ? 0x38bdf8 : 0x2ee59d;
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.42,
    metalness: 0.45,
    roughness: 0.3,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3b5,
    metalness: 0.88,
    roughness: 0.2,
  });

  if (slot === 1) {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.42), darkMetal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 12), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.34);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.28), gripMat);
    rail.position.set(0, 0.062, -0.04);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.035, 0.08), accentMat);
    optic.position.set(0, 0.09, -0.02);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.16, 0.072), accentMat);
    mag.position.set(0, -0.11, -0.05);
    mag.rotation.x = 0.24;
    root.add(receiver, barrel, rail, optic, mag);
  } else if (slot === 2) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.1, 0.34), darkMetal);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.32, 12), steelMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.028, 0.022, -0.29);
    const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.32, 12), steelMat);
    barrelR.rotation.x = Math.PI / 2;
    barrelR.position.set(0.028, 0.022, -0.29);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.048, 0.18), accentMat);
    pump.position.set(0, -0.036, -0.24);
    const shellRack = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.05, 0.13), gripMat);
    shellRack.position.set(-0.064, 0.01, 0.0);
    root.add(body, barrelL, barrelR, pump, shellRack);
  } else {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.46), darkMetal);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.56), steelMat);
    topRail.position.set(0, 0.045, -0.37);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.56), steelMat);
    botRail.position.set(0, -0.01, -0.37);
    const coilCore = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.48), accentMat);
    coilCore.position.set(0, 0.018, -0.34);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.22, 14), gripMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.096, -0.06);
    root.add(chassis, topRail, botRail, coilCore, scope);
  }
  return root;
}

export const FpsCanvas: React.FC<FpsCanvasProps> = ({
  level,
  phase,
  runNonce,
  bestScoreForMode,
  fpsSensitivity,
  onHudUpdate,
  onRunComplete,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({
    level,
    phase,
    bestScoreForMode,
    fpsSensitivity,
    onHudUpdate,
    onRunComplete,
  });
  propsRef.current = { level, phase, bestScoreForMode, fpsSensitivity, onHudUpdate, onRunComplete };

  const reticleRef = useRef<HTMLDivElement | null>(null);
  const [dock, setDock] = useState<FpsDockState>(() => {
    const initialCfg = getFpsLevelConfig(level);
    return {
      weaponId: 1,
      allowedWeapons: initialCfg.allowedWeapons,
      hasFrag: initialCfg.hasFrag,
      clips: {
        1: FPS_WEAPONS[1].clipSize,
        2: FPS_WEAPONS[2].clipSize,
        3: FPS_WEAPONS[3].clipSize,
      },
      reloadPct: 0,
      isReloading: false,
      isJumping: false,
      isCrouching: false,
      sonarCd: 0,
      dashCd: 0,
      fragCharges: 2,
      fragRechargeSec: 0,
      zoomLevel: 1,
      pointerLocked: false,
      nearTerminal: false,
      hitMarkerAlpha: 0,
      targetsCleared: 0,
      targetsTotal: initialCfg.totalTargets,
      accuracyPercent: 100,
      shotsHit: 0,
      shotsTotal: 0,
      elapsedSec: 0,
      banner: null,
    };
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const cfg = getFpsLevelConfig(propsRef.current.level);
    const rng = createSeededRng(cfg.level * 9187 + 1337);
    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1018);
    scene.fog = new THREE.FogExp2(0x0c1018, 0.0115);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const BASE_FOV = 72;
    const camera = new THREE.PerspectiveCamera(
      BASE_FOV,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      190,
    );
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    // 3-Point Warm/Cool Studio Arena Lighting
    const hemiLight = new THREE.HemisphereLight(0x88bfff, 0x1b2232, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.75);
    keyLight.position.set(18, 28, 16);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 110;
      keyLight.shadow.camera.left = -36;
      keyLight.shadow.camera.right = 36;
      keyLight.shadow.camera.top = 36;
      keyLight.shadow.camera.bottom = -36;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
    rimLight.position.set(-20, 14, -46);
    scene.add(rimLight);

    // Ground plane extending cleanly into distant horizon fog
    const floorTex = createProceduralRangeTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const hazardGoldTex = createHazardStripeTexture('#f5b700');
    hazardGoldTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const hazardCyanTex = createHazardStripeTexture('#2ee59d');
    hazardCyanTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(210, 220),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.78,
        metalness: 0.12,
      }),
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, -24);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const laneMat = new THREE.MeshStandardMaterial({
      color: 0xf5b700,
      emissive: 0xf5b700,
      emissiveIntensity: 0.16,
      roughness: 0.5,
      metalness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const lx of [-13, 0, 13]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 66), laneMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(lx, 0.02, -23);
      scene.add(strip);
    }

    // Colliders & Materials
    const colliders: BoxCollider[] = [];
    const wallRayTargets: THREE.Mesh[] = [];
    const wallBodyMat = new THREE.MeshStandardMaterial({
      color: 0x242c3c,
      roughness: 0.68,
      metalness: 0.25,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x2c364b,
      roughness: 0.55,
      metalness: 0.38,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x151924,
      roughness: 0.85,
      metalness: 0.15,
    });
    const goldCapMat = new THREE.MeshStandardMaterial({
      map: hazardGoldTex,
      roughness: 0.5,
      metalness: 0.2,
    });
    const cyanCapMat = new THREE.MeshStandardMaterial({
      map: hazardCyanTex,
      roughness: 0.45,
      metalness: 0.25,
    });
    const steelTrimMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.3,
      metalness: 0.82,
    });

    const addBoxStructure = (
      cx: number,
      cz: number,
      w: number,
      minY: number,
      maxY: number,
      d: number,
      options?: { walkable?: boolean; crouchAccent?: boolean; playerOnly?: boolean },
    ) => {
      colliders.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minY,
        maxY,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        walkable: options?.walkable ?? false,
        playerOnly: options?.playerOnly ?? false,
      });

      if (options?.playerOnly) return;

      const h = Math.max(0.2, maxY - minY);
      const grp = new THREE.Group();
      grp.position.set(cx, minY, cz);

      // Offset base slightly above ground plane (y = 0) so meshes never Z-fight with floorMesh
      const baseLift = minY === 0 ? 0.004 : 0;
      const bodyH = Math.max(0.06, h - 0.12 - baseLift);

      if (minY === 0 && !options?.walkable) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.11, d + 0.08), plinthMat);
        plinth.position.y = 0.059;
        plinth.receiveShadow = true;
        grp.add(plinth);
      }

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, bodyH, d),
        options?.walkable ? deckMat : wallBodyMat,
      );
      body.position.y = baseLift + bodyH / 2;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = true;

      // Keep cap strictly within w x d footprint so abutting walls/steps never overlap caps (zero Z-fighting)
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.12, d),
        options?.crouchAccent ? cyanCapMat : goldCapMat,
      );
      cap.position.y = h - 0.06;
      cap.castShadow = !isSoftwareGl;
      cap.receiveShadow = true;

      grp.add(body, cap);

      // Add proud structural edge pilasters only on freestanding midfield walls (never coplanar with body/cap)
      if (!options?.walkable && !options?.crouchAccent && minY === 0 && w >= 2.2) {
        const postH = Math.max(0.1, h - 0.15);
        const postGeo = new THREE.BoxGeometry(0.14, postH, d + 0.04);
        const postL = new THREE.Mesh(postGeo, steelTrimMat);
        postL.position.set(-w / 2 + 0.05, 0.01 + postH / 2, 0);
        const postR = new THREE.Mesh(postGeo, steelTrimMat);
        postR.position.set(w / 2 - 0.05, 0.01 + postH / 2, 0);
        grp.add(postL, postR);
      }

      scene.add(grp);
      wallRayTargets.push(body, cap);
    };

    // --- PROCEDURAL LEVEL-SPECIFIC ARCHITECTURE (Wall & Cover layout changes every level!) ---
    const layoutVariant = (cfg.level - 1) % 3;
    const mirror = cfg.level % 2 === 0 ? -1 : 1;

    // 1. Midfield Shifting Cover Mazes (kept within |x| <= 8.0m so side bunkers & stair pits stay clear)
    const coverTemplates: [number, number, number, number, number][] =
      layoutVariant === 0
        ? [
            [-4.2 * mirror, -3.5, 4.0, 2.75, 0.8],
            [4.8 * mirror, -5.4, 4.0, 2.75, 0.8],
            [0, -10.2, 4.8, 2.85, 0.85],
            [-6.4 * mirror, -14.8, 3.6, 2.85, 0.85],
            [6.2 * mirror, -16.0, 3.6, 2.85, 0.85],
            [-3.4 * mirror, -21.5, 4.4, 2.85, 0.85],
            [4.4 * mirror, -24.0, 4.2, 2.85, 0.85],
          ]
        : layoutVariant === 1
          ? [
              [0, -3.8, 5.0, 2.85, 0.85],
              [-5.8 * mirror, -7.8, 3.8, 2.75, 0.8],
              [5.8 * mirror, -7.8, 3.8, 2.75, 0.8],
              [-3.2 * mirror, -14.4, 4.0, 2.85, 0.85],
              [3.8 * mirror, -17.0, 4.2, 2.85, 0.85],
              [-6.2 * mirror, -22.2, 3.8, 2.85, 0.85],
              [6.0 * mirror, -23.0, 3.8, 2.85, 0.85],
            ]
          : [
              [-2.8 * mirror, -4.4, 3.8, 2.8, 0.8],
              [6.2 * mirror, -4.2, 3.6, 2.8, 0.8],
              [2.2 * mirror, -11.0, 4.6, 2.85, 0.85],
              [-6.2 * mirror, -12.6, 3.8, 2.85, 0.85],
              [-1.4 * mirror, -18.5, 4.2, 2.85, 0.85],
              [6.0 * mirror, -20.0, 3.8, 2.85, 0.85],
              [-4.8 * mirror, -25.8, 4.4, 2.85, 0.85],
            ];

    for (const [cx, cz, w, h, d] of coverTemplates) {
      addBoxStructure(cx, cz, w, 0, h, d);
    }

    // 2. Enclosed Dogleg Crouch Bunkers (MUST crouch [C], enter 1.20m tunnel, and turn corner!)
    const crouchAnchors: { x: number; z: number; sideDir: 1 | -1 }[] = [
      { x: -15.2 * mirror, z: -4.8 - (cfg.level % 2) * 3.0, sideDir: mirror as 1 | -1 },
      { x: 15.2 * mirror, z: -16.8 - ((cfg.level + 1) % 2) * 3.0, sideDir: -mirror as 1 | -1 },
    ];
    if (cfg.crouchCount >= 3) {
      crouchAnchors.push({ x: -15.0 * mirror, z: -28.5, sideDir: mirror as 1 | -1 });
    }
    const crouchLayouts = crouchAnchors.map((a) => buildCrouchBunkerLayout(a.x, a.z, a.sideDir));
    for (let bi = 0; bi < crouchLayouts.length; bi++) {
      const bLayout = crouchLayouts[bi];
      for (const bx of bLayout.boxes) {
        addBoxStructure(bx.cx, bx.cz, bx.w, bx.minY, bx.maxY, bx.d, {
          walkable: bx.walkable,
          crouchAccent: bx.crouchAccent,
          playerOnly: bx.playerOnly,
        });
      }
      // Subtle cyan interior ceiling strip mounted cleanly below the 1.34m roof
      const anchor = crouchAnchors[bi];
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 0.18),
        new THREE.MeshBasicMaterial({ color: 0x2ee59d }),
      );
      strip.rotation.x = Math.PI / 2;
      strip.position.set(anchor.x + 2.1 * anchor.sideDir, 1.315, anchor.z - 2.6);
      scene.add(strip);
    }

    // 3. Enclosed Jump Staircase Pits (MUST jump [Space] up 3-step stairs onto 2.40m top landing!)
    const jumpAnchors: { x: number; z: number }[] = [
      { x: 14.5 * mirror, z: -5.5 },
      { x: -14.5 * mirror, z: -18.2 },
    ];
    if (cfg.jumpCount >= 3) {
      jumpAnchors.push({ x: 14.5 * mirror, z: -29.8 });
    }
    const jumpLayouts = jumpAnchors.map((a) => buildJumpStairPitLayout(a.x, a.z));
    for (const jLayout of jumpLayouts) {
      for (const jb of jLayout.boxes) {
        addBoxStructure(jb.cx, jb.cz, jb.w, jb.minY, jb.maxY, jb.d, {
          walkable: jb.walkable,
          crouchAccent: jb.crouchAccent,
          playerOnly: jb.playerOnly,
        });
      }
    }

    // 4. Distant Sniper Range Towers (z = -43m to -54m, elevated perches)
    const sniperTowers: { x: number; y: number; z: number }[] = [
      { x: -11.5 * mirror, y: 3.6, z: -44.0 },
      { x: 11.0 * mirror, y: 4.5, z: -50.5 },
      { x: 0.5 * mirror, y: 5.2, z: -54.0 },
    ];
    for (const tw of sniperTowers) {
      addBoxStructure(tw.x, tw.z, 2.6, 0, tw.y - 0.7, 2.2);
    }

    // Perimeter Range Stanchions (visual depth markers out to -56m)
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x2ee59d,
      emissive: 0x2ee59d,
      emissiveIntensity: 0.7,
    });
    for (let z = -54; z <= 8; z += 12) {
      for (const sx of [-19.5, 19.5]) {
        const pylon = new THREE.Group();
        pylon.position.set(sx, 0, z);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.4, 8), pylonMat);
        col.position.y = 1.7;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.32), beaconMat);
        cap.position.y = 3.45;
        pylon.add(col, cap);
        scene.add(pylon);
      }
    }

    // 3D Interactable Breach / Ammo Refill Terminal ([E])
    const terminalGroup = new THREE.Group();
    const termBase = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 0.8), wallBodyMat);
    termBase.position.y = 0.45;
    const termCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({
        color: 0x2ee59d,
        emissive: 0x2ee59d,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.5,
      }),
    );
    termCore.position.y = 1.45;
    const termHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x2ee59d }),
    );
    termHalo.rotation.x = Math.PI / 2;
    termHalo.position.y = 0.06;
    terminalGroup.add(termBase, termCore, termHalo);
    scene.add(terminalGroup);

    const terminalSpots: [number, number][] = [
      [-8.5 * mirror, -1.5],
      [8.5 * mirror, -10.5],
      [-7.5 * mirror, -24.5],
      [7.5 * mirror, -27.5],
    ];
    let terminalIdx = 0;
    terminalGroup.position.set(terminalSpots[0][0], 0, terminalSpots[0][1]);

    // First-person Viewmodel Pivot attached to Camera
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.28, -0.25, -0.46);
    camera.add(weaponPivot);
    const weaponModels: Record<FpsWeaponId, THREE.Group> = {
      1: buildCompositeWeapon(1),
      2: buildCompositeWeapon(2),
      3: buildCompositeWeapon(3),
    };
    weaponPivot.add(weaponModels[1], weaponModels[2], weaponModels[3]);
    weaponModels[2].visible = false;
    weaponModels[3].visible = false;

    const sonarWaveMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0x2ee59d,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    sonarWaveMesh.rotation.x = -Math.PI / 2;
    sonarWaveMesh.position.y = 0.12;
    sonarWaveMesh.visible = false;
    scene.add(sonarWaveMesh);

    // Simulation state
    let nextTargetId = 1;
    let nextBannerId = 1;
    const targets: TargetActor[] = [];
    const grenades: GrenadeActor[] = [];
    const bursts: BurstEffect[] = [];

    const player = {
      pos: new THREE.Vector3(0, 1.65, 8.0),
      feetY: 0,
      vy: 0,
      yaw: 0,
      pitch: -0.02,
      onGround: true,
      crouching: false,
      forcedCrouch: false,
      eyeHeight: 1.65,
      walkPhase: 0,
      dashSec: 0,
      dashVx: 0,
      dashVz: 0,
    };

    const SNIPER_ZOOMS = [1, 2.2, 4.2];
    const combat = {
      weaponId: 1 as FpsWeaponId,
      clips: {
        1: FPS_WEAPONS[1].clipSize,
        2: FPS_WEAPONS[2].clipSize,
        3: FPS_WEAPONS[3].clipSize,
      } as Record<FpsWeaponId, number>,
      reloadTimer: 0,
      reloadTotal: 0,
      fireCooldown: 0,
      recoilKick: 0,
      swapDip: 0,
      sonarCd: 0,
      sonarWaveSec: 0,
      dashCd: 0,
      fragCharges: 2,
      fragRechargeSec: 0,
      zoomIdx: 0,
      currentFov: BASE_FOV,
      hitMarkerSec: 0,
    };

    let courseTotalTargets = 0;
    let courseClearedCount = 0;

    const stats = {
      timeRemaining: cfg.durationSec,
      score: 0,
      streak: 0,
      bestStreak: 0,
      hits: 0,
      misses: 0,
      bullseyes: 0,
      finished: false,
    };

    let bannerTimeout = 0;
    let activeBanner: PopupBanner | null = null;
    const showBanner = (text: string, subtext: string, color: string) => {
      activeBanner = { id: nextBannerId++, text, subtext, color };
      bannerTimeout = 1.25;
    };

    // Color- & Shape-Coded 3D Target Builder:
    //   [1] Carbine / Crouch / Jump -> YELLOW (#f5b700) TRIANGLE
    //   [2] Breacher Shotgun         -> BLUE   (#38bdf8) CIRCLE
    //   [3] Rail Lance Sniper        -> GREEN  (#2ee59d) SQUARE
    //   [G] Frag Grenade             -> RED    (#e8453c) PENTAGON
    let spawnSerial = 0;
    const spawnCourseTarget = (
      kind: FpsTargetKind,
      bx: number,
      by: number,
      bz: number,
      opts?: { ampX?: number; ampY?: number; forceStatic?: boolean; radius?: number },
    ) => {
      const idx = spawnSerial++;
      const id = nextTargetId++;
      const grp = new THREE.Group();
      grp.position.set(bx, by, bz);

      const shape: FpsTargetShape =
        kind === 'shotgun'
          ? 'circle'
          : kind === 'sniper'
            ? 'square'
            : kind === 'frag'
              ? 'pentagon'
              : 'triangle';
      const hexColor =
        kind === 'shotgun'
          ? 0x38bdf8
          : kind === 'sniper'
            ? 0x2ee59d
            : kind === 'frag'
              ? 0xe8453c
              : 0xf5b700;
      const radius =
        opts?.radius ?? (kind === 'sniper' ? 0.96 : kind === 'frag' ? 0.64 : 0.62);

      if (kind === 'frag') {
        // Ground Blast Pad for Red Pentagon Frag Target
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.14, 5), plinthMat);
        pad.position.y = -by + 0.07;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.82, 0.045, 8, 5),
          new THREE.MeshBasicMaterial({ color: hexColor }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -by + 0.05;
        grp.add(pad, ring);
      } else if (kind === 'shotgun') {
        // Blue Circle Heavy Base Clamp
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.16, 20), plinthMat);
        base.position.y = -by + 0.08;
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.04, 8, 24),
          new THREE.MeshBasicMaterial({ color: hexColor }),
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = -by + 0.05;
        grp.add(base, halo);
      } else if (kind === 'sniper') {
        // Distant Green Square Wireframe Reticle
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(radius * 2.1, radius * 2.1, 0.18),
          new THREE.MeshBasicMaterial({ color: hexColor, wireframe: true }),
        );
        grp.add(frame);
      } else {
        // Grounded pedestal stem for Yellow Triangle targets (course / crouch / jump)
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, by, 8), steelTrimMat);
        stem.position.y = -by / 2;
        const basePad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.08, 10), plinthMat);
        basePad.position.y = -by + 0.04;
        grp.add(stem, basePad);
      }

      // 1. Dark Outer Silhouette Frame
      const backMesh = new THREE.Mesh(
        buildPolygonTargetGeometry(shape, radius * 1.15, 0.08),
        new THREE.MeshStandardMaterial({
          color: 0x111622,
          roughness: 0.72,
          metalness: 0.28,
        }),
      );
      backMesh.position.z = -0.02;
      backMesh.castShadow = !isSoftwareGl;

      // 2. Primary Color-Coded Geometric Shape Face
      const faceMesh = new THREE.Mesh(
        buildPolygonTargetGeometry(shape, radius, 0.095),
        new THREE.MeshStandardMaterial({
          color: hexColor,
          emissive: hexColor,
          emissiveIntensity: 0.34,
          roughness: 0.36,
          metalness: 0.24,
        }),
      );

      // 3. Inner High-Contrast Core Matching Same Shape
      const coreMesh = new THREE.Mesh(
        buildPolygonTargetGeometry(shape, radius * 0.4, 0.12),
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          emissive: hexColor,
          emissiveIntensity: 0.55,
          roughness: 0.2,
          metalness: 0.3,
        }),
      );

      // Exact visual-silhouette polygon hitbox (100% honest click placement, zero hidden padding)
      const hitMesh = new THREE.Mesh(
        buildPolygonTargetGeometry(shape, radius * 1.15, 0.24),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitMesh.userData.targetId = id;

      grp.add(backMesh, faceMesh, coreMesh, hitMesh);

      const sonarRing = new THREE.Mesh(
        new THREE.RingGeometry(radius * 1.2, radius * 1.44, 24),
        new THREE.MeshBasicMaterial({
          color: hexColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthTest: false,
        }),
      );
      sonarRing.renderOrder = 15;
      sonarRing.visible = false;
      grp.add(sonarRing);

      const movePattern: FpsMovePattern = opts?.forceStatic
        ? 'static'
        : getFpsMovePatternForLevel(cfg.level, idx, kind);

      const defaultAmpX =
        kind === 'crouch' ? 0.55 : kind === 'sniper' ? 1.55 : kind === 'frag' ? 0.9 : 1.45;
      const defaultAmpY =
        kind === 'crouch' ? 0.16 : kind === 'sniper' ? 0.65 : kind === 'frag' ? 0.0 : 0.62;

      scene.add(grp);
      targets.push({
        id,
        kind,
        group: grp,
        hitMesh,
        sonarRing,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        radius,
        hp: 1,
        ageMs: 0,
        phaseOffset: rng() * Math.PI * 2,
        movePattern,
        moveAmpX: opts?.ampX ?? defaultAmpX,
        moveAmpY: opts?.ampY ?? defaultAmpY,
        moveFreq: (0.95 + rng() * 0.4) * cfg.moveSpeedMult,
        sonarRevealSec: 0,
      });
    };

    const isInsideWall = (x: number, z: number, pad = 1.1): boolean => {
      for (const b of colliders) {
        if (x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) {
          return true;
        }
      }
      return false;
    };

    // --- POPULATE FULL LEVEL-PROGRESSION COURSE TARGETS (All levels have Crouch + Jump; no respawns!) ---
    // 1. Crouch-only Yellow Triangle targets tucked inside enclosed Dogleg Crouch Bunkers (EVERY level)
    for (const bLayout of crouchLayouts) {
      spawnCourseTarget('crouch', bLayout.target.x, bLayout.target.y, bLayout.target.z, {
        forceStatic: true,
        radius: bLayout.target.radius,
      });
    }

    // 2. Jump-only Yellow Triangle targets sealed inside enclosed Staircase Pits (EVERY level)
    for (const jLayout of jumpLayouts) {
      spawnCourseTarget('jump', jLayout.target.x, jLayout.target.y, jLayout.target.z, {
        forceStatic: true,
        radius: jLayout.target.radius,
      });
    }

    const findClearSpot = (x: number, z: number): [number, number] => {
      if (!isInsideWall(x, z, 1.35)) return [x, z];
      for (const dz of [-2.0, 2.0, -3.6, 3.6]) {
        if (!isInsideWall(x, z + dz, 1.35)) return [x, z + dz];
      }
      for (const dx of [-2.0, 2.0]) {
        if (!isInsideWall(x + dx, z, 1.35)) return [x + dx, z];
      }
      return [x, z - 4.0];
    };

    // 3. Blue Circle Shotgun-only targets (Levels 2+)
    const shotgunSpots: [number, number][] = [
      [-6.8 * mirror, -8.2],
      [6.8 * mirror, -14.8],
      [-5.2 * mirror, -24.5],
    ];
    for (let i = 0; i < cfg.shotgunCount; i++) {
      const [sx, sz] = shotgunSpots[i % shotgunSpots.length];
      const [fx, fz] = findClearSpot(sx, sz);
      spawnCourseTarget('shotgun', fx, 0.95, fz);
    }

    // 4. Green Square Sniper-only targets perched on distant towers (Levels 3+)
    for (let i = 0; i < cfg.sniperCount; i++) {
      const tw = sniperTowers[i % sniperTowers.length];
      spawnCourseTarget('sniper', tw.x, tw.y + 0.65, tw.z - (i >= 3 ? 2.5 : 0));
    }

    // 5. Red Pentagon Frag-only ground targets tucked around cover (Levels 4+)
    const fragSpots: [number, number][] = [
      [5.2 * mirror, -7.8],
      [-5.8 * mirror, -17.2],
      [3.5 * mirror, -27.2],
      [-6.2 * mirror, -27.5],
    ];
    for (let i = 0; i < cfg.fragCount; i++) {
      const [gx, gz] = fragSpots[i % fragSpots.length];
      const [fx, fz] = findClearSpot(gx, gz);
      spawnCourseTarget('frag', fx, 0.72, fz);
    }

    // 6. Yellow Triangle Carbine course targets spread across shifting midfield corridors
    const roamPool: [number, number, number][] = [
      [-5.5 * mirror, 1.55, -5.8],
      [5.6 * mirror, 1.55, -7.8],
      [0.4 * mirror, 1.55, -12.6],
      [-7.4 * mirror, 1.55, -13.5],
      [7.4 * mirror, 1.55, -12.8],
      [-6.8 * mirror, 1.55, -18.5],
      [6.8 * mirror, 1.55, -19.2],
      [-3.8 * mirror, 1.55, -24.8],
      [4.8 * mirror, 1.55, -26.8],
    ];
    for (let i = 0; i < cfg.carbineCount; i++) {
      const spot = roamPool[i % roamPool.length];
      const [rx, rz] = findClearSpot(
        spot[0] + (rng() - 0.5) * 0.8,
        spot[2] + (rng() - 0.5) * 0.8,
      );
      spawnCourseTarget('carbine', rx, spot[1], rz);
    }

    courseTotalTargets = targets.length;

    const removeTargetAt = (idx: number) => {
      const t = targets[idx];
      scene.remove(t.group);
      targets.splice(idx, 1);
    };

    const spawnBurst3D = (pos: THREE.Vector3, colorHex: number, count = 8, isShockwave = false) => {
      if (isShockwave) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 0.7, 28),
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
        );
        ring.position.copy(pos);
        ring.rotation.x = -Math.PI / 2;
        scene.add(ring);
        bursts.push({ mesh: ring, vel: new THREE.Vector3(), lifeSec: 0.35, maxLifeSec: 0.35, isRing: true });
      }
      const shardGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(
          shardGeo,
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 }),
        );
        m.position.copy(pos);
        scene.add(m);
        bursts.push({
          mesh: m,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 8,
            1.5 + Math.random() * 5.5,
            (Math.random() - 0.5) * 8,
          ),
          lifeSec: 0.48,
          maxLifeSec: 0.48,
          isRing: false,
        });
      }
    };

    // Input state
    const heldKeys = new Set<string>();
    const raycaster = new THREE.Raycaster();
    let mouseNdcX = 0;
    let mouseNdcY = 0;
    let rightDragging = false;
    let rightDownMs = 0;

    const switchWeapon = (slot: FpsWeaponId) => {
      if (!cfg.allowedWeapons.includes(slot)) {
        const unlockLvl = slot === 2 ? 2 : 3;
        showBanner('LOCKED', `${FPS_WEAPONS[slot].name} UNLOCKS LEVEL ${unlockLvl}`, '#9aa3b5');
        arcadeAudio.playDryClick();
        return;
      }
      if (combat.weaponId === slot) return;
      combat.weaponId = slot;
      combat.reloadTimer = 0;
      combat.swapDip = 1;
      if (slot !== 3) {
        combat.zoomIdx = 0;
      }
      (Object.keys(weaponModels) as unknown as FpsWeaponId[]).forEach((k) => {
        weaponModels[Number(k) as FpsWeaponId].visible = Number(k) === slot;
      });
      arcadeAudio.playWeaponSwitch(slot);
    };

    const startReload = () => {
      const spec = FPS_WEAPONS[combat.weaponId];
      if (combat.reloadTimer > 0 || combat.clips[combat.weaponId] >= spec.clipSize) return;
      combat.reloadTotal = spec.reloadSec;
      combat.reloadTimer = spec.reloadSec;
      arcadeAudio.playReload();
    };

    const triggerSonar = () => {
      if (combat.sonarCd > 0) return;
      combat.sonarCd = 6.5;
      combat.sonarWaveSec = 0.85;
      sonarWaveMesh.position.set(player.pos.x, 0.14, player.pos.z);
      sonarWaveMesh.scale.setScalar(1);
      sonarWaveMesh.visible = true;
      arcadeAudio.playSonarPing();
      let revealed = 0;
      for (const t of targets) {
        if (t.sonarRevealSec <= 0) revealed++;
        t.sonarRevealSec = 5.0;
      }
      if (revealed > 0) {
        const bonus = revealed * 20;
        stats.score += bonus;
        showBanner(`+${bonus}`, `SONAR REVEALED ${revealed} TARGETS`, '#2ee59d');
      } else {
        showBanner('SONAR PULSE', 'AREA SCANNED', '#2ee59d');
      }
    };

    const triggerDash = () => {
      if (combat.dashCd > 0) return;
      combat.dashCd = 3.0;
      _forward.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).normalize();
      _right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw)).normalize();
      const moveZ = (heldKeys.has('w') ? 1 : 0) - (heldKeys.has('s') ? 1 : 0);
      const moveX = (heldKeys.has('d') ? 1 : 0) - (heldKeys.has('a') ? 1 : 0);
      _vecA.set(0, 0, 0).addScaledVector(_forward, moveZ).addScaledVector(_right, moveX);
      if (_vecA.lengthSq() < 0.01) {
        _vecA.copy(_forward);
      } else {
        _vecA.normalize();
      }
      player.dashSec = 0.18;
      player.dashVx = _vecA.x * 24;
      player.dashVz = _vecA.z * 24;
      arcadeAudio.playDash();
    };

    const triggerGrenade = () => {
      if (!cfg.hasFrag) {
        arcadeAudio.playDryClick();
        showBanner('LOCKED', 'FRAG GRENADE UNLOCKS LEVEL 4', '#9aa3b5');
        return;
      }
      if (combat.fragCharges <= 0) {
        arcadeAudio.playDryClick();
        showBanner('RECHARGING', `FRAG READY IN ${combat.fragRechargeSec.toFixed(1)}s`, '#e8453c');
        return;
      }
      combat.fragCharges -= 1;
      if (combat.fragRechargeSec <= 0) {
        combat.fragRechargeSec = 3.0;
      }
      _euler.set(player.pitch, player.yaw, 0, 'YXZ');
      const dir = new THREE.Vector3(0, 0, -1).applyEuler(_euler).normalize();
      const gMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        new THREE.MeshStandardMaterial({
          color: 0xe8453c,
          emissive: 0xe8453c,
          emissiveIntensity: 0.75,
        }),
      );
      const spawnPos = player.pos.clone().addScaledVector(dir, 0.7);
      gMesh.position.copy(spawnPos);
      scene.add(gMesh);
      grenades.push({
        mesh: gMesh,
        pos: spawnPos,
        vel: dir.multiplyScalar(19).add(new THREE.Vector3(0, 4.4, 0)),
        fuseSec: 0.78,
      });
      arcadeAudio.playDash();
    };

    const triggerInteract = () => {
      const d = Math.hypot(
        player.pos.x - terminalGroup.position.x,
        player.pos.z - terminalGroup.position.z,
      );
      if (d <= 4.0) {
        stats.score += 120;
        combat.clips[1] = FPS_WEAPONS[1].clipSize;
        combat.clips[2] = FPS_WEAPONS[2].clipSize;
        combat.clips[3] = FPS_WEAPONS[3].clipSize;
        combat.reloadTimer = 0;
        combat.sonarCd = 0;
        combat.dashCd = 0;
        combat.fragCharges = 2;
        combat.fragRechargeSec = 0;
        arcadeAudio.playHackSuccess();
        spawnBurst3D(terminalGroup.position.clone().setY(1.4), 0x2ee59d, 12, true);
        terminalIdx = (terminalIdx + 1) % terminalSpots.length;
        terminalGroup.position.set(terminalSpots[terminalIdx][0], 0, terminalSpots[terminalIdx][1]);
        showBanner('+120', 'TERMINAL BREACHED · FULL AMMO & FRAGS', '#2ee59d');
      }
    };

    const destroyTarget = (
      idx: number,
      res: { points: number; zone: string; tag: string },
      hitPoint: THREE.Vector3,
      accentHex: string,
    ) => {
      courseClearedCount += 1;
      if (res.zone === 'BULLSEYE') stats.bullseyes += 1;
      stats.score += res.points;
      removeTargetAt(idx);
      spawnBurst3D(hitPoint, parseInt(accentHex.slice(1), 16), 10, false);
      showBanner(`+${res.points}`, `${res.tag} (${courseClearedCount}/${courseTotalTargets})`, accentHex);
    };

    const fireShot = () => {
      if (propsRef.current.phase !== 'playing' || stats.finished) return;
      const spec = FPS_WEAPONS[combat.weaponId];
      if (combat.reloadTimer > 0 || combat.fireCooldown > 0) return;

      if (combat.clips[combat.weaponId] <= 0) {
        arcadeAudio.playDryClick();
        showBanner('EMPTY MAG', 'PRESS [R] TO RELOAD', '#e8453c');
        return;
      }

      combat.clips[combat.weaponId] -= 1;
      combat.fireCooldown = spec.fireCooldownSec;
      // Only kick the held gun viewmodel — NEVER move camera aim/reticle away from targets!
      combat.recoilKick = combat.weaponId === 2 ? 0.9 : combat.weaponId === 3 ? 0.95 : 0.45;
      arcadeAudio.playFpsShot(combat.weaponId);

      const locked = document.pointerLockElement === renderer.domElement;
      _ndc.set(locked ? 0 : mouseNdcX, locked ? 0 : mouseNdcY);
      raycaster.setFromCamera(_ndc, camera);

      const wallHits = raycaster.intersectObjects(wallRayTargets, false);
      const nearestWallDist = wallHits.length > 0 ? wallHits[0].distance : Infinity;

      const hitMeshes = targets.map((t) => t.hitMesh);
      const targetHits = raycaster.intersectObjects(hitMeshes, false);

      if (targetHits.length > 0 && targetHits[0].distance < nearestWallDist) {
        const hit = targetHits[0];
        const hitTargetId = Number(hit.object.userData.targetId);
        const idx = targets.findIndex((t) => t.id === hitTargetId);
        if (idx >= 0) {
          const t = targets[idx];
          const dmgCheck = canDamageFpsTarget(t.kind, combat.weaponId);
          if (!dmgCheck.allowed) {
            // Wrong weapon does zero damage and triggers no target/reticle reaction
            stats.misses += 1;
            stats.streak = 0;
            return;
          }

          const radial = Math.hypot(
            hit.point.x - t.group.position.x,
            hit.point.y - t.group.position.y,
          );
          const bullseyeNorm = Math.min(1, radial / Math.max(0.1, t.radius));
          combat.hitMarkerSec = 0.16;
          stats.hits += 1;
          stats.streak += 1;
          stats.bestStreak = Math.max(stats.bestStreak, stats.streak);

          const res = scoreFpsHit({
            bullseyeNorm,
            distanceMeters: hit.distance,
            weaponId: combat.weaponId,
            targetKind: t.kind,
            reactionMs: t.ageMs,
            streak: stats.streak,
            isJumping: !player.onGround || player.feetY > 0.25,
            isCrouching: player.crouching || player.forcedCrouch,
            isSonarRevealed: t.sonarRevealSec > 0,
          });
          arcadeAudio.playTargetHit(res.zone, stats.streak);
          destroyTarget(idx, res, hit.point, spec.accentHex);
          return;
        }
      }

      // Blocked by wall or missed shot -> count toward accuracy denominator
      stats.misses += 1;
      stats.streak = 0;
      if (wallHits.length > 0 && wallHits[0].distance < 65) {
        spawnBurst3D(wallHits[0].point, parseInt(spec.accentHex.slice(1), 16), 5, false);
      }
      arcadeAudio.playMiss();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (propsRef.current.phase !== 'playing') return;
      const key = e.key.toLowerCase();
      if (key === ' ' || key.startsWith('arrow')) {
        e.preventDefault();
      }
      const isFresh = !heldKeys.has(key);
      heldKeys.add(key);

      if (!isFresh) return;
      if (key === ' ') {
        if (player.onGround && !player.forcedCrouch) {
          player.vy = 8.4;
          player.onGround = false;
          arcadeAudio.playJump();
        }
      } else if (key === '1') {
        switchWeapon(1);
      } else if (key === '2') {
        switchWeapon(2);
      } else if (key === '3') {
        switchWeapon(3);
      } else if (key === 'r') {
        e.stopImmediatePropagation();
        startReload();
      } else if (key === 'q') {
        triggerSonar();
      } else if (key === 'f') {
        triggerDash();
      } else if (key === 'g') {
        triggerGrenade();
      } else if (key === 'e') {
        triggerInteract();
      } else if (key === 'c') {
        player.crouching = true;
      } else if (key === 'z' && combat.weaponId === 3) {
        combat.zoomIdx = (combat.zoomIdx + 1) % SNIPER_ZOOMS.length;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      heldKeys.delete(key);
      if (key === 'c') {
        player.crouching = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (propsRef.current.phase !== 'playing') return;
      if (combat.weaponId !== 3) return;
      e.preventDefault();
      if (e.deltaY < 0) {
        combat.zoomIdx = Math.min(SNIPER_ZOOMS.length - 1, combat.zoomIdx + 1);
      } else if (e.deltaY > 0) {
        combat.zoomIdx = Math.max(0, combat.zoomIdx - 1);
      }
    };

    let wasLocked = false;
    let lockedAtMs = 0;
    const syncLockEntry = (locked: boolean) => {
      if (locked && !wasLocked) {
        wasLocked = true;
        lockedAtMs = performance.now();
        mouseNdcX = 0;
        mouseNdcY = 0;
        if (reticleRef.current) {
          reticleRef.current.style.left = '50%';
          reticleRef.current.style.top = '50%';
        }
      } else if (!locked && wasLocked) {
        wasLocked = false;
      }
    };
    const onPointerLockChange = () => {
      syncLockEntry(document.pointerLockElement === renderer.domElement);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (propsRef.current.phase !== 'playing') return;
      const pointerLocked = document.pointerLockElement === renderer.domElement;
      syncLockEntry(pointerLocked);
      if (pointerLocked || rightDragging) {
        let rawDx = e.movementX;
        let rawDy = e.movementY;
        if (pointerLocked) {
          const filtered = filterPointerLockDelta(
            rawDx,
            rawDy,
            performance.now() - lockedAtMs,
          );
          if (!filtered) return;
          rawDx = filtered.dx;
          rawDy = filtered.dy;
        }
        const dx = pointerLocked ? rawDx : THREE.MathUtils.clamp(rawDx, -220, 220);
        const dy = pointerLocked ? rawDy : THREE.MathUtils.clamp(rawDy, -220, 220);
        const zoomScale = combat.currentFov / BASE_FOV;
        const { dYaw, dPitch } = computeFpsLookDelta(
          dx,
          dy,
          zoomScale,
          propsRef.current.fpsSensitivity,
        );
        player.yaw += dYaw;
        player.pitch = THREE.MathUtils.clamp(player.pitch + dPitch, -1.1, 1.1);
        mouseNdcX = 0;
        mouseNdcY = 0;
        if (reticleRef.current && document.pointerLockElement === renderer.domElement) {
          reticleRef.current.style.left = '50%';
          reticleRef.current.style.top = '50%';
        }
      } else {
        const rect = renderer.domElement.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        mouseNdcX = (cx / Math.max(1, rect.width)) * 2 - 1;
        mouseNdcY = -((cy / Math.max(1, rect.height)) * 2 - 1);
        if (reticleRef.current) {
          reticleRef.current.style.left = `${e.clientX}px`;
          reticleRef.current.style.top = `${e.clientY}px`;
        }
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (propsRef.current.phase !== 'playing') return;
      if (e.button === 2) {
        rightDragging = true;
        rightDownMs = performance.now();
        return;
      }
      if (e.button !== 0) return;
      if (document.pointerLockElement === renderer.domElement) {
        mouseNdcX = 0;
        mouseNdcY = 0;
      } else {
        const rect = renderer.domElement.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        mouseNdcX = (cx / Math.max(1, rect.width)) * 2 - 1;
        mouseNdcY = -((cy / Math.max(1, rect.height)) * 2 - 1);
      }

      fireShot();

      if (document.pointerLockElement !== renderer.domElement && renderer.domElement.requestPointerLock) {
        try {
          const maybePromise = renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Non-pointer-lock fallback remains active cleanly
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) {
        const heldMs = performance.now() - rightDownMs;
        rightDragging = false;
        // Quick Right-Click toggles Sniper ADS zoom cleanly!
        if (combat.weaponId === 3 && heldMs < 260) {
          combat.zoomIdx = combat.zoomIdx === 0 ? 1 : 0;
        }
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const resize = () => {
      const w = Math.max(1, mount.clientWidth || window.innerWidth);
      const h = Math.max(1, mount.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    window.addEventListener('resize', resize);
    document.addEventListener('fullscreenchange', resize);
    resize();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Full 3D Capsule/AABB collision + crouch ceiling lock + smooth stair landings + zero-stuck MTV pushout
    const resolvePlayerPhysics = () => {
      const pr = 0.42;
      player.pos.x = THREE.MathUtils.clamp(player.pos.x, -18.6, 18.6);
      player.pos.z = THREE.MathUtils.clamp(player.pos.z, -39.0, 9.5);

      const standHeadOffset = 1.74;
      const crouchHeadOffset = 1.04;

      // 1. Check overhead ceiling lock (keep crouched if standing would clip a bunker lintel/roof)
      let ceilingLow = false;
      for (const box of colliders) {
        if (box.playerOnly) continue;
        if (
          player.pos.x > box.minX - pr * 0.75 &&
          player.pos.x < box.maxX + pr * 0.75 &&
          player.pos.z > box.minZ - pr * 0.75 &&
          player.pos.z < box.maxZ + pr * 0.75
        ) {
          if (box.minY > player.feetY + 0.45 && box.minY <= player.feetY + standHeadOffset) {
            ceilingLow = true;
            break;
          }
        }
      }
      player.forcedCrouch = ceilingLow;

      const effectiveHeadOffset =
        player.crouching || player.forcedCrouch ? crouchHeadOffset : standHeadOffset;
      const playerHeadY = player.feetY + effectiveHeadOffset;

      // 2. Smooth radial MTV horizontal pushout (3 passes prevents snagging in corners or getting stuck inside boxes)
      for (let pass = 0; pass < 3; pass++) {
        for (const box of colliders) {
          // Generous top-edge tolerance for walkable stair treads prevents catching on step lips mid-jump
          const stepSkipY = box.walkable ? player.feetY + 0.32 : player.feetY + 0.14;
          if (stepSkipY >= box.maxY) continue;
          if (playerHeadY <= box.minY + 0.04) continue;

          const closestX = THREE.MathUtils.clamp(player.pos.x, box.minX, box.maxX);
          const closestZ = THREE.MathUtils.clamp(player.pos.z, box.minZ, box.maxZ);
          const dx = player.pos.x - closestX;
          const dz = player.pos.z - closestZ;
          const distSq = dx * dx + dz * dz;

          if (distSq === 0) {
            const penLeft = player.pos.x - box.minX;
            const penRight = box.maxX - player.pos.x;
            const penBack = player.pos.z - box.minZ;
            const penFront = box.maxZ - player.pos.z;
            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) player.pos.x = box.minX - pr;
            else if (minPen === penRight) player.pos.x = box.maxX + pr;
            else if (minPen === penBack) player.pos.z = box.minZ - pr;
            else player.pos.z = box.maxZ + pr;
          } else if (distSq < pr * pr) {
            const dist = Math.sqrt(distSq);
            const overlap = pr - dist;
            player.pos.x += (dx / dist) * overlap;
            player.pos.z += (dz / dist) * overlap;
          }
        }
      }

      // 3. Re-clamp arena perimeter after pushouts
      player.pos.x = THREE.MathUtils.clamp(player.pos.x, -18.6, 18.6);
      player.pos.z = THREE.MathUtils.clamp(player.pos.z, -39.0, 9.5);

      // 4. Head-bonk ceiling clamp (stops upward jump cleanly against overhead lintels without trapping)
      for (const box of colliders) {
        if (box.playerOnly || box.walkable) continue;
        if (
          player.pos.x > box.minX - pr * 0.5 &&
          player.pos.x < box.maxX + pr * 0.5 &&
          player.pos.z > box.minZ - pr * 0.5 &&
          player.pos.z < box.maxZ + pr * 0.5
        ) {
          if (player.feetY < box.minY && player.feetY + effectiveHeadOffset > box.minY) {
            player.feetY = Math.max(0, box.minY - effectiveHeadOffset - 0.02);
            if (player.vy > 0) player.vy = 0;
          }
        }
      }

      // 5. Compute walkable floor height beneath player footprint
      let floorUnder = 0;
      for (const box of colliders) {
        if (!box.walkable) continue;
        if (
          player.pos.x > box.minX - pr * 0.72 &&
          player.pos.x < box.maxX + pr * 0.72 &&
          player.pos.z > box.minZ - pr * 0.72 &&
          player.pos.z < box.maxZ + pr * 0.72
        ) {
          if (box.maxY <= player.feetY + 0.34 && box.maxY > floorUnder) {
            floorUnder = box.maxY;
          }
        }
      }
      return floorUnder;
    };

    const finishRun = (clearedAll: boolean) => {
      if (stats.finished) return;
      stats.finished = true;
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }
      const totalShots = stats.hits + stats.misses;
      const accuracy = totalShots > 0 ? Math.round((stats.hits / totalShots) * 100) : 0;
      const completion = scoreFpsCourseCompletion({
        clearedAll,
        accuracyPercent: accuracy,
        timeRemainingSec: stats.timeRemaining,
      });
      const finalScore = stats.score + completion.totalBonus;
      stats.score = finalScore;

      const passed = didPassLevel(finalScore, cfg.passScore);
      if (passed) arcadeAudio.playLevelClear();
      else arcadeAudio.playGameOver();

      const summary: RunSummary = {
        mode: 'fps',
        level: cfg.level,
        passed,
        score: finalScore,
        passScore: cfg.passScore,
        bestScore: Math.max(propsRef.current.bestScoreForMode, finalScore),
        isNewBest: finalScore > propsRef.current.bestScoreForMode,
        accuracyPercent: accuracy,
        avgReactionMs: Math.round((cfg.durationSec - stats.timeRemaining) * 10) / 10,
        clearTimeSec: Math.round((cfg.durationSec - stats.timeRemaining) * 10) / 10,
        bullseyesOrOrbs: courseClearedCount,
        bestStreak: stats.bestStreak,
        precisionMetric: accuracy,
        precisionLabel: 'ACCURACY',
      };
      propsRef.current.onRunComplete(summary);
    };

    let lastTickMs = performance.now();
    let frameId = 0;
    let disposed = false;
    let lastUiPush = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const rawDt = (nowMs - lastTickMs) / 1000;
      lastTickMs = nowMs;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const { phase: activePhase } = propsRef.current;
      const nowSec = nowMs / 1000;

      if (activePhase !== 'playing' && document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }

      if (activePhase === 'playing' && !stats.finished) {
        stats.timeRemaining = Math.max(0, stats.timeRemaining - dt);
        combat.fireCooldown = Math.max(0, combat.fireCooldown - dt);
        combat.sonarCd = Math.max(0, combat.sonarCd - dt);
        combat.dashCd = Math.max(0, combat.dashCd - dt);
        combat.hitMarkerSec = Math.max(0, combat.hitMarkerSec - dt);
        combat.recoilKick = THREE.MathUtils.damp(combat.recoilKick, 0, 14, dt);
        combat.swapDip = THREE.MathUtils.damp(combat.swapDip, 0, 12, dt);

        if (combat.fragCharges < 2) {
          combat.fragRechargeSec -= dt;
          if (combat.fragRechargeSec <= 0) {
            combat.fragCharges += 1;
            combat.fragRechargeSec = combat.fragCharges < 2 ? 3.2 : 0;
          }
        }

        if (bannerTimeout > 0) {
          bannerTimeout -= dt;
          if (bannerTimeout <= 0) activeBanner = null;
        }

        // Smooth Sniper Scope Zoom FOV transition
        const activeZoom = combat.weaponId === 3 ? SNIPER_ZOOMS[combat.zoomIdx] : 1;
        const targetFov = BASE_FOV / activeZoom;
        if (Math.abs(combat.currentFov - targetFov) > 0.05) {
          combat.currentFov = THREE.MathUtils.damp(combat.currentFov, targetFov, 15, dt);
          camera.fov = combat.currentFov;
          camera.updateProjectionMatrix();
        }

        // Reload completion
        if (combat.reloadTimer > 0) {
          combat.reloadTimer = Math.max(0, combat.reloadTimer - dt);
          if (combat.reloadTimer === 0) {
            const spec = FPS_WEAPONS[combat.weaponId];
            combat.clips[combat.weaponId] = spec.clipSize;
          }
        }

        // Optional arrow-key look scaled by zoom and sensitivity
        const zoomScale = combat.currentFov / BASE_FOV;
        const turnRate = 1.9 * zoomScale * clampFpsSensitivity(propsRef.current.fpsSensitivity);
        if (heldKeys.has('arrowleft')) player.yaw += turnRate * dt;
        if (heldKeys.has('arrowright')) player.yaw -= turnRate * dt;
        if (heldKeys.has('arrowup')) {
          player.pitch = THREE.MathUtils.clamp(player.pitch + turnRate * 0.65 * dt, -1.1, 1.1);
        }
        if (heldKeys.has('arrowdown')) {
          player.pitch = THREE.MathUtils.clamp(player.pitch - turnRate * 0.65 * dt, -1.1, 1.1);
        }

        // Movement (WASD + Shift Sprint + C Crouch + Space Jump + F Dash)
        _forward.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).normalize();
        _right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw)).normalize();
        const moveZ = (heldKeys.has('w') ? 1 : 0) - (heldKeys.has('s') ? 1 : 0);
        const moveX = (heldKeys.has('d') ? 1 : 0) - (heldKeys.has('a') ? 1 : 0);
        _vecB.set(0, 0, 0).addScaledVector(_forward, moveZ).addScaledVector(_right, moveX);

        const crouchingNow = player.crouching || player.forcedCrouch;
        const sprinting = heldKeys.has('shift') && !crouchingNow && activeZoom === 1;
        let moveDx = 0;
        let moveDz = 0;
        if (player.dashSec > 0) {
          player.dashSec = Math.max(0, player.dashSec - dt);
          moveDx = player.dashVx * dt;
          moveDz = player.dashVz * dt;
        } else if (_vecB.lengthSq() > 0) {
          _vecB.normalize();
          const speed = crouchingNow ? 4.6 : sprinting ? 11.4 : 7.8;
          moveDx = _vecB.x * speed * dt;
          moveDz = _vecB.z * speed * dt;
          player.walkPhase += dt * (sprinting ? 14 : 9.5);
        }

        // Sub-stepped horizontal motion so sprints/dashes never tunnel into walls or stairs
        const moveDist = Math.hypot(moveDx, moveDz);
        const steps = Math.max(1, Math.ceil(moveDist / 0.2));
        for (let s = 0; s < steps; s++) {
          player.pos.x += moveDx / steps;
          player.pos.z += moveDz / steps;
          resolvePlayerPhysics();
        }

        // Vertical jump / stair landing gravity
        const floorUnder = resolvePlayerPhysics();
        if (!player.onGround || player.feetY > floorUnder + 0.01) {
          player.vy -= 21 * dt;
          player.feetY += player.vy * dt;
          // Snap cleanly onto stair step if feet land within ledge step-up tolerance
          const postLandFloor = resolvePlayerPhysics();
          const snapTarget = Math.max(floorUnder, postLandFloor);
          if (player.feetY <= snapTarget) {
            player.feetY = snapTarget;
            player.vy = 0;
            player.onGround = true;
          }
        } else {
          player.feetY = floorUnder;
        }

        // Smooth crouch/stand eye height relative to player's feet
        const targetEye = player.crouching || player.forcedCrouch ? 0.95 : 1.65;
        player.eyeHeight = THREE.MathUtils.damp(player.eyeHeight, targetEye, 15, dt);
        player.pos.y = player.feetY + player.eyeHeight;

        const bobX = Math.cos(player.walkPhase * 0.5) * 0.01;
        const bobY = Math.abs(Math.sin(player.walkPhase)) * 0.012;
        camera.position.set(player.pos.x, player.pos.y + bobY * 0.5, player.pos.z);
        // Aim stays rock-solid pinned to crosshair — zero recoil pitch drift!
        camera.rotation.set(player.pitch, player.yaw, 0);

        const reloadDip =
          combat.reloadTimer > 0
            ? Math.sin((combat.reloadTimer / Math.max(0.01, combat.reloadTotal)) * Math.PI) * 0.14
            : 0;
        weaponPivot.visible = activeZoom <= 1.25;
        weaponPivot.position.set(
          0.28 + bobX,
          -0.25 - bobY - reloadDip - combat.swapDip * 0.16,
          -0.46 + combat.recoilKick * 0.055,
        );
        weaponPivot.rotation.set(combat.recoilKick * 0.12 - reloadDip * 2.2, 0, sprinting ? 0.16 : 0);

        termCore.rotation.y += dt * 1.8;
        termCore.position.y = 1.45 + Math.sin(nowSec * 3) * 0.08;

        if (combat.sonarWaveSec > 0) {
          combat.sonarWaveSec = Math.max(0, combat.sonarWaveSec - dt);
          const progress = 1 - combat.sonarWaveSec / 0.85;
          sonarWaveMesh.scale.setScalar(1 + progress * 44);
          (sonarWaveMesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.7;
          if (combat.sonarWaveSec === 0) sonarWaveMesh.visible = false;
        }

        // Update Targets using level-progressive movement patterns (static -> strafe -> bob -> figure8 -> weave -> orbit)
        for (let i = targets.length - 1; i >= 0; i--) {
          const t = targets[i];
          t.ageMs += dt * 1000;
          if (t.sonarRevealSec > 0) {
            t.sonarRevealSec = Math.max(0, t.sonarRevealSec - dt);
            t.sonarRing.visible = true;
            t.sonarRing.rotation.z += dt * 2.5;
          } else {
            t.sonarRing.visible = false;
          }

          if (t.movePattern !== 'static') {
            const off = computeFpsTargetOffset(
              t.movePattern,
              nowSec,
              t.phaseOffset,
              t.moveAmpX,
              t.moveAmpY,
              t.moveFreq,
            );
            t.group.position.set(
              t.baseX + off.dx,
              Math.max(0.46, t.baseY + off.dy),
              t.baseZ + off.dz,
            );
          }
          t.group.lookAt(player.pos.x, t.group.position.y, player.pos.z);
        }

        // Update Frag Grenades (with cover bounce + proximity detonation near Red Pentagon frag targets)
        for (let i = grenades.length - 1; i >= 0; i--) {
          const g = grenades[i];
          g.fuseSec -= dt;
          g.vel.y -= 18 * dt;
          const prevX = g.pos.x;
          const prevZ = g.pos.z;
          g.pos.addScaledVector(g.vel, dt);

          for (const box of colliders) {
            if (box.playerOnly) continue;
            if (
              g.pos.x > box.minX - 0.16 &&
              g.pos.x < box.maxX + 0.16 &&
              g.pos.z > box.minZ - 0.16 &&
              g.pos.z < box.maxZ + 0.16 &&
              g.pos.y > box.minY - 0.16 &&
              g.pos.y < box.maxY + 0.16
            ) {
              if (prevX <= box.minX - 0.16 || prevX >= box.maxX + 0.16) g.vel.x *= -0.55;
              if (prevZ <= box.minZ - 0.16 || prevZ >= box.maxZ + 0.16) g.vel.z *= -0.55;
              g.pos.x = prevX;
              g.pos.z = prevZ;
            }
          }

          if (g.pos.y <= 0.16) {
            g.pos.y = 0.16;
            g.vel.y = Math.abs(g.vel.y) * 0.42;
            g.vel.x *= 0.72;
            g.vel.z *= 0.72;
          }
          g.mesh.position.copy(g.pos);

          const nearFragPentagon = targets.some(
            (t) => t.kind === 'frag' && t.group.position.distanceTo(g.pos) <= 1.85,
          );
          if (g.fuseSec <= 0 || nearFragPentagon) {
            arcadeAudio.playExplosion();
            spawnBurst3D(g.pos, 0xe8453c, 16, true);
            let killed = 0;
            let ptsEarned = 0;
            for (let ti = targets.length - 1; ti >= 0; ti--) {
              const tgt = targets[ti];
              if (tgt.group.position.distanceTo(g.pos) <= 5.8) {
                const dmgCheck = canDamageFpsTarget(tgt.kind, 'frag');
                if (!dmgCheck.allowed) continue;
                killed++;
                stats.hits += 1;
                stats.streak += 1;
                stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
                const res = scoreFpsHit({
                  bullseyeNorm: 0.1,
                  distanceMeters: tgt.group.position.distanceTo(player.pos),
                  weaponId: 'frag',
                  targetKind: tgt.kind,
                  streak: stats.streak,
                });
                ptsEarned += res.points;
                destroyTarget(ti, res, tgt.group.position.clone(), '#e8453c');
              }
            }
            if (killed > 0) {
              showBanner(
                `+${ptsEarned}`,
                `FRAG SHATTERED ${killed} (${courseClearedCount}/${courseTotalTargets})`,
                '#e8453c',
              );
            } else {
              stats.misses += 1;
              showBanner('FRAG DETONATED', 'NO RED PENTAGON IN BLAST', '#9aa3b5');
            }
            scene.remove(g.mesh);
            grenades.splice(i, 1);
          }
        }

        // Particle updates
        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i];
          b.lifeSec -= dt;
          if (b.lifeSec <= 0) {
            scene.remove(b.mesh);
            bursts.splice(i, 1);
            continue;
          }
          const ratio = b.lifeSec / b.maxLifeSec;
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
          if (b.isRing) {
            b.mesh.scale.setScalar(1 + (1 - ratio) * 7.5);
          } else {
            b.vel.y -= 14 * dt;
            b.mesh.position.addScaledVector(b.vel, dt);
            b.mesh.rotation.x += dt * 8;
            b.mesh.rotation.y += dt * 6;
          }
        }

        // Course Complete or Time Over Check
        if (targets.length === 0 && !stats.finished) {
          finishRun(true);
        } else if (stats.timeRemaining <= 0 && !stats.finished) {
          finishRun(false);
        }

        // Throttled HUD update (zero hover raycasting — reticle never reacts or shifts on hover!)
        if (nowSec - lastUiPush >= 0.04) {
          lastUiPush = nowSec;
          const spec = FPS_WEAPONS[combat.weaponId];
          const locked = document.pointerLockElement === renderer.domElement;

          const termDist = Math.hypot(
            player.pos.x - terminalGroup.position.x,
            player.pos.z - terminalGroup.position.z,
          );
          const totalShots = stats.hits + stats.misses;
          const accPct = totalShots > 0 ? Math.round((stats.hits / totalShots) * 100) : 100;

          propsRef.current.onHudUpdate({
            mode: 'fps',
            level: cfg.level,
            score: stats.score,
            passScore: cfg.passScore,
            timeRemaining: stats.timeRemaining,
            totalTime: cfg.durationSec,
            streak: stats.streak,
            bestStreak: stats.bestStreak,
            hits: stats.hits,
            misses: stats.misses,
            avgReactionMs: 0,
            progressLabel: 'TARGETS',
            progressCurrent: courseClearedCount,
            progressTarget: courseTotalTargets,
            ammo: combat.clips[combat.weaponId],
            maxAmmo: spec.clipSize,
          });

          setDock({
            weaponId: combat.weaponId,
            allowedWeapons: cfg.allowedWeapons,
            hasFrag: cfg.hasFrag,
            clips: { ...combat.clips },
            reloadPct:
              combat.reloadTimer > 0 && combat.reloadTotal > 0
                ? 1 - combat.reloadTimer / combat.reloadTotal
                : 0,
            isReloading: combat.reloadTimer > 0,
            isJumping: !player.onGround || player.feetY > 0.2,
            isCrouching: crouchingNow,
            sonarCd: combat.sonarCd,
            dashCd: combat.dashCd,
            fragCharges: combat.fragCharges,
            fragRechargeSec: combat.fragRechargeSec,
            zoomLevel: activeZoom,
            pointerLocked: locked,
            nearTerminal: termDist <= 4.0,
            hitMarkerAlpha: Math.min(1, combat.hitMarkerSec * 7),
            targetsCleared: courseClearedCount,
            targetsTotal: courseTotalTargets,
            accuracyPercent: accPct,
            shotsHit: stats.hits,
            shotsTotal: totalShots,
            elapsedSec: Math.max(0, cfg.durationSec - stats.timeRemaining),
            banner: activeBanner,
          });
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }
      ro.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('fullscreenchange', resize);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      floorTex.dispose();
      hazardGoldTex.dispose();
      hazardCyanTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [runNonce, level]);

  const activeSpec = FPS_WEAPONS[dock.weaponId];
  const isScoped = dock.weaponId === 3 && dock.zoomLevel > 1.1;

  const renderShapeGlyph = (shape: FpsTargetShape, color: string) => (
    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 inline-block mr-1 shrink-0" aria-hidden="true">
      {shape === 'triangle' && (
        <polygon points="8,2 14,13.5 2,13.5" fill={color} stroke="#101319" strokeWidth="1" />
      )}
      {shape === 'circle' && (
        <circle cx="8" cy="8" r="5.5" fill={color} stroke="#101319" strokeWidth="1" />
      )}
      {shape === 'square' && (
        <rect x="2.5" y="2.5" width="11" height="11" fill={color} stroke="#101319" strokeWidth="1" />
      )}
      {shape === 'pentagon' && (
        <polygon
          points="8,1.8 14,6.2 11.7,13.4 4.3,13.4 2,6.2"
          fill={color}
          stroke="#101319"
          strokeWidth="1"
        />
      )}
    </svg>
  );

  return (
    <div className="fixed inset-0 z-10 overflow-hidden bg-[#0c1018]">
      <div
        ref={mountRef}
        className={`w-full h-full ${phase === 'playing' ? 'cursor-none' : 'cursor-default'}`}
      />

      {/* Sniper Scope Frame Overlay when zoomed in */}
      {phase === 'playing' && isScoped && (
        <div className="pointer-events-none fixed inset-0 z-15 flex items-center justify-center">
          <div className="relative w-[min(64vh,520px)] h-[min(64vh,520px)] rounded-full border-[3px] border-[#2ee59d] shadow-[0_0_0_9999px_rgba(8,11,17,0.68)]">
            <div className="absolute inset-x-0 top-1/2 h-px bg-[#2ee59d]/45" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-[#2ee59d]/45" />
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 font-mono-num text-[11px] font-bold text-[#2ee59d] bg-[#0c1018]/90 px-2 py-0.5 rounded">
              {dock.zoomLevel.toFixed(1)}× SCOPE
            </div>
          </div>
        </div>
      )}

      {/* Strictly Centered Crosshair (never shifts or resizes on target hover) */}
      {phase === 'playing' && (
        <div
          ref={reticleRef}
          data-testid="fps-reticle"
          className="pointer-events-none fixed left-1/2 top-1/2 z-20 w-8 h-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 flex items-center justify-center"
          style={{
            borderColor: dock.isReloading ? '#f5b700' : 'rgba(243, 239, 230, 0.88)',
          }}
        >
          <div
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: activeSpec.accentHex }}
          />
          {dock.hitMarkerAlpha > 0 && (
            <div
              className="absolute inset-0 flex items-center justify-center font-mono-num text-xs font-bold text-[#f5b700]"
              style={{ opacity: dock.hitMarkerAlpha }}
            >
              ×
            </div>
          )}
          {dock.isReloading && (
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 whitespace-nowrap font-mono-num text-[10px] font-bold text-[#f5b700] bg-[#0c1018]/90 px-1.5 py-0.5 rounded">
              RELOAD {Math.round(dock.reloadPct * 100)}%
            </div>
          )}
        </div>
      )}

      {/* Center-Top Floating Action / Score Banner & [E] Interact Prompt */}
      {phase === 'playing' && (dock.banner || dock.nearTerminal) && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5">
          {dock.nearTerminal && (
            <div className="bg-[#141821]/92 border-2 border-[#2ee59d] rounded px-3.5 py-1 font-mono-num text-xs font-bold text-[#2ee59d]">
              PRESS [E] BREACH TERMINAL (+120 &amp; FULL REFILL)
            </div>
          )}
          {dock.banner && (
            <div className="bg-[#141821]/90 border border-[#2e3546] rounded px-3 py-1 text-center">
              <span
                className="font-display text-base font-bold mr-2"
                style={{ color: dock.banner.color }}
              >
                {dock.banner.text}
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#f3efe6]">
                {dock.banner.subtext}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Unified Bottom Tactical Dock */}
      {phase === 'playing' && (
        <div
          className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(980px,96vw)] rounded-lg border-2 border-[#2e3546] px-3.5 py-2.5"
          style={{ backgroundColor: 'rgba(16, 19, 25, 0.92)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Color & Shape Matched Weapons [1-3] */}
            <div className="flex flex-wrap items-center gap-1.5">
              {([1, 2, 3] as FpsWeaponId[]).map((slot) => {
                const spec = FPS_WEAPONS[slot];
                const unlocked = dock.allowedWeapons.includes(slot);
                const selected = dock.weaponId === slot;
                const unlockLvl = slot === 2 ? 2 : 3;
                return (
                  <div
                    key={slot}
                    className={`rounded px-2.5 py-1 border font-mono-num text-[11px] flex items-center ${
                      !unlocked
                        ? 'bg-[#0c0f15] border-[#222836] text-[#5c657a]'
                        : selected
                          ? 'bg-[#1d2433] border-[#f3efe6] text-[#f3efe6]'
                          : 'bg-[#101319] border-[#2e3546] text-[#9aa3b5]'
                    }`}
                    style={selected && unlocked ? { borderColor: spec.accentHex } : undefined}
                  >
                    {renderShapeGlyph(spec.shape, unlocked ? spec.accentHex : '#4b5468')}
                    <span
                      className="font-bold mr-1"
                      style={{ color: unlocked ? spec.accentHex : '#5c657a' }}
                    >
                      [{slot}]
                    </span>
                    <span className="font-bold">{spec.name}</span>
                    <span className="ml-1.5 text-[10px] text-[#9aa3b5]">
                      {unlocked ? `${dock.clips[slot]}/${spec.clipSize}` : `L${unlockLvl}`}
                    </span>
                  </div>
                );
              })}
              {dock.weaponId === 3 && dock.allowedWeapons.includes(3) && (
                <span className="px-2 py-1 rounded bg-[#0c2924] border border-[#2ee59d] font-mono-num text-[10px] font-bold text-[#2ee59d]">
                  {dock.zoomLevel.toFixed(1)}× ZOOM
                </span>
              )}
            </div>

            {/* Tactical Ability & Movement Hotbar + Live Accuracy Counter */}
            <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] font-bold">
              <span className="px-2 py-1 rounded bg-[#101319] border border-[#2ee59d] text-[#2ee59d]">
                ACC {dock.accuracyPercent}% ({dock.shotsHit}/{dock.shotsTotal})
              </span>
              <span className="px-2 py-1 rounded bg-[#101319] border border-[#2e3546] text-[#f3efe6]">
                {dock.targetsCleared}/{dock.targetsTotal}
              </span>
              <span className="px-2 py-1 rounded bg-[#101319] border border-[#2e3546] text-[#f3efe6]">
                [R] RELOAD
              </span>
              <span
                className={`px-2 py-1 rounded border ${
                  dock.isJumping
                    ? 'bg-[#2ee59d]/20 border-[#2ee59d] text-[#2ee59d]'
                    : 'bg-[#101319] border-[#2e3546] text-[#9aa3b5]'
                }`}
              >
                [SPACE] JUMP
              </span>
              <span
                className={`px-2 py-1 rounded border ${
                  dock.isCrouching
                    ? 'bg-[#f5b700]/20 border-[#f5b700] text-[#f5b700]'
                    : 'bg-[#101319] border-[#2e3546] text-[#9aa3b5]'
                }`}
              >
                [C] CROUCH
              </span>
              <span
                className={`px-2 py-1 rounded border ${
                  dock.sonarCd > 0
                    ? 'bg-[#101319] border-[#2e3546] text-[#6d768a]'
                    : 'bg-[#101319] border-[#2ee59d] text-[#2ee59d]'
                }`}
              >
                [Q] SONAR {dock.sonarCd > 0 ? `${dock.sonarCd.toFixed(1)}s` : 'RDY'}
              </span>
              <span
                className={`px-2 py-1 rounded border flex items-center ${
                  !dock.hasFrag
                    ? 'bg-[#0c0f15] border-[#222836] text-[#5c657a]'
                    : dock.fragCharges === 0
                      ? 'bg-[#101319] border-[#2e3546] text-[#6d768a]'
                      : 'bg-[#101319] border-[#e8453c] text-[#e8453c]'
                }`}
              >
                {renderShapeGlyph(FPS_FRAG_SPEC.shape, dock.hasFrag ? FPS_FRAG_SPEC.accentHex : '#4b5468')}
                [G] {dock.hasFrag ? `FRAG ×${dock.fragCharges}` : 'L4'}
              </span>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono-num text-[#9aa3b5]">
            <span>
              WASD MOVE · SHIFT SPRINT · {activeSpec.bonusLabel}
            </span>
            <span>
              {dock.pointerLocked
                ? 'AIM LOCKED · SCROLL/RMB SNIPER ZOOM · ESC UNLOCK'
                : 'CLICK ANYWHERE TO SHOOT · SCROLL/RMB ZOOM · ARROWS LOOK'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
