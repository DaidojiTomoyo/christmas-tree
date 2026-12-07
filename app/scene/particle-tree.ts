import * as THREE from "three";
import { STAR_HEIGHT } from "./decorations";
import { createCrystalTree, createFireflies } from "./ice-and-fireflies";

const TAU = Math.PI * 2;
const CROWN_HEIGHT = 5.55;

export function createParticleTree(tips: THREE.Vector3[]) {
  let seed = 0x917fb5;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const positions: number[] = [], colors: number[] = [], traits: number[] = [];
  const deepPine = new THREE.Color("#147b57"), mint = new THREE.Color("#8ae3ac");
  const amber = new THREE.Color("#cf8f40"), champagne = new THREE.Color("#fff0ae");
  const garnet = new THREE.Color("#ac2948"), rose = new THREE.Color("#ff9d8e");
  const tint = new THREE.Color();
  function mote(x: number, y: number, z: number, color: THREE.Color, diameter: number, kind = 0) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    traits.push(random(), random(), diameter, kind);
  }

  // Follow real boughs back from their tips. The sideways pairs fan out
  // from each spine, preserving the spaces between whorls at every angle.
  for (const tip of tips) {
    const radius = Math.hypot(tip.x, tip.z);
    if (radius < .025) continue;
    const sideX = -tip.z / radius, sideZ = tip.x / radius;
    const count = Math.ceil(11 + 9 * radius);
    for (let i = 0; i < count; i++) {
      const t = .12 + .88 * random() ** .72;
      const wing = (i % 2 ? -1 : 1) * random() * (.018 + .105 * radius) * Math.sin(t * Math.PI);
      const height = tip.y + radius * (.19 * (1 - t) - .10 * Math.sin(t * Math.PI))
        + .055 * (random() - .5) - .28 * Math.abs(wing);
      tint.copy(deepPine).lerp(mint, (.18 + .72 * t) * random() ** 1.65);
      mote(tip.x * t + sideX * wing, height, tip.z * t + sideZ * wing, tint, .013 + .017 * random());
    }
  }

  for (let i = 0; i < 280; i++) {
    const y = .04 + random() * 5.49;
    const angle = random() * TAU;
    const r = (.015 + .068 * (1 - y / CROWN_HEIGHT)) * Math.sqrt(random());
    tint.copy(amber).lerp(deepPine, .46 * random()).multiplyScalar(.87);
    mote(Math.cos(angle) * r, y, Math.sin(angle) * r, tint, .025);
  }

  // Two delicate strands in a single open garland with small hanging scallops.
  for (let i = 0; i < 1160; i++) {
    const t = (i + random() * .55) / 1160;
    const angle = .66 + 4.85 * TAU * t;
    const r = 1.67 * (1 - t) ** .82 + .065 + .014 * Math.sin(190 * t);
    const y = .66 + 4.68 * t + (1 - .6 * t) * .076 * Math.cos(angle * 2.7)
      + (i % 2 ? .02 : -.02) * Math.sin(188 * t);
    tint.copy(amber).lerp(champagne, random() * .95);
    mote(r * Math.cos(angle), y, r * Math.sin(angle), tint, i % 13 === 0 ? .067 : .020 + random() * .011, 1);
  }

  // The aurora sweeps around the crown in two folded veils. More motes
  // gather along each crest; the tails are thinner and optically softer.
  for (let i = 0; i < 3600; i++) {
    const t = random(), fold = (random() - .5) * 2;
    const strand = i % 2;
    const angle = t * TAU * 2.45 + strand * Math.PI + .20 * Math.sin(t * 13.) + .065 * fold;
    const r = 1.67 * (1 - t) ** .82 + .075 + fold * .035;
    const y = .70 + 4.64 * t + .18 * Math.sin(angle * 2. + t * 5.) +
      Math.sign(fold) * fold ** 2 * (.11 + .085 * (1 - t));
    mote(Math.cos(angle) * r, y, Math.sin(angle) * r, mint, .020 + random() * .023, 4);
  }

  for (let i = 0; i < 31; i++) {
    const t = 1 - Math.sqrt(1 - (i + .5) / 31);
    const angle = .4 + i * 2.399963;
    const y = .82 + 4.3 * t, r = 1.61 * (1 - t) ** .82;
    const desired = new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle));
    let anchor = desired, nearest = Infinity;
    for (const tip of tips) {
      const distance = tip.distanceToSquared(desired);
      if (distance < nearest) { nearest = distance; anchor = tip; }
    }
    const radius = (.076 + random() * .022) * (1 - .22 * t);
    const stem = new THREE.Vector3(anchor.x * .92, anchor.y, anchor.z * .92);
    for (let j = 0; j < 5; j++) mote(stem.x, stem.y - .012 * j, stem.z, amber, .014, 1);
    for (let j = 0; j < 64; j++) {
      const h = 1 - 2 * (j + .5) / 64;
      const ring = Math.sqrt(1 - h * h), a = 2.399963 * j;
      if (i % 3 === 0) tint.copy(amber).lerp(champagne, .43 * (h + 1));
      else tint.copy(garnet).lerp(rose, .35 * (h + 1));
      mote(stem.x + radius * ring * Math.cos(a), stem.y - .046 - radius + radius * h,
        stem.z + radius * ring * Math.sin(a), tint, .020 + .007 * random(), 2);
    }
  }

  // A faceted gold star. Its light pattern gently follows the viewer's
  // azimuth, keeping a single clear outline even as the boughs turn.
  const starStart = positions.length / 3;
  for (let edge = 0; edge < 10; edge++) {
    const a = Math.PI / 2 + edge * TAU / 10, b = a + TAU / 10;
    const r1 = edge % 2 ? .108 : .25, r2 = edge % 2 ? .25 : .108;
    for (let j = 0; j < 72; j++) {
      const along = random(), fill = j % 3 === 0 ? 1 : Math.sqrt(random());
      const x = THREE.MathUtils.lerp(r1 * Math.cos(a), r2 * Math.cos(b), along) * fill;
      const y = THREE.MathUtils.lerp(r1 * Math.sin(a), r2 * Math.sin(b), along) * fill;
      const z = (1 - fill) * (j % 2 ? .105 : -.105);
      tint.copy(amber).lerp(champagne, .33 + .25 * (edge % 2) + .42 * random());
      mote(x, STAR_HEIGHT + y, z, tint, .021 + random() * .013, 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("tint", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("traits", new THREE.Float32BufferAttribute(traits, 4));
  const uniforms = {
    assembly: { value: 0 }, blend: { value: 0 }, light: { value: 0 },
    clock: { value: 0 }, viewportHeight: { value: 900 }, aurora: { value: 0 },
    frost: { value: 0 }, fireflies: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec3 tint;
      attribute vec4 traits;
      uniform float assembly, blend, light, clock, viewportHeight, aurora, frost, fireflies;
      varying vec3 color;
      varying float alpha, bright, glint;
      const float TAU = 6.2831853;
      void main() {
        float height = clamp(position.y / 5.98, 0., 1.);
        float start = .045 + .50 * height + .065 * traits.x;
        float end = start + .25 + .065 * traits.y;
        float veil = step(3.5, traits.w);
        float star = step(2.5, traits.w) - veil;
        if (star > .5) { start = .64 + .043 * traits.x; end = .92 + .05 * traits.y; }
        float fly = smoothstep(start, end, assembly);
        float sourceRadius = .32 + pow(traits.y, .70) * 2.05;
        float sourceAngle = floor(traits.x * 3.) * TAU / 3. + sourceRadius * 2.9 + .15 * sin(traits.y * 761.);
        vec2 rest = position.xz;
        if (star > .5) {
          vec2 right = normalize(vec2(modelViewMatrix[0][0], modelViewMatrix[2][0]));
          vec2 front = vec2(-right.y, right.x);
          float tilt = .48 * right.y;
          rest = (right * cos(tilt) + front * sin(tilt)) * position.x
               + (front * cos(tilt) - right * sin(tilt)) * position.z;
        }
        float targetAngle = atan(rest.y, rest.x);
        float angle = targetAngle + (1. - fly) * (mod(sourceAngle - targetAngle, TAU) + 2.2 + 6.5 * assembly);
        float radius = mix(sourceRadius, length(rest), fly);
        radius += .18 * sin(3.14159 * fly);
        vec3 p = vec3(cos(angle) * radius, mix(.053 + .06 * traits.x, position.y, fly),
                      sin(angle) * radius);
        p.y += (.12 + .10 * traits.y) * sin(3.14159 * fly);
        float stirring = sin(blend * 3.14159) * smoothstep(.75, 1., assembly);
        p.xz += stirring * .13 * vec2(sin(traits.x * 87.),cos(traits.y * 72.));
        float crest = pow(.5 + .5 * cos(height * 18. - clock * 1.55 + sin(angle * 2. + height * 5.)), 2.4);
        float curtain = aurora * veil * fly;
        p.xz += vec2(cos(angle),sin(angle)) * curtain * (.034 + .085 * crest);
        p.y += curtain * .09 * sin(height * 15. + angle * 2. - clock * 1.2);
        float arrival = clamp(1. - abs(fly - .63) * 2.0, 0., 1.);
        float luminous = step(.5, traits.w);
        float ignition = smoothstep((1. - height) * .91, (1. - height) * .91 + .075, light);
        float pulse = .90 + .10 * sin(clock * 1.5 + traits.y * 138.);
        color = mix(tint, vec3(1., .61, .24), (1. - fly) * .78);
        color += vec3(.24, .11, .035) * arrival;
        color *= 1. + ignition * luminous * .55;
        vec3 ice = mix(vec3(.025,.23,.44), vec3(.14,1.,.62), crest);
        ice = mix(ice,vec3(.72,1.,1.), crest * (.20 + .60 * luminous));
        ice *= .74 + .22 * traits.x + .24 * luminous + .36 * ignition;
        color = mix(color, ice, aurora * (1. - star));
        bright = luminous * (.35 + .55 * ignition) + arrival;
        glint = step(.991,traits.x) * (1. - star) * (.5 + .5 * pulse);
        color = mix(color, mix(vec3(1.,.75,.34),vec3(.77,1.,1.),aurora), glint * .83);
        color = mix(color, vec3(.60,.87,1.) * (.62 + .28 * traits.y + .24 * ignition), frost * star);
        float trail = (1. - smoothstep(end + .012, end + .14, assembly))
                    * (1. - smoothstep(.94, 1., assembly));
        float switchFront = smoothstep(max(0., .72 * height - .045), .72 * height + .22, blend);
        float presence = mix(trail, 1., switchFront);
        float groundSeed = step(.967, traits.x) * .56 * smoothstep(0., .065, assembly);
        alpha = max(groundSeed, smoothstep(start - .055, start + .095, assembly)) * presence;
        alpha *= (.60 + .34 * traits.x) * mix(pulse, 1., 1. - luminous);
        alpha *= mix(1., aurora * (.16 + .78 * crest), veil);
        alpha *= 1. - (frost + fireflies) * (1. - star);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(traits.z * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z)
          * (1. + .42 * arrival + .20 * ignition * luminous), 1.48, 15.) * (1. + 3. * glint);
      }`,
    fragmentShader: `
      varying vec3 color;
      varying float alpha, bright, glint;
      void main() {
        float radius = length(gl_PointCoord - .5) * 2.;
        if (radius >= 1. || alpha < .002) discard;
        float core = 1. - smoothstep(.15, .95, radius);
        if (glint > .1) {
          vec2 q = abs(gl_PointCoord - .5) * 2.;
          float ray = exp(-10. * min(q.x,q.y)) * (1. - radius);
          core = .61 * pow(ray, 2.) + .72 * exp(-9. * radius * radius);
        }
        gl_FragColor = vec4(color + bright * core * vec3(.18, .078, .018),
                            alpha * core);
        #include <colorspace_fragment>
      }`,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = 4;
  const viewport = new THREE.Vector2();
  cloud.onBeforeRender = renderer => { uniforms.viewportHeight.value = renderer.getDrawingBufferSize(viewport).y; };
  const group = new THREE.Group();
  group.name = "Particle fir";
  const crystals = createCrystalTree(random);
  const fireflies = createFireflies(random);
  group.add(cloud, crystals.mesh, fireflies.points);
  return {
    group,
    update(assembly: number, blend: number, light: number, time: number, auroraMix = 0, frostMix = 0, lanternMix = 0) {
      group.visible = assembly > 0 && (assembly < 1 || blend > .001);
      uniforms.assembly.value = assembly;
      uniforms.blend.value = blend;
      uniforms.light.value = light;
      uniforms.clock.value = time;
      uniforms.aurora.value = auroraMix;
      uniforms.frost.value = frostMix;
      uniforms.fireflies.value = lanternMix;
      // In the two dedicated geometries the shared cloud contributes only the topper.
      geometry.setDrawRange(frostMix + lanternMix >= .9999 ? starStart : 0, Infinity);
      crystals.update(assembly, blend * frostMix, light);
      fireflies.update(assembly, blend * lanternMix, light, time);
    },
  };
}
