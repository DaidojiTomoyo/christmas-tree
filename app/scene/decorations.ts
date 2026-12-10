import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { makeBeadGarland, makeRibbon } from "./ribbons";
import { DEFAULT_LIGHT_PALETTE, DEFAULT_LIGHT_PATTERN, type LightPalette, type LightPattern } from "./settings";

const TAU = Math.PI * 2;
export const STAR_HEIGHT = 5.74;

const PALETTE_LIGHT_COLORS: Record<LightPalette, THREE.Color> = {
  warm: new THREE.Color(1.0, 0.54, 0.18),
  rose: new THREE.Color(1.0, 0.44, 0.68),
  frost: new THREE.Color(0.56, 0.84, 1.0),
  festive: new THREE.Color(1.0, 0.58, 0.28),
};

const ROSE_BULBS = [
  new THREE.Color(1.0, 0.22, 0.52), // deep rose pink
  new THREE.Color(1.0, 0.66, 0.36), // champagne rose-gold
  new THREE.Color(0.98, 0.42, 0.72), // sakura blush
  new THREE.Color(0.82, 0.34, 0.96), // soft orchid violet
];

const FESTIVE_BULBS = [
  new THREE.Color(1.0, 0.05, 0.14), // deep vintage ruby
  new THREE.Color(1.0, 0.56, 0.03), // rich honey amber
  new THREE.Color(0.03, 0.90, 0.34), // vivid emerald glass
  new THREE.Color(0.08, 0.44, 1.0), // royal sapphire blue
  new THREE.Color(0.98, 0.12, 0.52), // cranberry magenta
  new THREE.Color(0.05, 0.84, 0.92), // aqua crystal
];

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
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 42);
  const vertices = geometry.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const rib = 1 + .098 * Math.cos(8 * Math.atan2(z, x) + y * 1.15);
    vertices.setXYZ(i, x * rib, y, z * rib);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function pineConeGeometry() {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const darkWood = new THREE.Color("#3b2619");
  const warmScale = new THREE.Color("#6b4931");
  const frostTip = new THREE.Color("#d0dce0");
  const tint = new THREE.Color();

  const rings = 6;
  const perRing = 8;
  let offset = 0;
  for (let r = 0; r < rings; r++) {
    const v = r / (rings - 1);
    const yBase = .85 - v * 1.75;
    const rad = Math.sin((.18 + v * .74) * Math.PI) * .68;
    const twist = (r % 2) * (Math.PI / perRing);
    for (let k = 0; k < perRing; k++) {
      const a = twist + (k / perRing) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = -sa, tz = ca;
      const w = .24 * (1 - .25 * Math.abs(v - .45));
      const out = rad + .28 * (1 - .22 * v);
      const tipY = yBase - .26 * (1 - .4 * v);
      const frosted = v < .62 ? .52 : .16;

      // Four vertices forming a cupped diamond-shaped cone scale.
      const pts: [number, number, number, number][] = [
        [ca * rad * .55, yBase + .16, sa * rad * .55, 0],
        [ca * rad + tx * w, yBase - .02, sa * rad + tz * w, .45],
        [ca * out, tipY, sa * out, 1],
        [ca * rad - tx * w, yBase - .02, sa * rad - tz * w, .45],
      ];
      for (const [px, py, pz, e] of pts) {
        positions.push(px, py, pz);
        tint.copy(darkWood).lerp(warmScale, e);
        if (e > .85) tint.lerp(frostTip, frosted);
        colors.push(tint.r, tint.g, tint.b);
      }
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
      offset += 4;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function smallStarCharm() {
  const positions: number[] = [];
  const rim: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * .5 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 1 : .42;
    rim.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = 0; i < 10; i++) {
    const [ax, ay] = rim[i];
    const [bx, by] = rim[(i + 1) % 10];
    positions.push(0, 0, .34, ax, ay, 0, bx, by, 0);
    positions.push(0, 0, -.34, bx, by, 0, ax, ay, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// A slatted oak & antique-brass planter collar plus wrapped velvet/linen gift boxes
// anchor the solid tree across street plazas, snow paths, and the parlor rug.
function addTreeBaseAndGifts(group: THREE.Group) {
  const baseGroup = new THREE.Group();
  baseGroup.name = "Tree collar and gifts";

  const darkOak = new THREE.MeshStandardMaterial({ color: 0x3b271c, roughness: .78, metalness: .04 });
  const warmOak = new THREE.MeshStandardMaterial({ color: 0x4c3323, roughness: .72, metalness: .04 });
  const antiqueBrass = new THREE.MeshStandardMaterial({ color: 0xc9a35d, metalness: .78, roughness: .28 });
  const snowRimMat = new THREE.MeshStandardMaterial({ color: 0xbacbd2, roughness: .92, metalness: .02 });

  // Inner tapered planter tub
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(.43, .36, .46, 28), darkOak);
  tub.position.y = .23;
  baseGroup.add(tub);

  // Subtle vertical oak staves around the barrel
  const staveCount = 18;
  const staves = new THREE.InstancedMesh(new THREE.BoxGeometry(.125, .45, .028), warmOak, staveCount);
  const dummy = new THREE.Object3D();
  const staveColor = new THREE.Color();
  for (let i = 0; i < staveCount; i++) {
    const a = (i / staveCount) * TAU;
    const r = .396;
    dummy.position.set(Math.sin(a) * r, .23, Math.cos(a) * r);
    dummy.rotation.set(-.145, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    staves.setMatrixAt(i, dummy.matrix);
    staveColor.setScalar(.84 + .26 * (.5 + .5 * Math.sin(i * 4.7)));
    staves.setColorAt(i, staveColor);
  }
  baseGroup.add(staves);

  // Two beveled antique-brass hoop bands + top lip
  for (const [y, r, h] of [[.095, .392, .034], [.355, .432, .036]] as const) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r + .004, r, h, 32, 1, true), antiqueBrass);
    band.position.y = y;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + .002, h * .46, 8, 36), antiqueBrass);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    baseGroup.add(band, ring);
  }
  const topLip = new THREE.Mesh(new THREE.TorusGeometry(.425, .026, 10, 36), antiqueBrass);
  topLip.rotation.x = Math.PI / 2;
  topLip.position.y = .456;
  baseGroup.add(topLip);

  // Soft mound of soil/frost inside the collar around the trunk
  const mound = new THREE.Mesh(new THREE.SphereGeometry(.41, 20, 10, 0, TAU, 0, Math.PI * .46), snowRimMat);
  mound.scale.set(1, .28, 1);
  mound.position.y = .40;
  baseGroup.add(mound);

  // Curated ring of wrapped holiday gift boxes nestled beneath the bough skirt
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, .04);
  const strapGeo = new THREE.BoxGeometry(1, 1, 1);
  const loopGeo = new THREE.TorusGeometry(.055, .014, 7, 16);
  const knotGeo = new THREE.SphereGeometry(.021, 8, 6);

  const gifts: ReadonlyArray<{
    angle: number;
    dist: number;
    w: number;
    h: number;
    d: number;
    rot: number;
    wrap: number;
    ribbon: number;
    glossy?: boolean;
  }> = [
    { angle: .28, dist: .82, w: .44, h: .31, d: .36, rot: .42, wrap: 0x861e33, ribbon: 0xe6c47e },
    { angle: .98, dist: .96, w: .34, h: .23, d: .32, rot: -.28, wrap: 0xe8dfd0, ribbon: 0x8f1d33 },
    { angle: 1.56, dist: .78, w: .40, h: .38, d: .34, rot: .18, wrap: 0x204738, ribbon: 0xe4c27c },
    { angle: 2.28, dist: .94, w: .46, h: .26, d: .35, rot: -.52, wrap: 0xc29e62, ribbon: 0x7b1a2f, glossy: true },
    { angle: 2.95, dist: .80, w: .36, h: .34, d: .34, rot: .31, wrap: 0x243a52, ribbon: 0xebd197 },
    { angle: 3.68, dist: .92, w: .42, h: .24, d: .38, rot: -.18, wrap: 0x7d1c30, ribbon: 0xe8d9be },
    { angle: 4.42, dist: .82, w: .35, h: .36, d: .32, rot: .62, wrap: 0xded3c1, ribbon: 0x2a5443 },
    { angle: 5.14, dist: .98, w: .45, h: .27, d: .34, rot: -.38, wrap: 0x214536, ribbon: 0xdab26b },
    { angle: 5.76, dist: .76, w: .29, h: .20, d: .27, rot: .22, wrap: 0x9c4d44, ribbon: 0xf0d69b, glossy: true },
    // Two small accent boxes resting in the foreground gap
    { angle: .62, dist: 1.18, w: .24, h: .17, d: .22, rot: .74, wrap: 0x253d56, ribbon: 0xe8c780 },
    { angle: 4.02, dist: 1.16, w: .26, h: .18, d: .24, rot: -.64, wrap: 0xc8a469, ribbon: 0x881d32, glossy: true },
  ];

  const wrapMatCache = new Map<number, THREE.MeshPhysicalMaterial>();
  const ribbonMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const getWrap = (hex: number, glossy?: boolean) => {
    const key = hex + (glossy ? 0x1000000 : 0);
    let mat = wrapMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: glossy ? .34 : .64,
        metalness: glossy ? .38 : .04,
        sheen: glossy ? .2 : .55,
        sheenColor: new THREE.Color(hex).lerp(new THREE.Color(0xffffff), .35),
        sheenRoughness: .55,
      });
      wrapMatCache.set(key, mat);
    }
    return mat;
  };
  const getRibbon = (hex: number) => {
    let mat = ribbonMatCache.get(hex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: hex,
        metalness: .52,
        roughness: .28,
      });
      ribbonMatCache.set(hex, mat);
    }
    return mat;
  };

  for (const g of gifts) {
    const parcel = new THREE.Group();
    parcel.position.set(Math.sin(g.angle) * g.dist, 0, Math.cos(g.angle) * g.dist);
    parcel.rotation.y = g.rot;

    const wrapMat = getWrap(g.wrap, g.glossy);
    const ribMat = getRibbon(g.ribbon);

    const bodyH = g.h * .80;
    const lidH = g.h * .23;
    const body = new THREE.Mesh(boxGeo, wrapMat);
    body.scale.set(g.w, bodyH, g.d);
    body.position.y = bodyH * .5;
    parcel.add(body);

    const lid = new THREE.Mesh(boxGeo, wrapMat);
    lid.scale.set(g.w + .026, lidH, g.d + .026);
    lid.position.y = g.h - lidH * .5;
    parcel.add(lid);

    // Cross-wrapped satin ribbon bands
    const bandW = Math.min(g.w, g.d) * .17;
    const bandX = new THREE.Mesh(strapGeo, ribMat);
    bandX.scale.set(g.w + .034, g.h + .009, bandW);
    bandX.position.y = g.h * .5 + .002;
    const bandZ = new THREE.Mesh(strapGeo, ribMat);
    bandZ.scale.set(bandW, g.h + .011, g.d + .034);
    bandZ.position.y = g.h * .5 + .003;
    parcel.add(bandX, bandZ);

    // Sculpted 4-loop ribbon bow on top of lid
    const bowScale = Math.min(1.15, Math.max(.68, Math.min(g.w, g.d) * 2.6));
    const knot = new THREE.Mesh(knotGeo, ribMat);
    knot.position.y = g.h + .016 * bowScale;
    knot.scale.setScalar(bowScale);
    parcel.add(knot);
    for (let l = 0; l < 4; l++) {
      const loop = new THREE.Mesh(loopGeo, ribMat);
      const a = l * (Math.PI / 2) + .45;
      loop.position.set(Math.cos(a) * .036 * bowScale, g.h + .028 * bowScale, Math.sin(a) * .036 * bowScale);
      loop.rotation.set(Math.sin(a) * .48, -a, Math.cos(a) * .48);
      loop.scale.set(bowScale * 1.15, bowScale * .78, bowScale * .62);
      parcel.add(loop);
    }

    baseGroup.add(parcel);
  }

  group.add(baseGroup);
}

