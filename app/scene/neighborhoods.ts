import * as THREE from "three";
import { pavingGLSL, streetLamps } from "./paving";

type Place = "city" | "villas";
type Surface = "paint" | "brick" | "stone" | "wood" | "slate" | "metal" | "glass" | "lit" | "snow" | "needles";
type Shape = "box" | "post" | "round" | "gable" | "twig";
type Frame = { x: number; z: number; angle: number };

const noise = `
  float rand2(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*.1031);
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise2(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(rand2(i),rand2(i+vec2(1.,0.)),f.x),mix(rand2(i+vec2(0.,1.)),rand2(i+1.),f.x),f.y);
  }
`;

function finishMaterial(surface: Surface, lights: THREE.Vector3[]) {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: surface === "glass" ? .22 : surface === "metal" ? .36 : .91,
    metalness: surface === "metal" ? .56 : surface === "glass" ? .34 : .025,
    envMapIntensity: surface === "glass" ? .82 : surface === "metal" ? .55 : .23,
  });
  material.customProgramCacheKey = () => "winter-architecture-" + surface;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windowLights = { value: lights };
    shader.vertexShader = "varying vec3 vSite; varying vec2 vFaceUV;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vSite = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
      vFaceUV = uv;
    `);
    const finish: Record<Surface, string> = {
      paint: "diffuseColor.rgb *= .89 + .15 * noise2(p * .84) + .06 * noise2(p * 9.);",
      brick: `
        vec2 course = p * vec2(2.6, 6.8);
        course.x += mod(floor(course.y), 2.) * .5;
        vec2 edge = min(fract(course), 1. - fract(course));
        float brick = smoothstep(.016, .055, min(edge.x, edge.y));
        diffuseColor.rgb *= mix(1.09, .77 + .31 * rand2(floor(course)), brick);
      `,
      stone: `
        vec2 block = p * vec2(.76, 2.38); block.x += mod(floor(block.y), 2.) * .5;
        vec2 edge = min(fract(block), 1. - fract(block));
        float joint = 1. - smoothstep(.002, .027, min(edge.x, edge.y));
        diffuseColor.rgb *= .94 + .10 * noise2(p * 5.) - .18 * joint;
      `,
      wood: "diffuseColor.rgb *= .86 + .22 * noise2(p * vec2(18., .5)) + .055 * sin(p.x * 67. + noise2(p) * 3.);",
      slate: "diffuseColor.rgb *= .90 + .08 * noise2(p * 12.) + .08 * smoothstep(.07, .20, fract((p.y + p.x * .035) * 4.));",
      metal: "diffuseColor.rgb *= .95 + .06 * noise2(p * 12.);",
      glass: "diffuseColor.rgb *= .53 + .68 * vFaceUV.y + .15 * noise2(vSite.xy * .9);",
      lit: "diffuseColor.rgb *= .78 + .25 * vFaceUV.y + .08 * noise2(vSite.xy);",
      snow: "diffuseColor.rgb *= .94 + .065 * noise2(p * 4.);",
      needles: "diffuseColor.rgb *= .75 + .39 * noise2(vSite.xz * 3.7 + vSite.y) + .16 * noise2(p * 20.);",
    };
    shader.fragmentShader = "uniform vec3 windowLights[12]; varying vec3 vSite; varying vec2 vFaceUV;\n" + noise + shader.fragmentShader.replace("#include <color_fragment>", `
      #include <color_fragment>
      vec3 face = abs(cross(dFdx(vSite), dFdy(vSite)));
      vec2 p = face.y > max(face.x, face.z) ? vSite.xz : (face.x > face.z ? vSite.zy : vSite.xy);
      ${finish[surface]}
    `);
    // Baked night exposure and local pools keep exteriors cool while warm windows wrap sills and snow.
    const nightLighting = surface === "lit" ? `
      float paneU = vFaceUV.x, paneV = vFaceUV.y;
      float recess = smoothstep(0., .16, min(paneU, 1. - paneU)) * smoothstep(0., .22, paneV);
      float lamp = exp(-4. * dot((vFaceUV - vec2(.36, .76)) * vec2(1., 1.3), (vFaceUV - vec2(.36, .76)) * vec2(1., 1.3)));
      outgoingLight *= vec3(.69, .45, .30) * (.40 + .46 * recess + .46 * lamp);
    ` : `
      float shelter = smoothstep(.05, 1.45, vSite.y);
      vec3 ambient = mix(vec3(.078, .112, .178), vec3(.182, .228, .322), shelter);
      float floorGlow = 0.;
      for (int i = 0; i < 12; i++) {
        vec3 delta = vSite - windowLights[i]; delta.y *= .82;
        floorGlow += 1. / (1. + dot(delta, delta) * 1.42);
      }
      vec3 indirect = diffuseColor.rgb * vec3(.72, .34, .13) * min(floorGlow, 1.6);
      outgoingLight = outgoingLight * ambient + indirect;
      ${surface === "snow" ? "outgoingLight *= 1.34;" : ""}
      ${surface === "glass" ? "outgoingLight += vec3(.012, .022, .034) * pow(vFaceUV.y, 1.8);" : ""}
    `;
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", nightLighting + "\n#include <opaque_fragment>");
    if (surface === "lit") {
      shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (.88 + .38 * vFaceUV.y);
      `);
    }
  };
  return material;
}

// Assemble in each building's local coordinates, then batch across the entire street.
class Architecture {
  readonly group = new THREE.Group();
  frame: Frame = { x: 0, z: 0, angle: 0 };
  readonly glows: { x: number; y: number; z: number; size: number; twinkle: number }[] = [];
  readonly pools: THREE.Vector2[] = [];
  readonly lights: THREE.Vector3[] = [];
  readonly shadows: THREE.Vector4[] = [];
  readonly chimneys: THREE.Vector3[] = [];
  private batches = new Map<string, { shape: Shape; surface: Surface; matrices: THREE.Matrix4[]; colors: THREE.Color[] }>();
  private pose = new THREE.Object3D();
  private parent = new THREE.Matrix4();
  private world = new THREE.Vector3();

  orient(x = 0, z = 0, angle = 0) {
    this.frame = { x, z, angle };
    this.parent.makeRotationY(angle).setPosition(x, 0, z);
  }

