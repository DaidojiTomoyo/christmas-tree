import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const roomPosition = `
  varying vec3 roomPoint;
  float grain(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
`;

function surface(
  color: string,
  pattern: string,
  roughness = .8,
  extraUniforms?: Record<string, THREE.IUniform>,
  keySuffix = "",
) {
  const material = new THREE.MeshStandardMaterial({ color, roughness });
  material.customProgramCacheKey = () => "parlor-" + keySuffix + "-" + pattern;
  material.onBeforeCompile = shader => {
    if (extraUniforms) Object.assign(shader.uniforms, extraUniforms);
    shader.vertexShader = "varying vec3 roomPoint;\n" + shader.vertexShader.replace(
      "#include <worldpos_vertex>",
      "#include <worldpos_vertex>\nroomPoint = (modelMatrix * vec4(transformed, 1.)).xyz;",
    );
    const uniformDecls = extraUniforms
      ? Object.entries(extraUniforms)
        .map(([k, v]) => `uniform ${v.value instanceof THREE.Color ? "vec3" : "float"} ${k};`)
        .join("\n") + "\n"
      : "";
    shader.fragmentShader = uniformDecls + roomPosition + shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\n" + pattern,
    );
  };
  return material;
}

function fireplaceGlow() {
  const material = new THREE.ShaderMaterial({
    uniforms: { fireTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `varying vec2 vUv; void main() {
      vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
    fragmentShader: `varying vec2 vUv; uniform float fireTime;
      void main() {
        float x = vUv.x * 2. - 1., y = vUv.y;
        float heat = 0.;
        for (int i = 0; i < 10; ++i) {
          float k = float(i), phase = fireTime * (1.35 + .18 * sin(k * 1.7)) + k * 2.4;
          float height = .50 + .21 * sin(phase * 1.32) + .16 * sin(k * 4.34);
          float u = y / height;
          float centre = -.76 + k * .17 + .10 * sin(phase + u * 5.2) * u;
          float width = (.06 + .068 * sin(k * 4.1 + .5) * sin(k * 4.1 + .5)) * (1. - .78 * min(1., u));
          heat += exp(-pow((x - centre) / width, 2.)) * (1. - smoothstep(.42, 1., u));
        }
        // Subtle rising ember sparks inside the hearth opening
        float sparks = 0.;
        for (int s = 0; s < 6; ++s) {
          float fk = float(s);
          float life = fract(fireTime * (.32 + .07 * fk) + fk * .37);
          vec2 sp = vec2(sin(fk * 5.3 + life * 4.5) * .48, .12 + life * .82);
          float d = length((vec2(x, y) - sp) * vec2(1.0, .82));
          sparks += exp(-d * d * 2400.) * sin(life * 3.14159);
        }
        vec3 fire = mix(vec3(.99, .14, .012), vec3(1., .80, .30), clamp(heat - .16, 0., 1.));
        fire += vec3(1., .76, .28) * sparks * 1.6;
        float bed = exp(-y * 4.8) * (1. - smoothstep(.45, .92, abs(x))) * .34;
        fire += vec3(.95, .28, .04) * bed;
        float edge = smoothstep(0., .065, y) * (1. - smoothstep(.88, 1., abs(x)));
        gl_FragColor = vec4(fire, edge * min(.98, heat + bed + sparks));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.18), material);
  mesh.position.set(-2.65, 1.07, -3.86);
  return mesh;
}

function makeWarmHalos(coords: ReadonlyArray<[number, number, number, number]>) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(coords.flatMap(([x, y, z]) => [x, y, z]), 3));
  geo.setAttribute("size", new THREE.Float32BufferAttribute(coords.map(([, , , s]) => s), 1));
  geo.setAttribute("phase", new THREE.Float32BufferAttribute(coords.map((_, i) => i * 2.17), 1));
  const uniforms = { pixels: { value: 800 }, time: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float size, phase;
      uniform float pixels, time;
      varying float vFlicker;
      void main() {
        vFlicker = .84 + .16 * sin(time * (4.2 + fract(phase) * 2.6) + phase);
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(size * vFlicker * pixels * projectionMatrix[1][1] / max(1., -2. * eye.z), 2., 72.);
      }`,
    fragmentShader: `
      varying float vFlicker;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        if (d >= 1.) discard;
        float core = exp(-d * d * 24.);
        float soft = exp(-d * d * 4.5) * (1. - d);
        vec3 col = mix(vec3(1., .46, .12), vec3(1., .92, .68), core);
        gl_FragColor = vec4(col, (.46 * soft + .88 * core) * vFlicker);
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  const vp = new THREE.Vector2();
  pts.onBeforeRender = renderer => {
    uniforms.pixels.value = renderer.getDrawingBufferSize(vp).y;
  };
  pts.renderOrder = 2;
  return { pts, uniforms };
}

export function createParlor() {
  const group = new THREE.Group();
  group.name = "Fireside drawing room";

  const sharedTreeLight = { value: 0 };
  const sharedTreeColor = { value: new THREE.Color(1.0, 0.54, 0.18) };
  const sharedParticles = { value: 0 };
  const sharedTime = { value: 0 };

  const standard = (color: string, roughness = .8, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });

  const oak = surface("#60412d", `
    float fibres = sin(roomPoint.y * 36. + roomPoint.x * 4. + sin(roomPoint.z * 13.));
    diffuseColor.rgb *= .87 + .10 * fibres + .08 * grain(floor(roomPoint.xy * 45.));
  `);

  const floor = surface("#72513d", `
    vec2 p = mat2(.9397, .342, -.342, .9397) * roomPoint.xz;
    float row = floor(p.x / .27);
    vec2 cell = vec2(p.x / .27, (p.y + grain(vec2(row, 5.)) * 2.8) / 2.7);
    vec2 edges = min(fract(cell), 1. - fract(cell));
    float seam = smoothstep(0., .014, min(edges.x, edges.y * 10.));
    float fibres = sin(p.x * 157. + sin(p.y * 4.2) + 6. * sin(9. * p.x + p.y * .85));
    diffuseColor.rgb *= (.72 + .23 * grain(floor(cell)) + .055 * fibres) * (.58 + .42 * seam);
    float r2 = dot(roomPoint.xz, roomPoint.xz);
    diffuseColor.rgb *= 1. - .46 * (1. - uParticles * .85) * exp(-r2 * .58);
    diffuseColor.rgb *= .64 + .36 * smoothstep(-4.35, -2.1, roomPoint.z);
    diffuseColor.rgb += uTreeColor * (.16 * uTreeLight + .06 * uParticles) * exp(-r2 * .14);
  `, .50, { uTreeLight: sharedTreeLight, uTreeColor: sharedTreeColor, uParticles: sharedParticles }, "floor");

  const plaster = surface("#536255", `
    float pool = exp(-length((roomPoint.xy - vec2(-2.65, 1.45)) * vec2(.52, .48)));
    float treePool = exp(-length((roomPoint.xy - vec2(.0, 2.8)) * vec2(.30, .28)));
    diffuseColor.rgb *= (.94 + .08 * grain(floor(roomPoint.xy * 95.))) * (.70 + .28 * smoothstep(0., 4., roomPoint.y));
    diffuseColor.rgb += vec3(.095, .030, .006) * pool;
    diffuseColor.rgb += uTreeColor * uTreeLight * .045 * treePool;
  `, .82, { uTreeLight: sharedTreeLight, uTreeColor: sharedTreeColor }, "plaster");

  const paint = surface("#394b40", `
    float side = smoothstep(.02, .62, abs(roomPoint.x + 2.65));
    diffuseColor.rgb *= (.81 + .18 * side) * (.79 + .2 * smoothstep(.4, 3.8, roomPoint.y));
  `);
  const shadowPaint = standard("#25312b");
  const mould = standard("#7f8572"), cornice = standard("#bcb39c");
  const bronze = standard("#4d4034", .38, .55), brass = standard("#c3a063", .28, .76);
  const stone = surface("#aea18e", `
    float vein = sin(roomPoint.x * 6.8 + roomPoint.y * 5. + 2.5 * sin(roomPoint.y * 3.6 + roomPoint.x * 2.));
    diffuseColor.rgb *= .91 + .09 * smoothstep(.0, .28, abs(vein)) + .045 * grain(floor(roomPoint.xy * 70.));
  `, .55);
  const firebrick = standard("#221917"), castIron = standard("#1f1c1a", .55, .28);

  const rug = surface("#703a34", `
    vec2 r = roomPoint.xz - vec2(0., .55);
    vec2 border = vec2(3.45, 2.4) - abs(r);
    float edge = min(border.x, border.y);
    float braid = smoothstep(.02, .033, edge) * (1. - smoothstep(.047, .061, edge))
      + smoothstep(.15, .167, edge) * (1. - smoothstep(.18, .20, edge));
    float diamonds = abs(fract(r.x * 2.) - .5) + abs(fract(r.y * 2.) - .5);
    float motif = smoothstep(.19, .23, diamonds) * (1. - smoothstep(.25, .29, diamonds));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.38, .25, .12), clamp(.78 * braid + .22 * motif, 0., 1.));
    float dist2 = dot(roomPoint.xz, roomPoint.xz);
    float shadowMask = 1. - .64 * (1. - uParticles * .90) * exp(-dist2 * .72);
    diffuseColor.rgb *= (.90 + .10 * grain(floor(r * 160.))) * shadowMask;
    float glowRing = exp(-dist2 * .26) * (.22 * uTreeLight + .10 * uParticles);
    diffuseColor.rgb += uTreeColor * glowRing;
  `, .92, { uTreeLight: sharedTreeLight, uTreeColor: sharedTreeColor, uParticles: sharedParticles }, "rug");

  const velvet = standard("#455447", .96);
  const pillowCream = standard("#dfd2bc", .92);
  const pineGarlandMat = standard("#204735", .86);
  const berryMat = standard("#a81e32", .36, .12);
  const stockingRed = standard("#861f32", .90);
  const stockingGreen = standard("#244c3b", .90);
  const linen = surface("#c1ae92", `diffuseColor.rgb *= .94 + .065 * grain(floor(roomPoint.xy * 120.));`);
  linen.side = THREE.DoubleSide;

  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const transform = new THREE.Object3D();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  function place(
    source: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    width = 1,
    height = 1,
    depth = 1,
    ry = 0,
    rz = 0,
  ) {
    transform.position.set(x, y, z);
    transform.rotation.set(0, ry, rz);
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.applyMatrix4(transform.matrix);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material)!.push(geometry);
  }
  function box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    place(cube, mat, x, y, z, w, h, d, ry);
  }

  // Leave a true opening behind the French casement, including its sill and reveal.
  const left = .45, right = 4.95, sill = 1.04, lintel = 5.92, wallZ = -4.48;
  box(floor, 0, -.085, 4.3, 48, .15, 17.8);
  box(rug, 0, .002, .55, 6.9, .017, 4.8);
  box(plaster, (-24 + left) / 2, 4.7, wallZ, left + 24, 9.4, .24);
  box(plaster, (24 + right) / 2, 4.7, wallZ, 24 - right, 9.4, .24);
  box(plaster, (left + right) / 2, sill / 2, wallZ, right - left, sill, .24);
  box(plaster, (left + right) / 2, (lintel + 9.4) / 2, wallZ, right - left, 9.4 - lintel, .24);
  box(cornice, 0, 7.34, 3.6, 48, .18, 17);
  for (const [y, h, d] of [[7.12, .15, .28], [7.23, .10, .40], [7.30, .07, .53]]) box(cornice, 0, y, wallZ, 48, h, d);

  for (const [a, b] of [[-23, left], [right, 23]]) {
    box(paint, (a + b) / 2, .90, -4.305, b - a, 1.8, .10);
    box(oak, (a + b) / 2, .13, -4.23, b - a, .26, .15);
    box(mould, (a + b) / 2, 1.85, -4.23, b - a, .085, .17);
    for (let x = a + .12; x + 1.13 < b; x += 1.44) {
      for (const dx of [0, 1.13]) box(mould, x + dx, 1.03, -4.232, .037, 1.22, .045);
      for (const y of [.42, 1.64]) box(mould, x + .565, y, -4.232, 1.15, .037, .045);
    }
  }
  const jamb = shadowPaint;
  for (const x of [left, right]) box(paint, x, (sill + lintel) / 2, -4.33, .18, lintel - sill + .18, .32);
  for (const y of [sill, lintel]) box(paint, (left + right) / 2, y, -4.33, right - left + .26, .16, .32);
  box(oak, (left + right) / 2, sill - .06, -4.24, right - left + .40, .13, .54);
  for (let i = 1; i < 4; i++) box(jamb, left + (right - left) * i / 4, (sill + lintel) / 2, -4.38, i === 2 ? .09 : .048, lintel - sill, .105);
  for (let i = 1; i < 4; i++) box(jamb, (left + right) / 2, sill + (lintel - sill) * i / 4, -4.38, right - left, .048, .10);
  box(brass, 2.77, 3.12, -4.29, .035, .20, .06);

  // Subtle frosted glass corner sheen over the French casement opening
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(right - left, lintel - sill),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTreeLight: sharedTreeLight },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTreeLight;
        void main() {
          vec2 pane = fract(vUv * vec2(4., 4.));
          float edge = min(min(pane.x, 1. - pane.x), min(pane.y, 1. - pane.y));
          float frost = (1. - smoothstep(0., .16, edge)) * .10;
          float sheen = exp(-pow((vUv.x + vUv.y - 1.15) * 3.8, 2.)) * (.04 + .03 * uTreeLight);
          vec3 col = mix(vec3(.78, .88, 1.0), vec3(1., .86, .66), sheen * 4.5);
          gl_FragColor = vec4(col, frost + sheen);
        }`,
    }),
  );
  glassPane.position.set((left + right) / 2, (sill + lintel) / 2, -4.40);
  group.add(glassPane);

  const rod = new THREE.CylinderGeometry(1, 1, 1, 16);
  place(rod, bronze, 2.71, 6.18, -4.03, .041, 5.54, .041, 0, Math.PI / 2);
  for (const [x, w] of [[.57, .64], [4.88, .86]]) {
    const cloth = new THREE.PlaneGeometry(1, 1, 72, 14);
    const attr = cloth.getAttribute("position");
    for (let i = 0; i < attr.count; i++) {
      const u = attr.getX(i) + .5, v = attr.getY(i) + .5;
      const fold = Math.cos(u * Math.PI * 12);
      attr.setXYZ(i, (u - .5) * w * (1 + .19 * (1 - v)), .1 + v * 6.03 + .027 * fold * (1 - v), .10 * fold + .035 * Math.cos(u * 12. + v * 3.));
    }
    cloth.computeVertexNormals();
    place(cloth, linen, x, 0, -3.99);
    cloth.dispose();
  }

  // Cast-iron firebox, limestone jambs, inner bevel, and projecting mantel shelf.
  const chimneyX = -2.65;
  box(paint, chimneyX, 3.62, -4.20, 3.6, 7.22, .39);
  box(stone, chimneyX, .115, -3.45, 3.96, .23, 1.56);
  box(firebrick, chimneyX, 1.14, -3.99, 2.20, 1.98, .16);
  for (const x of [chimneyX - 1.31, chimneyX + 1.31]) {
    box(stone, x, 1.14, -3.83, .56, 2.0, .56);
    box(stone, x, .39, -3.72, .68, .33, .70);
    box(stone, x, 1.91, -3.70, .72, .24, .68);
    box(stone, x, 2.03, -3.65, .76, .09, .77);
  }
  for (const x of [chimneyX - .94, chimneyX + .94]) box(castIron, x, 1.06, -3.89, .14, 1.56, .20);
  box(castIron, chimneyX, 1.82, -3.89, 2.02, .20, .20);
  box(stone, chimneyX, 2.21, -3.83, 3.45, .35, .61);
  box(stone, chimneyX, 2.43, -3.79, 3.70, .12, .70);
  box(stone, chimneyX, 2.55, -3.77, 3.92, .16, .85);
  const fire = fireplaceGlow();
  group.add(fire);
  const embers = new THREE.MeshStandardMaterial({ color: 0x421f16, emissive: 0xd13e0f, emissiveIntensity: .52, roughness: .95 });
  for (let i = 0; i < 6; i++) {
    place(rod, i % 2 ? firebrick : embers, chimneyX + (i - 2.5) * .097, .37 + (i % 3) * .08, -3.88 + (i % 2) * .14, .082, 1.48, .11, (i % 2 - .5) * .65, Math.PI / 2 - .12 * (i % 3));
  }
  const hearthLight = new THREE.PointLight(0xff9f56, 19, 8.8, 2);
  hearthLight.position.set(chimneyX, 1.15, -2.92);
  const lighting = new THREE.Group();
  lighting.add(hearthLight);

  function arch(width: number, height: number) {
    const r = width / 2, s = new THREE.Shape();
    s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, height - r);
    s.absarc(0, height - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
    return new THREE.ShapeGeometry(s, 40);
  }

  // Deep antique-beveled evening mirror reflecting smoky dark room, faint window, hearth glow,
  // and dreamy bokeh points from the lit Christmas tree.
  const mirrorMat = new THREE.ShaderMaterial({
    uniforms: {
      uTreeLight: sharedTreeLight,
      uTreeColor: sharedTreeColor,
      uTime: sharedTime,
      uParticles: sharedParticles,
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float uTreeLight, uTime, uParticles;
      uniform vec3 uTreeColor;
      varying vec3 vPos;
      float mirrorHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 local = (vPos.xy - vec2(-2.65, 4.08)) / vec2(.99, 1.31);
        float vig = 1. - smoothstep(.52, 1.08, length(local * vec2(.92, .88)));
        // Moody dark sage-charcoal reflected interior gradient
        vec3 col = mix(vec3(.028, .034, .036), vec3(.062, .076, .074), smoothstep(-1., .9, local.y));
        // Subtle antique glass diagonal sheen
        float streak = exp(-pow((local.x * .72 - local.y * .48 + .15) * 2.8, 2.));
        col += vec3(.048, .052, .050) * streak;
        // Faint smoky moonlit casement reflection on far left
        vec2 win = (local - vec2(-.38, .12)) * vec2(1.42, 1.12);
        float inWin = (1. - smoothstep(.42, .62, abs(win.x))) * (1. - smoothstep(.48, .68, abs(win.y)));
        vec2 pane = abs(fract((win + .5) * vec2(2., 2.)) - .5);
        float mullion = 1. - smoothstep(.38, .49, max(pane.x, pane.y));
        col += vec3(.024, .042, .068) * inWin * (1. - .52 * mullion);
        // Warm reflected candle & hearth glow near the bottom bevel
        float candleL = exp(-dot((local - vec2(-.82, -.72)) * vec2(2.0, 1.3), (local - vec2(-.82, -.72)) * vec2(2.0, 1.3)));
        float candleR = exp(-dot((local - vec2(.80, -.74)) * vec2(2.0, 1.3), (local - vec2(.80, -.74)) * vec2(2.0, 1.3)));
        float flicker = .90 + .10 * sin(uTime * 4.6);
        col += vec3(.25, .12, .038) * (candleL + candleR * .80) * flicker;
        col += vec3(.14, .062, .020) * exp(-(local.y + 1.05) * 2.4);
        // Parallax-correct reflection: follow the view ray through the glass to the tree's
        // virtual image behind the mirror plane, so the reflection shifts as the camera moves.
        vec3 ray = vPos - cameraPosition;
        float reach = (2. * vPos.z - cameraPosition.z) / min(ray.z, -.001);
        vec2 image = (cameraPosition + ray * reach).xy;
        float crown = 1.92 * clamp(1. - (image.y - .35) / 5.45, 0., 1.);
        float inTree = (1. - smoothstep(crown - .30, crown + .04, abs(image.x)))
                     * smoothstep(.2, .45, image.y) * (1. - smoothstep(5.55, 5.85, image.y));
        col = mix(col, vec3(.016, .036, .026), inTree * .72 * (1. - uParticles * .8));
        // Reflected fairy lights as soft out-of-focus bokeh inside the silhouette
        vec2 cell = floor(image * vec2(2.6, 2.2));
        vec2 centre = (cell + .2 + .6 * vec2(mirrorHash(cell), mirrorHash(cell + 3.7))) / vec2(2.6, 2.2);
        float orb = exp(-dot(image - centre, image - centre) * 70.) * step(.35, mirrorHash(cell + 9.1));
        float tw = .72 + .28 * sin(uTime * (1.4 + 2. * mirrorHash(cell + 1.3)) + mirrorHash(cell) * 6.28);
        // Even when the tree sits just outside the mirror's view, its lights spill a warm glow
        // and defocused bokeh into the glass, strongest on the side nearest the tree.
        float spill = exp(-max(abs(image.x) - crown, 0.) * .55)
                    * smoothstep(.3, 1.6, image.y) * (1. - smoothstep(5.4, 6.3, image.y));
        float bokeh = orb * tw * max(inTree, spill * .85);
        float starGlow = exp(-dot(image - vec2(0., 5.86), image - vec2(0., 5.86)) * 9.);
        col += uTreeColor * (bokeh * .55 + starGlow * .30 + spill * .075) * (.04 + .96 * uTreeLight);
        // Subtle antique brass-silver inner bevel edge darkening
        col *= .56 + .44 * vig;
        float rim = smoothstep(.86, .98, length(local * vec2(.98, .92)));
        col += vec3(.055, .050, .038) * rim * .6;
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  for (const [w, h, z, m] of [[2.20, 2.77, -3.978, bronze], [2.10, 2.70, -3.966, brass]] as const) {
    const g = arch(w, h);
    place(g, m, chimneyX, 2.75 + (2.20 - w) * .5, z);
    g.dispose();
  }
  const mirrorGeo = arch(1.98, 2.62);
  const mirrorMesh = new THREE.Mesh(mirrorGeo, mirrorMat);
  mirrorMesh.position.set(chimneyX, 2.86, -3.95);
  group.add(mirrorMesh);

  // Brass candlesticks with glowing warm candle flames
  const candle = standard("#e8d6b7", .68);
  const waxLight = new THREE.MeshBasicMaterial({ color: 0xfff0be });
  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const warmGlowCoords: [number, number, number, number][] = [];
  for (const [x, h] of [[-4.06, .46], [-3.80, .32], [-1.32, .43]] as const) {
    place(rod, brass, x, 2.67, -3.72, .125, .072, .125);
    place(rod, brass, x, 2.82, -3.72, .028, .28, .028);
    place(rod, candle, x, 2.97 + h / 2, -3.72, .046, h, .046);
    place(sphere, waxLight, x, 3.01 + h, -3.72, .022, .058, .022);
    warmGlowCoords.push([x, 3.02 + h, -3.66, .42]);
  }

  // Lush pine mantel garland with crimson berries & micro warm fairy lights
  const puff = new THREE.IcosahedronGeometry(.5, 1);
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const gx = chimneyX - 1.82 + t * 3.64;
    const sag = Math.sin(t * Math.PI * 2) * .055;
    const gy = 2.62 - Math.abs(sag) + (i % 2) * .025;
    const gz = -3.40 + .03 * Math.sin(i * 2.4);
    place(puff, pineGarlandMat, gx, gy, gz, .22, .15, .17, i * .7, i * .3);
    if (i % 3 === 1) {
      place(sphere, berryMat, gx + .03, gy + .03, gz + .08, .025, .025, .025);
      place(sphere, berryMat, gx - .02, gy + .01, gz + .09, .022, .022, .022);
    }
    if (i % 2 === 0) {
      place(sphere, waxLight, gx, gy + .02, gz + .095, .014, .014, .014);
      warmGlowCoords.push([gx, gy + .02, gz + .12, .19]);
    }
  }

  // Two woven velvet Christmas stockings hanging along the mantel front
  const soft = new RoundedBoxGeometry(1, 1, 1, 3, .18);
  for (const [sx, mat, rot] of [[chimneyX - 1.24, stockingRed, .06], [chimneyX - .88, stockingGreen, -.05]] as const) {
    place(soft, pillowCream, sx, 2.42, -3.35, .17, .09, .07, 0, rot);
    place(soft, mat, sx, 2.22, -3.36, .14, .34, .06, 0, rot);
    place(soft, mat, sx + .055, 2.04, -3.36, .22, .12, .065, 0, rot - .12);
  }

  const mantelHalos = makeWarmHalos(warmGlowCoords);
  group.add(mantelHalos.pts);

  // Built-in bookshelves, reading settee with throw pillows, and brass floor/table lamp.
  const books = [standard("#6a423b"), standard("#475647"), standard("#5c5144"), standard("#34444d"), standard("#9e8767")];
  box(shadowPaint, -6.69, 3.0, -4.12, 3.66, 5.95, .45);
  for (const x of [-8.45, -6.72, -4.92]) box(oak, x, 3.0, -3.83, .12, 5.9, .58);
  for (let row = 0; row < 5; row++) {
    const base = 1.18 + row * .96;
    box(oak, -6.69, base, -3.83, 3.64, .11, .67);
    for (let j = 0; j < 15; j++) {
      if ((row * 7 + j * 3) % 11 < 3 || j === 7) continue;
      const h = .49 + .25 * (.5 + .5 * Math.sin(row * 13 + j * 5.1)), x = -8.28 + j * .216;
      box(books[(j + row * 2) % books.length], x, base + .055 + h / 2, -3.72, .14 + (j % 3) * .019, h, .30);
      box(brass, x, base + .17, -3.563, .104, .014, .012);
    }
  }
  place(soft, velvet, -6.13, .70, -1.78, 3.25, .56, 1.44);
  place(soft, velvet, -6.13, 1.34, -2.31, 3.28, 1.21, .49);
  for (const x of [-7.62, -4.64]) place(soft, velvet, x, 1.02, -1.76, .33, .77, 1.52);
  for (const x of [-7.0, -5.34]) place(soft, velvet, x, 1.024, -1.68, 1.47, .23, 1.14);
  for (const x of [-7.39, -4.87]) for (const z of [-2.23, -1.21]) place(rod, oak, x, .25, z, .08, .42, .07);
  // Plush throw pillows tucked casually back against the reading settee corners
  const pillowMuted = standard("#b8a88e", .94);
  const pillowBurgundy = standard("#692931", .94);
  place(soft, pillowBurgundy, -5.04, 1.24, -1.96, .52, .38, .18, -.36, .18);
  place(soft, pillowMuted, -5.36, 1.21, -1.93, .42, .33, .16, .20, -.12);
  place(soft, pillowMuted, -7.24, 1.24, -1.96, .48, .36, .17, .32, -.16);
  place(soft, pillowBurgundy, -4.64, 1.26, -1.62, .36, .09, .68, .04, .03);

  const sideX = 4.78;
  place(rod, oak, sideX, 1.25, -2.42, .65, .12, .65);
  place(rod, oak, sideX, .68, -2.42, .105, 1.1, .105);
  place(rod, bronze, sideX, .13, -2.42, .45, .15, .45);
  place(rod, brass, sideX, 1.39, -2.42, .25, .13, .25);
  place(rod, brass, sideX, 1.92, -2.42, .044, 1.0, .044);
  const shade = new THREE.CylinderGeometry(.35, .56, .72, 48, 1, false);
  const lampshade = new THREE.MeshStandardMaterial({ color: 0xecd2a8, emissive: 0xffb86c, emissiveIntensity: .55, roughness: .92 });
  place(shade, lampshade, sideX, 2.55, -2.42);
  const readingLight = new THREE.PointLight(0xffcd91, 11.5, 7.6, 2);
  readingLight.position.set(sideX, 2.31, -2.39);
  lighting.add(readingLight);

  const roomLight = new THREE.SpotLight(0xffdaaf, 95, 19, 1.12, .88, 2);
  roomLight.position.set(-4.9, 5.35, 2.6);
  roomLight.target.position.set(-1.15, 1.35, -3.55);
  roomLight.castShadow = true;
  roomLight.shadow.mapSize.set(1024, 1024);
  roomLight.shadow.bias = -.0003;
  roomLight.shadow.normalBias = .024;
  roomLight.shadow.radius = 2;
  lighting.add(roomLight, roomLight.target);

  // Outdoor moonlit garden seen through the French casement, enriched with snowy evergreen silhouettes.
  const garden = standard("#697d8a");
  box(garden, 0, -.09, -26, 60, .08, 43);
  const gardenWall = standard("#4b565e"), cap = standard("#a9b9c2");
  box(gardenWall, 3, .55, -12.8, 37, 1.20, .50);
  box(cap, 3, 1.20, -12.8, 37, .12, .70);

  // Gentle distant moonlit snow hill behind the garden wall
  const hillMat = standard("#55687a", .96);
  const hill = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * .5);
  place(hill, hillMat, 4.5, -.4, -27, 22, 3.6, 11);
  place(hill, hillMat, -8.0, -.4, -31, 18, 4.2, 10);
  hill.dispose();

  // Subtle organic distant spruce silhouettes outside the French window (matching natural scenes)
  const pinePositions: number[] = [];
  const pineColors: number[] = [];
  const pShadow = new THREE.Color("#182733");
  const pFrost = new THREE.Color("#4d6477");
  const pCol = new THREE.Color();
  let pSeed = 48271;
  const pRand = () => { pSeed = (Math.imul(1664525, pSeed) + 1013904223) >>> 0; return pSeed / 4294967296; };
  for (const [px, pz, ph, baseY] of [
    [1.1, -15.6, 3.8, .35],
    [2.1, -17.4, 4.4, .45],
    [5.6, -16.8, 4.6, .40],
    [7.2, -15.2, 3.9, .35],
    [-.4, -17.8, 4.1, .40],
  ]) {
    const whorls = 15;
    const spread = ph * .24;
    for (let tier = 0; tier < whorls; tier++) {
      const t = (tier + 1) / whorls;
      const reach = spread * Math.pow(1 - t, .78);
      const y = baseY + ph * (.06 + .94 * t);
      const twist = pRand() * Math.PI * 2;
      for (let k = 0; k < 8; k++) {
        const a = twist + (k / 8) * Math.PI * 2;
        const r = reach * (.74 + .40 * pRand());
        const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
        const tipY = y - (.24 + .12 * pRand()) * r;
        pinePositions.push(
          px, y + ph * .075, pz,
          px + dx - dz * .34, tipY + .08 * r, pz + dz + dx * .34,
          px + dx * 1.12 + dz * .22, tipY, pz + dz * 1.12 - dx * .22,
        );
        pCol.copy(pShadow).lerp(pFrost, Math.min(1, .14 + .28 * (.5 + .5 * Math.cos(a)) + .20 * t + .12 * pRand()));
        for (let j = 0; j < 3; j++) pineColors.push(pCol.r, pCol.g, pCol.b);
      }
    }
  }
  const outPineGeo = new THREE.BufferGeometry();
  outPineGeo.setAttribute("position", new THREE.Float32BufferAttribute(pinePositions, 3));
  outPineGeo.setAttribute("color", new THREE.Float32BufferAttribute(pineColors, 3));
  group.add(new THREE.Mesh(outPineGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // Distant bare garden trees in silhouette
  const trunk = standard("#3a3c3a"), limbs = new THREE.CylinderGeometry(.48, 1, 1, 7);
  const start = new THREE.Vector3(), end = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const twig = new THREE.Object3D();
  function branch(a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const axis = b.clone().sub(a);
    twig.position.copy(a).lerp(b, .5);
    twig.scale.set(r, axis.length(), r);
    twig.quaternion.setFromUnitVectors(up, axis.normalize());
    twig.updateMatrix();
    const g = limbs.toNonIndexed().applyMatrix4(twig.matrix);
    if (!batches.has(trunk)) batches.set(trunk, []);
    batches.get(trunk)!.push(g);
  }
  for (const [x, z, h] of [[3.7, -13.7, 5.8], [8.3, -10.6, 4.9], [-1.5, -17.2, 5.4]]) {
    start.set(x, 0, z); end.set(x + .22, h * .79, z + .2); branch(start, end, .115);
    for (let j = 0; j < 13; j++) {
      const a = j * 2.399, h0 = h * (.32 + .035 * j), l = (1 - j / 20) * 1.62;
      start.set(x + .12, h0, z + .12); end.set(start.x + Math.cos(a) * l, h0 + l * 1.26, start.z + Math.sin(a) * l);
      branch(start, end, .053 * (1 - j / 23));
      const mid = start.clone().lerp(end, .60);
      for (const d of [-1, 1]) branch(mid, new THREE.Vector3(end.x + d * .33, end.y + .51, end.z + d * .38), .022);
    }
  }

  for (const [material, parts] of batches) {
    const geometry = mergeGeometries(parts);
    if (geometry) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    for (const part of parts) part.dispose();
  }
  for (const geometry of [cube, rod, sphere, soft, shade, limbs, puff]) geometry.dispose();

  const lamps = [hearthLight, readingLight, roomLight].map(light => ({ light, intensity: light.intensity }));
  let currentLevel = 0;
  return {
    group,
    lighting,
    shadow: roomLight.shadow,
    setLightLevel(level: number) {
      currentLevel = level;
      lighting.visible = level > 0;
      for (const lamp of lamps) lamp.light.intensity = lamp.intensity * level;
    },
    update(time: number, treeLight = 0, treeColor?: THREE.Color, particles = 0) {
      fire.material.uniforms.fireTime.value = time;
      mantelHalos.uniforms.time.value = time;
      sharedTime.value = time;
      sharedTreeLight.value = treeLight;
      sharedParticles.value = particles;
      if (treeColor) sharedTreeColor.value.copy(treeColor);
      if (currentLevel > 0) {
        const flicker = 0.93 + 0.05 * Math.sin(time * 5.3) + 0.03 * Math.sin(time * 11.7);
        hearthLight.intensity = lamps[0].intensity * currentLevel * flicker;
      }
    },
  };
}
