import * as THREE from "three";
import type { FireworkPreset } from "./settings";

const MAX_PARTICLES = 2600;
const GRAVITY = -2.35;
const TAU = Math.PI * 2;

type BurstStyle = Exclude<FireworkPreset, "auto">;

type FireworkAudioHooks = {
  onLaunch?: (panX: number) => void;
  onDetonate?: (panX: number, crackleIntensity: number) => void;
  onCrossetteSplit?: (panX: number) => void;
};

const BURST_PALETTES: ReadonlyArray<[THREE.Color, THREE.Color, THREE.Color]> = [
  [new THREE.Color(1.0, 0.80, 0.34), new THREE.Color(1.0, 0.44, 0.14), new THREE.Color(1.0, 0.96, 0.78)], // champagne & amber gold
  [new THREE.Color(1.0, 0.24, 0.42), new THREE.Color(1.0, 0.80, 0.36), new THREE.Color(0.30, 0.92, 0.72)], // festive ruby-gold-emerald
  [new THREE.Color(0.28, 0.98, 0.82), new THREE.Color(0.56, 0.44, 1.0), new THREE.Color(0.74, 0.98, 1.0)], // aurora mint-violet
  [new THREE.Color(0.46, 0.82, 1.0), new THREE.Color(0.92, 0.97, 1.0), new THREE.Color(0.68, 0.62, 1.0)], // diamond ice sapphire
  [new THREE.Color(1.0, 0.42, 0.72), new THREE.Color(1.0, 0.84, 0.56), new THREE.Color(0.86, 0.52, 1.0)], // rose pearl & champagne
  [new THREE.Color(1.0, 0.64, 0.24), new THREE.Color(0.32, 0.88, 1.0), new THREE.Color(1.0, 0.38, 0.66)], // sunset carnival
];

type Shell = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetY: number;
  age: number;
  trailTimer: number;
  style: BurstStyle;
  paletteIndex: number;
};

type SubShell = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  fuse: number;
  trailTimer: number;
  colorA: THREE.Color;
  colorB: THREE.Color;
};