  part(
    shape: Shape,
    surface: Surface,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const key = shape + "/" + surface;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = { shape, surface, matrices: [], colors: [] };
      this.batches.set(key, batch);
    }
    this.pose.position.set(x, y, z);
    this.pose.rotation.set(rx, ry, rz);
    this.pose.scale.set(w, h, d);
    this.pose.updateMatrix();
    batch.matrices.push(new THREE.Matrix4().multiplyMatrices(this.parent, this.pose.matrix));
    batch.colors.push(new THREE.Color(color));
  }

  box(surface: Surface, color: string, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    this.part("box", surface, color, x, y, z, w, h, d, rx, ry, rz);
  }

  beam(surface: Surface, color: string, a: THREE.Vector3, b: THREE.Vector3, width: number, depth = width, tapered = false) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const length = dir.length();
    if (length < .0001) return;
    const mid = a.clone().lerp(b, .5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(length));
    const r = new THREE.Euler().setFromQuaternion(q);
    this.part(tapered ? "twig" : "box", surface, color, mid.x, mid.y, mid.z, width, length, depth, r.x, r.y, r.z);
  }

  localizedLight(x: number, y: number, z: number) {
    this.lights.push(new THREE.Vector3(x, y, z).applyMatrix4(this.parent));
  }

  shadow(x: number, z: number, rx: number, rz: number) {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(this.parent);
    this.shadows.push(new THREE.Vector4(p.x, p.z, rx, rz));
  }

  chimneyTop(x: number, y: number, z: number) {
    this.chimneys.push(new THREE.Vector3(x, y, z).applyMatrix4(this.parent));
  }

  glow(x: number, y: number, z: number, size: number, ground = false, twinkle = 0) {
    this.world.set(x, y, z).applyMatrix4(this.parent);
    this.glows.push({ x: this.world.x, y: this.world.y, z: this.world.z, size, twinkle });
    if (ground) {
      this.localizedLight(x, y, z);
      this.pools.push(new THREE.Vector2(this.world.x, this.world.z));
    }
  }

  finish() {
    const triangle = new THREE.Shape();
    triangle.moveTo(-.5, 0); triangle.lineTo(.5, 0); triangle.lineTo(0, 1); triangle.closePath();
    const shapes: Record<Shape, THREE.BufferGeometry> = {
      box: new THREE.BoxGeometry(),
      post: new THREE.CylinderGeometry(.5, .5, 1, 10),
      round: new THREE.IcosahedronGeometry(.5, 2),
      twig: new THREE.CylinderGeometry(.32, .50, 1, 7),
      gable: new THREE.ExtrudeGeometry(triangle, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5),
    };
    const lights = [...this.lights].sort((a, b) => Math.abs(a.x) - Math.abs(b.x)).slice(0, 12);
    while (lights.length < 12) lights.push(new THREE.Vector3(0, -1000, 0));
    const usedShapes = new Set<Shape>();
    const surfaces = new Map<Surface, THREE.MeshStandardMaterial>();
    for (const { shape, surface, matrices, colors } of this.batches.values()) {
      usedShapes.add(shape);
      let material = surfaces.get(surface);
      if (!material) { material = finishMaterial(surface, lights); surfaces.set(surface, material); }
      const mesh = new THREE.InstancedMesh(shapes[shape], material, matrices.length);
      matrices.forEach((matrix, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, colors[i]); });
      this.group.add(mesh);
    }
    for (const [key, geo] of Object.entries(shapes)) {
      if (!usedShapes.has(key as Shape)) geo.dispose();
    }

    let glowTimeUniform: { value: number } | undefined;
    if (this.glows.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.glows.flatMap(p => [p.x, p.y, p.z]), 3));
      geometry.setAttribute("size", new THREE.Float32BufferAttribute(this.glows.map(p => p.size), 1));
      geometry.setAttribute("twinkle", new THREE.Float32BufferAttribute(this.glows.map(p => p.twinkle), 1));
      glowTimeUniform = { value: 0 };
      const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { pixels: { value: 720 }, time: glowTimeUniform },
        vertexShader: `
          attribute float size, twinkle;
          uniform float pixels, time;
          varying float vBoost;
          void main() {
            float phase = position.x * 7.3 + position.y * 5.1 + position.z * 9.7;
            float flick = twinkle > .01 ? (.72 + .28 * sin(time * (2.2 + fract(phase) * 2.5) + phase)) : 1.;
            vBoost = flick * (twinkle > .01 ? 1.85 : 1.0);
            vec4 eye = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * eye;
            gl_PointSize = clamp(size * pixels * projectionMatrix[1][1] / max(1., -2. * eye.z), 1.4, 120.);
          }`,
        fragmentShader: `
          varying float vBoost;
          void main() {
            float d = length(gl_PointCoord - .5) * 2.;
            if (d >= 1.) discard;
            float core = exp(-d * d * 24.);
            float halo = max(0., exp(-d * d * 4.8) - exp(-4.8));
            vec3 col = mix(vec3(1., .54, .20), vec3(1., .88, .58), core * .65);
            gl_FragColor = vec4(col, (.28 * halo + .26 * core) * vBoost);
            #include <colorspace_fragment>
          }`,
      });
      const glows = new THREE.Points(geometry, material), size = new THREE.Vector2();
      glows.onBeforeRender = renderer => { material.uniforms.pixels.value = renderer.getDrawingBufferSize(size).y; };
      this.group.add(glows);
    }
    return { group: this.group, glowTimeUniform };
  }
}

function randomGenerator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const iron = "#313a3f", sill = "#9c907c", ledge = "#b6a897", snow = "#c0d2dd";
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function wreath(b: Architecture, x: number, y: number, z: number, radius = .22) {
  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    b.part("round", "needles", i % 2 ? "#214b37" : "#2e5e46", x + Math.cos(a) * radius, y + Math.sin(a) * radius, z, radius * .62, radius * .62, radius * .36, 0, 0, a);
    if (i % 3 === 0) b.glow(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + .04, .18, false, 1);
  }
  // Small crimson velvet bow at the top of the wreath
  b.box("paint", "#9e2036", x - radius * .24, y + radius * .92, z + .04, radius * .42, radius * .24, .04, 0, 0, .28);
  b.box("paint", "#9e2036", x + radius * .24, y + radius * .92, z + .04, radius * .42, radius * .24, .04, 0, 0, -.28);
}

