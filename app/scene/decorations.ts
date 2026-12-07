import * as THREE from "three";
import { makeRibbon } from "./ribbons";

const TAU = Math.PI * 2;
export const STAR_HEIGHT = 5.73;

function crownRadius(y: number) {
  return 1.61 * Math.pow(Math.max(0.01, 5.55 - y) / 4.8, 0.84);
}

function branchAnchor(tips: THREE.Vector3[], angle: number, height: number) {
  const radius = crownRadius(height);
  const desired = new THREE.Vector3(radius * Math.sin(angle), height, radius * Math.cos(angle));
  let nearest = desired;
  let best = Infinity;

  for (const tip of tips) {
    const verticalError = tip.y - height;
    if (Math.abs(verticalError) > 0.44) continue;
    const dx = tip.x - desired.x;
    const dz = tip.z - desired.z;
    const error = dx * dx + dz * dz + verticalError * verticalError * 1.8;
    if (error < best) {
      nearest = tip;
      best = error;
    }
  }

  return nearest.clone();
}

function flutedFinial() {
  // From the pointed drop to the bulbous shoulders and narrow cap. The
  // spiral ribs interrupt the reflection as the ornament passes the moon.
  const profile = [
    [0, -1.95], [.10, -1.78], [.16, -1.43], [.35, -1.20], [.39, -1.06],
    [.33, -.91], [.23, -.82], [.32, -.68], [.58, -.45], [.74, -.17],
    [.77, .17], [.65, .49], [.42, .70], [.19, .87], [.15, 1], [0, 1],
  ];
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48);
  const vertices = geometry.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const rib = 1 + .095 * Math.cos(8 * Math.atan2(z, x) + y * 1.15);
    vertices.setXYZ(i, x * rib, y, z * rib);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function addBaubles(group: THREE.Group, tips: THREE.Vector3[]) {
  const count = 44;
  const lacquer = new THREE.MeshPhysicalMaterial({
    metalness: .51, roughness: .24, clearcoat: .97, clearcoatRoughness: .13,
  });
  const glass = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 22, 16), lacquer, count);
  const finials = new THREE.InstancedMesh(flutedFinial(), lacquer, count);
  const brass = new THREE.MeshStandardMaterial({ color: 0xc49b58, metalness: 0.65, roughness: 0.32 });
  const gilding = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1.009, 28, 2, 0, TAU, Math.PI * .475, Math.PI * .05),
    brass, count,
  );
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.72, 1, 1, 12), brass, count);
  const loops = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.09, 4, 12), brass, count);
  const threads = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.0018, 0.0018, 1, 4),
    new THREE.MeshStandardMaterial({ color: 0x735737, roughness: 0.65 }),
    count,
  );
  const dummy = new THREE.Object3D();
  const palette = [0xa62135, 0xd5ac69, 0x981727, 0x7c182d, 0xe7d0a1, 0xae2534, 0xb9986f];
  const previous: THREE.Vector3[] = [];
  let placed = 0, globes = 0, drops = 0, bands = 0;

  // A golden-angle sequence avoids aligning the ornaments in horizontal tiers.
  for (let i = 0; i < count; i++) {
    const order = (i + 0.5) / count;
    const y = 0.83 + 4.22 * (1 - Math.sqrt(1 - order));
    const angle = i * 2.39996 + 0.23 * Math.sin(1.77 * i);
    const position = branchAnchor(tips, angle, y);
    if (previous.some((p) => p.distanceToSquared(position) < 0.245 ** 2)) continue;
    previous.push(position);
    const isFinial = i % 4 === 1;
    const size = (.083 + .036 * (.5 + .5 * Math.sin(i * 9.617))) * (1 - order * .24);
    const drop = 0.045 + 0.026 * (0.5 + 0.5 * Math.sin(i * 3.27));
    const loopRadius = size * 0.145;
    const capHeight = size * 0.24;

    dummy.position.copy(position);
    dummy.position.y -= drop / 2;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, drop, 1);
    dummy.updateMatrix();
    threads.setMatrixAt(placed, dummy.matrix);

    dummy.position.y = position.y - drop - loopRadius;
    dummy.scale.setScalar(loopRadius);
    dummy.rotation.y = angle + Math.sin(i * 1.7) * 0.45;
    dummy.updateMatrix();
    loops.setMatrixAt(placed, dummy.matrix);

    dummy.position.y -= loopRadius + capHeight / 2;
    dummy.scale.set(size * 0.32, capHeight, size * 0.32);
    dummy.updateMatrix();
    caps.setMatrixAt(placed, dummy.matrix);

    const height = isFinial ? size * 1.22 : size;
    dummy.position.y -= height + capHeight / 2;
    dummy.scale.set(size, height, size);
    dummy.updateMatrix();
    if (isFinial) {
      finials.setMatrixAt(drops, dummy.matrix);
      finials.setColorAt(drops++, new THREE.Color(i % 3 ? 0xe0ba78 : 0xb33142));
    } else {
      glass.setMatrixAt(globes, dummy.matrix);
      glass.setColorAt(globes++, new THREE.Color(palette[(i * 3) % palette.length]));
      if (i % 3 === 0) gilding.setMatrixAt(bands++, dummy.matrix);
    }
    placed++;
  }

  glass.count = globes;
  finials.count = drops;
  gilding.count = bands;
  caps.count = loops.count = threads.count = placed;
  group.add(glass, finials, gilding, caps, loops, threads);
}

