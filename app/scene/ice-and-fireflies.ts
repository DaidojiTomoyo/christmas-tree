import * as THREE from "three";

const TAU = Math.PI * 2;

// Each spear is a six-sided quartz crystal with two cut ends. Separate vertices
// at the seams give each facet its own sharp specular reflection.
function cutCrystal() {
  const vertices: number[] = [], faceUV: number[] = [];
  const rings = [[0, .18], [.11, .80], [.67, 1], [.83, .76], [1, 0]];
  function vertex(ring: number, side: number, u: number) {
    const [y, radius] = rings[ring];
    const angle = (side / 6) * TAU;
    vertices.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    faceUV.push(u, y);
  }
  for (let face = 0; face < 6; face++) {
    for (let j = 0; j < rings.length - 1; j++) {
      if (j < rings.length - 2) {
        vertex(j, face, 0); vertex(j + 1, face, 0); vertex(j + 1, face + 1, 1);
      }
      if (j >= 0) {
        vertex(j, face, 0); vertex(j + 1, face + 1, 1); vertex(j, face + 1, 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(faceUV, 2));
  geometry.computeVertexNormals();
  return geometry;
}

export function createCrystalTree(random: () => number) {
  const transforms: THREE.Matrix4[] = [];
  const sparklePositions: number[] = [];
  const sparkleTraits: number[] = [];
  const pose = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();

  function shard(root: THREE.Vector3, tip: THREE.Vector3, width: number) {
    direction.subVectors(tip, root);
    const len = direction.length();
    if (len < 0.001) return;
    pose.position.copy(root);
    pose.scale.set(width, len, width * .86);
    pose.quaternion.setFromUnitVectors(up, direction.divideScalar(len));
    pose.rotateY(random() * TAU);
    pose.updateMatrix();
    transforms.push(pose.matrix.clone());
  }

  // Slender, firmly anchored glacial crystal core column
  shard(new THREE.Vector3(0, -.04, 0), new THREE.Vector3(0, 5.54, 0), .105);

  // Sculpted rosette pedestal of outward-flaring quartz clusters anchoring the base at y = 0
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + (random() - .5) * .22;
    const outer = i % 2 === 0;
    const rad = outer ? (.62 + random() * .26) : (.36 + random() * .16);
    const height = outer ? (.34 + random() * .24) : (.62 + random() * .28);
    const root = new THREE.Vector3(Math.cos(a) * .05, -.05, Math.sin(a) * .05);
    const tip = new THREE.Vector3(Math.cos(a) * rad, height, Math.sin(a) * rad);
    shard(root, tip, outer ? (.115 + random() * .035) : (.105 + random() * .03));
    if (outer) {
      sparklePositions.push(tip.x, tip.y, tip.z);
      sparkleTraits.push(random(), random(), .045 + random() * .035);
    }
  }
  // Low glacial collar ring fragments resting on the snow
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + .31;
    const root = new THREE.Vector3(Math.cos(a) * .22, -.02, Math.sin(a) * .22);
    const tip = new THREE.Vector3(Math.cos(a) * (.82 + random() * .20), .14 + random() * .11, Math.sin(a) * (.82 + random() * .20));
    shard(root, tip, .085 + random() * .025);
  }

  const origin = new THREE.Vector3(), tip = new THREE.Vector3(), fork = new THREE.Vector3();
  for (let tier = 0; tier < 15; tier++) {
    const t = tier / 14;
    const height = .60 + tier * .332;
    const span = 1.66 * Math.pow(Math.max(0.04, 1 - t * .94), .82);
    const count = Math.round(9.5 - 4.2 * t);
    for (let j = 0; j < count; j++) {
      const a = (j / count) * TAU + tier * 2.4 + (random() - .5) * .16;
      const r = span * (.88 + .15 * random());
      origin.set(Math.cos(a) * .025, height + .22, Math.sin(a) * .025);
      tip.set(Math.cos(a) * r, height + (random() - .4) * .14, Math.sin(a) * r);
      shard(origin, tip, (.054 + .041 * r) * (.9 + .14 * random()));
      if (random() < .62) {
        sparklePositions.push(tip.x, tip.y, tip.z);
        sparkleTraits.push(random(), random(), .036 + random() * .042);
      }
      for (let k = 0; k < 3; k++) {
        const joint = origin.clone().lerp(tip, .24 + .24 * k);
        const length = (.42 - .075 * k) * r + .045;
        for (const side of [-1, 1]) {
          const angle = a + side * (.66 + random() * .20);
          fork.set(
            joint.x + Math.cos(angle) * length,
            joint.y + length * (.36 + .22 * random()),
            joint.z + Math.sin(angle) * length,
          );
          shard(joint, fork, .025 + length * .102);
          if (k === 2 && random() < .26) {
            sparklePositions.push(fork.x, fork.y, fork.z);
            sparkleTraits.push(random(), random(), .028 + random() * .034);
          }
        }
      }
    }
  }

  // Extra swirling garland of ice-diamond micro-lights spiraling around the sculpture
  for (let i = 0; i < 150; i++) {
    const t = i / 150;
    const y = .66 + t * 4.72;
    const r = 1.66 * Math.pow(1 - t * .95, .82) + .055;
    const a = t * TAU * 5.2 + .5;
    sparklePositions.push(Math.cos(a) * r, y + .05 * Math.sin(i * 1.9), Math.sin(a) * r);
    sparkleTraits.push(random(), t, .042 + (i % 5 === 0 ? .042 : .016));
  }

  const uniforms = {
    amount: { value: 0 },
    assembled: { value: 0 },
    light: { value: 0 },
    clock: { value: 0 },
    warmAccent: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    toneMapped: false,
    vertexShader: `
      uniform float assembled, amount;
      varying vec3 vNormal, vEye, vWorld;
      varying vec2 faceUV;
      varying float level, coverage, facetSeed;
      void main() {
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        vNormal = transformedNormal;
        vec3 base = instanceMatrix[3].xyz;
        vec3 end = (instanceMatrix * vec4(position, 1.)).xyz;
        level = clamp(end.y / 5.55, 0., 1.);
        float seed = clamp(max(base.y, 0.) / 5.55, 0., 1.);
        float grow = smoothstep(.07 + .64 * seed, .32 + .64 * seed, assembled);
        if (length(base.xz) < .005) grow = smoothstep(.06, .95, assembled);
        coverage = grow * amount;
        vec3 p = mix(base, end, grow);
        vWorld = p;
        facetSeed = fract(sin(dot(base.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        faceUV = uv;
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        vEye = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float light, clock, warmAccent;
      varying vec3 vNormal, vEye, vWorld;
      varying vec2 faceUV;
      varying float level, coverage, facetSeed;
      void main() {
        float grain = fract(dot(gl_FragCoord.xy, vec2(.75487767, .56984029)));
        if (coverage < .999 && grain >= coverage) discard;
        vec3 n = normalize(vNormal), view = normalize(vEye);
        vec3 refl = reflect(-view, n);
        float ndv = max(0., dot(n, view));
        float fresnel = pow(1. - ndv, 2.35);

        // Deep glacial sapphire shadow -> translucent aqua body -> diamond tip
        // Darker glassy body so highlights carry the form instead of a milky wash.
        vec3 deepCore = vec3(.008, .040, .130);
        vec3 midIce = vec3(.060, .275, .540);
        vec3 brightTip = vec3(.56, .86, 1.0);
        float radialDepth = clamp(length(vWorld.xz) / (1.65 * pow(max(.08, 1. - level * .92), .8)), 0., 1.);
        vec3 ice = mix(deepCore, midIce, .18 + .40 * (.5 + .5 * n.y) + .30 * radialDepth);
        ice = mix(ice, brightTip, smoothstep(.52, 1., faceUV.y) * .46);

        // Rich prismatic iridescent dispersion along grazing facets
        float prismPhase = dot(refl, vec3(.6, .5, .4)) * 4.2 + facetSeed * 6.28 + clock * .42;
        vec3 prism = .5 + .5 * cos(prismPhase + vec3(0., 2.0, 4.1));
        ice += mix(vec3(.24, .62, .94), prism, .60) * fresnel * .78;

        // Narrow horizon reflection band & tight diamond specular highlights
        float band = exp(-abs(refl.y - .26) * 10.);
        ice += vec3(.16, .27, .38) * band;
        float spec1 = pow(max(0., dot(refl, normalize(vec3(.42, .68, .62)))), 46.);
        float spec2 = pow(max(0., dot(refl, normalize(vec3(-.55, .45, .58)))), 22.);
        ice += vec3(.95, .98, 1.) * spec1 * 1.35 + vec3(.38, .72, .96) * spec2 * .42;

        // Individual facets flash like cut glass as the sculpture turns.
        vec3 flashDir = normalize(vec3(cos(facetSeed * 6.2831), .55 + .35 * facetSeed, sin(facetSeed * 6.2831) * .6 + .7));
        float flash = pow(max(0., dot(refl, flashDir)), 90.) * step(.58, facetSeed);
        ice += vec3(1.0, .98, .94) * flash * 1.6;

        // Thin bright bevel ridge lines along hex crystal seams
        float seam = min(faceUV.x, 1. - faceUV.x);
        float edge = 1. - smoothstep(0., min(.09, fwidth(faceUV.x) * 1.1), seam);
        ice += edge * vec3(.36, .60, .78) * (.45 + .55 * fresnel);

        // Internal luminescence wave when lit
        float lit = smoothstep(.90 * (1. - level), .90 * (1. - level) + .09, light);
        float pulse = .5 + .5 * sin(level * 14. - clock * 2.6 + facetSeed * 3.5);
        float coreGlow = (1. - radialDepth * .72) * (1. - faceUV.y * .45);
        vec3 innerLight = mix(vec3(.28, .82, 1.0), vec3(1.0, .74, .38), warmAccent * .55);
        ice *= .54 + .46 * lit;
        ice += innerLight * lit * (.32 * coreGlow + .22 * pow(faceUV.y, 2.0) + .18 * pulse * fresnel);

        // Subtle base frost glow anchoring the pedestal to the ground
        float baseGlow = exp(-max(vWorld.y, 0.) * 2.8) * (.22 + .35 * lit);
        ice += vec3(.14, .42, .62) * baseGlow;

        gl_FragColor = vec4(ice, 1.);
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new THREE.InstancedMesh(cutCrystal(), material, transforms.length);
  mesh.name = "Cut ice boughs";
  transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.frustumCulled = false;

  // Orbiting floating diamond crystal micro-shards circling the frozen sculpture
  const orbitCount = 64;
  for (let i = 0; i < orbitCount; i++) {
    const t = i / orbitCount;
    const y = .55 + t * 4.85;
    const r = 1.92 * Math.pow(Math.max(.12, 1 - t * .84), .82) + .26 + random() * .52;
    const a = i * 2.399963;
    sparklePositions.push(Math.cos(a) * r, y, Math.sin(a) * r);
    sparkleTraits.push(random(), 2.0 + random(), .062 + random() * .055);
  }

  // Embedded diamond micro-sparkles that ignite along crystal facets & spiral garland
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute("position", new THREE.Float32BufferAttribute(sparklePositions, 3));
  spGeo.setAttribute("trait", new THREE.Float32BufferAttribute(sparkleTraits, 3));
  const spUniforms = {
    amount: { value: 0 },
    assembled: { value: 0 },
    light: { value: 0 },
    clock: { value: 0 },
    viewportHeight: { value: 800 },
    warmAccent: { value: 0 },
  };
  const spMat = new THREE.ShaderMaterial({
    uniforms: spUniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 trait;
      uniform float amount, assembled, light, clock, viewportHeight;
      varying float vAlpha, vWarm;
      void main() {
        vec3 pos = position;
        if (trait.y > 1.5) {
          float spin = clock * (.26 + .20 * trait.x);
          pos.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * pos.xz;
          pos.y += .18 * sin(clock * 1.1 + trait.x * 19.0);
        }
        float level = clamp(pos.y / 5.55, 0., 1.);
        float grow = smoothstep(.18 + .60 * level, .38 + .60 * level, assembled);
        float lit = smoothstep(.90 * (1. - level), .90 * (1. - level) + .08, light);
        float tw = pow(.5 + .5 * sin(clock * (2.4 + trait.x * 3.3) + trait.x * 62. + trait.y * 41.), 2.6);
        vAlpha = amount * grow * (.22 * tw + lit * (.40 + .82 * tw));
        vWarm = trait.x;
        vec4 eye = modelViewMatrix * vec4(pos, 1.);
        gl_Position = projectionMatrix * eye;
        float s = trait.z * (1.05 + 1.05 * tw + .50 * lit);
        gl_PointSize = clamp(s * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.6, 26.);
      }`,
    fragmentShader: `
      uniform float warmAccent;
      varying float vAlpha, vWarm;
      void main() {
        if (vAlpha < .004) discard;
        vec2 q = (gl_PointCoord - .5) * 2.;
        float r = length(q);
        if (r >= 1.) discard;
        vec2 a = abs(q);
        float crossRay = (exp(-a.x * 16.) * exp(-a.y * 3.2) + exp(-a.y * 16.) * exp(-a.x * 3.2)) * (1. - r);
        float core = exp(-r * r * 14.);
        vec3 coolTint = mix(vec3(.72, .94, 1.0), vec3(.82, .80, 1.0), vWarm * .45);
        vec3 warmTint = mix(vec3(1.0, .86, .58), vec3(.75, .94, 1.0), vWarm);
        vec3 col = mix(coolTint, warmTint, warmAccent * .55);
        gl_FragColor = vec4(col, vAlpha * (.58 * crossRay + .78 * core));
        #include <colorspace_fragment>
      }`,
  });
  const sparkles = new THREE.Points(spGeo, spMat);
  sparkles.frustumCulled = false;
  sparkles.renderOrder = 4;
  const vp = new THREE.Vector2();
  sparkles.onBeforeRender = renderer => {
    spUniforms.viewportHeight.value = renderer.getDrawingBufferSize(vp).y;
  };

  const group = new THREE.Group();
  group.name = "Crystal tree group";
  group.add(mesh, sparkles);
  group.visible = false;

  return {
    mesh: group,
    update(assembly: number, amount: number, light: number, time: number, warmAccent = 0) {
      group.visible = amount > .001 && assembly > .06;
      uniforms.assembled.value = assembly;
      uniforms.amount.value = amount;
      uniforms.light.value = light;
      uniforms.clock.value = time;
      uniforms.warmAccent.value = warmAccent;
      spUniforms.assembled.value = assembly;
      spUniforms.amount.value = amount;
      spUniforms.light.value = light;
      spUniforms.clock.value = time;
      spUniforms.warmAccent.value = warmAccent;
    },
  };
}

