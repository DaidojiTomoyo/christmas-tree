import * as THREE from "three";

// Santa's reindeer sleigh: a small procedural rig that sweeps across the sky along a
// screen-space arc (optionally crossing the moon or setting sun) and sheds golden stardust.

const TRAIL_POOL = 360;
const TRAIL_LIFE = 1.9;

export type SantaPath = {
  // Normalised device coordinates for start, middle (passed through) and end of the arc.
  start: [number, number];
  middle: [number, number];
  end: [number, number];
  // World-space depth plane the arc is projected onto.
  depth: number;
  duration: number;
};

function makeMaterials() {
  return {
    red: new THREE.MeshStandardMaterial({ color: 0xa8162a, roughness: .62, emissive: 0x2a0408 }),
    fur: new THREE.MeshStandardMaterial({ color: 0xf3eee4, roughness: .9, emissive: 0x1c1a17 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xe9b796, roughness: .7 }),
    black: new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: .55 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8ac55, metalness: .78, roughness: .3, emissive: 0x2a1c06 }),
    sleigh: new THREE.MeshStandardMaterial({ color: 0x7c1022, roughness: .45, metalness: .15, emissive: 0x1a0306 }),
    sack: new THREE.MeshStandardMaterial({ color: 0x5f4630, roughness: .95 }),
    deer: new THREE.MeshStandardMaterial({ color: 0x7b5434, roughness: .85, emissive: 0x120a05 }),
    deerLight: new THREE.MeshStandardMaterial({ color: 0xcfb08a, roughness: .85 }),
    antler: new THREE.MeshStandardMaterial({ color: 0xdcc9a3, roughness: .7 }),
    // Rudolph's nose stays bright regardless of moonlight.
    nose: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, .28, .22) }),
    harness: new THREE.MeshStandardMaterial({ color: 0x8e1b25, roughness: .6 }),
  };
}

type Materials = ReturnType<typeof makeMaterials>;

const sphere = new THREE.SphereGeometry(1, 14, 10);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
const cone = new THREE.ConeGeometry(1, 1, 12);
const box = new THREE.BoxGeometry(1, 1, 1);
const torus = new THREE.TorusGeometry(1, .22, 6, 18);

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

// Thin cylinder spanning two points.
function limb(material: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, radius: number) {
  const m = new THREE.Mesh(cylinder, material);
  const mid = a.clone().add(b).multiplyScalar(.5);
  const dir = b.clone().sub(a);
  m.position.copy(mid);
  m.scale.set(radius, dir.length(), radius);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

function buildSleigh(mat: Materials) {
  const g = new THREE.Group();
  // Body with a rolled front and tall carved back.
  g.add(mesh(box, mat.sleigh, 0, .44, 0, .96, .34, .56));
  g.add(mesh(box, mat.sleigh, -.42, .72, 0, .16, .42, .56));
  g.add(mesh(box, mat.gold, 0, .62, .285, .98, .035, .02));
  g.add(mesh(box, mat.gold, 0, .62, -.285, .98, .035, .02));
  const curl = new THREE.Mesh(new THREE.TorusGeometry(.17, .055, 8, 16, Math.PI * 1.25), mat.sleigh);
  curl.position.set(.5, .5, 0);
  curl.rotation.z = -.35;
  curl.scale.z = 4.6;
  g.add(curl);

  // Gold runners curling up at the front.
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.62, .06, 0), new THREE.Vector3(.35, .04, 0), new THREE.Vector3(.66, .14, 0),
    new THREE.Vector3(.72, .34, 0), new THREE.Vector3(.58, .42, 0),
  ]);
  const runnerGeo = new THREE.TubeGeometry(runnerCurve, 32, .022, 6, false);
  for (const z of [-.25, .25]) {
    const runner = new THREE.Mesh(runnerGeo, mat.gold);
    runner.position.z = z;
    g.add(runner);
    for (const x of [-.4, .12]) g.add(limb(mat.gold, new THREE.Vector3(x, .06, z), new THREE.Vector3(x, .3, z), .016));
  }

  // Gift sack and a couple of wrapped boxes peeking out.
  g.add(mesh(sphere, mat.sack, -.26, .78, 0, .24, .26, .22));
  g.add(mesh(box, mat.gold, -.08, .7, .14, .12, .12, .12));
  g.add(mesh(box, mat.fur, -.36, .68, -.15, .11, .1, .11));
  return g;
}

