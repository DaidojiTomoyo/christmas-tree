import * as THREE from "three";

const TAU = Math.PI * 2;
const MAX_LANTERNS = 14;
const TRAIL_POOL = 420;

type ActiveLantern = {
  mesh: THREE.Group;
  bodyMat: THREE.ShaderMaterial;
  haloMat: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  apexTriggered: boolean;
  startAngle: number;
  driftX: number;
  driftZ: number;
  driftHeight: number;
  bobPhase: number;
  trailAccum: number;
  colorA: THREE.Color;
  colorB: THREE.Color;
};

const WISH_PALETTES: ReadonlyArray<[THREE.Color, THREE.Color]> = [
  [new THREE.Color(1.0, 0.78, 0.34), new THREE.Color(1.0, 0.44, 0.16)], // warm amber lantern
  [new THREE.Color(1.0, 0.62, 0.78), new THREE.Color(1.0, 0.86, 0.56)], // rose-gold pearl
  [new THREE.Color(0.56, 0.94, 1.0), new THREE.Color(0.45, 0.72, 1.0)], // ice starlight
  [new THREE.Color(0.48, 1.0, 0.82), new THREE.Color(0.84, 0.68, 1.0)], // aurora wish
];

function createLanternGeometry() {
  // Traditional gracefully tapered paper sky lantern silhouette
  const profile = [
    new THREE.Vector2(0.0, -0.14),
    new THREE.Vector2(0.068, -0.14),
    new THREE.Vector2(0.095, -0.07),
    new THREE.Vector2(0.118, 0.03),
    new THREE.Vector2(0.112, 0.11),
    new THREE.Vector2(0.082, 0.17),
    new THREE.Vector2(0.0, 0.185),
  ];
  return new THREE.LatheGeometry(profile, 18);
}