function festoonGarland(b: Architecture, a: THREE.Vector3, c: THREE.Vector3, sag: number, bulbs: number) {
  b.orient();
  let prev = a;
  for (let i = 1; i <= bulbs; i++) {
    const t = i / bulbs;
    const p = a.clone().lerp(c, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    b.beam("metal", "#252b2e", prev, p, .016);
    if (i < bulbs) {
      b.part("round", "lit", "#ffde9c", p.x, p.y - .04, p.z, .055, .072, .055);
      b.glow(p.x, p.y - .04, p.z, .38, false, 1);
    }
    prev = p;
  }
}

function windowBay(b: Architecture, x: number, bottom: number, z: number, w: number, h: number, shade: number, cottage = false) {
  // City facades keep roughly a third of windows lit so the backdrop recedes behind the tree.
  const lit = shade > (cottage ? .40 : .62);
  const glass = lit ? ["#b9814c", "#c99159", "#9c7047", "#d3a46f"][Math.floor(shade * 127) % 4] : "#3f5163";
  const frame = cottage ? "#564135" : "#454844";
  b.box(cottage ? "wood" : "stone", cottage ? "#79634e" : sill, x, bottom + h * .5, z + .04, w + .21, h + .20, .12);
  b.box("paint", "#22282b", x, bottom + h * .5, z + .112, w + .055, h + .035, .045);
  b.box(lit ? "lit" : "glass", glass, x, bottom + h * .5, z + .137, w, h, .025);
  if (lit) {
    const curtainW = w * (.06 + .105 * (shade * 19 % 1));
    const curtain = shade > .76 ? "#ad8b6b" : "#7a6858";
    for (const side of [-1, 1]) b.box("paint", curtain, x + side * (w - curtainW) * .5, bottom + h * .50, z + .153, curtainW, h * .99, .018);
    if (shade > .84) b.box("wood", "#796b58", x, bottom + h * .87, z + .16, w, .24 * h, .02);
  }
  b.box("wood", frame, x, bottom + h * .50, z + .174, .047, h, .036);
  b.box("wood", frame, x, bottom + h * (cottage ? .52 : .71), z + .176, w, .043, .035);
  b.box("stone", cottage ? "#8d8274" : ledge, x, bottom - .065, z + .12, w + .31, .10, .29);
  b.box("snow", snow, x, bottom - .002, z + .14, w + .30, .028, .28);
}

const letterPaths: Record<string, string[]> = {
  A: ["00 12 20", "05 15"], B: ["00 02 12 21 11 01", "11 20 10 00"],
  C: ["22 12 02 00 20"], E: ["22 02 00 20", "01 11"], F: ["00 02 22", "01 11"],
  I: ["00 02"], L: ["02 00 20"], P: ["00 02 12 21 11 01"], R: ["00 02 12 21 11 01", "11 20"],
  T: ["02 22", "12 10"],
};
function fascia(b: Architecture, word: string, x: number, y: number, z: number, h: number) {
  const advance = h * .81, first = x - (word.length - 1) * advance * .5;
  for (let k = 0; k < word.length; k++) {
    for (const path of letterPaths[word[k]] ?? []) {
      const coords = path.split(" ").map(pair => vec(
        first + k * advance + (Number(pair[0]) - 1) * h * .27,
        y + ((pair[1] === "5" ? .9 : Number(pair[1])) - 1) * h * .5,
        z,
      ));
      for (let i = 1; i < coords.length; i++) b.beam("lit", "#d4b782", coords[i - 1], coords[i], h * .058, h * .038);
    }
  }
}

function shop(b: Architecture, x: number, z: number, width: number, accent: string, word: string) {
  const h = 2.54;
  b.box("wood", accent, x, h * .5, z + .15, width - .17, h, .29);
  b.localizedLight(x - width * .27, 1.42, z + .45);
  b.localizedLight(x + width * .27, 1.42, z + .45);
  for (const side of [-1, 1]) {
    const cx = x + side * width * .272, w = width * .303;
    b.box("wood", "#c6aa80", cx, 1.12, z + .305, w + .105, 1.76, .065);
    const dark = word === "ATELIER" && side > 0;
    b.box(dark ? "glass" : "lit", dark ? "#4e6472" : side < 0 ? "#d2a26b" : "#b89069", cx, 1.12, z + .344, w, 1.67, .035);
    if (!dark) {
      const shadeX = cx + (side > 0 ? .17 : -.12) * w;
      b.box("metal", "#483d36", shadeX, 1.87, z + .363, .018, .34, .025);
      b.part("round", "metal", "#7c6146", shadeX, 1.65, z + .369, .34, .18, .032);
      b.box("lit", "#ffe4a8", shadeX, 1.58, z + .388, .20, .03, .016);
      b.glow(shadeX, 1.57, z + .40, .40);
    }
    for (const fraction of [-.31, 0, .31]) b.box("wood", accent, cx + w * fraction, 1.1, z + .374, .034, 1.7, .029);
    b.box("wood", accent, cx, 1.70, z + .375, w, .038, .031);
    b.box("wood", accent, cx, .42, z + .38, w, .038, .042);
    b.box("wood", "#6a513d", cx, .72, z + .363, w * .91, .047, .027);
    for (let j = 0; j < 6; j++) {
      const itemH = .13 + .12 * Math.abs(Math.sin(j * 3.14 + cx * 1.3 + j * .47));
      b.box("paint", ["#826c50", "#555949", "#74564c"][j % 3], cx + (j - 2.5) * w * .139, .74 + itemH * .5, z + .357, w * .079, itemH, .024);
    }
    b.box("wood", "#524b3e", cx, .15, z + .32, w, .16, .07);
    // Subtle snow drifts hugging the storefront kickplate
    b.part("round", "snow", snow, cx + side * w * .22, .02, z + .44, w * .68, .12, .38);
  }
  const dw = width * .147;
  b.box("wood", "#343631", x, 1.04, z + .315, dw, 2.03, .052);
  b.box("lit", "#a6815b", x, 1.43, z + .35, dw * .76, .92, .028);
  b.box("metal", "#cfa96f", x + dw * .35, .91, z + .376, .026, .17, .03);
  wreath(b, x, 1.46, z + .39, Math.min(.23, dw * .28));

  b.box("wood", accent, x, 2.29, z + .333, width - .26, .40, .10);
  fascia(b, word, x, 2.29, z + .397, .195);
  // Subtle warm fairy-light dots lining the shop cornice
  for (let k = -3; k <= 3; k++) {
    b.glow(x + (k / 3.4) * (width * .45), 2.54, z + .47, .20, false, 1);
  }
  if (word === "CAFE" || word === "ATELIER") {
    const aw = width * .86, az = z + .58;
    b.box("wood", accent, x, 2.18, az, aw, .079, .79, .18);
    for (let j = 0; j < 12; j++) b.box("paint", j % 2 ? "#7a6f5d" : accent, x + (j - 5.5) * aw / 12, 2.196, az, aw / 12, .071, .77, .18);
    b.box("snow", snow, x, 2.24, az, aw * .98, .026, .74, .18);
    b.box("wood", accent, x, 2.047, z + .96, aw, .11, .035);
  }
  b.box("metal", "#635b4d", x, 2.53, z + .357, width - .09, .06, .21);
}

function cityBuilding(
  b: Architecture,
  x: number,
  z: number,
  angle: number,
  w: number,
  h: number,
  floors: number,
  color: string,
  accent: string,
  word: string,
  random: () => number,
  brick = false,
) {
  b.orient(x, z, angle);
  const d = 4.7, surface = brick ? "brick" : "stone";
  b.shadow(0, 0, w * .53, 1.05);
  b.box(surface, color, 0, h * .5, -d * .5, w, h, d);
  shop(b, 0, 0, w, accent, word);
  for (const side of [-1, 1]) {
    for (let y = 2.71; y < h - .18; y += .49) b.box("stone", sill, side * (w * .5 - .16), y, .03, .32, .43, .09);
  }
  const floorH = (h - 2.68) / floors;
  const columns = w > 7.2 ? 4 : 3;
  for (let floor = 0; floor < floors; floor++) {
    const bottom = 2.96 + floorH * floor;
    if (floor === 0 || floor === floors - 1) b.box("stone", sill, 0, bottom - .18, .04, w + .09, .11, .18);
    for (let col = 0; col < columns; col++) {
      const winX = (col + .5 - columns * .5) * (w - .59) / columns;
      windowBay(b, winX, bottom, .02, Math.min(1.07, (w - .7) / columns * .59), Math.min(1.59, floorH * .73), random());
      if (floor === 0 || (floor === floors - 1 && !brick)) {
        const bw = Math.min(1.58, w / columns * .78);
        b.box("stone", sill, winX, bottom - .12, .25, bw, .12, .49);
        b.box("metal", iron, winX, bottom + .45, .45, bw, .044, .048);
        b.box("metal", iron, winX, bottom + .054, .45, bw, .035, .035);
        for (let bar = 0; bar < 8; bar++) b.box("metal", iron, winX + bw * (bar / 7 - .5), bottom + .25, .45, .022, .43, .023);
      }
    }
  }
  b.box("stone", sill, 0, h - .10, -d * .5, w + .21, .17, d + .16);
  b.box("stone", ledge, 0, h + .065, -d * .5, w + .35, .16, d + .29);
  b.box("slate", "#414a52", 0, h + .64, -d * .47, w - .16, 1.12, d * .74);
  b.box("slate", "#53606b", 0, h + .64, -.28, w + .18, 1.35, .13, -.35);
  b.box("snow", snow, 0, h + 1.24, -d * .46, w - .13, .078, d * .78);
  for (let j = 0; j < columns - 1; j++) {
    const dx = (j - (columns - 2) * .5) * (w - .4) / columns;
    b.box("metal", "#454d50", dx, h + .48, -.075, .74, .85, .49);
    b.box("glass", "#647383", dx, h + .47, .189, .43, .54, .04);
    b.part("gable", "slate", "#29383e", dx, h + .86, -.045, .94, .30, .64);
  }
  for (const side of [-1, 1]) {
    const cx = side * (w * .39);
    b.box("brick", "#745751", cx, h + 1.35, -1.63, .54, .91, .55);
    b.box("stone", sill, cx, h + 1.82, -1.63, .65, .11, .67);
    b.part("post", "brick", "#875e50", cx, h + 2.01, -1.63, .24, .29, .24);
  }
  for (const side of [-1, 1]) {
    b.orient(x + side * Math.cos(angle) * w * .5, z - side * Math.sin(angle) * w * .5, angle + side * Math.PI / 2);
    for (const distance of [1.10, 3.43]) {
      for (let floor = 0; floor < floors; floor++) {
        windowBay(b, side * distance, 2.96 + floor * floorH, 0, .78, Math.min(1.50, floorH * .73), random());
      }
    }
  }
}

function pitchedRoof(b: Architecture, x: number, base: number, z: number, w: number, d: number, rise: number, wall: string, litEaves = false) {
  b.part("gable", "wood", wall, x, base, z, w, rise, d);
  const half = w * .5 + .24, run = rise + .13, angle = Math.atan2(run, half), length = Math.hypot(half, run);
  for (const side of [-1, 1]) {
    const rotation = -side * angle, cx = x + side * half * .5, cy = base + rise - run * .5;
    b.box("wood", "#4c423c", cx, cy, z, length, .20, d + .55, 0, 0, rotation);
    b.box("slate", "#505760", cx, cy + .103, z, length + .025, .076, d + .62, 0, 0, rotation);
    b.box("snow", "#bdd0dc", cx, cy + .168, z, length - .02, .074, d + .62, 0, 0, rotation);
    b.box("metal", "#505152", x + side * half, base - .14, z, .077, .084, d + .54);
    if (litEaves) {
      const bulbs = Math.max(4, Math.round(length * 1.9));
      for (let k = 0; k <= bulbs; k++) {
        const u = k / bulbs;
        const bx = x + side * u * half;
        const by = base + rise - u * run - .07;
        const bz = z + d * .5 + .30;
        b.part("round", "lit", "#ffe4a8", bx, by, bz, .042, .042, .042);
        b.glow(bx, by, bz, .22, false, 1);
      }
    }
  }
}

function cabin(b: Architecture, x: number, z: number, angle: number, w: number, plaster: string, wood: string, random: () => number) {
  b.orient(x, z, angle);
  const deep = 4.65, eave = 3.75, ridge = 2.32;
  b.shadow(0, .2, w * .52, .96);
  b.box("stone", "#766e64", 0, .27, -deep * .5, w + .08, .54, deep + .06);
  b.box("paint", plaster, 0, eave * .5 + .20, -deep * .5, w, eave - .40, deep);
  pitchedRoof(b, 0, eave, -deep * .5, w, deep, ridge, wood, true);
  b.box("wood", wood, 0, eave - .2, .046, w, .17, .14);
  b.box("wood", wood, 0, eave + .74, .066, .16, 1.48, .16);
  for (const edge of [-1, 1]) {
    b.box("wood", wood, edge * (w * .5 - .1), eave * .5, .06, .17, eave, .17);
    b.beam("wood", wood, vec(edge * .38, eave + .04, .069), vec(edge * (w * .34), eave + .59, .069), .11, .12);
  }
  windowBay(b, 0, eave + .35, .07, 1.23, .95, .88, true);

  const porchX = w * .15, pw = 2.36, pd = 1.10;
  b.box("wood", wood, porchX, 1.13, .083, .93, 2.24, .14);
  b.box("wood", "#494036", porchX, 1.14, .17, .73, 2.06, .07);
  b.box("lit", "#b58f67", porchX, 1.60, .215, .50, .66, .025);
  b.box("wood", wood, porchX, 1.60, .245, .035, .66, .03);
  b.box("metal", "#c3aa7c", porchX + .26, 1.04, .245, .045, .16, .043);
  wreath(b, porchX, 1.24, .24, .19);
  b.box("stone", "#787a77", porchX, .13, .64, pw, .24, pd + .29);
  b.box("stone", "#878781", porchX, .06, 1.47, pw + .12, .12, .39);
  for (const side of [-1, 1]) {
    const sx = porchX + side * (pw * .5 - .12);
    b.box("stone", "#77756d", sx, .37, pd, .30, .54, .29);
    b.box("wood", wood, sx, 1.43, pd, .16, 1.65, .17);
    b.beam("wood", wood, vec(sx, 1.85, pd), vec(sx - side * .30, 2.23, pd), .095, .10);
  }
  pitchedRoof(b, porchX, 2.16, .42, pw + .22, 1.76, .79, wood, true);

  const leftX = -w * .27, rightX = w * .37;
  windowBay(b, leftX, .99, .025, 1.33, 1.48, .73 + random() * .23, true);
  windowBay(b, rightX, 1.08, .025, .68, 1.20, random() * .49 + .35, true);
  for (const side of [-1, 1]) {
    b.box("wood", "#535b56", leftX + side * .91, 1.72, .095, .31, 1.54, .09);
    for (let slat = 0; slat < 7; slat++) b.box("wood", "#63706a", leftX + side * .91, 1.12 + slat * .19, .153, .27, .052, .038);
  }

  // Brick chimney emitting gentle hearth smoke
  b.box("brick", "#7c685b", -w * .29, eave + 1.70, -2.52, .79, 2.15, .75);
  b.box("stone", "#6c6a61", -w * .29, eave + 2.79, -2.52, .94, .13, .89);
  b.box("snow", snow, -w * .29, eave + 2.88, -2.52, .94, .06, .89);
  b.chimneyTop(-w * .29, eave + 2.95, -2.52);

  // Soft snowbank drifts nestled along the stone plinth
  b.part("round", "snow", snow, leftX, .08, .32, 2.2, .34, .85);
  b.part("round", "snow", snow, -w * .55, .10, -.12, 1.5, .38, .92);

  // Side wing
  const wx = -w * .66;
  b.box("wood", wood, wx, 1.22, -1.95, w * .37, 2.40, 3.15);
  pitchedRoof(b, wx, 2.4, -1.95, w * .39, 3.22, .88, wood);
  windowBay(b, wx, .88, -.34, .90, .92, .68, true);
  b.box("metal", "#433f37", porchX - .61, 1.81, .27, .17, .28, .19);
  b.box("lit", "#ffc270", porchX - .61, 1.81, .378, .10, .17, .025);
  b.glow(porchX - .61, 1.81, .40, .88, true);
  b.localizedLight(leftX, 1.63, .27);

  const sideX = x + Math.cos(angle) * w * .5, sideZ = z - Math.sin(angle) * w * .5;
  b.orient(sideX, sideZ, angle + Math.PI / 2);
  for (const localX of [1.24, 3.42]) windowBay(b, localX, 1.04, .015, .81, 1.27, .31 + random() * .62, true);
  b.box("wood", wood, deep * .5, eave - .11, .01, deep, .14, .12);
}

function streetLamp(b: Architecture, x: number, z: number, height: number) {
  b.orient(x, z);
  const post = height * .82;
  b.shadow(0, 0, .37, .30);
  b.part("post", "metal", iron, 0, .13, 0, .45, .26, .45);
  b.part("post", "metal", "#454d4d", 0, .34, 0, .25, .30, .25);
  b.part("post", "metal", iron, 0, post * .5 + .12, 0, .095, post - .20, .095);
  for (const [y, w] of [[.54, .18], [post * .83, .15], [post - .05, .21]]) b.part("post", "metal", iron, 0, y, 0, w, .11, w);
  const lightH = height - post;
  b.box("metal", iron, 0, post + .015, 0, .31, .10, .31);
  b.box("lit", "#ffdb94", 0, post + lightH * .46, 0, .25, lightH * .68, .25);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.beam("metal", iron, vec(sx * .12, post + .045, sz * .12), vec(sx * .179, post + lightH * .8, sz * .179), .031);
    }
  }
  b.box("metal", iron, 0, post + lightH * .81, 0, .43, .077, .43);
  b.part("round", "metal", "#4b4d49", 0, post + lightH * .88, 0, .46, .22, .46);
  b.part("round", "snow", snow, 0, post + lightH * .96, 0, .34, .08, .34);
  b.part("post", "metal", iron, 0, height + .021, 0, .065, .13, .065);
  // Subtle drift hugging the cast-iron plinth
  b.part("round", "snow", snow, .06, .03, -.04, .64, .12, .56);
  // Miniature festive evergreen collar tied on tall city lampposts
  if (height > 3.2) {
    wreath(b, 0, post * .82, .11, .18);
  }
  b.glow(0, post + lightH * .45, .19, 1.24, true);
}