function buildSanta(mat: Materials) {
  const g = new THREE.Group();
  g.position.set(.1, .5, 0);
  g.add(mesh(sphere, mat.red, 0, .28, 0, .22, .26, .21));
  const belt = mesh(torus, mat.black, 0, .22, 0, .2, .2, .2);
  belt.rotation.x = Math.PI / 2;
  g.add(belt);
  g.add(mesh(sphere, mat.skin, .02, .6, 0, .105, .11, .1));
  g.add(mesh(sphere, mat.fur, .08, .53, 0, .085, .1, .1));
  const hat = mesh(cone, mat.red, -.03, .76, 0, .1, .24, .1);
  hat.rotation.z = .55;
  g.add(hat);
  const brim = mesh(torus, mat.fur, -.005, .675, 0, .1, .1, .1);
  brim.rotation.x = Math.PI / 2;
  g.add(brim);
  g.add(mesh(sphere, mat.fur, -.13, .86, 0, .035, .035, .035));
  // Arms reaching forward to the reins; one waving.
  g.add(limb(mat.red, new THREE.Vector3(.05, .42, .16), new THREE.Vector3(.3, .32, .12), .045));
  const wave = new THREE.Group();
  wave.position.set(.02, .44, -.17);
  wave.add(limb(mat.red, new THREE.Vector3(0, 0, 0), new THREE.Vector3(.04, .26, -.06), .042));
  wave.add(mesh(sphere, mat.fur, .045, .29, -.07, .04, .04, .04));
  g.add(wave);
  return { group: g, wave };
}

type Deer = { root: THREE.Group; legs: THREE.Group[]; phase: number };

function buildReindeer(mat: Materials, lead: boolean): Deer {
  const root = new THREE.Group();
  root.add(mesh(sphere, mat.deer, 0, .42, 0, .2, .1, .085));
  root.add(mesh(sphere, mat.deerLight, -.02, .37, 0, .14, .055, .06));
  root.add(limb(mat.deer, new THREE.Vector3(.13, .45, 0), new THREE.Vector3(.22, .6, 0), .045));
  root.add(mesh(sphere, mat.deer, .27, .63, 0, .075, .05, .045));
  root.add(mesh(sphere, lead ? mat.nose : mat.black, .34, .615, 0, .022, .022, .022));
  root.add(mesh(sphere, mat.fur, -.2, .46, 0, .03, .03, .03));
  root.add(mesh(box, mat.harness, .05, .43, 0, .03, .2, .19));
  for (const side of [-1, 1]) {
    root.add(mesh(sphere, mat.deer, .24, .67, side * .045, .02, .035, .012));
    const base = new THREE.Vector3(.25, .67, side * .03);
    const tip = new THREE.Vector3(.2, .82, side * .1);
    root.add(limb(mat.antler, base, tip, .008));
    root.add(limb(mat.antler, base.clone().lerp(tip, .5), new THREE.Vector3(.29, .8, side * .085), .006));
    root.add(limb(mat.antler, base.clone().lerp(tip, .8), new THREE.Vector3(.14, .86, side * .11), .006));
  }
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[.12, .05], [.12, -.05], [-.13, .05], [-.13, -.05]]) {
    const hip = new THREE.Group();
    hip.position.set(x, .38, z);
    hip.add(limb(mat.deer, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.26, 0), .016));
    hip.add(mesh(sphere, mat.black, 0, -.27, 0, .02, .016, .02));
    root.add(hip);
    legs.push(hip);
  }
  return { root, legs, phase: Math.random() * Math.PI * 2 };
}