function makeStar() {
  const positions: number[] = [];
  const colors: number[] = [];
  const rim: THREE.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI * 0.5 + i * Math.PI / 5;
    const radius = i % 2 === 0 ? 0.32 : 0.143;
    rim.push(new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius));
  }

  function vertex(point: THREE.Vector2, scale: number, z: number) {
    return new THREE.Vector3(point.x * scale, point.y * scale, z);
  }
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tint: number) {
    positions.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    const color = new THREE.Color(tint);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }

  for (let i = 0; i < 10; i++) {
    const a = rim[i];
    const b = rim[(i + 1) % 10];
    for (const sign of [1, -1]) {
      const start = sign === 1 ? a : b;
      const end = sign === 1 ? b : a;
      const innerA = vertex(start, 0.94, 0.042 * sign);
      const innerB = vertex(end, 0.94, 0.042 * sign);
      const outerA = vertex(start, 1, 0.023 * sign);
      const outerB = vertex(end, 1, 0.023 * sign);
      face(new THREE.Vector3(0, 0, 0.13 * sign), innerA, innerB, i % 2 ? 0xd6a144 : 0xffdf88);
      face(outerA, outerB, innerA, 0xf8cb71);
      face(outerB, innerB, innerA, 0xffdf8b);
    }
    face(vertex(a, 1, -0.023), vertex(b, 1, -0.023), vertex(a, 1, 0.023), 0xc49342);
    face(vertex(b, 1, -0.023), vertex(b, 1, 0.023), vertex(a, 1, 0.023), 0xc49342);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.65, roughness: 0.25, emissive: 0xffac3c, emissiveIntensity: 0.13,
  });
  const star = new THREE.Mesh(geometry, material);
  star.scale.setScalar(.78);
  star.position.y = STAR_HEIGHT;
  star.rotation.y = 0.13;
  return star;
}

function makeCable(tips: THREE.Vector3[]) {
  const anchors: THREE.Vector3[] = [];
  const divisions = 50;
  for (let i = 0; i <= divisions; i++) {
    const t = i / divisions;
    const y = THREE.MathUtils.lerp(5.32, 0.76, t);
    const angle = TAU * (0.13 + 5.15 * t);
    const point = branchAnchor(tips, angle, y);
    // Lay the wire just outside the needles, with a little slack between its supports.
    const radial = new THREE.Vector2(point.x, point.z).normalize();
    point.x -= radial.x * 0.02;
    point.z -= radial.y * 0.02;
    if (anchors.length && point.distanceToSquared(anchors[anchors.length - 1]) < 0.002) continue;
    anchors.push(point);
  }
  const path: THREE.Vector3[] = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    path.push(a);
    const middle = a.clone().lerp(b, 0.5);
    const radius = 0.5 * (Math.hypot(a.x, a.z) + Math.hypot(b.x, b.z));
    const radial = new THREE.Vector2(middle.x, middle.z).normalize();
    middle.x = radial.x * radius * .97;
    middle.z = radial.y * radius * .97;
    middle.y -= Math.min(0.115, a.distanceTo(b) * 0.13);
    path.push(middle);
  }
  path.push(anchors[anchors.length - 1]);
  return new THREE.CatmullRomCurve3(path);
}