function seat(b: Architecture, x: number, z: number, angle: number) {
  b.orient(x, z, angle);
  b.shadow(0, .01, 1.05, .46);
  for (const end of [-1, 1]) {
    const bx = end * .75;
    b.box("metal", iron, bx, .24, 0, .064, .45, .38);
    b.box("metal", iron, bx, .70, -.18, .052, .59, .057, .10);
    b.box("metal", iron, bx, .59, 0, .045, .044, .44);
  }
  for (let j = 0; j < 4; j++) b.box("wood", "#816c52", 0, .44, j * .112 - .16, 1.86, .061, .088);
  for (let j = 0; j < 3; j++) b.box("wood", "#82735b", 0, .62 + j * .119, -.20, 1.86, .085, .047, .10);
  b.box("snow", snow, 0, .935, -.20, 1.84, .036, .068, .10);
  b.part("round", "snow", snow, -.35, .48, -.02, .72, .055, .28);
  b.part("round", "snow", snow, .45, .48, -.03, .58, .048, .24);
}

function bareTree(b: Architecture, x: number, z: number, h: number, random: () => number) {
  b.orient(x, z, random() * 6);
  const bark = "#524c48";
  const trunk = vec(.035 * h, h * .76, .045 * h);
  b.shadow(0, 0, h * .13, h * .12);
  b.beam("wood", bark, vec(0, .015, 0), trunk, h * .035, h * .034, true);
  function branch(a: THREE.Vector3, angle: number, len: number, spread: number, order: number) {
    const end = vec(a.x + Math.cos(angle) * len * spread, a.y + len * (.78 + .2 * random()), a.z + Math.sin(angle) * len * spread);
    b.beam("wood", bark, a, end, len * (order >= 2 ? .057 : order === 1 ? .037 : .021), len * (order >= 2 ? .052 : order === 1 ? .035 : .02), true);
    if (order === 0) return;
    branch(end, angle + .25 + random() * .7, len * (.53 + .14 * random()), spread + .10, order - 1);
    branch(a.clone().lerp(end, .64), angle - .36 - random() * .86, len * (.49 + .12 * random()), spread + .19, order - 1);
  }
  for (let i = 0; i < 12; i++) {
    const t = .48 + i * .045 + random() * .02;
    branch(trunk.clone().multiplyScalar(t), i * 2.40, h * (.21 + (1 - t) * .14), .72 + random() * .42, 3);
  }
}

