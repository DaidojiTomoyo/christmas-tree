import * as THREE from "three";

const TAU = Math.PI * 2;
const CURSOR_POOL = 280;

// Sweeping dual luminous silk starlight ribbons spiraling gracefully around the tree.
function createSpiralSilkRibbon() {
  const strands = 2;
  const segments = 150;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < strands; s++) {
    const baseIndex = positions.length / 3;
    const phaseOffset = s * Math.PI;
    const widthBase = s === 0 ? 0.13 : 0.085;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const y = 0.25 + t * 5.45;
      const radius = 1.98 * Math.pow(Math.max(0.02, 1 - t * 0.94), 0.84) + 0.14 + 0.05 * Math.sin(t * 15 + s);
      const angle = phaseOffset + t * TAU * 3.15;
      const cx = Math.cos(angle) * radius;
      const cz = Math.sin(angle) * radius;
      const halfW = widthBase * Math.sin(t * Math.PI) * (1 - 0.35 * t);
      const tilt = 0.38;
      const rx = Math.cos(angle) * halfW * tilt;
      const rz = Math.sin(angle) * halfW * tilt;

      positions.push(cx - rx, y - halfW, cz - rz);
      uvs.push(t, 0);
      positions.push(cx + rx, y + halfW, cz + rz);
      uvs.push(t, 1);

      if (i < segments) {
        const a = baseIndex + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const uniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0 },
    uColorA: { value: new THREE.Color(1.0, 0.76, 0.32) },
    uColorB: { value: new THREE.Color(0.62, 0.92, 1.0) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 16.0 - uTime * 2.1) * 0.055 * sin(uv.x * 3.14159);
        p.y += wave;
        p.xz *= 1.0 + 0.035 * cos(uv.x * 12.0 - uTime * 1.6);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float uTime, uStrength;
      uniform vec3 uColorA, uColorB;
      varying vec2 vUv;
      void main() {
        if (uStrength < .004) discard;
        float across = abs(vUv.y - 0.5) * 2.0;
        float ribbon = exp(-across * across * 5.2);
        float coreLine = exp(-across * across * 32.0);
        // Flowing silk pulses climbing continuously from ground to topper star
        float flow1 = pow(0.5 + 0.5 * sin(vUv.x * 22.0 - uTime * 2.8), 2.2);
        float flow2 = pow(0.5 + 0.5 * sin(vUv.x * 9.0 - uTime * 1.4 + 1.7), 3.0);
        float shimmer = 0.22 + 0.58 * flow1 + 0.45 * flow2;
        float endFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        // Sparkling stardust beads embedded along the silk
        float grain = fract(sin(floor(vUv.x * 180.0 - uTime * 14.0) * 91.7) * 437.5);
        float glint = step(0.92, grain) * coreLine * 1.4;
        vec3 col = mix(uColorA, uColorB, 0.35 + 0.45 * sin(vUv.x * 8.0 - uTime * 1.1));
        col += vec3(1.0, 0.96, 0.88) * (coreLine * 0.45 + glint);
        float alpha = (0.34 * ribbon + 0.45 * coreLine) * shimmer * endFade * uStrength;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "Starlight spiral silk";
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// Soft radial atmospheric bloom veil behind the tree for cinema-grade air scatter.
function createVolumetricAura() {
  const geo = new THREE.PlaneGeometry(7.2, 8.2);
  const uniforms = {
    uOpacity: { value: 0 },
    uColor: { value: new THREE.Color(1.0, 0.62, 0.24) },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 eye = modelViewMatrix * vec4(0., 3.15, 0., 1.);
        eye.xy += position.xy;
        eye.z -= 1.35;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float uOpacity, uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        if (uOpacity < .003) discard;
        vec2 p = (vUv - vec2(0.5, 0.48)) * vec2(2.15, 1.85);
        // Conical silhouette halo hugging the tree + soft top star bloom
        float coneX = p.x / mix(0.95, 0.22, clamp(vUv.y, 0., 1.));
        float dCone = length(vec2(coneX * 0.72, (vUv.y - 0.46) * 1.65));
        float treeGlow = exp(-dCone * dCone * 2.15) * (1. - smoothstep(0.65, 1.35, dCone));
        float starD = length((vUv - vec2(0.5, 0.84)) * vec2(2.8, 2.2));
        float starGlow = exp(-starD * starD * 5.2) * 0.55;
        float breath = 0.92 + 0.08 * sin(uTime * 1.4);
        float a = (treeGlow * 0.22 + starGlow * 0.24) * uOpacity * breath;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "Volumetric tree aura";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, uniforms };
}

// Expanding celebratory ground starlight shockwave + subtle ambient frost-star mandala.
function createGroundShockwave() {
  const geo = new THREE.PlaneGeometry(22, 22);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uWave: { value: 1 }, // 0..1 expanding pulse
    uAmbient: { value: 0 },
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(1.0, 0.74, 0.34) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vPos;
      void main() {
        vPos = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float uWave, uAmbient, uTime;
      uniform vec3 uColor;
      varying vec2 vPos;
      void main() {
        float r = length(vPos);
        float a = atan(vPos.y, vPos.x);
        float alpha = 0.;
        // Expanding ignition / assembly shockwave ring
        if (uWave < 0.999) {
          float front = 0.4 + uWave * 10.5;
          float width = 0.35 + uWave * 0.75;
          float ring = exp(-pow((r - front) / width, 2.0));
          float rays = 0.78 + 0.22 * sin(a * 12.0 + uTime * 2.0);
          float fade = (1. - smoothstep(0.45, 1.0, uWave)) * smoothstep(0.0, 0.08, uWave);
          alpha += ring * rays * fade * 0.78;
        }
        // Delicate rotating starlight filigree around the base when illuminated
        if (uAmbient > 0.005 && r < 3.6) {
          float ring1 = exp(-pow((r - 1.62) * 5.2, 2.0));
          float ring2 = exp(-pow((r - 2.28) * 6.5, 2.0)) * 0.55;
          float petals = pow(0.5 + 0.5 * cos(a * 8.0 - uTime * 0.38), 2.4);
          float shimmer = 0.65 + 0.35 * sin(a * 16.0 + uTime * 0.9);
          alpha += (ring1 * (0.45 + 0.55 * petals) + ring2 * shimmer) * uAmbient * 0.24;
        }
        if (alpha < 0.003) discard;
        vec3 col = mix(uColor, vec3(1.0, 0.96, 0.88), clamp(alpha * 0.7, 0., 1.));
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  mesh.name = "Ground starlight wave";
  mesh.renderOrder = 2;
  return { mesh, uniforms };
}

// Interactive 3D cursor stardust trail emitted when dragging or clicking the scene.
function createCursorStardust() {
  const positions = new Float32Array(CURSOR_POOL * 3);
  const velocities = new Float32Array(CURSOR_POOL * 3);
  const meta = new Float32Array(CURSOR_POOL * 4); // age, life, size, hueMix
  const alive = new Uint8Array(CURSOR_POOL);
  let cursor = 0;
  let activeCount = 0;

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const metaAttr = new THREE.BufferAttribute(meta, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("meta", metaAttr);

  const uniforms = {
    viewportHeight: { value: 900 },
    uColorA: { value: new THREE.Color(1.0, 0.84, 0.44) },
    uColorB: { value: new THREE.Color(0.68, 0.94, 1.0) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 meta;
      uniform float viewportHeight;
      uniform vec3 uColorA, uColorB;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float age = meta.x, life = meta.y, size = meta.z;
        if (life <= 0. || age >= life) {
          gl_Position = vec4(2., 2., 2., 1.);
          gl_PointSize = 0.;
          vAlpha = 0.;
          vColor = vec3(0.);
          return;
        }
        float t = clamp(age / life, 0., 1.);
        vAlpha = smoothstep(0., .12, t) * (1. - smoothstep(.35, 1., t));
        vColor = mix(uColorA, uColorB, meta.w);
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(size * (1.1 - .55 * t) * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.5, 22.);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < .004) discard;
        vec2 q = (gl_PointCoord - .5) * 2.;
        float r = length(q);
        if (r >= 1.) discard;
        vec2 a = abs(q);
        float star = (exp(-a.x * 14.) * exp(-a.y * 3.0) + exp(-a.y * 14.) * exp(-a.x * 3.0)) * (1. - r);
        float core = exp(-r * r * 16.);
        vec3 col = mix(vColor, vec3(1., .98, .92), core * .65);
        gl_FragColor = vec4(col, vAlpha * (.75 * core + .62 * star));
        #include <colorspace_fragment>
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.name = "Cursor stardust";
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.visible = false;
  const vp = new THREE.Vector2();
  points.onBeforeRender = renderer => {
    uniforms.viewportHeight.value = renderer.getDrawingBufferSize(vp).y;
  };

  function emit(origin: THREE.Vector3, count: number, spread = 0.25) {
    for (let k = 0; k < count; k++) {
      const i = cursor;
      cursor = (cursor + 1) % CURSOR_POOL;
      if (!alive[i]) activeCount++;
      alive[i] = 1;
      positions[i * 3] = origin.x + (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = origin.y + (Math.random() - 0.5) * spread;
      positions[i * 3 + 2] = origin.z + (Math.random() - 0.5) * spread * 0.5;
      velocities[i * 3] = (Math.random() - 0.5) * 0.7;
      velocities[i * 3 + 1] = 0.25 + Math.random() * 0.75;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
      meta[i * 4] = 0;
      meta[i * 4 + 1] = 0.7 + Math.random() * 0.75;
      meta[i * 4 + 2] = 0.065 + Math.random() * 0.085;
      meta[i * 4 + 3] = Math.random();
    }
    points.visible = true;
  }

  function update(dt: number, colorA: THREE.Color, colorB: THREE.Color) {
    uniforms.uColorA.value.copy(colorA);
    uniforms.uColorB.value.copy(colorB);
    if (activeCount === 0) return;
    let remaining = 0;
    for (let i = 0; i < CURSOR_POOL; i++) {
      if (!alive[i]) continue;
      const age = meta[i * 4] + dt;
      if (age >= meta[i * 4 + 1]) {
        alive[i] = 0;
        meta[i * 4 + 1] = 0;
        continue;
      }
      remaining++;
      meta[i * 4] = age;
      velocities[i * 3] *= 0.96;
      velocities[i * 3 + 1] = velocities[i * 3 + 1] * 0.96 - 0.22 * dt;
      velocities[i * 3 + 2] *= 0.96;
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
    }
    activeCount = remaining;
    posAttr.needsUpdate = true;
    metaAttr.needsUpdate = true;
    points.visible = activeCount > 0;
  }

  return { points, emit, update };
}

export function createMagicEffects() {
  const group = new THREE.Group();
  group.name = "Magic tree effects";

  const silk = createSpiralSilkRibbon();
  const aura = createVolumetricAura();
  const shockwave = createGroundShockwave();
  const cursorDust = createCursorStardust();

  group.add(silk.mesh, aura.mesh, shockwave.mesh, cursorDust.points);

  let waveProgress = 1;
  let ribbonBlend = 0;
  const secondaryColor = new THREE.Color(0.72, 0.94, 1.0);

  return {
    group,
    triggerShockwave() {
      waveProgress = 0;
    },
    emitCursorSparkle(worldPos: THREE.Vector3, burst = 4) {
      cursorDust.emit(worldPos, burst, burst > 6 ? 0.42 : 0.22);
    },
    update(
      dt: number,
      elapsed: number,
      assembly: number,
      lightLevel: number,
      ribbonEnabled: boolean,
      auraStrength: number,
      primaryColor: THREE.Color,
      auroraWeight: number,
      frostWeight: number,
      reducedMotion: boolean,
    ) {
      const targetRibbon = ribbonEnabled ? 1 : 0;
      ribbonBlend = reducedMotion
        ? targetRibbon
        : THREE.MathUtils.damp(ribbonBlend, targetRibbon, 5, dt);

      secondaryColor.setRGB(1.0, 0.92, 0.62);
      if (auroraWeight > 0.01) secondaryColor.lerp(new THREE.Color(0.58, 0.42, 1.0), auroraWeight);
      if (frostWeight > 0.01) secondaryColor.lerp(new THREE.Color(0.78, 0.96, 1.0), frostWeight);

      const treeReady = THREE.MathUtils.smoothstep(assembly, 0.25, 0.95);
      const ribbonIntensity = ribbonBlend * treeReady * (0.28 + 0.72 * lightLevel);
      silk.mesh.visible = ribbonIntensity > 0.005;
      silk.uniforms.uTime.value = elapsed;
      silk.uniforms.uStrength.value = ribbonIntensity;
      silk.uniforms.uColorA.value.copy(primaryColor);
      silk.uniforms.uColorB.value.copy(secondaryColor);

      const auraIntensity = auraStrength * treeReady * (0.22 + 0.85 * lightLevel);
      aura.mesh.visible = auraIntensity > 0.005;
      aura.uniforms.uTime.value = elapsed;
      aura.uniforms.uOpacity.value = auraIntensity;
      aura.uniforms.uColor.value.copy(primaryColor);

      if (waveProgress < 1) {
        waveProgress = reducedMotion ? 1 : Math.min(1, waveProgress + dt / 1.55);
      }
      const groundAmbient = treeReady * lightLevel * (0.35 + 0.65 * auraStrength);
      shockwave.mesh.visible = waveProgress < 0.999 || groundAmbient > 0.01;
      shockwave.uniforms.uWave.value = waveProgress;
      shockwave.uniforms.uAmbient.value = groundAmbient;
      shockwave.uniforms.uTime.value = elapsed;
      shockwave.uniforms.uColor.value.copy(primaryColor);

      if (!reducedMotion) {
        cursorDust.update(dt, primaryColor, secondaryColor);
      }
    },
  };
}