function makeHalos(centers: THREE.Vector3[], order: number[], diameters: number[]) {
  // Camera-facing quads keep the optical halo round while the actual bulbs rotate.
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0,
  ], 3));
  geometry.setAttribute("center", new THREE.InstancedBufferAttribute(new Float32Array(centers.flatMap(p => p.toArray())), 3));
  geometry.setAttribute("ignition", new THREE.InstancedBufferAttribute(new Float32Array(order), 1));
  geometry.setAttribute("diameter", new THREE.InstancedBufferAttribute(new Float32Array(diameters), 1));
  geometry.instanceCount = centers.length;

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { progress: { value: 0 }, elapsed: { value: 0 } },
    vertexShader: `
      attribute vec3 center;
      attribute float diameter;
      attribute float ignition;
      uniform float progress;
      uniform float elapsed;
      varying vec2 local;
      varying float power;
      void main() {
        local = position.xy * 2.0;
        power = smoothstep(ignition, ignition + 0.065, progress);
        power *= 0.975 + 0.025 * sin(elapsed * 1.4 + ignition * 75.0);
        vec4 eye = modelViewMatrix * vec4(center, 1.0);
        eye.xy += position.xy * diameter;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 local;
      varying float power;
      void main() {
        float r = dot(local, local);
        float core = exp(-r * 72.0);
        float glow = 0.3 * exp(-r * 5.4) + 0.94 * core;
        vec3 light = mix(vec3(1.0, 0.30, 0.055), vec3(1.0, 0.72, 0.31), core);
        gl_FragColor = vec4(light, power * glow * (1.0 - smoothstep(0.7, 1.0, r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

// Each twig receives light from its nearest bulb. Store its position once in
// tree-local space so the highlights remain on the same needles during a turn.
function illuminateBranches(fir: THREE.Group, bulbs: THREE.Vector3[], ignition: number[]) {
  const progress = { value: 0 };
  const matrix = new THREE.Matrix4();
  const center = new THREE.Vector3();
  fir.traverse((mesh) => {
    if (!(mesh instanceof THREE.InstancedMesh)) return;
    const lights = new Float32Array(mesh.count * 4);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      center.set(0, 0, .45).applyMatrix4(matrix);
      let closest = 0;
      let minDistance = Infinity;
      for (let j = 0; j < bulbs.length; j++) {
        const distance = center.distanceToSquared(bulbs[j]);
        if (distance < minDistance) {
          closest = j;
          minDistance = distance;
        }
      }
      bulbs[closest].toArray(lights, i * 4);
      lights[i * 4 + 3] = ignition[closest];
    }
    mesh.geometry.setAttribute("nearbyLamp", new THREE.InstancedBufferAttribute(lights, 4));
    mesh.material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.lampProgress = progress;
      shader.vertexShader = `attribute vec4 nearbyLamp;
        uniform float lampProgress;
        varying float lampLight;
      ` + shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vec3 delta = (instanceMatrix * vec4(transformed, 1.0)).xyz - nearbyLamp.xyz;
        float d2 = dot(delta,delta);
        lampLight = smoothstep(nearbyLamp.w, nearbyLamp.w + .065, lampProgress)
          * (1.0 - smoothstep(.012, .20, d2)) / (1.0 + 100.0 * d2);
      `);
      shader.fragmentShader = "varying float lampLight;\n" + shader.fragmentShader
        .replace("#include <opaque_fragment>", `
          outgoingLight += lampLight * sqrt(diffuseColor.rgb) * vec3(1.30, .47, .08);
          #include <opaque_fragment>
        `);
    };
  });
  return progress;
}