function addBaubles(group: THREE.Group, tips: THREE.Vector3[]) {
  const count = 66;
  const lacquer = new THREE.MeshPhysicalMaterial({
    metalness: .56,
    roughness: .19,
    clearcoat: 1.0,
    clearcoatRoughness: .09,
  });
  const pearlMat = new THREE.MeshPhysicalMaterial({
    metalness: .18,
    roughness: .38,
    clearcoat: .42,
    clearcoatRoughness: .28,
    sheen: .4,
    sheenColor: 0xfff1d6,
  });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4ae68, metalness: .76, roughness: .26 });
  const coneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide });

  const glass = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 22, 16), lacquer, count);
  const pearls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 14), pearlMat, count);
  const finials = new THREE.InstancedMesh(flutedFinial(), lacquer, count);
  const cones = new THREE.InstancedMesh(pineConeGeometry(), coneMat, count);
  const charms = new THREE.InstancedMesh(smallStarCharm(), brass, count);

  const gilding = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1.012, 28, 2, 0, TAU, Math.PI * .472, Math.PI * .056),
    brass,
    count,
  );
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.72, 1, 1, 12), brass, count);
  const loops = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.10, 4, 12), brass, count);
  const threads = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.0018, 0.0018, 1, 4),
    new THREE.MeshStandardMaterial({ color: 0x7e623f, roughness: 0.6 }),
    count,
  );

  const dummy = new THREE.Object3D();
  const palette = [0xb32038, 0xdfb46c, 0x991628, 0x7a172e, 0xf0d8a8, 0xc0283c, 0x22684b, 0xc49c64];
  const pearlPalette = [0xf2e6d2, 0xe8cfb0, 0xcd9f96, 0xdfcb9a];
  const previous: THREE.Vector3[] = [];
  let placed = 0, globes = 0, matteCount = 0, drops = 0, coneCount = 0, charmCount = 0, bands = 0;

  // A golden-angle sequence avoids aligning the ornaments in horizontal tiers.
  for (let i = 0; i < count; i++) {
    const order = (i + 0.5) / count;
    const y = 0.85 + 4.28 * (1 - Math.sqrt(1 - order));
    const angle = i * 2.39996 + 0.21 * Math.sin(1.77 * i);
    const position = branchAnchor(tips, angle, y);
    if (previous.some((p) => p.distanceToSquared(position) < 0.212 ** 2)) continue;
    previous.push(position);

    const mod = i % 11;
    const isFinial = mod === 1 || mod === 6;
    const isCone = mod === 4 && order < .82;
    const isCharm = mod === 9;
    const isPearl = mod === 2 || mod === 7;

    const size = (.082 + .038 * (.5 + .5 * Math.sin(i * 9.617))) * (1 - order * .25);
    const drop = 0.042 + 0.025 * (0.5 + 0.5 * Math.sin(i * 3.27));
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

    if (isCone) {
      const h = size * 1.18;
      dummy.position.y -= h * .82 + capHeight / 2;
      dummy.rotation.set(.08 * Math.sin(i * 3.1), angle, .06 * Math.cos(i * 2.3));
      dummy.scale.set(size * .92, h, size * .92);
      dummy.updateMatrix();
      cones.setMatrixAt(coneCount++, dummy.matrix);
    } else if (isCharm) {
      const s = size * 1.08;
      dummy.position.y -= s * .88 + capHeight / 2;
      dummy.rotation.set(0, angle + .35, 0);
      dummy.scale.set(s, s, s * .72);
      dummy.updateMatrix();
      charms.setMatrixAt(charmCount++, dummy.matrix);
    } else if (isFinial) {
      const height = size * 1.24;
      dummy.position.y -= height + capHeight / 2;
      dummy.rotation.set(0, angle, 0);
      dummy.scale.set(size, height, size);
      dummy.updateMatrix();
      finials.setMatrixAt(drops, dummy.matrix);
      finials.setColorAt(drops++, new THREE.Color(i % 3 ? 0xe7c27c : 0xb82c42));
    } else if (isPearl) {
      dummy.position.y -= size + capHeight / 2;
      dummy.rotation.set(0, angle, 0);
      dummy.scale.setScalar(size * .98);
      dummy.updateMatrix();
      pearls.setMatrixAt(matteCount, dummy.matrix);
      pearls.setColorAt(matteCount++, new THREE.Color(pearlPalette[matteCount % pearlPalette.length]));
      if (matteCount % 2 === 0) gilding.setMatrixAt(bands++, dummy.matrix);
    } else {
      dummy.position.y -= size + capHeight / 2;
      dummy.rotation.set(0, angle, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      glass.setMatrixAt(globes, dummy.matrix);
      glass.setColorAt(globes++, new THREE.Color(palette[(i * 3) % palette.length]));
      if (i % 3 === 0) gilding.setMatrixAt(bands++, dummy.matrix);
    }
    placed++;
  }

  glass.count = globes;
  pearls.count = matteCount;
  finials.count = drops;
  cones.count = coneCount;
  charms.count = charmCount;
  gilding.count = bands;
  caps.count = loops.count = threads.count = placed;
  group.add(glass, pearls, finials, cones, charms, gilding, caps, loops, threads);
}