// Organic feathered alpine spruces built from irregular frosted bough sprays
// so background evergreens match the refined realism of the hero fir tree.
function createVillaSpruces(specs: ReadonlyArray<[number, number, number]>, random: () => number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const deep = new THREE.Color("#112126");
  const mid = new THREE.Color("#1d3538");
  const frost = new THREE.Color("#627b8c");
  const snowTip = new THREE.Color("#93a8b8");
  const col = new THREE.Color();

  for (const [x, z, h] of specs) {
    const lean = (random() - .5) * h * .035;
    const whorls = 19;
    const spread = h * (.25 + random() * .05);
    for (let tier = 0; tier < whorls; tier++) {
      const t = (tier + .6) / whorls;
      const reach = spread * Math.pow(Math.max(.02, 1 - t * .96), .82);
      const y = h * (.08 + .90 * t);
      const twist = random() * Math.PI * 2;
      const arms = Math.max(5, Math.round(10 - t * 4));
      for (let k = 0; k < arms; k++) {
        const a = twist + (k / arms) * Math.PI * 2 + (random() - .5) * .28;
        const r = reach * (.72 + .42 * random());
        const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
        const tipY = y - (.26 + .16 * random()) * r;
        const sx = x + lean * t;
        const w = .26 + .12 * random();
        // Lower shaded pine spray
        positions.push(
          sx, y + h * .055, z,
          sx + dx - dz * w, tipY + .09 * r, z + dz + dx * w,
          sx + dx * 1.12 + dz * w * .72, tipY, z + dz * 1.12 - dx * w * .72,
        );
        const sideLight = .5 + .5 * Math.cos(a - .7);
        col.copy(deep).lerp(mid, .35 + .45 * sideLight + .2 * t);
        if (sideLight > .58 && random() < .55) col.lerp(frost, .32 + .28 * t);
        for (let j = 0; j < 3; j++) colors.push(col.r, col.g, col.b);

        // Occasional delicate snow dusting perched near upper outer bough tips
        if (random() < .34 + .22 * t) {
          const midR = .52 + .28 * random();
          const mx = sx + dx * midR, mz = z + dz * midR;
          const my = THREE.MathUtils.lerp(y + h * .04, tipY + .08 * r, midR) + .035;
          positions.push(
            mx, my + .05, mz,
            sx + dx * .96 - dz * w * .55, tipY + .11 * r, z + dz * .96 + dx * w * .55,
            sx + dx * 1.04 + dz * w * .45, tipY + .07 * r, z + dz * 1.04 - dx * w * .45,
          );
          col.copy(frost).lerp(snowTip, .28 + .42 * sideLight);
          for (let j = 0; j < 3; j++) colors.push(col.r, col.g, col.b);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    fog: true,
  }));
}

// Continuous lush snow-dusted garden hedgerow with irregular overlapping foliage tufts.
function hedge(b: Architecture, x: number, z: number, len: number, angle: number, random: () => number) {
  b.orient(x, z, angle);
  b.shadow(0, 0, len * .55, .56);
  // Solid continuous inner evergreen body prevents bead-like gaps between tufts
  b.box("needles", "#1f342c", 0, .31, 0, len + .24, .56, .62);
  b.box("snow", "#adbfcb", 0, .61, -.02, len + .12, .055, .44);
  const count = Math.max(8, Math.round(len * 3.1));
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1) - .5;
    const px = u * len + (random() - .5) * .12;
    const pz = (random() - .5) * .18;
    const taper = 1 - .20 * Math.pow(Math.abs(u) * 2, 2.6);
    const h = (.56 + .20 * random()) * taper;
    const w = (.58 + .28 * random()) * taper;
    const tone = ["#253e35", "#2e483e", "#1d322a"][i % 3];
    b.part("round", "needles", tone, px, h * .48, pz, w, h, w * .86, (random() - .5) * .18, random() * 3, (random() - .5) * .18);
    if (random() > .22) {
      b.part("round", "snow", "#b4c7d3", px, h * .77, pz - .02, w * .80, .10 + random() * .05, w * .62, .06, random() * 3, (random() - .5) * .10);
    }
    if (i % 4 === 1) {
      b.glow(px, h * .60, pz + w * .38, .21, false, 1);
    }
  }
}