function makeLightDust(bulbs: THREE.Vector3[], ignition: number[]) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(bulbs.flatMap(p => p.toArray()), 3));
  geometry.setAttribute("ignition", new THREE.Float32BufferAttribute(ignition, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { progress: { value: 0 }, viewportHeight: { value: 800 } },
    vertexShader: `
      uniform float progress, viewportHeight;
      attribute float ignition;
      varying float intensity;
      void main() {
        float life = clamp((progress - ignition) / .18, 0., 1.);
        float seed = ignition * 1376.;
        vec3 p = position;
        p.y += life * (.12 + .11 * fract(seed));
        p.xz += vec2(cos(seed),sin(seed)) * life * .095;
        intensity = sin(life * 3.14159) * .8;
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(.017 * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.5, 5.);
      }`,
    fragmentShader: `
      varying float intensity;
      void main() {
        float disc = 1. - smoothstep(.12, .50, length(gl_PointCoord - .5));
        gl_FragColor = vec4(1., .68, .32, intensity * disc);
      }`,
  });
  const dust = new THREE.Points(geometry, material);
  const viewport = new THREE.Vector2();
  dust.onBeforeRender = renderer => {
    material.uniforms.viewportHeight.value = renderer.getDrawingBufferSize(viewport).y;
  };
  dust.renderOrder = 3;
  return dust;
}

export function createDecorations(tips: THREE.Vector3[], fir: THREE.Group) {
  const group = new THREE.Group();
  group.add(makeRibbon((angle, y) => branchAnchor(tips, angle, y)));
  const star = makeStar();
  const socket = new THREE.Mesh(
    new THREE.CylinderGeometry(.018, .027, .19, 8),
    new THREE.MeshStandardMaterial({ color: 0xb28a42, metalness: .65, roughness: .34 }),
  );
  socket.position.y = 5.55;
  group.add(star, socket);
  addBaubles(group, tips);

  const cable = makeCable(tips);
  const cord = new THREE.Mesh(
    new THREE.TubeGeometry(cable, 460, 0.005, 5, false),
    new THREE.MeshStandardMaterial({ color: 0x2f3529, roughness: 0.68 }),
  );
  group.add(cord);

  const count = 164;
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    count,
  );
  const warmGlass = new THREE.Color(0x9c8966).multiplyScalar(0.39);
  const lightColor = new THREE.Color(1, 0.57, 0.20).multiplyScalar(2.8);
  const paint = new THREE.Color();
  const dummy = new THREE.Object3D();
  const centers: THREE.Vector3[] = [];
  const ignition: number[] = [];
  const diameters: number[] = [];
  for (let i = 0; i < count; i++) {
    const distance = (i + 0.5) / count;
    const p = cable.getPointAt(distance);
    const lean = Math.sin(i * 15.23);
    dummy.rotation.set(lean * 0.42, i * 2.39, Math.cos(i * 3.21) * 0.45);
    dummy.position.copy(p);
    dummy.position.y += 0.018;
    dummy.scale.set(0.012, 0.024, 0.012);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
    bulbs.setColorAt(i, warmGlass);
    centers.push(dummy.position.clone());
    ignition.push(distance * 0.925);
    diameters.push(0.15 + 0.055 * (0.5 + 0.5 * Math.sin(i * 7.42)));
  }
  group.add(bulbs);
  const branchLights = illuminateBranches(fir, centers, ignition);
  const dust = makeLightDust(centers, ignition);
  group.add(dust);
  centers.push(new THREE.Vector3(0, STAR_HEIGHT, 0));
  ignition.push(0);
  diameters.push(.75);
  const halos = makeHalos(centers, ignition, diameters);
  group.add(halos);

  let previousProgress = -1;
  return {
    group,
    update(progress: number, elapsed: number) {
      halos.material.uniforms.elapsed.value = elapsed;
      if (progress === previousProgress) return;
      dust.visible = progress > previousProgress && progress > 0 && progress < 1;
      dust.material.uniforms.progress.value = progress;
      previousProgress = progress;
      branchLights.value = progress;
      halos.material.uniforms.progress.value = progress;
      halos.visible = progress > 0;
      star.material.emissiveIntensity = 0.13 + 0.53 * THREE.MathUtils.smoothstep(progress, 0, 0.095);
      for (let i = 0; i < count; i++) {
        const light = THREE.MathUtils.smoothstep(progress, ignition[i], ignition[i] + 0.065);
        bulbs.setColorAt(i, paint.lerpColors(warmGlass, lightColor, light));
      }
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    },
  };
}