export function createWishLanterns(onApex?: (pos: THREE.Vector3) => void) {
  const group = new THREE.Group();
  group.name = "Wishing sky lanterns";

  const lanternGeo = createLanternGeometry();
  const rimGeo = new THREE.TorusGeometry(0.068, 0.008, 6, 18);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xf7d288 });
  const haloGeo = new THREE.PlaneGeometry(0.95, 0.95);

  const lanterns: ActiveLantern[] = [];
  for (let i = 0; i < MAX_LANTERNS; i++) {
    const holder = new THREE.Group();
    holder.visible = false;

    const bodyMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uColorA: { value: new THREE.Color(1.0, 0.78, 0.34) },
        uColorB: { value: new THREE.Color(1.0, 0.44, 0.16) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uOpacity;
        uniform vec3 uColorA, uColorB;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float flicker = 0.90 + 0.10 * sin(uTime * 7.5 + vUv.y * 4.0);
          // Warm glowing candle heart near the base of the lantern
          float flame = exp(-pow((vUv.y - 0.28) * 3.1, 2.0));
          float fresnel = pow(1.0 - max(0.0, abs(dot(normalize(vNormal), normalize(vViewDir)))), 2.1);
          vec3 col = mix(uColorB, uColorA, 0.35 + 0.65 * flame);
          col = mix(col, vec3(1.0, 0.98, 0.90), flame * 0.68);
          col += uColorA * fresnel * 0.45;
          float alpha = (0.78 + 0.22 * flame) * uOpacity * flicker;
          gl_FragColor = vec4(col * (0.95 + 0.35 * flame), alpha);
          #include <colorspace_fragment>
        }`,
    });

    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 1 },
        uColor: { value: new THREE.Color(1.0, 0.74, 0.32) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = (uv - 0.5) * 2.0;
          vec4 eye = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          eye.xy += position.xy;
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float r2 = dot(vUv, vUv);
          if (r2 >= 1.0) discard;
          float glow = exp(-r2 * 4.6) * (1.0 - smoothstep(0.55, 1.0, r2));
          gl_FragColor = vec4(uColor, glow * 0.58 * uOpacity);
          #include <colorspace_fragment>
        }`,
    });

    const body = new THREE.Mesh(lanternGeo, bodyMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -0.14;
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.renderOrder = 5;
    holder.add(body, rim, halo);
    group.add(holder);

    lanterns.push({
      mesh: holder,
      bodyMat,
      haloMat,
      active: false,
      age: 0,
      maxAge: 42,
      apexTriggered: false,
      startAngle: 0,
      driftX: 0,
      driftZ: -6,
      driftHeight: 7.4,
      bobPhase: i * 1.37,
      trailAccum: 0,
      colorA: new THREE.Color(1.0, 0.78, 0.34),
      colorB: new THREE.Color(1.0, 0.44, 0.16),
    });
  }

  // Shared stardust particle tail shed by every ascending wishing lantern
  const tPos = new Float32Array(TRAIL_POOL * 3);
  const tVel = new Float32Array(TRAIL_POOL * 3);
  const tCol = new Float32Array(TRAIL_POOL * 3);
  const tMeta = new Float32Array(TRAIL_POOL * 3); // age, life, size
  const tAlive = new Uint8Array(TRAIL_POOL);
  let trailCursor = 0;
  let trailActive = 0;

  const trailGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(tPos, 3);
  const colAttr = new THREE.BufferAttribute(tCol, 3);
  const metaAttr = new THREE.BufferAttribute(tMeta, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);
  trailGeo.setAttribute("position", posAttr);
  trailGeo.setAttribute("color", colAttr);
  trailGeo.setAttribute("meta", metaAttr);

  const trailUniforms = { viewportHeight: { value: 900 } };
  const trailMat = new THREE.ShaderMaterial({
    uniforms: trailUniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 color;
      attribute vec3 meta;
      uniform float viewportHeight;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float age = meta.x, life = meta.y, size = meta.z;
        if (life <= 0.0 || age >= life) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vColor = vec3(0.0);
          return;
        }
        float t = clamp(age / life, 0.0, 1.0);
        vAlpha = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.32, 1.0, t));
        vColor = color;
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(size * (1.0 - 0.45 * t) * viewportHeight * projectionMatrix[1][1] / max(1.0, -2.0 * eye.z), 1.4, 16.0);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 >= 1.0) discard;
        float core = exp(-r2 * 15.0);
        float halo = exp(-r2 * 4.0) * (1.0 - r2);
        vec3 col = mix(vColor, vec3(1.0, 0.98, 0.92), core * 0.65);
        gl_FragColor = vec4(col, vAlpha * (0.8 * core + 0.42 * halo));
        #include <colorspace_fragment>
      }`,
  });

  const trailPoints = new THREE.Points(trailGeo, trailMat);
  trailPoints.name = "Wish lantern stardust";
  trailPoints.frustumCulled = false;
  trailPoints.renderOrder = 6;
  trailPoints.visible = false;
  const vp = new THREE.Vector2();
  trailPoints.onBeforeRender = renderer => {
    trailUniforms.viewportHeight.value = renderer.getDrawingBufferSize(vp).y;
  };
  group.add(trailPoints);

  function spawnTrail(pos: THREE.Vector3, color: THREE.Color, count = 1, spread = 0.09) {
    for (let k = 0; k < count; k++) {
      const i = trailCursor;
      trailCursor = (trailCursor + 1) % TRAIL_POOL;
      if (!tAlive[i]) trailActive++;
      tAlive[i] = 1;
      tPos[i * 3] = pos.x + (Math.random() - 0.5) * spread;
      tPos[i * 3 + 1] = pos.y - 0.1 + (Math.random() - 0.5) * spread;
      tPos[i * 3 + 2] = pos.z + (Math.random() - 0.5) * spread;
      tVel[i * 3] = (Math.random() - 0.5) * 0.25;
      tVel[i * 3 + 1] = -0.18 + Math.random() * 0.14;
      tVel[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
      tCol[i * 3] = color.r;
      tCol[i * 3 + 1] = color.g;
      tCol[i * 3 + 2] = color.b;
      tMeta[i * 3] = 0;
      tMeta[i * 3 + 1] = 0.85 + Math.random() * 0.7;
      tMeta[i * 3 + 2] = 0.055 + Math.random() * 0.05;
    }
    trailPoints.visible = true;
  }

  let nextSlot = 0;
  let colorCycle = 0;
  const tmpPos = new THREE.Vector3();

  function launch(preferredPalette = 0) {
    // Pick an idle slot, or recycle the oldest lantern
    let slot = lanterns.find(l => !l.active);
    if (!slot) {
      slot = lanterns[nextSlot % MAX_LANTERNS];
      nextSlot++;
    }
    const [colA, colB] = WISH_PALETTES[(preferredPalette + colorCycle++) % WISH_PALETTES.length];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 44 + Math.random() * 14;
    slot.apexTriggered = false;
    slot.startAngle = Math.random() * TAU;
    const side = Math.random() < 0.5 ? -1 : 1;
    slot.driftX = side * (1.8 + Math.random() * 3.4);
    slot.driftZ = -2.2 - Math.random() * 5.8;
    slot.driftHeight = 6.3 + Math.random() * 2.5;
    slot.trailAccum = 0;
    slot.colorA.copy(colA);
    slot.colorB.copy(colB);
    slot.bodyMat.uniforms.uColorA.value.copy(colA);
    slot.bodyMat.uniforms.uColorB.value.copy(colB);
    slot.haloMat.uniforms.uColor.value.copy(colA);
    slot.mesh.visible = true;
  }

  return {
    group,
    launch,
    update(dt: number, elapsed: number, reducedMotion: boolean) {
      for (const l of lanterns) {
        if (!l.active) continue;
        l.age += reducedMotion ? dt * 0.5 : dt;
        if (l.age >= l.maxAge) {
          l.active = false;
          l.mesh.visible = false;
          continue;
        }

        const spiralDuration = 3.5;
        let x = 0;
        let y = 0;
        let z = 0;

        if (l.age <= spiralDuration) {
          // Graceful spiral ascent hugging the silhouette of the Christmas tree
          const u = l.age / spiralDuration;
          const easeU = u * u * (3 - 2 * u);
          const radius = THREE.MathUtils.lerp(2.05, 0.42, easeU) + 0.14 * Math.sin(u * Math.PI);
          const angle = l.startAngle + easeU * TAU * 1.45;
          x = Math.cos(angle) * radius;
          z = Math.sin(angle) * radius;
          y = THREE.MathUtils.lerp(0.42, 5.95, easeU);
          l.mesh.scale.setScalar(THREE.MathUtils.lerp(0.76, 1.06, Math.sin(u * Math.PI * 0.6)));
        } else {
          // Celebratory apex burst once upon reaching the topper star
          if (!l.apexTriggered) {
            l.apexTriggered = true;
            tmpPos.copy(l.mesh.position);
            spawnTrail(tmpPos, l.colorA, 22, 0.36);
            onApex?.(tmpPos);
          }
          // Gentle skyward drift into a luminous floating lantern constellation
          const after = l.age - spiralDuration;
          const driftT = 1 - Math.exp(-after * 0.24);
          const apexAngle = l.startAngle + TAU * 1.45;
          const ax = Math.cos(apexAngle) * 0.42;
          const az = Math.sin(apexAngle) * 0.42;
          x = THREE.MathUtils.lerp(ax, l.driftX, driftT) + Math.sin(elapsed * 0.62 + l.bobPhase) * 0.26;
          z = THREE.MathUtils.lerp(az, l.driftZ, driftT) + Math.cos(elapsed * 0.54 + l.bobPhase) * 0.22;
          y = THREE.MathUtils.lerp(5.95, l.driftHeight, driftT) + Math.sin(elapsed * 0.85 + l.bobPhase) * 0.18 + after * 0.032;
          l.mesh.scale.setScalar(THREE.MathUtils.lerp(1.04, 0.82, driftT));
        }

        l.mesh.position.set(x, y, z);
        l.mesh.rotation.z = Math.sin(elapsed * 1.3 + l.bobPhase) * 0.08;
        l.mesh.rotation.x = Math.cos(elapsed * 1.1 + l.bobPhase) * 0.06;

        const fadeIn = THREE.MathUtils.smoothstep(l.age, 0, 0.38);
        const fadeOut = 1 - THREE.MathUtils.smoothstep(l.age, l.maxAge - 4.0, l.maxAge);
        const opacity = fadeIn * fadeOut;
        l.bodyMat.uniforms.uTime.value = elapsed + l.bobPhase;
        l.bodyMat.uniforms.uOpacity.value = opacity;
        l.haloMat.uniforms.uOpacity.value = opacity;

        // Shed sparkling trail while climbing and softly while drifting
        if (!reducedMotion) {
          l.trailAccum += dt;
          const interval = l.age <= spiralDuration ? 0.032 : 0.28;
          if (l.trailAccum >= interval) {
            l.trailAccum = 0;
            spawnTrail(l.mesh.position, l.colorA, l.age <= spiralDuration ? 2 : 1, 0.08);
          }
        }
      }

      if (trailActive === 0) return;
      let remaining = 0;
      for (let i = 0; i < TRAIL_POOL; i++) {
        if (!tAlive[i]) continue;
        const age = tMeta[i * 3] + dt;
        if (age >= tMeta[i * 3 + 1]) {
          tAlive[i] = 0;
          tMeta[i * 3 + 1] = 0;
          continue;
        }
        remaining++;
        tMeta[i * 3] = age;
        tPos[i * 3] += tVel[i * 3] * dt;
        tPos[i * 3 + 1] += tVel[i * 3 + 1] * dt;
        tPos[i * 3 + 2] += tVel[i * 3 + 2] * dt;
      }
      trailActive = remaining;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      metaAttr.needsUpdate = true;
      trailPoints.visible = trailActive > 0;
    },
  };
}