// Layered snow-capped alpine mountain ridges rising behind the foothill villas.
function createAlpineFoothills() {
  const geo = new THREE.PlaneGeometry(210, 48, 180, 32);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -68);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nearBand = Math.exp(-Math.pow((z + 52 + 3.2 * Math.sin(x * .07)) / 7.5, 2));
    const farBand = Math.exp(-Math.pow((z + 78 - 4.5 * Math.cos(x * .055)) / 10.5, 2));
    const nearPeak = 4.6
      + 3.1 * Math.abs(Math.sin(x * .065 + .4))
      + 1.6 * Math.sin(x * .155 - .9)
      + .65 * Math.cos(x * .34);
    const farPeak = 9.2
      + 5.4 * Math.pow(Math.abs(Math.sin(x * .048 - .6)), 1.25)
      + 2.8 * Math.sin(x * .118 + 1.2)
      + 1.1 * Math.sin(x * .26);
    // Keep a gentle saddle behind the central tree star so the golden topper pops against dark sky
    const centerDip = 1 - .28 * Math.exp(-x * x * .0045);
    pos.setY(i, -.15 + (nearBand * nearPeak + farBand * farPeak) * centerDip);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `
      varying vec3 vNormal, vWorld;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.);
        vWorld = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vNormal, vWorld;
      #include <fog_pars_fragment>
      ${noise}
      void main() {
        vec3 n = normalize(vNormal);
        vec3 moonDir = normalize(vec3(.78, .34, -.42));
        float lit = smoothstep(-.12, .52, dot(n, moonDir));
        float rockNoise = noise2(vWorld.xz * .32) * .65 + noise2(vWorld.xz * 1.1) * .35;
        float snowLine = smoothstep(.42, .72, n.y + .22 * (vWorld.y / 12.) + .14 * (rockNoise - .5));
        vec3 rock = mix(vec3(.026, .044, .078), vec3(.082, .112, .165), lit);
        vec3 ridgeSnow = mix(vec3(.058, .092, .148), vec3(.23, .30, .40), lit);
        vec3 col = mix(rock, ridgeSnow, snowLine);
        // Atmospheric alpine valley haze separating near & far peaks
        float depthMist = smoothstep(42., 92., -vWorld.z);
        float valley = exp(-max(vWorld.y, 0.) * .26) * .48;
        col = mix(col, vec3(.082, .118, .178), clamp(depthMist * .58 + valley, 0., .82));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "Alpine foothills";
  return mesh;
}

function createChimneySmoke(chimneys: readonly THREE.Vector3[]) {
  const perChimney = 18;
  const total = chimneys.length * perChimney;
  const origins = new Float32Array(total * 3);
  const seeds = new Float32Array(total * 2);
  let idx = 0;
  for (let c = 0; c < chimneys.length; c++) {
    const ch = chimneys[c];
    for (let k = 0; k < perChimney; k++) {
      origins[idx * 3] = ch.x;
      origins[idx * 3 + 1] = ch.y;
      origins[idx * 3 + 2] = ch.z;
      seeds[idx * 2] = k / perChimney;
      seeds[idx * 2 + 1] = c * 3.7 + k * 1.31;
      idx++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(origins, 3));
  geo.setAttribute("seed", new THREE.BufferAttribute(seeds, 2));
  const uniforms = { time: { value: 0 }, pixels: { value: 800 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec2 seed;
      uniform float time, pixels;
      varying float vAlpha;
      void main() {
        float life = fract(seed.x + time * .068);
        vec3 p = position;
        p.y += life * 4.4;
        p.x += life * 1.35 + sin(time * .55 + seed.y + life * 4.2) * (.12 + .42 * life);
        p.z += cos(time * .42 + seed.y + life * 3.1) * (.08 + .25 * life);
        vAlpha = smoothstep(0., .16, life) * (1. - smoothstep(.38, 1., life)) * .115;
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        float radius = (.36 + 1.35 * life);
        gl_PointSize = clamp(radius * pixels * projectionMatrix[1][1] / max(1., -2. * eye.z), 4., 92.);
      }`,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        if (d >= 1. || vAlpha < .002) discard;
        float soft = exp(-d * d * 2.8) * (1. - d * d);
        gl_FragColor = vec4(vec3(.70, .77, .85), vAlpha * soft);
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  const vp = new THREE.Vector2();
  pts.onBeforeRender = renderer => {
    uniforms.pixels.value = renderer.getDrawingBufferSize(vp).y;
  };
  pts.frustumCulled = false;
  return { pts, uniforms };
}

