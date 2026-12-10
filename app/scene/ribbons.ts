import * as THREE from "three";

// A wired ribbon is pinned deep between two branches. Its loose middle
// billows out and its edges roll, so each fold catches light differently.
export function makeRibbon(findTip: (bearing: number, height: number) => THREE.Vector3) {
  const folds = 18;
  const pins = Array.from({ length: folds + 1 }, (_, i) => {
    const t = i / folds;
    const angle = -1.15 + t * Math.PI * 5.6 + .14 * Math.sin(i * 1.7);
    const tip = findTip(angle, 5.14 - 4.24 * t);
    const offset = Math.atan2(tip.x, tip.z) - angle;
    return {
      angle: angle + Math.atan2(Math.sin(offset), Math.cos(offset)),
      radius: Math.hypot(tip.x, tip.z),
      height: tip.y,
    };
  });

  function centerAt(t: number) {
    const segment = Math.min(folds - 1, Math.floor(t * folds));
    const a = pins[segment], b = pins[segment + 1];
    const s = t * folds - segment;
    const billow = Math.sin(s * Math.PI);
    const bearing = THREE.MathUtils.lerp(a.angle, b.angle, s);
    // Keep the folds clear of outer needles so the silk reads continuously around the crown.
    const radius = THREE.MathUtils.lerp(a.radius, b.radius, s)
      - .035 + (.15 + .045 * Math.sin(segment * 2.3)) * billow;
    const y = THREE.MathUtils.lerp(a.height, b.height, s) - (.07 + .06 * t) * billow;
    return new THREE.Vector3(Math.sin(bearing) * radius, y, Math.cos(bearing) * radius);
  }

  const crossSection = [-1, -.86, -.64, -.36, -.09, .2, .48, .7, .86, 1];
  const width = crossSection.length;
  const positions: number[] = [], colors: number[] = [], velvetFaces: number[] = [], edgeFaces: number[] = [];
  const rows = folds * 20;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const center = centerAt(t);
    const tangent = centerAt(Math.min(1, t + .0003)).sub(centerAt(Math.max(0, t - .0003))).normalize();
    const radial = new THREE.Vector3(center.x, 0, center.z).normalize();
    const phase = t * folds * Math.PI;
    const billow = Math.sin(phase) ** 2;
    const twist = .78 * Math.sin(phase * 2 + .25) + .28 * Math.sin(phase * .78);
    const across = new THREE.Vector3().crossVectors(tangent, radial).normalize();
    across.applyAxisAngle(tangent, twist);
    // Slimmer silk reads as a ribbon tucked into the boughs rather than a wide band.
    const halfWidth = (.046 + .026 * t) * (.58 + .42 * Math.sqrt(billow));
    for (let j = 0; j < width; j++) {
      const u = crossSection[j];
      const ripple = Math.cos(2.35 * Math.PI * u + .65 * Math.sin(phase * 2));
      const pleat = (.022 * (1 - u * u) + .009 * ripple) * (.52 + .48 * billow);
      const p = center.clone().addScaledVector(across, u * halfWidth).addScaledVector(radial, pleat);
      positions.push(p.x, p.y, p.z);
      const shade = (.66 + .29 * billow) * (.89 + .11 * ripple);
      colors.push(shade, shade, shade);
      if (row < rows && j < width - 1) {
        const a = row * width + j;
        const indices = j === 0 || j === width - 2 ? edgeFaces : velvetFaces;
        indices.push(a, a + width, a + 1, a + width, a + width + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex([...velvetFaces, ...edgeFaces]);
  geometry.addGroup(0, velvetFaces.length, 0);
  geometry.addGroup(velvetFaces.length, edgeFaces.length, 1);
  geometry.computeVertexNormals();

  const velvet = new THREE.MeshPhysicalMaterial({
    color: 0x7a1530,
    roughness: .66,
    sheen: .7,
    sheenColor: 0xb4505f,
    sheenRoughness: .48,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  const selvage = new THREE.MeshStandardMaterial({
    color: 0xf0d290,
    metalness: .74,
    roughness: .24,
    side: THREE.DoubleSide,
  });
  const ribbon = new THREE.Mesh(geometry, [velvet, selvage]);
  ribbon.name = "Gold-edged velvet ribbon";
  return ribbon;
}

// A fine champagne-gold pearl strand drapes in scalloped swags opposite the ribbon.
export function makeBeadGarland(findTip: (bearing: number, height: number) => THREE.Vector3) {
  const swags = 24;
  const beadsPerSwag = 17;
  const total = swags * beadsPerSwag;
  const anchors = Array.from({ length: swags + 1 }, (_, i) => {
    const t = i / swags;
    const angle = 1.95 + t * Math.PI * 6.4;
    const tip = findTip(angle, 5.20 - 4.30 * t);
    const offset = Math.atan2(tip.x, tip.z) - angle;
    return {
      angle: angle + Math.atan2(Math.sin(offset), Math.cos(offset)),
      radius: Math.hypot(tip.x, tip.z) + .045,
      height: tip.y,
    };
  });

  const beadMaterial = new THREE.MeshStandardMaterial({
    color: 0xf0d7a0,
    metalness: .82,
    roughness: .22,
  });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), beadMaterial, total);
  mesh.name = "Champagne pearl garland";
  const dummy = new THREE.Object3D();
  const pearlTint = new THREE.Color();
  const goldA = new THREE.Color(0xf6dfb0);
  const goldB = new THREE.Color(0xd1a760);

  let index = 0;
  for (let s = 0; s < swags; s++) {
    const a = anchors[s];
    const b = anchors[s + 1];
    const sag = .11 + .09 * (s / swags);
    for (let k = 0; k < beadsPerSwag; k++) {
      const u = (k + .5) / beadsPerSwag;
      const drape = Math.sin(u * Math.PI);
      const bearing = THREE.MathUtils.lerp(a.angle, b.angle, u);
      const radius = THREE.MathUtils.lerp(a.radius, b.radius, u) + .065 * drape;
      const y = THREE.MathUtils.lerp(a.height, b.height, u) - sag * drape;
      const isAccent = k === Math.floor(beadsPerSwag / 2);
      const size = isAccent ? .0195 : (k % 2 === 0 ? .0135 : .0105);
      dummy.position.set(Math.sin(bearing) * radius, y, Math.cos(bearing) * radius);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, pearlTint.copy(isAccent ? goldA : goldB).lerp(goldA, .35 + .45 * drape));
      index++;
    }
  }
  return mesh;
}