function createTrail() {
  const positions = new Float32Array(TRAIL_POOL * 3);
  const ages = new Float32Array(TRAIL_POOL).fill(TRAIL_LIFE);
  const seeds = new Float32Array(TRAIL_POOL);
  for (let i = 0; i < TRAIL_POOL; i++) seeds[i] = Math.random();
  const velocities = new Float32Array(TRAIL_POOL * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("age", new THREE.BufferAttribute(ages, 1));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
  const uniforms = { uTime: { value: 0 }, uPixels: { value: 800 }, uLife: { value: TRAIL_LIFE } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float age, seed;
      uniform float uTime, uPixels, uLife;
      varying float vAlpha, vSeed;
      void main() {
        float life = clamp(age / uLife, 0., 1.);
        vSeed = seed;
        float twinkle = .65 + .35 * sin(uTime * (7. + seed * 9.) + seed * 40.);
        vAlpha = (1. - life) * (1. - life) * twinkle * step(age, uLife - .001);
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        float size = (.12 + .13 * seed) * (1. - .45 * life);
        gl_PointSize = clamp(size * uPixels * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.6, 16.);
      }`,
    fragmentShader: `
      varying float vAlpha, vSeed;
      void main() {
        if (vAlpha < .004) discard;
        vec2 q = gl_PointCoord - .5;
        float r = length(q) * 2.;
        if (r >= 1.) discard;
        float core = exp(-r * r * 9.);
        vec3 gold = mix(vec3(1., .74, .34), vec3(1., .94, .78), step(.78, vSeed));
        gl_FragColor = vec4(gold * (1.2 + 1.4 * core), vAlpha * core);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  const size = new THREE.Vector2();
  points.onBeforeRender = renderer => {
    uniforms.uPixels.value = renderer.getDrawingBufferSize(size).y;
  };
  let cursor = 0;
  let alive = 0;
  return {
    points,
    emit(at: THREE.Vector3, spread: number) {
      const i = cursor;
      cursor = (cursor + 1) % TRAIL_POOL;
      positions[i * 3] = at.x + (Math.random() - .5) * spread;
      positions[i * 3 + 1] = at.y + (Math.random() - .5) * spread;
      positions[i * 3 + 2] = at.z + (Math.random() - .5) * spread;
      velocities[i * 3] = (Math.random() - .5) * .25;
      velocities[i * 3 + 1] = -.18 - Math.random() * .3;
      velocities[i * 3 + 2] = (Math.random() - .5) * .25;
      ages[i] = 0;
      alive = TRAIL_POOL;
    },
    update(dt: number, time: number) {
      uniforms.uTime.value = time;
      if (alive === 0) return false;
      let live = 0;
      for (let i = 0; i < TRAIL_POOL; i++) {
        if (ages[i] >= TRAIL_LIFE) continue;
        ages[i] += dt;
        positions[i * 3] += velocities[i * 3] * dt;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
        live++;
      }
      alive = live;
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.age.needsUpdate = true;
      return live > 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createSantaSleigh() {
  const mat = makeMaterials();
  const flight = new THREE.Group();
  flight.name = "Santa sleigh";
  flight.rotation.order = "YZX";
  flight.visible = false;

  const rig = new THREE.Group();
  flight.add(rig);
  // Centre the rig so the whole team sits around the flight origin.
  rig.position.x = -1.5;
  rig.add(buildSleigh(mat));
  const santa = buildSanta(mat);
  rig.add(santa.group);

  const deer: Deer[] = [];
  const team: [number, number, boolean][] = [
    [1.15, .2, false], [1.15, -.2, false],
    [1.72, .2, false], [1.72, -.2, false],
    [2.29, .2, false], [2.29, -.2, false],
    [2.9, 0, true],
  ];
  for (const [x, z, lead] of team) {
    const d = buildReindeer(mat, lead);
    d.root.position.set(x, .12, z);
    rig.add(d.root);
    deer.push(d);
  }

  // Golden reins from Santa's hands along the team.
  const reinPoints: number[] = [];
  const hands = new THREE.Vector3(.42, .84, 0);
  for (const [x, z] of team) {
    reinPoints.push(hands.x, hands.y, hands.z * .5, x + .05, .58, z);
  }
  const reinGeo = new THREE.BufferGeometry();
  reinGeo.setAttribute("position", new THREE.Float32BufferAttribute(reinPoints, 3));
  rig.add(new THREE.LineSegments(reinGeo, new THREE.LineBasicMaterial({ color: 0xe2bd6c, transparent: true, opacity: .75 })));

  const trail = createTrail();

  const group = new THREE.Group();
  group.add(flight, trail.points);

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const runnerTail = new THREE.Vector3(-.75, .1, 0);
  const noseTip = new THREE.Vector3(3.24, .74, 0);
  const scratch = new THREE.Vector3();
  const rayDir = new THREE.Vector3();

  let active = false;
  let progress = 0;
  let duration = 12;
  let emitDebt = 0;
  let baseScale = 1;

  function projectToDepth(camera: THREE.Camera, ndc: [number, number], depth: number, target: THREE.Vector3) {
    rayDir.set(ndc[0], ndc[1], .5).unproject(camera).sub(camera.position).normalize();
    const t = (depth - camera.position.z) / (Math.abs(rayDir.z) > 1e-4 ? rayDir.z : -1e-4);
    return target.copy(camera.position).addScaledVector(rayDir, t);
  }

  function evaluate(u: number, out: THREE.Vector3) {
    const a = 1 - u;
    return out.set(0, 0, 0).addScaledVector(p0, a * a).addScaledVector(p1, 2 * a * u).addScaledVector(p2, u * u);
  }

  return {
    group,
    get active() { return active; },
    launch(camera: THREE.Camera, path: SantaPath) {
      if (active) return false;
      projectToDepth(camera, path.start, path.depth, p0);
      projectToDepth(camera, path.end, path.depth, p2);
      // Choose the quadratic control point so the curve passes exactly through the middle point.
      projectToDepth(camera, path.middle, path.depth, p1);
      p1.multiplyScalar(2).addScaledVector(p0, -.5).addScaledVector(p2, -.5);
      duration = path.duration;
      progress = 0;
      emitDebt = 0;
      baseScale = THREE.MathUtils.clamp(camera.position.distanceTo(evaluate(.5, scratch)) / 34, .6, 1.35);
      active = true;
      flight.visible = true;
      return true;
    },
    update(dt: number, time: number) {
      const trailAlive = trail.update(dt, time);
      if (!active) {
        trail.points.visible = trailAlive;
        return trailAlive;
      }
      trail.points.visible = true;
      progress += dt / duration;
      if (progress >= 1) {
        active = false;
        flight.visible = false;
        return true;
      }
      const u = progress;
      evaluate(u, pos);
      evaluate(Math.min(1, u + .01), tangent).sub(pos);
      flight.position.copy(pos);
      const horizontal = Math.hypot(tangent.x, tangent.z);
      flight.rotation.y = Math.atan2(-tangent.z, tangent.x);
      // Gentle climb/dive pitch and a soft bank that follows the arc.
      flight.rotation.z = Math.atan2(tangent.y, horizontal) + .05 * Math.sin(time * 1.7);
      flight.rotation.x = .08 * Math.sin(time * 1.1);
      // Ease in and out of view so the team doesn't pop at the screen edges.
      const presence = THREE.MathUtils.smoothstep(u, 0, .06) * (1 - THREE.MathUtils.smoothstep(u, .94, 1));
      flight.scale.setScalar(baseScale * (.85 + .15 * presence));
      rig.position.y = .06 * Math.sin(time * 3.2);

      for (const d of deer) {
        const stride = time * 9.5 + d.phase;
        d.root.position.y = .12 + .035 * Math.sin(stride * 2);
        d.legs[0].rotation.z = .7 * Math.sin(stride);
        d.legs[1].rotation.z = .7 * Math.sin(stride + .5);
        d.legs[2].rotation.z = .7 * Math.sin(stride + Math.PI);
        d.legs[3].rotation.z = .7 * Math.sin(stride + Math.PI + .5);
      }
      santa.wave.rotation.x = .45 * Math.sin(time * 6);

      // Stardust pours from the runners and sparkles off Rudolph's nose.
      emitDebt += dt * 150 * presence;
      flight.updateMatrixWorld();
      while (emitDebt >= 1) {
        emitDebt -= 1;
        const fromNose = Math.random() < .12;
        scratch.copy(fromNose ? noseTip : runnerTail);
        scratch.x += rig.position.x;
        scratch.z += (Math.random() - .5) * .5;
        flight.localToWorld(scratch);
        trail.emit(scratch, .12 * baseScale);
      }
      return true;
    },
    dispose() {
      trail.dispose();
      reinGeo.dispose();
      for (const m of Object.values(mat)) m.dispose();
    },
  };
}
