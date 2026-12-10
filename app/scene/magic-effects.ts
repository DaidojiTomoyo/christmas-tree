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
    const widthBase = s === 0 ? 0.085 : 0.055;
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
    uAudio: { value: 0 },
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
      uniform float uTime, uAudio;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 16.0 - uTime * 2.1) * (0.055 + uAudio * 0.045) * sin(uv.x * 3.14159);
        p.y += wave;
        p.xz *= 1.0 + (0.035 + uAudio * 0.035) * cos(uv.x * 12.0 - uTime * 1.6);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float uTime, uStrength, uAudio;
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
        float shimmer = 0.22 + 0.58 * flow1 + 0.45 * flow2 + uAudio * 0.42;
        float endFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        // Sparkling stardust beads embedded along the silk
        float grain = fract(sin(floor(vUv.x * 180.0 - uTime * 14.0) * 91.7) * 437.5);
        float glint = step(0.92, grain) * coreLine * (1.4 + uAudio * 0.9);
        vec3 col = mix(uColorA, uColorB, 0.35 + 0.45 * sin(vUv.x * 8.0 - uTime * 1.1));
        // Keep the silk tinted by the tree lights instead of a hard white streak.
        col += vec3(1.0, 0.90, 0.72) * (coreLine * 0.18 + glint * 0.75);
        float alpha = (0.22 * ribbon + 0.26 * coreLine) * shimmer * endFade * uStrength;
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