function makeGround(place: Place, pools: THREE.Vector2[], shadows: THREE.Vector4[]) {
  const geometry = new THREE.PlaneGeometry(145, 128);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -.002, -43);
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      lamps: { value: pools.slice(0, 10) },
      count: { value: Math.min(pools.length, 10) },
      occluders: { value: shadows.slice(0, 24) },
      occluderCount: { value: Math.min(shadows.length, 24) },
      uTreeLight: { value: 0 },
      uTreeColor: { value: new THREE.Color(1.0, 0.54, 0.18) },
      uParticles: { value: 0 },
    }]),
    vertexShader: `varying vec2 vGround;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        vGround = position.xz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 vGround;
      uniform vec2 lamps[10];
      uniform int count;
      uniform vec4 occluders[24];
      uniform int occluderCount;
      uniform float uTreeLight, uParticles;
      uniform vec3 uTreeColor;
      #include <fog_pars_fragment>
      ${noise}
      ${pavingGLSL}
      void main() {
        vec2 p = vGround;
        float n = noise2(p * .75);
        float grit = noise2(p * 19.);
        float specMask = 0.;
        ${place === "city" ? `
          // Individual granite setts with subtle frosted bevel sheen catching lantern & tree light.
          vec2 tiled = graniteSetts(p);
          vec2 f = fract(tiled), d = min(f, 1. - f);
          float seamDist = min(d.x, d.y);
          float aa = clamp(fwidth(seamDist), .015, .14);
          float face = smoothstep(.018 - aa * .3, .06 + aa, seamDist);
          float settRand = rand2(floor(tiled));
          float tone = .62 + .35 * settRand + .12 * grit;
          vec3 stone = mix(vec3(.048, .058, .070), vec3(.152, .168, .178) * tone, face);
          float sweep = smoothstep(.43, .75, noise2(p * .35 + 7.) * .72 + .28 * n);
          vec3 color = mix(stone, vec3(.28, .33, .37), sweep * (.44 + .22 * grit));
          float border = min(abs(abs(p.x) - 3.2), abs(abs(p.x) - 3.35));
          color = mix(color, vec3(.20, .20, .19), 1. - smoothstep(.015, .065, border));
          specMask = face * (1. - sweep * .6) * (.45 + .55 * settRand);
        ` : `
          float path = gardenPath(p, grit);
          vec2 slab = gardenSlabs(p);
          vec2 f = fract(slab), d = min(f, 1. - f);
          float joint = 1. - smoothstep(.015, .075, min(d.x, d.y));
          float slabRand = rand2(floor(slab));
          vec3 pathColor = vec3(.16, .16, .158) * (.78 + .20 * slabRand + .13 * grit - .24 * joint);
          vec3 bank = mix(vec3(.18, .235, .258), vec3(.28, .33, .362), n * .77 + grit * .15);
          vec3 color = mix(bank, pathColor, path * .83);
          specMask = path * (1. - joint) * (.35 + .45 * slabRand);
        `}
        color *= vec3(.26, .35, .49);
        for (int i = 0; i < 24; i++) {
          if (i >= occluderCount) break;
          vec4 o = occluders[i];
          vec2 q = (p - o.xy) / o.zw;
          color *= 1. - .66 * exp(-dot(q, q) * 2.1);
        }
        // Soft grounded contact shadow for solid fir; smoothly fades out for glowing particle forms.
        float r2 = dot(p, p);
        float under = exp(-dot(p * vec2(.80, 1.02), p * vec2(.80, 1.02)) * 1.15);
        color *= 1. - .58 * (1. - uParticles * .90) * under;

        // Warm pools from streetlamps and chalet porch lanterns
        for (int i = 0; i < 10; i++) {
          if (i >= count) break;
          vec2 delta = p - lamps[i];
          float pool = exp(-dot(delta, delta) * .42);
          color += vec3(.095, .052, .022) * pool * (.80 + .20 * n + .28 * specMask);
        }

        // Dynamic radial bounce light & subtle cobblestone shimmer from the Christmas tree
        float treePool = exp(-r2 * .21) * (.82 + .18 * n + .48 * specMask);
        float centerAura = uParticles * exp(-r2 * .95) * (.18 + .42 * uTreeLight);
        color += uTreeColor * (.15 * uTreeLight + .065 * uParticles) * treePool;
        color += uTreeColor * .22 * centerAura;

        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  while (material.uniforms.lamps.value.length < 10) material.uniforms.lamps.value.push(new THREE.Vector2());
  while (material.uniforms.occluders.value.length < 24) material.uniforms.occluders.value.push(new THREE.Vector4());
  return new THREE.Mesh(geometry, material);
}

export function createNeighborhood(kind: Place): THREE.Group {
  const b = new Architecture();
  const random = randomGenerator(kind === "city" ? 371831 : 181409);
  b.orient();

  if (kind === "city") {
    cityBuilding(b, -7.0, -18.9, -.19, 7.1, 8.9, 3, "#8c8173", "#384f4b", "CAFE", random);
    cityBuilding(b, .15, -21.9, .34, 7.38, 8.12, 2, "#a19580", "#563f40", "LIBRAIRIE", random);
    cityBuilding(b, 9.1, -20.2, -.44, 6.57, 9.10, 3, "#856c5f", "#374b53", "ATELIER", random, true);
    cityBuilding(b, -13.3, -12.7, .53, 5.89, 8.25, 2, "#907568", "#5c4745", "EPICERIE", random, true);
    cityBuilding(b, 16.3, -16.7, -.58, 6.9, 8.5, 3, "#827c70", "#485953", "CAFE", random);
    // Deep alley closure facades prevent flat grey-blue horizon bands peeking between corners
    cityBuilding(b, -12.2, -29.8, .18, 7.8, 9.9, 3, "#7c7268", "#3e4b4d", "LIBRAIRIE", random, true);
    cityBuilding(b, 5.22, -35.8, -.24, 6.65, 10.7, 3, "#796f63", "#63534d", "ATELIER", random);
    cityBuilding(b, 14.8, -29.5, -.28, 7.6, 9.6, 3, "#84766b", "#46524b", "EPICERIE", random);
    cityBuilding(b, -21, -10.4, .49, 8.85, 10.2, 3, "#82766c", "#484740", "CAFE", random);
    cityBuilding(b, 23, -12, -.5, 8.29, 9.89, 3, "#8a786d", "#574b43", "ATELIER", random);

    for (const [x, z, height] of streetLamps.city) streetLamp(b, x, z, height);
    seat(b, -5.35, -5.38, .30);
    seat(b, 6.28, -7.93, -.32);
    bareTree(b, -9.3, -9.0, 6.55, random);
    bareTree(b, 7.20, -11.82, 5.82, random);
    bareTree(b, -18, -6.87, 6.65, random);
    bareTree(b, 14.32, -8.51, 6.90, random);

    // Overhead warm festive café string lights draping across the flanking plaza bays
    festoonGarland(b, vec(-10.8, 5.3, -14.2), vec(-4.50, 3.65, -5.80), .78, 12);
    festoonGarland(b, vec(-8.62, 3.45, -11.10), vec(-5.4, 5.1, -18.1), .65, 10);
    festoonGarland(b, vec(5.13, 3.70, -8.70), vec(12.2, 5.2, -16.8), .82, 12);
    festoonGarland(b, vec(4.35, 3.30, -18.02), vec(7.6, 5.0, -19.5), .45, 7);
    festoonGarland(b, vec(-6.2, 5.8, -18.4), vec(1.8, 5.5, -20.8), .75, 11);
  } else {
    cabin(b, -4.15, -15.6, -.48, 5.65, "#a49d89", "#776256", random);
    cabin(b, 5.15, -18.5, .42, 6.10, "#a79882", "#6a5548", random);
    cabin(b, -15.2, -22.2, .26, 6.36, "#978f7b", "#695748", random);
    // Shifted gently back so the far-right frame flows naturally into snowy alpine pines
    cabin(b, 16.4, -19.8, -.40, 5.90, "#aaa08c", "#736050", random);
    cabin(b, .45, -34.2, .10, 5.76, "#918778", "#645446", random);

    for (const [x, z, len, angle] of [
      [-4.43, -8.3, 3.2, .10],
      [5.32, -10.8, 3.45, -.12],
      [-10.2, -8.6, 4.6, .56],
      [11.6, -9.8, 4.4, -.58],
    ]) {
      hedge(b, x, z, len, angle, random);
    }

    bareTree(b, -8.3, -9.8, 5.05, random);
    bareTree(b, 7.85, -10.9, 5.45, random);
    for (const [x, z, height] of streetLamps.villas) streetLamp(b, x, z, height);
  }

  const { group, glowTimeUniform } = b.finish();
  const ground = makeGround(kind, b.pools, b.shadows);
  group.add(ground);

  let smokeUniforms: { time: { value: number } } | undefined;
  if (kind === "villas") {
    const spruces: ReadonlyArray<[number, number, number]> = [
      [-9.8, -15.6, 7.2], [-12.2, -18.4, 8.6], [-8.2, -23.0, 8.0],
      [10.2, -15.2, 7.1], [12.0, -18.8, 8.8], [8.8, -24.0, 8.1],
      [.3, -25.2, 6.8], [-3.2, -28.5, 8.3], [4.6, -29.2, 7.6],
      [-14.8, -13.6, 5.9], [14.2, -13.8, 6.2], [-18.5, -20.5, 9.2],
      [19.2, -17.2, 8.8], [-11.2, -31.5, 9.5], [11.8, -32.2, 9.2],
      [-6.5, -33.5, 8.4], [7.2, -34.0, 8.7],
    ];
    group.add(createVillaSpruces(spruces, random));
    group.add(createAlpineFoothills());
    if (b.chimneys.length) {
      const smoke = createChimneySmoke(b.chimneys);
      smokeUniforms = smoke.uniforms;
      group.add(smoke.pts);
    }
  }

  group.userData.snowContacts = b.shadows;
  group.userData.updateAtmosphere = (
    elapsed: number,
    treeLight: number,
    treeColor: THREE.Color,
    particles: number,
  ) => {
    ground.material.uniforms.uTreeLight.value = treeLight;
    ground.material.uniforms.uTreeColor.value.copy(treeColor);
    ground.material.uniforms.uParticles.value = particles;
    if (glowTimeUniform) glowTimeUniform.value = elapsed;
    if (smokeUniforms) smokeUniforms.time.value = elapsed;
  };
  group.name = kind === "city" ? "Old town square" : "Hillside houses";
  return group;
}
