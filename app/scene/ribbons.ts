import * as THREE from "three";

// A wired ribbon is pinned deep between two branches. Its loose middle
// billows out and its edges roll, so each fold catches light differently.
export function makeRibbon(findTip: (bearing: number, height: number) => THREE.Vector3) {
  const folds = 17;
  const pins = Array.from({ length: folds + 1 }, (_, i) => {
    const t = i / folds;
    const angle = -1.15 + t * Math.PI * 5.4 + .15 * Math.sin(i * 1.7);
    const tip = findTip(angle, 5.12 - 4.26 * t);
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
    const radius = THREE.MathUtils.lerp(a.radius, b.radius, s)
      - .105 + (.19 + .065 * Math.sin(segment * 2.3)) * billow;
    const y = THREE.MathUtils.lerp(a.height, b.height, s) - (.09 + .075 * t) * billow;
    return new THREE.Vector3(Math.sin(bearing) * radius, y, Math.cos(bearing) * radius);
  }

  const crossSection = [-1, -.87, -.64, -.36, -.09, .2, .48, .7, .87, 1];
  const width = crossSection.length;
  const positions: number[] = [], colors: number[] = [], velvetFaces: number[] = [], edgeFaces: number[] = [];
  const rows = folds * 18;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const center = centerAt(t);
    const tangent = centerAt(Math.min(1, t + .0003)).sub(centerAt(Math.max(0, t - .0003))).normalize();
    const radial = new THREE.Vector3(center.x, 0, center.z).normalize();
    const phase = t * folds * Math.PI;
    const billow = Math.sin(phase) ** 2;
    const twist = .84 * Math.sin(phase * 2 + .25) + .32 * Math.sin(phase * .78);
    const across = new THREE.Vector3().crossVectors(tangent, radial).normalize();
    across.applyAxisAngle(tangent, twist);
    const halfWidth = (.067 + .037 * t) * (.48 + .52 * Math.sqrt(billow));
    for (let j = 0; j < width; j++) {
      const u = crossSection[j];
      const ripple = Math.cos(2.35 * Math.PI * u + .65 * Math.sin(phase * 2));
      const pleat = (.029 * (1 - u * u) + .011 * ripple) * (.50 + .50 * billow);
      const p = center.clone().addScaledVector(across, u * halfWidth).addScaledVector(radial, pleat);
      positions.push(p.x, p.y, p.z);
      const shade = (.63 + .28 * billow) * (.89 + .11 * ripple);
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
    color: 0x821b32, roughness: .69, sheen: .61, sheenColor: 0x9e4252,
    sheenRoughness: .58, side: THREE.DoubleSide, vertexColors: true,
  });
  const selvage = new THREE.MeshStandardMaterial({
    color: 0xe0ba79, metalness: .61, roughness: .31, side: THREE.DoubleSide,
  });
  const ribbon = new THREE.Mesh(geometry, [velvet, selvage]);
  ribbon.name = "Gold-edged velvet ribbon";
  return ribbon;
}