export function createFireflies(random: () => number) {
  const positions: number[] = [], flight: number[] = [];
  // Up to 6 beads on each flight path give bright fireflies silky tapering comet trails.
  for (let i = 0; i < 1900; i++) {
    const t = 1 - Math.sqrt(random()), tier = Math.floor(t * 13);
    const h = tier / 13, whorl = Math.round(9 - 3 * h);
    const arm = Math.floor(random() * whorl);
    const angle = ((arm + (random() - .5) * .80) / whorl) * TAU + tier * 2.4;
    const spread = .10 + .93 * Math.sqrt(random());
    const radius = 1.62 * (1 - h) ** .86 * spread;
    const y = .66 + 4.84 * h + .26 * (1. - spread) + (random() - .5) * .24;
    const phase = random() * TAU, energy = random(), hue = random();
    const tailLength = energy > .80 ? 6 : (energy > .64 ? 3 : 1);
    for (let tail = 0; tail < tailLength; tail++) {
      positions.push(radius * Math.cos(angle), y, radius * Math.sin(angle));
      flight.push(phase, energy, hue, tail);
    }
  }
  // Swirling base ring of gentle low-hovering fireflies anchoring the swarm above the ground
  for (let i = 0; i < 150; i++) {
    const a = random() * TAU;
    const r = .28 + Math.sqrt(random()) * 1.48;
    const y = .06 + random() * .44;
    const phase = random() * TAU;
    const energy = .35 + random() * .55;
    const hue = .45 + random() * .55;
    const tailLen = energy > .78 ? 3 : 1;
    for (let tail = 0; tail < tailLen; tail++) {
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      flight.push(phase, energy, hue, tail);
    }
  }
  // Drifting ambient lantern wisps escaping lazily beyond the silhouette & rising toward the stars
  for (let i = 0; i < 120; i++) {
    const h = random();
    const a = random() * TAU;
    const r = 1.75 * (1 - h * .65) + .22 + random() * 1.15;
    positions.push(Math.cos(a) * r, .35 + h * 5.2, Math.sin(a) * r);
    // Negative tail sentinel (-1) marks gentle rising wish-lantern wisps
    flight.push(random() * TAU, .48 + random() * .50, .55 + random() * .45, i < 65 ? -1 : 0);
  }
  // A narrow column of calmer motes links the final whorl to the star.
  for (let i = 0; i < 52; i++) {
    const t = random(), phase = random() * TAU;
    const r = .11 * (1. - t) * Math.sqrt(random());
    positions.push(Math.cos(phase) * r, 5.12 + .52 * t, Math.sin(phase) * r);
    flight.push(phase, .16 + .28 * random(), .6 + .4 * random(), 0);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("flight", new THREE.Float32BufferAttribute(flight, 4));
  const uniforms = {
    amount: { value: 0 },
    assembled: { value: 0 },
    light: { value: 0 },
    clock: { value: 0 },
    viewportHeight: { value: 600 },
    coolShift: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 flight;
      uniform float amount, assembled, light, clock, viewportHeight, coolShift;
      varying vec3 tint;
      varying float opacity;
      void main() {
        float h = clamp(position.y / 5.65, 0., 1.);
        float start = .04 + .54 * h + .065 * flight.z;
        float grow = smoothstep(start, start + .25, assembled);
        float phase = flight.x, vitality = flight.y, tail = flight.w;
        bool rising = tail < -.5;
        float tailVal = max(0., tail);
        float tick = clock * (.52 + vitality * .48) + phase - tailVal * .105;
        vec3 wander = vec3(sin(tick * 1.38), .82 * cos(tick * .93), cos(tick * 1.23 + phase));
        wander += .36 * vec3(cos(tick * 2.15), sin(tick * 2.36 + phase), sin(tick * 1.82));
        vec3 rest = position + wander * (.04 + .165 * vitality);
        float riseFade = 1.;
        if (rising) {
          float lift = fract(clock * (.065 + .045 * vitality) + phase / 6.28318);
          rest.y += lift * 3.1;
          rest.xz *= 1. + lift * .35;
          riseFade = sin(lift * 3.14159);
        }
        float a = phase + 9.2 * (1. - grow) + 2.2 * h;
        vec3 source = vec3(1.92 * cos(a), .08 + .15 * vitality, 1.92 * sin(a));
        vec3 p = mix(source, rest, grow);
        float pulse = .36 + .64 * pow(.5 + .5 * sin(2.45 * tick + phase), 2.);
        float lit = smoothstep(.91 * (1. - h), .91 * (1. - h) + .07, light);
        vec3 warmA = vec3(.22, .72, .12);
        vec3 warmB = vec3(1., .38, .04);
        vec3 baseTint = mix(warmA, warmB, smoothstep(.18, .76, flight.z));
        baseTint = mix(baseTint, vec3(1., .80, .28), .38 * vitality + .16 * lit);
        vec3 iceTint = mix(vec3(.24, .76, 1.0), vec3(.65, .96, .88), flight.z);
        tint = mix(baseTint, iceTint, coolShift * .85);
        opacity = amount * smoothstep(start - .035, start + .085, assembled) * (.40 + pulse * .62)
                  * (1. + lit * .68) * exp(-.56 * tailVal) * riseFade;
        float diameter = (.028 + .106 * pow(vitality, 3.6)) * (.86 + .48 * pulse + .25 * lit) * exp(-.14 * tailVal);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(diameter * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.6, 24.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float opacity;
      void main() {
        vec2 q = 2. * (gl_PointCoord - .5);
        float d = dot(q, q);
        if (d >= 1.) discard;
        float halo = exp(-4.4 * d) * (1. - d);
        float core = exp(-22. * d);
        gl_FragColor = vec4(mix(tint, vec3(1., .93, .62), core * .65), opacity * (.50 * halo + .70 * core));
        #include <colorspace_fragment>
      }`,
  });

  const points = new THREE.Points(geometry, material);
  points.name = "Firefly swarm";
  points.renderOrder = 3;
  points.frustumCulled = false;
  points.visible = false;
  const viewport = new THREE.Vector2();
  points.onBeforeRender = renderer => {
    uniforms.viewportHeight.value = renderer.getDrawingBufferSize(viewport).y;
  };
  return {
    points,
    update(assembly: number, amount: number, light: number, time: number, coolShift = 0) {
      points.visible = amount > .001 && assembly > 0;
      uniforms.assembled.value = assembly;
      uniforms.amount.value = amount;
      uniforms.light.value = light;
      uniforms.clock.value = time;
      uniforms.coolShift.value = coolShift;
    },
  };
}