// Twin tilted celestial astrolabe orbit rings with orbiting diamond star beads.
function createCelestialAstrolabe() {
  const group = new THREE.Group();
  group.name = "Celestial astrolabe rings";

  const uniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0 },
    uAudio: { value: 0 },
    uColorA: { value: new THREE.Color(1.0, 0.80, 0.42) },
    uColorB: { value: new THREE.Color(0.68, 0.94, 1.0) },
    viewportHeight: { value: 900 },
  };

  function makeRingBand(radius: number, halfWidth: number, colorBlend: number) {
    const segs = 128;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const a = u * TAU;
      const c = Math.cos(a), s = Math.sin(a);
      pos.push(c * (radius - halfWidth), 0, s * (radius - halfWidth));
      uv.push(u, 0);
      pos.push(c * (radius + halfWidth), 0, s * (radius + halfWidth));
      uv.push(u, 1);
      if (i < segs) {
        const b = i * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...uniforms,
        uBlend: { value: colorBlend },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime, uStrength, uAudio, uBlend;
        uniform vec3 uColorA, uColorB;
        varying vec2 vUv;
        void main() {
          if (uStrength < 0.004) discard;
          float across = abs(vUv.y - 0.5) * 2.0;
          float core = exp(-across * across * 42.0);
          float soft = exp(-across * across * 6.5);
          // Astrolabe celestial tick marks & travelling orbital highlight arcs
          float ticks = pow(0.5 + 0.5 * cos(vUv.x * 6.2831853 * 36.0), 10.0) * smoothstep(0.25, 0.72, across);
          float arc = pow(0.5 + 0.5 * sin(vUv.x * 6.2831853 * 3.0 - uTime * 0.9), 2.2);
          float shimmer = 0.24 + 0.62 * arc + 0.35 * ticks + uAudio * 0.45;
          vec3 col = mix(uColorA, uColorB, uBlend * 0.68 + 0.25 * arc);
          col += vec3(1.0, 0.92, 0.76) * (core * 0.22 + ticks * 0.2);
          float alpha = (0.30 * core + 0.10 * soft + 0.14 * ticks) * shimmer * uStrength;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    return mesh;
  }

  function makeOrbitBeads(radius: number, count: number) {
    const pos: number[] = [];
    const phase: number[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      pos.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      phase.push(i * 1.73, i % 3 === 0 ? 1.45 : 0.95);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("meta", new THREE.Float32BufferAttribute(phase, 2));

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec2 meta;
        uniform float uTime, uStrength, uAudio, viewportHeight;
        varying float vAlpha;
        void main() {
          float tw = 0.58 + 0.42 * sin(uTime * 3.2 + meta.x) + uAudio * 0.45;
          vAlpha = uStrength * tw;
          vec4 eye = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = clamp((0.125 * meta.y) * (1.0 + uAudio * 0.35) * viewportHeight * projectionMatrix[1][1] / max(1.0, -2.0 * eye.z), 2.0, 26.0);
        }`,
      fragmentShader: `
        uniform vec3 uColorA, uColorB;
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.004) discard;
          vec2 q = (gl_PointCoord - 0.5) * 2.0;
          float r = length(q);
          if (r >= 1.0) discard;
          vec2 a = abs(q);
          float crossRay = (exp(-a.x * 16.0) * exp(-a.y * 3.0) + exp(-a.y * 16.0) * exp(-a.x * 3.0)) * (1.0 - r);
          float core = exp(-r * r * 18.0);
          vec3 col = mix(uColorA, vec3(1.0, 0.98, 0.92), clamp(core * 0.72, 0.0, 1.0));
          gl_FragColor = vec4(col, vAlpha * (0.85 * core + 0.75 * crossRay));
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 5;
    const vp = new THREE.Vector2();
    pts.onBeforeRender = renderer => {
      uniforms.viewportHeight.value = renderer.getDrawingBufferSize(vp).y;
    };
    return pts;
  }

  const ringOuter = new THREE.Group();
  ringOuter.position.y = 2.48;
  ringOuter.rotation.set(0.32, 0, -0.22);
  ringOuter.add(makeRingBand(2.38, 0.075, 0.15), makeOrbitBeads(2.38, 12));

  const ringInner = new THREE.Group();
  ringInner.position.y = 3.55;
  ringInner.rotation.set(-0.26, 0, 0.28);
  ringInner.add(makeRingBand(1.66, 0.058, 0.85), makeOrbitBeads(1.66, 9));

  group.add(ringOuter, ringInner);
  return { group, ringOuter, ringInner, uniforms };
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

// Expanding celebratory ground starlight shockwave + ambient filigree + 3D audio-reactive harmonic petals.
function createGroundShockwave() {
  const geo = new THREE.PlaneGeometry(22, 22);
  geo.rotateX(-Math.PI / 2);
  // 16x1 DataTexture replaces per-pixel 16-loop uniform scan with a single hardware-interpolated lookup.
  const spectrumBytes = new Uint8Array(16);
  const spectrumTex = new THREE.DataTexture(spectrumBytes, 16, 1, THREE.RedFormat);
  spectrumTex.minFilter = THREE.LinearFilter;
  spectrumTex.magFilter = THREE.LinearFilter;
  spectrumTex.wrapS = THREE.ClampToEdgeWrapping;
  spectrumTex.wrapT = THREE.ClampToEdgeWrapping;
  spectrumTex.needsUpdate = true;

  const uniforms = {
    uWave: { value: 1 }, // 0..1 expanding pulse
    uAmbient: { value: 0 },
    uAudioPower: { value: 0 },
    uSpectrumTex: { value: spectrumTex },
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(1.0, 0.74, 0.34) },
    uColorB: { value: new THREE.Color(0.68, 0.94, 1.0) },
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
      uniform float uWave, uAmbient, uAudioPower, uTime;
      uniform sampler2D uSpectrumTex;
      uniform vec3 uColor, uColorB;
      varying vec2 vPos;

      float sampleBand(float u) {
        // 4-fold symmetric mirror across the 16 FFT bands so bass & melody bloom evenly 360 degrees
        float m = abs(fract(u * 2.0) * 2.0 - 1.0);
        return texture2D(uSpectrumTex, vec2(clamp(m, 0.0, 1.0), 0.5)).r;
      }

      void main() {
        float r = length(vPos);
        float a = atan(vPos.y, vPos.x);
        float alpha = 0.;
        float audioHighlight = 0.;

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
        if (uAmbient > 0.005 && r < 3.8) {
          float ring1 = exp(-pow((r - 1.62) * 5.2, 2.0));
          float ring2 = exp(-pow((r - 2.28) * 6.5, 2.0)) * 0.55;
          float petals = pow(0.5 + 0.5 * cos(a * 8.0 - uTime * 0.38), 2.4);
          float shimmer = 0.65 + 0.35 * sin(a * 16.0 + uTime * 0.9);
          alpha += (ring1 * (0.45 + 0.55 * petals) + ring2 * shimmer) * uAmbient * 0.24;
        }

        // Real-time 3D Audio-Reactive Harmonic Light Ring (48 graceful luminous petals)
        if (uAudioPower > 0.005 && r > 1.50 && r < 4.0) {
          float normAngle = fract((a + 3.14159265) / 6.2831853 + uTime * 0.025);
          float band = sampleBand(normAngle);
          float petalWave = pow(0.5 + 0.5 * cos(normAngle * 6.2831853 * 48.0), 2.4);
          float outerEdge = 1.84 + band * 1.24;
          float radialSpan = smoothstep(1.62, 1.88, r) * (1.0 - smoothstep(outerEdge - 0.22, outerEdge + 0.24, r));
          float tipGlow = exp(-pow((r - outerEdge) * 5.8, 2.0)) * (0.30 + 0.62 * band);
          float audioAlpha = (radialSpan * (0.28 + 0.72 * petalWave) * (0.24 + 0.80 * band) + tipGlow * 0.48) * uAudioPower * 0.39;
          alpha += audioAlpha;
          audioHighlight = clamp(audioAlpha * 2.1, 0.0, 1.0);
        }

        if (alpha < 0.003) discard;
        vec3 baseCol = mix(uColor, uColorB, audioHighlight * 0.45);
        vec3 col = mix(baseCol, vec3(1.0, 0.96, 0.88), clamp(alpha * 0.65, 0., 1.));
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  mesh.name = "Ground starlight wave";
  mesh.renderOrder = 2;
  return { mesh, uniforms, spectrumBytes, spectrumTex };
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
  const astrolabe = createCelestialAstrolabe();
  const aura = createVolumetricAura();
  const shockwave = createGroundShockwave();
  const cursorDust = createCursorStardust();

  group.add(silk.mesh, astrolabe.group, aura.mesh, shockwave.mesh, cursorDust.points);

  let waveProgress = 1;
  let ribbonBlend = 0;
  let astrolabeBlend = 0;
  const secondaryColor = new THREE.Color(0.72, 0.94, 1.0);
  const auroraSecondary = new THREE.Color(0.58, 0.42, 1.0);
  const frostSecondary = new THREE.Color(0.78, 0.96, 1.0);
  const galaxySecondary = new THREE.Color(1.0, 0.62, 0.86);

  return {
    group,
    dispose() {
      shockwave.spectrumTex.dispose();
    },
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
      astrolabeEnabled: boolean,
      auraStrength: number,
      primaryColor: THREE.Color,
      auroraWeight: number,
      frostWeight: number,
      galaxyWeight: number,
      disperseAmount: number,
      audioEnergy: number,
      audioBeat: number,
      audioBars: Float32Array | null,
      audioReactive: boolean,
      reducedMotion: boolean,
    ) {
      const targetRibbon = ribbonEnabled ? 1 : 0;
      ribbonBlend = reducedMotion
        ? targetRibbon
        : THREE.MathUtils.damp(ribbonBlend, targetRibbon, 5, dt);

      const targetAstrolabe = astrolabeEnabled ? 1 : 0;
      astrolabeBlend = reducedMotion
        ? targetAstrolabe
        : THREE.MathUtils.damp(astrolabeBlend, targetAstrolabe, 5, dt);

      secondaryColor.setRGB(1.0, 0.92, 0.62);
      if (auroraWeight > 0.01) secondaryColor.lerp(auroraSecondary, auroraWeight);
      if (frostWeight > 0.01) secondaryColor.lerp(frostSecondary, frostWeight);
      if (galaxyWeight > 0.01) secondaryColor.lerp(galaxySecondary, galaxyWeight);

      const liveAudio = audioReactive && !reducedMotion ? audioEnergy : 0;
      const liveBeat = audioReactive && !reducedMotion ? audioBeat : 0;
      const treeReady = THREE.MathUtils.smoothstep(assembly, 0.25, 0.95);

      // Light trails belong to the lit tree: barely there in the dark, softly present once lit.
      const ribbonIntensity = ribbonBlend * treeReady * (0.08 + 0.62 * lightLevel) * (1 - disperseAmount * 0.45);
      silk.mesh.visible = ribbonIntensity > 0.005;
      silk.uniforms.uTime.value = elapsed;
      silk.uniforms.uStrength.value = ribbonIntensity;
      silk.uniforms.uAudio.value = liveBeat;
      silk.uniforms.uColorA.value.copy(primaryColor);
      silk.uniforms.uColorB.value.copy(secondaryColor);
      silk.mesh.scale.setScalar(1 + disperseAmount * 0.45);

      const astrolabeIntensity = astrolabeBlend * treeReady * (0.06 + 0.6 * lightLevel);
      astrolabe.group.visible = astrolabeIntensity > 0.005;
      if (astrolabe.group.visible) {
        astrolabe.uniforms.uTime.value = elapsed;
        astrolabe.uniforms.uStrength.value = astrolabeIntensity;
        astrolabe.uniforms.uAudio.value = liveBeat;
        astrolabe.uniforms.uColorA.value.copy(primaryColor);
        astrolabe.uniforms.uColorB.value.copy(secondaryColor);
        const expand = 1 + disperseAmount * 0.72;
        astrolabe.ringOuter.scale.setScalar((1 + liveBeat * 0.042) * expand);
        astrolabe.ringInner.scale.setScalar((1 + liveAudio * 0.055) * expand);
        if (!reducedMotion) {
          astrolabe.ringOuter.rotation.y = elapsed * 0.22;
          astrolabe.ringInner.rotation.y = -elapsed * 0.31;
        }
      }

      const auraIntensity = auraStrength * treeReady * (0.22 + 0.85 * lightLevel) * (1 + liveBeat * 0.22);
      aura.mesh.visible = auraIntensity > 0.005;
      aura.uniforms.uTime.value = elapsed;
      aura.uniforms.uOpacity.value = auraIntensity;
      aura.uniforms.uColor.value.copy(primaryColor);

      if (waveProgress < 1) {
        waveProgress = reducedMotion ? 1 : Math.min(1, waveProgress + dt / 1.55);
      }
      const groundAmbient = treeReady * lightLevel * (0.35 + 0.65 * auraStrength);
      const audioPower = audioReactive && !reducedMotion && audioBars ? Math.min(1, liveAudio * 1.45 + liveBeat * 0.35) * treeReady : 0;
      if (audioBars && audioPower > 0.004) {
        for (let i = 0; i < 16; i++) {
          shockwave.spectrumBytes[i] = Math.min(255, Math.max(0, Math.round(audioBars[i] * 255)));
        }
        shockwave.spectrumTex.needsUpdate = true;
      }
      shockwave.mesh.visible = waveProgress < 0.999 || groundAmbient > 0.01 || audioPower > 0.008;
      shockwave.uniforms.uWave.value = waveProgress;
      shockwave.uniforms.uAmbient.value = groundAmbient;
      shockwave.uniforms.uAudioPower.value = audioPower;
      shockwave.uniforms.uTime.value = elapsed;
      shockwave.uniforms.uColor.value.copy(primaryColor);
      shockwave.uniforms.uColorB.value.copy(secondaryColor);

      if (!reducedMotion) {
        cursorDust.update(dt, primaryColor, secondaryColor);
      }
    },
  };
}
