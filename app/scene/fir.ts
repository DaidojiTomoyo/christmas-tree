import * as THREE from "three";

type Batch = { matrices: THREE.Matrix4[]; colors: THREE.Color[] };

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A shoot runs along local Z. The paired needles fan sideways and forwards;
// a shorter row along the top gives the spray thickness when viewed edge-on.
function needleSpray(random: () => number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const base = new THREE.Color("#0e2b1f");
  const fresh = new THREE.Color("#4a8860");
  const color = new THREE.Color();
  const addVertex = (x: number, y: number, z: number, light: number, nx: number, nz: number) => {
    positions.push(x, y, z);
    color.copy(base).lerp(fresh, light);
    colors.push(color.r, color.g, color.b);
    const length = Math.hypot(nx, .9, nz);
    normals.push(nx / length, .9 / length, nz / length);
  };

  for (let row = 0; row < 3; row++) {
    const count = row === 2 ? 4 : 10;
    for (let i = 0; i < count; i++) {
      const t = (i + .15 + random() * .65) / count;
      const side = row === 2 ? (i % 2 ? 1 : -1) : row === 0 ? 1 : -1;
      const stemHeight = .21 * Math.sin(t * Math.PI);
      const spread = (.42 + .58 * Math.sin(t * 2.5 + .18)) * (.73 + random() * .42);
      const pitch = row === 2 ? .9 + random() * .45 : -.18 + random() * .8;
      const tipX = side * spread * (row === 2 ? .48 : 1);
      const light = .5 + random() * .45;
      // Needle width is expressed along the shoot, length across the shoot.
      addVertex(0, stemHeight, t - .044, .02, side * .18, -.28);
      addVertex(0, stemHeight + .055, t + .055, .20, side * .18, -.28);
      addVertex(tipX, stemHeight + pitch * spread, t + .09 + random() * .12, light, side * .6, .35);
    }
  }
  // A dark central rachis joins the needles into a single continuous shoot.
  for (let i = 0; i < 3; i++) {
    const a = i / 3, b = (i + 1) / 3;
    const ay = .21 * Math.sin(a * Math.PI), by = .21 * Math.sin(b * Math.PI);
    const half = .12 * (1 - a * .8), next = .12 * (1 - b * .8);
    addVertex(-half, ay, a, .02, 0, -.2);
    addVertex(half, ay, a, .13, 0, -.2);
    addVertex(-next, by, b, .05, 0, .2);
    addVertex(half, ay, a, .13, 0, -.2);
    addVertex(next, by, b, .14, 0, .2);
    addVertex(-next, by, b, .05, 0, .2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

// Overlapping shaded needle clusters give the interior of each bough volume
// at viewing distances where individual needles are smaller than one pixel.
function boughInterior(sag: number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const deep = new THREE.Color("#071b13"), tip = new THREE.Color("#295e3d");
  const add = (x: number, y: number, z: number, exposure: number) => {
    positions.push(x, y, z);
    const c = deep.clone().lerp(tip, exposure);
    colors.push(c.r, c.g, c.b);
  };
  // Offset the left and right branchlet tips along the rachis and pull
  // each pointed end forward, like the comb of shoots on a real fir limb.
  const rightWidths = [.06, .90, .27, .79, .25, .39, .012];
  const leftWidths = [.07, .36, .94, .31, .65, .18, .016];
  for (let i = 0; i < rightWidths.length; i++) {
    const t = i / (rightWidths.length - 1);
    const h = Math.sin(Math.PI * t) ** .67;
    const mid = -sag * h;
    const rightTooth = (i % 2 ? .19 : -.04) * h;
    const leftTooth = (i % 2 ? -.03 : .18) * h;
    add(0, mid + h * (.72 + .16 * Math.sin(i * 1.8)), t, .19 + .25 * t);
    add(rightWidths[i], mid + rightTooth, t + rightTooth, .41 + t * .22);
    add(0, mid - h * .56, t, .04 + t * .09);
    add(-leftWidths[i], mid + leftTooth, t + leftTooth, .35 + t * .28);
    if (i === 0) continue;
    for (let j = 0; j < 4; j++) {
      const a = (i - 1) * 4 + j, b = (i - 1) * 4 + (j + 1) % 4;
      indices.push(a, a + 4, b, b, a + 4, b + 4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addInstances(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, batch: Batch) {
  const mesh = new THREE.InstancedMesh(geometry, material, batch.matrices.length);
  batch.matrices.forEach((matrix, index) => {
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, batch.colors[index]);
  });
  group.add(mesh);
}

export function createFir(): { group: THREE.Group; tips: THREE.Vector3[] } {
  const group = new THREE.Group();
  const tips: THREE.Vector3[] = [];
  const random = randomSource(372910);
  const between = (a: number, b: number) => a + (b - a) * random();
  const batch = (): Batch => ({ matrices: [], colors: [] });
  const wood = batch(), snow = batch(), boughs = batch(), fans = batch();
  const shoots = [batch(), batch(), batch()];
  const direction = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const foot = new THREE.Vector3(0, 1, 0);
  const bark = new THREE.Color("#5a4432");
  const snowColor = new THREE.Color("#b4ccd6");
  const needleTint = new THREE.Color();

  function along(start: THREE.Vector3, end: THREE.Vector3, width: number, thickness: number) {
    direction.subVectors(end, start);
    const length = direction.length();
    direction.divideScalar(length);
    right.set(direction.z, 0, -direction.x).normalize();
    up.crossVectors(direction, right);
    return new THREE.Matrix4().makeBasis(right, up, direction)
      .scale(scale.set(width, thickness, length)).setPosition(start);
  }

  function branchWood(start: THREE.Vector3, end: THREE.Vector3, radius: number) {
    direction.subVectors(end, start);
    const length = direction.length();
    const orientation = new THREE.Quaternion().setFromUnitVectors(foot, direction.divideScalar(length));
    const center = new THREE.Vector3().lerpVectors(start, end, .5);
    wood.matrices.push(new THREE.Matrix4().compose(center, orientation, scale.set(radius, length, radius)));
    wood.colors.push(bark.clone().multiplyScalar(between(.7, 1.2)));
  }

  function spray(start: THREE.Vector3, end: THREE.Vector3, needleLength: number, exposure: number) {
    const variant = shoots[Math.floor(random() * shoots.length)];
    variant.matrices.push(along(start, end, needleLength, needleLength));
    needleTint.setRGB(1, between(.94, 1.12), between(.86, 1.13));
    variant.colors.push(needleTint.clone().multiplyScalar(exposure * between(.82, 1.12)));
  }

  function offset(start: THREE.Vector3, angle: number, length: number, rise: number) {
    return new THREE.Vector3(start.x + Math.cos(angle) * length, start.y + rise, start.z + Math.sin(angle) * length);
  }

  // A tapering, gently crooked trunk stays visible between the lower whorls.
  let trunk = new THREE.Vector3(0, 0, 0);
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const next = new THREE.Vector3(.021 * Math.sin(t * 6), t * 5.55, .017 * Math.sin(t * 10));
    branchWood(trunk, next, .102 * (1 - (i - 1) / 12) ** .85);
    trunk = next;
  }

  function growBough(height: number, angle: number, length: number, juvenile: boolean) {
    const root = new THREE.Vector3(.021 * Math.sin(height / 5.55 * 6), height, .017 * Math.sin(height / 5.55 * 10));
    const lean = between(-.14, .15);
    const rise = -.115 + height * .044 + between(-.13, .06);
    const sag = between(.085, .19);
    const snowy = !juvenile && random() < .64;
    const stem = (t: number) => offset(root, angle + lean * t, length * t,
      length * (rise * t - sag * Math.sin(Math.PI * t)));
    const end = stem(1);
    const branchRadius = .005 + length * .016;
    const joints = [root, stem(.36), stem(.72), end];
    for (let j = 0; j < 3; j++) branchWood(joints[j], joints[j + 1], branchRadius * (1 - j * .33));
    boughs.matrices.push(along(stem(.045), stem(.86), .027 + length * .163, .021 + length * .065));
    boughs.colors.push(new THREE.Color().setScalar(juvenile ? .76 : .96));
    spray(stem(.82), end, between(.055, .083), 1.02);
    if (!juvenile) tips.push(end);

    const pairs = Math.max(3, Math.round(3 + length * 2.5));
    for (let index = 0; index < pairs; index++) {
      for (const side of [-1, 1]) {
        const t = .12 + (index + random() * .45) / pairs * .85;
        const joint = stem(t);
        const azimuth = angle + lean * t + side * between(.72, 1.12);
        const extension = (.055 + length * (.52 - t * .4)) * between(.87, 1.14);
        const shootEnd = offset(joint, azimuth, extension, extension * between(-.22, .14));
        const needleLength = between(.052, .082) * (juvenile ? .83 : 1);
        const exposure = (juvenile ? .72 : .86) + t * .16;
        spray(joint, shootEnd, needleLength, exposure);
        const coreEnd = new THREE.Vector3().lerpVectors(joint, shootEnd, .8 + .055 * Math.sin(azimuth * 7));
        const fullness = .87 + .15 * Math.cos(joint.y * 5 + azimuth * 3);
        fans.matrices.push(along(joint, coreEnd, (.024 + extension * .17) * fullness, .014 + extension * .071));
        fans.colors.push(new THREE.Color().setScalar(exposure * (.83 + .14 * Math.sin(azimuth * 3.7 + index))));
        if (t > .68 && !juvenile) tips.push(shootEnd);

        const twigs = Math.max(2, Math.round(1 + extension * 5.4));
        for (let k = 0; k < twigs; k++) {
          const s = .12 + (k + random() * .6) / twigs * .8;
          const fork = new THREE.Vector3().lerpVectors(joint, shootEnd, s);
          fork.y += Math.sin(s * Math.PI) * needleLength * .21;
          const twigAngle = azimuth + (k % 2 ? -1 : 1) * between(.58, 1.05);
          const twigLength = (.052 + extension * (.49 - s * .24)) * between(.82, 1.19);
          const twigEnd = offset(fork, twigAngle, twigLength, twigLength * between(.04, .45));
          spray(fork, twigEnd, needleLength * between(.76, 1.08), exposure);
          if (!juvenile && t > .78 && s > .62) tips.push(twigEnd);
        }

        // Snow lies in small tapered ridges on sheltered sprays, leaving the
        // silhouettes and undersides of the boughs visibly green.
        if (snowy && t > .20 && random() < .24) {
          const a = new THREE.Vector3().lerpVectors(joint, shootEnd, .22);
          const b = new THREE.Vector3().lerpVectors(joint, shootEnd, between(.58, .86));
          a.y += .048;
          b.y += .043;
          snow.matrices.push(along(a, b, Math.min(.039, extension * .135), between(.007, .015)));
          snow.colors.push(snowColor.clone().multiplyScalar(between(.84, 1.06)));
        }
      }
    }
  }

  // Uneven annual whorls and shorter interwhorl shoots break up the outline
  // while keeping an open space under the skirt and a single upright leader.
  let bearing = .5;
  for (let tier = 0; tier < 18; tier++) {
    const h = .78 + tier * .267;
    const radius = 1.61 * ((5.55 - h) / 4.8) ** .84;
    const count = Math.round(10.8 - tier * .31);
    bearing += Math.PI * (.62 + random() * .29);
    for (let j = 0; j < count; j++) {
      const angle = bearing + Math.PI * 2 * j / count + between(-.15, .15);
      const crown = tier / 17;
      const jitter = .053 + .055 * crown;
      growBough(h + between(-jitter, jitter), angle, radius * between(.91 - .13 * crown, 1.04 + .07 * crown), false);
      if (j % 3 === 0) {
        growBough(h + between(.10, .18), angle + .42, radius * between(.60, .83), true);
      }
    }
  }

  // Narrow upright leader and its last year's shoots hold the star above the crown.
  const leaderBase = new THREE.Vector3(0, 5.32, 0);
  const leaderTip = new THREE.Vector3(.005, 5.625, -.003);
  branchWood(leaderBase, leaderTip, .016);
  spray(leaderBase, leaderTip, .045, 1.04);
  for (let i = 0; i < 7; i++) {
    const start = leaderBase.clone().lerp(leaderTip, i / 9);
    spray(start, offset(start, i * 2.4, .09 - i * .009, .065), .035, 1.02);
  }
  const massMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  addInstances(group, boughInterior(1.05), massMaterial, boughs);
  addInstances(group, boughInterior(.12), massMaterial, fans);

  const barkGeometry = new THREE.CylinderGeometry(.72, 1, 1, 12, 3, true);
  const barkVertices = barkGeometry.getAttribute("position");
  const barkTones: number[] = [];
  for (let i = 0; i < barkVertices.count; i++) {
    const x = barkVertices.getX(i), y = barkVertices.getY(i), z = barkVertices.getZ(i);
    const angle = Math.atan2(z, x);
    const furrow = .5 + .5 * Math.cos(5 * angle + y + .6 * Math.sin(3 * angle - y));
    const radius = .93 + .09 * furrow;
    barkVertices.setXYZ(i, x * radius, y, z * radius);
    const tone = .28 + .43 * furrow;
    barkTones.push(tone, tone * .95, tone * .88);
  }
  barkGeometry.setAttribute("color", new THREE.Float32BufferAttribute(barkTones, 3));
  barkGeometry.computeVertexNormals();
  addInstances(group, barkGeometry, new THREE.MeshLambertMaterial({ vertexColors: true }), wood);
  const leafMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const variant of shoots) addInstances(group, needleSpray(random), leafMaterial, variant);

  const crust = new THREE.SphereGeometry(1, 9, 5);
  const vertices = crust.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const ridge = .77 + .17 * Math.sin(z * 9 + x * 3) + .09 * Math.cos(z * 11 - y * 4);
    vertices.setXYZ(i, x * ridge + .13 * Math.sin(z * 5), y * ridge, z * .5 + .5);
  }
  crust.computeVertexNormals();
  addInstances(group, crust, new THREE.MeshLambertMaterial(), snow);
  group.name = "Nordmann fir";
  return { group, tips };
}
