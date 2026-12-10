import * as THREE from "three";
import { STAR_HEIGHT } from "./decorations";
import { createCrystalTree, createFireflies } from "./ice-and-fireflies";
import { DEFAULT_LIGHT_PALETTE, type LightPalette } from "./settings";

const TAU = Math.PI * 2;
const CROWN_HEIGHT = 5.55;

function createTopperCorona() {
  const geo = new THREE.PlaneGeometry(1.38, 1.38);
  const uniforms = {
    opacity: { value: 0 },
    color: { value: new THREE.Color(1.0, 0.80, 0.42) },
    clock: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 uv2;
      void main() {
        uv2 = (uv - .5) * 2.;
        vec4 eye = modelViewMatrix * vec4(0., ${STAR_HEIGHT.toFixed(2)}, 0., 1.);
        eye.xy += position.xy;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float opacity, clock;
      uniform vec3 color;
      varying vec2 uv2;
      void main() {
        float r2 = dot(uv2, uv2);
        if (r2 >= 1. || opacity < .002) discard;
        float fade = 1. - smoothstep(.55, 1., r2);
        float core = exp(-r2 * 18.);
        float soft = exp(-r2 * 4.5);
        vec2 a = abs(uv2);
        float ray = exp(-a.y * 28.) * exp(-a.x * 2.9) + exp(-a.x * 28.) * exp(-a.y * 3.1);
        vec2 d = abs(mat2(.7071, -.7071, .7071, .7071) * uv2);
        float diag = (exp(-d.y * 34.) * exp(-d.x * 5.6) + exp(-d.x * 34.) * exp(-d.y * 5.6)) * .45;
        float breath = .90 + .10 * sin(clock * 2.2);
        float g = (.36 * soft + .40 * core + .48 * ray + diag * .85) * fade * breath;
        vec3 col = mix(color, vec3(1., .97, .90), clamp(core * .55, 0., 1.));
        gl_FragColor = vec4(col, opacity * g);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, uniforms };
}

export function createParticleTree(tips: THREE.Vector3[]) {
  let seed = 0x917fb5;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const positions: number[] = [], colors: number[] = [], traits: number[] = [];
  const deepPine = new THREE.Color("#147f5a"), mint = new THREE.Color("#90e9b3");
  const amber = new THREE.Color("#d99944"), champagne = new THREE.Color("#fff2b6");
  const garnet = new THREE.Color("#b82b4c"), rose = new THREE.Color("#ffa596");
  const tint = new THREE.Color();
  // kind: 0 = foliage/trunk, 1 = garland, 2 = ornament, 3 = star, 4 = aurora veil, 5 = ground swirl eddy, 6 = galaxy nebula spiral
  function mote(x: number, y: number, z: number, color: THREE.Color, diameter: number, kind = 0) {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    traits.push(random(), random(), diameter, kind);
  }

  // Follow real boughs back from their tips, preserving the airy gaps between whorls.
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
      tint.copy(deepPine).lerp(mint, (.18 + .74 * t) * random() ** 1.55);
      mote(tip.x * t + sideX * wing, height, tip.z * t + sideZ * wing, tint, .013 + .018 * random(), 0);
    }
  }

  for (let i = 0; i < 300; i++) {
    const y = .04 + random() * 5.49;
    const angle = random() * TAU;
    const r = (.016 + .074 * (1 - y / CROWN_HEIGHT)) * Math.sqrt(random());
    tint.copy(amber).lerp(deepPine, .44 * random()).multiplyScalar(.9);
    mote(Math.cos(angle) * r, y, Math.sin(angle) * r, tint, .025, 0);
  }

  // Swirling luminous base stardust ring anchoring particle & aurora forms to the ground
  for (let i = 0; i < 420; i++) {
    const arm = i % 2;
    const t = random();
    const r = .26 + Math.pow(t, .72) * 1.54;
    const angle = arm * Math.PI + r * 3.1 + (random() - .5) * .68;
    const y = .035 + (1 - t) * .16 + random() * .11;
    tint.copy(amber).lerp(champagne, .35 + .6 * random());
    mote(Math.cos(angle) * r, y, Math.sin(angle) * r, tint, .016 + random() * .022, 5);
  }

  // Two delicate strands in a single open garland with small hanging scallops.
  for (let i = 0; i < 1260; i++) {
    const t = (i + random() * .55) / 1260;
    const angle = .66 + 5.0 * TAU * t;
    const r = 1.67 * (1 - t) ** .82 + .068 + .014 * Math.sin(190 * t);
    const y = .65 + 4.70 * t + (1 - .6 * t) * .078 * Math.cos(angle * 2.7)
      + (i % 2 ? .02 : -.02) * Math.sin(188 * t);
    tint.copy(amber).lerp(champagne, random() * .96);
    mote(r * Math.cos(angle), y, r * Math.sin(angle), tint, i % 12 === 0 ? .072 : .020 + random() * .012, 1);
  }

  // The aurora sweeps around the crown in two folded silk-like veils.
  for (let i = 0; i < 4000; i++) {
    const t = random(), fold = (random() - .5) * 2;
    const strand = i % 2;
    const angle = t * TAU * 2.55 + strand * Math.PI + .22 * Math.sin(t * 13.) + .065 * fold;
    const r = 1.68 * (1 - t) ** .82 + .078 + fold * .038;
    const y = .68 + 4.68 * t + .19 * Math.sin(angle * 2. + t * 5.)
      + Math.sign(fold) * fold ** 2 * (.12 + .09 * (1 - t));
    mote(Math.cos(angle) * r, y, Math.sin(angle) * r, mint, .021 + random() * .024, 4);
  }

  // Dreamy cosmic rose-gold & violet-sapphire spiral galaxy nebula arms + orbiting stardust disc.
  const nebulaPink = new THREE.Color("#ff6aa8");
  const nebulaViolet = new THREE.Color("#7c4dff");
  const nebulaGold = new THREE.Color("#ffe094");
  const nebulaCyan = new THREE.Color("#68dcff");
  for (let i = 0; i < 3600; i++) {
    const isHaloRing = i >= 3050;
    if (isHaloRing) {
      // Tilted planetary stardust ring embracing the middle of the galaxy tree
      const a = random() * TAU;
      const r = 1.72 + (random() - 0.5) * 0.52;
      const tiltX = Math.cos(a) * r;
      const tiltZ = Math.sin(a) * r;
      const tiltY = 2.42 + tiltX * 0.28 + (random() - 0.5) * 0.11;
      tint.copy(nebulaGold).lerp(nebulaPink, random() * 0.65);
      mote(tiltX, tiltY, tiltZ, tint, 0.018 + random() * 0.026, 6);
    } else {
      const t = Math.pow(random(), 0.94);
      const arm = i % 3;
      const scatter = (random() - 0.5) * 2;
      const angle = arm * (TAU / 3) + t * TAU * 3.45 + scatter * 0.42;
      const cone = 1.74 * Math.pow(Math.max(0.02, 1 - t * 0.96), 0.84) + 0.06;
      const r = cone * (0.76 + 0.34 * Math.abs(scatter));
      const y = 0.52 + t * 4.92 + scatter * 0.16;
      const mixSeed = random();
      if (mixSeed < 0.38) tint.copy(nebulaPink).lerp(nebulaGold, random() * 0.72);
      else if (mixSeed < 0.72) tint.copy(nebulaViolet).lerp(nebulaPink, random() * 0.62);
      else tint.copy(nebulaCyan).lerp(nebulaGold, random() * 0.45);
      mote(Math.cos(angle) * r, y, Math.sin(angle) * r, tint, 0.017 + random() * 0.032, 6);
    }
  }

  for (let i = 0; i < 34; i++) {
    const t = 1 - Math.sqrt(1 - (i + .5) / 34);
    const angle = .4 + i * 2.399963;
    const y = .82 + 4.32 * t, r = 1.61 * (1 - t) ** .82;
    const desired = new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle));
    let anchor = desired, nearest = Infinity;
    for (const tip of tips) {
      const distance = tip.distanceToSquared(desired);
      if (distance < nearest) { nearest = distance; anchor = tip; }
    }
    const radius = (.078 + random() * .022) * (1 - .22 * t);
    const stem = new THREE.Vector3(anchor.x * .92, anchor.y, anchor.z * .92);
    for (let j = 0; j < 5; j++) mote(stem.x, stem.y - .012 * j, stem.z, amber, .014, 1);
    for (let j = 0; j < 64; j++) {
      const h = 1 - 2 * (j + .5) / 64;
      const ring = Math.sqrt(1 - h * h), a = 2.399963 * j;
      if (i % 3 === 0) tint.copy(amber).lerp(champagne, .43 * (h + 1));
      else tint.copy(garnet).lerp(rose, .38 * (h + 1));
      mote(stem.x + radius * ring * Math.cos(a), stem.y - .046 - radius + radius * h,
        stem.z + radius * ring * Math.sin(a), tint, .020 + .007 * random(), 2);
    }
  }

  // A luminous faceted star topper whose shading smoothly stays crisp from every azimuth.
  const starStart = positions.length / 3;
  for (let edge = 0; edge < 10; edge++) {
    const a = Math.PI / 2 + (edge * TAU) / 10, b = a + TAU / 10;
    const r1 = edge % 2 ? .108 : .26, r2 = edge % 2 ? .26 : .108;
    for (let j = 0; j < 78; j++) {
      const along = random(), fill = j % 3 === 0 ? 1 : Math.sqrt(random());
      const x = THREE.MathUtils.lerp(r1 * Math.cos(a), r2 * Math.cos(b), along) * fill;
      const y = THREE.MathUtils.lerp(r1 * Math.sin(a), r2 * Math.sin(b), along) * fill;
      const z = (1 - fill) * (j % 2 ? .105 : -.105);
      tint.copy(amber).lerp(champagne, .38 + .25 * (edge % 2) + .37 * random());
      mote(x, STAR_HEIGHT + y, z, tint, .022 + random() * .014, 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("tint", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("traits", new THREE.Float32BufferAttribute(traits, 4));
  const uniforms = {
    assembly: { value: 0 },
    blend: { value: 0 },
    disperse: { value: 0 },
    light: { value: 0 },
    clock: { value: 0 },
    viewportHeight: { value: 900 },
    aurora: { value: 0 },
    frost: { value: 0 },
    fireflies: { value: 0 },
    galaxy: { value: 0 },
    audioPulse: { value: 0 },
    paletteMode: { value: 0 }, // 0 warm, 1 frost, 2 festive, 3 rose
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec3 tint;
      attribute vec4 traits;
      uniform float assembly, blend, disperse, light, clock, viewportHeight, aurora, frost, fireflies, galaxy, audioPulse, paletteMode;
      varying vec3 color;
      varying float alpha, bright, glint;
      const float TAU = 6.2831853;
      void main() {
        float height = clamp(position.y / 5.98, 0., 1.);
        float start = .04 + .50 * height + .065 * traits.x;
        float end = start + .25 + .065 * traits.y;
        float nebula = step(5.5, traits.w);
        float eddy = step(4.5, traits.w) - nebula;
        float veil = step(3.5, traits.w) - eddy - nebula;
        float star = step(2.5, traits.w) - veil - eddy - nebula;
        if (star > .5) { start = .63 + .043 * traits.x; end = .92 + .05 * traits.y; }
        if (eddy > .5) { start = .02 + .08 * traits.x; end = .28 + .12 * traits.y; }
        float fly = smoothstep(start, end, assembly);
        float sourceRadius = .32 + pow(traits.y, .70) * 2.15;
        float sourceAngle = floor(traits.x * 3.) * TAU / 3. + sourceRadius * 2.9 + .15 * sin(traits.y * 761.);
        vec2 rest = position.xz;
        if (star > .5) {
          vec2 right = normalize(vec2(modelViewMatrix[0][0], modelViewMatrix[2][0]));
          vec2 front = vec2(-right.y, right.x);
          float tilt = .44 * right.y;
          rest = (right * cos(tilt) + front * sin(tilt)) * position.x
               + (front * cos(tilt) - right * sin(tilt)) * position.z;
        }
        if (eddy > .5) {
          float spin = clock * (.28 + .18 * traits.y);
          rest = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * rest;
        }
        if (nebula > .5) {
          float gSpin = clock * (.18 + .16 * (1. - height));
          rest = mat2(cos(gSpin), -sin(gSpin), sin(gSpin), cos(gSpin)) * rest;
        }
        float targetAngle = atan(rest.y, rest.x);
        float angle = targetAngle + (1. - fly) * (mod(sourceAngle - targetAngle, TAU) + 2.2 + 6.5 * assembly);
        float radius = mix(sourceRadius, length(rest), fly);
        radius += .18 * sin(3.14159 * fly);
        vec3 p = vec3(
          cos(angle) * radius,
          mix(.048 + .06 * traits.x, position.y, fly),
          sin(angle) * radius
        );
        p.y += (.12 + .10 * traits.y) * sin(3.14159 * fly);
        if (eddy > .5) {
          p.y += .045 * sin(clock * 1.4 + targetAngle * 3. + traits.x * 12.) * fly;
        }
        if (nebula > .5) {
          p.y += (.055 + audioPulse * .06) * sin(clock * 1.9 + angle * 2. + height * 9.) * fly;
          p.xz *= 1. + audioPulse * .038 * fly;
        }
        float stirring = sin(blend * 3.14159) * smoothstep(.75, 1., assembly);
        p.xz += stirring * .15 * vec2(sin(traits.x * 87.), cos(traits.y * 72.));

        // Viral "Open-Palm Nebula Disperse" effect: expands tree motes into a sweeping 3D orbiting starfield
        if (disperse > .002) {
          float dEase = smoothstep(0., 1., disperse);
          float swirlA = clock * (.16 + .22 * traits.y) + traits.x * TAU * 2.0 + height * 4.2;
          float shellR = 2.6 + pow(traits.y, .65) * 4.6 + sin(traits.x * 31.0) * .8;
          vec3 nebulaPos = vec3(
            cos(swirlA) * shellR,
            .75 + traits.x * 5.4 + sin(clock * .8 + traits.y * 19.0) * .42,
            sin(swirlA) * shellR
          );
          if (star > .5) {
            // Keep each topper mote's own height so the star floats intact instead of flattening into a bar.
            nebulaPos = vec3(p.x, p.y + .22 + sin(clock * 1.6) * .12, p.z);
          }
          p = mix(p, nebulaPos, dEase);
        }

        float crest = pow(.5 + .5 * cos(height * 18. - clock * 1.65 + sin(angle * 2. + height * 5.)), 2.2);
        float curtain = aurora * veil * fly;
        p.xz += vec2(cos(angle), sin(angle)) * curtain * (.038 + .095 * crest);
        p.y += curtain * .10 * sin(height * 15. + angle * 2. - clock * 1.25);

        float arrival = clamp(1. - abs(fly - .63) * 2.0, 0., 1.);
        float luminous = step(.5, traits.w);
        float ignition = smoothstep((1. - height) * .91, (1. - height) * .91 + .075, light);
        float pulse = .86 + .14 * sin(clock * 1.85 + traits.y * 138.) + audioPulse * .28;

        color = mix(tint, vec3(1., .64, .26), (1. - fly) * .80);
        color += vec3(.28, .13, .04) * arrival;

        // Palette nuance for stardust garlands & star topper
        float isCool = smoothstep(.5, 1., paletteMode) * (1. - smoothstep(1.2, 1.8, paletteMode));
        float isFestive = smoothstep(1.2, 1.8, paletteMode) * (1. - smoothstep(2.2, 2.8, paletteMode));
        float isRose = smoothstep(2.2, 2.8, paletteMode);
        if (isCool > .01 && (luminous > .5 || eddy > .5) && veil < .5 && nebula < .5) {
          color = mix(color, vec3(.62, .88, 1.0) * (.82 + .24 * traits.y), isCool * .85);
        } else if (isRose > .01 && (luminous > .5 || eddy > .5) && veil < .5 && nebula < .5) {
          vec3 roseHue = mix(vec3(1.0, .44, .70), vec3(1.0, .82, .56), traits.y);
          color = mix(color, roseHue, isRose * .88);
        } else if (isFestive > .01 && traits.w > .5 && traits.w < 1.5) {
          vec3 jewel = mix(
            mix(vec3(1., .32, .38), vec3(.32, .94, .60), step(.33, traits.x)),
            mix(vec3(.42, .78, 1.0), vec3(1., .80, .32), step(.80, traits.x)),
            step(.62, traits.x)
          );
          color = mix(color, jewel, isFestive * .78);
        }

        color *= 1. + ignition * luminous * .62 + audioPulse * luminous * .24;

        // Triple-tone polar aurora silk (deep sapphire -> vivid emerald-mint -> violet-magenta crest)
        float violetBand = smoothstep(.36, .88, sin(height * 9.5 + angle * 1.5 - clock * .85) * .5 + .5) * (.38 + .62 * height);
        vec3 ice = mix(vec3(.028, .22, .52), vec3(.14, 1.0, .68), crest);
        ice = mix(ice, vec3(.68, .34, 1.0), violetBand * .58 * (1. - crest * .40));
        ice = mix(ice, vec3(.82, 1.0, 1.0), crest * (.26 + .62 * luminous));
        ice *= .84 + .24 * traits.x + .28 * luminous + .46 * ignition;
        color = mix(color, ice, aurora * (1. - star) * (1. - nebula));

        // Cosmic nebula coloration on non-nebula core motes when Galaxy mode is active
        float galWave = .5 + .5 * sin(height * 11. - clock * 1.4 + angle * 2.);
        vec3 galTint = mix(vec3(.44, .22, .86), vec3(1.0, .46, .74), galWave);
        galTint = mix(galTint, vec3(1.0, .88, .58), luminous * (.42 + .38 * traits.y));
        color = mix(color, galTint * (1.0 + .42 * ignition), galaxy * (1. - star) * (1. - nebula) * .88);

        bright = luminous * (.42 + .65 * ignition) + arrival + nebula * (.55 + .52 * ignition);
        float glintThreshold = mix(.982, .945, galaxy);
        glint = step(glintThreshold, traits.x) * (1. - star) * (1. - eddy) * (.48 + .52 * pulse);
        color = mix(color, mix(vec3(1., .82, .44), mix(vec3(.82, 1., 1.), vec3(1., .76, .92), max(galaxy, isRose)), max(max(aurora, isCool), max(galaxy, isRose))), glint * .90);
        color = mix(color, vec3(.70, .92, 1.0) * (.76 + .24 * traits.y + .28 * ignition), frost * star);
        color = mix(color, vec3(.72, .94, 1.0) * (.72 + .26 * ignition), isCool * star * .82);
        color = mix(color, vec3(1.0, .72, .86) * (.82 + .28 * ignition), max(galaxy * .72, isRose * .82) * star);

        // Dispersed motes settle into one champagne starlight palette instead of multicolour confetti.
        vec3 starDust = mix(vec3(1.0, .70, .34), vec3(1.0, .90, .70), step(.86, traits.y));
        starDust = mix(starDust, vec3(.70, .88, 1.0), isCool * .8);
        starDust = mix(starDust, vec3(1.0, .72, .84), isRose * .7);
        color = mix(color, starDust * (.72 + .36 * traits.x), smoothstep(0., 1., disperse) * .82 * (1. - star));

        float trail = (1. - smoothstep(end + .012, end + .14, assembly))
                    * (1. - smoothstep(.94, 1., assembly));
        float switchFront = smoothstep(max(0., .72 * height - .045), .72 * height + .22, max(blend, disperse));
        float presence = mix(trail, 1., switchFront);
        float groundSeed = step(.962, traits.x) * .62 * smoothstep(0., .065, assembly);
        alpha = max(groundSeed, smoothstep(start - .055, start + .095, assembly)) * presence;
        alpha *= (.62 + .34 * traits.x) * mix(pulse, 1., 1. - luminous);
        alpha *= mix(1., aurora * (.18 + .82 * crest), veil);
        alpha *= mix(1., max(galaxy, disperse * .55) * (.48 + .52 * galWave), nebula);
        alpha *= mix(1., (.32 + .42 * ignition) * (1. - frost * .55), eddy);
        alpha *= 1. - (frost + fireflies) * (1. - star) * (1. - disperse);
        // Thin the dispersed starfield so it reads as airy constellations, not a blizzard.
        float keep = step(.45, fract(traits.x * 57.31 + traits.y * 31.77));
        alpha *= mix(1., keep * (.85 + .15 * luminous), smoothstep(.15, .9, disperse) * (1. - star));
        if (alpha < .003) {
          gl_Position = vec4(2., 2., 2., 1.);
          gl_PointSize = 0.;
          return;
        }

        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(
          traits.z * viewportHeight * projectionMatrix[1][1] / max(1., -2. * eye.z)
          * (1. + .44 * arrival + .24 * ignition * luminous + audioPulse * .18),
          1.5, 17.
        ) * (1. + 3.1 * glint);
      }`,
    fragmentShader: `
      varying vec3 color;
      varying float alpha, bright, glint;
      void main() {
        float radius = length(gl_PointCoord - .5) * 2.;
        if (radius >= 1. || alpha < .002) discard;
        float core = 1. - smoothstep(.12, .95, radius);
        if (glint > .1) {
          vec2 q = abs(gl_PointCoord - .5) * 2.;
          float ray = exp(-10.5 * min(q.x, q.y)) * (1. - radius);
          core = .64 * pow(ray, 2.) + .78 * exp(-9. * radius * radius);
        }
        gl_FragColor = vec4(color + bright * core * vec3(.20, .09, .024), alpha * core);
        #include <colorspace_fragment>
      }`,
  });

  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = 4;
  const viewport = new THREE.Vector2();
  cloud.onBeforeRender = renderer => {
    uniforms.viewportHeight.value = renderer.getDrawingBufferSize(viewport).y;
  };

  const corona = createTopperCorona();
  const group = new THREE.Group();
  group.name = "Particle fir";
  const crystals = createCrystalTree(random);
  const fireflies = createFireflies(random);
  group.add(cloud, crystals.mesh, fireflies.points, corona.mesh);

  let palette: LightPalette = DEFAULT_LIGHT_PALETTE;
  const warmCorona = new THREE.Color(1.0, 0.78, 0.36);
  const roseCorona = new THREE.Color(1.0, 0.60, 0.78);
  const frostCorona = new THREE.Color(0.62, 0.90, 1.0);
  const auroraCorona = new THREE.Color(0.55, 0.98, 0.86);

  return {
    group,
    setPalette(next: LightPalette) {
      palette = next;
      uniforms.paletteMode.value = next === "frost" ? 1 : next === "festive" ? 2 : next === "rose" ? 3 : 0;
    },
    update(
      assembly: number,
      blend: number,
      light: number,
      time: number,
      auroraMix = 0,
      frostMix = 0,
      lanternMix = 0,
      galaxyMix = 0,
      audioPulse = 0,
      disperse = 0,
    ) {
      const effectiveBlend = Math.max(blend, disperse);
      group.visible = assembly > 0 && (assembly < 1 || effectiveBlend > .001);
      uniforms.assembly.value = assembly;
      uniforms.blend.value = blend;
      uniforms.disperse.value = disperse;
      uniforms.light.value = light;
      uniforms.clock.value = time;
      uniforms.aurora.value = auroraMix;
      uniforms.frost.value = frostMix;
      uniforms.fireflies.value = lanternMix;
      uniforms.galaxy.value = galaxyMix;
      uniforms.audioPulse.value = audioPulse;

      // In the two dedicated geometries (when not dispersed) the shared cloud contributes only the topper.
      geometry.setDrawRange(disperse < .02 && frostMix + lanternMix >= .9999 ? starStart : 0, Infinity);

      const isCool = palette === "frost" ? 1 : 0;
      const isRose = palette === "rose" ? 1 : 0;
      const isWarm = palette === "warm" ? 1 : palette === "festive" ? .7 : palette === "rose" ? .45 : 0;
      crystals.update(assembly, blend * frostMix * (1 - disperse), light, time, isWarm * .65);
      fireflies.update(assembly, blend * lanternMix * (1 - disperse), light, time, isCool);

      const starReady = THREE.MathUtils.smoothstep(assembly, .74, .98);
      const coronaStrength = effectiveBlend * starReady * (.24 + .76 * THREE.MathUtils.smoothstep(light, 0, .14)) * (1 + audioPulse * .32);
      corona.mesh.visible = coronaStrength > .004;
      corona.uniforms.opacity.value = coronaStrength;
      corona.uniforms.clock.value = time;
      corona.uniforms.color.value
        .copy(warmCorona)
        .lerp(auroraCorona, auroraMix * .55)
        .lerp(roseCorona, Math.max(galaxyMix * .78, isRose * .82))
        .lerp(frostCorona, Math.max(frostMix, isCool * .88));
    },
  };
}