function makeStar() {
  const positions: number[] = [];
  const colors: number[] = [];
  const rim: THREE.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI * 0.5 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 0.34 : 0.138;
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
      const innerA = vertex(start, 0.93, 0.044 * sign);
      const innerB = vertex(end, 0.93, 0.044 * sign);
      const outerA = vertex(start, 1, 0.022 * sign);
      const outerB = vertex(end, 1, 0.022 * sign);
      face(new THREE.Vector3(0, 0, 0.175 * sign), innerA, innerB, i % 2 ? 0xd9a446 : 0xffe494);
      face(outerA, outerB, innerA, 0xfad07a);
      face(outerB, innerB, innerA, 0xffe69c);
    }
    face(vertex(a, 1, -0.022), vertex(b, 1, -0.022), vertex(a, 1, 0.022), 0xc99640);
    face(vertex(b, 1, -0.022), vertex(b, 1, 0.022), vertex(a, 1, 0.022), 0xc99640);
  }

  // Five delicate secondary sunburst rays nestled in the inner star notches.
  for (let i = 0; i < 5; i++) {
    const midAngle = Math.PI * 0.5 + ((i * 2 + 1) * Math.PI) / 5;
    const spread = 0.11;
    const tip = new THREE.Vector3(Math.cos(midAngle) * .228, Math.sin(midAngle) * .228, 0);
    const left = new THREE.Vector3(Math.cos(midAngle - spread) * .12, Math.sin(midAngle - spread) * .12, 0);
    const right = new THREE.Vector3(Math.cos(midAngle + spread) * .12, Math.sin(midAngle + spread) * .12, 0);
    for (const sign of [1, -1]) {
      const ridge = new THREE.Vector3(Math.cos(midAngle) * .145, Math.sin(midAngle) * .145, .042 * sign);
      const a = sign === 1 ? left : right;
      const b = sign === 1 ? right : left;
      face(ridge, a, tip, 0xffe9a6);
      face(ridge, tip, b, 0xdfad52);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.74,
    roughness: 0.20,
    emissive: 0xffb347,
    emissiveIntensity: 0.18,
  });
  const star = new THREE.Mesh(geometry, material);
  star.scale.setScalar(.82);
  star.position.y = STAR_HEIGHT;
  star.rotation.y = 0.13;
  return star;
}

