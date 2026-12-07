import * as THREE from "three";

const TAU = Math.PI * 2;

// Each spear is a six-sided quartz crystal with two cut ends. Separate vertices
// at the seams give each facet its own reflection.
function cutCrystal() {
  const vertices: number[] = [], faceUV: number[] = [];
  const rings = [[0, 0], [.11, .76], [.67, 1], [.81, .79], [1, 0]];
  function vertex(ring: number, side: number, u: number) {
    const [y, radius] = rings[ring];
    const angle = side / 6 * TAU;
    vertices.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    faceUV.push(u, y);
  }
  for (let face = 0; face < 6; face++) {
    for (let j = 0; j < rings.length - 1; j++) {
      if (j < rings.length - 2) {
        vertex(j, face, 0); vertex(j + 1, face, 0); vertex(j + 1, face + 1, 1);
      }
      if (j > 0) {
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
  const pose = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();
  function shard(root: THREE.Vector3, tip: THREE.Vector3, width: number) {
    direction.subVectors(tip, root);
    pose.position.copy(root);
    pose.scale.set(width, direction.length(), width * .82);
    pose.quaternion.setFromUnitVectors(up, direction.normalize());
    pose.rotateY(random() * TAU);
    pose.updateMatrix();
    transforms.push(pose.matrix.clone());
  }
  shard(new THREE.Vector3(0, .03, 0), new THREE.Vector3(0, 5.53, 0), .12);
  const origin = new THREE.Vector3(), tip = new THREE.Vector3(), fork = new THREE.Vector3();
  for (let tier = 0; tier < 14; tier++) {
    const t = tier / 14, height = .63 + tier * .35;
    const span = 1.65 * (1 - t) ** .83;
    const count = Math.round(9 - 4 * t);
    for (let j = 0; j < count; j++) {
      const a = j / count * TAU + tier * 2.4 + (random() - .5) * .16;
      const r = span * (.89 + .14 * random());
      origin.set(Math.cos(a) * .025, height + .20, Math.sin(a) * .025);
      tip.set(Math.cos(a) * r, height + (random() - .4) * .14, Math.sin(a) * r);
      shard(origin, tip, (.055 + .042 * r) * (.9 + .14 * random()));
      for (let k = 0; k < 3; k++) {
        const joint = origin.clone().lerp(tip, .25 + .235 * k);
        const length = (.42 - .075 * k) * r + .045;
        for (const side of [-1, 1]) {
          const angle = a + side * (.67 + random() * .20);
          fork.set(joint.x + Math.cos(angle) * length, joint.y + length * (.35 + .22 * random()),
            joint.z + Math.sin(angle) * length);
          shard(joint, fork, .026 + length * .105);
        }
      }
    }
  }
  const uniforms = { amount: { value: 0 }, assembled: { value: 0 }, light: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, toneMapped: false,
    vertexShader: `
      uniform float assembled, amount;
      varying vec3 vNormal, vEye;
      varying vec2 faceUV;
      varying float level, coverage;
      void main() {
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        vNormal = transformedNormal;
        vec3 base = instanceMatrix[3].xyz;
        vec3 end = (instanceMatrix * vec4(position,1.)).xyz;
        level = clamp(end.y / 5.55, 0., 1.);
        float seed = clamp(base.y / 5.55, 0., 1.);
        float grow = smoothstep(.075 + .64 * seed, .34 + .64 * seed, assembled);
        if (length(base.xz) < .001) grow = smoothstep(.075, .96, assembled);
        coverage = grow * amount;
        vec3 p = mix(base, end, grow);
        faceUV = uv;
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        vEye = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float light;
      varying vec3 vNormal, vEye;
      varying vec2 faceUV;
      varying float level, coverage;
      void main() {
        float grain = fract(dot(gl_FragCoord.xy, vec2(.75487767,.56984029)));
        if (coverage < .999 && grain >= coverage) discard;
        vec3 n = normalize(vNormal), view = normalize(vEye);
        vec3 reflection = reflect(-view,n);
        float grazing = pow(1. - max(0.,dot(n,view)),2.5);
        float band = exp(-abs(reflection.y - .28) * 3.7);
        vec3 ice = mix(vec3(.025,.12,.23), vec3(.40,.68,.90), .5 + .5 * n.y);
        ice += vec3(.22,.25,.30) * band + vec3(.24,.34,.40) * grazing;
        ice += vec3(.49,.58,.60) * pow(max(0.,dot(reflection, normalize(vec3(.40,.65,.64)))), 13.);
        float seam = min(faceUV.x, 1. - faceUV.x);
        float edge = 1. - smoothstep(0., min(.12, fwidth(faceUV.x) * .9), seam);
        ice += edge * vec3(.13,.20,.22);
        float lit = smoothstep(.90 * (1. - level), .90 * (1. - level) + .09, light);
        ice *= .64 + .40 * lit;
        ice += vec3(.06,.14,.19) * lit * pow(faceUV.y, 3.);
        gl_FragColor = vec4(ice,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(cutCrystal(), material, transforms.length);
  mesh.name = "Cut ice boughs";
  transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    update(assembly: number, amount: number, light: number) {
      mesh.visible = amount > .001 && assembly > .075;
      uniforms.assembled.value = assembly;
      uniforms.amount.value = amount;
      uniforms.light.value = light;
    },
  };
}

export function createFireflies(random: () => number) {
  const positions: number[] = [], flight: number[] = [];
  // Four beads on each flight path give the brightest flies a very short tail.
  // Each whorl has a different bearing, leaving windows between the swarms.
  for (let i = 0; i < 1750; i++) {
    const t = 1 - Math.sqrt(random()), tier = Math.floor(t * 13);
    const h = tier / 13, whorl = Math.round(9 - 3 * h);
    const arm = Math.floor(random() * whorl);
    const angle = (arm + (random() - .5) * .80) / whorl * TAU + tier * 2.4;
    const spread = .12 + .92 * Math.sqrt(random());
    const radius = 1.6 * (1 - h) ** .86 * spread;
    const y = .70 + 4.8 * h + .26 * (1. - spread) + (random() - .5) * .23;
    const phase = random() * TAU, energy = random(), hue = random();
    const tailLength = energy > .78 ? 4 : 1;
    for (let tail = 0; tail < tailLength; tail++) {
      positions.push(radius * Math.cos(angle), y, radius * Math.sin(angle));
      flight.push(phase, energy, hue, tail);
    }
  }
  // A narrow column of calmer motes links the final whorl to the star.
  for (let i = 0; i < 46; i++) {
    const t = random(), phase = random() * TAU;
    const r = .11 * (1. - t) * Math.sqrt(random());
    positions.push(Math.cos(phase) * r, 5.12 + .49 * t, Math.sin(phase) * r);
    flight.push(phase, .12 + .26 * random(), random(), 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("flight", new THREE.Float32BufferAttribute(flight, 4));
  const uniforms = {
    amount: { value: 0 }, assembled: { value: 0 }, light: { value: 0 },
    clock: { value: 0 }, viewportHeight: { value: 600 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 flight;
      uniform float amount, assembled, light, clock, viewportHeight;
      varying vec3 tint;
      varying float opacity;
      void main() {
        float h = position.y / 5.6;
        float start = .045 + .54 * h + .065 * flight.z;
        float grow = smoothstep(start, start + .25, assembled);
        float phase = flight.x, vitality = flight.y, tail = flight.w;
        float tick = clock * (.55 + vitality * .45) + phase - tail * .13;
        vec3 wander = vec3(sin(tick*1.38), .80*cos(tick*.93), cos(tick*1.23 + phase));
        wander += .35 * vec3(cos(tick * 2.15), sin(tick*2.36 + phase), sin(tick*1.82));
        vec3 rest = position + wander * (.04 + .16 * vitality);
        float a = phase + 9. * (1. - grow) + 2.2 * h;
        vec3 source = vec3(1.88*cos(a), .08 + .15*vitality, 1.88*sin(a));
        vec3 p = mix(source, rest, grow);
        float pulse = .38 + .62 * pow(.5+.5*sin(2.4*tick + phase),2.);
        float lit = smoothstep(.91 * (1. - h), .91 * (1. - h) + .07, light);
        tint = mix(vec3(.13,.63,.042), vec3(1.,.34,.025), smoothstep(.23,.79,flight.z));
        tint = mix(tint,vec3(1.,.76,.22), .32 * vitality + .09 * lit);
        opacity = amount * smoothstep(start-.035,start+.085,assembled) * (.40 + pulse*.59)
                  * (1. + lit * .60) * exp(-.75 * tail);
        float diameter = (.026 + .095 * pow(vitality,4.)) * (.85 + .45*pulse + .20*lit);
        vec4 eye = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(diameter * viewportHeight * projectionMatrix[1][1] / max(1.,-2.*eye.z), 1.8, 23.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float opacity;
      void main() {
        vec2 q = 2. * (gl_PointCoord - .5);
        float d = dot(q,q);
        if (d >= 1.) discard;
        float halo = exp(-4.6*d) * (1. - d);
        float core = exp(-21.*d);
        gl_FragColor = vec4(mix(tint,vec3(1.,.88,.38),core*.62), opacity*(.52*halo+.66*core));
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.name = "Firefly swarm";
  points.renderOrder = 3;
  points.frustumCulled = false;
  points.visible = false;
  const viewport = new THREE.Vector2();
  points.onBeforeRender = renderer => { uniforms.viewportHeight.value = renderer.getDrawingBufferSize(viewport).y; };
  return {
    points,
    update(assembly: number, amount: number, light: number, time: number) {
      points.visible = amount > .001 && assembly > 0;
      uniforms.assembled.value = assembly;
      uniforms.amount.value = amount;
      uniforms.light.value = light;
      uniforms.clock.value = time;
    },
  };
}