// Pre-allocated 10-style 3D fireworks engine with ascending rockets, mid-air Crossette sub-splits,
// curved trailing embers, crackle strobes, stereo audio hooks, and live sky-flash energy.
export function createFireworks(hooks?: FireworkAudioHooks) {
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const velocities = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  // meta: [age, life, size, kind (0 normal, 1 long trail, 2 strobe crackle, 3 flash core)]
  const meta = new Float32Array(MAX_PARTICLES * 4);
  const logDrag = new Float32Array(MAX_PARTICLES);
  const alive = new Uint8Array(MAX_PARTICLES);

  let cursor = 0;
  let activeCount = 0;
  const shells: Shell[] = [];
  const subShells: SubShell[] = [];
  let flashEnergy = 0;
  const flashColor = new THREE.Color(1, 0.75, 0.35);

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  const metaAttr = new THREE.BufferAttribute(meta, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", posAttr);
  geometry.setAttribute("color", colAttr);
  geometry.setAttribute("meta", metaAttr);

  const uniforms = {
    viewportHeight: { value: 900 },
    clock: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 color;
      attribute vec4 meta;
      uniform float viewportHeight, clock;
      varying vec3 vColor;
      varying float vAlpha, vKind;
      void main() {
        float age = meta.x;
        float life = meta.y;
        float size = meta.z;
        vKind = meta.w;
        if (life <= 0. || age >= life) {
          gl_Position = vec4(2., 2., 2., 1.);
          gl_PointSize = 0.;
          vAlpha = 0.;
          vColor = vec3(0.);
          return;
        }
        float t = clamp(age / life, 0., 1.);
        float fade = (1. - smoothstep(.18, 1., t)) * smoothstep(0., .04, t);
        if (vKind > 1.5 && vKind < 2.5) {
          float strobe = step(.52, fract(sin(dot(position.xy, vec2(12.9, 78.2)) + clock * 14.) * 437.5));
          fade *= .35 + 1.15 * strobe * smoothstep(.22, .86, t);
        }
        vColor = mix(vec3(1., .98, .92), color, smoothstep(0., .22, t));
        vAlpha = fade;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        float shrink = mix(1.2, .40, t);
        gl_PointSize = clamp(size * shrink * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.4, 34.);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha, vKind;
      void main() {
        if (vAlpha < .004) discard;
        vec2 q = (gl_PointCoord - .5) * 2.;
        float r2 = dot(q, q);
        if (r2 >= 1.) discard;
        float core = exp(-r2 * 18.);
        float halo = exp(-r2 * 4.2) * (1. - r2);
        vec2 a = abs(q);
        float flare = (exp(-a.x * 16.) * exp(-a.y * 3.2) + exp(-a.y * 16.) * exp(-a.x * 3.2)) * (1. - sqrt(r2));
        float spark = vKind > 2.5 ? (.85 * core + .55 * halo + .55 * flare)
                                  : (.82 * core + .42 * halo + .22 * flare);
        vec3 col = mix(vColor, vec3(1., .98, .94), clamp(core * .65, 0., 1.));
        gl_FragColor = vec4(col, vAlpha * spark);
        #include <colorspace_fragment>
      }`,
  });

  const points = new THREE.Points(geometry, material);
  points.name = "Celebration fireworks";
  points.frustumCulled = false;
  points.renderOrder = 1;
  points.visible = false;
  const vp = new THREE.Vector2();
  points.onBeforeRender = renderer => {
    uniforms.viewportHeight.value = renderer.getDrawingBufferSize(vp).y;
  };

  function spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    c: THREE.Color,
    life: number,
    size: number,
    kind: number,
    airDrag: number,
  ) {
    const i = cursor;
    cursor = (cursor + 1) % MAX_PARTICLES;
    if (!alive[i]) activeCount++;
    alive[i] = 1;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    velocities[i * 3] = vx;
    velocities[i * 3 + 1] = vy;
    velocities[i * 3 + 2] = vz;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    meta[i * 4] = 0;
    meta[i * 4 + 1] = life;
    meta[i * 4 + 2] = size;
    meta[i * 4 + 3] = kind;
    logDrag[i] = Math.log(airDrag);
  }

  // Reusable scratch objects to keep per-detonation & per-frame GC at zero
  const tmpColor = new THREE.Color();
  const whiteTint = new THREE.Color(1, 1, 1);
  const warmTailTint = new THREE.Color(1, 0.9, 0.6);
  const scratchEuler = new THREE.Euler();
  const scratchDir = new THREE.Vector3();

  function detonate(shell: Shell) {
    const [colA, colB, colC] = BURST_PALETTES[shell.paletteIndex % BURST_PALETTES.length];
    flashEnergy = Math.min(1.0, flashEnergy + 0.85);
    flashColor.copy(colA);
    const panX = THREE.MathUtils.clamp(shell.x / 7.5, -0.8, 0.8);
    const crackleAmt = shell.style === "kamuro" || shell.style === "willow" || shell.style === "crossette" ? 1.25 : 0.92;
    hooks?.onDetonate?.(panX, crackleAmt);

    // Bright detonation flash core
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * TAU;
      const e = (Math.random() - 0.5) * Math.PI;
      const spd = 0.6 + Math.random() * 1.4;
      spawnParticle(
        shell.x, shell.y, shell.z,
        Math.cos(a) * Math.cos(e) * spd,
        Math.sin(e) * spd,
        Math.sin(a) * Math.cos(e) * spd,
        tmpColor.copy(colA).lerp(whiteTint, 0.55),
        0.5 + Math.random() * 0.3,
        0.46,
        3,
        0.92,
      );
    }

    if (shell.style === "kamuro") {
      // Dense glittering golden waterfall crown that cascades slowly down
      const count = 132;
      for (let i = 0; i < count; i++) {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
        const theta = i * 2.399963 + (Math.random() - 0.5) * 0.14;
        const spd = 4.2 + Math.random() * 2.3;
        tmpColor.copy(colA).lerp(colC, Math.random() * 0.6);
        spawnParticle(
          shell.x, shell.y, shell.z,
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 0.7,
          Math.sin(phi) * Math.sin(theta) * spd * 0.65,
          tmpColor,
          2.6 + Math.random() * 0.8,
          0.25,
          1,
          0.964,
        );
      }
    } else if (shell.style === "crossette") {
      // Iconic multi-stage Crossette: 10 glowing sub-shells fly out & split mid-air!
      const branches = 10;
      for (let b = 0; b < branches; b++) {
        const phi = Math.acos(1 - 2 * ((b + 0.5) / branches));
        const theta = b * 2.399963 + Math.random() * 0.3;
        const spd = 4.6 + Math.random() * 1.1;
        subShells.push({
          x: shell.x,
          y: shell.y,
          z: shell.z,
          vx: Math.sin(phi) * Math.cos(theta) * spd,
          vy: Math.cos(phi) * spd + 0.85,
          vz: Math.sin(phi) * Math.sin(theta) * spd * 0.65,
          age: 0,
          fuse: 0.42 + Math.random() * 0.2,
          trailTimer: 0,
          colorA: (b % 2 === 0 ? colA : colB).clone(),
          colorB: colC.clone(),
        });
      }
    } else if (shell.style === "saturn") {
      // Dual counter-tilted intersecting luminous rings + shimmering planetary core
      for (let r = 0; r < 2; r++) {
        const count = 64;
        scratchEuler.set(r === 0 ? 0.52 : -0.48, 0, r === 0 ? -0.34 : 0.38);
        const radiusSpd = r === 0 ? 5.2 : 3.7;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU;
          scratchDir.set(Math.cos(a) * radiusSpd, (Math.random() - 0.5) * 0.25, Math.sin(a) * radiusSpd).applyEuler(scratchEuler);
          tmpColor.copy(r === 0 ? colA : colB).lerp(colC, i % 3 === 0 ? 0.5 : 0);
          spawnParticle(shell.x, shell.y, shell.z, scratchDir.x, scratchDir.y, scratchDir.z, tmpColor, 1.9 + Math.random() * 0.45, 0.26, 2, 0.962);
        }
      }
      for (let i = 0; i < 36; i++) {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / 36));
        const theta = i * 2.399963;
        const spd = 1.85 + Math.random() * 0.45;
        spawnParticle(shell.x, shell.y, shell.z, Math.sin(phi) * Math.cos(theta) * spd, Math.cos(phi) * spd, Math.sin(phi) * Math.sin(theta) * spd, colC, 1.45, 0.23, 0, 0.955);
      }
    } else if (shell.style === "heart") {
      // Double-layered glowing rose-gold heart facing the viewer
      const yaw = (Math.random() - 0.5) * 0.42;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (const [layerCount, scaleBase, tint] of [[86, 0.30, colA], [48, 0.19, colB]] as const) {
        for (let i = 0; i < layerCount; i++) {
          const t = (i / layerCount) * TAU;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
          const sc = scaleBase + (Math.random() - 0.5) * 0.025;
          tmpColor.copy(tint).lerp(colC, i % 4 === 0 ? 0.45 : 0);
          spawnParticle(
            shell.x, shell.y, shell.z,
            hx * sc * cy, hy * sc + 0.55, hx * sc * sy + (Math.random() - 0.5) * 0.4,
            tmpColor, 2.0 + Math.random() * 0.45, 0.28, i % 4 === 0 ? 2 : 1, 0.962,
          );
        }
      }
    } else if (shell.style === "star") {
      // Nested double 5-point celestial star burst
      for (const [count, mult, col] of [[90, 1.0, colA], [45, 0.58, colC]] as const) {
        for (let i = 0; i < count; i++) {
          const t = (i / count) * TAU;
          const seg = ((t / TAU) * 10) % 2;
          const armR = seg < 1 ? (1.0 - seg * 0.56) : (0.44 + (seg - 1) * 0.56);
          const spd = (2.2 + armR * 3.5) * mult * (0.95 + Math.random() * 0.1);
          tmpColor.copy(armR > 0.78 ? colB : col);
          spawnParticle(
            shell.x, shell.y, shell.z,
            Math.cos(t + Math.PI / 2) * spd, Math.sin(t + Math.PI / 2) * spd + 0.45, (Math.random() - 0.5) * 0.6,
            tmpColor, 1.9 + Math.random() * 0.4, 0.27, armR > 0.76 ? 2 : 0, 0.960,
          );
        }
      }
    } else if (shell.style === "spiral") {
      // 4 sweeping galaxy-spiral pinwheel arms
      const arms = 4;
      const perArm = 30;
      for (let arm = 0; arm < arms; arm++) {
        for (let j = 0; j < perArm; j++) {
          const u = j / perArm;
          const a = arm * (TAU / arms) + u * 2.55;
          const spd = 1.1 + u * 4.8;
          tmpColor.copy(colA).lerp(colB, u).lerp(colC, Math.max(0, u - 0.65) * 2);
          spawnParticle(
            shell.x, shell.y, shell.z,
            Math.cos(a) * spd, Math.sin(a) * spd + 0.35, (u - 0.5) * 1.4,
            tmpColor, 1.65 + u * 0.75, 0.25, j % 4 === 0 ? 2 : 1, 0.964,
          );
        }
      }
    } else if (shell.style === "palm") {
      // 9 sweeping silver-gold curved palm fronds with heavy ember tails
      const fronds = 9;
      for (let f = 0; f < fronds; f++) {
        const a = (f / fronds) * TAU + Math.random() * 0.25;
        const elev = 0.25 + Math.random() * 0.55;
        for (let k = 0; k < 12; k++) {
          const u = 0.42 + (k / 12) * 0.68;
          const spd = 5.4 * u;
          tmpColor.copy(colC).lerp(colA, k / 12);
          spawnParticle(
            shell.x, shell.y, shell.z,
            Math.cos(a) * Math.cos(elev) * spd + (Math.random() - 0.5) * 0.25,
            Math.sin(elev) * spd + 1.2 + (Math.random() - 0.5) * 0.25,
            Math.sin(a) * Math.cos(elev) * spd * 0.65,
            tmpColor, 2.2 + Math.random() * 0.55, 0.28, 1, 0.966,
          );
        }
      }
    } else if (shell.style === "butterfly") {
      // Symmetrical luminous butterfly wing curve
      const count = 112;
      for (let i = 0; i < count; i++) {
        const t = (i / count) * TAU;
        const r = Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.pow(Math.sin(t / 12), 5);
        const vx = Math.sin(t) * r * 1.48;
        const vy = Math.cos(t) * r * 1.48 + 0.5;
        tmpColor.copy(Math.abs(r) > 2.1 ? colB : colA).lerp(colC, i % 5 === 0 ? 0.5 : 0);
        spawnParticle(
          shell.x, shell.y, shell.z,
          vx, vy, (Math.random() - 0.5) * 0.75,
          tmpColor, 1.95 + Math.random() * 0.45, 0.26, i % 4 === 0 ? 2 : 0, 0.960,
        );
      }
    } else if (shell.style === "peony") {
      // Triple-layer chromatic Peony sphere (outer, mid, inner)
      const layers: ReadonlyArray<[number, number, THREE.Color]> = [
        [82, 5.1, colA],
        [52, 3.3, colB],
        [30, 1.7, colC],
      ];
      for (const [count, spdBase, col] of layers) {
        for (let i = 0; i < count; i++) {
          const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
          const theta = i * 2.399963 + (Math.random() - 0.5) * 0.14;
          const spd = spdBase * (0.90 + Math.random() * 0.22);
          spawnParticle(
            shell.x, shell.y, shell.z,
            Math.sin(phi) * Math.cos(theta) * spd,
            Math.cos(phi) * spd,
            Math.sin(phi) * Math.sin(theta) * spd * 0.7,
            col, 1.65 + Math.random() * 0.48, 0.25, i % 4 === 0 ? 2 : 0, 0.958,
          );
        }
      }
    } else {
      // Classic weeping golden Willow
      const count = 104;
      for (let i = 0; i < count; i++) {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
        const theta = i * 2.399963 + (Math.random() - 0.5) * 0.18;
        const speed = 3.9 + Math.random() * 2.1;
        tmpColor.copy(colA).lerp(colB, Math.random());
        spawnParticle(
          shell.x, shell.y, shell.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 0.45,
          Math.sin(phi) * Math.sin(theta) * speed * 0.65,
          tmpColor, 2.3 + Math.random() * 0.75, 0.24, 1, 0.968,
        );
      }
    }
  }

  function splitSubShell(sub: SubShell) {
    const panX = THREE.MathUtils.clamp(sub.x / 7.5, -0.8, 0.8);
    hooks?.onCrossetteSplit?.(panX);
    const count = 18;
    for (let i = 0; i < count; i++) {
      const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
      const theta = i * 2.399963;
      const spd = 2.0 + Math.random() * 0.85;
      tmpColor.copy(i % 2 === 0 ? sub.colorA : sub.colorB);
      spawnParticle(
        sub.x, sub.y, sub.z,
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd,
        Math.sin(phi) * Math.sin(theta) * spd * 0.7,
        tmpColor,
        1.15 + Math.random() * 0.35,
        0.22,
        2,
        0.954,
      );
    }
  }

  let styleCycle = 0;
  let preset: FireworkPreset = "auto";
  const allStyles: BurstStyle[] = [
    "kamuro", "crossette", "heart", "saturn", "star",
    "spiral", "palm", "peony", "butterfly", "willow",
  ];
  let autoTimer = 0.8;
  // Horizontal spread scales with the viewport so portrait screens keep bursts in frame.
  let spread = 1;

  function launch(indoors: boolean, preferredPalette?: number, sideBias?: number, forcedStyle?: BurstStyle) {
    const style: BurstStyle = forcedStyle ?? (preset === "auto" ? allStyles[styleCycle++ % allStyles.length] : preset);
    const paletteIndex = preferredPalette ?? Math.floor(Math.random() * BURST_PALETTES.length);
    const x = indoors
      ? 2.4 + Math.random() * 4.4
      : (sideBias !== undefined ? sideBias : (Math.random() < 0.5 ? -1 : 1)) * (4.4 + Math.random() * 3.2) * spread;
    const z = indoors ? (-20.5 - Math.random() * 4.5) : (-12.5 - Math.random() * 7.5);
    // Burst low enough that the full shell stays inside the frame above the rooftops.
    const targetY = indoors ? (4.6 + Math.random() * 2.4) : (5.9 + Math.random() * 1.7);
    shells.push({
      x: x * 0.88,
      y: indoors ? 1.4 : 0.4,
      z,
      vx: (x - x * 0.88) * 1.15 + (Math.random() - 0.5) * 0.4,
      vy: 9.0 + Math.random() * 2.4,
      vz: 0,
      targetY,
      age: 0,
      trailTimer: 0,
      style,
      paletteIndex,
    });
    hooks?.onLaunch?.(THREE.MathUtils.clamp(x / 7.5, -0.7, 0.7));
    points.visible = true;
  }

  function launchSalvo(indoors: boolean, preferredPalette?: number) {
    if (indoors) {
      launch(true, preferredPalette);
      return;
    }
    launch(false, preferredPalette, -1);
    launch(false, preferredPalette !== undefined ? (preferredPalette + 1) % BURST_PALETTES.length : undefined, 1);
  }

  return {
    points,
    launch,
    launchSalvo,
    setAspect(aspect: number) {
      spread = THREE.MathUtils.clamp(aspect / 1.6, 0.42, 1);
    },
    setPreset(next: FireworkPreset) {
      preset = next;
    },
    get flashEnergy() { return flashEnergy; },
    flashColor,
    update(dt: number, elapsed: number, autoShow: boolean, indoors: boolean, reducedMotion: boolean) {
      uniforms.clock.value = elapsed;
      if (reducedMotion) {
        flashEnergy = 0;
        return;
      }

      if (autoShow) {
        autoTimer -= dt;
        if (autoTimer <= 0) {
          launch(indoors);
          autoTimer = indoors ? (1.9 + Math.random() * 1.6) : (1.2 + Math.random() * 1.45);
        }
      }

      flashEnergy = Math.max(0, flashEnergy - dt * 1.65);

      for (let s = shells.length - 1; s >= 0; s--) {
        const sh = shells[s];
        sh.age += dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.z += sh.vz * dt;
        sh.vy += GRAVITY * 0.35 * dt;
        sh.trailTimer -= dt;
        if (sh.trailTimer <= 0) {
          sh.trailTimer = 0.024;
          const [colA] = BURST_PALETTES[sh.paletteIndex % BURST_PALETTES.length];
          spawnParticle(
            sh.x, sh.y, sh.z,
            (Math.random() - 0.5) * 0.32, -0.8 - Math.random() * 0.55, (Math.random() - 0.5) * 0.22,
            tmpColor.copy(colA).lerp(warmTailTint, 0.6),
            0.36 + Math.random() * 0.2,
            0.16,
            0,
            0.94,
          );
        }
        if (sh.y >= sh.targetY || sh.vy <= 1.2 || sh.age > 1.55) {
          detonate(sh);
          shells.splice(s, 1);
        }
      }

      // Advance Crossette secondary sub-shells
      for (let s = subShells.length - 1; s >= 0; s--) {
        const sub = subShells[s];
        sub.age += dt;
        sub.x += sub.vx * dt;
        sub.y += sub.vy * dt;
        sub.z += sub.vz * dt;
        sub.vy += GRAVITY * 0.65 * dt;
        sub.trailTimer -= dt;
        if (sub.trailTimer <= 0) {
          sub.trailTimer = 0.03;
          spawnParticle(sub.x, sub.y, sub.z, sub.vx * 0.1, sub.vy * 0.1, sub.vz * 0.1, sub.colorA, 0.3, 0.15, 0, 0.92);
        }
        if (sub.age >= sub.fuse) {
          splitSubShell(sub);
          subShells.splice(s, 1);
        }
      }

      if (activeCount === 0 && shells.length === 0 && subShells.length === 0) {
        points.visible = false;
        return;
      }

      const dragStep = dt * 60;
      let stillAlive = 0;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        if (!alive[i]) continue;
        const age = meta[i * 4] + dt;
        const life = meta[i * 4 + 1];
        if (age >= life) {
          alive[i] = 0;
          meta[i * 4 + 1] = 0;
          continue;
        }
        stillAlive++;
        meta[i * 4] = age;

        const d = Math.exp(logDrag[i] * dragStep);
        const kind = meta[i * 4 + 3];
        const gravScale = kind === 1 ? 0.56 : 0.78;
        velocities[i * 3] *= d;
        velocities[i * 3 + 1] = velocities[i * 3 + 1] * d + GRAVITY * gravScale * dt;
        velocities[i * 3 + 2] *= d;

        const px = positions[i * 3] + velocities[i * 3] * dt;
        const py = positions[i * 3 + 1] + velocities[i * 3 + 1] * dt;
        const pz = positions[i * 3 + 2] + velocities[i * 3 + 2] * dt;
        positions[i * 3] = px;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = pz;

        if (kind === 1 && age < life * 0.70 && Math.random() < dt * 8.5) {
          tmpColor.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
          spawnParticle(
            px, py, pz,
            velocities[i * 3] * 0.14, velocities[i * 3 + 1] * 0.14, velocities[i * 3 + 2] * 0.14,
            tmpColor, 0.32 + Math.random() * 0.2, 0.125, 0, 0.90,
          );
        }
      }

      activeCount = stillAlive;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      metaAttr.needsUpdate = true;
      points.visible = activeCount > 0 || shells.length > 0 || subShells.length > 0;
    },
  };
}
