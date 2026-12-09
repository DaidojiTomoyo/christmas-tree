import * as THREE from "three";

const MAX_PARTICLES = 1800;
const GRAVITY = -2.35;

type BurstStyle = "willow" | "chrysanthemum" | "ring" | "cascade";

const BURST_PALETTES: ReadonlyArray<[THREE.Color, THREE.Color]> = [
  [new THREE.Color(1.0, 0.78, 0.30), new THREE.Color(1.0, 0.42, 0.14)], // champagne & amber willow
  [new THREE.Color(1.0, 0.28, 0.42), new THREE.Color(1.0, 0.80, 0.38)], // ruby & gold chrysanthemum
  [new THREE.Color(0.32, 0.96, 0.82), new THREE.Color(0.56, 0.48, 1.0)], // aurora mint & violet
  [new THREE.Color(0.52, 0.84, 1.0), new THREE.Color(0.95, 0.98, 1.0)], // diamond frost blue
  [new THREE.Color(1.0, 0.56, 0.74), new THREE.Color(1.0, 0.86, 0.52)], // rose pearl & gold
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

// Pre-allocated 3D fireworks engine with ascending rockets, 4 burst geometries,
// secondary crackle strobe, and a live sky-flash energy readout.
export function createFireworks() {
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const velocities = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  // meta: [age, life, size, flags (bit-packed: 0 normal, 1 willow trail, 2 strobe crackle, 3 rocket core)]
  const meta = new Float32Array(MAX_PARTICLES * 4);
  const drag = new Float32Array(MAX_PARTICLES);
  const alive = new Uint8Array(MAX_PARTICLES);

  let cursor = 0;
  let activeCount = 0;
  const shells: Shell[] = [];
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
          // Crackle strobe sparks blink brightly near the end of their arc
          float strobe = step(.52, fract(sin(dot(position.xy, vec2(12.9, 78.2)) + clock * 14.) * 437.5));
          fade *= .35 + 1.15 * strobe * smoothstep(.25, .85, t);
        }
        vColor = mix(vec3(1., .98, .92), color, smoothstep(0., .24, t));
        vAlpha = fade;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        float shrink = mix(1.18, .42, t);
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
    drag[i] = airDrag;
  }

  const tmpColor = new THREE.Color();
  function detonate(shell: Shell) {
    const [colA, colB] = BURST_PALETTES[shell.paletteIndex % BURST_PALETTES.length];
    flashEnergy = Math.min(1.0, flashEnergy + 0.85);
    flashColor.copy(colA);

    // Central bright flash core burst
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2;
      const e = (Math.random() - 0.5) * Math.PI;
      const spd = 0.6 + Math.random() * 1.4;
      spawnParticle(
        shell.x, shell.y, shell.z,
        Math.cos(a) * Math.cos(e) * spd,
        Math.sin(e) * spd,
        Math.sin(a) * Math.cos(e) * spd,
        tmpColor.copy(colA).lerp(new THREE.Color(1, 1, 1), 0.55),
        0.55 + Math.random() * 0.35,
        0.46,
        3,
        0.92,
      );
    }

    if (shell.style === "willow") {
      const count = 95;
      for (let i = 0; i < count; i++) {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
        const theta = i * 2.399963 + (Math.random() - 0.5) * 0.18;
        const speed = 3.8 + Math.random() * 2.1;
        const vx = Math.sin(phi) * Math.cos(theta) * speed;
        const vy = Math.cos(phi) * speed + 0.4;
        const vz = Math.sin(phi) * Math.sin(theta) * speed * 0.65;
        tmpColor.copy(colA).lerp(colB, Math.random());
        spawnParticle(shell.x, shell.y, shell.z, vx, vy, vz, tmpColor, 2.25 + Math.random() * 0.75, 0.24, 1, 0.968);
      }
    } else if (shell.style === "ring") {
      const count = 78;
      const tiltX = (Math.random() - 0.5) * 0.85;
      const tiltZ = (Math.random() - 0.5) * 0.65;
      const rot = new THREE.Euler(tiltX, 0, tiltZ);
      const dir = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const speed = 4.6 + (Math.random() - 0.5) * 0.45;
        dir.set(Math.cos(a) * speed, (Math.random() - 0.5) * 0.35, Math.sin(a) * speed).applyEuler(rot);
        tmpColor.copy(i % 2 === 0 ? colA : colB);
        spawnParticle(shell.x, shell.y, shell.z, dir.x, dir.y, dir.z, tmpColor, 1.8 + Math.random() * 0.45, 0.27, 2, 0.962);
      }
      // Inner core sphere
      for (let i = 0; i < 32; i++) {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / 32));
        const theta = i * 2.399963;
        const spd = 2.0 + Math.random() * 0.5;
        spawnParticle(
          shell.x, shell.y, shell.z,
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd,
          Math.sin(phi) * Math.sin(theta) * spd,
          colB,
          1.35 + Math.random() * 0.35,
          0.22,
          0,
          0.955,
        );
      }
    } else if (shell.style === "cascade") {
      const count = 88;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spread = 1.2 + Math.random() * 4.2;
        const up = 1.4 + Math.random() * 3.6;
        tmpColor.copy(colA).lerp(colB, Math.random());
        spawnParticle(
          shell.x, shell.y, shell.z,
          Math.cos(a) * spread,
          up,
          Math.sin(a) * spread * 0.6,
          tmpColor,
          2.1 + Math.random() * 0.8,
          0.25,
          i % 3 === 0 ? 2 : 1,
          0.972,
        );
      }
    } else {
      // Double-layered Chrysanthemum with crackling outer ring
      const outer = 88;
      for (let i = 0; i < outer; i++) {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / outer));
        const theta = i * 2.399963 + (Math.random() - 0.5) * 0.14;
        const speed = 4.4 + Math.random() * 1.1;
        tmpColor.copy(colA).lerp(colB, Math.random() * 0.35);
        spawnParticle(
          shell.x, shell.y, shell.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed * 0.7,
          tmpColor,
          1.75 + Math.random() * 0.5,
          0.26,
          i % 4 === 0 ? 2 : 0,
          0.960,
        );
      }
      const inner = 42;
      for (let i = 0; i < inner; i++) {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / inner));
        const theta = i * 2.399963;
        const speed = 2.3 + Math.random() * 0.6;
        spawnParticle(
          shell.x, shell.y, shell.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed * 0.7,
          colB,
          1.45 + Math.random() * 0.4,
          0.23,
          2,
          0.955,
        );
      }
    }
  }

  let styleCycle = 0;
  const styles: BurstStyle[] = ["willow", "chrysanthemum", "ring", "cascade"];
  let autoTimer = 0.8;

  function launch(indoors: boolean, preferredPalette?: number, sideBias?: number) {
    const style = styles[styleCycle++ % styles.length];
    const paletteIndex = preferredPalette ?? Math.floor(Math.random() * BURST_PALETTES.length);
    // Keep fireworks visible outside the French window (x: 2.2..6.8, z: -20..-25) when indoors!
    const x = indoors
      ? 2.4 + Math.random() * 4.4
      : (sideBias !== undefined ? sideBias : (Math.random() < 0.5 ? -1 : 1)) * (2.6 + Math.random() * 4.8);
    const z = indoors ? (-20.5 - Math.random() * 4.5) : (-12.5 - Math.random() * 7.5);
    const targetY = indoors ? (4.6 + Math.random() * 2.4) : (6.6 + Math.random() * 2.8);
    shells.push({
      x: x * 0.88,
      y: indoors ? 1.4 : 0.4,
      z,
      vx: (x - x * 0.88) * 1.15 + (Math.random() - 0.5) * 0.4,
      vy: 8.8 + Math.random() * 2.4,
      vz: 0,
      targetY,
      age: 0,
      trailTimer: 0,
      style,
      paletteIndex,
    });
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
          autoTimer = indoors ? (1.9 + Math.random() * 1.6) : (1.25 + Math.random() * 1.45);
        }
      }

      flashEnergy = Math.max(0, flashEnergy - dt * 1.65);

      // Advance ascending shells and emit glittering rocket tails
      for (let s = shells.length - 1; s >= 0; s--) {
        const sh = shells[s];
        sh.age += dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.z += sh.vz * dt;
        sh.vy += GRAVITY * 0.35 * dt;
        sh.trailTimer -= dt;
        if (sh.trailTimer <= 0) {
          sh.trailTimer = 0.022;
          const [colA] = BURST_PALETTES[sh.paletteIndex % BURST_PALETTES.length];
          spawnParticle(
            sh.x, sh.y, sh.z,
            (Math.random() - 0.5) * 0.35, -0.8 - Math.random() * 0.6, (Math.random() - 0.5) * 0.25,
            tmpColor.copy(colA).lerp(new THREE.Color(1, 0.9, 0.6), 0.6),
            0.38 + Math.random() * 0.22,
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

      if (activeCount === 0 && shells.length === 0) {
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

        const d = Math.pow(drag[i], dragStep);
        const kind = meta[i * 4 + 3];
        const gravScale = kind === 1 ? 0.58 : 0.78;
        velocities[i * 3] *= d;
        velocities[i * 3 + 1] = velocities[i * 3 + 1] * d + GRAVITY * gravScale * dt;
        velocities[i * 3 + 2] *= d;

        const px = positions[i * 3] + velocities[i * 3] * dt;
        const py = positions[i * 3 + 1] + velocities[i * 3 + 1] * dt;
        const pz = positions[i * 3 + 2] + velocities[i * 3 + 2] * dt;
        positions[i * 3] = px;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = pz;

        // Willow trails shed silky lingering secondary ember tails as they fall
        if (kind === 1 && age < life * 0.72 && Math.random() < dt * 9.5) {
          tmpColor.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
          spawnParticle(
            px, py, pz,
            velocities[i * 3] * 0.14, velocities[i * 3 + 1] * 0.14, velocities[i * 3 + 2] * 0.14,
            tmpColor,
            0.34 + Math.random() * 0.22,
            0.13,
            0,
            0.90,
          );
        }
      }

      activeCount = stillAlive;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      metaAttr.needsUpdate = true;
      points.visible = activeCount > 0 || shells.length > 0;
    },
  };
}