function makeStarMount() {
  const pts: THREE.Vector3[] = [];
  const turns = 4.2;
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * TAU;
    const r = THREE.MathUtils.lerp(.046, .016, t);
    pts.push(new THREE.Vector3(Math.cos(a) * r, 5.42 + t * .21, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.Mesh(
    new THREE.TubeGeometry(curve, 52, .0055, 6, false),
    new THREE.MeshStandardMaterial({ color: 0xc9a052, metalness: .76, roughness: .26 }),
  );
}

function makeCable(tips: THREE.Vector3[]) {
  const anchors: THREE.Vector3[] = [];
  const divisions = 54;
  for (let i = 0; i <= divisions; i++) {
    const t = i / divisions;
    const y = THREE.MathUtils.lerp(5.36, 0.75, t);
    const angle = TAU * (0.13 + 5.45 * t);
    const point = branchAnchor(tips, angle, y);
    const radial = new THREE.Vector2(point.x, point.z).normalize();
    point.x -= radial.x * 0.015;
    point.z -= radial.y * 0.015;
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

function makeHalos(
  centers: THREE.Vector3[],
  order: number[],
  diameters: number[],
  initialTints: Float32Array,
  kinds: Float32Array,
) {
  // Camera-facing quads keep the optical halo & star-flare round while the tree rotates.
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0,
  ], 3));
  geometry.setAttribute("center", new THREE.InstancedBufferAttribute(new Float32Array(centers.flatMap(p => p.toArray())), 3));
  geometry.setAttribute("ignition", new THREE.InstancedBufferAttribute(new Float32Array(order), 1));
  geometry.setAttribute("diameter", new THREE.InstancedBufferAttribute(new Float32Array(diameters), 1));
  const tintAttr = new THREE.InstancedBufferAttribute(initialTints, 3);
  geometry.setAttribute("haloTint", tintAttr);
  geometry.setAttribute("haloKind", new THREE.InstancedBufferAttribute(kinds, 1));
  geometry.instanceCount = centers.length;

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { progress: { value: 0 }, elapsed: { value: 0 }, coreWhite: { value: 0.62 }, haloGain: { value: 1.0 }, pattern: { value: 0 }, audioPulse: { value: 0 } },
    vertexShader: `
      attribute vec3 center;
      attribute vec3 haloTint;
      attribute float diameter;
      attribute float ignition;
      attribute float haloKind;
      uniform float progress;
      uniform float elapsed;
      uniform float haloGain;
      uniform float pattern;
      uniform float audioPulse;
      varying vec2 local;
      varying vec3 vTint;
      varying float power;
      varying float vKind;
      void main() {
        local = position.xy * 2.0;
        vTint = haloTint;
        vKind = haloKind;
        float on = smoothstep(ignition, ignition + 0.068, progress);
        float flash = exp(-pow((progress - (ignition + 0.05)) * 16.0, 2.0)) * step(0.001, progress) * (1.0 - smoothstep(0.96, 1.0, progress));
        float phase = ignition * 97.3 + center.x * 13.7 + center.z * 19.1;
        float twinkle = 0.80 + 0.24 * sin(elapsed * (2.1 + fract(phase) * 2.6) + phase);
        float patternScale = 1.0;

        if (haloKind > 1.5) {
          twinkle = 0.90 + 0.14 * sin(elapsed * 2.4);
          if (pattern > 2.5) twinkle = 0.85 + 0.35 * pow(0.5 + 0.5 * sin(elapsed * 3.6), 2.0);
        } else if (pattern < 0.5) {
          // 0: Classic gentle breathing & crisp accent glints
          if (haloKind > 0.5) twinkle = 0.62 + 0.55 * pow(0.5 + 0.5 * sin(elapsed * 3.4 + phase), 2.2);
        } else if (pattern < 1.5) {
          // 1: Dramatic climbing spiral cascade wave from skirt to star
          float climb = 0.5 + 0.5 * sin((1.0 - ignition) * 22.0 - elapsed * 4.8);
          float wave = pow(climb, 2.6);
          twinkle = 0.30 + 1.25 * wave;
          patternScale = 0.86 + 0.42 * wave;
        } else if (pattern < 2.5) {
          // 2: Lively dancing starfield sparkle bursts
          float burst = pow(0.5 + 0.5 * sin(elapsed * (4.6 + fract(phase * 1.7) * 4.2) + phase * 3.1), 5.0);
          twinkle = 0.28 + 1.55 * burst;
          patternScale = 0.82 + 0.52 * burst;
        } else {
          // 3: Theatrical rhythmic double-heartbeat pulse across tiers
          float tierWave = 0.5 + 0.5 * sin(elapsed * 3.8 - center.y * 1.35);
          float beat = pow(tierWave, 2.2);
          twinkle = 0.42 + 1.12 * beat;
          patternScale = 0.90 + 0.34 * beat;
        }

        float audioBoost = audioPulse * (haloKind > 1.5 ? 0.45 : (0.28 + 0.22 * fract(phase * 1.9)));
        power = on * (twinkle + audioBoost) + flash * (haloKind > 1.5 ? 0.85 : 0.38);
        float scale = diameter * (haloKind > 1.5 ? 1.0 : haloGain) * patternScale * (1.0 + audioBoost * 0.42) * (1.0 + flash * (haloKind > 1.5 ? 0.48 : 0.28));
        vec4 eye = modelViewMatrix * vec4(center, 1.0);
        eye.xy += position.xy * scale;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float coreWhite;
      varying vec2 local;
      varying vec3 vTint;
      varying float power;
      varying float vKind;
      void main() {
        float r = dot(local, local);
        if (r >= 1.0) discard;
        float fade = 1.0 - smoothstep(0.46, 0.96, r);
        float core = exp(-r * 62.0);
        float inner = exp(-r * 11.5);
        float outer = exp(-r * 4.0);
        float glow = 0.32 * outer + 0.52 * inner + 0.96 * core;
        if (vKind > 1.5) {
          // Regal topper 4-point diffraction flare + soft diagonal secondary rays + subtle ring
          vec2 a = abs(local);
          float hRay = exp(-a.y * 28.0) * exp(-a.x * 3.0);
          float vRay = exp(-a.x * 28.0) * exp(-a.y * 3.2);
          vec2 d = abs(mat2(0.7071, -0.7071, 0.7071, 0.7071) * local);
          float diag = (exp(-d.y * 36.0) * exp(-d.x * 7.5) + exp(-d.x * 36.0) * exp(-d.y * 7.5)) * 0.44;
          float haloRing = exp(-pow((sqrt(r) - 0.36) * 14.0, 2.0)) * 0.14;
          glow = 0.36 * outer + 0.50 * inner + 0.74 * core + 0.64 * (hRay + vRay) + diag + haloRing;
        } else if (vKind > 0.5) {
          // Subtle crisp sparkle cross on accent bulbs
          vec2 a = abs(local);
          float ray = (exp(-a.y * 24.0) * exp(-a.x * 4.2) + exp(-a.x * 24.0) * exp(-a.y * 4.2)) * 0.46;
          glow += ray;
        }
        float whiten = vKind > 1.5 ? 0.68 : coreWhite;
        vec3 hotCore = mix(vTint, vec3(1.0, 0.97, 0.92), whiten);
        vec3 light = mix(vTint, hotCore, clamp(core * 0.92 + 0.14 * inner, 0.0, 1.0));
        gl_FragColor = vec4(light, power * glow * fade);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, tintAttr };
}

// Each twig receives light from its nearest bulb. Store its position once in
// tree-local space so the highlights remain on the same needles during a turn.
function illuminateBranches(fir: THREE.Group, bulbs: THREE.Vector3[], ignition: number[]) {
  const progress = { value: 0 };
  const lampTint = { value: new THREE.Color(1.58, 0.62, 0.14) };
  const matrix = new THREE.Matrix4();
  const center = new THREE.Vector3();
  const seen = new Set<THREE.Material>();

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

    const material = mesh.material as THREE.Material;
    if (seen.has(material)) return;
    seen.add(material);
    const cacheId = "fir-nearby-lamp-" + material.id;
    material.customProgramCacheKey = () => cacheId;
    material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.lampProgress = progress;
      shader.uniforms.lampTint = lampTint;
      shader.vertexShader = `attribute vec4 nearbyLamp;
        uniform float lampProgress;
        varying float lampLight;
      ` + shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vec3 delta = (instanceMatrix * vec4(transformed, 1.0)).xyz - nearbyLamp.xyz;
        float d2 = dot(delta, delta);
        lampLight = smoothstep(nearbyLamp.w, nearbyLamp.w + .065, lampProgress)
          * (1.0 - smoothstep(.016, .28, d2)) / (1.0 + 72.0 * d2);
      `);
      shader.fragmentShader = "uniform vec3 lampTint;\nvarying float lampLight;\n" + shader.fragmentShader
        .replace("#include <opaque_fragment>", `
          outgoingLight += lampLight * sqrt(max(diffuseColor.rgb, vec3(.01))) * lampTint;
          #include <opaque_fragment>
        `);
    };
  });
  return { progress, lampTint };
}

function makeLightDust(bulbs: THREE.Vector3[], ignition: number[]) {
  const ambientCount = 72;
  const positions = bulbs.flatMap(p => p.toArray());
  const ignitions = [...ignition];
  const modes = new Array(bulbs.length).fill(0);

  for (let i = 0; i < ambientCount; i++) {
    const t = (i + .5) / ambientCount;
    const y = .75 + t * 4.95;
    const r = crownRadius(y) * (.86 + .32 * ((i * .6180339) % 1));
    const a = i * 2.399963;
    positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
    ignitions.push(t);
    modes.push(1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("ignition", new THREE.Float32BufferAttribute(ignitions, 1));
  geometry.setAttribute("mode", new THREE.Float32BufferAttribute(modes, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      progress: { value: 0 },
      elapsed: { value: 0 },
      viewportHeight: { value: 800 },
      dustColor: { value: new THREE.Color(1.0, 0.74, 0.38) },
      bursting: { value: 0 },
    },
    vertexShader: `
      uniform float progress, elapsed, viewportHeight, bursting;
      attribute float ignition;
      attribute float mode;
      varying float intensity;
      void main() {
        vec3 p = position;
        float size = .018;
        if (mode < .5) {
          float life = clamp((progress - ignition) / .20, 0., 1.);
          float seed = ignition * 1376.;
          p.y += life * (.14 + .13 * fract(seed));
          p.xz += vec2(cos(seed), sin(seed)) * life * .11;
          intensity = bursting * sin(life * 3.14159) * .88;
        } else {
          // Gentle eternal warm sparkles drifting upward around the lit canopy.
          float seed = ignition * 913.7;
          float cycle = fract(elapsed * (.09 + .05 * fract(seed)) + ignition);
          p.y += (cycle - .2) * .72;
          float sway = elapsed * (.65 + .4 * fract(seed * 2.1)) + seed;
          p.xz += vec2(cos(sway), sin(sway * .85)) * (.06 + .09 * cycle);
          float twinkle = .45 + .55 * sin(elapsed * 2.8 + seed * 3.0);
          intensity = smoothstep(.18, .92, progress) * sin(cycle * 3.14159) * twinkle * .58;
          size = .016 + .012 * fract(seed * 1.7);
        }
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(size * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.4, 6.2);
      }`,
    fragmentShader: `
      uniform vec3 dustColor;
      varying float intensity;
      void main() {
        if (intensity < .004) discard;
        float d = length(gl_PointCoord - .5);
        float disc = exp(-d * d * 24.0) * (1. - smoothstep(.28, .50, d));
        gl_FragColor = vec4(dustColor, intensity * disc);
      }`,
  });
  const dust = new THREE.Points(geometry, material);
  const viewport = new THREE.Vector2();
  dust.onBeforeRender = renderer => {
    material.uniforms.viewportHeight.value = renderer.getDrawingBufferSize(viewport).y;
  };
  dust.frustumCulled = false;
  dust.renderOrder = 3;
  return dust;
}

export function createDecorations(tips: THREE.Vector3[], fir: THREE.Group) {
  const group = new THREE.Group();
  const findTip = (angle: number, y: number) => branchAnchor(tips, angle, y);

  addTreeBaseAndGifts(group);
  group.add(makeRibbon(findTip));
  group.add(makeBeadGarland(findTip));

  const star = makeStar();
  group.add(star, makeStarMount());
  addBaubles(group, tips);

  const cable = makeCable(tips);
  const cord = new THREE.Mesh(
    new THREE.TubeGeometry(cable, 260, 0.0046, 5, false),
    new THREE.MeshStandardMaterial({ color: 0x262e23, roughness: 0.72 }),
  );
  group.add(cord);

  const outerCount = 172;
  const innerCount = 60;
  const count = outerCount + innerCount;
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    count,
  );
  const warmGlass = new THREE.Color(0x9c8966).multiplyScalar(0.36);
  const paint = new THREE.Color();
  const dummy = new THREE.Object3D();
  const centers: THREE.Vector3[] = [];
  const ignition: number[] = [];
  const diameters: number[] = [];
  const kinds = new Float32Array(count + 1);

  for (let i = 0; i < outerCount; i++) {
    const distance = (i + 0.5) / outerCount;
    const p = cable.getPointAt(distance);
    const lean = Math.sin(i * 15.23);
    dummy.rotation.set(lean * 0.42, i * 2.39, Math.cos(i * 3.21) * 0.45);
    dummy.position.copy(p);
    dummy.position.y += 0.018;
    dummy.scale.set(0.0125, 0.0245, 0.0125);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
    bulbs.setColorAt(i, warmGlass);
    centers.push(dummy.position.clone());
    ignition.push(distance * 0.90);
    const sparkle = i % 7 === 0;
    diameters.push((sparkle ? 0.24 : 0.16) + 0.055 * (0.5 + 0.5 * Math.sin(i * 7.42)));
    kinds[i] = sparkle ? 1 : 0;
  }

  // Deeper interior fairy bulbs give the conifer rich depth from inside its boughs.
  for (let i = 0; i < innerCount; i++) {
    const t = (i + 0.5) / innerCount;
    const y = THREE.MathUtils.lerp(5.15, 0.90, t);
    const angle = i * 2.399963 + 0.7;
    const r = crownRadius(y) * (0.52 + 0.24 * (0.5 + 0.5 * Math.sin(i * 5.71)));
    dummy.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    dummy.rotation.set(0.2, angle, 0.2);
    dummy.scale.set(0.013, 0.022, 0.013);
    dummy.updateMatrix();
    const idx = outerCount + i;
    bulbs.setMatrixAt(idx, dummy.matrix);
    bulbs.setColorAt(idx, warmGlass);
    centers.push(dummy.position.clone());
    ignition.push(t * 0.88 + 0.03);
    diameters.push(0.22 + 0.06 * (0.5 + 0.5 * Math.cos(i * 3.9)));
    kinds[idx] = 0;
  }

  group.add(bulbs);
  const { progress: branchLights, lampTint } = illuminateBranches(fir, centers, ignition);
  const dust = makeLightDust(centers, ignition);
  group.add(dust);

  centers.push(new THREE.Vector3(0, STAR_HEIGHT, 0));
  ignition.push(0);
  diameters.push(1.54);
  kinds[count] = 2;

  const haloTints = new Float32Array((count + 1) * 3);
  const bulbLitColors = Array.from({ length: count }, () => new THREE.Color());
  const { mesh: halos, tintAttr } = makeHalos(centers, ignition, diameters, haloTints, kinds);
  group.add(halos);

  let palette: LightPalette = DEFAULT_LIGHT_PALETTE;
  let dirtyColors = true;
  const starEmissive = new THREE.Color(0xffb347);
  const warmColorA = new THREE.Color(1.0, 0.52, 0.14);
  const warmColorB = new THREE.Color(1.0, 0.34, 0.06);
  const frostColorA = new THREE.Color(0.18, 0.68, 1.0);
  const frostColorB = new THREE.Color(0.62, 0.88, 1.0);

  function applyPalette(next: LightPalette) {
    palette = next;
    const bulbBoost = palette === "festive" ? 1.55 : palette === "rose" ? 1.74 : palette === "frost" ? 1.95 : 2.35;
    halos.material.uniforms.coreWhite.value = palette === "festive" ? 0.16 : palette === "rose" ? 0.24 : palette === "frost" ? 0.34 : 0.54;
    halos.material.uniforms.haloGain.value = palette === "festive" ? 1.32 : palette === "rose" ? 1.24 : palette === "frost" ? 1.14 : 1.02;

    for (let i = 0; i < count; i++) {
      let c: THREE.Color;
      if (palette === "warm") {
        c = paint.copy(warmColorA).lerp(warmColorB, (i % 5) * 0.14);
      } else if (palette === "rose") {
        c = paint.copy(ROSE_BULBS[i % ROSE_BULBS.length]);
      } else if (palette === "frost") {
        c = paint.copy(frostColorA).lerp(frostColorB, (i % 4) * 0.25);
      } else {
        c = paint.copy(FESTIVE_BULBS[i % FESTIVE_BULBS.length]);
      }
      bulbLitColors[i].copy(c).multiplyScalar(bulbBoost);
      haloTints[i * 3] = c.r;
      haloTints[i * 3 + 1] = c.g;
      haloTints[i * 3 + 2] = c.b;
    }

    if (palette === "frost") {
      haloTints[count * 3] = 0.42;
      haloTints[count * 3 + 1] = 0.82;
      haloTints[count * 3 + 2] = 1.0;
      starEmissive.setRGB(0.45, 0.82, 1.0);
      lampTint.value.setRGB(0.28, 0.92, 1.72);
      dust.material.uniforms.dustColor.value.setRGB(0.58, 0.88, 1.0);
    } else if (palette === "rose") {
      haloTints[count * 3] = 1.0;
      haloTints[count * 3 + 1] = 0.52;
      haloTints[count * 3 + 2] = 0.74;
      starEmissive.setRGB(1.0, 0.56, 0.74);
      lampTint.value.setRGB(1.66, 0.44, 0.76);
      dust.material.uniforms.dustColor.value.setRGB(1.0, 0.66, 0.82);
    } else if (palette === "festive") {
      haloTints[count * 3] = 1.0;
      haloTints[count * 3 + 1] = 0.64;
      haloTints[count * 3 + 2] = 0.16;
      starEmissive.setRGB(1.0, 0.68, 0.18);
      lampTint.value.setRGB(1.58, 0.62, 0.44);
      dust.material.uniforms.dustColor.value.setRGB(1.0, 0.72, 0.42);
    } else {
      haloTints[count * 3] = 1.0;
      haloTints[count * 3 + 1] = 0.58;
      haloTints[count * 3 + 2] = 0.16;
      starEmissive.setRGB(1.0, 0.66, 0.20);
      lampTint.value.setRGB(1.72, 0.64, 0.12);
      dust.material.uniforms.dustColor.value.setRGB(1.0, 0.74, 0.34);
    }
    star.material.emissive.copy(starEmissive);
    tintAttr.needsUpdate = true;
    dirtyColors = true;
  }

  applyPalette(DEFAULT_LIGHT_PALETTE);
  function setPattern(next: LightPattern) {
    halos.material.uniforms.pattern.value =
      next === "cascade" ? 1 : next === "sparkle" ? 2 : next === "pulse" ? 3 : 0;
  }
  setPattern(DEFAULT_LIGHT_PATTERN);

  let previousProgress = -1;
  return {
    group,
    setPalette: applyPalette,
    setPattern,
    getLightColor() {
      return PALETTE_LIGHT_COLORS[palette];
    },
    update(progress: number, elapsed: number, audioPulse = 0) {
      halos.material.uniforms.elapsed.value = elapsed;
      halos.material.uniforms.audioPulse.value = audioPulse;
      dust.material.uniforms.elapsed.value = elapsed;
      dust.visible = progress > 0.001;
      if (progress > 0) {
        const starBreath = 0.94 + 0.06 * Math.sin(elapsed * 2.1) + audioPulse * 0.36;
        star.material.emissiveIntensity = (0.16 + 0.74 * THREE.MathUtils.smoothstep(progress, 0, 0.095)) * starBreath;
      } else {
        star.material.emissiveIntensity = 0.16;
      }
      if (progress === previousProgress && !dirtyColors) {
        dust.material.uniforms.bursting.value = 0;
        return;
      }
      dust.material.uniforms.bursting.value = progress > previousProgress && progress > 0 && progress < 1 ? 1 : 0;
      dust.material.uniforms.progress.value = progress;
      previousProgress = progress;
      dirtyColors = false;
      branchLights.value = progress;
      halos.material.uniforms.progress.value = progress;
      halos.visible = progress > 0;
      for (let i = 0; i < count; i++) {
        const light = THREE.MathUtils.smoothstep(progress, ignition[i], ignition[i] + 0.065);
        bulbs.setColorAt(i, paint.lerpColors(warmGlass, bulbLitColors[i], light));
      }
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    },
  };
}
